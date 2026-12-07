-- AVENX : « Nouveaux dans ta salle ».
-- Liste les athlètes qui viennent de s'inscrire sur AVENX (ou de choisir cette salle) et qui ont
-- la même salle principale que l'appelant (auth.users.raw_user_meta_data->'avenx_gym').
-- Confidentialité : seulement les profils publics, pas « masquer mon activité », pas les comptes
-- bloqués dans un sens ou dans l'autre, jamais l'appelant. La salle vient du compte de
-- l'appelant (pas de paramètre) : impossible de lister les membres d'une autre salle.
-- Lecture seule (security definer pour lire la salle principale dans auth.users).

create or replace function public.avenx_gym_newcomers(p_days integer default 14, p_limit integer default 30)
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public'
as $$
declare
  v_uid uuid := auth.uid();
  v_days int := greatest(1, least(coalesce(p_days, 14), 60));
  v_limit int := greatest(1, least(coalesce(p_limit, 30), 50));
  v_gym text;
  v_out jsonb;
begin
  if v_uid is null then
    return jsonb_build_object('gym', null, 'count', 0, 'entries', '[]'::jsonb);
  end if;
  select nullif(trim(coalesce(u.raw_user_meta_data->'avenx_gym'->>'id', '')), '') into v_gym
    from auth.users u where u.id = v_uid;
  if v_gym is null then
    return jsonb_build_object('gym', null, 'count', 0, 'entries', '[]'::jsonb);
  end if;

  with m as (
    select u.id as user_id,
           u.created_at as signed_up_at,
           case when (u.raw_user_meta_data->'avenx_gym'->>'since') ~ '^\d{4}-\d{2}-\d{2}T'
                then (u.raw_user_meta_data->'avenx_gym'->>'since')::timestamptz end as gym_since
      from auth.users u
     where u.id <> v_uid
       and u.raw_user_meta_data->'avenx_gym'->>'id' = v_gym
       and u.deleted_at is null
  ),
  n as (
    select m.user_id,
           greatest(m.signed_up_at, coalesce(m.gym_since, m.signed_up_at)) as joined_at,
           m.signed_up_at > now() - make_interval(days => v_days) as new_account,
           pp.username, pp.avatar_url, coalesce(pp.total_xp, 0) as total_xp
      from m
      join public.public_profiles pp on pp.user_id = m.user_id
     where pp.is_public
       and nullif(trim(coalesce(pp.username, '')), '') is not null
       and not coalesce(pp.hide_leaderboard_activity, false)
       and not public.avenx_blocked_pair(v_uid, m.user_id)
  ),
  recent as (
    select * from n where joined_at > now() - make_interval(days => v_days)
  )
  select jsonb_build_object(
           'gym', v_gym,
           'days', v_days,
           'count', (select count(*) from recent),
           'entries', coalesce((
             select jsonb_agg(jsonb_build_object(
                      'user_id', r.user_id,
                      'username', r.username,
                      'avatar_url', r.avatar_url,
                      'total_xp', r.total_xp,
                      'joined_at', r.joined_at,
                      'new_account', r.new_account,
                      'following', exists (select 1 from public.user_follows f
                                            where f.follower_id = v_uid and f.following_id = r.user_id))
                    order by r.joined_at desc)
               from (select * from recent order by joined_at desc limit v_limit) r
           ), '[]'::jsonb))
    into v_out;
  return v_out;
end;
$$;

revoke all on function public.avenx_gym_newcomers(integer, integer) from public, anon;
grant execute on function public.avenx_gym_newcomers(integer, integer) to authenticated;
