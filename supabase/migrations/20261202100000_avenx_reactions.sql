-- AVENX : réactions emoji sur l'activité de la communauté.
-- Chaque carte « La communauté bouge » montre la dernière activité publique d'un athlète
-- (séance validée, défi relevé, check-in spot) avec l'XP gagnée. On peut y réagir avec
-- quelques emojis ; l'athlète les retrouve dans sa boîte « Réactions » (cloche du HUD).
-- Blocage respecté dans les deux sens, pas de réaction à soi-même, limite anti-spam.
-- Le journal détaillé de séance (charges, exercices) n'est jamais exposé.

create table if not exists public.activity_reactions (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.xp_events(id) on delete cascade,
  actor_id uuid not null references auth.users(id) on delete cascade,
  target_id uuid not null references auth.users(id) on delete cascade,
  emoji text not null check (emoji in ('❤️', '🔥', '💪', '👏', '🏆', '😮')),
  created_at timestamptz not null default now(),
  seen_at timestamptz,
  unique (event_id, actor_id, emoji),
  check (actor_id <> target_id)
);
create index if not exists activity_reactions_target_idx on public.activity_reactions (target_id, created_at desc);
create index if not exists activity_reactions_actor_idx on public.activity_reactions (actor_id, created_at desc);
alter table public.activity_reactions enable row level security;
drop policy if exists activity_reactions_own on public.activity_reactions;
create policy activity_reactions_own on public.activity_reactions for select to authenticated
  using (actor_id = auth.uid() or target_id = auth.uid());

create index if not exists xp_events_user_created_idx on public.xp_events (user_id, created_at desc);

create or replace function public.avenx_blocked_pair(a uuid, b uuid)
returns boolean language sql stable security definer set search_path to 'public' as $$
  select exists (select 1 from public.user_blocks
                  where (blocker_id = a and blocked_id = b) or (blocker_id = b and blocked_id = a));
$$;
revoke all on function public.avenx_blocked_pair(uuid, uuid) from public, anon, authenticated;

-- Dernière activité publique de chaque athlète demandé, avec le total de chaque emoji
-- et les emojis que j'ai déjà mis.
create or replace function public.avenx_latest_activity(p_users uuid[])
returns table (
  user_id uuid,
  event_id uuid,
  kind text,
  label text,
  xp int,
  created_at timestamptz,
  counts jsonb,
  mine text[]
)
language sql stable security definer set search_path to 'public' as $$
  with me as (select auth.uid() as uid),
  who as (
    select pp.user_id
      from public.public_profiles pp, me
     where pp.user_id = any ((coalesce(p_users, '{}'::uuid[]))[1:40])
       and me.uid is not null
       and pp.is_public
       and not coalesce(pp.hide_leaderboard_activity, false)
       and not public.avenx_blocked_pair(me.uid, pp.user_id)
  ),
  last as (
    select distinct on (e.user_id) e.user_id, e.id, e.source, e.xp_amount, e.created_at, e.metadata
      from public.xp_events e
      join who on who.user_id = e.user_id
     where e.source in ('workout_completed', 'challenge_completed', 'spot_checkin')
       and e.created_at > now() - interval '30 days'
     order by e.user_id, e.created_at desc
  )
  select l.user_id,
         l.id,
         l.source,
         case l.source
           when 'workout_completed' then nullif(left(coalesce(l.metadata->>'focus', ''), 40), '')
           else null
         end,
         coalesce(l.xp_amount, 0),
         l.created_at,
         coalesce((select jsonb_object_agg(c.emoji, c.n)
                     from (select r.emoji, count(*)::int as n
                             from public.activity_reactions r
                            where r.event_id = l.id
                            group by r.emoji) c), '{}'::jsonb),
         coalesce((select array_agg(r.emoji)
                     from public.activity_reactions r, me
                    where r.event_id = l.id and r.actor_id = me.uid), '{}'::text[])
    from last l;
$$;
revoke all on function public.avenx_latest_activity(uuid[]) from public, anon;
grant execute on function public.avenx_latest_activity(uuid[]) to authenticated;

-- Met ou retire un emoji sur une activité.
create or replace function public.avenx_react(p_event_id uuid, p_emoji text)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare
  v_uid uuid := auth.uid();
  v_target uuid;
  v_deleted int;
begin
  if v_uid is null then return jsonb_build_object('ok', false, 'reason', 'not_authenticated'); end if;
  if p_emoji is null or p_emoji not in ('❤️', '🔥', '💪', '👏', '🏆', '😮') then
    return jsonb_build_object('ok', false, 'reason', 'bad_emoji');
  end if;

  select e.user_id into v_target
    from public.xp_events e
    join public.public_profiles pp on pp.user_id = e.user_id
   where e.id = p_event_id
     and e.source in ('workout_completed', 'challenge_completed', 'spot_checkin')
     and pp.is_public and not coalesce(pp.hide_leaderboard_activity, false);
  if v_target is null then return jsonb_build_object('ok', false, 'reason', 'not_found'); end if;
  if v_target = v_uid then return jsonb_build_object('ok', false, 'reason', 'self'); end if;
  if public.avenx_blocked_pair(v_uid, v_target) then return jsonb_build_object('ok', false, 'reason', 'blocked'); end if;

  delete from public.activity_reactions
   where event_id = p_event_id and actor_id = v_uid and emoji = p_emoji;
  get diagnostics v_deleted = row_count;
  if v_deleted > 0 then return jsonb_build_object('ok', true, 'on', false); end if;

  if (select count(*) from public.activity_reactions
       where actor_id = v_uid and created_at > now() - interval '1 hour') >= 60 then
    return jsonb_build_object('ok', false, 'reason', 'rate_limited');
  end if;

  insert into public.activity_reactions (event_id, actor_id, target_id, emoji)
  values (p_event_id, v_uid, v_target, p_emoji)
  on conflict do nothing;
  return jsonb_build_object('ok', true, 'on', true);
end;
$$;
revoke all on function public.avenx_react(uuid, text) from public, anon;
grant execute on function public.avenx_react(uuid, text) to authenticated;

-- Réactions reçues (30 derniers jours), les plus récentes d'abord.
create or replace function public.avenx_reactions_inbox(p_limit int default 50)
returns table (
  id uuid,
  emoji text,
  created_at timestamptz,
  seen boolean,
  actor_username text,
  actor_avatar text,
  kind text,
  label text,
  xp int,
  event_at timestamptz
)
language sql stable security definer set search_path to 'public' as $$
  select r.id, r.emoji, r.created_at, r.seen_at is not null,
         pp.username, pp.avatar_url,
         e.source,
         case e.source when 'workout_completed' then nullif(left(coalesce(e.metadata->>'focus', ''), 40), '') else null end,
         coalesce(e.xp_amount, 0), e.created_at
    from public.activity_reactions r
    join public.xp_events e on e.id = r.event_id
    left join public.public_profiles pp on pp.user_id = r.actor_id
   where r.target_id = auth.uid()
     and r.created_at > now() - interval '30 days'
     and not public.avenx_blocked_pair(r.actor_id, r.target_id)
   order by r.created_at desc
   limit greatest(1, least(coalesce(p_limit, 50), 100));
$$;
revoke all on function public.avenx_reactions_inbox(int) from public, anon;
grant execute on function public.avenx_reactions_inbox(int) to authenticated;

-- Nombre de réactions pas encore vues (pastille de la cloche).
create or replace function public.avenx_reactions_unseen()
returns int language sql stable security definer set search_path to 'public' as $$
  select count(*)::int
    from public.activity_reactions r
   where r.target_id = auth.uid() and r.seen_at is null
     and r.created_at > now() - interval '30 days'
     and not public.avenx_blocked_pair(r.actor_id, r.target_id);
$$;
revoke all on function public.avenx_reactions_unseen() from public, anon;
grant execute on function public.avenx_reactions_unseen() to authenticated;

create or replace function public.avenx_reactions_mark_seen()
returns void language sql security definer set search_path to 'public' as $$
  update public.activity_reactions set seen_at = now()
   where target_id = auth.uid() and seen_at is null;
$$;
revoke all on function public.avenx_reactions_mark_seen() from public, anon;
grant execute on function public.avenx_reactions_mark_seen() to authenticated;
