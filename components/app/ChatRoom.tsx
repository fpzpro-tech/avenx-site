"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { RankEmblem } from "@/components/game/RankEmblem";
import {
  CHAT_REPORT_REASONS,
  MAX_LEN,
  chatTime,
  getChatRoom,
  refusalText,
  reportMessage,
  respondChat,
  type ChatMessage,
  type ChatReportReason,
  type ChatRoomData,
} from "@/lib/chat/chat";
import { progressFromXp } from "@/lib/game/levels";
import { prem } from "@/lib/premium/members";
import { block } from "@/lib/social/friends";
import { createClient } from "@/lib/supabase/client";

const POLL_MS = 4000;

/** Conversation : messages, envoi filtré, demande à accepter, signalement et blocage. */
export function ChatRoom({ initial, gold }: { initial: ChatRoomData; gold: boolean }) {
  const router = useRouter();
  const [room, setRoom] = useState(initial);
  const [items, setItems] = useState<ChatMessage[]>(initial.items);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [menu, setMenu] = useState(false);
  const [reporting, setReporting] = useState<ChatMessage | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [blocked, setBlocked] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const lastAt = items.length ? items[items.length - 1].at : null;
  const other = room.other;
  const pr = progressFromXp(other.xp);

  const merge = useCallback((fresh: ChatMessage[]) => {
    if (!fresh.length) return;
    setItems((cur) => {
      const seen = new Set(cur.map((m) => m.id));
      const add = fresh.filter((m) => !seen.has(m.id));
      return add.length ? [...cur, ...add].sort((a, b) => a.at.localeCompare(b.at)) : cur;
    });
  }, []);

  const apply = useCallback(
    (r: ChatRoomData | null) => {
      if (!r) return false;
      setRoom((cur) => ({ ...cur, status: r.status, muted: r.muted, mutedUntil: r.mutedUntil, otherReadAt: r.otherReadAt }));
      merge(r.items);
      return true;
    },
    [merge],
  );

  // À l'ouverture : l'écran peut venir du cache de navigation (statut « demande » déjà accepté,
  // messages manquants). On relit l'état réel, puis on rafraîchit le haut de l'app pour éteindre
  // la pastille des non lus (la conversation vient d'être marquée comme lue).
  useEffect(() => {
    getChatRoom(createClient(), room.id, null).then((r) => {
      if (apply(r)) router.refresh();
    });
  }, [room.id, apply, router]);

  // Nouveaux messages toutes les 4 s, seulement quand l'écran est visible.
  useEffect(() => {
    const t = window.setInterval(() => {
      if (document.visibilityState === "visible") getChatRoom(createClient(), room.id, lastAt).then(apply);
    }, POLL_MS);
    return () => window.clearInterval(t);
  }, [room.id, lastAt, apply]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [items.length]);

  async function send() {
    const body = text.trim();
    if (!body || busy) return;
    setBusy(true);
    setError(null);
    const res = await fetch("/api/chat/send", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ conversation: room.id, body }),
    })
      .then((r) => r.json())
      .catch(() => ({ ok: false, reason: "error" }));
    setBusy(false);
    if (res.ok && res.message) {
      merge([res.message as ChatMessage]);
      setText("");
      if (room.status === "request" && !room.iRequested) setRoom((c) => ({ ...c, status: "open" }));
    } else {
      setError(refusalText(res));
      if (res.reason === "muted" || res.muted) setRoom((c) => ({ ...c, muted: true }));
    }
  }

  async function respond(accept: boolean) {
    const r = await respondChat(createClient(), room.id, accept);
    if (!r.ok) return setNotice("Action impossible. Réessaie.");
    if (accept) setRoom((c) => ({ ...c, status: "open" }));
    else router.replace("/app/social/messages");
  }

  async function doBlock() {
    const r = await block(createClient(), other.id);
    setMenu(false);
    // On reste sur l'écran pour confirmer clairement le blocage et proposer le signalement.
    if (r.ok) setBlocked(true);
    else setNotice("Blocage impossible. Réessaie.");
  }

  const incomingRequest = room.status === "request" && !room.iRequested;
  const waiting = room.status === "request" && room.iRequested && items.some((m) => m.mine);
  const myLast = [...items].reverse().find((m) => m.mine);
  const seen = myLast && room.otherReadAt && room.otherReadAt >= myLast.at;
  const canWrite = !blocked && !room.muted && room.status !== "declined" && !waiting;
  // Dernier message de l'autre athlète encore visible : c'est lui que « Signaler » vise depuis l'en-tête.
  const lastTheirs = [...items].reverse().find((m) => !m.mine && !m.hidden && !m.reported) ?? null;
  function reportAthlete() {
    setMenu(false);
    if (lastTheirs) setReporting(lastTheirs);
    else setNotice(`${other.name} ne t'a encore envoyé aucun message à signaler. Tu peux le bloquer.`);
  }

  return (
    <main className="screen msg-room">
      <div className="g-panel msg-head rise">
        <span className={prem("fr-av", gold)} style={{ ["--rank" as string]: pr.rank.color }} aria-hidden>
          {other.avatarUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={other.avatarUrl} alt="" />
          ) : (
            <RankEmblem rank={pr.rank} size={30} />
          )}
        </span>
        <div className="fr-id">
          {other.username ? (
            <Link href={`/app/athlete/${encodeURIComponent(other.username)}`} className={gold ? "prem-name" : undefined}>
              {other.name}
            </Link>
          ) : (
            <b className={gold ? "prem-name" : undefined}>{other.name}</b>
          )}
          <small>
            {pr.rank.name} · niv. {pr.level}
          </small>
        </div>
        <div className="msg-safety">
          <button className="msg-safety-btn" onClick={reportAthlete} disabled={!lastTheirs}>
            Signaler
          </button>
          {!blocked && (
            <button className="msg-safety-btn danger" onClick={() => setMenu(true)}>
              Bloquer
            </button>
          )}
        </div>
      </div>

      {blocked && (
        <section className="g-panel pad msg-blocked rise" role="status">
          <p className="g-kicker">⛔ Athlète bloqué</p>
          <p>
            <b>{other.name}</b> est bloqué : il ne peut plus t&apos;écrire ni voir tes messages. Tu peux le débloquer depuis Social › Amis.
          </p>
          <div className="gm-actions">
            {lastTheirs && (
              <button className="g-btn gold" onClick={reportAthlete}>
                Signaler aussi un message
              </button>
            )}
            <Link className="g-btn ghost" href="/app/social/messages">
              Retour aux messages
            </Link>
          </div>
        </section>
      )}

      {notice && (
        <p className="fr-notice" onClick={() => setNotice(null)}>
          {notice}
        </p>
      )}

      {incomingRequest && (
        <section className="g-panel pad msg-request rise">
          <p className="g-kicker gold">Demande de message</p>
          <p className="g-muted">
            {other.name} veut t&apos;écrire. Accepte pour discuter. Si tu refuses, cette personne ne pourra plus t&apos;écrire et ne
            saura pas que tu as lu.
          </p>
          <div className="gm-actions">
            <button className="g-btn gold" onClick={() => respond(true)}>
              Accepter
            </button>
            <button className="g-btn ghost" onClick={() => respond(false)}>
              Refuser
            </button>
            <button className="g-btn ghost danger" onClick={doBlock}>
              Bloquer
            </button>
          </div>
        </section>
      )}

      <ol className="msg-list" aria-live="polite">
        {items.length === 0 && (
          <li className="msg-empty g-muted">
            {room.status === "request" ? "Présente-toi et propose une séance : ton premier message part comme une demande." : "Lancez la conversation."}
          </li>
        )}
        {items.map((m) => (
          <li key={m.id} className={`msg ${m.mine ? "mine" : "theirs"}${m.hidden ? " hidden" : ""}${m.reported ? " reported" : ""}`}>
            {m.hidden ? (
              <p>Message retiré par la modération</p>
            ) : m.reported ? (
              <p>Message signalé, masqué pour toi</p>
            ) : (
              <p>{m.body}</p>
            )}
            <small>
              {chatTime(m.at)}
              {!m.mine && !m.hidden && !m.reported && (
                <button className="msg-report" onClick={() => setReporting(m)}>
                  Signaler
                </button>
              )}
              {m.mine && m.id === myLast?.id && seen ? " · Vu" : ""}
            </small>
          </li>
        ))}
        <div ref={endRef} />
      </ol>

      <div className="msg-compose g-panel">
        {room.muted ? (
          <p className="gm-error">{refusalText({ reason: "muted", until: room.mutedUntil })}</p>
        ) : room.status === "declined" ? (
          <p className="g-muted">{refusalText({ reason: "declined" })}</p>
        ) : waiting ? (
          <p className="g-muted">{refusalText({ reason: "pending" })}</p>
        ) : null}
        {canWrite && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              send();
            }}
          >
            <textarea
              value={text}
              maxLength={MAX_LEN}
              rows={1}
              placeholder={room.status === "request" && room.iRequested ? "Ton message de présentation…" : "Ton message…"}
              aria-label="Message"
              onChange={(e) => {
                setText(e.target.value);
                if (error) setError(null);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  send();
                }
              }}
            />
            <button className="g-btn gold" disabled={busy || !text.trim()} aria-label="Envoyer">
              {busy ? "…" : "Envoyer"}
            </button>
          </form>
        )}
        {error && <p className="gm-error msg-error">{error}</p>}
        {canWrite && text.length > MAX_LEN - 80 && (
          <small className="g-muted">
            {text.length}/{MAX_LEN}
          </small>
        )}
      </div>

      {menu && (
        <div className="fr-sheet" role="dialog" aria-modal="true" aria-label={other.name} onClick={() => setMenu(false)}>
          <div className="g-panel fr-sheet-body" onClick={(e) => e.stopPropagation()}>
            <p className="g-kicker">{other.name}</p>
            {other.username && (
              <Link className="g-btn ghost block" href={`/app/athlete/${encodeURIComponent(other.username)}`}>
                Voir le profil
              </Link>
            )}
            <button className="g-btn ghost block danger" onClick={doBlock}>
              Bloquer {other.name}
            </button>
            <button className="g-btn ghost block" onClick={reportAthlete} disabled={!lastTheirs}>
              Signaler un message
            </button>
            <p className="g-muted fr-help">Bloquer coupe la conversation dans les deux sens. La modération lit chaque signalement.</p>
            <button className="g-btn ghost block" onClick={() => setMenu(false)}>
              Annuler
            </button>
          </div>
        </div>
      )}

      {reporting && (
        <ReportSheet
          message={reporting}
          name={other.name}
          onClose={(done) => {
            if (done) {
              setItems((cur) => cur.map((m) => (m.id === reporting.id ? { ...m, reported: true } : m)));
              setNotice(blocked ? "Merci. La modération va lire ce message." : "Merci. La modération va lire ce message. Tu peux aussi bloquer cet athlète avec le bouton « Bloquer » en haut.");
            }
            setReporting(null);
          }}
        />
      )}
    </main>
  );
}

function ReportSheet({ message, name, onClose }: { message: ChatMessage; name: string; onClose: (done: boolean) => void }) {
  const [reason, setReason] = useState<ChatReportReason>("insult");
  const [details, setDetails] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  return (
    <div className="fr-sheet" role="dialog" aria-modal="true" aria-label={`Signaler un message de ${name}`} onClick={() => onClose(false)}>
      <form
        className="g-panel fr-sheet-body"
        onClick={(e) => e.stopPropagation()}
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          const r = await reportMessage(createClient(), message.id, reason, details.trim());
          setBusy(false);
          if (r.ok) onClose(true);
          else setError(true);
        }}
      >
        <p className="g-kicker">Signaler ce message</p>
        <p className="msg-quote">« {message.body} »</p>
        <div className="msg-reasons">
          {CHAT_REPORT_REASONS.map((r) => (
            <label key={r.value}>
              <input type="radio" name="reason" checked={reason === r.value} onChange={() => setReason(r.value)} />
              {r.label}
            </label>
          ))}
        </div>
        <textarea value={details} maxLength={300} rows={2} placeholder="Précisions (facultatif)" onChange={(e) => setDetails(e.target.value)} />
        {error && <p className="gm-error">Signalement impossible. Réessaie.</p>}
        <button className="g-btn gold block" disabled={busy}>
          {busy ? "…" : "Envoyer le signalement"}
        </button>
        <button type="button" className="g-btn ghost block" onClick={() => onClose(false)}>
          Annuler
        </button>
      </form>
    </div>
  );
}
