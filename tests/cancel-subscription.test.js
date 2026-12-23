import { describe, expect, it } from "vitest";
import { parseCancelRequest, saveCancelRequest } from "../lib/cancel-subscription.js";

describe("cancel subscription request", () => {
  it("requires name, phone, and area, and stores a server timestamp", () => {
    expect(parseCancelRequest({ name: "", phone: "0501234567", area: "רובע ה" }).ok).toBe(false);
    const parsed = parseCancelRequest({
      name: "ישראל ישראלי",
      phone: "0501234567",
      area: "רובע ה",
      reason: "לא צריך יותר",
      company_website: "",
    });
    expect(parsed.ok).toBe(true);
    const saved = saveCancelRequest(parsed);
    expect(saved.id).toMatch(/^CX-/);
    expect(Number.isFinite(Date.parse(saved.receivedAt))).toBe(true);
  });

  it("ignores the honeypot field", () => {
    expect(parseCancelRequest({ company_website: "https://spam.example", name: "א", phone: "0501234567", area: "x" }).ignored).toBe(true);
  });
});
