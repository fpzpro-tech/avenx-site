import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { BackButton } from "@/components/app/BackButton";
import { CirclePulse } from "@/components/app/CirclePulse";
import { InstallPrompt } from "@/components/app/InstallPrompt";
import { LevelUp } from "@/components/app/LevelUp";
import { LiveBar } from "@/components/app/LiveBar";
import { NativeBridge } from "@/components/app/NativeBridge";
import { MarkInternal } from "@/components/site/AnalyticsTracker";
import { isAdmin } from "@/lib/admin";
import { TabBar } from "@/components/app/TabBar";
import { Bar } from "@/components/game/Bar";
import { RankEmblem } from "@/components/game/RankEmblem";
import { getAthlete } from "@/lib/game/profile";
import { getPremium } from "@/lib/premium/access";
import { getUnreadMessages } from "@/lib/chat/chat";
import { getUnseenReactions } from "@/lib/social/reactions";
import { createClient } from "@/lib/supabase/server";

// Chaque écran a son propre titre (« Training · AVENX »…) : c'est ce que Google Analytics
// affiche dans « Pages et écrans ». Un écran sans titre retomberait sur « AVENX ».
export const metadata: Metadata = { title: { template: "%s · AVENX", default: "AVENX" }, robots: { index: false } };

const nf = new Intl.NumberFormat("fr-FR");

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  // Profil, pastille des réactions et statut Premium lus en même temps.
  const [a, unseen, unread, premium, admin] = await Promise.all([
    getAthlete(),
    createClient().then(getUnseenReactions).catch(() => 0),
    createClient().then(getUnreadMessages).catch(() => 0),
    getPremium(),
    createClient().then(isAdmin).catch(() => false),
  ]);
  if (!a) redirect("/connexion");
  if (!a.username) redirect("/bienvenue");
  const gold = premium.premium && premium.source !== "beta";
  const p = a.progress;

  return (
    <div className="g-world">
      <header className="hud">
        <BackButton />
        <Link href="/app/profil" className="hud-id" style={{ ["--rank" as string]: p.rank.color }} aria-label="Mon profil">
          {a.avatarUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img className={gold ? "hud-photo prem" : "hud-photo"} src={a.avatarUrl} alt="" width={40} height={40} />
          ) : (
            <RankEmblem rank={p.rank} size={40} />
          )}
          <span className="hud-id-text">
            <b>Niv. {p.level}</b>
            <Bar ratio={p.ratio} label="XP du niveau" thin />
          </span>
        </Link>
        <div className="hud-counters">
          <div className="hud-counter xp">
            <span>XP</span>
            <b>{nf.format(p.xp)}</b>
          </div>
          <div className="hud-counter flame">
            <span>Série</span>
            <b>{a.streak}</b>
          </div>
          <div className="hud-counter">
            <span>Séances</span>
            <b>{a.workoutsCompleted}</b>
          </div>
        </div>
        <LiveBar />
      </header>
      {children}
      <InstallPrompt />
      <NativeBridge />
      {/* Compte admin : cet appareil est marqué « trafic interne » dans Google Analytics. */}
      {admin && <MarkInternal />}
      <CirclePulse userId={a.userId} gymId={a.gym?.id ?? null} />
      <LevelUp userId={a.userId} level={p.level} gender={a.gender} />
      <TabBar badges={{ "/app/social": unseen + unread }} />
    </div>
  );
}
