"use client";
/* eslint-disable @next/next/no-img-element */

import Link from "next/link";
import { MessageButton } from "@/components/app/MessageButton";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ReportSheet } from "@/components/app/FriendsHub";
import { progressFromXp } from "@/lib/game/levels";
import { prem } from "@/lib/premium/members";
import { GOAL_LABELS, LEVEL_LABELS } from "@/lib/game/labels";
import { block } from "@/lib/social/friends";
import {
  DAYS,
  MOMENTS,
  REQUEST_ERRORS,
  STYLES,
  respondPartner,
  savePartnerProfile,
  sendPartnerRequest,
  slotLabel,
  type Candidate,
  type InboxItem,
  type PartnerProfile,
} from "@/lib/social/partners";
import { createClient } from "@/lib/supabase/client";

type Vue = "propositions" | "demandes" | "binomes" | "fiche";
type Me = { goal: string | null; level: string | null; gym: { id: string; name: string; city: string } | null };
type Person = { id: string; name: string; username: string | null; avatarUrl: string | null; xp: number; premium?: boolean };

export function PartnerHub(props: {
  me: Me;
  profile: PartnerProfile | null;
  candidates: Candidate[];
  inbox: InboxItem[];
  pending: number;
  vue: Vue;
  scope: "gym" | "city";
  slot: string | null;
}) {
  const router = useRouter();
  const [vue, setVue] = useState<Vue>(props.vue);
  const [notice, setNotice] = useState<string | null>(null);
  const [asking, setAsking] = useState<Candidate | null>(null);
  const [menu, setMenu] = useState<Person | null>(null);
  const [reporting, setReporting] = useState<Person | null>(null);
  const visible = Boolean(props.profile?.visible);
  const incoming = props.inbox.filter((r) => r.status === "pending" && !r.outgoing);
  const outgoing = props.inbox.filter((r) => r.status === "pending" && r.outgoing);
  const partners = props.inbox.filter((r) => r.status === "accepted");
  const mySlots = new Set(props.profile?.slots ?? []);

  const go = (q: Record<string, string | null>) => {
    const u = new URLSearchParams({ vue: "propositions", zone: props.scope === "city" ? "ville" : "salle" });
    if (props.slot) u.set("creneau", props.slot);
    for (const [k, v] of Object.entries(q)) {
      if (v) u.set(k, v);
      else u.delete(k);
    }
    router.push(`/app/social/binome?${u}`, { scroll: false });
  };

  async function respond(r: InboxItem, action: "accept" | "decline" | "cancel") {
    const res = await respondPartner(createClient(), r.id, action);
    setNotice(
      !res.ok
        ? "Action impossible. Réessaie."
        : action === "accept"
          ? `${r.name} est maintenant ton binôme.`
          : action === "decline"
            ? "Demande refusée."
            : "C'est annulé.",
    );
    router.refresh();
  }

  async function doBlock(p: Person) {
    const res = await block(createClient(), p.id);
    setMenu(null);
    setNotice(res.ok ? `${p.name} est bloqué : vous ne vous verrez plus.` : "Blocage impossible. Réessaie.");
    router.refresh();
  }

  const tabs: [Vue, string][] = [
    ["propositions", "Profils"],
    ["demandes", incoming.length ? `Reçues ${incoming.length}` : "Reçues"],
    ["binomes", partners.length ? `Binômes ${partners.length}` : "Binômes"],
    ["fiche", "Fiche"],
  ];

  return (
    <div className="bn">
      {visible && (
        <nav className="g-panel seg seg4 rise" aria-label="Vue">
          {tabs.map(([k, label]) => (
            <button key={k} className={vue === k ? "on" : ""} onClick={() => setVue(k)}>
              {label}
            </button>
          ))}
        </nav>
      )}
      {notice && (
        <p className="g-panel pad fr-notice" role="status">
          {notice}
        </p>
      )}

      {vue === "fiche" && !visible && props.pending > 0 && (
        <p className="g-panel pad bn-invited rise" role="status">
          <b>{props.pending === 1 ? "1 athlète veut" : `${props.pending} athlètes veulent`} s&apos;entraîner avec toi.</b> Active ta fiche pour voir qui et lui
          répondre.
        </p>
      )}

      {vue === "fiche" && <PartnerForm me={props.me} profile={props.profile} onSaved={(msg, nowVisible) => { setNotice(msg); if (nowVisible) setVue("propositions"); router.refresh(); }} />}

      {vue === "propositions" && visible && (
        <>
          <div className="bn-filters rise">
            <div className="bn-toggle" role="radiogroup" aria-label="Zone">
              <button role="radio" aria-checked={props.scope === "gym"} className={props.scope === "gym" ? "on" : ""} onClick={() => go({ zone: "salle" })}>
                Ma salle
              </button>
              <button role="radio" aria-checked={props.scope === "city"} className={props.scope === "city" ? "on" : ""} onClick={() => go({ zone: "ville" })}>
                Ma ville
              </button>
            </div>
            <select aria-label="Créneau" value={props.slot ?? ""} onChange={(e) => go({ creneau: e.target.value || null })}>
              <option value="">Tous les créneaux</option>
              {(props.profile?.slots ?? []).map((s) => (
                <option key={s} value={s}>
                  {slotLabel(s)}
                </option>
              ))}
            </select>
          </div>
          {props.candidates.length === 0 ? (
            <section className="g-panel pad rise">
              <p className="g-kicker">Personne pour l&apos;instant</p>
              <p className="g-muted">
                {props.scope === "gym"
                  ? "Aucun athlète de ta salle n'a encore activé sa fiche binôme. Élargis à ta ville ou reviens bientôt."
                  : "Aucun athlète visible dans ta ville pour l'instant. Partage AVENX avec ceux qui s'entraînent près de chez toi."}
              </p>
            </section>
          ) : (
            <ul className="bn-list">
              {props.candidates.map((c) => (
                <li key={c.id} className="g-panel bn-card rise">
                  <PersonHead p={c} sub={[c.sameGym ? c.gymName : c.city, LEVEL_LABELS[c.level ?? ""]].filter(Boolean).join(" · ")} onMore={() => setMenu(c)} />
                  {c.bio && <p className="bn-bio">« {c.bio} »</p>}
                  <Tags goal={c.goal} styles={c.styles} />
                  <Slots slots={c.slots} mine={mySlots} />
                  {c.requestStatus === "accepted" ? (
                    <span className="g-tag gold">Déjà binômes</span>
                  ) : c.requestStatus === "pending" ? (
                    <span className="g-tag">Demande en attente</span>
                  ) : c.requestStatus === "declined" ? null : (
                    <button className="g-btn gold block" onClick={() => setAsking(c)}>
                      Proposer d&apos;être binômes
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </>
      )}

      {vue === "demandes" && visible && (
        <>
          <section className="g-panel pad rise">
            <p className="g-kicker gold">Reçues</p>
            {incoming.length === 0 ? (
              <p className="g-muted">Aucune demande pour l&apos;instant.</p>
            ) : (
              <ul className="bn-reqs">
                {incoming.map((r) => (
                  <li key={r.id}>
                    <PersonHead p={{ ...r, id: r.otherId }} sub={[r.gymName ?? r.city, LEVEL_LABELS[r.level ?? ""]].filter(Boolean).join(" · ")} onMore={() => setMenu({ ...r, id: r.otherId })} />
                    {r.message && <p className="bn-bio">« {r.message} »</p>}
                    <Slots slots={r.slots} mine={mySlots} />
                    <div className="gm-actions">
                      <button className="g-btn gold" onClick={() => respond(r, "accept")}>
                        Accepter
                      </button>
                      <button className="g-btn ghost" onClick={() => respond(r, "decline")}>
                        Refuser
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
          {outgoing.length > 0 && (
            <section className="g-panel pad rise">
              <p className="g-kicker">Envoyées</p>
              <ul className="bn-reqs">
                {outgoing.map((r) => (
                  <li key={r.id} className="bn-out">
                    <PersonHead p={{ ...r, id: r.otherId }} sub={r.otherOpen ? "En attente de réponse" : "Invitation envoyée : en attente de sa fiche"} />
                    <button className="fr-follow" onClick={() => respond(r, "cancel")}>
                      Annuler
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}

      {vue === "binomes" && visible && (
        <section className="g-panel pad rise">
          <p className="g-kicker gold">Mes binômes</p>
          {partners.length === 0 ? (
            <p className="g-muted">Pas encore de binôme. Propose-le depuis l&apos;onglet Profils ou depuis la fiche d&apos;un athlète (« Deviens mon binôme »).</p>
          ) : (
            <ul className="bn-reqs">
              {partners.map((r) => {
                const common = r.slots.filter((s) => mySlots.has(s));
                return (
                  <li key={r.id}>
                    <PersonHead p={{ ...r, id: r.otherId }} sub={[r.gymName ?? r.city, GOAL_LABELS[r.goal ?? ""]].filter(Boolean).join(" · ")} onMore={() => setMenu({ ...r, id: r.otherId })} />
                    {(r.reply || r.message) && <p className="bn-bio">« {r.outgoing ? r.reply ?? r.message : r.message} »</p>}
                    <p className="g-muted bn-common">
                      {common.length ? `Vos créneaux communs : ${common.map(slotLabel).join(", ")}.` : "Pas encore de créneau commun : comparez vos disponibilités."}
                    </p>
                    <div className="gm-actions">
                      <MessageButton targetId={r.otherId} className="g-btn gold" />
                      <Link className="g-btn ghost" href="/app/monde">
                        Choisir un spot
                      </Link>
                      <button className="g-btn ghost" onClick={() => respond(r, "cancel")}>
                        Retirer
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
          <p className="g-muted fr-help">
            Écrivez-vous depuis « Écrire » pour fixer le créneau, puis retrouvez-vous dans un lieu public : ta salle ou un spot de la carte.
          </p>
        </section>
      )}

      {asking && <AskSheet who={asking} onClose={(msg) => { setAsking(null); if (msg) { setNotice(msg); router.refresh(); } }} />}

      {menu && (
        <div className="fr-sheet" role="dialog" aria-modal="true" aria-label={menu.name} onClick={() => setMenu(null)}>
          <div className="g-panel fr-sheet-body" onClick={(e) => e.stopPropagation()}>
            <p className="g-kicker">{menu.name}</p>
            {menu.username && (
              <Link className="g-btn ghost block" href={`/app/athlete/${encodeURIComponent(menu.username)}`}>
                Voir le profil
              </Link>
            )}
            <button className="g-btn ghost block" onClick={() => { setReporting(menu); setMenu(null); }}>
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
      {reporting && (
        <ReportSheet
          who={{ ...reporting, streak: 0, sessions: 0, updatedAt: null, isPublic: Boolean(reporting.username), premium: Boolean(reporting.premium) }}
          onClose={(msg) => { setReporting(null); if (msg) setNotice(msg); }}
        />
      )}
    </div>
  );
}

function PersonHead({ p, sub, onMore }: { p: Person; sub: string; onMore?: () => void }) {
  const pr = progressFromXp(p.xp);
  return (
    <div className="bn-head">
      <span className={prem("fr-av", p.premium)} style={{ ["--rank" as string]: pr.rank.color }} aria-hidden>
        {p.avatarUrl ? <img src={p.avatarUrl} alt="" loading="lazy" /> : p.name.slice(0, 1).toUpperCase()}
      </span>
      <div className="fr-id">
        {p.username ? (
          <Link href={`/app/athlete/${encodeURIComponent(p.username)}`} className={p.premium ? "prem-name" : undefined}>
            {p.name}
          </Link>
        ) : (
          <b className={p.premium ? "prem-name" : undefined}>{p.name}</b>
        )}
        <small>
          {pr.rank.name} · niv. {pr.level}
          {sub ? ` · ${sub}` : ""}
        </small>
      </div>
      {onMore && (
        <button className="fr-more" onClick={onMore} aria-label={`Options pour ${p.name}`}>
          ···
        </button>
      )}
    </div>
  );
}

function Tags({ goal, styles }: { goal: string | null; styles: string[] }) {
  const labels = [GOAL_LABELS[goal ?? ""], ...styles.map((s) => STYLES.find(([k]) => k === s)?.[1])].filter(Boolean);
  if (!labels.length) return null;
  return (
    <div className="bn-tags">
      {labels.map((l) => (
        <span key={l}>{l}</span>
      ))}
    </div>
  );
}

function Slots({ slots, mine }: { slots: string[]; mine: Set<string> }) {
  if (!slots.length) return null;
  return (
    <div className="bn-tags slots">
      {slots.map((s) => (
        <span key={s} className={mine.has(s) ? "match" : ""}>
          {slotLabel(s)}
        </span>
      ))}
    </div>
  );
}

function AskSheet({ who, onClose }: { who: Candidate; onClose: (msg?: string) => void }) {
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  async function send() {
    setBusy(true);
    const res = await sendPartnerRequest(createClient(), who.id, msg);
    setBusy(false);
    if (!res.ok) return setErr(REQUEST_ERRORS[res.reason ?? ""] ?? "Envoi impossible. Réessaie.");
    onClose(res.status === "accepted" ? `${who.name} t'avait déjà proposé : vous êtes binômes.` : `Demande envoyée à ${who.name}.`);
  }
  return (
    <div className="fr-sheet" role="dialog" aria-modal="true" aria-label={`Proposer à ${who.name}`} onClick={() => onClose()}>
      <div className="g-panel fr-sheet-body" onClick={(e) => e.stopPropagation()}>
        <p className="g-kicker gold">Proposer à {who.name}</p>
        <textarea value={msg} onChange={(e) => setMsg(e.target.value)} maxLength={200} rows={3} placeholder="Ex. : Je fais push pull legs le soir, ça te dit mercredi ?" />
        <p className="g-muted fr-help">{200 - msg.length} caractères. Pas de numéro ni d&apos;adresse : vous fixerez le rendez-vous dans un lieu public.</p>
        {err && <p className="gm-error">{err}</p>}
        <button className="g-btn gold block" onClick={send} disabled={busy}>
          {busy ? "Envoi…" : "Envoyer la demande"}
        </button>
        <button className="g-btn ghost block" onClick={() => onClose()}>
          Annuler
        </button>
      </div>
    </div>
  );
}

function PartnerForm({ me, profile, onSaved }: { me: Me; profile: PartnerProfile | null; onSaved: (msg: string, visible: boolean) => void }) {
  const [f, setF] = useState<PartnerProfile>(
    profile ?? {
      visible: false,
      adult: false,
      bio: "",
      goal: me.goal,
      level: me.level,
      styles: [],
      slots: [],
      gymId: me.gym?.id ?? null,
      gymName: me.gym?.name ?? null,
      city: me.gym?.city ?? "",
    },
  );
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const toggle = (k: "slots" | "styles", v: string) =>
    setF((x) => ({ ...x, [k]: x[k].includes(v) ? x[k].filter((s) => s !== v) : [...x[k], v] }));

  async function save(nextVisible: boolean) {
    setErr(null);
    if (nextVisible && !f.adult) return setErr("La recherche de binôme est réservée aux 18 ans et plus.");
    if (nextVisible && !f.gymId && !f.city.trim()) return setErr("Indique ta ville ou choisis ta salle sur la carte.");
    if (nextVisible && f.slots.length === 0) return setErr("Coche au moins un créneau.");
    setBusy(true);
    const next = { ...f, visible: nextVisible, gymId: me.gym?.id ?? f.gymId, gymName: me.gym?.name ?? f.gymName };
    const res = await savePartnerProfile(createClient(), next);
    setBusy(false);
    if (!res.ok) return setErr(res.reason === "adult_only" ? "La recherche de binôme est réservée aux 18 ans et plus." : "Enregistrement impossible. Réessaie.");
    setF(next);
    onSaved(nextVisible ? "Ta fiche est visible. Voici les athlètes qui te correspondent." : "Ta fiche est masquée : plus personne ne te voit dans la recherche.", nextVisible);
  }

  return (
    <section className="g-panel pad bn-form rise">
      <p className="g-kicker gold">Ma fiche binôme</p>
      <p className="g-muted">
        Trouve quelqu&apos;un pour s&apos;entraîner aux mêmes heures. Ta fiche est invisible tant que tu ne l&apos;actives pas. On montre ta salle ou ta ville,
        jamais ta position.
      </p>

      <div className="bn-field">
        <span>Où</span>
        {me.gym ? (
          <b>
            {me.gym.name}
            {me.gym.city ? ` · ${me.gym.city}` : ""}
          </b>
        ) : (
          <Link href="/app/monde" className="bn-link">
            Choisir ma salle sur la carte ›
          </Link>
        )}
        <input value={f.city} onChange={(e) => setF({ ...f, city: e.target.value })} placeholder="Ta ville" maxLength={80} aria-label="Ville" />
      </div>

      <div className="bn-field">
        <span>Mes créneaux</span>
        <div className="bn-grid" role="group" aria-label="Créneaux">
          <i />
          {MOMENTS.map(([, l]) => (
            <i key={l}>{l}</i>
          ))}
          {DAYS.map(([d, dl]) => (
            <div key={d} className="bn-row">
              <i>{dl}</i>
              {MOMENTS.map(([m]) => {
                const k = `${d}-${m}`;
                const on = f.slots.includes(k);
                return <button key={k} aria-pressed={on} className={on ? "on" : ""} onClick={() => toggle("slots", k)} aria-label={slotLabel(k)} />;
              })}
            </div>
          ))}
        </div>
      </div>

      <div className="bn-field">
        <span>Mon style</span>
        <div className="fr-reasons">
          {STYLES.map(([k, l]) => (
            <button key={k} aria-pressed={f.styles.includes(k)} className={f.styles.includes(k) ? "on gold" : ""} onClick={() => toggle("styles", k)}>
              {l}
            </button>
          ))}
        </div>
      </div>

      <div className="bn-field">
        <span>En une phrase</span>
        <textarea value={f.bio} onChange={(e) => setF({ ...f, bio: e.target.value })} maxLength={160} rows={2} placeholder="Ex. : Je cherche quelqu'un pour pousser lourd le soir." />
      </div>

      <label className="bn-adult">
        <input type="checkbox" checked={f.adult} onChange={(e) => setF({ ...f, adult: e.target.checked })} />
        <span>J&apos;ai 18 ans ou plus</span>
      </label>

      {err && <p className="gm-error">{err}</p>}
      <button className="g-btn gold block" onClick={() => save(true)} disabled={busy}>
        {busy ? "Enregistrement…" : f.visible ? "Mettre à jour ma fiche" : "Activer ma fiche binôme"}
      </button>
      {f.visible && (
        <button className="g-btn ghost block" onClick={() => save(false)} disabled={busy}>
          Masquer ma fiche
        </button>
      )}
      <p className="g-muted fr-help">Tu peux bloquer ou signaler n&apos;importe quel athlète depuis sa carte. Un compte bloqué ne te voit plus et ne peut plus t&apos;écrire.</p>
    </section>
  );
}
