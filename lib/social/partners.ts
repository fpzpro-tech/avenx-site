import type { SupabaseClient } from "@supabase/supabase-js";
import { getPremiumMembers } from "@/lib/premium/members";

/**
 * « Trouve ton binôme » : fiche facultative (invisible par défaut), recherche par salle ou
 * par ville, demandes avec limite anti-spam. Fonctions SQL avenx_partner_* (migration
 * 20261130160000_avenx_partners.sql) : aucune position précise n'est stockée ni montrée.
 */

export const DAYS = [
  ["lun", "Lun"],
  ["mar", "Mar"],
  ["mer", "Mer"],
  ["jeu", "Jeu"],
  ["ven", "Ven"],
  ["sam", "Sam"],
  ["dim", "Dim"],
] as const;
export const MOMENTS = [
  ["matin", "Matin"],
  ["midi", "Midi"],
  ["soir", "Soir"],
] as const;

export const STYLES = [
  ["muscu", "Musculation"],
  ["street", "Street workout"],
  ["ppl", "Push Pull Legs"],
  ["full", "Full body"],
  ["force", "Force"],
  ["cardio", "Cardio"],
] as const;

export type PartnerProfile = {
  visible: boolean;
  adult: boolean;
  bio: string;
  goal: string | null;
  level: string | null;
  styles: string[];
  slots: string[];
  gymId: string | null;
  gymName: string | null;
  city: string;
};

export type Candidate = {
  id: string;
  name: string;
  username: string | null;
  avatarUrl: string | null;
  xp: number;
  bio: string | null;
  goal: string | null;
  level: string | null;
  styles: string[];
  slots: string[];
  gymName: string | null;
  city: string | null;
  sameGym: boolean;
  score: number;
  requestStatus: string | null;
  premium: boolean;
};

export type InboxItem = {
  id: string;
  status: "pending" | "accepted";
  message: string | null;
  reply: string | null;
  createdAt: string;
  outgoing: boolean;
  otherId: string;
  name: string;
  username: string | null;
  avatarUrl: string | null;
  xp: number;
  slots: string[];
  gymName: string | null;
  city: string | null;
  goal: string | null;
  level: string | null;
  premium: boolean;
  /** L'autre a une fiche active (sinon : invitation en attente qu'il l'active). */
  otherOpen: boolean;
};

export type PartnerData =
  | { installed: false }
  | { installed: true; profile: PartnerProfile | null; candidates: Candidate[]; inbox: InboxItem[]; pending: number };

const missing = (e: { code?: string } | null) => !!e && (e.code === "PGRST202" || e.code === "42P01" || e.code === "PGRST205");

type Raw = Record<string, unknown>;
const arr = (v: unknown) => (Array.isArray(v) ? (v as string[]) : []);
const str = (v: unknown) => (typeof v === "string" ? v : null);

export async function loadPartners(
  supabase: SupabaseClient,
  userId: string,
  scope: "gym" | "city",
  slot: string | null,
  canSearch = true,
): Promise<PartnerData> {
  const [own, inbox, pending] = await Promise.all([
    supabase.from("partner_profiles").select("*").eq("user_id", userId).maybeSingle(),
    supabase.rpc("avenx_partner_inbox"),
    supabase.rpc("avenx_partner_pending_count"),
  ]);
  if (missing(own.error) || missing(inbox.error)) return { installed: false };
  const p = own.data as Raw | null;
  const profile: PartnerProfile | null = p
    ? {
        visible: Boolean(p.visible),
        adult: Boolean(p.adult_confirmed),
        bio: str(p.bio) ?? "",
        goal: str(p.goal),
        level: str(p.level),
        styles: arr(p.styles),
        slots: arr(p.slots),
        gymId: str(p.gym_id),
        gymName: str(p.gym_name),
        city: str(p.city) ?? "",
      }
    : null;

  let candidates: Candidate[] = [];
  if (profile?.visible && canSearch) {
    const { data } = await supabase.rpc("avenx_partner_search", { p_scope: scope, p_slot: slot });
    const items = ((data as { items?: Raw[] } | null)?.items ?? []) as Raw[];
    candidates = items.map((c) => ({
      id: String(c.id),
      name: String(c.name ?? "Athlète AVENX"),
      username: str(c.username),
      avatarUrl: str(c.avatar_url),
      xp: Number(c.xp ?? 0),
      bio: str(c.bio),
      goal: str(c.goal),
      level: str(c.level),
      styles: arr(c.styles),
      slots: arr(c.slots),
      gymName: str(c.gym_name),
      city: str(c.city),
      sameGym: Boolean(c.same_gym),
      score: Number(c.score ?? 0),
      requestStatus: str(c.request_status),
      premium: false,
    }));
  }

  const rawInbox = ((inbox.data as { items?: Raw[] } | null)?.items ?? []) as Raw[];
  const prem = await getPremiumMembers(supabase, { ids: [...candidates.map((c) => c.id), ...rawInbox.map((r) => String(r.other_id))] });
  for (const c of candidates) c.premium = prem.ids.has(c.id);
  return {
    installed: true,
    profile,
    candidates,
    pending: typeof pending.data === "number" ? pending.data : 0,
    inbox: rawInbox.map((r) => ({
      id: String(r.id),
      status: r.status === "accepted" ? "accepted" : "pending",
      message: str(r.message),
      reply: str(r.reply),
      createdAt: String(r.created_at),
      outgoing: Boolean(r.outgoing),
      otherId: String(r.other_id),
      name: String(r.name ?? "Athlète AVENX"),
      username: str(r.username),
      avatarUrl: str(r.avatar_url),
      xp: Number(r.xp ?? 0),
      slots: arr(r.slots),
      gymName: str(r.gym_name),
      city: str(r.city),
      goal: str(r.goal),
      level: str(r.level),
      premium: prem.ids.has(String(r.other_id)),
      otherOpen: r.other_open === undefined ? true : Boolean(r.other_open),
    })),
  };
}

const okOf = (data: unknown, error: unknown) => !error && Boolean((data as { ok?: boolean } | null)?.ok);
const reasonOf = (data: unknown) => (data as { reason?: string } | null)?.reason ?? null;

export async function savePartnerProfile(supabase: SupabaseClient, p: PartnerProfile) {
  const { data, error } = await supabase.rpc("avenx_partner_save", {
    p_visible: p.visible,
    p_adult: p.adult,
    p_bio: p.bio.slice(0, 160),
    p_goal: p.goal,
    p_level: p.level,
    p_styles: p.styles,
    p_slots: p.slots,
    p_gym_id: p.gymId,
    p_gym_name: p.gymName,
    p_city: p.city.trim().slice(0, 80),
  });
  return { ok: okOf(data, error), reason: reasonOf(data) };
}

export async function sendPartnerRequest(supabase: SupabaseClient, to: string, message: string) {
  const { data, error } = await supabase.rpc("avenx_partner_request", { p_to: to, p_message: message.slice(0, 200) });
  return { ok: okOf(data, error), reason: reasonOf(data), status: (data as { status?: string } | null)?.status ?? null };
  // status : pending (demande), invited (il n'a pas encore de fiche : invitation), accepted.
}

export async function respondPartner(supabase: SupabaseClient, id: string, action: "accept" | "decline" | "cancel", reply = "") {
  const { data, error } = await supabase.rpc("avenx_partner_respond", { p_request_id: id, p_action: action, p_reply: reply.slice(0, 200) || null });
  return { ok: okOf(data, error) };
}

/** État binôme entre moi et un autre athlète (bouton « Deviens mon binôme » de sa fiche). */
export type PartnerLink = {
  meOpen: boolean;
  otherOpen: boolean;
  status: "pending" | "accepted" | "declined" | null;
  outgoing: boolean;
};

export async function getPartnerLink(supabase: SupabaseClient, otherId: string): Promise<PartnerLink | null> {
  const { data, error } = await supabase.rpc("avenx_partner_status", { p_other: otherId });
  const d = data as Raw | null;
  if (error || !d?.ok) return null;
  const st = str(d.status);
  return {
    meOpen: Boolean(d.me_open),
    otherOpen: Boolean(d.other_open),
    status: st === "pending" || st === "accepted" || st === "declined" ? st : null,
    outgoing: Boolean(d.outgoing),
  };
}

/** Demandes reçues en attente, sans identité (montré même sans fiche active). */
export async function getPartnerPending(supabase: SupabaseClient): Promise<number | null> {
  const { data, error } = await supabase.rpc("avenx_partner_pending_count");
  return error ? null : typeof data === "number" ? data : 0;
}

export const slotLabel = (s: string) => {
  const [d, m] = s.split("-");
  const day = DAYS.find(([k]) => k === d)?.[1] ?? d;
  const moment = MOMENTS.find(([k]) => k === m)?.[1].toLowerCase() ?? m;
  return `${day} ${moment}`;
};

export const REQUEST_ERRORS: Record<string, string> = {
  rate_limited: "Tu as déjà envoyé 10 demandes aujourd'hui. Réessaie demain.",
  declined: "Cet athlète a déjà décliné ta demande.",
  unavailable: "Cet athlète n'est plus disponible.",
  not_visible: "Active d'abord ta fiche binôme.",
};
