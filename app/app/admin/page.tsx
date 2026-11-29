import Link from "next/link";
import { notFound } from "next/navigation";
import {
  FeedbackActions,
  NewSpotActions,
  SpotPhotoActions,
  SpotUpdateActions,
  UserFeedbackActions,
} from "@/components/admin/AdminActions";
import { isAdmin, type BetaFeedback } from "@/lib/admin";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Back-office" };

const TABS = [
  { id: "apercu", label: "Aperçu" },
  { id: "moderation", label: "Modérer" },
  { id: "retours", label: "Retours" },
  { id: "erreurs", label: "Erreurs" },
] as const;
type Tab = (typeof TABS)[number]["id"];

const nf = new Intl.NumberFormat("fr-FR");
const daysAgo = (n: number) => new Date(new Date().getTime() - n * 86400000).toISOString();
const when = (d: string) =>
  new Date(d).toLocaleString("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris" });

export default async function AdminPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const supabase = await createClient();
  if (!(await isAdmin(supabase))) notFound();
  const raw = (await searchParams).tab;
  const tab: Tab = TABS.some((t) => t.id === raw) ? (raw as Tab) : "apercu";

  return (
    <main className="screen admin">
      <div className="screen-title rise">
        <h1>Back-office</h1>
        <span className="g-tag" style={{ ["--rank" as string]: "var(--pink)" }}>
          Admin
        </span>
      </div>
      <nav className="prog-days adm-tabs" aria-label="Sections">
        {TABS.map((t) => (
          <Link key={t.id} href={`/app/admin?tab=${t.id}`} className={t.id === tab ? "on" : ""} aria-current={t.id === tab ? "page" : undefined}>
            <b>{t.label}</b>
          </Link>
        ))}
      </nav>
      {tab === "apercu" && <Overview />}
      {tab === "moderation" && <Moderation />}
      {tab === "retours" && <Feedback />}
      {tab === "erreurs" && <Errors />}
    </main>
  );
}

async function Overview() {
  const supabase = await createClient();
  const week = daysAgo(7);
  const month = daysAgo(30);
  const count = (q: PromiseLike<{ count: number | null }>) => Promise.resolve(q).then((r) => r.count ?? 0);
  const [athletes, newAthletes, sessions7, sessions30, spots, updates, photos, newSpots, beta, reviews] = await Promise.all([
    count(supabase.from("public_profiles").select("user_id", { count: "exact", head: true })),
    count(supabase.from("public_profiles").select("user_id", { count: "exact", head: true }).gte("created_at", week)),
    count(supabase.from("workout_sessions").select("id", { count: "exact", head: true }).gte("performed_at", week)),
    count(supabase.from("workout_sessions").select("id", { count: "exact", head: true }).gte("performed_at", month)),
    count(supabase.from("spots").select("id", { count: "exact", head: true }).eq("verified", true)),
    count(supabase.from("spot_updates").select("id", { count: "exact", head: true }).eq("status", "pending")),
    count(supabase.from("spot_photos").select("id", { count: "exact", head: true }).eq("status", "pending")),
    count(supabase.from("spots").select("id", { count: "exact", head: true }).eq("verified", false)),
    supabase.rpc("avenx_admin_beta_dashboard_stats").then((r) => (r.data ?? {}) as Record<string, number>),
    count(supabase.from("user_feedback").select("id", { count: "exact", head: true }).eq("status", "new")),
  ]);
  const toModerate = updates + photos + newSpots;

  return (
    <>
      <p className="g-kicker rise">Communauté</p>
      <section className="tiles rise">
        <div className="g-panel tile">
          <span>Athlètes</span>
          <b>{nf.format(athletes)}</b>
        </div>
        <div className="g-panel tile">
          <span>Spots</span>
          <b>{nf.format(spots)}</b>
        </div>
        <div className="g-panel tile orange">
          <span>Retours</span>
          <b>{nf.format((beta.open_count ?? 0) + reviews)}</b>
        </div>
      </section>
      <p className="g-kicker rise">7 derniers jours</p>
      <section className="tiles rise">
        <div className="g-panel tile green">
          <span>Inscrits</span>
          <b>{nf.format(newAthletes)}</b>
        </div>
        <div className="g-panel tile gold">
          <span>Séances</span>
          <b>{nf.format(sessions7)}</b>
        </div>
        <div className="g-panel tile">
          <span>Sur 30 j</span>
          <b>{nf.format(sessions30)}</b>
        </div>
      </section>

      <section className="rise">
        <div className="g-panel-head">
          <h2>À traiter</h2>
        </div>
        <ul className="quests">
          <li>
            <Link href="/app/admin?tab=moderation" className="g-panel quest">
              <span className="quest-icon">
                <span>{toModerate}</span>
              </span>
              <span>
                <strong>Contributions à valider</strong>
                <p>
                  {photos + updates} photo{photos + updates > 1 ? "s" : ""} · {newSpots} nouveau{newSpots > 1 ? "x" : ""} spot
                  {newSpots > 1 ? "s" : ""}
                </p>
              </span>
              <span className="g-tag">Ouvrir</span>
            </Link>
          </li>
          <li>
            <Link href="/app/admin?tab=retours" className="g-panel quest">
              <span className="quest-icon violet">
                <span>{(beta.open_count ?? 0) + reviews}</span>
              </span>
              <span>
                <strong>Retours bêta et avis</strong>
                <p>
                  {beta.p0_open ?? 0} P0 · {beta.p1_open ?? 0} P1 · {beta.bug_count ?? 0} bugs signalés au total
                </p>
              </span>
              <span className="g-tag">Ouvrir</span>
            </Link>
          </li>
        </ul>
      </section>

      <section className="g-panel pad locked rise">
        <p className="g-kicker">Prochainement</p>
        <p className="g-muted" style={{ marginTop: 6 }}>
          Barème d&apos;XP, missions, signalements d&apos;utilisateurs et sanctions anti-triche. Ils demandent de nouvelles
          règles dans la base, prévues avec l&apos;étape sécurité.
        </p>
      </section>
    </>
  );
}

async function Moderation() {
  const supabase = await createClient();
  const [updates, photos, spots] = await Promise.all([
    supabase.from("spot_updates").select("id, spot_id, spot_name_snapshot, spot_city_snapshot, update_type, proposed_image_url, comment, created_at").eq("status", "pending").order("created_at").limit(50),
    supabase.from("spot_photos").select("id, spot_id, image_url, created_at").eq("status", "pending").order("created_at").limit(50),
    supabase.from("spots").select("id, name, city, address, description, image_url, created_at").eq("verified", false).order("created_at").limit(50),
  ]);
  const u = updates.data ?? [];
  const p = photos.data ?? [];
  const s = spots.data ?? [];

  return (
    <>
      {u.length + p.length + s.length === 0 && (
        <p className="g-panel pad g-muted rise">Rien à modérer. Toutes les contributions sont traitées.</p>
      )}
      {u.length > 0 && (
        <section className="rise">
          <div className="g-panel-head">
            <h2>Photos et corrections</h2>
            <span className="g-mono g-muted">{u.length}</span>
          </div>
          <ul className="adm-list">
            {u.map((x) => (
              <li key={x.id} className={`g-panel adm-card${x.proposed_image_url ? "" : " solo"}`}>
                {x.proposed_image_url && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={x.proposed_image_url} alt={`Photo proposée pour ${x.spot_name_snapshot ?? "le spot"}`} loading="lazy" />
                )}
                <div>
                  <p className="g-kicker">{x.update_type === "photo_update" ? "Nouvelle photo" : "Correction"}</p>
                  <strong>{x.spot_name_snapshot ?? x.spot_id}</strong>
                  <small>
                    {[x.spot_city_snapshot, when(x.created_at)].filter(Boolean).join(" · ")}
                  </small>
                  {x.comment && <p className="g-muted">« {x.comment} »</p>}
                  <SpotUpdateActions id={x.id} spotId={x.spot_id} imageUrl={x.update_type === "photo_update" ? x.proposed_image_url : null} />
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
      {p.length > 0 && (
        <section className="rise">
          <div className="g-panel-head">
            <h2>Photos de la galerie</h2>
            <span className="g-mono g-muted">{p.length}</span>
          </div>
          <ul className="adm-list">
            {p.map((x) => (
              <li key={x.id} className="g-panel adm-card">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={x.image_url} alt="Photo proposée" loading="lazy" />
                <div>
                  <strong>{x.spot_id}</strong>
                  <small>{when(x.created_at)}</small>
                  <SpotPhotoActions id={x.id} />
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
      {s.length > 0 && (
        <section className="rise">
          <div className="g-panel-head">
            <h2>Nouveaux spots</h2>
            <span className="g-mono g-muted">{s.length}</span>
          </div>
          <ul className="adm-list">
            {s.map((x) => (
              <li key={x.id} className={`g-panel adm-card${x.image_url ? "" : " solo"}`}>
                {x.image_url && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={x.image_url} alt={x.name ?? "Spot"} loading="lazy" />
                )}
                <div>
                  <strong>{x.name ?? x.id}</strong>
                  <small>{[x.address, x.city, when(x.created_at)].filter(Boolean).join(" · ")}</small>
                  {x.description && <p className="g-muted">{x.description}</p>}
                  <NewSpotActions id={x.id} />
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

const TYPE_LABEL: Record<string, string> = {
  bug: "Bug",
  program_inconsistency: "Programme",
  premium_issue: "Premium",
  suggestion: "Idée",
};

async function Feedback() {
  const supabase = await createClient();
  const [beta, reviews] = await Promise.all([
    supabase.rpc("avenx_admin_list_beta_feedbacks", { p_limit: 80 }),
    supabase.from("user_feedback").select("id, type, message, rating, status, created_at").order("created_at", { ascending: false }).limit(40),
  ]);
  const list = (Array.isArray(beta.data) ? beta.data : []) as BetaFeedback[];
  const open = list.filter((f) => f.status !== "handled");
  const done = list.filter((f) => f.status === "handled");
  const r = reviews.data ?? [];

  return (
    <>
      <section className="rise">
        <div className="g-panel-head">
          <h2>Retours bêta ouverts</h2>
          <span className="g-mono g-muted">{open.length}</span>
        </div>
        {open.length === 0 ? (
          <p className="g-muted">Aucun retour en attente.</p>
        ) : (
          <ul className="adm-list">
            {open.map((f) => (
              <FeedbackItem key={f.id} f={f} />
            ))}
          </ul>
        )}
      </section>
      {r.length > 0 && (
        <section className="rise">
          <div className="g-panel-head">
            <h2>Avis des utilisateurs</h2>
            <span className="g-mono g-muted">{r.filter((x) => x.status === "new").length} non lus</span>
          </div>
          <ul className="adm-list">
            {r.map((x) => (
              <li key={x.id} className="g-panel adm-card text">
                <div>
                  <p className="g-kicker">
                    {x.type ?? "Avis"}
                    {x.rating ? ` · ${"★".repeat(Math.max(0, Math.min(5, x.rating)))}` : ""}
                  </p>
                  <p>{x.message}</p>
                  <small>{when(x.created_at)}</small>
                </div>
                <UserFeedbackActions id={x.id} status={x.status} />
              </li>
            ))}
          </ul>
        </section>
      )}
      {done.length > 0 && (
        <section className="rise">
          <div className="g-panel-head">
            <h2>Traités</h2>
            <span className="g-mono g-muted">{done.length}</span>
          </div>
          <ul className="adm-list">
            {done.slice(0, 20).map((f) => (
              <FeedbackItem key={f.id} f={f} />
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

function FeedbackItem({ f }: { f: BetaFeedback }) {
  return (
    <li className="g-panel adm-card text">
      <div>
        <p className="g-kicker">
          {TYPE_LABEL[f.feedback_type ?? ""] ?? f.feedback_type ?? "Retour"} · {f.platform ?? "?"}
          {f.app_version ? ` ${f.app_version}` : ""}
          {f.priority ? ` · ${f.priority}` : ""}
        </p>
        <p>{f.message}</p>
        <small>{[f.screen_context, when(f.created_at)].filter(Boolean).join(" · ")}</small>
        <FeedbackActions fb={f} />
      </div>
    </li>
  );
}

async function Errors() {
  const supabase = await createClient();
  const { data } = await supabase
    .from("app_error_reports")
    .select("id, created_at, platform, app_version, error_type, message")
    .order("created_at", { ascending: false })
    .limit(40);
  const list = data ?? [];
  return (
    <section className="rise">
      <div className="g-panel-head">
        <h2>Erreurs de l&apos;app iPhone</h2>
        <span className="g-mono g-muted">{list.length} récente{list.length > 1 ? "s" : ""}</span>
      </div>
      {list.length === 0 ? (
        <p className="g-muted">Aucune erreur remontée. Bon signe.</p>
      ) : (
        <ul className="adm-list">
          {list.map((e) => (
            <li key={e.id} className="g-panel adm-card text">
              <div>
                <p className="g-kicker pink">
                  {e.error_type ?? "Erreur"} · {e.platform ?? "?"} {e.app_version ?? ""}
                </p>
                <p className="adm-mono">{e.message}</p>
                <small>{when(e.created_at)}</small>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
