import Link from "next/link";
import { CategoryPicker } from "@/components/app/CategoryPicker";
import { RankEmblem } from "@/components/game/RankEmblem";
import { SCORE_PARTS, daysLeftInMonth, getGymBoard, getHallOfFame, monthLabel, type BoardEntry } from "@/lib/game/competition";
import { progressFromXp } from "@/lib/game/levels";
import { PremiumGate } from "@/components/app/PremiumGate";
import { getAthlete } from "@/lib/game/profile";
import { getPremium } from "@/lib/premium/access";
import { getPremiumMembers, isPremiumName } from "@/lib/premium/members";
import { createClient } from "@/lib/supabase/server";
import { ActiveAthletes } from "@/components/app/ActiveAthletes";
import { getActiveAthletes } from "@/lib/social/active";
import { getUnseenReactions } from "@/lib/social/reactions";
import { NewcomersCard } from "@/components/app/NewcomersCard";
import { getGymNewcomers } from "@/lib/social/newcomers";
import { getUnreadMessages } from "@/lib/chat/chat";

export const metadata = { title: "Social" };

const nf = new Intl.NumberFormat("fr-FR");

function Crown({ className = "crown" }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 48 48"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.4"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M8 34 5 14l11 9 8-13 8 13 11-9-3 20z" />
      <path d="M8 40h32" strokeLinecap="round" />
    </svg>
  );
}

function Throne({ title, who, tone, gold }: { title: string; who: BoardEntry | null; tone: "gold" | "pink"; gold?: boolean }) {
  return (
    <div className={`g-panel throne ${tone}${who?.is_self ? " me" : ""}`}>
      <Crown />
      <p className="throne-title">{title}</p>
      {who ? (
        <>
          <p className={`throne-who${gold ? " prem-name" : ""}`}>{who.username}</p>
          <p className="throne-score">
            {nf.format(who.score)}
            <small> pts</small>
          </p>
        </>
      ) : (
        <p className="throne-free">Trône libre</p>
      )}
    </div>
  );
}

export default async function SocialPage() {
  const me = (await getAthlete())!;
  const { premium } = await getPremium();
  const star = premium ? "" : " ★";
  const supabase = await createClient();
  const [france, board, hall, active, unseen, newcomers, unread] = await Promise.all([
    supabase
      .from("public_profiles")
      .select("user_id, username, total_xp")
      .eq("is_public", true)
      .not("username", "is", null)
      .order("total_xp", { ascending: false })
      .limit(20),
    me.gym ? getGymBoard(supabase, me.gym.id) : Promise.resolve(null),
    me.gym ? getHallOfFame(supabase, me.gym.id) : Promise.resolve(null),
    getActiveAthletes(supabase, me.userId),
    getUnseenReactions(supabase),
    me.gym ? getGymNewcomers(supabase, { limit: 4 }) : Promise.resolve(null),
    getUnreadMessages(supabase),
  ]);
  const rows = france.data ?? [];
  // Membres Premium à faire ressortir en doré dans les classements (une seule lecture).
  const gold = await getPremiumMembers(supabase, {
    ids: rows.map((r) => r.user_id),
    usernames: [
      ...(board?.entries ?? []).map((e) => e.username),
      board?.king?.username,
      board?.queen?.username,
      ...(hall ?? []).flatMap((h) => [h.king?.username, h.queen?.username]),
    ],
  });
  const left = daysLeftInMonth();
  const self = board?.self ?? null;

  return (
    <main className="screen">
      <div className="screen-title rise">
        <h1>Social</h1>
        <span className="g-tag" style={{ ["--rank" as string]: "var(--gold-2)" }}>
          Saison 01
        </span>
      </div>

      {me.gym && newcomers && <NewcomersCard data={newcomers} gymName={me.gym.name} />}

      <ActiveAthletes athletes={active} title="La communauté bouge" />

      <Link href="/app/social/reactions" className="g-panel pad fig-cta react-inbox-cta rise">
        <span>
          <span className="g-kicker gold">
            Réactions reçues {unseen > 0 && <span className="react-badge">{unseen > 99 ? "99+" : unseen}</span>}
          </span>
          <b>{unseen > 0 ? "La communauté a réagi à tes séances" : "Les ❤️ 🔥 💪 que la communauté met sur tes séances"}</b>
        </span>
        <span aria-hidden>›</span>
      </Link>

      <Link href="/app/social/messages" className="g-panel pad fig-cta react-inbox-cta rise">
        <span>
          <span className="g-kicker gold">
            Messages {unread > 0 && <span className="react-badge">{unread > 99 ? "99+" : unread}</span>}
          </span>
          <b>{unread > 0 ? "Tu as des messages non lus" : "Discute avec tes amis et tes binômes, en toute sécurité"}</b>
        </span>
        <span aria-hidden>›</span>
      </Link>

      <Link href="/app/social/amis" className="g-panel pad fig-cta rise">
        <span>
          <span className="g-kicker gold">Amis &amp; fil d&apos;activité</span>
          <b>Suis tes partenaires, vois leur progression, gère tes blocages</b>
        </span>
        <span aria-hidden>›</span>
      </Link>

      <Link href="/app/social/binome" className="g-panel pad fig-cta rise">
        <span>
          <span className="g-kicker gold">Trouve ton binôme{star}</span>
          <b>Un partenaire de ta salle ou de ta ville, aux mêmes créneaux que toi</b>
        </span>
        <span aria-hidden>›</span>
      </Link>

      <Link href="/app/defis?vue=communaute" className="g-panel pad fig-cta rise">
        <span>
          <span className="g-kicker gold">Défis communauté{star}</span>
          <b>Séries, séances, spots, premières figures : avance avec tout AVENX</b>
        </span>
        <span aria-hidden>›</span>
      </Link>

      {!me.gym ? (
        <section className="g-panel crown-card rise">
          <p className="g-mono g-muted">King &amp; Queen of the Gym</p>
          <Crown />
          <h2>Ta salle a un trône</h2>
          <p className="g-muted">
            Chaque salle couronne son King et sa Queen chaque mois. Choisis ta salle principale pour entrer dans la course.
          </p>
          <Link href="/app/monde" className="g-btn gold" style={{ marginTop: 8 }}>
            Choisir ma salle
          </Link>
        </section>
      ) : (
        <>
          <section className="rise gym-crown">
            <div className="g-panel-head">
              <h2>{me.gym.name}</h2>
              <span className="g-mono g-muted">
                {board ? monthLabel(board.month) : "Ce mois-ci"} · {left === 1 ? "dernier jour" : `J-${left}`}
              </span>
            </div>
            <div className="thrones">
              <Throne title="King" who={board?.king ?? null} tone="gold" gold={isPremiumName(gold, board?.king?.username)} />
              <Throne title="Queen" who={board?.queen ?? null} tone="pink" gold={isPremiumName(gold, board?.queen?.username)} />
            </div>
          </section>

          {!premium ? (
            <PremiumGate feature="ranking" />
          ) : !board ? (
            <section className="g-panel pad rise">
              <p className="g-kicker">Bientôt</p>
              <p className="g-muted" style={{ marginTop: 6 }}>
                Le classement de ta salle s&apos;ouvre très bientôt. Tes séances de ce mois compteront déjà.
              </p>
            </section>
          ) : (
            <>
              <section className="g-panel pad my-score rise">
                <div className="my-score-head">
                  <div>
                    <p className="g-kicker gold">Ton score de domination</p>
                    <p className="my-score-value">
                      {nf.format(self?.score ?? 0)}
                      <small> / 1 000</small>
                    </p>
                  </div>
                  <p className="my-score-rank">
                    {self ? (
                      <>
                        <b>#{self.rank}</b>
                        <small>sur {board.count}</small>
                      </>
                    ) : (
                      <small>Pas encore classé</small>
                    )}
                  </p>
                </div>
                <ul className="score-parts">
                  {SCORE_PARTS.map((part) => {
                    const v = self?.parts[part.key] ?? 0;
                    return (
                      <li key={part.key}>
                        <span>{part.label}</span>
                        <span className="score-bar" aria-hidden="true">
                          <i style={{ width: `${(v / part.max) * 100}%` }} />
                        </span>
                        <b>
                          {v}
                          <small>/{part.max}</small>
                        </b>
                      </li>
                    );
                  })}
                </ul>
                <p className="g-muted score-help">
                  {self
                    ? "Records battus, jours d'entraînement, travail fourni, missions et entraide. Une séance par jour compte, les titres se remettent en jeu le 1er du mois."
                    : "Fais une séance dans ta salle pour entrer dans la course. La régularité et la progression comptent plus que la force brute."}
                </p>
              </section>

              {!me.gender && <CategoryPicker userId={me.userId} />}

              <section className="rise">
                <div className="g-panel-head">
                  <h2>Classement de la salle</h2>
                  <span className="g-mono g-muted">
                    {board.count} athlète{board.count > 1 ? "s" : ""}
                  </span>
                </div>
                {board.entries.length === 0 ? (
                  <p className="g-muted">Personne n&apos;a encore marqué de points ce mois-ci. La première place est à prendre.</p>
                ) : (
                  <ol className="board">
                    {board.entries.map((r) => {
                      const p = progressFromXp(r.total_xp ?? 0);
                      const crowned = r.username === board.king?.username || r.username === board.queen?.username;
                      return (
                        <li key={`${r.rank}-${r.username}`} className={`${r.rank === 1 ? "top" : ""}${r.is_self ? " me" : ""}`}>
                          <span className="board-pos">{String(r.rank).padStart(2, "0")}</span>
                          <RankEmblem rank={p.rank} size={32} />
                          <span className="board-name">
                            {crowned && <Crown className={`mini-crown ${r.category === "queen" ? "pink" : "gold"}`} />}
                            {isPremiumName(gold, r.username) ? <span className="prem-name">{r.username}</span> : r.username}
                          </span>
                          <span className="board-xp">{nf.format(r.score)}</span>
                        </li>
                      );
                    })}
                  </ol>
                )}
              </section>

              {hall && hall.length > 0 && (
                <section className="rise">
                  <div className="g-panel-head">
                    <h2>Hall of Fame</h2>
                    <span className="g-mono g-muted">Anciens champions</span>
                  </div>
                  <ul className="hall">
                    {hall.map((h) => (
                      <li key={h.month} className="g-panel">
                        <span className="hall-month">{monthLabel(h.month)}</span>
                        <span>
                          <Crown className="mini-crown gold" />
                          <span className={isPremiumName(gold, h.king?.username) ? "prem-name" : undefined}>{h.king?.username ?? "—"}</span>
                        </span>
                        <span>
                          <Crown className="mini-crown pink" />
                          <span className={isPremiumName(gold, h.queen?.username) ? "prem-name" : undefined}>{h.queen?.username ?? "—"}</span>
                        </span>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </>
          )}
        </>
      )}

      {premium && (
        <section className="rise">
          <div className="g-panel-head">
            <h2>Classement France</h2>
            <span className="g-mono g-muted">XP total</span>
          </div>
          {rows.length === 0 ? (
            <p className="g-muted">Le classement se remplit avec les premières séances.</p>
          ) : (
            <ol className="board">
              {rows.map((r, i) => {
                const p = progressFromXp(r.total_xp ?? 0);
                return (
                  <li key={r.user_id} className={`${i === 0 ? "top" : ""}${r.user_id === me.userId ? " me" : ""}`}>
                    <span className="board-pos">{String(i + 1).padStart(2, "0")}</span>
                    <RankEmblem rank={p.rank} size={32} />
                    <span className={`board-name${gold.ids.has(r.user_id) ? " prem-name" : ""}`}>{r.username}</span>
                    <span className="board-xp">{nf.format(r.total_xp ?? 0)}</span>
                  </li>
                );
              })}
            </ol>
          )}
        </section>
      )}
    </main>
  );
}
