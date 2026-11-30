-- AVENX Premium (4,99 €/mois) : un abonnement par compte.
-- Écrit uniquement par le serveur (webhook Stripe, clé service) ; chaque athlète ne lit que sa ligne.

create table if not exists public.avenx_subscriptions (
  user_id uuid primary key references auth.users (id) on delete cascade,
  status text not null default 'inactive'
    check (status in ('active', 'trialing', 'past_due', 'canceled', 'inactive', 'gift')),
  source text not null default 'stripe' check (source in ('stripe', 'gift', 'apple', 'admin')),
  current_period_end timestamptz,
  cancel_at_period_end boolean not null default false,
  stripe_customer_id text unique,
  stripe_subscription_id text unique,
  updated_at timestamptz not null default now()
);

alter table public.avenx_subscriptions enable row level security;

drop policy if exists "avenx_subscriptions_select_own" on public.avenx_subscriptions;
create policy "avenx_subscriptions_select_own" on public.avenx_subscriptions
  for select to authenticated using (user_id = auth.uid());

revoke insert, update, delete on public.avenx_subscriptions from anon, authenticated;
grant select on public.avenx_subscriptions to authenticated;

-- Premium actif : abonnement payé (ou en essai, ou en retard de paiement pendant la relance Stripe)
-- ou offert, tant que la date de fin n'est pas passée. Les admins sont toujours Premium.
create or replace function public.avenx_is_premium()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select auth.uid() is not null and (
    exists (
      select 1 from public.avenx_subscriptions s
      where s.user_id = auth.uid()
        and s.status in ('active', 'trialing', 'past_due', 'gift')
        and (s.current_period_end is null or s.current_period_end > now())
    )
    or exists (select 1 from public.admin_users a where a.user_id = auth.uid())
  );
$$;

revoke all on function public.avenx_is_premium() from public, anon;
grant execute on function public.avenx_is_premium() to authenticated;

-- Premiers inscrits (décision de Pablo, 2026-11-30) : Premium offert 3 mois à tous les comptes existants.
insert into public.avenx_subscriptions (user_id, status, source, current_period_end)
select u.id, 'gift', 'gift', now() + interval '3 months'
from auth.users u
on conflict (user_id) do nothing;
