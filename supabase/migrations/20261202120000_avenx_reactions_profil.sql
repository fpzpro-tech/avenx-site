-- AVENX : réagir à un athlète même sans séance récente.
-- Si l'athlète n'a pas d'activité publique sur 30 jours, la réaction va sur son profil
-- (« encouragement », event_id vide). Mêmes règles : profil public, pas soi-même, pas de blocage,
-- 60 réactions/heure. À lancer après 20261202100000_avenx_reactions.sql. Relançable.

alter table public.activity_reactions alter column event_id drop not null;
alter table public.activity_reactions drop constraint if exists activity_reactions_event_id_actor_id_emoji_key;
create unique index if not exists activity_reactions_uniq
  on public.activity_reactions (coalesce(event_id, '00000000-0000-0000-0000-000000000000'::uuid), actor_id, target_id, emoji);

-- Dernière activité de chaque athlète ; sans activité, une ligne « profile » (event_id vide)
-- avec les encouragements des 30 derniers jours.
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
       and pp.user_id <> me.uid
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
  select w.user_id,
         l.id,
         coalesce(l.source, 'profile'),
         case l.source
           when 'workout_completed' then nullif(left(coalesce(l.metadata->>'focus', ''), 40), '')
           else null
         end,
         coalesce(l.xp_amount, 0),
         l.created_at,
         coalesce((select jsonb_object_agg(c.emoji, c.n)
                     from (select r.emoji, count(*)::int as n
                             from public.activity_reactions r
                            where (l.id is not null and r.event_id = l.id)
                               or (l.id is null and r.event_id is null and r.target_id = w.user_id
                                   and r.created_at > now() - interval '30 days')
                            group by r.emoji) c), '{}'::jsonb),
         coalesce((select array_agg(r.emoji)
                     from public.activity_reactions r, me
                    where r.actor_id = me.uid
                      and ((l.id is not null and r.event_id = l.id)
                        or (l.id is null and r.event_id is null and r.target_id = w.user_id
                            and r.created_at > now() - interval '30 days'))), '{}'::text[])
    from who w
    left join last l on l.user_id = w.user_id;
$$;
revoke all on function public.avenx_latest_activity(uuid[]) from public, anon;
grant execute on function public.avenx_latest_activity(uuid[]) to authenticated;

-- Met ou retire un encouragement sur le profil d'un athlète.
create or replace function public.avenx_react_athlete(p_target uuid, p_emoji text)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare
  v_uid uuid := auth.uid();
  v_deleted int;
begin
  if v_uid is null then return jsonb_build_object('ok', false, 'reason', 'not_authenticated'); end if;
  if p_emoji is null or p_emoji not in ('❤️', '🔥', '💪', '👏', '🏆', '😮') then
    return jsonb_build_object('ok', false, 'reason', 'bad_emoji');
  end if;
  if not exists (select 1 from public.public_profiles pp
                  where pp.user_id = p_target and pp.is_public
                    and not coalesce(pp.hide_leaderboard_activity, false)) then
    return jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;
  if p_target = v_uid then return jsonb_build_object('ok', false, 'reason', 'self'); end if;
  if public.avenx_blocked_pair(v_uid, p_target) then return jsonb_build_object('ok', false, 'reason', 'blocked'); end if;

  delete from public.activity_reactions
   where event_id is null and actor_id = v_uid and target_id = p_target and emoji = p_emoji
     and created_at > now() - interval '30 days';
  get diagnostics v_deleted = row_count;
  if v_deleted > 0 then return jsonb_build_object('ok', true, 'on', false); end if;

  if (select count(*) from public.activity_reactions
       where actor_id = v_uid and created_at > now() - interval '1 hour') >= 60 then
    return jsonb_build_object('ok', false, 'reason', 'rate_limited');
  end if;

  -- Un ancien encouragement (plus de 30 jours) avec le même emoji est remplacé.
  delete from public.activity_reactions
   where event_id is null and actor_id = v_uid and target_id = p_target and emoji = p_emoji;
  insert into public.activity_reactions (event_id, actor_id, target_id, emoji)
  values (null, v_uid, p_target, p_emoji);
  return jsonb_build_object('ok', true, 'on', true);
end;
$$;
revoke all on function public.avenx_react_athlete(uuid, text) from public, anon;
grant execute on function public.avenx_react_athlete(uuid, text) to authenticated;

-- Boîte de réception : les encouragements de profil apparaissent aussi (kind « profile »).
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
         coalesce(e.source, 'profile'),
         case e.source when 'workout_completed' then nullif(left(coalesce(e.metadata->>'focus', ''), 40), '') else null end,
         coalesce(e.xp_amount, 0), e.created_at
    from public.activity_reactions r
    left join public.xp_events e on e.id = r.event_id
    left join public.public_profiles pp on pp.user_id = r.actor_id
   where r.target_id = auth.uid()
     and r.created_at > now() - interval '30 days'
     and not public.avenx_blocked_pair(r.actor_id, r.target_id)
   order by r.created_at desc
   limit greatest(1, least(coalesce(p_limit, 50), 100));
$$;
revoke all on function public.avenx_reactions_inbox(int) from public, anon;
grant execute on function public.avenx_reactions_inbox(int) to authenticated;
