-- AVENX : défis tournants (missions du jour et de la semaine).
--
-- La banque de défis (avenx_challenge_pool) vient de lib/challenges/pool.ts : le site tire chaque jour
-- 3 défis du jour et chaque semaine 3 défis de la semaine par athlète, selon son niveau, son matériel
-- et son objectif, sans reprendre ceux qui viennent de sortir.
--
-- avenx_claim_rotation vérifie la validation côté base, comme avenx_claim_challenge :
--   * la progression est recalculée à partir des séances enregistrées (xp_events « workout_completed »),
--     des ressentis (workout_feedbacks) et de l'XP gagnée, sur la journée ou la semaine (heure de Paris) ;
--   * une récompense par défi et par période (source_id rotation:<clé>:<période>) ;
--   * 3 défis du jour et 3 défis de la semaine validables au plus par période ;
--   * XP plafonnée à 300 par défi.
-- Les tables de l'app iPhone (challenges, user_challenges) ne sont pas touchées.

create table if not exists public.avenx_challenge_pool (
  key text primary key,
  cadence text not null check (cadence in ('daily', 'weekly')),
  metric text not null,
  pattern text,
  targets int[] not null check (array_length(targets, 1) = 4),
  xp int[] not null check (array_length(xp, 1) = 4),
  title text not null,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

alter table public.avenx_challenge_pool enable row level security;
drop policy if exists "avenx_challenge_pool_read" on public.avenx_challenge_pool;
create policy "avenx_challenge_pool_read" on public.avenx_challenge_pool for select to authenticated using (true);

-- BEGIN POOL (généré par scripts/gen-challenge-pool.mjs, ne pas modifier à la main)
insert into public.avenx_challenge_pool (key, cadence, metric, pattern, targets, xp, title) values
  ('d_session', 'daily', 'workouts', null, '{1,1,1,1}', '{15,20,20,25}', 'Présent au rendez-vous'),
  ('d_reps', 'daily', 'reps', null, '{60,100,150,220}', '{20,30,30,35}', 'Compteur de reps'),
  ('d_sets', 'daily', 'sets', null, '{8,12,16,20}', '{20,30,30,35}', 'Série après série'),
  ('d_minutes', 'daily', 'minutes', null, '{20,30,45,60}', '{15,20,20,25}', 'Minutes actives'),
  ('d_long', 'daily', 'best_minutes', null, '{25,35,50,65}', '{20,30,30,35}', 'Pas de demi-mesure'),
  ('d_bigset', 'daily', 'best_sets', null, '{10,14,18,22}', '{20,30,30,35}', 'Grosse séance'),
  ('d_variety', 'daily', 'variety', null, '{3,4,6,7}', '{15,20,20,25}', 'Touche-à-tout'),
  ('d_push_reps', 'daily', 'ex_reps', 'push-?ups?|pompe', '{20,40,70,100}', '{20,30,30,35}', 'Pompes du jour'),
  ('d_push_set', 'daily', 'best_ex_reps', 'push-?ups?|pompe', '{8,15,25,35}', '{20,30,30,35}', 'D''une traite'),
  ('d_push_sets', 'daily', 'ex_sets', 'push-?ups?|pompe', '{3,4,5,6}', '{15,20,20,25}', 'Poussée au sol'),
  ('d_pull_reps', 'daily', 'ex_reps', 'pull-?ups?|chin-?ups?|traction', '{5,15,30,50}', '{20,30,30,35}', 'La barre t''appelle'),
  ('d_pull_set', 'daily', 'best_ex_reps', 'pull-?ups?|chin-?ups?|traction', '{3,6,10,15}', '{25,35,35,45}', 'Menton au-dessus'),
  ('d_pull_sets', 'daily', 'ex_sets', 'pull-?ups?|chin-?ups?|traction', '{2,3,5,6}', '{15,20,20,25}', 'Accroché'),
  ('d_dip_reps', 'daily', 'ex_reps', 'dip', '{10,25,45,70}', '{20,30,30,35}', 'Dips du jour'),
  ('d_dip_set', 'daily', 'best_ex_reps', 'dip', '{5,10,15,22}', '{20,30,30,35}', 'Bras tendus'),
  ('d_dip_sets', 'daily', 'ex_sets', 'dip', '{2,3,4,5}', '{15,20,20,25}', 'Aux barres'),
  ('d_squat_reps', 'daily', 'ex_reps', 'squat|lunge|fente', '{20,40,70,100}', '{20,30,30,35}', 'Jambes de béton'),
  ('d_squat_set', 'daily', 'best_ex_reps', 'squat|lunge|fente', '{15,25,40,50}', '{20,30,30,35}', 'Ça brûle'),
  ('d_legs_sets', 'daily', 'ex_sets', 'squat|lunge|fente|leg-press|presse|leg-curl|leg-extension|deadlift|soulev|calf|mollet|hip|glute|fessier|nordic|swing', '{3,5,7,9}', '{20,30,30,35}', 'Pas de skip leg day'),
  ('d_legs_reps', 'daily', 'ex_reps', 'squat|lunge|fente|leg-press|presse|leg-curl|leg-extension|deadlift|soulev|calf|mollet|hip|glute|fessier|nordic|swing', '{30,60,90,130}', '{20,30,30,35}', 'Bas du corps'),
  ('d_core_sets', 'daily', 'ex_sets', 'crunch|knee-raise|leg-raise|relev|ab-wheel|abdo|v-up|sit-up|dragon|toes', '{2,3,4,6}', '{15,20,20,25}', 'Sangle abdo'),
  ('d_core_reps', 'daily', 'ex_reps', 'crunch|knee-raise|leg-raise|relev|ab-wheel|abdo|v-up|sit-up|dragon|toes', '{20,40,60,90}', '{20,30,30,35}', 'Abdos du jour'),
  ('d_hold', 'daily', 'ex_reps', 'plank|gainage|hollow|l-sit|hold', '{60,90,150,240}', '{15,20,20,25}', 'Gainage chrono'),
  ('d_hold_set', 'daily', 'best_ex_reps', 'plank|gainage|hollow|l-sit|hold', '{30,45,75,120}', '{20,30,30,35}', 'Statue'),
  ('d_row_sets', 'daily', 'ex_sets', 'row|tirage|pulldown|face-pull', '{3,4,6,8}', '{15,20,20,25}', 'Dos large'),
  ('d_row_reps', 'daily', 'ex_reps', 'row|tirage|pulldown|face-pull', '{20,40,60,80}', '{20,30,30,35}', 'Tire fort'),
  ('d_shoulder_sets', 'daily', 'ex_sets', 'shoulder|militaire|lateral|latérale|pike|piqu|face-pull|oiseau|rear-delt|épaule', '{2,3,5,6}', '{15,20,20,25}', 'Épaules en feu'),
  ('d_shoulder_reps', 'daily', 'ex_reps', 'shoulder|militaire|lateral|latérale|pike|piqu|face-pull|oiseau|rear-delt|épaule', '{20,30,50,70}', '{20,30,30,35}', 'Carrure'),
  ('d_arms_sets', 'daily', 'ex_sets', 'biceps|triceps|skull|front|marteau|hammer|preacher|pupitre|ez-bar-curl|dumbbell-curl|cable-curl|band-curl|curl (barre|haltère|poulie|élastique|marteau|pupitre)', '{2,4,6,8}', '{15,20,20,25}', 'Bras du jour'),
  ('d_arms_reps', 'daily', 'ex_reps', 'biceps|triceps|skull|front|marteau|hammer|preacher|pupitre|ez-bar-curl|dumbbell-curl|cable-curl|band-curl|curl (barre|haltère|poulie|élastique|marteau|pupitre)', '{20,40,60,80}', '{20,30,30,35}', 'Pump'),
  ('d_machine', 'daily', 'ex_sets', 'machine|presse|leg-press|poulie|cable|smith|hack|pec-deck|pulldown|leg-curl|leg-extension', '{4,6,8,10}', '{15,20,20,25}', 'Tour des machines'),
  ('d_morning', 'daily', 'morning', null, '{1,1,1,1}', '{20,30,30,35}', 'Lève-tôt'),
  ('d_evening', 'daily', 'evening', null, '{1,1,1,1}', '{15,20,20,25}', 'Session du soir'),
  ('d_feedback', 'daily', 'feedback', null, '{1,1,1,1}', '{15,20,20,25}', 'Parle au coach'),
  ('d_xp', 'daily', 'xp', null, '{60,80,100,120}', '{20,30,30,35}', 'Pulse XP'),
  ('d_record', 'daily', 'records', null, '{1,1,1,1}', '{25,35,35,45}', 'Plus fort qu''hier'),
  ('d_place', 'daily', 'places', null, '{1,1,1,1}', '{15,20,20,25}', 'Sur le terrain'),
  ('d_exercises', 'daily', 'best_exercises', null, '{4,5,6,8}', '{20,30,30,35}', 'Circuit complet'),
  ('w_sessions', 'weekly', 'workouts', null, '{2,3,4,5}', '{55,70,85,100}', 'Rythme hebdo'),
  ('w_days', 'weekly', 'days', null, '{2,3,4,5}', '{55,70,85,100}', 'Jamais deux sans trois'),
  ('w_reps', 'weekly', 'reps', null, '{300,500,800,1200}', '{55,70,85,100}', 'Machine à reps'),
  ('w_sets', 'weekly', 'sets', null, '{25,40,55,75}', '{55,70,85,100}', 'Volume de la semaine'),
  ('w_minutes', 'weekly', 'minutes', null, '{60,100,150,200}', '{55,70,85,100}', 'Temps sous l''effort'),
  ('w_long', 'weekly', 'best_minutes', null, '{35,45,60,75}', '{55,70,85,100}', 'La longue'),
  ('w_bigset', 'weekly', 'best_sets', null, '{12,16,20,25}', '{55,70,85,100}', 'Séance monstre'),
  ('w_exercises', 'weekly', 'best_exercises', null, '{5,6,7,9}', '{55,70,85,100}', 'Full body'),
  ('w_variety', 'weekly', 'variety', null, '{6,10,14,18}', '{55,70,85,100}', 'Explorateur'),
  ('w_push_reps', 'weekly', 'ex_reps', 'push-?ups?|pompe', '{100,200,350,500}', '{55,70,85,100}', 'Centurion des pompes'),
  ('w_push_set', 'weekly', 'best_ex_reps', 'push-?ups?|pompe', '{15,25,40,50}', '{70,90,110,125}', 'Record de pompes'),
  ('w_push_sets', 'weekly', 'ex_sets', 'push-?ups?|pompe', '{8,12,16,20}', '{55,70,85,100}', 'Poussée régulière'),
  ('w_pull_reps', 'weekly', 'ex_reps', 'pull-?ups?|chin-?ups?|traction', '{20,50,100,150}', '{70,90,110,125}', 'Roi de la barre'),
  ('w_pull_set', 'weekly', 'best_ex_reps', 'pull-?ups?|chin-?ups?|traction', '{5,8,12,18}', '{70,90,110,125}', 'Série de tractions'),
  ('w_pull_sets', 'weekly', 'ex_sets', 'pull-?ups?|chin-?ups?|traction', '{6,9,12,16}', '{55,70,85,100}', 'Abonné à la barre'),
  ('w_dip_reps', 'weekly', 'ex_reps', 'dip', '{40,100,180,250}', '{55,70,85,100}', 'Dips en masse'),
  ('w_dip_set', 'weekly', 'best_ex_reps', 'dip', '{8,15,20,30}', '{70,90,110,125}', 'Record de dips'),
  ('w_dip_sets', 'weekly', 'ex_sets', 'dip', '{6,9,12,16}', '{55,70,85,100}', 'Habitué des barres'),
  ('w_squat_reps', 'weekly', 'ex_reps', 'squat|lunge|fente', '{80,150,250,400}', '{55,70,85,100}', 'Squat club'),
  ('w_squat_set', 'weekly', 'best_ex_reps', 'squat|lunge|fente', '{25,40,60,80}', '{70,90,110,125}', 'Cuisses en acier'),
  ('w_legs_sets', 'weekly', 'ex_sets', 'squat|lunge|fente|leg-press|presse|leg-curl|leg-extension|deadlift|soulev|calf|mollet|hip|glute|fessier|nordic|swing', '{6,10,14,18}', '{55,70,85,100}', 'Fondations'),
  ('w_legs_reps', 'weekly', 'ex_reps', 'squat|lunge|fente|leg-press|presse|leg-curl|leg-extension|deadlift|soulev|calf|mollet|hip|glute|fessier|nordic|swing', '{150,250,400,600}', '{55,70,85,100}', 'Montée en puissance'),
  ('w_core_sets', 'weekly', 'ex_sets', 'crunch|knee-raise|leg-raise|relev|ab-wheel|abdo|v-up|sit-up|dragon|toes', '{6,9,12,16}', '{55,70,85,100}', 'Tablette en chantier'),
  ('w_core_reps', 'weekly', 'ex_reps', 'crunch|knee-raise|leg-raise|relev|ab-wheel|abdo|v-up|sit-up|dragon|toes', '{60,120,200,300}', '{55,70,85,100}', 'Abdos d''acier'),
  ('w_hold', 'weekly', 'ex_reps', 'plank|gainage|hollow|l-sit|hold', '{240,400,600,900}', '{55,70,85,100}', 'Gainage de fer'),
  ('w_hold_set', 'weekly', 'best_ex_reps', 'plank|gainage|hollow|l-sit|hold', '{45,75,120,180}', '{70,90,110,125}', 'Inébranlable'),
  ('w_row_sets', 'weekly', 'ex_sets', 'row|tirage|pulldown|face-pull', '{6,10,14,18}', '{55,70,85,100}', 'Dos en V'),
  ('w_row_reps', 'weekly', 'ex_reps', 'row|tirage|pulldown|face-pull', '{60,120,180,250}', '{55,70,85,100}', 'Tireur d''élite'),
  ('w_shoulder_sets', 'weekly', 'ex_sets', 'shoulder|militaire|lateral|latérale|pike|piqu|face-pull|oiseau|rear-delt|épaule', '{5,8,12,15}', '{55,70,85,100}', 'Épaules rondes'),
  ('w_shoulder_reps', 'weekly', 'ex_reps', 'shoulder|militaire|lateral|latérale|pike|piqu|face-pull|oiseau|rear-delt|épaule', '{60,100,160,220}', '{55,70,85,100}', 'Deltoïdes'),
  ('w_arms_sets', 'weekly', 'ex_sets', 'biceps|triceps|skull|front|marteau|hammer|preacher|pupitre|ez-bar-curl|dumbbell-curl|cable-curl|band-curl|curl (barre|haltère|poulie|élastique|marteau|pupitre)', '{6,10,14,18}', '{55,70,85,100}', 'Manches trop courtes'),
  ('w_arms_reps', 'weekly', 'ex_reps', 'biceps|triceps|skull|front|marteau|hammer|preacher|pupitre|ez-bar-curl|dumbbell-curl|cable-curl|band-curl|curl (barre|haltère|poulie|élastique|marteau|pupitre)', '{60,120,180,250}', '{55,70,85,100}', 'Gros bras'),
  ('w_machine', 'weekly', 'ex_sets', 'machine|presse|leg-press|poulie|cable|smith|hack|pec-deck|pulldown|leg-curl|leg-extension', '{10,16,22,30}', '{55,70,85,100}', 'Habitué de la salle'),
  ('w_morning', 'weekly', 'morning', null, '{1,2,2,3}', '{55,70,85,100}', 'Club des lève-tôt'),
  ('w_evening', 'weekly', 'evening', null, '{1,2,3,3}', '{40,50,60,70}', 'Oiseau de nuit'),
  ('w_weekend', 'weekly', 'weekend', null, '{1,1,2,2}', '{55,70,85,100}', 'Week-end actif'),
  ('w_feedback', 'weekly', 'feedback', null, '{1,2,3,3}', '{40,50,60,70}', 'Écoute le coach'),
  ('w_xp', 'weekly', 'xp', null, '{200,300,400,550}', '{55,70,85,100}', 'Chasseur d''XP'),
  ('w_records', 'weekly', 'records', null, '{1,2,3,4}', '{70,90,110,125}', 'Briseur de records'),
  ('w_places', 'weekly', 'places', null, '{1,2,2,3}', '{55,70,85,100}', 'Change de décor')
on conflict (key) do update set cadence = excluded.cadence, metric = excluded.metric, pattern = excluded.pattern,
  targets = excluded.targets, xp = excluded.xp, title = excluded.title, active = true;
update public.avenx_challenge_pool set active = false where key not in ('d_session', 'd_reps', 'd_sets', 'd_minutes', 'd_long', 'd_bigset', 'd_variety', 'd_push_reps', 'd_push_set', 'd_push_sets', 'd_pull_reps', 'd_pull_set', 'd_pull_sets', 'd_dip_reps', 'd_dip_set', 'd_dip_sets', 'd_squat_reps', 'd_squat_set', 'd_legs_sets', 'd_legs_reps', 'd_core_sets', 'd_core_reps', 'd_hold', 'd_hold_set', 'd_row_sets', 'd_row_reps', 'd_shoulder_sets', 'd_shoulder_reps', 'd_arms_sets', 'd_arms_reps', 'd_machine', 'd_morning', 'd_evening', 'd_feedback', 'd_xp', 'd_record', 'd_place', 'd_exercises', 'w_sessions', 'w_days', 'w_reps', 'w_sets', 'w_minutes', 'w_long', 'w_bigset', 'w_exercises', 'w_variety', 'w_push_reps', 'w_push_set', 'w_push_sets', 'w_pull_reps', 'w_pull_set', 'w_pull_sets', 'w_dip_reps', 'w_dip_set', 'w_dip_sets', 'w_squat_reps', 'w_squat_set', 'w_legs_sets', 'w_legs_reps', 'w_core_sets', 'w_core_reps', 'w_hold', 'w_hold_set', 'w_row_sets', 'w_row_reps', 'w_shoulder_sets', 'w_shoulder_reps', 'w_arms_sets', 'w_arms_reps', 'w_machine', 'w_morning', 'w_evening', 'w_weekend', 'w_feedback', 'w_xp', 'w_records', 'w_places');
-- END POOL

-- Progression d'un athlète sur une période : même calcul que measure() dans lib/challenges/rotation.ts.
create or replace function public.avenx_rotation_progress(p_uid uuid, p_metric text, p_pattern text, p_start date, p_end date)
returns int
language plpgsql
stable
set search_path to 'public'
as $$
declare
  v int := 0;
begin
  if p_metric = 'feedback' then
    select count(*) into v from public.workout_feedbacks
     where user_id = p_uid and (created_at at time zone 'Europe/Paris')::date between p_start and p_end;
    return coalesce(v, 0);
  end if;
  if p_metric = 'xp' then
    select coalesce(sum(xp_amount), 0) into v from public.xp_events
     where user_id = p_uid and source <> 'challenge_completed'
       and created_at >= (p_start - 1)::timestamptz
       and (created_at at time zone 'Europe/Paris')::date between p_start and p_end;
    return coalesce(v, 0);
  end if;

  with wp as (
    select e.id, e.created_at, e.metadata as m, x.d
      from public.xp_events e
      cross join lateral (select coalesce(nullif(e.metadata->>'performed_date', '')::date,
                                          (e.created_at at time zone 'Europe/Paris')::date) as d) x
     where e.user_id = p_uid and e.source = 'workout_completed'
       and e.created_at >= (p_start - 2)::timestamptz
       and x.d between p_start and p_end
  ),
  ex as (
    select wp.id as wid, le,
           lower(coalesce(le->>'id', '') || ' ' || coalesce(le->>'n', '')) as txt,
           case when jsonb_typeof(le->'s') = 'array' then le->'s' else '[]'::jsonb end as sets
      from wp, jsonb_array_elements(case when jsonb_typeof(wp.m->'log') = 'array' then wp.m->'log' else '[]'::jsonb end) le
  ),
  st as (
    select ex.wid, ex.txt,
           least(100, greatest(0, round(case when jsonb_typeof(s->1) = 'number' then (s->>1)::numeric else 0 end)))::int as reps
      from ex, jsonb_array_elements(ex.sets) s
  ),
  mt as (
    select * from st where p_pattern is not null and st.txt ~* p_pattern
  )
  select case p_metric
    when 'workouts' then (select count(*) from wp)
    when 'days' then (select count(distinct d) from wp)
    when 'reps' then (select coalesce(sum(reps), 0) from st)
    when 'sets' then (select count(*) from st)
    when 'minutes' then (select coalesce(sum(least(600, greatest(0, case when jsonb_typeof(m->'minutes') = 'number' then (m->>'minutes')::numeric else 0 end))), 0) from wp)
    when 'best_minutes' then (select coalesce(max(least(600, greatest(0, case when jsonb_typeof(m->'minutes') = 'number' then (m->>'minutes')::numeric else 0 end))), 0) from wp)
    when 'best_sets' then (select coalesce(max(c), 0) from (select count(*) c from st group by wid) z)
    when 'best_exercises' then (select coalesce(max(c), 0) from (select count(*) c from ex where jsonb_array_length(sets) > 0 group by wid) z)
    when 'variety' then (select count(distinct coalesce(le->>'id', le->>'n', '')) from ex)
    when 'ex_reps' then (select coalesce(sum(reps), 0) from mt)
    when 'ex_sets' then (select count(*) from mt)
    when 'best_ex_reps' then (select coalesce(max(reps), 0) from mt)
    when 'places' then (select count(distinct coalesce(nullif(m->>'gym_id', ''), nullif(m->>'spot_id', ''))) from wp)
    when 'morning' then (select count(*) from wp where extract(hour from created_at at time zone 'Europe/Paris') < 10)
    when 'evening' then (select count(*) from wp where extract(hour from created_at at time zone 'Europe/Paris') >= 19)
    when 'weekend' then (select count(*) from wp where extract(isodow from d) in (6, 7))
    when 'records' then (select coalesce(sum(case when jsonb_typeof(m->'records') = 'number' then (m->>'records')::numeric else 0 end), 0) from wp)
    else 0 end
  into v;
  return coalesce(v, 0);
end;
$$;

revoke all on function public.avenx_rotation_progress(uuid, text, text, date, date) from public, anon, authenticated;

create or replace function public.avenx_claim_rotation(p_key text, p_tier int)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_uid uuid := auth.uid();
  v_p public.avenx_challenge_pool%rowtype;
  v_tier int := greatest(0, least(3, coalesce(p_tier, 0)));
  v_today date := (now() at time zone 'Europe/Paris')::date;
  v_start date;
  v_end date;
  v_key text;
  v_source text;
  v_target int;
  v_xp int;
  v_progress int;
  v_claims int;
  v_total int;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'reason', 'not_authenticated');
  end if;
  select * into v_p from public.avenx_challenge_pool where key = p_key and active = true;
  if not found then
    return jsonb_build_object('ok', false, 'reason', 'unknown_challenge');
  end if;

  if v_p.cadence = 'daily' then
    v_start := v_today; v_end := v_today; v_key := v_today::text;
  else
    v_start := date_trunc('week', v_today)::date; v_end := v_start + 6; v_key := to_char(v_today, 'IYYY-"W"IW');
  end if;
  v_source := 'rotation:' || v_p.key || ':' || v_key;

  if exists (select 1 from public.xp_events where user_id = v_uid and source = 'challenge_completed' and source_id = v_source) then
    return jsonb_build_object('ok', true, 'duplicate', true, 'xp', 0);
  end if;

  select count(*) into v_claims from public.xp_events
   where user_id = v_uid and source = 'challenge_completed' and source_id like 'rotation:%:' || v_key;
  if v_claims >= 3 then
    return jsonb_build_object('ok', false, 'reason', 'limit');
  end if;

  v_target := v_p.targets[v_tier + 1];
  v_xp := least(greatest(v_p.xp[v_tier + 1], 0), 300);
  v_progress := public.avenx_rotation_progress(v_uid, v_p.metric, v_p.pattern, v_start, v_end);
  if v_progress < v_target then
    return jsonb_build_object('ok', false, 'reason', 'not_done', 'progress', v_progress, 'target', v_target);
  end if;

  begin
    insert into public.xp_events (user_id, source, source_id, xp_amount, metadata)
    values (v_uid, 'challenge_completed', v_source, v_xp,
            jsonb_build_object('app', 'web', 'server', true, 'rotation', v_p.key, 'period_key', v_key, 'tier', v_tier, 'progress', v_progress));
  exception when unique_violation then
    return jsonb_build_object('ok', true, 'duplicate', true, 'xp', 0);
  end;

  insert into public.user_progress (user_id, xp_total) values (v_uid, v_xp)
  on conflict (user_id) do update set xp_total = coalesce(public.user_progress.xp_total, 0) + v_xp
  returning xp_total into v_total;
  update public.public_profiles set total_xp = v_total where user_id = v_uid;

  return jsonb_build_object('ok', true, 'xp', v_xp, 'xp_total', v_total);
end;
$$;

revoke all on function public.avenx_claim_rotation(text, int) from public, anon;
grant execute on function public.avenx_claim_rotation(text, int) to authenticated;
