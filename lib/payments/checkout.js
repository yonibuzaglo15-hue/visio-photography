import { cleanPackage, cleanPhone, cleanText } from "../public-input.js";
import {
  SUBSCRIPTION_CONSENT_TEXT,
  SUBSCRIPTION_CONSENT_VERSION,
  quotePackage,
  quoteTourMonth,
  recurringStartDate,
} from "./prices.js";
import { cancelGrowDirectDebit, chargeSavedCard, createGrowCheckout, growConfigured } from "./grow.js";
import { getOrder, listOrders, saveOrder } from "./orders.js";
import { shiftDate } from "./prices.js";
import { chargeConfirmationTemplate, queueFreeMonthReminders, queueWhatsAppNotice } from "./notices.js";

export const DORMANT_MESSAGE = "התשלום המקוון ייפתח בקרוב. ניצור איתכם קשר לתיאום התשלום.";

function agreed(value) {
  return value === true || value === "yes" || value === "true";
}

export function parseSubscriptionConsent(body = {}, pkg) {
  if (pkg !== "FULL") {
    return { ok: true, requested: false };
  }
  if (!agreed(body.subscriptionConsent)) {
    return { ok: true, requested: false };
  }
  return {
    ok: true,
    requested: true,
    text: SUBSCRIPTION_CONSENT_TEXT,
    version: SUBSCRIPTION_CONSENT_VERSION,
    at: new Date().toISOString(),
  };
}

export async function startCheckout(body, origin) {
  const pkg = cleanPackage(body.pkg) || (body.pkg === "CONSULTATION" ? "CONSULTATION" : "");
  const quote = quotePackage(pkg);
  if (!quote) return { status: 400, body: { success: false, error: "חבילה לא מוכרת" } };

  const orderId = cleanText(body.orderId, 80) || `order-${Date.now()}`;
  const consent = parseSubscriptionConsent(body, pkg);
  const order = {
    id: orderId,
    pkg,
    name: cleanText(body.name, 80),
    phone: cleanPhone(body.phone),
    status: quote.free ? "free" : "pending",
    beforeVat: quote.beforeVat,
    vat: quote.vat,
    total: quote.total,
    vatRate: quote.vatRate,
    subscriptionConsent: Boolean(consent.requested),
    subscriptionConsentAt: consent.at || "",
    subscriptionConsentText: consent.text || "",
    subscriptionConsentVersion: consent.version || "",
    tourLinkDeliveredAt: "",
    recurringStartsAt: "",
    recurringStatus: consent.requested ? "waiting_for_delivery" : "none",
    createdAt: new Date().toISOString(),
  };
  await saveOrder(order);

  if (quote.free) {
    return { status: 200, body: { success: true, available: false, free: true, quote, message: "ייעוץ טלפוני ללא תשלום." } };
  }

  if (!growConfigured()) {
    return {
      status: 200,
      body: {
        success: true,
        available: false,
        quote,
        amount: quote.beforeVat,
        total: quote.total,
        vat: "+ מע״מ",
        message: DORMANT_MESSAGE,
      },
    };
  }

  const session = await createGrowCheckout({
    amount: quote.total,
    description: quote.name,
    orderId,
    fullName: order.name,
    phone: order.phone,
    successUrl: `${origin}/checkout/success?order=${encodeURIComponent(orderId)}`,
    cancelUrl: `${origin}/checkout/cancel?order=${encodeURIComponent(orderId)}`,
    notifyUrl: `${origin}/api/payments/grow/notify`,
    kind: "package",
    saveCardToken: Boolean(consent.requested),
  });
  order.growUrl = session.url;
  await saveOrder(order);
  return {
    status: 200,
    body: { success: true, available: true, url: session.url, quote, amount: quote.beforeVat, total: quote.total, vat: "+ מע״מ" },
  };
}

export async function scheduleRecurring(orderId, deliveredAt) {
  const order = await getOrder(orderId);
  if (!order) return { ok: false, error: "ההזמנה לא נמצאה" };
  if (!order.subscriptionConsent) return { ok: false, error: "אין אישור מפורש לחיוב החודשי" };
  const freeMonthEndsAt = recurringStartDate(deliveredAt);
  if (!freeMonthEndsAt) return { ok: false, error: "תאריך מסירת קישור הסיור חסר" };
  const starts = shiftDate(freeMonthEndsAt, 1);
  order.tourLinkDeliveredAt = deliveredAt;
  order.freeMonthEndsAt = freeMonthEndsAt;
  order.firstChargeAt = starts;
  order.recurringStartsAt = starts;
  order.reminderAt = shiftDate(freeMonthEndsAt, -7);
  order.reminderAgainAt = shiftDate(freeMonthEndsAt, -3);
  const today = new Date().toISOString().slice(0, 10);
  if (starts > today) {
    order.recurringStatus = "scheduled";
    await saveOrder(order);
    const notices = await queueFreeMonthReminders(order);
    return { ok: true, order, charged: false, reminder: reminderFor(order), notices };
  }
  if (!growConfigured()) {
    order.recurringStatus = "dormant";
    await saveOrder(order);
    return { ok: true, order, charged: false, dormant: true };
  }
  if (!order.cardToken) {
    order.recurringStatus = "needs_card_token";
    await saveOrder(order);
    return { ok: true, order, charged: false, needsCardToken: true };
  }
  return chargeMonthly(order, starts);
}

async function chargeMonthly(order, chargeDate) {
  const quote = quoteTourMonth();
  order.recurringTotal = quote.total;
  const uniqueId = `${order.id}-${chargeDate}`.replace(/\D/g, "").slice(0, 12) || String(Date.now());
  await chargeSavedCard({
    cardToken: order.cardToken,
    amount: quote.total,
    orderId: order.id,
    fullName: order.name,
    phone: order.phone,
    uniqueId,
  });
  order.recurringStatus = "active";
  order.lastChargedAt = chargeDate;
  order.nextChargeAt = recurringStartDate(chargeDate);
  await saveOrder(order);
  await queueWhatsAppNotice({
    kind: "charge_confirmation",
    name: order.name,
    phone: order.phone,
    sendOn: chargeDate,
    text: chargeConfirmationTemplate({ name: order.name, chargeDate, amount: quote.total }),
  });
  return { ok: true, order, charged: true };
}

export async function chargeDueSubscriptions(today = new Date().toISOString().slice(0, 10)) {
  const orders = await listOrders();
  const results = [];
  for (const order of orders) {
    if (!order.subscriptionConsent || order.recurringStatus === "cancelled") continue;
    const due = order.nextChargeAt || order.firstChargeAt || order.recurringStartsAt;
    if (!due || due > today) continue;
    if (!order.cardToken || !growConfigured()) {
      results.push({ id: order.id, charged: false, reason: order.cardToken ? "dormant" : "needs_card_token" });
      continue;
    }
    results.push(await chargeMonthly(order, due));
  }
  return results;
}

export function reminderFor(order) {
  if (!order?.subscriptionConsent || !order.freeMonthEndsAt) return null;
  return {
    sendOn: order.reminderAt || shiftDate(order.freeMonthEndsAt, -7),
    sendAgainOn: order.reminderAgainAt || shiftDate(order.freeMonthEndsAt, -3),
    channel: "whatsapp",
    automatic: false,
  };
}

export async function cancelSubscription(orderId) {
  const order = await getOrder(orderId);
  if (!order) return { ok: false, error: "ההזמנה לא נמצאה" };
  if (growConfigured() && order.recurringTransactionId && order.recurringTransactionToken && order.recurringAsmachta) {
    await cancelGrowDirectDebit({
      transactionId: order.recurringTransactionId,
      transactionToken: order.recurringTransactionToken,
      asmachta: order.recurringAsmachta,
    });
  }
  order.recurringStatus = "cancelled";
  order.cancelledAt = new Date().toISOString();
  order.nextChargeAt = "";
  await saveOrder(order);
  return { ok: true, order };
}
