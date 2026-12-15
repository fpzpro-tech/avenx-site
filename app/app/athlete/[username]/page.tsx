import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { FollowButton } from "@/components/app/FollowButton";
import { PartnerButton } from "@/components/app/PartnerButton";
import { MessageButton } from "@/components/app/MessageButton";
import { Reactions } from "@/components/app/Reactions";
import { RankEmblem } from "@/components/game/RankEmblem";
import { progressFromXp } from "@/lib/game/levels";
import { getAthlete } from "@/lib/game/profile";
import { getPremium } from "@/lib/premium/access";
import { getPremiumMembers, prem } from "@/lib/premium/members";
import { getPartnerLink } from "@/lib/social/partners";
import { getLatestActivity } from "@/lib/social/reactions";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Profil d'athlète" };

type Props = { params: Promise<{ username: string }> };

const nf = new Intl.NumberFormat("fr-FR");

/** Profil d'un autre athlète, vu depuis l'app (connecté) : suivre, défier au classement. */
export default async function AthletePage({ params }: Props) {
  const me = (await getAthlete())!;
  const username = decodeURIComponent((await params).username).trim();
  const supabase = await createClient();
  const { data: row } = await supabase
    .from("public_profiles")
    .select("user_id, username, avatar_url, total_xp, current_streak, sessions_count, created_at")
    .ilike("username", username.replace(/[%_\\]/g, (c) => `\\${c}`))
    .eq("is_public", true)
    .maybeSingle();
  if (!row?.username) notFound();
  if (row.user_id === me.userId) redirect("/app/profil");

  const [{ data: f }, { data: blk }, members, { premium }, link, acts] = await Promise.all([
    supabase.from("user_follows").select("id").eq("follower_id", me.userId).eq("following_id", row.user_id).maybeSingle(),
    supabase.rpc("avenx_list_my_blocked_users"),
    getPremiumMembers(supabase, { ids: [row.user_id] }),
    getPremium(),
    getPartnerLink(supabase, row.user_id),
    getLatestActivity(supabase, [row.user_id]),
  ]);
  // Réactions : sur sa dernière activité, ou en encouragement sur son profil s'il n'a encore rien fait.
  const act = acts.get(row.user_id) ?? null;
  const gold = members.ids.has(row.user_id);
  if ((Array.isArray(blk) ? blk : []).some((b: { user_id: string }) => b.user_id === row.user_id)) notFound();
  const p = progressFromXp(row.total_xp ?? 0);
  const since = row.created_at
    ? new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric" }).format(new Date(row.created_at))
    : null;

  return (
    <main className="screen">
      <section className="g-panel pad athlete-hero rise" style={{ ["--rank" as string]: p.rank.color }}>
        <span className={prem("athlete-pic big", gold)}>
          {row.avatar_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={row.avatar_url} alt={`Photo de ${row.username}`} />
          ) : (
            <RankEmblem rank={p.rank} size={72} />
          )}
        </span>
        <div>
          <span className="g-tag" style={{ ["--rank" as string]: p.rank.color }}>
            {p.rank.name} · Niv. {p.level}
          </span>
          <h1 className={gold ? "prem-name" : undefined}>{row.username}</h1>
          <span className="g-mono g-muted">
            {nf.format(row.total_xp ?? 0)} XP{since ? ` · membre depuis ${since}` : ""}
          </span>
        </div>
      </section>

      {act && (
        <div className="athlete-react rise">
          <Reactions eventId={act.eventId} targetId={row.user_id} name={row.username} counts={act.counts} mine={act.mine} />
        </div>
      )}

      <section className="tiles rise">
        <div className="g-panel tile gold">
          <span>Niveau</span>
          <b>{p.level}</b>
        </div>
        <div className="g-panel tile orange">
          <span>Série</span>
          <b>
            {row.current_streak ?? 0}
            <small>j</small>
          </b>
        </div>
        <div className="g-panel tile green">
          <span>Séances</span>
          <b>{row.sessions_count ?? 0}</b>
        </div>
      </section>

      <div className="gm-actions rise" id="binome">
        <FollowButton selfId={me.userId} targetId={row.user_id} initial={!!f} />
        <PartnerButton targetId={row.user_id} name={row.username} premium={premium} link={link} />
        <MessageButton targetId={row.user_id} />
        <Link href="/app/social" className="g-btn ghost">
          Le défier au classement
        </Link>
      </div>
    </main>
  );
}
