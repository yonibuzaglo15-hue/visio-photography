import { NextResponse } from "next/server";
import { requireAllowedApi } from "@/lib/auth/require.js";
import { chargeDueSubscriptions } from "@/lib/payments/checkout.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Manual admin step. This route does not run on a timer and does not send reminders. */
export async function POST(request) {
  const gate = await requireAllowedApi(request);
  if (gate.errorResponse) return gate.errorResponse;
  const results = await chargeDueSubscriptions();
  return NextResponse.json({ ok: true, results });
}
