-- AVENX : messagerie privée entre athlètes, modérée.
--
-- Sécurité :
--  * Les tables ne sont lisibles qu'à travers les fonctions ci-dessous (RLS active, aucune
--    politique, droits retirés à anon et authenticated). Seuls les deux participants lisent
--    une conversation ; l'admin ne lit que les messages signalés (avec 5 messages de contexte).
--  * Premier contact = « demande » : un seul message tant que l'autre n'a pas accepté, sauf
--    entre amis (abonnés l'un à l'autre) ou binômes acceptés.
--  * Blocage respecté dans les deux sens (user_blocks), mineurs et adultes ne peuvent pas
--    s'écrire, limites anti-spam.
--  * Filtre par règles côté base, impossible à contourner : insultes, vulgarités, contenu ou
--    propositions sexuelles, haine, menaces, coordonnées (téléphone, mail, liens, réseaux).
--    Le message refusé n'est pas envoyé ; la tentative est notée. 5 tentatives en 24 h :
--    messagerie suspendue 24 h automatiquement. L'admin peut suspendre, bannir, ajouter des mots.
--  * L'IA (route /api/chat/send) ne fait qu'ajouter des refus, jamais en retirer.

-- 1. Tables ------------------------------------------------------------------------------

create table if not exists public.chat_conversations (
  id uuid primary key default gen_random_uuid(),
  user_a uuid not null references auth.users(id) on delete cascade,
  user_b uuid not null references auth.users(id) on delete cascade,
  status text not null default 'request' check (status in ('request', 'open', 'declined')),
  requested_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  last_message_at timestamptz,
  a_read_at timestamptz,
  b_read_at timestamptz,
  check (user_a < user_b),
  unique (user_a, user_b)
);
create index if not exists chat_conversations_b_idx on public.chat_conversations (user_b);

create table if not exists public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.chat_conversations(id) on delete cascade,
  sender_id uuid not null references auth.users(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 500),
  created_at timestamptz not null default now(),
  hidden_at timestamptz,
  hidden_reason text
);
create index if not exists chat_messages_conv_idx on public.chat_messages (conversation_id, created_at desc);
create index if not exists chat_messages_sender_idx on public.chat_messages (sender_id, created_at desc);

create table if not exists public.chat_reports (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null references public.chat_messages(id) on delete cascade,
  reporter_id uuid not null references auth.users(id) on delete cascade,
  reported_user_id uuid not null references auth.users(id) on delete cascade,
  reason text not null check (reason in ('harassment', 'sexual', 'insult', 'spam', 'other')),
  details text check (char_length(details) <= 300),
  status text not null default 'open' check (status in ('open', 'handled')),
  action text,
  created_at timestamptz not null default now(),
  handled_at timestamptz,
  unique (message_id, reporter_id)
);
create index if not exists chat_reports_open_idx on public.chat_reports (status, created_at);

create table if not exists public.chat_filter_hits (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  conversation_id uuid references public.chat_conversations(id) on delete set null,
  category text not null,
  source text not null default 'rules' check (source in ('rules', 'ai')),
  excerpt text,
  created_at timestamptz not null default now()
);
create index if not exists chat_filter_hits_user_idx on public.chat_filter_hits (user_id, created_at desc);

create table if not exists public.chat_mutes (
  user_id uuid primary key references auth.users(id) on delete cascade,
  until timestamptz, -- null = suspension définitive
  reason text,
  auto boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.chat_banned_terms (
  term text primary key,
  category text not null check (category in ('insult', 'vulgar', 'sexual', 'hate', 'threat', 'contact')),
  mode text not null default 'word' check (mode in ('word', 'part')),
  created_at timestamptz not null default now()
);

alter table public.chat_conversations enable row level security;
alter table public.chat_messages enable row level security;
alter table public.chat_reports enable row level security;
alter table public.chat_filter_hits enable row level security;
alter table public.chat_mutes enable row level security;
alter table public.chat_banned_terms enable row level security;
revoke all on public.chat_conversations, public.chat_messages, public.chat_reports,
  public.chat_filter_hits, public.chat_mutes, public.chat_banned_terms from anon, authenticated;

-- 2. Filtre ------------------------------------------------------------------------------

-- Texte normalisé pour la recherche : minuscules, sans accents, chiffres « leet » remplacés
-- (s4l0pe → salope), lettres répétées réduites (connnnard → conard), pluriels retirés.
-- Les mots interdits passent par la même fonction, donc les deux côtés se comparent.
create or replace function public.avenx_chat_norm(t text)
returns text language plpgsql immutable set search_path to 'public' as $$
declare v text := lower(coalesce(t, ''));
begin
  v := replace(replace(v, 'œ', 'oe'), 'æ', 'ae');
  v := translate(v, 'àáâãäåçèéêëìíîïñòóôõöùúûüýÿ', 'aaaaaaceeeeiiiinooooouuuuyy');
  v := translate(v, '013457@$€!|', 'oieastaseii');
  v := regexp_replace(v, '[^a-z]+', ' ', 'g');
  v := regexp_replace(v, '([a-z])\1+', '\1', 'g');
  v := ' ' || trim(regexp_replace(v, '\s+', ' ', 'g')) || ' ';
  v := regexp_replace(v, '([a-z]{3,})[sx] ', '\1 ', 'g');
  return v;
end;
$$;

-- Renvoie la catégorie du premier problème trouvé, ou null si le message passe.
create or replace function public.avenx_chat_filter(p_body text)
returns text language plpgsql stable security definer set search_path to 'public' as $$
declare
  v_raw text := lower(coalesce(p_body, ''));
  v_norm text := public.avenx_chat_norm(p_body);
  v_joined text;
  v_flat text;
  v_cat text;
begin
  -- Lettres espacées recollées : « p u t e » → « pute ».
  v_joined := regexp_replace(v_norm, '\m([a-z]) (?=[a-z]\M)', '\1', 'g');
  v_flat := replace(v_norm, ' ', '');

  select category into v_cat from public.chat_banned_terms
   where (mode = 'word' and (position(' ' || term || ' ' in v_norm) > 0 or position(' ' || term || ' ' in v_joined) > 0))
      or (mode = 'part' and position(term in v_flat) > 0)
   order by case category when 'threat' then 0 when 'sexual' then 1 when 'hate' then 2 when 'insult' then 3 else 4 end
   limit 1;
  if v_cat is not null then return v_cat; end if;

  -- Coordonnées : mail, lien, numéro de téléphone (06 12 34 56 78, +33 6…, ou 10 chiffres collés).
  if v_raw ~ '[a-z0-9._%+-]+\s*(@|\(at\)|\[at\])\s*[a-z0-9.-]+\.[a-z]{2,}'
     or v_raw ~ '(https?://|www\.)'
     or v_raw ~ '\m[a-z0-9-]{2,}\.(com|fr|net|org|io|me|app|ly|gg|be|ch|co|tv|link)\M'
     or v_raw ~ '(\+|00)\s?\d{2,3}[\s.\-]?\(?0?\)?[1-9]([\s.\-]?\d{2}){4}'
     or v_raw ~ '(^|[^0-9])0[1-9]([\s.\-]?\d{2}){4}([^0-9]|$)'
     or v_raw ~ '\d{10,}' then
    return 'contact';
  end if;
  return null;
end;
$$;

-- 3. Liste de départ des mots interdits (l'admin en ajoute depuis le back-office) --------
-- mode word : mot ou expression entière (évite « con » dans « conseil »).
-- mode part : morceau recherché même collé ou caché dans un mot (« encul » dans « enculé »).
insert into public.chat_banned_terms (term, category, mode)
select trim(public.avenx_chat_norm(t)), c, m from (values
  -- Insultes
  ('con', 'insult', 'word'), ('conne', 'insult', 'word'), ('connard', 'insult', 'part'), ('connasse', 'insult', 'part'),
  ('conasse', 'insult', 'part'), ('salope', 'insult', 'part'), ('salaud', 'insult', 'word'), ('pute', 'insult', 'word'),
  ('putes', 'insult', 'word'), ('pouffiasse', 'insult', 'part'), ('encule', 'insult', 'part'), ('enculer', 'insult', 'part'),
  ('fdp', 'insult', 'word'), ('fils de pute', 'insult', 'word'), ('ntm', 'insult', 'word'), ('nique', 'insult', 'word'),
  ('niquer', 'insult', 'word'), ('nik', 'insult', 'word'), ('niké', 'insult', 'word'), ('batard', 'insult', 'part'),
  ('bouffon', 'insult', 'word'), ('abruti', 'insult', 'word'), ('debile', 'insult', 'word'), ('cretin', 'insult', 'word'),
  ('imbecile', 'insult', 'word'), ('idiot', 'insult', 'word'), ('gogol', 'insult', 'word'), ('mongol', 'insult', 'word'),
  ('triso', 'insult', 'word'), ('trisomique', 'insult', 'word'), ('attarde', 'insult', 'word'), ('tocard', 'insult', 'word'),
  ('ta gueule', 'insult', 'word'), ('ferme ta gueule', 'insult', 'word'), ('ftg', 'insult', 'word'), ('tg', 'insult', 'word'),
  ('va te faire', 'insult', 'word'), ('vtff', 'insult', 'word'), ('ta mere la', 'insult', 'word'), ('baltringue', 'insult', 'word'),
  ('clochard', 'insult', 'word'), ('grosse vache', 'insult', 'word'), ('gros porc', 'insult', 'word'), ('sous merde', 'insult', 'word'),
  ('bitch', 'insult', 'word'), ('asshole', 'insult', 'part'), ('motherfucker', 'insult', 'part'), ('cunt', 'insult', 'word'),
  ('whore', 'insult', 'word'), ('slut', 'insult', 'word'), ('loser', 'insult', 'word'), ('stupid', 'insult', 'word'),
  -- Vulgarités
  ('putain', 'vulgar', 'part'), ('ptn', 'vulgar', 'word'), ('merde', 'vulgar', 'word'), ('merdique', 'vulgar', 'word'),
  ('chier', 'vulgar', 'word'), ('fait chier', 'vulgar', 'word'), ('foutre', 'vulgar', 'word'), ('fous toi', 'vulgar', 'word'),
  ('bordel', 'vulgar', 'word'), ('gueule', 'vulgar', 'word'), ('cul', 'vulgar', 'word'), ('fuck', 'vulgar', 'part'),
  ('shit', 'vulgar', 'word'), ('wtf', 'vulgar', 'word'), ('bite', 'sexual', 'word'), ('couille', 'vulgar', 'word'),
  ('couilles', 'vulgar', 'word'), ('zob', 'sexual', 'word'), ('teub', 'sexual', 'word'),
  -- Sexuel et propositions
  ('sexe', 'sexual', 'word'), ('sexy', 'sexual', 'word'), ('sex', 'sexual', 'word'), ('sexuel', 'sexual', 'word'),
  ('sexuelle', 'sexual', 'word'), ('baiser', 'sexual', 'word'), ('baise', 'sexual', 'word'), ('baiserai', 'sexual', 'word'),
  ('plan cul', 'sexual', 'word'), ('plan q', 'sexual', 'word'), ('coquin', 'sexual', 'word'), ('coquine', 'sexual', 'word'),
  ('nude', 'sexual', 'word'), ('nudes', 'sexual', 'word'), ('nue', 'sexual', 'word'), ('toute nue', 'sexual', 'word'),
  ('tout nu', 'sexual', 'word'), ('a poil', 'sexual', 'word'), ('seins', 'sexual', 'word'), ('nichon', 'sexual', 'word'),
  ('nichons', 'sexual', 'word'), ('chatte', 'sexual', 'word'), ('suce', 'sexual', 'word'), ('sucer', 'sexual', 'word'),
  ('suceuse', 'sexual', 'part'), ('pipe', 'sexual', 'word'), ('fellation', 'sexual', 'part'), ('sodomi', 'sexual', 'part'),
  ('levrette', 'sexual', 'part'), ('branler', 'sexual', 'word'), ('branlette', 'sexual', 'part'), ('masturb', 'sexual', 'part'),
  ('porno', 'sexual', 'part'), ('porn', 'sexual', 'word'), ('orgasm', 'sexual', 'part'), ('ejacul', 'sexual', 'part'),
  ('jouir', 'sexual', 'word'), ('bander', 'sexual', 'word'), ('bandante', 'sexual', 'word'), ('excitee', 'sexual', 'word'),
  ('capote', 'sexual', 'word'), ('preservatif', 'sexual', 'part'), ('lingerie', 'sexual', 'word'),
  ('dick', 'sexual', 'word'), ('pussy', 'sexual', 'word'), ('boobs', 'sexual', 'word'), ('horny', 'sexual', 'word'),
  ('sexting', 'sexual', 'part'), ('onlyfans', 'sexual', 'part'), ('mym', 'sexual', 'word'), ('escort', 'sexual', 'word'),
  ('pedophile', 'sexual', 'part'), ('pedo', 'sexual', 'word'), ('viol', 'sexual', 'word'), ('violer', 'sexual', 'word'),
  ('ton corps nu', 'sexual', 'word'), ('photo de toi nue', 'sexual', 'word'), ('photo de toi nu', 'sexual', 'word'),
  ('en sous vetement', 'sexual', 'word'), ('dormir chez moi', 'sexual', 'word'), ('viens chez moi ce soir', 'sexual', 'word'),
  -- Haine
  ('pd', 'hate', 'word'), ('pede', 'hate', 'word'), ('pedale', 'hate', 'word'), ('tapette', 'hate', 'word'),
  ('tarlouze', 'hate', 'part'), ('gouine', 'hate', 'word'), ('negre', 'hate', 'word'), ('negro', 'hate', 'word'),
  ('bougnoule', 'hate', 'part'), ('bicot', 'hate', 'word'), ('youpin', 'hate', 'part'), ('feuj', 'hate', 'word'),
  ('sale arabe', 'hate', 'word'), ('sale noir', 'hate', 'word'), ('sale juif', 'hate', 'word'), ('sale blanc', 'hate', 'word'),
  ('sale musulman', 'hate', 'word'), ('sale chinois', 'hate', 'word'), ('sale noire', 'hate', 'word'), ('bamboula', 'hate', 'word'),
  ('nazi', 'hate', 'word'), ('heil', 'hate', 'word'), ('nigger', 'hate', 'part'), ('nigga', 'hate', 'word'), ('faggot', 'hate', 'part'),
  -- Menaces
  ('je vais te tuer', 'threat', 'word'), ('je vais te frapper', 'threat', 'word'), ('je vais te defoncer', 'threat', 'word'),
  ('je vais te retrouver', 'threat', 'word'), ('je sais ou tu habite', 'threat', 'word'), ('creve', 'threat', 'word'),
  ('suicide toi', 'threat', 'word'), ('tue toi', 'threat', 'word'), ('kys', 'threat', 'word'), ('kill yourself', 'threat', 'word'),
  -- Sortir de l'app (contact privé)
  ('snap', 'contact', 'word'), ('snapchat', 'contact', 'part'), ('insta', 'contact', 'word'), ('instagram', 'contact', 'part'),
  ('whatsapp', 'contact', 'part'), ('whatsap', 'contact', 'part'), ('telegram', 'contact', 'part'), ('tiktok', 'contact', 'word'),
  ('ton numero', 'contact', 'word'), ('mon numero', 'contact', 'word'), ('ton 06', 'contact', 'word'), ('ton 07', 'contact', 'word')
) as v(t, c, m)
on conflict (term) do nothing;

-- 4. Règles de contact --------------------------------------------------------------------

create or replace function public.avenx_chat_label(p_user uuid)
returns jsonb language sql stable security definer set search_path to 'public' as $$
  select jsonb_build_object(
    'id', p_user,
    'name', coalesce(nullif(trim(pub.username), ''), nullif(public.avenx_lb_public_label(p_user), ''), 'Athlète AVENX'),
    'username', case when pub.is_public then pub.username end,
    'avatar_url', case when pub.is_public then pub.avatar_url end,
    'xp', coalesce(pub.total_xp, 0))
  from (select 1) one
  left join public.public_profiles pub on pub.user_id = p_user;
$$;

-- Amis (abonnés l'un à l'autre) ou binômes acceptés : la conversation s'ouvre sans demande.
create or replace function public.avenx_chat_trusted(a uuid, b uuid)
returns boolean language sql stable security definer set search_path to 'public' as $$
  select (exists (select 1 from public.user_follows where follower_id = a and following_id = b)
          and exists (select 1 from public.user_follows where follower_id = b and following_id = a))
      or exists (select 1 from public.partner_requests
                  where status = 'accepted' and ((from_user = a and to_user = b) or (from_user = b and to_user = a)));
$$;

-- Mineurs et adultes ne s'écrivent pas (âge du questionnaire, s'il est renseigné).
create or replace function public.avenx_chat_age_ok(a uuid, b uuid)
returns boolean language sql stable security definer set search_path to 'public' as $$
  select coalesce((select age < 18 from public.user_profile where user_id = a), false)
       = coalesce((select age < 18 from public.user_profile where user_id = b), false);
$$;

create or replace function public.avenx_chat_muted(p_user uuid)
returns timestamptz language sql stable security definer set search_path to 'public' as $$
  select case when until is null then 'infinity'::timestamptz else until end
    from public.chat_mutes where user_id = p_user and (until is null or until > now());
$$;

revoke all on function public.avenx_chat_norm(text), public.avenx_chat_filter(text), public.avenx_chat_label(uuid),
  public.avenx_chat_trusted(uuid, uuid), public.avenx_chat_age_ok(uuid, uuid), public.avenx_chat_muted(uuid)
  from public, anon, authenticated;

-- 5. Fonctions de l'athlète ---------------------------------------------------------------

-- Ouvre (ou retrouve) la conversation avec un athlète.
create or replace function public.avenx_chat_open(p_to uuid)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare
  v_uid uuid := auth.uid();
  v_a uuid;
  v_b uuid;
  v_conv public.chat_conversations%rowtype;
  v_trusted boolean;
  v_count int;
begin
  if v_uid is null then return jsonb_build_object('ok', false, 'reason', 'not_authenticated'); end if;
  if p_to is null or p_to = v_uid or not exists (select 1 from auth.users where id = p_to) then
    return jsonb_build_object('ok', false, 'reason', 'invalid_target');
  end if;
  if public.avenx_blocked_pair(v_uid, p_to) then return jsonb_build_object('ok', false, 'reason', 'unavailable'); end if;
  if not public.avenx_chat_age_ok(v_uid, p_to) then return jsonb_build_object('ok', false, 'reason', 'age'); end if;
  v_a := least(v_uid, p_to);
  v_b := greatest(v_uid, p_to);
  v_trusted := public.avenx_chat_trusted(v_uid, p_to);

  select * into v_conv from public.chat_conversations where user_a = v_a and user_b = v_b;
  if found then
    if v_conv.status = 'request' and v_trusted then
      update public.chat_conversations set status = 'open' where id = v_conv.id;
      v_conv.status := 'open';
    end if;
    return jsonb_build_object('ok', true, 'id', v_conv.id, 'status', v_conv.status);
  end if;

  if public.avenx_chat_muted(v_uid) is not null then return jsonb_build_object('ok', false, 'reason', 'muted'); end if;
  -- Profil privé : seulement entre amis ou binômes.
  if not v_trusted and not exists (select 1 from public.public_profiles where user_id = p_to and is_public) then
    return jsonb_build_object('ok', false, 'reason', 'private');
  end if;
  select count(*) into v_count from public.chat_conversations
   where requested_by = v_uid and created_at > now() - interval '24 hours';
  if v_count >= 10 then return jsonb_build_object('ok', false, 'reason', 'rate_limited'); end if;

  insert into public.chat_conversations (user_a, user_b, status, requested_by)
  values (v_a, v_b, case when v_trusted then 'open' else 'request' end, v_uid)
  returning * into v_conv;
  return jsonb_build_object('ok', true, 'id', v_conv.id, 'status', v_conv.status);
end;
$$;

-- Note une tentative refusée et suspend 24 h au bout de 5 en 24 h.
create or replace function public.avenx_chat_strike(p_user uuid, p_conv uuid, p_category text, p_source text, p_body text)
returns boolean language plpgsql security definer set search_path to 'public' as $$
declare v_hits int;
begin
  insert into public.chat_filter_hits (user_id, conversation_id, category, source, excerpt)
  values (p_user, p_conv, p_category, p_source, left(p_body, 300));
  select count(*) into v_hits from public.chat_filter_hits where user_id = p_user and created_at > now() - interval '24 hours';
  if v_hits >= 5 then
    insert into public.chat_mutes (user_id, until, reason, auto)
    values (p_user, now() + interval '24 hours', 'Messages refusés à répétition', true)
    on conflict (user_id) do update set until = greatest(public.chat_mutes.until, excluded.until),
      reason = excluded.reason, auto = true, created_at = now()
      where public.chat_mutes.until is not null;
    return true;
  end if;
  return false;
end;
$$;
revoke all on function public.avenx_chat_strike(uuid, uuid, text, text, text) from public, anon, authenticated;

-- Envoie un message.
create or replace function public.avenx_chat_send(p_conversation uuid, p_body text)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare
  v_uid uuid := auth.uid();
  v_conv public.chat_conversations%rowtype;
  v_other uuid;
  -- Caractères invisibles retirés (écrits en codes \u pour survivre au copier-coller dans le SQL Editor).
  v_body text := trim(regexp_replace(coalesce(p_body, ''), '[\x01-\x08\x0B\x0C\x0E-\x1F\u200B-\u200F\u2028-\u202E\u2060-\u206F\uFEFF]', '', 'g'));
  v_cat text;
  v_count int;
  v_muted timestamptz;
  v_msg public.chat_messages%rowtype;
begin
  if v_uid is null then return jsonb_build_object('ok', false, 'reason', 'not_authenticated'); end if;
  select * into v_conv from public.chat_conversations where id = p_conversation and v_uid in (user_a, user_b) for update;
  if not found then return jsonb_build_object('ok', false, 'reason', 'not_found'); end if;
  v_other := case when v_conv.user_a = v_uid then v_conv.user_b else v_conv.user_a end;
  if public.avenx_blocked_pair(v_uid, v_other) then return jsonb_build_object('ok', false, 'reason', 'unavailable'); end if;
  if not public.avenx_chat_age_ok(v_uid, v_other) then return jsonb_build_object('ok', false, 'reason', 'age'); end if;
  v_muted := public.avenx_chat_muted(v_uid);
  if v_muted is not null then
    return jsonb_build_object('ok', false, 'reason', 'muted', 'until', case when v_muted = 'infinity' then null else v_muted end);
  end if;
  if v_conv.status = 'declined' then return jsonb_build_object('ok', false, 'reason', 'declined'); end if;
  if char_length(v_body) = 0 then return jsonb_build_object('ok', false, 'reason', 'empty'); end if;
  if char_length(v_body) > 500 then return jsonb_build_object('ok', false, 'reason', 'too_long'); end if;
  if v_conv.status = 'request' and v_conv.requested_by = v_uid
     and exists (select 1 from public.chat_messages where conversation_id = v_conv.id and sender_id = v_uid) then
    return jsonb_build_object('ok', false, 'reason', 'pending');
  end if;
  select count(*) into v_count from public.chat_messages where sender_id = v_uid and created_at > now() - interval '1 minute';
  if v_count >= 12 then return jsonb_build_object('ok', false, 'reason', 'slow_down'); end if;
  select count(*) into v_count from public.chat_messages where sender_id = v_uid and created_at > now() - interval '24 hours';
  if v_count >= 400 then return jsonb_build_object('ok', false, 'reason', 'rate_limited'); end if;

  v_cat := public.avenx_chat_filter(v_body);
  if v_cat is not null then
    return jsonb_build_object('ok', false, 'reason', 'filtered', 'category', v_cat,
      'muted', public.avenx_chat_strike(v_uid, v_conv.id, v_cat, 'rules', v_body));
  end if;

  insert into public.chat_messages (conversation_id, sender_id, body) values (v_conv.id, v_uid, v_body) returning * into v_msg;
  update public.chat_conversations set
    last_message_at = v_msg.created_at,
    -- Répondre à une demande vaut acceptation.
    status = case when status = 'request' and requested_by <> v_uid then 'open' else status end,
    a_read_at = case when user_a = v_uid then v_msg.created_at else a_read_at end,
    b_read_at = case when user_b = v_uid then v_msg.created_at else b_read_at end
  where id = v_conv.id;
  return jsonb_build_object('ok', true, 'message', jsonb_build_object(
    'id', v_msg.id, 'body', v_msg.body, 'mine', true, 'at', v_msg.created_at, 'hidden', false));
end;
$$;

-- Refus venu de l'IA (route serveur) : même compteur que les règles.
create or replace function public.avenx_chat_flag(p_conversation uuid, p_category text, p_body text)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then return jsonb_build_object('ok', false, 'reason', 'not_authenticated'); end if;
  if not exists (select 1 from public.chat_conversations where id = p_conversation and v_uid in (user_a, user_b)) then
    return jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;
  return jsonb_build_object('ok', true, 'muted', public.avenx_chat_strike(v_uid, p_conversation,
    case when p_category in ('insult', 'vulgar', 'sexual', 'hate', 'threat', 'contact') then p_category else 'insult' end,
    'ai', p_body));
end;
$$;

-- Accepte ou refuse une demande reçue.
create or replace function public.avenx_chat_respond(p_conversation uuid, p_accept boolean)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then return jsonb_build_object('ok', false, 'reason', 'not_authenticated'); end if;
  update public.chat_conversations set status = case when p_accept then 'open' else 'declined' end
   where id = p_conversation and v_uid in (user_a, user_b) and requested_by <> v_uid and status in ('request', 'open', 'declined');
  if not found then return jsonb_build_object('ok', false, 'reason', 'not_found'); end if;
  return jsonb_build_object('ok', true);
end;
$$;

-- Mes conversations : nom, dernier message, non lus. Les athlètes bloqués disparaissent.
create or replace function public.avenx_chat_inbox()
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then return '[]'::jsonb; end if;
  return coalesce((
    select jsonb_agg(row_to_json(x) order by x.sort_at desc)
    from (
      select c.id, c.status, (c.requested_by = v_uid) as i_requested,
             public.avenx_chat_label(o.other) as other,
             coalesce(c.last_message_at, c.created_at) as sort_at,
             lm.body as last_body, lm.hidden as last_hidden, (lm.sender_id = v_uid) as last_mine,
             (select count(*) from public.chat_messages m
               where m.conversation_id = c.id and m.sender_id <> v_uid and m.hidden_at is null
                 and m.created_at > coalesce(case when c.user_a = v_uid then c.a_read_at else c.b_read_at end, '-infinity'))::int as unread
      from public.chat_conversations c
      cross join lateral (select case when c.user_a = v_uid then c.user_b else c.user_a end as other) o
      left join lateral (select m.body, m.sender_id, m.hidden_at is not null as hidden from public.chat_messages m
                          where m.conversation_id = c.id order by m.created_at desc limit 1) lm on true
      where v_uid in (c.user_a, c.user_b)
        and not public.avenx_blocked_pair(v_uid, o.other)
        -- Une demande refusée disparaît chez celui qui l'a refusée ; une demande sans message n'est pas montrée à l'autre.
        and not (c.status = 'declined' and c.requested_by <> v_uid)
        and (c.last_message_at is not null or c.requested_by = v_uid)
      order by sort_at desc
      limit 100
    ) x), '[]'::jsonb);
end;
$$;

-- Nombre de messages non lus (pastille de l'onglet Social).
create or replace function public.avenx_chat_unread()
returns int language sql stable security definer set search_path to 'public' as $$
  select coalesce(count(*), 0)::int
  from public.chat_conversations c
  join public.chat_messages m on m.conversation_id = c.id
  where auth.uid() in (c.user_a, c.user_b)
    and c.status <> 'declined'
    and m.sender_id <> auth.uid() and m.hidden_at is null
    and m.created_at > coalesce(case when c.user_a = auth.uid() then c.a_read_at else c.b_read_at end, '-infinity')
    and not public.avenx_blocked_pair(c.user_a, c.user_b);
$$;

-- Messages d'une conversation (les 80 derniers, ou ceux après p_after) ; marque comme lu.
create or replace function public.avenx_chat_messages(p_conversation uuid, p_after timestamptz default null)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare
  v_uid uuid := auth.uid();
  v_conv public.chat_conversations%rowtype;
  v_other uuid;
  v_muted timestamptz;
begin
  if v_uid is null then return jsonb_build_object('ok', false, 'reason', 'not_authenticated'); end if;
  select * into v_conv from public.chat_conversations where id = p_conversation and v_uid in (user_a, user_b);
  if not found then return jsonb_build_object('ok', false, 'reason', 'not_found'); end if;
  v_other := case when v_conv.user_a = v_uid then v_conv.user_b else v_conv.user_a end;
  if public.avenx_blocked_pair(v_uid, v_other) then return jsonb_build_object('ok', false, 'reason', 'not_found'); end if;
  if v_conv.status = 'declined' and v_conv.requested_by <> v_uid then return jsonb_build_object('ok', false, 'reason', 'not_found'); end if;

  update public.chat_conversations set
    a_read_at = case when user_a = v_uid then now() else a_read_at end,
    b_read_at = case when user_b = v_uid then now() else b_read_at end
  where id = v_conv.id;
  v_muted := public.avenx_chat_muted(v_uid);

  return jsonb_build_object('ok', true,
    'id', v_conv.id,
    'status', v_conv.status,
    'i_requested', v_conv.requested_by = v_uid,
    'other', public.avenx_chat_label(v_other),
    'muted', v_muted is not null,
    'muted_until', case when v_muted = 'infinity' then null else v_muted end,
    -- « Vu » seulement une fois la demande acceptée.
    'other_read_at', case when v_conv.status <> 'open' then null
                          when v_conv.user_a = v_uid then v_conv.b_read_at else v_conv.a_read_at end,
    'items', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', m.id,
               'body', case when m.hidden_at is null then m.body end,
               'mine', m.sender_id = v_uid,
               'at', m.created_at,
               'hidden', m.hidden_at is not null,
               'reported', exists (select 1 from public.chat_reports r where r.message_id = m.id and r.reporter_id = v_uid))
             order by m.created_at)
      from (select * from public.chat_messages
             where conversation_id = v_conv.id and (p_after is null or created_at > p_after)
             order by created_at desc limit 80) m), '[]'::jsonb));
end;
$$;

-- Signale un message reçu. L'app le masque aussitôt chez celui qui signale.
create or replace function public.avenx_chat_report(p_message uuid, p_reason text, p_details text default null)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare
  v_uid uuid := auth.uid();
  v_msg public.chat_messages%rowtype;
  v_count int;
begin
  if v_uid is null then return jsonb_build_object('ok', false, 'reason', 'not_authenticated'); end if;
  if p_reason not in ('harassment', 'sexual', 'insult', 'spam', 'other') then
    return jsonb_build_object('ok', false, 'reason', 'invalid_reason');
  end if;
  select m.* into v_msg from public.chat_messages m join public.chat_conversations c on c.id = m.conversation_id
   where m.id = p_message and v_uid in (c.user_a, c.user_b) and m.sender_id <> v_uid;
  if not found then return jsonb_build_object('ok', false, 'reason', 'not_found'); end if;
  select count(*) into v_count from public.chat_reports where reporter_id = v_uid and created_at > now() - interval '24 hours';
  if v_count >= 20 then return jsonb_build_object('ok', false, 'reason', 'rate_limited'); end if;
  insert into public.chat_reports (message_id, reporter_id, reported_user_id, reason, details)
  values (p_message, v_uid, v_msg.sender_id, p_reason, left(nullif(trim(coalesce(p_details, '')), ''), 300))
  on conflict (message_id, reporter_id) do nothing;
  return jsonb_build_object('ok', true);
end;
$$;

grant execute on function public.avenx_chat_open(uuid), public.avenx_chat_send(uuid, text),
  public.avenx_chat_flag(uuid, text, text), public.avenx_chat_respond(uuid, boolean), public.avenx_chat_inbox(),
  public.avenx_chat_unread(), public.avenx_chat_messages(uuid, timestamptz), public.avenx_chat_report(uuid, text, text)
  to authenticated;
revoke execute on function public.avenx_chat_open(uuid), public.avenx_chat_send(uuid, text),
  public.avenx_chat_flag(uuid, text, text), public.avenx_chat_respond(uuid, boolean), public.avenx_chat_inbox(),
  public.avenx_chat_unread(), public.avenx_chat_messages(uuid, timestamptz), public.avenx_chat_report(uuid, text, text)
  from public, anon;

-- 6. Back-office (is_admin) ---------------------------------------------------------------

-- Signalements ouverts (avec les 5 messages précédents), tentatives refusées, suspensions.
create or replace function public.avenx_admin_chat_queue()
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  return jsonb_build_object(
    'reports', coalesce((
      select jsonb_agg(row_to_json(r) order by r.created_at)
      from (
        select rp.id, rp.reason, rp.details, rp.created_at, rp.message_id,
               public.avenx_chat_label(rp.reporter_id) as reporter,
               public.avenx_chat_label(rp.reported_user_id) as reported,
               m.body, m.created_at as message_at, m.hidden_at is not null as hidden,
               (select count(*) from public.chat_reports x where x.reported_user_id = rp.reported_user_id)::int as reports_total,
               public.avenx_chat_muted(rp.reported_user_id) is not null as muted,
               (select jsonb_agg(jsonb_build_object('mine', p.sender_id = rp.reported_user_id, 'body', p.body, 'at', p.created_at) order by p.created_at)
                  from (select * from public.chat_messages p0
                         where p0.conversation_id = m.conversation_id and p0.created_at < m.created_at
                         order by p0.created_at desc limit 5) p) as context
        from public.chat_reports rp
        join public.chat_messages m on m.id = rp.message_id
        where rp.status = 'open'
        order by rp.created_at
        limit 60
      ) r), '[]'::jsonb),
    'offenders', coalesce((
      select jsonb_agg(row_to_json(o) order by o.week desc)
      from (
        select h.user_id, public.avenx_chat_label(h.user_id) as who,
               count(*) filter (where h.created_at > now() - interval '24 hours')::int as day,
               count(*)::int as week,
               (array_agg(h.category order by h.created_at desc))[1] as last_category,
               (array_agg(h.excerpt order by h.created_at desc))[1:3] as last_excerpts,
               max(h.created_at) as last_at,
               public.avenx_chat_muted(h.user_id) is not null as muted
        from public.chat_filter_hits h
        where h.created_at > now() - interval '7 days'
        group by h.user_id
        order by count(*) desc
        limit 30
      ) o), '[]'::jsonb),
    'mutes', coalesce((
      select jsonb_agg(jsonb_build_object('user_id', mu.user_id, 'who', public.avenx_chat_label(mu.user_id),
               'until', mu.until, 'reason', mu.reason, 'auto', mu.auto) order by mu.created_at desc)
      from public.chat_mutes mu where mu.until is null or mu.until > now()), '[]'::jsonb),
    'stats', jsonb_build_object(
      'messages_7d', (select count(*) from public.chat_messages where created_at > now() - interval '7 days'),
      'conversations', (select count(*) from public.chat_conversations where last_message_at is not null),
      'refused_7d', (select count(*) from public.chat_filter_hits where created_at > now() - interval '7 days'))
  );
end;
$$;

-- Traite un signalement : classer, masquer le message, masquer + suspendre 7 j, masquer + bannir.
create or replace function public.avenx_admin_chat_resolve(p_report uuid, p_action text)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare v_rep public.chat_reports%rowtype;
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_action not in ('dismiss', 'hide', 'mute', 'ban') then return jsonb_build_object('ok', false, 'reason', 'invalid_action'); end if;
  select * into v_rep from public.chat_reports where id = p_report;
  if not found then return jsonb_build_object('ok', false, 'reason', 'not_found'); end if;
  if p_action <> 'dismiss' then
    update public.chat_messages set hidden_at = coalesce(hidden_at, now()), hidden_reason = 'moderation' where id = v_rep.message_id;
  end if;
  if p_action in ('mute', 'ban') then
    insert into public.chat_mutes (user_id, until, reason, auto)
    values (v_rep.reported_user_id, case when p_action = 'mute' then now() + interval '7 days' end,
            case when p_action = 'mute' then 'Suspendu 7 jours par la modération' else 'Banni de la messagerie' end, false)
    on conflict (user_id) do update set until = excluded.until, reason = excluded.reason, auto = false, created_at = now();
  end if;
  -- Tous les signalements du même message sont traités ensemble.
  update public.chat_reports set status = 'handled', action = p_action, handled_at = now()
   where message_id = v_rep.message_id and status = 'open';
  return jsonb_build_object('ok', true);
end;
$$;

-- Suspend (p_hours > 0), bannit (p_hours null) ou rétablit (p_hours = 0) un athlète.
create or replace function public.avenx_admin_chat_mute(p_user uuid, p_hours int)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_hours = 0 then
    delete from public.chat_mutes where user_id = p_user;
  else
    insert into public.chat_mutes (user_id, until, reason, auto)
    values (p_user, case when p_hours is not null then now() + make_interval(hours => least(p_hours, 24 * 365)) end,
            case when p_hours is null then 'Banni de la messagerie' else 'Suspendu par la modération' end, false)
    on conflict (user_id) do update set until = excluded.until, reason = excluded.reason, auto = false, created_at = now();
  end if;
  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.avenx_admin_chat_terms()
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('term', term, 'category', category, 'mode', mode) order by category, term)
                     from public.chat_banned_terms), '[]'::jsonb);
end;
$$;

-- Ajoute (p_add) ou retire un mot interdit.
create or replace function public.avenx_admin_chat_term(p_term text, p_category text, p_mode text, p_add boolean)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare v_term text := trim(public.avenx_chat_norm(p_term));
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  if char_length(v_term) < 2 then return jsonb_build_object('ok', false, 'reason', 'too_short'); end if;
  if p_add then
    insert into public.chat_banned_terms (term, category, mode)
    values (v_term, coalesce(p_category, 'insult'), coalesce(p_mode, 'word'))
    on conflict (term) do update set category = excluded.category, mode = excluded.mode;
  else
    delete from public.chat_banned_terms where term = v_term;
  end if;
  return jsonb_build_object('ok', true, 'term', v_term);
end;
$$;

grant execute on function public.avenx_admin_chat_queue(), public.avenx_admin_chat_resolve(uuid, text),
  public.avenx_admin_chat_mute(uuid, int), public.avenx_admin_chat_terms(),
  public.avenx_admin_chat_term(text, text, text, boolean) to authenticated;
revoke execute on function public.avenx_admin_chat_queue(), public.avenx_admin_chat_resolve(uuid, text),
  public.avenx_admin_chat_mute(uuid, int), public.avenx_admin_chat_terms(),
  public.avenx_admin_chat_term(text, text, text, boolean) from public, anon;
