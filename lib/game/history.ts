import type { SupabaseClient } from "@supabase/supabase-js";
import { oneRm } from "@/lib/training/live";
import { isoWeek, parisDate } from "./competition";

/**
 * Historique et statistiques de l'athlète, calculés depuis ses séances (xp_events « workout_completed »).
 * Les séances de l'app iPhone n'ont pas le détail des séries : elles comptent dans le nombre de séances
 * et la régularité, pas dans le volume ni les records.
 */

type Meta = {
  app?: string;
  performed_date?: string;
  focus?: string;
  minutes?: number;
  sets?: number;
  volume_kg?: number;
  records?: number;
  log?: { id: string; n?: string; s: [number | null, number][] }[];
};

export type HistoryItem = {
  date: string;
  title: string;
  minutes: number | null;
  sets: number;
  volume: number;
  records: number;
  web: boolean;
  exercises: { id: string; name: string; sets: [number | null, number][] }[];
};

export async function getHistory(supabase: SupabaseClient, userId: string): Promise<HistoryItem[]> {
  const { data } = await supabase
    .from("xp_events")
    .select("metadata, created_at")
    .eq("user_id", userId)
    .eq("source", "workout_completed")
    .order("created_at", { ascending: false })
    .limit(500);
  return (data ?? []).map((row) => {
    const m = (row.metadata ?? {}) as Meta;
    const exercises = (Array.isArray(m.log) ? m.log : [])
      .filter((e) => Array.isArray(e.s) && e.s.length > 0)
      .map((e) => ({ id: e.id, name: e.n ?? e.id, sets: e.s }));
    return {
      date: m.performed_date ?? parisDate(new Date(String(row.created_at))),
      title: m.focus || exercises[0]?.name || "Séance",
      minutes: typeof m.minutes === "number" ? m.minutes : null,
      sets: Number(m.sets) || exercises.reduce((n, e) => n + e.sets.length, 0),
      volume: Number(m.volume_kg) || 0,
      records: Number(m.records) || 0,
      web: m.app === "web",
      exercises,
    };
  });
}

const DAY = 86400000;
const addDays = (d: string, n: number) => new Date(Date.parse(`${d}T12:00:00Z`) + n * DAY).toISOString().slice(0, 10);

/** Les 12 dernières semaines (lundi → dimanche), de la plus ancienne à la plus récente. */
export function weekly(history: HistoryItem[], weeks = 12) {
  const today = parisDate();
  const day = (new Date(`${today}T12:00:00Z`).getUTCDay() + 6) % 7;
  const monday = addDays(today, -day);
  const out: { key: string; start: string; sessions: number; volume: number }[] = [];
  for (let i = weeks - 1; i >= 0; i--) {
    const start = addDays(monday, -7 * i);
    out.push({ key: isoWeek(start), start, sessions: 0, volume: 0 });
  }
  const byKey = new Map(out.map((w) => [w.key, w]));
  for (const h of history) {
    const w = byKey.get(isoWeek(h.date));
    if (!w) continue;
    w.sessions += 1;
    w.volume += h.volume;
  }
  return out;
}

export type ExerciseRecord = {
  id: string;
  name: string;
  best: { kg: number | null; reps: number; date: string };
  e1rm: number;
  sessions: number;
  /** Meilleur 1RM estimé de chaque séance, du plus ancien au plus récent. */
  points: { date: string; value: number }[];
};

export function records(history: HistoryItem[]): ExerciseRecord[] {
  const map = new Map<string, ExerciseRecord>();
  for (const h of [...history].reverse()) {
    for (const e of h.exercises) {
      let top: { kg: number | null; reps: number } | null = null;
      for (const [kg, reps] of e.sets) {
        if (!reps) continue;
        if (!top || oneRm(kg, reps) > oneRm(top.kg, top.reps)) top = { kg, reps };
      }
      if (!top) continue;
      const value = Math.round(oneRm(top.kg, top.reps) * 10) / 10;
      const r = map.get(e.id) ?? { id: e.id, name: e.name, best: { ...top, date: h.date }, e1rm: value, sessions: 0, points: [] };
      r.sessions += 1;
      r.name = e.name;
      r.points.push({ date: h.date, value });
      if (value >= r.e1rm) {
        r.e1rm = value;
        r.best = { ...top, date: h.date };
      }
      map.set(e.id, r);
    }
  }
  return [...map.values()].sort((a, b) => b.sessions - a.sessions || b.e1rm - a.e1rm);
}

export function summary30(history: HistoryItem[]) {
  const from = addDays(parisDate(), -29);
  const recent = history.filter((h) => h.date >= from);
  const timed = recent.filter((h) => h.minutes);
  return {
    sessions: recent.length,
    volume: recent.reduce((n, h) => n + h.volume, 0),
    records: recent.reduce((n, h) => n + h.records, 0),
    avgMinutes: timed.length ? Math.round(timed.reduce((n, h) => n + (h.minutes ?? 0), 0) / timed.length) : null,
    activeDays: new Set(recent.map((h) => h.date)).size,
  };
}
