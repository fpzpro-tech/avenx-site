import Link from "next/link";
import { ExportData, PrivacyForm } from "@/components/app/PrivacyForm";
import { CookieSettingsLink } from "@/components/site/CookieConsent";
import { getAthlete } from "@/lib/game/profile";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Confidentialité" };

export default async function PrivacyPage() {
  const a = (await getAthlete())!;
  const supabase = await createClient();
  const { data } = await supabase
    .from("public_profiles")
    .select("is_public, hide_leaderboard_activity")
    .eq("user_id", a.userId)
    .maybeSingle();

  return (
    <main className="screen">
      <div className="screen-title rise">
        <h1>Confidentialité</h1>
        <Link href="/app/profil" className="g-tag">
          ← Profil
        </Link>
      </div>

      <section className="rise">
        <PrivacyForm userId={a.userId} isPublic={data?.is_public ?? true} hideActivity={data?.hide_leaderboard_activity ?? false} />
      </section>

      <section className="g-panel pad rise priv-info">
        <p className="g-kicker">Ce qui n&apos;est jamais public</p>
        <ul>
          <li>Ta position : la carte s&apos;en sert seulement sur ton téléphone pour se centrer, elle n&apos;est ni enregistrée par AVENX ni montrée aux autres.</li>
          <li>Ton e-mail, ton âge, ton poids et ta taille.</li>
          <li>Le détail de tes séries et de tes charges : seuls les totaux comptent pour les classements.</li>
        </ul>
      </section>

      <section className="g-panel pad rise priv-info">
        <p className="g-kicker">Tes données</p>
        <p className="g-muted">
          Récupère tout ce qu&apos;AVENX garde sur toi (profil, séances, programmes, XP, missions) dans un fichier. Pour
          supprimer ton compte, envoie une demande depuis « Retours » dans l&apos;app iPhone.
        </p>
        <div className="gm-actions" style={{ marginTop: 12 }}>
          <ExportData userId={a.userId} email={a.email} />
        </div>
      </section>

      <section className="g-panel pad rise priv-info">
        <p className="g-kicker">Mesure d&apos;audience</p>
        <p className="g-muted">
          Google Analytics ne se charge que si tu l&apos;as accepté, pour savoir quelles pages servent. Aucune pub, aucune
          revente. Tu peux changer d&apos;avis quand tu veux.
        </p>
        <div className="gm-actions" style={{ marginTop: 12 }}>
          <CookieSettingsLink className="g-btn ghost" />
        </div>
      </section>
    </main>
  );
}
