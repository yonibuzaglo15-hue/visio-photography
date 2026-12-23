import LegalPage from "@/src/legal/LegalPage";

export const metadata = {
  title: "התשלום בוטל · VISIO Photography",
  description: "התשלום לא הושלם",
};

export default function CheckoutCancelPage() {
  return (
    <LegalPage kicker="PAYMENT" title="התשלום לא הושלם">
      <p>ההזמנה נשמרה, והתשלום לא סומן כשולם. אפשר לחזור לטופס או ליצור קשר בוואטסאפ.</p>
      <p><a href="/#booking">חזרה להזמנה</a></p>
    </LegalPage>
  );
}
