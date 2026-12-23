import LegalPage from "@/src/legal/LegalPage";

export const metadata = {
  title: "אישור תשלום · VISIO Photography",
  description: "התשלום מתעדכן רק אחרי אישור של Grow",
};

export default function CheckoutSuccessPage() {
  return (
    <LegalPage kicker="PAYMENT" title="התשלום בבדיקה">
      <p>אם התשלום הושלם, ההזמנה תסומן כשולמה רק אחרי שאישרנו את הודעת Grow בשרת. אפשר לחזור לדף הבית.</p>
      <p><a href="/">חזרה לאתר</a></p>
    </LegalPage>
  );
}
