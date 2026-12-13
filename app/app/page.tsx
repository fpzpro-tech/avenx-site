import Link from "next/link";
import { Bar } from "@/components/game/Bar";
import { AthleteBody } from "@/components/game/AthleteBody";
import { ActiveAthletes } from "@/components/app/ActiveAthletes";
import { getActiveAthletes } from "@/lib/social/active";
import { NewcomersCard } from "@/components/app/NewcomersCard";
import { getGymNewcomers } from "@/lib/social/newcomers";
import { DEMO_MARKERS, NeonMap } from "@/components/game/NeonMap";
import { Missions } from "@/components/app/Missions";
import { RotatingMissions } from "@/components/app/RotatingMissions";
import { getRotation } from "@/lib/challenges/rotation";
import { TodaySession, type CoachItem, type TodayItem } from "@/components/app/TodaySession";
import { getCoachToday, getPersoToday, parisWeek, parisTodayLabel } from "@/lib/training/today";
import { CUSTOM_KEY, parseCustom } from "@/lib/training/session";
import { getCareer, getMissions } from "@/lib/game/competition";
import { getAthlete } from "@/lib/game/profile";
import { createClient, getAuthUser } from "@/lib/supabase/server";

// Même dossier que app/app/layout.tsx : le modèle « %s · AVENX » ne s'applique pas ici.
export const metadata = { title: "Accueil · AVENX" };

const nf = new Intl.NumberFormat("fr-FR");

export default async function AccueilPage() {
  const [a, supabase, user] = await Promise.all([getAthlete().then((x) => x!), createClient(), getAuthUser()]);
  const p = a.progress;
  const first = a.workoutsCompleted === 0;
  // Séances perso : c'est l'une d'elles qui devient la séance du jour (la suivante de la dernière faite).
  const custom = parseCustom(user?.user_metadata?.[CUSTOM_KEY]).filter((c) => c.items.length > 0);
  // Toutes les lectures de l'accueil partent en même temps.
  // Défis tournants ; les anciennes missions fixes restent en secours tant que la banque n'est pas en base.
  const [missions, active, newcomers, coachToday, persoToday] = await Promise.all([
    getRotation(supabase, a).then(async (r) => r ?? (await getMissions(supabase, await getCareer(supabase, a.userId)))),
    getActiveAthletes(supabase, a.userId),
    a.gym ? getGymNewcomers(supabase, { limit: 4 }) : Promise.resolve(null),
    custom.length ? getCoachToday(supabase, a.userId) : Promise.resolve(null),
    custom.length ? getPersoToday(supabase, a.userId, custom) : Promise.resolve(null),
  ]);

  let today: { items: TodayItem[]; start: number; coach: CoachItem | null } | null = null;
  if (persoToday) {
    const c = coachToday;
    const coach: CoachItem | null = c
      ? {
          name: c.session.focus,
          day: c.weekday >= 0 ? parisWeek().labels[c.weekday] : c.session.dayLabel,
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
    today = { coach, ...persoToday };
  }

  return (
    <main className="screen">
      <p className="g-kicker pink rise">Saison 01 · L&apos;hiver des titans</p>

      <section className="g-panel player rise" style={{ ["--rank" as string]: p.rank.color }}>
        <div className="player-portrait">
          <AthleteBody rank={p.rank} level={p.level} platform={false} gender={a.gender} crop="buste" />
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

      {a.gym && newcomers && <NewcomersCard data={newcomers} gymName={a.gym.name} />}

      <ActiveAthletes athletes={active} />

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

      {Array.isArray(missions) ? <Missions userId={a.userId} missions={missions} /> : <RotatingMissions rotation={missions} compact />}
    </main>
  );
}
