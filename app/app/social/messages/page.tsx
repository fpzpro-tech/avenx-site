import Link from "next/link";
import { FreshOnShow } from "@/components/app/FreshOnShow";
import { RankEmblem } from "@/components/game/RankEmblem";
import { chatTime, getChatInbox, type ChatThread } from "@/lib/chat/chat";
import { progressFromXp } from "@/lib/game/levels";
import { getPremiumMembers, prem } from "@/lib/premium/members";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Messages · AVENX" };

export default async function MessagesPage() {
  const supabase = await createClient();
  const threads = await getChatInbox(supabase);
  // eslint-disable-next-line react-hooks/purity -- horodatage du rendu serveur, comparé côté client
  const renderedAt = Date.now();
  const gold = await getPremiumMembers(supabase, { ids: threads.map((t) => t.other.id) });
  const requests = threads.filter((t) => t.status === "request" && !t.iRequested);
  const others = threads.filter((t) => !(t.status === "request" && !t.iRequested));

  return (
    <main className="screen">
      <FreshOnShow renderedAt={renderedAt} />
      <div className="screen-title rise">
        <h1>Messages</h1>
        {requests.length > 0 && <span className="g-tag">{requests.length} demande{requests.length > 1 ? "s" : ""}</span>}
      </div>

      {requests.length > 0 && (
        <section className="rise">
          <div className="g-panel-head">
            <h2>Demandes</h2>
            <span className="g-mono g-muted">{requests.length}</span>
          </div>
          <p className="g-muted fr-help">Des athlètes qui ne sont pas encore tes amis veulent t&apos;écrire. Tu choisis d&apos;accepter ou non.</p>
          <ThreadList items={requests} gold={gold.ids} />
        </section>
      )}

      {others.length === 0 && requests.length === 0 ? (
        <section className="g-panel pad rise">
          <p className="g-kicker gold">Aucune conversation</p>
          <p className="g-muted" style={{ marginTop: 6 }}>
            Ouvre le profil d&apos;un athlète ou d&apos;un binôme et touche « Écrire ». Entre amis (abonnés l&apos;un à l&apos;autre) et
            binômes, la conversation s&apos;ouvre tout de suite ; sinon ton premier message part comme une demande.
          </p>
          <Link href="/app/social/amis" className="g-btn gold" style={{ marginTop: 12 }}>
            Trouver des athlètes
          </Link>
        </section>
      ) : (
        others.length > 0 && (
          <section className="rise">
            {requests.length > 0 && (
              <div className="g-panel-head">
                <h2>Conversations</h2>
              </div>
            )}
            <ThreadList items={others} gold={gold.ids} />
          </section>
        )
      )}

      <section className="g-panel pad msg-charter rise">
        <p className="g-kicker">La règle du jeu</p>
        <p className="g-muted">
          Respect avant tout. Insultes, vulgarités, propos ou propositions sexuelles, menaces et coordonnées personnelles sont bloqués
          automatiquement avant l&apos;envoi. Un message qui dérange ? Touche-le pour le signaler : la modération le lit et peut
          suspendre son auteur.
        </p>
      </section>
    </main>
  );
}

function ThreadList({ items, gold }: { items: ChatThread[]; gold: Set<string> }) {
  return (
    <ul className="msg-threads">
      {items.map((t) => {
        const p = progressFromXp(t.other.xp);
        const g = gold.has(t.other.id);
        const preview = t.lastHidden
          ? "Message retiré par la modération"
          : t.lastBody
            ? `${t.lastMine ? "Toi : " : ""}${t.lastBody}`
            : t.iRequested
              ? "Écris ton premier message"
              : "";
        return (
          <li key={t.id}>
            <Link href={`/app/social/messages/${t.id}`} className={`g-panel msg-thread${t.unread > 0 ? " new" : ""}`}>
              <span className={prem("fr-av", g)} style={{ ["--rank" as string]: p.rank.color }} aria-hidden>
                {t.other.avatarUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={t.other.avatarUrl} alt="" loading="lazy" />
                ) : (
                  <RankEmblem rank={p.rank} size={30} />
                )}
              </span>
              <span className="msg-thread-text">
                <b className={g ? "prem-name" : undefined}>{t.other.name}</b>
                <small>
                  {t.status === "request" && t.iRequested ? "Demande envoyée · " : t.status === "declined" ? "Sans réponse · " : ""}
                  {preview}
                </small>
              </span>
              <span className="msg-thread-meta">
                <small>{chatTime(t.at)}</small>
                {t.unread > 0 && <b className="react-badge">{t.unread > 99 ? "99+" : t.unread}</b>}
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
