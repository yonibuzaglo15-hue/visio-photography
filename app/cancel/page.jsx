import LegalPage from "@/src/legal/LegalPage";
import CancelForm from "@/src/legal/CancelForm";

export const metadata = {
  title: "ביטול מנוי · VISIO Photography",
  description: "ביטול מנוי הסיור הווירטואלי של VISIO",
};

export default function CancelPage() {
  return (
    <LegalPage kicker="CANCEL" title="ביטול מנוי">
      <p>
        אפשר לבטל את מנוי הסיור הווירטואלי בכל עת בטופס הזה, בוואטסאפ 053-352-3379, במייל yoni@visioisrael.com, או בהודעה בכתב.
      </p>
      <CancelForm />
    </LegalPage>
  );
}
