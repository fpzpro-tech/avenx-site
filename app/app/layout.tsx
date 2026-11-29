import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { TabBar } from "@/components/app/TabBar";
import { getAthlete } from "@/lib/game/profile";
import "./app.css";

export const metadata: Metadata = { title: "AVENX", robots: { index: false } };

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const athlete = await getAthlete();
  if (!athlete) redirect("/connexion");
  if (!athlete.username) redirect("/bienvenue");

  return (
    <div className="ax">
      <header className="ax-top">
        <span className="ax-wordmark small">AVENX</span>
        <span className="ax-chip" style={{ ["--rank" as string]: athlete.progress.rank.color }}>
          Niv. {athlete.progress.level} · {athlete.progress.rank.name}
        </span>
      </header>
      <main className="ax-main">{children}</main>
      <TabBar />
    </div>
  );
}
