import nodemailer from "nodemailer";
import twilio from "twilio";
import { cleanPhone, cleanText } from "./public-input.js";
import { cancellationConfirmationTemplate, queueWhatsAppNotice } from "./payments/notices.js";

const GLOBAL_KEY = "__visio_cancel_requests";

function store() {
  if (!globalThis[GLOBAL_KEY]) globalThis[GLOBAL_KEY] = [];
  return globalThis[GLOBAL_KEY];
}

export function cleanEmail(value) {
  const email = cleanText(value, 120).toLowerCase();
  if (!email) return "";
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : "";
}

export function parseCancelRequest(body = {}) {
  if (cleanText(body.company_website, 200)) return { ok: true, ignored: true };
  const name = cleanText(body.name, 80);
  const phone = cleanPhone(body.phone);
  const emailRaw = cleanText(body.email, 120);
  const email = cleanEmail(emailRaw);
  const area = cleanText(body.area, 120);
  const reason = cleanText(body.reason, 500);
  if (!name || !phone || !area) {
    return { ok: false, error: "שם, טלפון ואזור הנכס נדרשים" };
  }
  if (emailRaw && !email) return { ok: false, error: "כתובת האימייל אינה תקינה" };
  return { ok: true, name, phone, email, area, reason };
}

export function saveCancelRequest(parsed) {
  const request = {
    id: `CX-${Date.now().toString(36).toUpperCase()}`,
    name: parsed.name,
    phone: parsed.phone,
    email: parsed.email,
    area: parsed.area,
    reason: parsed.reason,
    receivedAt: new Date().toISOString(),
  };
  store().push(request);
  return request;
}

export function listCancelRequests() {
  return [...store()];
}

export async function notifyOwnerOfCancel(request) {
  const results = { email: null, whatsapp: null, error: null };
  try {
    const transporter = nodemailer.createTransport({
      service: "gmail",
      auth: {
        user: process.env.GMAIL_FROM,
        pass: process.env.GMAIL_APP_PASSWORD,
      },
    });
    await transporter.sendMail({
      from: `"VISIO System" <${process.env.GMAIL_FROM}>`,
      to: process.env.GMAIL_OWNER,
      subject: `ביטול מנוי: ${request.name} · ${request.id}`,
      text: [
        `אסמכתא: ${request.id}`,
        `התקבל: ${request.receivedAt}`,
        `שם: ${request.name}`,
        `טלפון: ${request.phone}`,
        `אימייל: ${request.email || "—"}`,
        `נכס/אזור: ${request.area}`,
        `סיבה: ${request.reason || "—"}`,
      ].join("\n"),
    });
    results.email = "sent";
  } catch (error) {
    console.error("Cancel email error:", error.message);
    results.error = error.message;
  }

  if (process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN) {
    try {
      const client = twilio(process.env.TWILIO_ACCOUNT_SID, process.env.TWILIO_AUTH_TOKEN);
      await client.messages.create({
        from: `whatsapp:${process.env.TWILIO_WHATSAPP_FROM}`,
        to: `whatsapp:${process.env.OWNER_PHONE}`,
        body: `VISIO — בקשת ביטול מנוי\nאסמכתא: ${request.id}\nשם: ${request.name}\nטלפון: ${request.phone}\nאזור: ${request.area}\nהתקבל: ${request.receivedAt}`,
      });
      results.whatsapp = "sent";
    } catch (error) {
      console.error("Cancel WhatsApp error:", error.message);
    }
  }
  return results;
}
