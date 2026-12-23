import { NextResponse } from "next/server";
import { notifyOwnerOfCancel, parseCancelRequest, saveCancelRequest } from "@/lib/cancel-subscription.js";
import { clientIp } from "@/lib/public-input.js";
import { rateLimit } from "@/lib/rate-limit.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request) {
  if (!rateLimit(`cancel:${clientIp(request)}`)) {
    return NextResponse.json({ success: false, error: "יותר מדי ניסיונות. נסו שוב בעוד כמה דקות." }, { status: 429 });
  }
  let body = {};
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ success: false, error: "בקשה לא תקינה" }, { status: 400 });
  }
  const parsed = parseCancelRequest(body);
  if (parsed.ignored) return NextResponse.json({ success: true, ignored: true });
  if (!parsed.ok) return NextResponse.json({ success: false, error: parsed.error }, { status: 400 });
  const saved = saveCancelRequest(parsed);
  await notifyOwnerOfCancel(saved);
  return NextResponse.json({
    success: true,
    reference: saved.id,
    receivedAt: saved.receivedAt,
    message: "הביטול ייכנס לתוקף תוך 3 ימי עסקים וללא דמי ביטול",
  });
}
