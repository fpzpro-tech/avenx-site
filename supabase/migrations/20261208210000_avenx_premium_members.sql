-- AVENX : les membres Premium ressortent en doré (contour de photo + pseudo en or).
-- Les autres athlètes ne peuvent pas lire avenx_subscriptions (RLS : chacun sa ligne).
-- Cette fonction dit seulement QUI est Premium parmi une liste d'athlètes, sans rien
-- révéler d'autre (ni source, ni date, ni Stripe), et uniquement pour les profils publics
-- (plus le sien). Même règle que avenx_is_premium() : payé, en essai, en relance, offert
-- tant que la date de fin n'est pas passée, ou admin.

create or replace function public.avenx_premium_members(
  p_users uuid[] default null,
  p_usernames text[] default null
)
returns table (user_id uuid, username text)
language sql
stable
security definer
set search_path = public
as $$
  select p.user_id, p.username
  from public.public_profiles p
  where (p.is_public or p.user_id = auth.uid())
    and (
      p.user_id = any (coalesce(p_users[1:300], '{}'::uuid[]))
      or lower(p.username) = any (
        select lower(trim(x)) from unnest(coalesce(p_usernames[1:300], '{}'::text[])) x
      )
    )
    and (
      exists (
        select 1 from public.avenx_subscriptions s
        where s.user_id = p.user_id
          and s.status in ('active', 'trialing', 'past_due', 'gift')
          and (s.current_period_end is null or s.current_period_end > now())
      )
      or exists (select 1 from public.admin_users a where a.user_id = p.user_id)
    )
  limit 300;
$$;

revoke all on function public.avenx_premium_members(uuid[], text[]) from public;
grant execute on function public.avenx_premium_members(uuid[], text[]) to anon, authenticated;
