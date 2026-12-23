/**
 * Grow (Meshulam) adapter. Keys stay on the server.
 * One-time checkout needs GROW_API_KEY, GROW_USER_ID, and GROW_PAGE_CODE.
 * Recurring checkout also needs GROW_RECURRING_PAGE_CODE.
 * GROW_API_URL may be the API origin or the full createPaymentProcess URL.
 */

function apiBase() {
  const raw = process.env.GROW_API_URL || "https://sandbox.meshulam.co.il/api/light/server/1.0/createPaymentProcess";
  return raw.replace(/\/createPaymentProcess\/?$/, "").replace(/\/$/, "");
}

export function growConfigured() {
  return Boolean(process.env.GROW_API_KEY && process.env.GROW_USER_ID && process.env.GROW_PAGE_CODE);
}

export function growRecurringConfigured() {
  return growConfigured() && Boolean(process.env.GROW_RECURRING_PAGE_CODE);
}

function ascii(value, fallback) {
  const cleaned = String(value || "")
    .replace(/[^\w .@+-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned || fallback;
}

function localPhone(value) {
  const digits = String(value || "").replace(/\D/g, "");
  if (digits.startsWith("972")) return `0${digits.slice(3)}`;
  return digits;
}

async function postGrow(path, fields) {
  const response = await fetch(`${apiBase()}/${path}`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(fields),
  });
  const data = await response.json().catch(() => ({}));
  return { response, data };
}

export async function createGrowCheckout({
  amount,
  description,
  orderId,
  fullName,
  phone,
  email,
  successUrl,
  cancelUrl,
  notifyUrl,
  recurring = false,
  kind = "package",
}) {
  const pageCode = recurring ? process.env.GROW_RECURRING_PAGE_CODE : process.env.GROW_PAGE_CODE;
  const fields = {
    userId: process.env.GROW_USER_ID,
    pageCode,
    apiKey: process.env.GROW_API_KEY,
    chargeType: "1",
    sum: String(amount),
    description: ascii(description, "VISIO"),
    successUrl,
    cancelUrl,
    notifyUrl,
    "pageField[fullName]": ascii(fullName, "VISIO Client"),
    "pageField[phone]": localPhone(phone),
    cField1: ascii(orderId, "order"),
    cField2: kind === "recurring" ? "recurring" : "package",
  };
  if (email) fields["pageField[email]"] = ascii(email, "");
  if (recurring) fields.paymentNum = "12";
  const { response, data } = await postGrow("createPaymentProcess", fields);
  const url = data?.data?.url || data?.data?.paymentLink || data?.url;
  if (!response.ok || !url) {
    const error = new Error("לא ניתן לפתוח תשלום");
    error.status = 502;
    throw error;
  }
  return { url, processId: data?.data?.processId || "" };
}

export function readGrowNotification(fields) {
  const data = fields?.data && typeof fields.data === "object" ? fields.data : fields;
  const custom = data?.customFields || {};
  return {
    status: String(data?.status || fields?.status || ""),
    statusCode: String(data?.statusCode || "").trim(),
    transactionId: data?.transactionId || "",
    transactionToken: data?.transactionToken || "",
    transactionTypeId: data?.transactionTypeId || data?.TransactionTypeId || "",
    paymentType: data?.paymentType || "",
    sum: data?.sum || "",
    firstPaymentSum: data?.firstPaymentSum || "0",
    periodicalPaymentSum: data?.periodicalPaymentSum || "0",
    paymentsNum: data?.paymentsNum || "1",
    allPaymentsNum: data?.allPaymentsNum || "1",
    paymentDate: data?.paymentDate || "",
    asmachta: data?.asmachta || "",
    description: data?.description || "",
    fullName: data?.fullName || "",
    payerPhone: data?.payerPhone || "",
    payerEmail: data?.payerEmail || "",
    cardSuffix: data?.cardSuffix || "",
    cardType: data?.cardType || "",
    cardTypeCode: data?.cardTypeCode || "",
    cardBrand: data?.cardBrand || "",
    cardBrandCode: data?.cardBrandCode || "",
    cardExp: data?.cardExp || "",
    processId: data?.processId || "",
    processToken: data?.processToken || "",
    orderId: custom.cField1 || data?.cField1 || fields?.cField1 || "",
    kind: custom.cField2 || data?.cField2 || fields?.cField2 || "package",
  };
}

export function notificationLooksPaid(note) {
  const status = String(note.status || "");
  return note.statusCode === "2" || status.includes("שולם");
}

export async function approveGrowTransaction(note, { recurring = false } = {}) {
  const pageCode = recurring ? process.env.GROW_RECURRING_PAGE_CODE : process.env.GROW_PAGE_CODE;
  const fields = {
    pageCode,
    apiKey: process.env.GROW_API_KEY,
    transactionId: note.transactionId,
    transactionToken: note.transactionToken,
    transactionTypeId: note.transactionTypeId,
    paymentType: note.paymentType,
    sum: note.sum,
    firstPaymentSum: note.firstPaymentSum,
    periodicalPaymentSum: note.periodicalPaymentSum,
    paymentsNum: note.paymentsNum,
    allPaymentsNum: note.allPaymentsNum,
    paymentDate: note.paymentDate,
    asmachta: note.asmachta,
    description: ascii(note.description, "VISIO"),
    fullName: ascii(note.fullName, "VISIO Client"),
    payerPhone: localPhone(note.payerPhone),
    payerEmail: ascii(note.payerEmail, "pay@visioisrael.com"),
    cardSuffix: note.cardSuffix,
    cardType: note.cardType,
    cardTypeCode: note.cardTypeCode,
    cardBrand: note.cardBrand,
    cardBrandCode: note.cardBrandCode,
    cardExp: note.cardExp,
    processId: note.processId,
    processToken: note.processToken,
  };
  const { response, data } = await postGrow("approveTransaction", fields);
  const ok = response.ok && (data?.status === 1 || data?.status === "1" || data?.err === "" || data?.data);
  if (!ok) {
    const error = new Error("אישור העסקה נכשל");
    error.status = 502;
    throw error;
  }
  return data;
}
