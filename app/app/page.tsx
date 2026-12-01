import Link from "next/link";
import { Bar } from "@/components/game/Bar";
import { Character } from "@/components/game/Character";
import { DEMO_MARKERS, NeonMap } from "@/components/game/NeonMap";
import { Missions } from "@/components/app/Missions";
import { TodaySession, type CoachItem, type TodayItem } from "@/components/app/TodaySession";
import { getCoachToday, parisTodayLabel } from "@/lib/training/today";
import { CUSTOM_KEY, customToSession, estimateMinutes, parseCustom } from "@/lib/training/session";
import { getCareer, getMissions } from "@/lib/game/competition";
import { getAthlete } from "@/lib/game/profile";
import { createClient } from "@/lib/supabase/server";

const nf = new Intl.NumberFormat("fr-FR");

export default async function AccueilPage() {
  const a = (await getAthlete())!;
  const p = a.progress;
  const first = a.workoutsCompleted === 0;
  const supabase = await createClient();
  const missions = await getMissions(supabase, await getCareer(supabase, a.userId));

  // Séances perso : c'est l'une d'elles qui devient la séance du jour (la suivante de la dernière faite).
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const custom = parseCustom(user?.user_metadata?.[CUSTOM_KEY]).filter((c) => c.items.length > 0);
  let today: { items: TodayItem[]; start: number; coach: CoachItem | null } | null = null;
  if (custom.length) {
    const c = await getCoachToday(supabase, a.userId);
    const coach: CoachItem | null = c
      ? {
          name: c.session.focus,
          day: c.session.dayLabel,
          exercises: c.session.mainBlock.length,
          sets: c.session.mainBlock.reduce((n, it) => n + it.sets, 0),
          minutes: c.minutes,
          preview: c.session.mainBlock
            .slice(0, 4)
            .map((it) => `${it.name} ${it.sets}×${it.reps}`)
            .join(" — "),
          href: c.href,
        }
      : null;
    const { data: last } = await supabase
      .from("xp_events")
      .select("metadata")
      .eq("user_id", a.userId)
      .eq("source", "workout_completed")
      .like("metadata->>session_id", "perso-%")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    const lastId = String((last?.metadata as { session_id?: string } | null)?.session_id ?? "").replace(/^perso-/, "");
    const at = custom.findIndex((c) => c.id === lastId);
    today = {
      coach,
      start: at >= 0 ? (at + 1) % custom.length : 0,
      items: custom.map((c) => ({
        id: c.id,
        name: c.name || "Ma séance",
        exercises: c.items.length,
        sets: c.items.reduce((n, it) => n + it.sets, 0),
        minutes: estimateMinutes(customToSession(c)),
        preview: c.items
          .slice(0, 4)
          .map((it) => `${it.name} ${it.sets}×${it.reps}${it.kg ? ` · ${it.kg} kg` : ""}`)
          .join(" — "),
      })),
    };
  }

  return (
    <main className="screen">
      <p className="g-kicker pink rise">Saison 01 · L&apos;hiver des titans</p>

      <section className="g-panel player rise" style={{ ["--rank" as string]: p.rank.color }}>
        <div className="player-portrait">
          <Character rank={p.rank} level={p.level} platform={false} gender={a.gender} />
        </div>
        <div className="player-info">
          <p className="g-kicker">Rang {p.rank.name}</p>
          <p className="player-level">
            <small>Level</small>
            {p.level}
          </p>
          <p className="player-name">{a.username}</p>
          <Bar ratio={p.ratio} label="Progression vers le niveau suivant" />
          <p className="player-xp">
            {nf.format(p.xp)} / {nf.format(p.nextLevelXp)} XP
          </p>
          <p className="player-place">
            {a.gym ? (
              <>★ {a.gym.name}{a.gym.city ? ` · ${a.gym.city}` : ""}</>
            ) : (
              <Link href="/app/monde">Choisis ta salle pour entrer au classement</Link>
            )}
          </p>
        </div>
      </section>

      {today ? (
        <TodaySession items={today.items} start={today.start} coach={today.coach} today={parisTodayLabel()} />
      ) : (
        <>
          <Link href="/app/seance" className="g-btn xl block rise">
            <span className="g-key">A</span>
            {first ? "Lancer ma première séance" : "Démarrer ma séance"}
          </Link>
          <Link href="/app/seance/perso" className="g-link g-mono home-perso">
            Ou crée ta propre séance ›
          </Link>
        </>
      )}

      <section className="tiles rise" aria-label="Tes chiffres">
        <div className="g-panel tile gold">
          <span>XP total</span>
          <b>{nf.format(p.xp)}</b>
        </div>
        <div className="g-panel tile orange">
          <span>Série</span>
          <b>
            {a.streak}
            <small>j</small>
          </b>
        </div>
        <div className="g-panel tile green">
          <span>Séances</span>
          <b>{a.workoutsCompleted}</b>
        </div>
      </section>

      <Link href="/app/monde" className="g-panel radar-card rise" aria-label="Ouvrir la carte du monde">
        <div className="radar">
          <NeonMap seed={11} markers={DEMO_MARKERS.slice(0, 5)} title="Mini-carte" />
        </div>
        <div className="radar-text">
          <p className="g-kicker gold">Monde</p>
          <h2>Ton territoire t&apos;attend</h2>
          <p className="g-muted">Salles, spots et couronnes autour de toi.</p>
          <span className="g-link">Ouvrir la carte →</span>
        </div>
      </Link>

      {(!a.gym || a.equipment.length === 0) && (
        <section className="rise">
          <div className="g-panel-head">
            <h2>Pour bien démarrer</h2>
          </div>
          <ul className="quests">
            {!a.gym && (
              <li>
                <Link href="/app/monde" className="g-panel quest">
                  <span className="quest-icon">
                    <span>!</span>
                  </span>
                  <span>
                    <strong>Revendique ta salle</strong>
                    <p>Choisis ta salle principale pour entrer dans la course au titre de King ou Queen.</p>
                  </span>
                  <span className="g-tag">Carte</span>
                </Link>
              </li>
            )}
            {a.equipment.length === 0 && (
              <li>
                <Link href="/app/training/arsenal" className="g-panel quest">
                  <span className="quest-icon gold">
                    <span>★</span>
                  </span>
                  <span>
                    <strong>Équipe ton arsenal</strong>
                    <p>Coche les appareils de ta salle pour un programme sur mesure.</p>
                  </span>
                  <span className="g-tag">Arsenal</span>
                </Link>
              </li>
            )}
          </ul>
        </section>
      )}

      <Missions userId={a.userId} missions={missions} />
    </main>
  );
}
