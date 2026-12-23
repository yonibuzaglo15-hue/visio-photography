import { NextResponse } from "next/server";
import { getOrder } from "@/lib/payments/orders.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request) {
  const orderId = new URL(request.url).searchParams.get("order") || "";
  const order = await getOrder(orderId);
  if (!order) return NextResponse.json({ ok: false, status: "missing" }, { status: 404 });
  return NextResponse.json({
    ok: true,
    status: order.status,
    total: order.total,
    recurringStatus: order.recurringStatus,
  });
}
