import nodemailer from "nodemailer";
import { shiftDate } from "./prices.js";

const GLOBAL_KEY = "__visio_whatsapp_notice_queue";

function queue() {
  if (!globalThis[GLOBAL_KEY]) globalThis[GLOBAL_KEY] = [];
  return globalThis[GLOBAL_KEY];
}

export function reminderTemplate({ name, freeMonthEndsAt, firstChargeAt, daysBefore }) {
  return `שלום ${name}, החודש החינמי של הסיור הווירטואלי מסתיים ב-${freeMonthEndsAt}. ב-${firstChargeAt} יתחיל חיוב חודשי אוטומטי של ₪50 + מע״מ. התזכורת נשלחת ${daysBefore} ימים לפני סיום החודש החינמי. לביטול: visioisrael.com/cancel, וואטסאפ 053-352-3379 או yoni@visioisrael.com.`;
}

export function chargeConfirmationTemplate({ name, chargeDate, amount }) {
  return `שלום ${name}, ב-${chargeDate} חויב מנוי הסיור הווירטואלי בסך ₪${amount} כולל מע״מ. החיוב הבא יהיה בעוד חודש, אלא אם המנוי יבוטל. לביטול: visioisrael.com/cancel, וואטסאפ 053-352-3379 או yoni@visioisrael.com.`;
}

export function cancellationConfirmationTemplate({ name, reference }) {
  return `שלום ${name}, בקשת ביטול המנוי התקבלה. אסמכתא ${reference}. הביטול ייכנס לתוקף תוך 3 ימי עסקים וללא דמי ביטול, והחיוב החודשי ייפסק.`;
}

export function listNoticeQueue() {
  return [...queue()];
}

export function resetNoticeQueueForTests() {
  queue().length = 0;
}

/** Queue a WhatsApp notice for manual sending. This function never sends SMS or WhatsApp. */
export async function queueWhatsAppNotice({ kind, name, phone, text, sendOn }) {
  const item = {
    id: `WA-${Date.now().toString(36).toUpperCase()}-${queue().length + 1}`,
    channel: "whatsapp",
    from: "053-352-3379",
    kind,
    name,
    phone,
    text,
    sendOn,
    status: "ready_for_manual_send",
    createdAt: new Date().toISOString(),
    sentBySite: false,
  };
  queue().push(item);
  console.info("whatsapp-notice-queue", JSON.stringify(item));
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
      subject: `וואטסאפ לשליחה ידנית: ${kind} · ${name}`,
      text: [
        `ערוץ: וואטסאפ עסקי ${item.from}`,
        `לא לשלוח SMS`,
        `שם: ${name}`,
        `טלפון: ${phone}`,
        `תאריך שליחה: ${sendOn}`,
        `נוסח:`,
        text,
      ].join("\n"),
    });
    item.ownerEmail = "sent";
  } catch (error) {
    item.ownerEmail = "not_sent";
    console.error("notice owner email:", error.message);
  }
  return item;
}

export async function queueFreeMonthReminders(order) {
  const freeMonthEndsAt = order.freeMonthEndsAt;
  const firstChargeAt = order.firstChargeAt;
  const items = [];
  for (const daysBefore of [7, 3]) {
    items.push(await queueWhatsAppNotice({
      kind: `reminder_${daysBefore}d`,
      name: order.name,
      phone: order.phone,
      sendOn: shiftDate(freeMonthEndsAt, -daysBefore),
      text: reminderTemplate({
        name: order.name,
        freeMonthEndsAt,
        firstChargeAt,
        daysBefore,
      }),
    }));
  }
  return items;
}
