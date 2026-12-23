import { readFileSync } from "node:fs";
import { join } from "node:path";
import LegalPage from "@/src/legal/LegalPage";
import PromoTerms from "@/src/legal/PromoTerms";
import SubscriptionNotice from "@/src/legal/SubscriptionNotice";

const SOURCE = readFileSync(join(process.cwd(), "src/legal/promo-signature.md"), "utf8");

export const metadata = {
  title: "תקנון מבצע: חודש סיור וירטואלי עלינו · VISIO Photography",
  description: "תקנון מבצע חודש סיור וירטואלי עלינו לחבילת VISIO Signature",
};

export default function SignaturePromoPage() {
  return (
    <LegalPage kicker="PROMO" title={'תקנון מבצע "חודש סיור וירטואלי עלינו" – חבילת VISIO Signature'}>
      <SubscriptionNotice />
      <div className="visio-legal-downloads">
        <a className="visio-btn" href="/legal/promo-signature.pdf">הורדת תקנון המבצע</a>
      </div>
      <PromoTerms source={SOURCE} />
      <p><a href="/cancel">ביטול מנוי</a></p>
    </LegalPage>
  );
}
