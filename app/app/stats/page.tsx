import { PremiumGate } from "@/components/app/PremiumGate";
import { getPremium } from "@/lib/premium/access";
import Link from "next/link";
import { ColumnChart } from "@/components/app/Charts";
import { RecordsPanel } from "@/components/app/RecordsPanel";
import { getHistory, records, summary30, weekly } from "@/lib/game/history";
import { getAthlete } from "@/lib/game/profile";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Statistiques" };

const nf = new Intl.NumberFormat("fr-FR");
const fmtDay = (d: string) =>
  new Date(`${d}T12:00:00Z`).toLocaleDateString("fr-FR", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });

export default async function StatsPage() {
  if (!(await getPremium()).premium) {
    return (
      <main className="screen">
        <div className="screen-title rise">
          <h1>Statistiques</h1>
        </div>
        <PremiumGate feature="stats" />
      </main>
    );
  }
  const a = (await getAthlete())!;
  const supabase = await createClient();
  const history = await getHistory(supabase, a.userId);
  const s = summary30(history);
  const weeks = weekly(history);
  const recs = records(history);
  const cols = (k: "sessions" | "volume") =>
    weeks.map((w) => ({
      label: new Date(`${w.start}T12:00:00Z`).toLocaleDateString("fr-FR", { day: "numeric", month: "numeric", timeZone: "UTC" }),
      sub: `semaine du ${new Date(`${w.start}T12:00:00Z`).toLocaleDateString("fr-FR", { day: "numeric", month: "long", timeZone: "UTC" })}`,
      value: w[k],
    }));
  const hasVolume = weeks.some((w) => w.volume > 0);

  return (
    <main className="screen">
      <div className="screen-title rise">
        <h1>Statistiques</h1>
        <Link href="/app/profil" className="g-tag">
          ← Profil
        </Link>
      </div>

      {history.length === 0 ? (
        <section className="g-panel pad rise">
          <p className="g-kicker">Aucune séance</p>
          <p className="g-muted" style={{ margin: "6px 0 12px" }}>
            Tes courbes, tes records et ton historique apparaissent dès ta première séance.
          </p>
          <Link href="/app/seance" className="g-btn gold">
            Lancer une séance
          </Link>
        </section>
      ) : (
        <>
          <p className="g-kicker rise">30 derniers jours</p>
          <section className="tiles stats-tiles rise" aria-label="30 derniers jours">
            <div className="g-panel tile">
              <span>Séances</span>
              <b>{s.sessions}</b>
            </div>
            <div className="g-panel tile green">
              <span>Volume</span>
              <b>
                {s.volume >= 10000 ? nf.format(Math.round(s.volume / 100) / 10) : nf.format(s.volume)}
                <small>{s.volume >= 10000 ? "t" : "kg"}</small>
              </b>
            </div>
            <div className="g-panel tile gold">
              <span>Records</span>
              <b>{s.records}</b>
            </div>
          </section>

          <section className="g-panel pad rise">
            <ColumnChart data={cols("sessions")} unit="séances" title="Séances par semaine" />
          </section>
          {hasVolume && (
            <section className="g-panel pad rise">
              <ColumnChart data={cols("volume")} unit="kg" title="Volume soulevé par semaine" />
            </section>
          )}

          {recs.length > 0 && (
            <section className="rise">
              <div className="g-panel-head">
                <h2>Records personnels</h2>
                <span className="g-mono g-muted">{recs.length} exercices</span>
              </div>
              <RecordsPanel list={recs} />
            </section>
          )}

          <section className="rise">
            <div className="g-panel-head">
              <h2>Historique</h2>
              <span className="g-mono g-muted">{history.length} séances</span>
            </div>
            <ul className="hist">
              {history.slice(0, 12).map((h, i) => (
                <li key={i} className="g-panel">
                  <span className="hist-date">{fmtDay(h.date)}</span>
                  <span className="hist-main">
                    <strong>{h.title}</strong>
                    <small>
                      {[
                        h.minutes ? `${h.minutes} min` : null,
                        h.sets ? `${h.sets} séries` : null,
                        h.volume ? `${nf.format(h.volume)} kg` : null,
                        h.web ? null : "app iPhone",
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </small>
                  </span>
                  {h.records > 0 && <span className="g-tag g-xp">{h.records} record{h.records > 1 ? "s" : ""}</span>}
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
    </main>
  );
}
