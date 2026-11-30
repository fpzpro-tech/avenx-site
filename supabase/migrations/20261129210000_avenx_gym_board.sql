-- AVENX web, étape 5 : King & Queen of the Gym.
-- Classement mensuel d'une salle (ou d'un spot) à partir des séances enregistrées dans xp_events.
-- Score de domination sur 1 000 points (cahier des charges §10.2) :
--   progression 30 % (records battus), régularité 25 % (jours d'entraînement),
--   performance relative 20 % (séries et volume comparés aux autres membres de la salle),
--   challenges 15 % (missions réussies dans le mois), contribution 10 % (check-ins et contributions).
-- Garde-fous : une seule séance comptée par jour, séance de 10 min minimum, valeurs plafonnées,
-- profils privés et « masquer mon activité » exclus. Lecture seule (security definer).

create or replace function public.avenx_gym_board(p_gym text, p_month date default null, p_limit integer default 50)
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public'
as $$
declare
  v_gym text := nullif(trim(coalesce(p_gym, '')), '');
  v_start timestamptz := date_trunc('month', coalesce(p_month::timestamptz, now()));
  v_end timestamptz := date_trunc('month', coalesce(p_month::timestamptz, now())) + interval '1 month';
  v_limit int := greatest(1, least(coalesce(p_limit, 50), 100));
  v_uid uuid := auth.uid();
  v_out jsonb;
begin
  if v_gym is null then
    return jsonb_build_object('month', to_char(v_start, 'YYYY-MM'), 'count', 0, 'entries', '[]'::jsonb);
  end if;

  with w as (
    select e.user_id,
           (e.created_at at time zone 'Europe/Paris')::date as d,
           least(greatest(coalesce((e.metadata->>'records')::int, 0), 0), 5) as rec,
           least(greatest(coalesce((e.metadata->>'volume_kg')::numeric, 0), 0), 40000) as vol,
           least(greatest(coalesce((e.metadata->>'sets')::int, 0), 0), 40) as sets
    from public.xp_events e
    where e.source = 'workout_completed'
      and e.created_at >= v_start and e.created_at < v_end
      and (e.metadata->>'gym_id' = v_gym or e.metadata->>'spot_id' = v_gym or e.metadata->>'spot_id' = 'gym:' || v_gym)
      and coalesce((e.metadata->>'minutes')::int, 30) >= 10
  ),
  per_day as (
    select user_id, d, max(rec) as rec, max(vol) as vol, max(sets) as sets from w group by user_id, d
  ),
  agg as (
    select user_id, count(*)::int as days, sum(rec)::int as recs, sum(vol) as vol, sum(sets)::int as sets
    from per_day group by user_id
  ),
  ch as (
    select x.user_id, count(*)::int as n from public.xp_events x
    where x.source = 'challenge_completed' and x.created_at >= v_start and x.created_at < v_end
      and x.user_id in (select user_id from agg)
    group by x.user_id
  ),
  co as (
    select x.user_id, count(*)::int as n from public.xp_events x
    where x.source in ('spot_checkin', 'equipment_contribution', 'gym_contribution')
      and x.created_at >= v_start and x.created_at < v_end
      and x.user_id in (select user_id from agg)
    group by x.user_id
  ),
  scored as (
    select a.user_id, pp.username, pp.avatar_url, coalesce(pp.total_xp, 0) as total_xp, up.gender,
           a.days, a.recs,
           least(a.recs / 6.0, 1) as p_prog,
           least(a.days / 12.0, 1) as p_reg,
           0.5 * (a.sets::numeric / nullif(max(a.sets) over (), 0))
             + 0.5 * (a.vol / nullif(max(a.vol) over (), 0)) as p_perf,
           least(coalesce(ch.n, 0) / 8.0, 1) as p_ch,
           least(coalesce(co.n, 0) / 5.0, 1) as p_co
    from agg a
    join public.public_profiles pp on pp.user_id = a.user_id and pp.username is not null
    left join public.user_profile up on up.user_id = a.user_id
    left join ch on ch.user_id = a.user_id
    left join co on co.user_id = a.user_id
    where public.avenx_user_leaderboard_visible(a.user_id)
  ),
  ranked as (
    select s.*,
           coalesce(s.p_perf, 0) as perf,
           round(1000 * (0.30 * s.p_prog + 0.25 * s.p_reg + 0.20 * coalesce(s.p_perf, 0) + 0.15 * s.p_ch + 0.10 * s.p_co))::int as score
    from scored s
  ),
  r as (
    select ranked.*, rank() over (order by score desc, days desc, user_id) as rk from ranked
  ),
  j as (
    select r.user_id, r.rk, r.gender, jsonb_build_object(
      'rank', r.rk,
      'username', r.username,
      'avatar_url', r.avatar_url,
      'total_xp', r.total_xp,
      'score', r.score,
      'days', r.days,
      'records', r.recs,
      'is_self', r.user_id = v_uid,
      'category', case r.gender when 'male' then 'king' when 'female' then 'queen' else null end,
      'parts', jsonb_build_object(
        'progression', round(300 * r.p_prog),
        'regularite', round(250 * r.p_reg),
        'performance', round(200 * r.perf),
        'challenges', round(150 * r.p_ch),
        'communaute', round(100 * r.p_co)
      )
    ) as doc
    from r
  )
  select jsonb_build_object(
    'month', to_char(v_start, 'YYYY-MM'),
    'count', (select count(*) from j),
    'entries', coalesce((select jsonb_agg(doc order by rk) from (select * from j order by rk limit v_limit) t), '[]'::jsonb),
    'self', (select doc from j where user_id = v_uid),
    'king', (select doc from j where gender = 'male' order by rk limit 1),
    'queen', (select doc from j where gender = 'female' order by rk limit 1)
  ) into v_out;

  return v_out;
end;
$$;

-- Hall of Fame : King et Queen des mois passés (6 derniers mois terminés).
create or replace function public.avenx_gym_hall_of_fame(p_gym text, p_months integer default 6)
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public'
as $$
declare
  v_out jsonb := '[]'::jsonb;
  v_board jsonb;
  v_month date;
  i int;
begin
  for i in 1 .. greatest(1, least(coalesce(p_months, 6), 12)) loop
    v_month := (date_trunc('month', now()) - make_interval(months => i))::date;
    v_board := public.avenx_gym_board(p_gym, v_month, 1);
    if coalesce((v_board->>'count')::int, 0) > 0 then
      v_out := v_out || jsonb_build_array(jsonb_build_object(
        'month', v_board->>'month',
        'king', v_board->'king',
        'queen', v_board->'queen',
        'leader', v_board->'entries'->0
      ));
    end if;
  end loop;
  return v_out;
end;
$$;

grant execute on function public.avenx_gym_board(text, date, integer) to anon, authenticated;
grant execute on function public.avenx_gym_hall_of_fame(text, integer) to anon, authenticated;

-- Profil public partageable (/u/<pseudo>) : uniquement les profils publics, uniquement des chiffres déjà publics.
create or replace function public.avenx_public_card(p_username text)
returns jsonb
language sql
stable
security definer
set search_path to 'public'
as $$
  select jsonb_build_object(
    'username', pp.username,
    'avatar_url', pp.avatar_url,
    'total_xp', coalesce(pp.total_xp, 0),
    'current_streak', coalesce(pp.current_streak, 0),
    'sessions_count', coalesce(pp.sessions_count, 0),
    'since', to_char(pp.created_at, 'YYYY-MM')
  )
  from public.public_profiles pp
  where lower(pp.username) = lower(trim(coalesce(p_username, '')))
    and pp.is_public = true
  limit 1;
$$;

grant execute on function public.avenx_public_card(text) to anon, authenticated;
