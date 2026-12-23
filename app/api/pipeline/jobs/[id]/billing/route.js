import { NextResponse } from "next/server";
import { requireAllowedApi } from "@/lib/auth/require.js";
import { getJob } from "@/lib/pipeline/store.js";
import { cancelSubscription, reminderFor, scheduleRecurring } from "@/lib/payments/checkout.js";
import { getOrder } from "@/lib/payments/orders.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function orderIdFor(params) {
  const job = await getJob(params.id);
  if (!job) return { error: NextResponse.json({ ok: false, error: "Job not found" }, { status: 404 }) };
  return { orderId: job.bookingId || job.payment?.id };
}

export async function GET(request, { params }) {
  const gate = await requireAllowedApi(request);
  if (gate.errorResponse) return gate.errorResponse;
  const found = await orderIdFor(params);
  if (found.error) return found.error;
  const order = await getOrder(found.orderId);
  return NextResponse.json({ ok: true, reminder: reminderFor(order), recurringStatus: order?.recurringStatus || "none" });
}

export async function POST(request, { params }) {
  const gate = await requireAllowedApi(request);
  if (gate.errorResponse) return gate.errorResponse;
  const found = await orderIdFor(params);
  if (found.error) return found.error;
  const body = await request.json().catch(() => ({}));
  if (body.action === "cancel") {
    const result = await cancelSubscription(found.orderId);
    if (!result.ok) return NextResponse.json(result, { status: 400 });
    return NextResponse.json(result);
  }
  const result = await scheduleRecurring(found.orderId, String(body.tourLinkDeliveredAt || ""));
  if (!result.ok) return NextResponse.json(result, { status: 400 });
  return NextResponse.json(result);
}
