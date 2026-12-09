import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Messagerie privée entre athlètes, modérée. Tout passe par les fonctions SQL avenx_chat_*
 * (migration 20261209110000_avenx_chat.sql) : les tables ne sont pas lisibles directement,
 * le filtre anti-insultes tourne dans la base et ne peut pas être contourné.
 */

export const MAX_LEN = 500;

export type ChatPerson = { id: string; name: string; username: string | null; avatarUrl: string | null; xp: number };
export type ChatStatus = "request" | "open" | "declined";

export type ChatThread = {
  id: string;
  status: ChatStatus;
  iRequested: boolean;
  other: ChatPerson;
  at: string;
  lastBody: string | null;
  lastHidden: boolean;
  lastMine: boolean;
  unread: number;
};

export type ChatMessage = { id: string; body: string | null; mine: boolean; at: string; hidden: boolean; reported: boolean };

export type ChatRoomData = {
  id: string;
  status: ChatStatus;
  iRequested: boolean;
  other: ChatPerson;
  muted: boolean;
  mutedUntil: string | null;
  otherReadAt: string | null;
  items: ChatMessage[];
};

export const CHAT_REPORT_REASONS = [
  { value: "insult", label: "Insultes ou vulgarité" },
  { value: "sexual", label: "Propos ou propositions sexuelles" },
  { value: "harassment", label: "Harcèlement ou menaces" },
  { value: "spam", label: "Spam ou arnaque" },
  { value: "other", label: "Autre" },
] as const;
export type ChatReportReason = (typeof CHAT_REPORT_REASONS)[number]["value"];

const CATEGORY_TEXT: Record<string, string> = {
  insult: "Pas d'insultes sur AVENX. Reformule ton message avec respect.",
  vulgar: "Ton message contient un mot vulgaire. Reformule-le.",
  sexual: "Les propos et propositions à caractère sexuel sont interdits sur AVENX.",
  hate: "Les propos haineux ou discriminatoires sont interdits sur AVENX.",
  threat: "Les menaces sont interdites sur AVENX.",
  contact:
    "Pas de numéro, d'adresse mail, de lien ni de réseau social dans les messages : c'est pour protéger tout le monde. Fixez plutôt le rendez-vous à la salle ou sur un spot.",
};

/** Texte à montrer quand un envoi est refusé. */
export function refusalText(r: { reason?: string; category?: string; muted?: boolean; until?: string | null }) {
  if (r.reason === "filtered") {
    const base = CATEGORY_TEXT[r.category ?? ""] ?? CATEGORY_TEXT.insult;
    return r.muted ? `${base} Trop de messages refusés : ta messagerie est suspendue 24 h.` : `${base} Message non envoyé.`;
  }
  switch (r.reason) {
    case "muted":
      return r.until
        ? `Ta messagerie est suspendue jusqu'au ${new Date(r.until).toLocaleString("fr-FR", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris" })}.`
        : "Ta messagerie est suspendue par la modération.";
    case "pending":
      return "Demande envoyée. Tu pourras écrire à nouveau quand cet athlète aura accepté.";
    case "declined":
      return "Cet athlète n'a pas accepté ta demande.";
    case "slow_down":
      return "Doucement : attends quelques secondes avant d'envoyer un autre message.";
    case "rate_limited":
      return "Limite atteinte pour aujourd'hui. Réessaie demain.";
    case "too_long":
      return `${MAX_LEN} caractères maximum.`;
    case "age":
      return "Pour la sécurité de tous, les mineurs et les adultes ne peuvent pas s'écrire.";
    case "private":
      return "Ce profil est privé : seuls ses amis et ses binômes peuvent lui écrire.";
    case "unavailable":
    case "not_found":
      return "Cette conversation n'est plus disponible.";
    case "empty":
      return "Écris un message.";
    default:
      return "Envoi impossible. Réessaie.";
  }
}

type RawPerson = { id: string; name: string; username: string | null; avatar_url: string | null; xp: number };
const person = (p: RawPerson | null | undefined): ChatPerson => ({
  id: p?.id ?? "",
  name: p?.name ?? "Athlète AVENX",
  username: p?.username ?? null,
  avatarUrl: p?.avatar_url ?? null,
  xp: p?.xp ?? 0,
});

export async function getChatInbox(supabase: SupabaseClient): Promise<ChatThread[]> {
  const { data, error } = await supabase.rpc("avenx_chat_inbox");
  if (error || !Array.isArray(data)) return [];
  return data.map(
    (t: {
      id: string;
      status: ChatStatus;
      i_requested: boolean;
      other: RawPerson;
      sort_at: string;
      last_body: string | null;
      last_hidden: boolean | null;
      last_mine: boolean | null;
      unread: number;
    }) => ({
      id: t.id,
      status: t.status,
      iRequested: t.i_requested,
      other: person(t.other),
      at: t.sort_at,
      lastBody: t.last_body,
      lastHidden: Boolean(t.last_hidden),
      lastMine: Boolean(t.last_mine),
      unread: t.unread ?? 0,
    }),
  );
}

/** Messages non lus (pastille de l'onglet Social). 0 si la migration n'est pas encore installée. */
export async function getUnreadMessages(supabase: SupabaseClient): Promise<number> {
  const { data, error } = await supabase.rpc("avenx_chat_unread");
  return error ? 0 : Number(data) || 0;
}

type RawMessage = { id: string; body: string | null; mine: boolean; at: string; hidden: boolean; reported: boolean };
export const toMessage = (m: RawMessage): ChatMessage => ({
  id: m.id,
  body: m.body,
  mine: m.mine,
  at: m.at,
  hidden: m.hidden,
  reported: Boolean(m.reported),
});

export async function getChatRoom(supabase: SupabaseClient, id: string, after?: string | null): Promise<ChatRoomData | null> {
  const { data, error } = await supabase.rpc("avenx_chat_messages", { p_conversation: id, p_after: after ?? null });
  if (error || !data?.ok) return null;
  return {
    id: data.id,
    status: data.status,
    iRequested: data.i_requested,
    other: person(data.other),
    muted: Boolean(data.muted),
    mutedUntil: data.muted_until ?? null,
    otherReadAt: data.other_read_at ?? null,
    items: ((data.items ?? []) as RawMessage[]).map(toMessage),
  };
}

export async function openChat(supabase: SupabaseClient, to: string) {
  const { data, error } = await supabase.rpc("avenx_chat_open", { p_to: to });
  if (error) return { ok: false as const, reason: "error" };
  return data as { ok: boolean; id?: string; status?: ChatStatus; reason?: string };
}

export async function respondChat(supabase: SupabaseClient, id: string, accept: boolean) {
  const { data, error } = await supabase.rpc("avenx_chat_respond", { p_conversation: id, p_accept: accept });
  return { ok: !error && Boolean(data?.ok) };
}

export async function reportMessage(supabase: SupabaseClient, messageId: string, reason: ChatReportReason, details: string) {
  const { data, error } = await supabase.rpc("avenx_chat_report", { p_message: messageId, p_reason: reason, p_details: details || null });
  return { ok: !error && Boolean(data?.ok) };
}

/** « 14:32 », « hier », « lun. », « 3 déc. » (heure de Paris). */
export function chatTime(iso: string, now = new Date()) {
  const d = new Date(iso);
  const tz = "Europe/Paris";
  const day = (x: Date) => x.toLocaleDateString("fr-FR", { timeZone: tz });
  if (day(d) === day(now)) return d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: tz });
  const y = new Date(now.getTime() - 86400000);
  if (day(d) === day(y)) return "hier";
  if (now.getTime() - d.getTime() < 6 * 86400000) return d.toLocaleDateString("fr-FR", { weekday: "short", timeZone: tz });
  return d.toLocaleDateString("fr-FR", { day: "numeric", month: "short", timeZone: tz });
}
