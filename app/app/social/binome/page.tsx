import { PremiumGate } from "@/components/app/PremiumGate";
import { getPremium } from "@/lib/premium/access";
import { PartnerHub } from "@/components/app/PartnerHub";
import { getAthlete } from "@/lib/game/profile";
import { loadPartners } from "@/lib/social/partners";
import { createClient } from "@/lib/supabase/server";

type Props = { searchParams: Promise<{ vue?: string; zone?: string; creneau?: string }> };

export default async function BinomePage({ searchParams }: Props) {
  if (!(await getPremium()).premium) {
    return (
      <main className="screen">
        <div className="screen-title rise">
          <h1>Trouve ton binôme</h1>
        </div>
        <PremiumGate feature="binome" />
      </main>
    );
  }
  const sp = await searchParams;
  const me = (await getAthlete())!;
  const scope = sp.zone === "ville" ? "city" : "gym";
  const slot = sp.creneau && /^[a-z]{3}-(matin|midi|soir)$/.test(sp.creneau) ? sp.creneau : null;
  const data = await loadPartners(await createClient(), me.userId, scope, slot);
  const vue = sp.vue === "demandes" || sp.vue === "binomes" || sp.vue === "fiche" ? sp.vue : "propositions";

  return (
    <main className="screen">
      <div className="screen-title rise">
        <h1>Trouve ton binôme</h1>
      </div>
      {!data.installed ? (
        <section className="g-panel pad rise">
          <p className="g-kicker gold">Bientôt disponible</p>
          <p className="g-muted">La recherche de binôme arrive très vite. Reviens dans quelques jours.</p>
        </section>
      ) : (
        <PartnerHub
          me={{ goal: me.goal, level: me.level, gym: me.gym ? { id: me.gym.id, name: me.gym.name, city: me.gym.city } : null }}
          profile={data.profile}
          candidates={data.candidates}
          inbox={data.inbox}
          vue={data.profile?.visible ? vue : "fiche"}
          scope={scope}
          slot={slot}
        />
      )}
    </main>
  );
}
