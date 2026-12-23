/** Listed prices, before VAT. The site shows these with "+ מע״מ". */
export const VAT_RATE = 0.18;

export const PACKAGE_PRICES = {
  PHOTOS: 365,
  PHOTOS_VIDEO: 400,
  FULL: 450,
  INSTAGRAM: 120,
};

export const PACKAGE_NAMES = {
  PHOTOS: "VISIO Essential",
  PHOTOS_VIDEO: "VISIO Motion",
  FULL: "VISIO Signature",
  INSTAGRAM: "VISIO Social",
  CONSULTATION: "Phone consultation",
};

export const TOUR_MONTHLY_PRICE = 50;

export const SUBSCRIPTION_CONSENT_VERSION = "2026-12-23-auto";

export const SUBSCRIPTION_CONSENT_TEXT =
  "אני מאשר/ת חיוב חודשי של ₪50 + מע״מ עבור מנוי הסיור הווירטואלי החל מתום החודש החינמי, ניתן לבטל בכל עת בטופס visioisrael.com/cancel, בוואטסאפ 053-352-3379 או במייל yoni@visioisrael.com. לאחר האישור החיוב החודשי ימשיך אוטומטית עד לביטול.";

function roundShekel(value) {
  return Math.round(value * 100) / 100;
}

export function quoteAmount(beforeVat) {
  const net = roundShekel(Number(beforeVat) || 0);
  const vat = roundShekel(net * VAT_RATE);
  return {
    beforeVat: net,
    vat,
    total: roundShekel(net + vat),
    vatRate: VAT_RATE,
  };
}

export function quotePackage(pkg) {
  if (pkg === "CONSULTATION") {
    return { pkg, name: PACKAGE_NAMES.CONSULTATION, free: true, ...quoteAmount(0) };
  }
  const beforeVat = PACKAGE_PRICES[pkg];
  if (!beforeVat) return null;
  return { pkg, name: PACKAGE_NAMES[pkg], free: false, ...quoteAmount(beforeVat) };
}

export function quoteTourMonth() {
  return quoteAmount(TOUR_MONTHLY_PRICE);
}

export function shiftDate(isoDate, days) {
  const match = String(isoDate || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return "";
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]) + days));
  if (Number.isNaN(date.getTime())) return "";
  return date.toISOString().slice(0, 10);
}

export function freeMonthReminderText(endsAt) {
  if (!endsAt) return "";
  return `החודש החינמי מסתיים ב-${endsAt}, מ-${endsAt} יחויב ₪50 + מע״מ בחודש, לביטול בטופס visioisrael.com/cancel, בוואטסאפ 053-352-3379 או במייל yoni@visioisrael.com`;
}

/** One calendar month after the tour-link delivery date, as YYYY-MM-DD. */
export function recurringStartDate(deliveredAt) {
  const match = String(deliveredAt || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return "";
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const start = new Date(Date.UTC(year, month - 1, day));
  if (Number.isNaN(start.getTime())) return "";
  const nextMonth = month === 12 ? 1 : month + 1;
  const nextYear = month === 12 ? year + 1 : year;
  const lastDay = new Date(Date.UTC(nextYear, nextMonth, 0)).getUTCDate();
  const clamped = Math.min(day, lastDay);
  return `${nextYear}-${String(nextMonth).padStart(2, "0")}-${String(clamped).padStart(2, "0")}`;
}
