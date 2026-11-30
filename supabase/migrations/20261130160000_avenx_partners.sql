-- AVENX : « Trouve ton binôme ».
-- Fiche binôme facultative (invisible par défaut), recherche par salle ou par ville sans
-- aucune position précise, demandes de binôme avec limite anti-spam, blocage respecté
-- dans les deux sens, découverte réservée aux adultes.
-- Les tables ne sont lisibles qu'à travers les fonctions ci-dessous.

create table if not exists public.partner_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  visible boolean not null default false,
  adult_confirmed boolean not null default false,
  bio text check (char_length(bio) <= 160),
  goal text,
  level text,
  styles text[] not null default '{}',
  slots text[] not null default '{}',
  gym_id text,
  gym_name text,
  city text,
  updated_at timestamptz not null default now()
);
alter table public.partner_profiles enable row level security;
drop policy if exists partner_profiles_own on public.partner_profiles;
create policy partner_profiles_own on public.partner_profiles for select to authenticated using (user_id = auth.uid());

create table if not exists public.partner_requests (
  id uuid primary key default gen_random_uuid(),
  from_user uuid not null references auth.users(id) on delete cascade,
  to_user uuid not null references auth.users(id) on delete cascade,
  message text check (char_length(message) <= 200),
  reply text check (char_length(reply) <= 200),
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined', 'cancelled')),
  created_at timestamptz not null default now(),
  responded_at timestamptz,
  unique (from_user, to_user),
  check (from_user <> to_user)
);
create index if not exists partner_requests_to_idx on public.partner_requests (to_user, status);
alter table public.partner_requests enable row level security;
drop policy if exists partner_requests_own on public.partner_requests;
create policy partner_requests_own on public.partner_requests for select to authenticated
  using (from_user = auth.uid() or to_user = auth.uid());

create or replace function public.avenx_partner_blocked(a uuid, b uuid)
returns boolean language sql stable security definer set search_path to 'public' as $$
  select exists (select 1 from public.user_blocks
                  where (blocker_id = a and blocked_id = b) or (blocker_id = b and blocked_id = a));
$$;
revoke all on function public.avenx_partner_blocked(uuid, uuid) from public, anon, authenticated;

-- Enregistre ma fiche binôme.
create or replace function public.avenx_partner_save(
  p_visible boolean, p_adult boolean, p_bio text, p_goal text, p_level text,
  p_styles text[], p_slots text[], p_gym_id text, p_gym_name text, p_city text)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare
  v_uid uuid := auth.uid();
  v_age int;
begin
  if v_uid is null then return jsonb_build_object('ok', false, 'reason', 'not_authenticated'); end if;
  select age into v_age from public.user_profile where user_id = v_uid;
  if coalesce(p_visible, false) and (not coalesce(p_adult, false) or (v_age is not null and v_age < 18)) then
    return jsonb_build_object('ok', false, 'reason', 'adult_only');
  end if;
  insert into public.partner_profiles as pp (user_id, visible, adult_confirmed, bio, goal, level, styles, slots, gym_id, gym_name, city, updated_at)
  values (v_uid, coalesce(p_visible, false), coalesce(p_adult, false), left(nullif(trim(p_bio), ''), 160),
          left(p_goal, 40), left(p_level, 40), coalesce(p_styles[1:6], '{}'), coalesce(p_slots[1:21], '{}'),
          left(nullif(p_gym_id, ''), 40), left(nullif(p_gym_name, ''), 120), left(nullif(trim(p_city), ''), 80), now())
  on conflict (user_id) do update set
    visible = excluded.visible, adult_confirmed = excluded.adult_confirmed, bio = excluded.bio, goal = excluded.goal,
    level = excluded.level, styles = excluded.styles, slots = excluded.slots, gym_id = excluded.gym_id,
    gym_name = excluded.gym_name, city = excluded.city, updated_at = now();
  return jsonb_build_object('ok', true);
end;
$$;

-- Cherche des binômes visibles : même salle d'abord, puis même ville. Jamais de position.
create or replace function public.avenx_partner_search(p_scope text default 'gym', p_slot text default null)
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare
  v_uid uuid := auth.uid();
  v_me public.partner_profiles%rowtype;
begin
  if v_uid is null then return jsonb_build_object('ok', false, 'reason', 'not_authenticated'); end if;
  select * into v_me from public.partner_profiles where user_id = v_uid;
  if not found or not v_me.visible then
    return jsonb_build_object('ok', false, 'reason', 'not_visible');
  end if;
  return jsonb_build_object('ok', true, 'items', coalesce((
    select jsonb_agg(row_to_json(c) order by c.score desc, c.updated_at desc)
    from (
      select pp.user_id as id,
             coalesce(nullif(trim(pub.username), ''), public.avenx_lb_public_label(pp.user_id), 'Athlète AVENX') as name,
             case when pub.is_public then pub.username end as username,
             case when pub.is_public then pub.avatar_url end as avatar_url,
             coalesce(pub.total_xp, 0) as xp,
             pp.bio, pp.goal, pp.level, pp.styles, pp.slots, pp.gym_name, pp.city, pp.updated_at,
             (pp.gym_id is not null and pp.gym_id = v_me.gym_id) as same_gym,
             (case when pp.gym_id is not null and pp.gym_id = v_me.gym_id then 50 else 0 end
              + case when pp.goal = v_me.goal then 15 else 0 end
              + case when pp.level = v_me.level then 10 else 0 end
              + 5 * coalesce(array_length(array(select unnest(pp.slots) intersect select unnest(v_me.slots)), 1), 0)
              + 3 * coalesce(array_length(array(select unnest(pp.styles) intersect select unnest(v_me.styles)), 1), 0)) as score,
             (select status from public.partner_requests r
               where (r.from_user = v_uid and r.to_user = pp.user_id) or (r.from_user = pp.user_id and r.to_user = v_uid)
               order by created_at desc limit 1) as request_status
      from public.partner_profiles pp
      left join public.public_profiles pub on pub.user_id = pp.user_id
      left join public.user_profile up on up.user_id = pp.user_id
      where pp.visible and pp.adult_confirmed and pp.user_id <> v_uid
        and (up.age is null or up.age >= 18)
        and not public.avenx_partner_blocked(v_uid, pp.user_id)
        and (case when p_scope = 'city'
                  then lower(pp.city) = lower(v_me.city) or (pp.gym_id is not null and pp.gym_id = v_me.gym_id)
                  else pp.gym_id is not null and pp.gym_id = v_me.gym_id end)
        and (p_slot is null or p_slot = any(pp.slots))
      order by score desc
      limit 40
    ) c), '[]'::jsonb));
end;
$$;

-- Envoie une demande. Limites : 10 demandes par 24 h, pas de relance après un refus.
create or replace function public.avenx_partner_request(p_to uuid, p_message text)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare
  v_uid uuid := auth.uid();
  v_count int;
  v_existing public.partner_requests%rowtype;
begin
  if v_uid is null then return jsonb_build_object('ok', false, 'reason', 'not_authenticated'); end if;
  if p_to is null or p_to = v_uid then return jsonb_build_object('ok', false, 'reason', 'invalid_target'); end if;
  if not exists (select 1 from public.partner_profiles where user_id = v_uid and visible and adult_confirmed) then
    return jsonb_build_object('ok', false, 'reason', 'not_visible');
  end if;
  if not exists (select 1 from public.partner_profiles where user_id = p_to and visible and adult_confirmed)
     or public.avenx_partner_blocked(v_uid, p_to) then
    return jsonb_build_object('ok', false, 'reason', 'unavailable');
  end if;
  select count(*) into v_count from public.partner_requests where from_user = v_uid and created_at > now() - interval '24 hours';
  if v_count >= 10 then return jsonb_build_object('ok', false, 'reason', 'rate_limited'); end if;

  -- Il m'a déjà demandé : on accepte directement.
  select * into v_existing from public.partner_requests where from_user = p_to and to_user = v_uid;
  if found and v_existing.status = 'pending' then
    update public.partner_requests set status = 'accepted', responded_at = now() where id = v_existing.id;
    return jsonb_build_object('ok', true, 'status', 'accepted');
  end if;

  select * into v_existing from public.partner_requests where from_user = v_uid and to_user = p_to;
  if found then
    if v_existing.status = 'declined' then return jsonb_build_object('ok', false, 'reason', 'declined'); end if;
    if v_existing.status in ('pending', 'accepted') then return jsonb_build_object('ok', true, 'status', v_existing.status); end if;
    update public.partner_requests set status = 'pending', message = left(nullif(trim(p_message), ''), 200), created_at = now(), responded_at = null
     where id = v_existing.id;
  else
    insert into public.partner_requests (from_user, to_user, message) values (v_uid, p_to, left(nullif(trim(p_message), ''), 200));
  end if;
  return jsonb_build_object('ok', true, 'status', 'pending');
end;
$$;

-- Répondre à une demande reçue (accepter / refuser) ou annuler la sienne.
create or replace function public.avenx_partner_respond(p_request_id uuid, p_action text, p_reply text default null)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare
  v_uid uuid := auth.uid();
  v_r public.partner_requests%rowtype;
begin
  if v_uid is null then return jsonb_build_object('ok', false, 'reason', 'not_authenticated'); end if;
  select * into v_r from public.partner_requests where id = p_request_id;
  if not found then return jsonb_build_object('ok', false, 'reason', 'unknown'); end if;
  if p_action in ('accept', 'decline') and v_r.to_user = v_uid and v_r.status = 'pending' then
    update public.partner_requests
       set status = case when p_action = 'accept' then 'accepted' else 'declined' end,
           reply = left(nullif(trim(p_reply), ''), 200), responded_at = now()
     where id = v_r.id;
  elsif p_action = 'cancel' and v_uid in (v_r.from_user, v_r.to_user) and v_r.status in ('pending', 'accepted') then
    update public.partner_requests set status = 'cancelled', responded_at = now() where id = v_r.id;
  else
    return jsonb_build_object('ok', false, 'reason', 'forbidden');
  end if;
  return jsonb_build_object('ok', true);
end;
$$;

-- Mes demandes reçues, envoyées et mes binômes (les comptes bloqués disparaissent).
create or replace function public.avenx_partner_inbox()
returns jsonb language sql stable security definer set search_path to 'public' as $$
  select jsonb_build_object('ok', auth.uid() is not null, 'items', coalesce(jsonb_agg(row_to_json(x) order by x.created_at desc), '[]'::jsonb))
  from (
    select r.id, r.status, r.message, r.reply, r.created_at, r.responded_at,
           (r.from_user = auth.uid()) as outgoing,
           o.uid as other_id,
           coalesce(nullif(trim(pub.username), ''), public.avenx_lb_public_label(o.uid), 'Athlète AVENX') as name,
           case when pub.is_public then pub.username end as username,
           case when pub.is_public then pub.avatar_url end as avatar_url,
           coalesce(pub.total_xp, 0) as xp,
           pp.slots, pp.gym_name, pp.city, pp.goal, pp.level
    from public.partner_requests r
    cross join lateral (select case when r.from_user = auth.uid() then r.to_user else r.from_user end as uid) o
    left join public.public_profiles pub on pub.user_id = o.uid
    left join public.partner_profiles pp on pp.user_id = o.uid
    where (r.from_user = auth.uid() or r.to_user = auth.uid())
      and r.status in ('pending', 'accepted')
      and not public.avenx_partner_blocked(r.from_user, r.to_user)
  ) x;
$$;

revoke all on function public.avenx_partner_save(boolean, boolean, text, text, text, text[], text[], text, text, text) from public, anon;
revoke all on function public.avenx_partner_search(text, text) from public, anon;
revoke all on function public.avenx_partner_request(uuid, text) from public, anon;
revoke all on function public.avenx_partner_respond(uuid, text, text) from public, anon;
revoke all on function public.avenx_partner_inbox() from public, anon;
grant execute on function public.avenx_partner_save(boolean, boolean, text, text, text, text[], text[], text, text, text) to authenticated;
grant execute on function public.avenx_partner_search(text, text) to authenticated;
grant execute on function public.avenx_partner_request(uuid, text) to authenticated;
grant execute on function public.avenx_partner_respond(uuid, text, text) to authenticated;
grant execute on function public.avenx_partner_inbox() to authenticated;
