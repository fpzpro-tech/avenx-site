"use client";
/* eslint-disable @next/next/no-img-element */

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { createClient } from "@/lib/supabase/client";
import { progressFromXp } from "@/lib/game/levels";
import { prem } from "@/lib/premium/members";
import {
  REPORT_REASONS,
  block,
  follow,
  report,
  searchAthletes,
  unblock,
  unfollow,
  type Athlete,
  type FriendsData,
  type ReportReason,
} from "@/lib/social/friends";
import { XpTicker } from "@/components/app/XpTicker";

type FeedItem = Athlete & { ago: string; fresh: boolean };
type Tab = "fil" | "amis" | "bloques";

const nf = new Intl.NumberFormat("fr-FR");

export function FriendsHub({ userId, data, feed, tab: initialTab }: { userId: string; data: FriendsData; feed: FeedItem[]; tab: Tab }) {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>(initialTab);
  const [followingIds, setFollowingIds] = useState(() => new Set(data.following.map((a) => a.id)));
  const [blockedIds, setBlockedIds] = useState(() => new Set(data.blocked.map((b) => b.id)));
  const [q, setQ] = useState("");
  const [results, setResults] = useState<Athlete[] | null>(null);
  const [menu, setMenu] = useState<Athlete | null>(null);
  const [reporting, setReporting] = useState<Athlete | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const supabase = useMemo(() => createClient(), []);
  const followers = data.followers.filter((a) => !blockedIds.has(a.id));
  const following = data.following.filter((a) => followingIds.has(a.id) && !blockedIds.has(a.id));

  async function runSearch(e: React.FormEvent) {
    e.preventDefault();
    const found = await searchAthletes(supabase, q, userId, blockedIds);
    setResults(found);
  }

  async function toggleFollow(a: Athlete) {
    const on = followingIds.has(a.id);
    const next = new Set(followingIds);
    if (on) next.delete(a.id);
    else next.add(a.id);
    setFollowingIds(next);
    const res = on ? await unfollow(supabase, userId, a.id) : await follow(supabase, userId, a.id);
    if (!res.ok) {
      setFollowingIds(followingIds);
      setNotice("Action impossible pour le moment. Réessaie.");
      return;
    }
    startTransition(() => router.refresh());
  }

  async function doBlock(a: Athlete) {
    setMenu(null);
    const res = await block(supabase, a.id);
    if (!res.ok) return setNotice("Blocage impossible pour le moment.");
    setBlockedIds(new Set(blockedIds).add(a.id));
    setNotice(`${a.name} est bloqué. Vous ne vous voyez plus dans vos listes et le lien d'abonnement est coupé.`);
    startTransition(() => router.refresh());
  }

  async function doUnblock(id: string, name: string) {
    const res = await unblock(supabase, id);
    if (!res.ok) return setNotice("Déblocage impossible pour le moment.");
    const next = new Set(blockedIds);
    next.delete(id);
    setBlockedIds(next);
    setNotice(`${name} est débloqué.`);
    startTransition(() => router.refresh());
  }

  const row = (a: Athlete, sub?: string) => {
    const p = progressFromXp(a.xp);
    const on = followingIds.has(a.id);
    return (
      <li key={a.id} className="fr-row">
        <span className={prem("fr-av", a.premium)} style={{ ["--rank" as string]: p.rank.color }} aria-hidden>
          {a.avatarUrl ? <img src={a.avatarUrl} alt="" loading="lazy" /> : a.name.slice(0, 1).toUpperCase()}
        </span>
        <div className="fr-id">
          {a.username ? (
            <Link href={`/app/athlete/${encodeURIComponent(a.username)}`} className={a.premium ? "prem-name" : undefined}>
              {a.name}
            </Link>
          ) : (
            <b className={a.premium ? "prem-name" : undefined}>{a.name}</b>
          )}
          <small>{sub ?? `${p.rank.name} · niv. ${p.level} · ${nf.format(a.xp)} XP`}</small>
        </div>
        <button className={`fr-follow${on ? " on" : ""}`} onClick={() => toggleFollow(a)} aria-pressed={on}>
          {on ? "Suivi" : "Suivre"}
        </button>
        <button className="fr-more" aria-label={`Options pour ${a.name}`} onClick={() => setMenu(a)}>
          ···
        </button>
      </li>
    );
  };

  return (
    <div className="fr">
      <nav className="g-panel seg seg3 rise" aria-label="Vue">
        {(
          [
            ["fil", "Fil"],
            ["amis", `Amis · ${following.length}`],
            ["bloques", "Bloqués"],
          ] as const
        ).map(([k, label]) => (
          <button key={k} className={tab === k ? "on" : ""} onClick={() => setTab(k)}>
            {label}
          </button>
        ))}
      </nav>

      {notice && (
        <p className="fr-notice" role="status" onClick={() => setNotice(null)}>
          {notice}
        </p>
      )}

      {tab === "fil" && (
        <>
          {data.week.length > 1 && (
            <section className="g-panel pad rise">
              <p className="g-kicker gold">XP de la semaine entre amis</p>
              <ol className="fr-rank">
                {data.week.slice(0, 5).map((r) => (
                  <li key={r.id} className={r.self ? "me" : ""}>
                    <span>{r.rank}</span>
                    <b className={r.premium ? "prem-name" : undefined}>{r.self ? "Toi" : r.name}</b>
                    <em>{nf.format(r.score)} XP</em>
                  </li>
                ))}
              </ol>
            </section>
          )}
          {feed.filter((a) => followingIds.has(a.id) && !blockedIds.has(a.id)).length ? (
            <ul className="fr-feed">
              {feed
                .filter((a) => followingIds.has(a.id) && !blockedIds.has(a.id))
                .map((a) => {
                  const p = progressFromXp(a.xp);
                  return (
                    <li key={a.id} className={`g-panel fr-card rise${a.fresh ? " fresh" : ""}`}>
                      <div className="fr-card-head">
                        <span className={prem("fr-av", a.premium)} style={{ ["--rank" as string]: p.rank.color }} aria-hidden>
                          {a.avatarUrl ? <img src={a.avatarUrl} alt="" loading="lazy" /> : a.name.slice(0, 1).toUpperCase()}
                        </span>
                        <div className="fr-id">
                          {a.username ? (
                            <Link href={`/app/athlete/${encodeURIComponent(a.username)}`} className={a.premium ? "prem-name" : undefined}>
                              {a.name}
                            </Link>
                          ) : (
                            <b className={a.premium ? "prem-name" : undefined}>{a.name}</b>
                          )}
                          <small>Actif {a.ago}</small>
                        </div>
                        <span className="g-tag" style={{ ["--rank" as string]: p.rank.color }}>
                          Niv. {p.level}
                        </span>
                      </div>
                      <div className="fr-stats">
                        <p>
                          <b>{a.streak}</b>
                          <small>jours de série</small>
                        </p>
                        <p>
                          <b>{a.sessions}</b>
                          <small>séances</small>
                        </p>
                        <p>
                          <b>
                            <XpTicker id={a.id} xp={a.xp} suffix="" />
                          </b>
                          <small>XP</small>
                        </p>
                      </div>
                    </li>
                  );
                })}
            </ul>
          ) : (
            <section className="g-panel pad g-bracket rise">
              <p className="g-kicker gold">Ton fil est vide</p>
              <p className="g-muted" style={{ margin: "6px 0 12px" }}>
                Suis tes partenaires d&apos;entraînement pour voir leur activité, leurs séries et leur progression ici.
              </p>
              <button className="g-btn gold" onClick={() => setTab("amis")}>
                Trouver des amis
              </button>
            </section>
          )}
        </>
      )}

      {tab === "amis" && (
        <>
          <form className="g-panel fr-search rise" onSubmit={runSearch} role="search">
            <input
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                if (!e.target.value.trim()) setResults(null);
              }}
              placeholder="Chercher un pseudo"
              aria-label="Chercher un pseudo"
              minLength={2}
              enterKeyHint="search"
            />
            <button className="g-btn gold" disabled={q.trim().length < 2}>
              Chercher
            </button>
          </form>

          {results && (
            <section className="rise">
              <div className="g-panel-head">
                <h2>Résultats</h2>
                <span className="g-mono g-muted">{results.length}</span>
              </div>
              {results.length ? <ul className="g-panel fr-list">{results.map((a) => row(a))}</ul> : <p className="g-muted">Aucun athlète avec ce pseudo.</p>}
            </section>
          )}

          <section className="rise">
            <div className="g-panel-head">
              <h2>Tu suis</h2>
              <span className="g-mono g-muted">{following.length}</span>
            </div>
            {following.length ? <ul className="g-panel fr-list">{following.map((a) => row(a))}</ul> : <p className="g-muted">Tu ne suis encore personne.</p>}
          </section>

          <section className="rise">
            <div className="g-panel-head">
              <h2>Te suivent</h2>
              <span className="g-mono g-muted">{followers.length}</span>
            </div>
            {followers.length ? (
              <ul className="g-panel fr-list">{followers.map((a) => row(a, followingIds.has(a.id) ? "Vous vous suivez" : "Te suit"))}</ul>
            ) : (
              <p className="g-muted">Personne pour l&apos;instant. Partage ton profil public depuis l&apos;onglet Profil.</p>
            )}
          </section>
        </>
      )}

      {tab === "bloques" && (
        <section className="rise">
          <p className="g-muted fr-help">
            Un athlète bloqué ne te voit plus dans ses listes, et vous ne vous suivez plus. Il n&apos;est pas prévenu.
          </p>
          {data.blocked.filter((b) => blockedIds.has(b.id)).length ? (
            <ul className="g-panel fr-list">
              {data.blocked
                .filter((b) => blockedIds.has(b.id))
                .map((b) => (
                  <li key={b.id} className="fr-row">
                    <span className="fr-av" aria-hidden>
                      {b.name.slice(0, 1).toUpperCase()}
                    </span>
                    <div className="fr-id">
                      <b>{b.name}</b>
                      <small>Bloqué</small>
                    </div>
                    <button className="fr-follow" onClick={() => doUnblock(b.id, b.name)} disabled={pending}>
                      Débloquer
                    </button>
                  </li>
                ))}
            </ul>
          ) : (
            <p className="g-muted">Aucun athlète bloqué.</p>
          )}
        </section>
      )}

      {menu && (
        <div className="fr-sheet" role="dialog" aria-modal="true" aria-label={`Options pour ${menu.name}`} onClick={() => setMenu(null)}>
          <div className="g-panel fr-sheet-body" onClick={(e) => e.stopPropagation()}>
            <p className="g-kicker">{menu.name}</p>
            {menu.username && (
              <Link className="g-btn ghost block" href={`/app/athlete/${encodeURIComponent(menu.username)}`}>
                Voir le profil
              </Link>
            )}
            <button
              className="g-btn ghost block"
              onClick={() => {
                setReporting(menu);
                setMenu(null);
              }}
            >
              Signaler
            </button>
            <button className="g-btn ghost block danger" onClick={() => doBlock(menu)}>
              Bloquer
            </button>
            <button className="g-btn ghost block" onClick={() => setMenu(null)}>
              Annuler
            </button>
          </div>
        </div>
      )}

      {reporting && <ReportSheet who={reporting} onClose={(msg) => { setReporting(null); if (msg) setNotice(msg); }} />}
    </div>
  );
}

export function ReportSheet({ who, onClose }: { who: Athlete; onClose: (msg?: string) => void }) {
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [details, setDetails] = useState("");
  const [busy, setBusy] = useState(false);
  async function send() {
    if (!reason) return;
    setBusy(true);
    const res = await report(createClient(), who.id, reason, details);
    setBusy(false);
    onClose(res.ok ? "Signalement envoyé. L'équipe AVENX va le regarder." : "Signalement non envoyé. Réessaie.");
  }
  return (
    <div className="fr-sheet" role="dialog" aria-modal="true" aria-label={`Signaler ${who.name}`} onClick={() => onClose()}>
      <div className="g-panel fr-sheet-body" onClick={(e) => e.stopPropagation()}>
        <p className="g-kicker pink">Signaler {who.name}</p>
        <div className="fr-reasons" role="radiogroup">
          {REPORT_REASONS.map((r) => (
            <button key={r.value} role="radio" aria-checked={reason === r.value} className={reason === r.value ? "on" : ""} onClick={() => setReason(r.value)}>
              {r.label}
            </button>
          ))}
        </div>
        <textarea value={details} onChange={(e) => setDetails(e.target.value)} placeholder="Précisions (facultatif)" maxLength={500} rows={3} />
        <button className="g-btn gold block" disabled={!reason || busy} onClick={send}>
          {busy ? "Envoi…" : "Envoyer"}
        </button>
        <button className="g-btn ghost block" onClick={() => onClose()}>
          Annuler
        </button>
      </div>
    </div>
  );
}
