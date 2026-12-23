"use client";

import { useState } from "react";

export default function CancelForm() {
  const [form, setForm] = useState({ name: "", phone: "", email: "", area: "", reason: "", company_website: "" });
  const [error, setError] = useState("");
  const [done, setDone] = useState(null);
  const [sending, setSending] = useState(false);

  const set = (key) => (event) => setForm((current) => ({ ...current, [key]: event.target.value }));

  async function onSubmit(event) {
    event.preventDefault();
    setSending(true);
    setError("");
    try {
      const response = await fetch("/api/cancel-subscription", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.success) {
        setError(data.error || "לא הצלחנו לשלוח את בקשת הביטול.");
        return;
      }
      if (data.ignored) return;
      setDone(data);
    } catch {
      setError("לא הצלחנו לשלוח את בקשת הביטול.");
    } finally {
      setSending(false);
    }
  }

  if (done) {
    return (
      <div className="visio-cancel-confirm">
        <p>בקשת הביטול התקבלה.</p>
        <p>מספר אסמכתא: <strong>{done.reference}</strong></p>
        <p>הביטול ייכנס לתוקף תוך 3 ימי עסקים וללא דמי ביטול</p>
      </div>
    );
  }

  return (
    <form className="visio-form-body" onSubmit={onSubmit}>
      <label className="visio-label" htmlFor="cancel-name">שם</label>
      <input id="cancel-name" className="visio-input" value={form.name} onChange={set("name")} required />
      <label className="visio-label" htmlFor="cancel-phone">טלפון</label>
      <input id="cancel-phone" className="visio-input" value={form.phone} onChange={set("phone")} required dir="ltr" />
      <label className="visio-label" htmlFor="cancel-email">אימייל (לא חובה)</label>
      <input id="cancel-email" className="visio-input" type="email" value={form.email} onChange={set("email")} dir="ltr" />
      <label className="visio-label" htmlFor="cancel-area">נכס / אזור</label>
      <input id="cancel-area" className="visio-input" value={form.area} onChange={set("area")} required />
      <label className="visio-label" htmlFor="cancel-reason">סיבה (לא חובה)</label>
      <textarea id="cancel-reason" className="visio-input" rows={3} value={form.reason} onChange={set("reason")} />
      <label className="visio-honeypot" htmlFor="cancel-company-website">
        אתר
        <input id="cancel-company-website" name="company_website" tabIndex={-1} autoComplete="off" value={form.company_website} onChange={set("company_website")} />
      </label>
      {error && <p className="visio-notice" role="alert">{error}</p>}
      <button className="visio-btn" type="submit" disabled={sending}>{sending ? "שולח..." : "שליחת בקשת ביטול"}</button>
    </form>
  );
}
