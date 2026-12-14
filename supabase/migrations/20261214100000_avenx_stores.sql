-- AVENX dans l'App Store et le Play Store (2026-12-14).
-- 1) Abonnements pris dans les stores (achats intégrés via RevenueCat) : source 'apple' ou 'google'.
-- 2) Jetons de notifications push de l'app (un par téléphone).

-- 1) Source 'google' en plus de 'apple' (le nom de la contrainte est celui créé par Postgres en 20261130190000).
alter table public.avenx_subscriptions drop constraint if exists avenx_subscriptions_source_check;
alter table public.avenx_subscriptions
  add constraint avenx_subscriptions_source_check check (source in ('stripe', 'gift', 'apple', 'google', 'admin'));

-- 2) Jetons push. Un téléphone = un jeton ; il suit le dernier compte connecté dessus.
create table if not exists public.avenx_push_tokens (
  token text primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  platform text not null check (platform in ('ios', 'android')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists avenx_push_tokens_user_idx on public.avenx_push_tokens (user_id);

alter table public.avenx_push_tokens enable row level security;

-- Personne ne lit ni n'écrit la table directement : seul le serveur (clé service) envoie les notifications,
-- et l'app enregistre son jeton par la fonction ci-dessous.
revoke all on public.avenx_push_tokens from anon, authenticated;

create or replace function public.avenx_push_register(p_token text, p_platform text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then return false; end if;
  if p_platform not in ('ios', 'android') or char_length(coalesce(p_token, '')) not between 20 and 4096 then
    return false;
  end if;
  insert into public.avenx_push_tokens (token, user_id, platform)
  values (p_token, auth.uid(), p_platform)
  on conflict (token) do update set user_id = excluded.user_id, platform = excluded.platform, updated_at = now();
  return true;
end;
$$;

create or replace function public.avenx_push_unregister(p_token text)
returns void
language sql
security definer
set search_path = public
as $$
  delete from public.avenx_push_tokens where token = p_token and user_id = auth.uid();
$$;

revoke all on function public.avenx_push_register(text, text) from public, anon;
revoke all on function public.avenx_push_unregister(text) from public, anon;
grant execute on function public.avenx_push_register(text, text) to authenticated;
grant execute on function public.avenx_push_unregister(text) to authenticated;
