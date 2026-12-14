import type { Metadata } from "next";
import { LegalPage } from "@/components/site/LegalPage";

export const metadata: Metadata = {
  title: "Supprimer son compte AVENX",
  description: "Comment supprimer ton compte AVENX et toutes tes données, depuis l'app ou par e-mail.",
  alternates: { canonical: "/suppression-compte" },
};

export default async function SuppressionComptePage({ searchParams }: { searchParams: Promise<{ ok?: string }> }) {
  const { ok } = await searchParams;
  return (
    <LegalPage
      kicker="Ton compte"
      title={ok ? "Ton compte a été supprimé" : "Supprimer ton compte AVENX"}
      intro={
        ok
          ? "Ton compte et toutes tes données AVENX ont été effacés. Merci d'avoir fait partie de la communauté."
          : "Tu peux effacer ton compte et toutes tes données à tout moment, sans justification."
      }
      sections={[
        {
          title: "Depuis l'app (le plus rapide)",
          body: (
            <ol>
              <li>Ouvre AVENX (app iPhone, Android ou www.avenx.fr) et connecte-toi.</li>
              <li>Va dans Profil &gt; Confidentialité.</li>
              <li>Touche « Supprimer mon compte », tape SUPPRIMER et confirme.</li>
            </ol>
          ),
        },
        {
          title: "Par e-mail",
          body: (
            <p>
              Écris à{" "}
              <a className="g-link" href="mailto:contact@avenx.app?subject=Suppression%20de%20mon%20compte">
                contact@avenx.app
              </a>{" "}
              depuis l&apos;adresse de ton compte. Nous supprimons le compte sous 30 jours au plus tard et te le confirmons.
            </p>
          ),
        },
        {
          title: "Ce qui est effacé",
          body: (
            <p>
              Tout : compte, profil, photo, séances, programmes, XP, missions, amis, réactions, messages, fiche binôme. Les photos
              de spots que tu as partagées peuvent rester visibles, sans ton nom. Les factures Stripe sont gardées le temps
              exigé par la loi.
            </p>
          ),
        },
        {
          title: "Ton abonnement Premium",
          body: (
            <p>
              Un abonnement pris sur le site (Stripe) est arrêté automatiquement. Un abonnement pris dans l&apos;App Store ou
              Google Play doit être résilié par toi dans les abonnements de ton compte Apple ou Google : sans ça, il reste
              facturé.
            </p>
          ),
        },
      ]}
    />
  );
}
