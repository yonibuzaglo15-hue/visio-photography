import { NextResponse } from "next/server";
import { parseBookingConsent } from "@/lib/booking-consent.js";
import { cleanText, clientIp } from "@/lib/public-input.js";
import { rateLimit } from "@/lib/rate-limit.js";
import { DORMANT_MESSAGE, startCheckout } from "@/lib/payments/checkout.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request) {
  if (!rateLimit(`checkout:${clientIp(request)}`)) {
    return NextResponse.json({ success: false, error: "יותר מדי ניסיונות. נסו שוב בעוד כמה דקות." }, { status: 429 });
  }
  let body = {};
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ success: false, error: "בקשה לא תקינה" }, { status: 400 });
  }
  if (cleanText(body.company_website, 200)) {
    return NextResponse.json({ success: true, available: false, message: DORMANT_MESSAGE });
  }
  const consent = parseBookingConsent(body);
  if (!consent.ok) {
    return NextResponse.json({ success: false, error: consent.error }, { status: 400 });
  }
  try {
    const origin = new URL(request.url).origin;
    const result = await startCheckout(body, origin);
    return NextResponse.json(result.body, { status: result.status });
  } catch (error) {
    return NextResponse.json({ success: false, error: error.message || DORMANT_MESSAGE }, { status: error.status || 502 });
  }
}
