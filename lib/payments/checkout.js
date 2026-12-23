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
import { freeMonthReminderText, shiftDate } from "./prices.js";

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
  const starts = recurringStartDate(deliveredAt);
  if (!starts) return { ok: false, error: "תאריך מסירת קישור הסיור חסר" };
  order.tourLinkDeliveredAt = deliveredAt;
  order.recurringStartsAt = starts;
  order.reminderAt = shiftDate(starts, -3);
  order.reminderText = freeMonthReminderText(starts);
  const today = new Date().toISOString().slice(0, 10);
  if (starts > today) {
    order.recurringStatus = "scheduled";
    await saveOrder(order);
    return { ok: true, order, charged: false, reminder: reminderFor(order) };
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
  return { ok: true, order, charged: true };
}

export async function chargeDueSubscriptions(today = new Date().toISOString().slice(0, 10)) {
  const orders = await listOrders();
  const results = [];
  for (const order of orders) {
    if (!order.subscriptionConsent || order.recurringStatus === "cancelled") continue;
    const due = order.nextChargeAt || order.recurringStartsAt;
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
  if (!order?.subscriptionConsent || !order.recurringStartsAt) return null;
  return {
    sendOn: order.reminderAt || shiftDate(order.recurringStartsAt, -3),
    text: order.reminderText || freeMonthReminderText(order.recurringStartsAt),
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
