-- AVENX : durcissement sécurité (audit du 2026-12-09).
-- À coller tel quel dans le SQL Editor de Supabase. Rejouable sans risque (idempotent).
-- Rien n'est supprimé côté données : on ferme des portes, on ne vide aucune table.

begin;

-- ─────────────────────────────────────────────────────────────────────────────
-- 1. Fonctions internes qui n'auraient jamais dû être appelables depuis l'API.
--    award_contributor_points : n'importe qui, même sans compte, pouvait offrir des points
--    de contribution à n'importe quel athlète. generate_referral_code : lisait le pseudo de
--    n'importe quel compte. Les déclencheurs (validation d'un spot) continuent de marcher :
--    Postgres ne vérifie ce droit qu'à la création du déclencheur.
-- ─────────────────────────────────────────────────────────────────────────────
revoke execute on function public.award_contributor_points(uuid, integer, text) from public, anon, authenticated;
revoke execute on function public.generate_referral_code(uuid) from public, anon, authenticated;
revoke execute on function public.ensure_user_referral_code() from public, anon, authenticated;
revoke execute on function public.handle_spot_validation_score() from public, anon, authenticated;
revoke execute on function public.handle_spot_update_validation_score() from public, anon, authenticated;

-- 2. Fonctions qui demandent un compte : plus ouvertes aux visiteurs non connectés.
--    (Elles vérifiaient déjà la connexion à l'intérieur ; on ferme aussi la porte d'entrée.)
revoke execute on function public.avenx_search_users_by_display_name(text, integer) from public, anon;
revoke execute on function public.avenx_block_user(uuid) from public, anon;
revoke execute on function public.avenx_unblock_user(uuid) from public, anon;
revoke execute on function public.avenx_list_my_blocked_users() from public, anon;
revoke execute on function public.avenx_report_user(uuid, text, text) from public, anon;
revoke execute on function public.avenx_get_my_privacy_settings() from public, anon;
revoke execute on function public.avenx_update_my_privacy_settings(boolean, boolean) from public, anon;
revoke execute on function public.avenx_set_public_profile_avatar(text) from public, anon;
revoke execute on function public.apply_referral_code(text) from public, anon;
revoke execute on function public.avenx_admin_beta_dashboard_stats() from public, anon;
revoke execute on function public.avenx_admin_get_beta_feedback(uuid) from public, anon;
revoke execute on function public.avenx_admin_list_beta_feedbacks(text, text, text, text, integer) from public, anon;
revoke execute on function public.avenx_admin_update_beta_feedback(uuid, text, text, text) from public, anon;
revoke execute on function public.avenx_require_barzone_admin() from public, anon;
do $$
declare f regprocedure;
begin
  select p.oid::regprocedure into f from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname = 'avenx_upsert_public_profile' limit 1;
  if f is not null then execute format('revoke execute on function %s from public, anon', f); end if;
end $$;

-- 3. Fonctions sans search_path fixe (avertissement Supabase) : on le fige.
alter function public.level_from_xp(integer) set search_path = public, pg_temp;
alter function public.avenx_public_profiles_touch_updated_at() set search_path = public, pg_temp;
alter function public.avenx_validate_username(text) set search_path = public, pg_temp;
alter function public.avenx_beta_default_priority(text) set search_path = public, pg_temp;
alter function public.avenx_beta_platform_from_meta(jsonb) set search_path = public, pg_temp;
alter function public.set_user_progress_updated_at() set search_path = public, pg_temp;
alter function public.avenx_e1rm(numeric, integer) set search_path = public, pg_temp;

-- 4. Droits de table : TRUNCATE (vider une table d'un coup) retiré aux rôles de l'app,
--    et tables techniques fermées à l'API.
do $$
declare t record;
begin
  for t in select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
            where n.nspname = 'public' and c.relkind in ('r', 'p') loop
    execute format('revoke truncate on table public.%I from anon, authenticated', t.relname);
  end loop;
end $$;
revoke all on table public.spots_backup_20260806 from anon, authenticated;
revoke all on table public.notification_logs from anon, authenticated;
revoke all on table public.admin_users from anon;
revoke insert, update, delete on table public.admin_users from authenticated;

-- ─────────────────────────────────────────────────────────────────────────────
-- 5. Séances (workout_sessions) : elles étaient lisibles par n'importe qui sur Internet,
--    sans compte (athlète + spot + date et heure = on pouvait savoir où et quand quelqu'un
--    s'entraîne). Désormais : ses propres séances, celles des profils publics pour les
--    athlètes connectés, et tout pour l'admin (compteurs du back-office).
-- ─────────────────────────────────────────────────────────────────────────────
drop policy if exists "Public can read workout sessions" on public.workout_sessions;
drop policy if exists workout_sessions_select_visible on public.workout_sessions;
create policy workout_sessions_select_visible on public.workout_sessions
  for select to authenticated
  using (user_id = auth.uid() or public.avenx_user_spot_activity_visible(user_id) or public.is_admin());

-- ─────────────────────────────────────────────────────────────────────────────
-- 6. Photos (Storage). Le dossier « spot-photos » acceptait n'importe quel fichier de
--    n'importe qui, sans compte, et permettait même d'ÉCRASER une photo existante
--    (remplacer la photo d'un spot par une image choquante). On garde uniquement le
--    dépôt de nouvelles photos dans contributions/ (validées ensuite par l'admin).
--    Partout : images seulement, taille plafonnée.
-- ─────────────────────────────────────────────────────────────────────────────
drop policy if exists spot_photos_public_insert on storage.objects;
drop policy if exists spot_photos_public_update on storage.objects;
update storage.buckets
   set file_size_limit = 10485760,
       allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']
 where id in ('spot-photos', 'spots');

-- ─────────────────────────────────────────────────────────────────────────────
-- 7. XP : l'app iPhone écrit encore l'XP elle-même (xp_events, user_progress,
--    public_profiles), donc un petit malin pouvait se donner 1 000 000 XP et être King.
--    En attendant que l'app iPhone passe par le serveur comme la web app, on plafonne :
--    - une ligne d'XP écrite directement par l'app : 500 XP maximum, 1 500 XP par jour ;
--    - le total d'XP ne peut pas dépasser ce que l'historique justifie (+ 2 000 de marge
--      pour l'ancien XP et le parrainage). Au-delà, il est ramené au plafond sans erreur,
--      pour ne jamais faire planter l'app.
--    Les fonctions serveur (séance web, défis, parrainage) ne sont pas touchées.
-- ─────────────────────────────────────────────────────────────────────────────
-- Fonctions des déclencheurs en mode « invoker » : elles voient qui écrit vraiment
-- (current_user = authenticated quand c'est l'app, propriétaire quand c'est une fonction serveur).
create or replace function public.avenx_guard_xp_event()
returns trigger language plpgsql set search_path = public, pg_temp as $$
declare v_today int;
begin
  if current_user <> 'authenticated' then return new; end if; -- écrit par une fonction serveur
  if new.xp_amount > 500 then
    raise exception 'xp_amount_too_high' using errcode = '22023';
  end if;
  select coalesce(sum(xp_amount), 0) into v_today from public.xp_events
   where user_id = new.user_id and created_at >= date_trunc('day', now());
  if v_today + new.xp_amount > 1500 then
    raise exception 'xp_daily_limit' using errcode = '22023';
  end if;
  return new;
end $$;
revoke execute on function public.avenx_guard_xp_event() from public, anon, authenticated;
drop trigger if exists avenx_guard_xp_event on public.xp_events;
create trigger avenx_guard_xp_event before insert on public.xp_events
  for each row execute function public.avenx_guard_xp_event();
-- Une ligne d'XP ne se modifie pas après coup (aucune règle ne l'autorisait déjà ; on le garantit).
revoke update, delete on table public.xp_events from anon, authenticated;

create or replace function public.avenx_guard_user_progress()
returns trigger language plpgsql set search_path = public, pg_temp as $$
declare v_max int;
begin
  if current_user <> 'authenticated' then return new; end if;
  select coalesce(sum(xp_amount), 0)::int + 2000 into v_max
    from public.xp_events where user_id = new.user_id and xp_amount > 0;
  if tg_op = 'UPDATE' then v_max := greatest(v_max, coalesce(old.xp_total, 0)); end if;
  if coalesce(new.xp_total, 0) > v_max then
    new.xp_total := v_max;
    new.level := public.level_from_xp(v_max);
  end if;
  return new;
end $$;
revoke execute on function public.avenx_guard_user_progress() from public, anon, authenticated;
drop trigger if exists avenx_guard_user_progress on public.user_progress;
create trigger avenx_guard_user_progress before insert or update on public.user_progress
  for each row execute function public.avenx_guard_user_progress();

create or replace function public.avenx_guard_public_profile()
returns trigger language plpgsql set search_path = public, pg_temp as $$
declare v_max int;
begin
  -- Seul l'athlète lui-même (app, ou fonction qu'il appelle) est plafonné.
  if auth.uid() is null or auth.uid() <> new.user_id then return new; end if;
  select coalesce(sum(xp_amount), 0)::int + 2000 into v_max
    from public.xp_events where user_id = new.user_id and xp_amount > 0;
  v_max := greatest(v_max, coalesce((select xp_total from public.user_progress where user_id = new.user_id), 0));
  if tg_op = 'UPDATE' then v_max := greatest(v_max, coalesce(old.total_xp, 0)); end if;
  if coalesce(new.total_xp, 0) > v_max then new.total_xp := v_max; end if;
  return new;
end $$;
revoke execute on function public.avenx_guard_public_profile() from public, anon, authenticated;
drop trigger if exists avenx_guard_public_profile on public.public_profiles;
create trigger avenx_guard_public_profile before insert or update on public.public_profiles
  for each row execute function public.avenx_guard_public_profile();

commit;
