-- AVENX : les athlètes font vivre la carte des salles, l'admin valide tout.
-- 1) Sur une salle, un athlète confirme « ouverte » ou signale « fermée ». Son avis part
--    dans le back-office (onglet Modérer) : rien ne change sur la carte tant qu'un admin
--    n'a pas tranché. L'admin confirme « active », confirme « fermée » ou ignore.
-- 2) Un athlète ajoute une salle absente de la carte (indépendante, enseigne connue ou
--    autre enseigne). Elle reste « en attente de validation » (visible seulement par son
--    auteur) jusqu'à ce qu'un admin la publie ou la refuse, comme pour les spots.
-- Garde-fous : 3 salles proposées par 24 h, 40 avis par 24 h, doublon refusé à moins de
-- 80 m avec un nom proche. Les identifiants des athlètes ne sont jamais exposés.

create table if not exists public.community_gyms (
  id bigint generated always as identity primary key,
  name text not null check (char_length(name) between 2 and 80),
  brand text not null default 'independante',
  brand_name text check (brand_name is null or char_length(brand_name) <= 60),
  street text check (street is null or char_length(street) <= 120),
  postcode text check (postcode is null or char_length(postcode) <= 10),
  city text check (city is null or char_length(city) <= 80),
  website text check (website is null or char_length(website) <= 200),
  hours text check (hours is null or char_length(hours) <= 160),
  lat double precision not null check (lat between -90 and 90),
  lon double precision not null check (lon between -180 and 180),
  status text not null default 'pending' check (status in ('pending', 'verified', 'rejected')),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  reviewed_at timestamptz
);
create index if not exists community_gyms_status_idx on public.community_gyms (status, created_at desc);
create index if not exists community_gyms_creator_idx on public.community_gyms (created_by, created_at desc);
-- Horaires d'ouverture en texte libre (ajoutés après coup : sans effet si la colonne existe).
alter table public.community_gyms add column if not exists hours text check (hours is null or char_length(hours) <= 160);
alter table public.community_gyms enable row level security;
-- Aucune policy : lecture et écriture passent par les fonctions ci-dessous.

-- Avis des athlètes (un par athlète et par salle, il peut le changer : il repasse en attente).
create table if not exists public.gym_status_reports (
  gym_id text not null check (gym_id ~ '^([nwr]|c)[0-9]{1,15}$'),
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('open', 'closed')),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  primary key (gym_id, user_id)
);
create index if not exists gym_status_reports_user_idx on public.gym_status_reports (user_id, created_at desc);
create index if not exists gym_status_reports_pending_idx on public.gym_status_reports (status, created_at desc);
alter table public.gym_status_reports enable row level security;

-- Décision de l'admin : seule source du statut affiché sur la carte.
create table if not exists public.gym_decisions (
  gym_id text primary key check (gym_id ~ '^([nwr]|c)[0-9]{1,15}$'),
  status text not null check (status in ('open', 'closed')),
  decided_at timestamptz not null default now(),
  decided_by uuid references auth.users(id) on delete set null
);
alter table public.gym_decisions enable row level security;

-- Statut validé des salles (toutes celles qui ont une décision si p_gyms est null)
-- + l'avis en attente de l'athlète connecté.
create or replace function public.avenx_gym_statuses(p_gyms text[] default null)
returns table (gym_id text, status text, decided_at timestamptz, mine text, mine_status text)
language sql stable security definer set search_path to 'public' as $$
  with ids as (
    select d.gym_id from public.gym_decisions d
     where p_gyms is null or d.gym_id = any (p_gyms[1:200])
    union
    select r.gym_id from public.gym_status_reports r
     where auth.uid() is not null and r.user_id = auth.uid()
       and (p_gyms is null or r.gym_id = any (p_gyms[1:200]))
  )
  select ids.gym_id, coalesce(d.status, 'unknown'), d.decided_at, r.kind, r.status
    from ids
    left join public.gym_decisions d on d.gym_id = ids.gym_id
    left join public.gym_status_reports r on r.gym_id = ids.gym_id and r.user_id = auth.uid();
$$;
grant execute on function public.avenx_gym_statuses(text[]) to anon, authenticated;

-- Salles ajoutées par la communauté : publiées par un admin, plus celles en attente de l'auteur.
drop function if exists public.avenx_community_gyms(bigint);
create or replace function public.avenx_community_gyms(p_id bigint default null)
returns table (id text, lat double precision, lon double precision, name text, brand text, brand_name text,
               street text, postcode text, city text, website text, hours text, status text, created_at timestamptz, mine boolean)
language sql stable security definer set search_path to 'public' as $$
  select 'c' || g.id, g.lat, g.lon, g.name, g.brand, g.brand_name, coalesce(g.street, ''), coalesce(g.postcode, ''),
         coalesce(g.city, ''), coalesce(g.website, ''), coalesce(g.hours, ''), g.status, g.created_at,
         (auth.uid() is not null and g.created_by = auth.uid())
    from public.community_gyms g
   where (g.status = 'verified' or (g.status = 'pending' and auth.uid() is not null and g.created_by = auth.uid()))
     and (p_id is null or g.id = p_id)
   order by g.id
   limit 5000;
$$;
grant execute on function public.avenx_community_gyms(bigint) to anon, authenticated;

-- Avis « ouverte » / « fermée » d'un athlète (en attente de l'admin). p_kind null retire son avis.
create or replace function public.avenx_gym_report(p_gym text, p_kind text)
returns table (gym_id text, status text, decided_at timestamptz, mine text, mine_status text)
language plpgsql security definer set search_path to 'public' as $$
#variable_conflict use_column
declare
  v_uid uuid := auth.uid();
  v_gym text := trim(coalesce(p_gym, ''));
begin
  if v_uid is null then raise exception 'auth_required' using errcode = '28000'; end if;
  if v_gym !~ '^([nwr]|c)[0-9]{1,15}$' then raise exception 'bad_gym' using errcode = '22023'; end if;
  if p_kind is not null and p_kind not in ('open', 'closed') then raise exception 'bad_kind' using errcode = '22023'; end if;
  if left(v_gym, 1) = 'c' and not exists (
    select 1 from public.community_gyms where id = substr(v_gym, 2)::bigint and status = 'verified'
  ) then
    raise exception 'bad_gym' using errcode = '22023';
  end if;

  if p_kind is null then
    delete from public.gym_status_reports where gym_status_reports.gym_id = v_gym and user_id = v_uid and status = 'pending';
  else
    if (select count(*) from public.gym_status_reports where user_id = v_uid and created_at > now() - interval '24 hours') >= 40 then
      raise exception 'rate_limited' using errcode = 'P0001';
    end if;
    insert into public.gym_status_reports (gym_id, user_id, kind, status, created_at)
    values (v_gym, v_uid, p_kind, 'pending', now())
    on conflict (gym_id, user_id) do update
      set kind = excluded.kind, status = 'pending', created_at = now(), reviewed_at = null;
  end if;

  return query select * from public.avenx_gym_statuses(array[v_gym]);
end;
$$;
revoke all on function public.avenx_gym_report(text, text) from public, anon;
grant execute on function public.avenx_gym_report(text, text) to authenticated;

-- Proposition d'une salle absente de la carte (en attente de l'admin).
-- Adresse, site et horaires sont facultatifs.
drop function if exists public.avenx_gym_add(text, text, text, text, text, text, text, double precision, double precision);
create or replace function public.avenx_gym_add(
  p_name text, p_brand text, p_brand_name text, p_street text, p_postcode text, p_city text,
  p_website text, p_lat double precision, p_lon double precision, p_hours text default null)
returns text
language plpgsql security definer set search_path to 'public' as $$
declare
  v_uid uuid := auth.uid();
  v_name text := left(regexp_replace(trim(coalesce(p_name, '')), '\s+', ' ', 'g'), 80);
  v_brand text := coalesce(nullif(trim(p_brand), ''), 'independante');
  v_site text := nullif(left(trim(coalesce(p_website, '')), 200), '');
  v_hours text := nullif(left(regexp_replace(trim(coalesce(p_hours, '')), '\s+', ' ', 'g'), 160), '');
  v_norm text;
  v_id bigint;
begin
  if v_uid is null then raise exception 'auth_required' using errcode = '28000'; end if;
  if char_length(v_name) < 2 then raise exception 'bad_name' using errcode = '22023'; end if;
  if v_brand not in ('basicfit', 'fitnesspark', 'orangebleue', 'keepcool', 'onair', 'neoness', 'gigafit', 'crossfit', 'independante', 'autre') then
    raise exception 'bad_brand' using errcode = '22023';
  end if;
  if v_brand = 'autre' and char_length(trim(coalesce(p_brand_name, ''))) < 2 then
    raise exception 'bad_brand' using errcode = '22023';
  end if;
  if p_lat is null or p_lon is null or p_lat not between -90 and 90 or p_lon not between -180 and 180 then
    raise exception 'bad_position' using errcode = '22023';
  end if;
  if v_site is not null and v_site !~* '^https?://' then v_site := 'https://' || v_site; end if;
  if v_site is not null and v_site !~* '^https?://[a-z0-9.-]+\.[a-z]{2,}(/[^\s]*)?$' then v_site := null; end if;

  if (select count(*) from public.community_gyms where created_by = v_uid and created_at > now() - interval '24 hours') >= 3 then
    raise exception 'rate_limited' using errcode = 'P0001';
  end if;

  -- Doublon : même nom (ou presque) à moins de 80 m.
  v_norm := lower(regexp_replace(v_name, '[^[:alnum:]]', '', 'g'));
  if exists (
    select 1 from public.community_gyms c
     where c.status <> 'rejected'
       and abs(c.lat - p_lat) < 0.001 and abs(c.lon - p_lon) < 0.0015
       and (lower(regexp_replace(c.name, '[^[:alnum:]]', '', 'g')) = v_norm
            or position(v_norm in lower(regexp_replace(c.name, '[^[:alnum:]]', '', 'g'))) > 0
            or position(lower(regexp_replace(c.name, '[^[:alnum:]]', '', 'g')) in v_norm) > 0)
  ) then
    raise exception 'duplicate' using errcode = 'P0001';
  end if;

  insert into public.community_gyms (name, brand, brand_name, street, postcode, city, website, hours, lat, lon, created_by)
  values (v_name, v_brand,
          case when v_brand = 'autre' then left(trim(p_brand_name), 60) else null end,
          nullif(left(trim(coalesce(p_street, '')), 120), ''),
          nullif(left(trim(coalesce(p_postcode, '')), 10), ''),
          nullif(left(trim(coalesce(p_city, '')), 80), ''),
          v_site, v_hours, p_lat, p_lon, v_uid)
  returning id into v_id;
  return 'c' || v_id;
end;
$$;
revoke all on function public.avenx_gym_add(text, text, text, text, text, text, text, double precision, double precision, text) from public, anon;
grant execute on function public.avenx_gym_add(text, text, text, text, text, text, text, double precision, double precision, text) to authenticated;

-- Back-office : salles proposées et avis en attente (regroupés par salle).
drop function if exists public.avenx_admin_gym_queue();
create or replace function public.avenx_admin_gym_queue()
returns table (kind text, gym_id text, name text, brand text, brand_name text, street text, postcode text, city text,
               website text, hours text, lat double precision, lon double precision, open_count int, closed_count int,
               current_status text, created_at timestamptz)
language plpgsql stable security definer set search_path to 'public' as $$
#variable_conflict use_column
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  return query
    select 'added'::text, 'c' || c.id, c.name, c.brand, c.brand_name, c.street, c.postcode, c.city, c.website, c.hours,
           c.lat, c.lon, 0, 0, null::text, c.created_at
      from public.community_gyms c
     where c.status = 'pending'
    union all
    select 'report'::text, r.gym_id, null, null, null, null, null, null, null, null, null, null,
           (count(*) filter (where r.kind = 'open'))::int, (count(*) filter (where r.kind = 'closed'))::int,
           max(d.status), max(r.created_at)
      from public.gym_status_reports r
      left join public.gym_decisions d on d.gym_id = r.gym_id
     where r.status = 'pending'
     group by r.gym_id
    order by 16
    limit 100;
end;
$$;
revoke all on function public.avenx_admin_gym_queue() from public, anon;
grant execute on function public.avenx_admin_gym_queue() to authenticated;

-- p_action : 'publish' | 'reject' (salle proposée) ; 'open' | 'closed' (statut confirmé par l'admin,
-- les avis en attente concordants sont acceptés, les autres refusés) ; 'dismiss' (avis ignorés) ;
-- 'reset' (retire le statut validé).
create or replace function public.avenx_admin_gym_set(p_gym text, p_action text)
returns void
language plpgsql security definer set search_path to 'public' as $$
declare
  v_uid uuid := auth.uid();
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_gym !~ '^([nwr]|c)[0-9]{1,15}$' then raise exception 'bad_gym' using errcode = '22023'; end if;
  if p_action in ('publish', 'reject') then
    if p_gym !~ '^c' then raise exception 'bad_action' using errcode = '22023'; end if;
    update public.community_gyms
       set status = case p_action when 'publish' then 'verified' else 'rejected' end, reviewed_at = now()
     where id = substr(p_gym, 2)::bigint;
  elsif p_action in ('open', 'closed') then
    insert into public.gym_decisions (gym_id, status, decided_at, decided_by)
    values (p_gym, p_action, now(), v_uid)
    on conflict (gym_id) do update set status = excluded.status, decided_at = now(), decided_by = v_uid;
    update public.gym_status_reports
       set status = case when kind = p_action then 'approved' else 'rejected' end, reviewed_at = now()
     where gym_id = p_gym and status = 'pending';
  elsif p_action = 'dismiss' then
    update public.gym_status_reports set status = 'rejected', reviewed_at = now()
     where gym_id = p_gym and status = 'pending';
  elsif p_action = 'reset' then
    delete from public.gym_decisions where gym_id = p_gym;
  else
    raise exception 'bad_action' using errcode = '22023';
  end if;
end;
$$;
revoke all on function public.avenx_admin_gym_set(text, text) from public, anon;
grant execute on function public.avenx_admin_gym_set(text, text) to authenticated;
