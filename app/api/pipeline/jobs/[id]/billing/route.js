import { NextResponse } from "next/server";
import { requireAllowedApi } from "@/lib/auth/require.js";
import { getJob } from "@/lib/pipeline/store.js";
import { scheduleRecurring } from "@/lib/payments/checkout.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request, { params }) {
  const gate = await requireAllowedApi(request);
  if (gate.errorResponse) return gate.errorResponse;
  const job = await getJob(params.id);
  if (!job) return NextResponse.json({ ok: false, error: "Job not found" }, { status: 404 });
  const body = await request.json().catch(() => ({}));
  const orderId = job.bookingId || job.payment?.id;
  const result = await scheduleRecurring(orderId, String(body.tourLinkDeliveredAt || ""));
  if (!result.ok) return NextResponse.json(result, { status: 400 });
  return NextResponse.json(result);
}
