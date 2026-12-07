import type { SupabaseClient } from "@supabase/supabase-js";
import { BRANDS, type BrandKey } from "./brands";

/**
 * Salles alimentées par les athlètes, validées par l'admin
 * (migration 20261202120000_avenx_gym_contributions.sql) :
 * - avis « ouverte » / « fermée » sur une salle : en attente jusqu'à la décision de l'admin ;
 * - salles proposées (id « c<n> ») : visibles par tous seulement une fois publiées.
 */

export type GymLiveStatus = "open" | "closed" | "unknown";

export type GymStatus = {
  gymId: string;
  status: GymLiveStatus; // décision de l'admin
  decidedAt: string | null;
  mine: "open" | "closed" | null; // mon dernier avis
  mineStatus: "pending" | "approved" | "rejected" | null;
};

export type CommunityGym = {
  id: string;
  lat: number;
  lon: number;
  name: string;
  brand: BrandKey;
  brandName: string;
  street: string;
  postcode: string;
  city: string;
  website: string;
  hours: string; // texte libre saisi par l'athlète
  verified: boolean; // publiée par l'admin (sinon : en attente, visible par son auteur seulement)
  createdAt: string;
  mine: boolean;
};

export const GYM_ID = /^([nwr]\d+|c\d+)$/;
export const isCommunityGymId = (id: string) => /^c\d+$/.test(id);

const BRAND_KEYS = new Set<string>([...BRANDS.map((b) => b.key), "independante", "autre"]);

type StatusRow = {
  gym_id: string;
  status: GymLiveStatus;
  decided_at: string | null;
  mine: "open" | "closed" | null;
  mine_status: "pending" | "approved" | "rejected" | null;
};

function toStatus(r: StatusRow): GymStatus {
  return {
    gymId: r.gym_id,
    status: r.status ?? "unknown",
    decidedAt: r.decided_at,
    mine: r.mine ?? null,
    mineStatus: r.mine_status ?? null,
  };
}

type CommunityRow = {
  id: string;
  lat: number;
  lon: number;
  name: string;
  brand: string;
  brand_name: string | null;
  street: string;
  postcode: string;
  city: string;
  website: string;
  hours: string | null;
  status: string;
  created_at: string;
  mine: boolean;
};

function toCommunity(r: CommunityRow): CommunityGym {
  return {
    id: r.id,
    lat: r.lat,
    lon: r.lon,
    name: r.name,
    brand: (BRAND_KEYS.has(r.brand) ? r.brand : "independante") as BrandKey,
    brandName: r.brand_name ?? "",
    street: r.street ?? "",
    postcode: r.postcode ?? "",
    city: r.city ?? "",
    website: r.website ?? "",
    hours: r.hours ?? "",
    verified: r.status === "verified",
    createdAt: r.created_at,
    mine: !!r.mine,
  };
}

/** Statuts : de toutes les salles qui ont reçu un avis (ids absent) ou d'une liste. */
export async function fetchGymStatuses(supabase: SupabaseClient, ids?: string[]): Promise<Map<string, GymStatus>> {
  const { data, error } = await supabase.rpc("avenx_gym_statuses", { p_gyms: ids ?? null });
  const out = new Map<string, GymStatus>();
  if (error || !Array.isArray(data)) return out;
  for (const r of data as StatusRow[]) out.set(r.gym_id, toStatus(r));
  return out;
}

export async function fetchCommunityGyms(supabase: SupabaseClient, id?: string): Promise<CommunityGym[]> {
  const n = id && isCommunityGymId(id) ? Number(id.slice(1)) : null;
  if (id && n === null) return [];
  const { data, error } = await supabase.rpc("avenx_community_gyms", { p_id: n });
  if (error || !Array.isArray(data)) return [];
  return (data as CommunityRow[]).map(toCommunity);
}

const ERRORS: Record<string, string> = {
  auth_required: "Connecte-toi pour contribuer.",
  rate_limited: "Tu as beaucoup contribué aujourd'hui. Réessaie demain.",
  duplicate: "Cette salle est déjà sur la carte, juste à côté.",
  bad_name: "Donne un nom à la salle.",
  bad_brand: "Indique le nom de l'enseigne.",
  bad_position: "Place le viseur sur la salle.",
  bad_gym: "Salle introuvable.",
};

function message(error: { message?: string } | null) {
  const key = Object.keys(ERRORS).find((k) => error?.message?.includes(k));
  if (key) return ERRORS[key];
  if (error?.message?.includes("Could not find the function") || (error as { code?: string } | null)?.code === "PGRST202")
    return "Fonction bientôt disponible.";
  return "Impossible pour le moment. Réessaie.";
}

/** Avis d'un athlète sur place. kind null retire son avis. */
export async function reportGym(
  supabase: SupabaseClient,
  gymId: string,
  kind: "open" | "closed" | null,
): Promise<{ status?: GymStatus; error?: string }> {
  const { data, error } = await supabase.rpc("avenx_gym_report", { p_gym: gymId, p_kind: kind });
  if (error) return { error: message(error) };
  const row = Array.isArray(data) ? (data[0] as StatusRow | undefined) : undefined;
  return {
    status: row
      ? toStatus(row)
      : { gymId, status: "unknown", decidedAt: null, mine: null, mineStatus: null },
  };
}

export type NewGym = {
  name: string;
  brand: BrandKey;
  brandName: string;
  street: string;
  postcode: string;
  city: string;
  website: string;
  hours: string;
  lat: number;
  lon: number;
};

export async function addGym(supabase: SupabaseClient, g: NewGym): Promise<{ id?: string; error?: string }> {
  const { data, error } = await supabase.rpc("avenx_gym_add", {
    p_name: g.name,
    p_brand: g.brand,
    p_brand_name: g.brandName,
    p_street: g.street,
    p_postcode: g.postcode,
    p_city: g.city,
    p_website: g.website,
    p_lat: g.lat,
    p_lon: g.lon,
    p_hours: g.hours,
  });
  if (error || typeof data !== "string") return { error: message(error) };
  return { id: data };
}

function ago(iso: string) {
  const d = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 86400000));
  if (d === 0) return "aujourd'hui";
  if (d === 1) return "hier";
  if (d < 30) return `il y a ${d} j`;
  return `il y a ${Math.round(d / 30)} mois`;
}

/** Ligne de statut validé, affichée sur la carte et la fiche. */
export function statusLine(s: GymStatus | undefined): { tone: "ok" | "off" | "none"; text: string } {
  if (s?.status === "closed") return { tone: "off", text: "Fermée · vérifié par AVENX" };
  if (s?.status === "open")
    return { tone: "ok", text: `Active · vérifiée par AVENX${s.decidedAt ? ` ${ago(s.decidedAt)}` : ""}` };
  return { tone: "none", text: "Statut pas encore vérifié" };
}

/** Où en est mon avis. */
export function myReportLine(s: GymStatus | undefined): string | null {
  if (!s?.mine || !s.mineStatus) return null;
  const what = s.mine === "open" ? "« ouverte »" : "« fermée »";
  if (s.mineStatus === "pending") return `Ton avis ${what} est envoyé. Il sera vérifié avant d'apparaître.`;
  if (s.mineStatus === "approved") return `Ton avis ${what} a été validé. Merci !`;
  return null;
}
