-- AVENX web, étape 8 : XP calculée par le serveur.
-- Le site n'écrit plus lui-même l'XP, les records ni la progression : il envoie le journal de séance
-- et la base recalcule tout avec des plafonds. Les tables gardent le format de l'app iPhone
-- (xp_events « workout_completed » / « challenge_completed », user_progress, public_profiles).
--
-- Plafonds anti-triche :
--   séance : 40 séries max, séries de plus de 100 reps ou 500 kg ignorées, 10 min mini pour l'XP complète,
--            2 séances créditées par jour au maximum, 3 records crédités par séance ;
--   XP     : 50 (séance) + 2 par série (30 max) + 10 par record ;
--   records : recalculés ici à partir de l'historique (1RM estimé, formule d'Epley).
--
-- Rien n'est retiré à l'app iPhone : ses droits d'écriture restent en place tant qu'elle n'utilise
-- pas ces fonctions. Le verrouillage (retrait des insert/update côté client) se fera ensuite.

create or replace function public.avenx_e1rm(p_kg numeric, p_reps int)
returns numeric
language sql
immutable
as $$
  select case when coalesce(p_kg, 0) > 0 then p_kg * (1 + p_reps / 30.0) else p_reps::numeric end;
$$;

create or replace function public.avenx_record_workout(
  p_session_id text,
  p_started_at timestamptz,
  p_minutes integer,
  p_gym_id text,
  p_program_id text,
  p_focus text,
  p_log jsonb
)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_uid uuid := auth.uid();
  v_source_id text;
  v_date date;
  v_minutes int := greatest(1, least(coalesce(p_minutes, 1), 600));
  v_log jsonb := '[]'::jsonb;
  v_sets int := 0;
  v_volume numeric := 0;
  v_records int := 0;
  v_names text[] := '{}';
  v_today_count int;
  v_xp int;
  v_ex jsonb;
  v_set jsonb;
  v_clean jsonb;
  v_kg numeric;
  v_reps int;
  v_best numeric;
  v_prev numeric;
  v_last date;
  v_streak int;
  v_total int;
  v_workouts int;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'reason', 'not_authenticated');
  end if;
  if p_started_at is null or p_started_at > now() + interval '10 minutes' or p_started_at < now() - interval '14 days' then
    return jsonb_build_object('ok', false, 'reason', 'invalid_date');
  end if;

  v_source_id := 'workout:' || v_uid || ':' || left(coalesce(p_session_id, 'libre'), 80) || ':' || (extract(epoch from p_started_at) * 1000)::bigint;
  if exists (select 1 from public.xp_events where user_id = v_uid and source = 'workout_completed' and source_id = v_source_id) then
    return jsonb_build_object('ok', true, 'duplicate', true);
  end if;

  v_date := (p_started_at at time zone 'Europe/Paris')::date;

  -- Nettoyage du journal : [{id, n, s: [[kg, reps], ...]}]
  for v_ex in select * from jsonb_array_elements(coalesce(p_log, '[]'::jsonb)) limit 20 loop
    v_clean := '[]'::jsonb;
    v_best := 0;
    for v_set in select * from jsonb_array_elements(coalesce(v_ex->'s', '[]'::jsonb)) loop
      exit when v_sets >= 40;
      v_kg := case when jsonb_typeof(v_set->0) = 'number' then (v_set->>0)::numeric else null end;
      v_reps := case when jsonb_typeof(v_set->1) = 'number' then round((v_set->>1)::numeric)::int else 0 end;
      -- Série invraisemblable (plus de 100 reps ou 500 kg) : ignorée, pas plafonnée.
      continue when v_reps <= 0 or v_reps > 100 or coalesce(v_kg, 0) < 0 or coalesce(v_kg, 0) > 500;
      v_clean := v_clean || jsonb_build_array(jsonb_build_array(v_kg, v_reps));
      v_sets := v_sets + 1;
      v_volume := v_volume + coalesce(v_kg, 0) * v_reps;
      v_best := greatest(v_best, public.avenx_e1rm(v_kg, v_reps));
    end loop;
    continue when jsonb_array_length(v_clean) = 0;
    v_log := v_log || jsonb_build_array(jsonb_build_object(
      'id', left(coalesce(v_ex->>'id', 'exercice'), 60),
      'n', left(coalesce(v_ex->>'n', v_ex->>'id', 'Exercice'), 80),
      's', v_clean
    ));
    v_names := v_names || left(coalesce(v_ex->>'n', v_ex->>'id', 'Exercice'), 80);

    -- Record : meilleur 1RM estimé des séances précédentes pour cet exercice.
    select max(public.avenx_e1rm(
             case when jsonb_typeof(s->0) = 'number' then (s->>0)::numeric else null end,
             coalesce((s->>1)::int, 0)))
      into v_prev
      from public.xp_events e,
           jsonb_array_elements(coalesce(e.metadata->'log', '[]'::jsonb)) le,
           jsonb_array_elements(coalesce(le->'s', '[]'::jsonb)) s
     where e.user_id = v_uid and e.source = 'workout_completed' and le->>'id' = v_ex->>'id';
    if v_prev is not null and v_best > v_prev + 0.01 then
      v_records := v_records + 1;
    end if;
  end loop;

  if v_sets = 0 then
    return jsonb_build_object('ok', false, 'reason', 'empty');
  end if;

  select count(*) into v_today_count
    from public.xp_events
   where user_id = v_uid and source = 'workout_completed' and metadata->>'performed_date' = v_date::text;

  v_records := least(v_records, 3);
  if v_today_count >= 2 then
    v_xp := 1; -- séance enregistrée, mais plus d'XP pour aujourd'hui
  elsif v_minutes < 10 then
    v_xp := 10;
  else
    v_xp := 50 + least(30, v_sets * 2) + v_records * 10;
  end if;

  insert into public.xp_events (user_id, source, source_id, xp_amount, metadata)
  values (v_uid, 'workout_completed', v_source_id, v_xp, jsonb_build_object(
    'app', 'web',
    'server', true,
    'performed_date', v_date,
    'session_id', left(coalesce(p_session_id, ''), 80),
    'program_id', left(coalesce(p_program_id, ''), 80),
    'focus', left(coalesce(p_focus, ''), 80),
    'gym_id', nullif(left(coalesce(p_gym_id, ''), 80), ''),
    'spot_id', case when coalesce(p_gym_id, '') <> '' then 'gym:' || left(p_gym_id, 80) else null end,
    'was_completed', true,
    'minutes', v_minutes,
    'sets', v_sets,
    'volume_kg', round(v_volume),
    'records', v_records,
    'log', v_log
  ));

  -- workout_sessions n'est pas rempli : sa colonne spot_id est obligatoire et référence la table spots,
  -- or une salle n'y figure pas. La séance vit dans xp_events (même source que l'app iPhone).

  select last_workout_date, coalesce(current_streak, 0), coalesce(xp_total, 0), coalesce(workouts_completed, 0)
    into v_last, v_streak, v_total, v_workouts
    from public.user_progress where user_id = v_uid;
  v_streak := case
    when v_last = v_date then greatest(1, v_streak)
    when v_last = v_date - 1 then v_streak + 1
    when v_last > v_date then greatest(1, v_streak)
    else 1 end;
  v_total := coalesce(v_total, 0) + v_xp;
  v_workouts := coalesce(v_workouts, 0) + 1;

  insert into public.user_progress (user_id, xp_total, workouts_completed, current_streak, last_workout_date)
  values (v_uid, v_total, v_workouts, v_streak, v_date)
  on conflict (user_id) do update set
    xp_total = excluded.xp_total,
    workouts_completed = excluded.workouts_completed,
    current_streak = excluded.current_streak,
    last_workout_date = greatest(coalesce(public.user_progress.last_workout_date, excluded.last_workout_date), excluded.last_workout_date);

  update public.public_profiles
     set total_xp = v_total, sessions_count = v_workouts, current_streak = v_streak
   where user_id = v_uid;

  return jsonb_build_object('ok', true, 'xp', v_xp, 'sets', v_sets, 'volume', round(v_volume), 'records', v_records, 'streak', v_streak, 'xp_total', v_total);
end;
$$;

-- Mission réussie : la base vérifie la progression avant de donner l'XP.
create or replace function public.avenx_claim_challenge(p_challenge_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_uid uuid := auth.uid();
  v_ch public.challenges%rowtype;
  v_today date := (now() at time zone 'Europe/Paris')::date;
  v_start date;
  v_end date;
  v_key text;
  v_progress int;
  v_total int;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'reason', 'not_authenticated');
  end if;
  select * into v_ch from public.challenges where id = p_challenge_id and active = true;
  if not found or v_ch.type not in ('daily', 'weekly') or v_ch.metric not in ('workouts', 'reps') then
    return jsonb_build_object('ok', false, 'reason', 'unknown_challenge');
  end if;

  if v_ch.type = 'daily' then
    v_start := v_today; v_end := v_today; v_key := v_today::text;
  else
    v_start := date_trunc('week', v_today)::date; v_end := v_start + 6; v_key := to_char(v_today, 'IYYY-"W"IW');
  end if;

  if exists (select 1 from public.xp_events where user_id = v_uid and source = 'challenge_completed'
             and source_id = 'challenge:' || p_challenge_id || ':' || v_key) then
    return jsonb_build_object('ok', true, 'duplicate', true);
  end if;

  if v_ch.metric = 'workouts' then
    select count(*) into v_progress from public.xp_events
     where user_id = v_uid and source = 'workout_completed'
       and (metadata->>'performed_date')::date between v_start and v_end;
  else
    select coalesce(sum(least(coalesce((s->>1)::int, 0), 100)), 0) into v_progress
      from public.xp_events e,
           jsonb_array_elements(coalesce(e.metadata->'log', '[]'::jsonb)) le,
           jsonb_array_elements(coalesce(le->'s', '[]'::jsonb)) s
     where e.user_id = v_uid and e.source = 'workout_completed'
       and (e.metadata->>'performed_date')::date between v_start and v_end;
  end if;

  if v_progress < v_ch.target_value then
    return jsonb_build_object('ok', false, 'reason', 'not_done', 'progress', v_progress);
  end if;

  insert into public.xp_events (user_id, source, source_id, xp_amount, metadata)
  values (v_uid, 'challenge_completed', 'challenge:' || p_challenge_id || ':' || v_key, least(v_ch.reward_xp, 500),
          jsonb_build_object('app', 'web', 'server', true, 'challenge_id', p_challenge_id, 'period_key', v_key));

  insert into public.user_challenges (user_id, challenge_id, progress, completed, completed_at, period_key, period_start, period_end)
  values (v_uid, p_challenge_id, v_progress, true, now(), v_key, v_start, v_end)
  on conflict (user_id, challenge_id) do update set
    progress = excluded.progress, completed = true, completed_at = now(),
    period_key = excluded.period_key, period_start = excluded.period_start, period_end = excluded.period_end;

  insert into public.user_progress (user_id, xp_total) values (v_uid, least(v_ch.reward_xp, 500))
  on conflict (user_id) do update set xp_total = coalesce(public.user_progress.xp_total, 0) + least(v_ch.reward_xp, 500)
  returning xp_total into v_total;
  update public.public_profiles set total_xp = v_total where user_id = v_uid;

  return jsonb_build_object('ok', true, 'xp', least(v_ch.reward_xp, 500), 'xp_total', v_total);
end;
$$;

revoke all on function public.avenx_record_workout(text, timestamptz, integer, text, text, text, jsonb) from public, anon;
revoke all on function public.avenx_claim_challenge(uuid) from public, anon;
grant execute on function public.avenx_record_workout(text, timestamptz, integer, text, text, text, jsonb) to authenticated;
grant execute on function public.avenx_claim_challenge(uuid) to authenticated;
