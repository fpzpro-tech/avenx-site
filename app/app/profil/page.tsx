import Link from "next/link";
import { InstallAppEntry } from "@/components/app/InstallPrompt";
import { LogoutButton } from "@/components/app/LogoutButton";
import { ProfileTabs } from "@/components/app/ProfileTabs";
import { ShareProfile } from "@/components/app/ShareProfile";
import { Bar } from "@/components/game/Bar";
import { AthleteBody } from "@/components/game/AthleteBody";
import { SceneDecor } from "@/components/game/SceneDecor";
import { StageTrack } from "@/components/game/StageTrack";
import { ProfilePhoto } from "@/components/app/ProfilePhoto";
import { GOAL_LABELS, LEVEL_LABELS, getAthlete } from "@/lib/game/profile";
import { computeTrophies, getCareer, getHallOfFame } from "@/lib/game/competition";
import { computeStats } from "@/lib/game/stats";
import { readProgram } from "@/lib/training/generate";
import { IdentityForm } from "@/components/app/IdentityForm";
import { PartnerEntry } from "@/components/app/PartnerEntry";
import { getPartnerPending } from "@/lib/social/partners";
import { isAdmin } from "@/lib/admin";
import { getPremium } from "@/lib/premium/access";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Mon profil" };

const nf = new Intl.NumberFormat("fr-FR");
const PLACES: Record<string, string> = {
  gym: "Salle",
  street_workout: "Spot",
  home: "Maison",
};

export default async function ProfilPage() {
  const a = (await getAthlete())!;
  const p = a.progress;
  const supabase = await createClient();
  const { premium, source } = await getPremium();
  // Doré seulement pour un vrai statut Premium (pas l'ouverture provisoire de la bêta).
  const gold = premium && source !== "beta";
  const [career, hall, prog, admin, fiche, pending] = await Promise.all([
    getCareer(supabase, a.userId),
    a.gym ? getHallOfFame(supabase, a.gym.id) : Promise.resolve(null),
    supabase
      .from("ai_weekly_programs")
      .select("id, program_json")
      .eq("user_id", a.userId)
      .order("week_number", { ascending: false })
      .order("generated_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    isAdmin(supabase),
    supabase.from("partner_profiles").select("visible, adult_confirmed").eq("user_id", a.userId).maybeSingle(),
    getPartnerPending(supabase),
  ]);
  const sessions = prog.data ? (readProgram(prog.data.program_json)?.sessions.length ?? 0) : 0;
  const trophies = computeTrophies({
    career,
    level: p.level,
    streak: a.streak,
    sessionsPerWeek: a.sessionsPerWeek,
    programSessions: prog.data && sessions ? { programId: String(prog.data.id), count: sessions } : null,
    wasChampion: (hall ?? []).some((h) => h.king?.is_self || h.queen?.is_self || h.leader?.is_self),
  });

  return (
    <main className="screen">
      <section className="g-panel locker-stage rise" style={{ ["--rank" as string]: p.rank.color }}>
        <div className="locker-id">
          <span className="g-tag" style={{ ["--rank" as string]: p.rank.color }}>
            {p.rank.name} · Niv. {p.level}
          </span>
          <h1 className={gold ? "prem-name" : undefined}>{a.username}</h1>
          <div style={{ width: 170 }}>
            <Bar ratio={p.ratio} label="Progression vers le niveau suivant" />
          </div>
          <span className="g-mono g-muted">
            {nf.format(p.xp)} XP · encore {nf.format(p.remaining)}
          </span>
        </div>
        <div className="locker-emblem">
          <ProfilePhoto userId={a.userId} current={a.avatarUrl} rankColor={p.rank.color} premium={premium} gold={gold} />
        </div>
        <AthleteBody rank={p.rank} level={p.level} gender={a.gender} />
        <SceneDecor level={p.level} />
      </section>

      <StageTrack level={p.level} />

      <InstallAppEntry />

      <PartnerEntry
        premium={premium}
        active={Boolean(fiche.data?.visible && fiche.data?.adult_confirmed)}
        pending={pending ?? 0}
      />

      <IdentityForm userId={a.userId} gender={a.gender} age={a.age} />

      <div className="gm-actions rise">
        <Link href="/app/stats" className={`g-btn ${premium ? "gold" : "ghost"}`}>
          Mes statistiques{premium ? "" : " ★"}
        </Link>
        {a.username && <ShareProfile username={a.username} />}
        <Link href="/app/premium" className={`g-btn ${premium ? "ghost" : "gold"}`}>
          {premium ? "Mon Premium" : "Passer Premium ★"}
        </Link>
        <Link href="/app/profil/confidentialite" className="g-btn ghost">
          Confidentialité
        </Link>
        {admin && (
          <Link href="/app/admin" className="g-btn pink">
            Back-office
          </Link>
        )}
      </div>

      <div className="rise">
        <ProfileTabs stats={computeStats(a)} level={p.level} trophies={trophies} />
      </div>

      <section className="rise">
        <div className="g-panel-head">
          <h2>Fiche athlète</h2>
          <Link href="/bienvenue" className="g-link g-mono">
            Modifier
          </Link>
        </div>
        <dl className="sheet">
          <div>
            <dt>{a.goals.length > 1 ? "Objectifs" : "Objectif"}</dt>
            <dd>{a.goals.map((g) => GOAL_LABELS[g]).filter(Boolean).join(", ") || "À définir"}</dd>
          </div>
          <div>
            <dt>Niveau</dt>
            <dd>{LEVEL_LABELS[a.level ?? ""] ?? "À définir"}</dd>
          </div>
          <div>
            <dt>Terrain</dt>
            <dd>{a.places.map((x) => PLACES[x]).join(" + ") || "À définir"}</dd>
          </div>
          <div>
            <dt>Séances / sem.</dt>
            <dd>{a.sessionsPerWeek ?? "?"}</dd>
          </div>
        </dl>
      </section>

      <section className="rise" style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 10 }}>
        <p className="g-mono g-muted">{a.email}</p>
        <LogoutButton />
      </section>
    </main>
  );
}
