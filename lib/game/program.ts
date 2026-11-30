/** Lecture tolérante du JSON de programme hebdo généré par l'app native (table ai_weekly_programs). */

export type ProgramDay = { title: string; focus?: string; exercises: string[] };

type Json = Record<string, unknown>;

const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : undefined);

function pickArray(obj: Json, keys: string[]): unknown[] | undefined {
  for (const k of keys) if (Array.isArray(obj[k])) return obj[k] as unknown[];
  return undefined;
}

export function parseWeeklyProgram(raw: unknown): { title?: string; days: ProgramDay[] } {
  if (!raw || typeof raw !== "object") return { days: [] };
  const root = raw as Json;
  const list = pickArray(root, ["days", "sessions", "workouts", "schedule", "week"]) ?? [];
  const days: ProgramDay[] = [];

  list.forEach((item, i) => {
    if (!item || typeof item !== "object") return;
    const d = item as Json;
    const exList = pickArray(d, ["exercises", "blocks", "items", "movements"]) ?? [];
    const exercises = exList
      .map((e) => (typeof e === "string" ? e : e && typeof e === "object" ? str((e as Json).name) ?? str((e as Json).title) ?? str((e as Json).exerciseName) : undefined))
      .filter((x): x is string => Boolean(x));
    days.push({
      title: str(d.title) ?? str(d.name) ?? str(d.dayName) ?? str(d.day) ?? `Séance ${i + 1}`,
      focus: str(d.focus) ?? str(d.type) ?? str(d.goal),
      exercises,
    });
  });

  return { title: str(root.title) ?? str(root.name) ?? str(root.programName), days };
}
