import { NextResponse } from "next/server";
import { approveGrowTransaction, growConfigured, notificationLooksPaid, readGrowNotification } from "@/lib/payments/grow.js";
import { getOrder, saveOrder } from "@/lib/payments/orders.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function readFields(request) {
  const contentType = request.headers.get("content-type") || "";
  if (contentType.includes("application/json")) return request.json();
  const form = await request.formData();
  const fields = {};
  for (const [key, value] of form.entries()) fields[key] = typeof value === "string" ? value : "";
  if (fields.data && typeof fields.data === "string") {
    try { fields.data = JSON.parse(fields.data); } catch { /* keep the raw field */ }
  }
  return fields;
}

export async function POST(request) {
  if (!growConfigured()) {
    return NextResponse.json({ ok: false, error: "payment dormant" }, { status: 503 });
  }
  const fields = await readFields(request);
  const note = readGrowNotification(fields);
  const order = await getOrder(note.orderId);
  if (!order) return NextResponse.json({ ok: false, error: "unknown order" }, { status: 404 });
  if (!notificationLooksPaid(note)) {
    order.status = "failed";
    await saveOrder(order);
    return NextResponse.json({ ok: true, paid: false });
  }
  const paidSum = Number(note.sum);
  const recurring = note.kind === "recurring";
  const expected = recurring ? Number(order.recurringTotal || 0) : Number(order.total);
  if (!Number.isFinite(paidSum) || Math.abs(paidSum - expected) > 0.05) {
    return NextResponse.json({ ok: false, error: "amount mismatch" }, { status: 409 });
  }
  await approveGrowTransaction(note, { recurring });
  if (note.cardToken) order.cardToken = String(note.cardToken);
  if (recurring) {
    order.recurringStatus = "active";
    order.recurringTransactionId = String(note.transactionId || "");
    order.recurringTransactionToken = String(note.transactionToken || "");
    order.recurringAsmachta = String(note.asmachta || "");
  } else {
    order.status = "paid";
    order.paidAt = new Date().toISOString();
    order.transactionId = String(note.transactionId || "");
  }
  await saveOrder(order);
  return NextResponse.json({ ok: true, paid: true });
}
