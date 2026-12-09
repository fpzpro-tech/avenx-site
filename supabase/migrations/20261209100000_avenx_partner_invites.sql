-- AVENX : « Deviens mon binôme » depuis la fiche d'un athlète.
-- 1) avenx_partner_status : état binôme entre moi et un autre athlète (pour le bouton).
-- 2) avenx_partner_request : on peut inviter un athlète qui n'a pas encore activé sa fiche.
--    L'invitation reste cachée (ni nom, ni message) tant qu'il n'a pas activé sa fiche
--    et confirmé avoir 18 ans : il ne voit qu'un compteur anonyme.
-- 3) avenx_partner_inbox : les demandes reçues n'apparaissent que si ma fiche est active.
-- 4) avenx_partner_pending_count : nombre de demandes reçues en attente (sans identité).
-- À coller tel quel dans le SQL Editor de Supabase. Rejouable sans risque.

-- Fiche active et adulte (âge déclaré dans le profil respecté s'il existe).
create or replace function public.avenx_partner_open(p_user uuid)
returns boolean language sql stable security definer set search_path to 'public' as $$
  select exists (
    select 1 from public.partner_profiles pp
    left join public.user_profile up on up.user_id = pp.user_id
    where pp.user_id = p_user and pp.visible and pp.adult_confirmed and (up.age is null or up.age >= 18)
  );
$$;
revoke all on function public.avenx_partner_open(uuid) from public, anon, authenticated;

create or replace function public.avenx_partner_status(p_other uuid)
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare
  v_uid uuid := auth.uid();
  v_r public.partner_requests%rowtype;
begin
  if v_uid is null then return jsonb_build_object('ok', false, 'reason', 'not_authenticated'); end if;
  if p_other is null or p_other = v_uid or public.avenx_partner_blocked(v_uid, p_other) then
    return jsonb_build_object('ok', false, 'reason', 'unavailable');
  end if;
  select * into v_r from public.partner_requests
   where ((from_user = v_uid and to_user = p_other) or (from_user = p_other and to_user = v_uid))
     and status in ('pending', 'accepted', 'declined')
   order by (status = 'accepted') desc, created_at desc limit 1;
  return jsonb_build_object(
    'ok', true,
    'me_open', public.avenx_partner_open(v_uid),
    'other_open', public.avenx_partner_open(p_other),
    'status', case when not found then null else v_r.status end,
    'outgoing', case when not found then null else v_r.from_user = v_uid end,
    'request_id', case when not found then null else v_r.id end
  );
end;
$$;

-- Envoie une demande, ou une invitation si l'autre n'a pas encore de fiche active.
-- Limites inchangées : 10 par 24 h, pas de relance après un refus.
create or replace function public.avenx_partner_request(p_to uuid, p_message text)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare
  v_uid uuid := auth.uid();
  v_count int;
  v_open boolean;
  v_existing public.partner_requests%rowtype;
begin
  if v_uid is null then return jsonb_build_object('ok', false, 'reason', 'not_authenticated'); end if;
  if p_to is null or p_to = v_uid then return jsonb_build_object('ok', false, 'reason', 'invalid_target'); end if;
  if not public.avenx_partner_open(v_uid) then
    return jsonb_build_object('ok', false, 'reason', 'not_visible');
  end if;
  if public.avenx_partner_blocked(v_uid, p_to)
     or not exists (select 1 from auth.users where id = p_to)
     or exists (select 1 from public.user_profile where user_id = p_to and age is not null and age < 18) then
    return jsonb_build_object('ok', false, 'reason', 'unavailable');
  end if;
  v_open := public.avenx_partner_open(p_to);
  select count(*) into v_count from public.partner_requests where from_user = v_uid and created_at > now() - interval '24 hours';
  if v_count >= 10 then return jsonb_build_object('ok', false, 'reason', 'rate_limited'); end if;

  -- Il m'a déjà demandé : on accepte directement.
  select * into v_existing from public.partner_requests where from_user = p_to and to_user = v_uid;
  if found and v_existing.status = 'pending' and v_open then
    update public.partner_requests set status = 'accepted', responded_at = now() where id = v_existing.id;
    return jsonb_build_object('ok', true, 'status', 'accepted');
  end if;

  select * into v_existing from public.partner_requests where from_user = v_uid and to_user = p_to;
  if found then
    if v_existing.status = 'declined' then return jsonb_build_object('ok', false, 'reason', 'declined'); end if;
    if v_existing.status in ('pending', 'accepted') then
      return jsonb_build_object('ok', true, 'status', case when v_existing.status = 'pending' and not v_open then 'invited' else v_existing.status end);
    end if;
    update public.partner_requests set status = 'pending', message = left(nullif(trim(p_message), ''), 200), created_at = now(), responded_at = null
     where id = v_existing.id;
  else
    insert into public.partner_requests (from_user, to_user, message) values (v_uid, p_to, left(nullif(trim(p_message), ''), 200));
  end if;
  return jsonb_build_object('ok', true, 'status', case when v_open then 'pending' else 'invited' end);
end;
$$;

-- Mes demandes reçues, envoyées et mes binômes (les comptes bloqués disparaissent).
-- Une demande reçue n'est montrée que si ma fiche est active (18 ans confirmés).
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
           pp.slots, pp.gym_name, pp.city, pp.goal, pp.level,
           coalesce(pp.visible and pp.adult_confirmed, false) as other_open
    from public.partner_requests r
    cross join lateral (select case when r.from_user = auth.uid() then r.to_user else r.from_user end as uid) o
    left join public.public_profiles pub on pub.user_id = o.uid
    left join public.partner_profiles pp on pp.user_id = o.uid and pp.visible
    where (r.from_user = auth.uid() or r.to_user = auth.uid())
      and r.status in ('pending', 'accepted')
      and not public.avenx_partner_blocked(r.from_user, r.to_user)
      and (r.from_user = auth.uid() or r.status = 'accepted' or public.avenx_partner_open(auth.uid()))
  ) x;
$$;

-- Lecture directe de la table : une invitation reçue reste cachée tant que ma fiche n'est pas active.
drop policy if exists partner_requests_own on public.partner_requests;
create policy partner_requests_own on public.partner_requests for select to authenticated
  using (from_user = auth.uid()
         or (to_user = auth.uid()
             and exists (select 1 from public.partner_profiles pp where pp.user_id = auth.uid() and pp.visible and pp.adult_confirmed)));

-- Combien d'athlètes attendent ma réponse (aucune identité : visible même sans fiche).
create or replace function public.avenx_partner_pending_count()
returns int language sql stable security definer set search_path to 'public' as $$
  select count(*)::int from public.partner_requests r
  where r.to_user = auth.uid() and r.status = 'pending'
    and not public.avenx_partner_blocked(r.from_user, r.to_user);
$$;

revoke all on function public.avenx_partner_status(uuid) from public, anon;
revoke all on function public.avenx_partner_request(uuid, text) from public, anon;
revoke all on function public.avenx_partner_inbox() from public, anon;
revoke all on function public.avenx_partner_pending_count() from public, anon;
grant execute on function public.avenx_partner_status(uuid) to authenticated;
grant execute on function public.avenx_partner_request(uuid, text) to authenticated;
grant execute on function public.avenx_partner_inbox() to authenticated;
grant execute on function public.avenx_partner_pending_count() to authenticated;
