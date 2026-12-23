import { afterEach, describe, expect, it } from "vitest";
import { startCheckout, scheduleRecurring, parseSubscriptionConsent, cancelSubscription, chargeDueSubscriptions } from "../lib/payments/checkout.js";
import { quotePackage, quoteTourMonth, recurringStartDate, VAT_RATE } from "../lib/payments/prices.js";
import { growConfigured, growRecurringConfigured } from "../lib/payments/grow.js";
import { getOrder, resetOrdersForTests } from "../lib/payments/orders.js";

const KEYS = ["GROW_API_KEY", "GROW_USER_ID", "GROW_PAGE_CODE", "GROW_RECURRING_PAGE_CODE"];

afterEach(() => {
  for (const key of KEYS) delete process.env[key];
  resetOrdersForTests();
});

describe("server pricing", () => {
  it("quotes every paid package from the server table and ignores a client amount", async () => {
    expect(VAT_RATE).toBe(0.18);
    expect(quotePackage("PHOTOS")).toMatchObject({ beforeVat: 365, vat: 65.7, total: 430.7 });
    expect(quotePackage("PHOTOS_VIDEO")).toMatchObject({ beforeVat: 400, vat: 72, total: 472 });
    expect(quotePackage("FULL")).toMatchObject({ beforeVat: 450, vat: 81, total: 531 });
    expect(quotePackage("INSTAGRAM")).toMatchObject({ beforeVat: 120, vat: 21.6, total: 141.6 });
    expect(quoteTourMonth()).toMatchObject({ beforeVat: 50, vat: 9, total: 59 });

    const result = await startCheckout({
      pkg: "FULL",
      orderId: "booking-price",
      amount: 1,
      total: 1,
      name: "Test Client",
      phone: "0501234567",
    }, "https://visioisrael.com");
    expect(result.body.quote.total).toBe(531);
    expect(result.body.available).toBe(false);
    const order = await getOrder("booking-price");
    expect(order.total).toBe(531);
  });
});

describe("subscription consent", () => {
  it("does not create a recurring charge without the separate consent", async () => {
    expect(parseSubscriptionConsent({}, "FULL").requested).toBe(false);
    expect(parseSubscriptionConsent({ subscriptionConsent: "yes" }, "PHOTOS").requested).toBe(false);
    await startCheckout({ pkg: "FULL", orderId: "booking-no-consent", name: "Test Client", phone: "0501234567" }, "https://visioisrael.com");
    const denied = await scheduleRecurring("booking-no-consent", "2026-12-23");
    expect(denied.ok).toBe(false);

    await startCheckout({
      pkg: "FULL",
      orderId: "booking-consent",
      name: "Test Client",
      phone: "0501234567",
      subscriptionConsent: "yes",
    }, "https://visioisrael.com");
    const order = await getOrder("booking-consent");
    expect(order.subscriptionConsent).toBe(true);
    expect(order.subscriptionConsentVersion).toBe("2026-12-23-legal");
    expect(order.subscriptionConsentText).toContain("₪50 + מע״מ");
    expect(Number.isFinite(Date.parse(order.subscriptionConsentAt))).toBe(true);

    const scheduled = await scheduleRecurring("booking-consent", "2026-12-23");
    expect(scheduled.ok).toBe(true);
    expect(scheduled.order.freeMonthEndsAt).toBe("2027-01-23");
    expect(scheduled.order.firstChargeAt).toBe("2027-01-24");
    expect(scheduled.order.recurringStatus).toBe("scheduled");
    expect(recurringStartDate("2026-01-31")).toBe("2026-02-28");
    expect(scheduled.order.reminderAt).toBe("2027-01-16");
    expect(scheduled.order.reminderAgainAt).toBe("2027-01-20");
    expect(scheduled.notices).toHaveLength(2);
    expect(scheduled.notices[0].channel).toBe("whatsapp");
    expect(scheduled.notices[0].sentBySite).toBe(false);
    expect(scheduled.notices[0].text).toContain("וואטסאפ");
    expect(scheduled.notices.every((item) => !item.text.includes("SMS") || item.text.includes("לא"))).toBe(true);

    const cancelled = await cancelSubscription("booking-consent");
    expect(cancelled.order.recurringStatus).toBe("cancelled");
    const due = await chargeDueSubscriptions("2027-01-23");
    expect(due).toEqual([]);
  });
});

describe("dormant Grow mode", () => {
  it("stays dormant until the Grow keys are set", async () => {
    expect(growConfigured()).toBe(false);
    expect(growRecurringConfigured()).toBe(false);
    const result = await startCheckout({
      pkg: "PHOTOS",
      orderId: "booking-dormant",
      name: "Test Client",
      phone: "0501234567",
    }, "https://visioisrael.com");
    expect(result.body.available).toBe(false);
    expect(result.body.message).toContain("התשלום המקוון ייפתח בקרוב");
    expect(result.body.url).toBeUndefined();

    process.env.GROW_API_KEY = "key";
    process.env.GROW_USER_ID = "user";
    process.env.GROW_PAGE_CODE = "page";
    expect(growConfigured()).toBe(true);
    expect(growRecurringConfigured()).toBe(false);
  });
});
