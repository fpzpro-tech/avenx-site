import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getCoachToday, getPersoToday } from "@/lib/training/today";
import { CUSTOM_KEY, customToSession, parseCustom } from "@/lib/training/session";

export const dynamic = "force-dynamic";

/** Séances pour l'Apple Watch (lu par l'app iPhone, avec les cookies de session de la web app). */
export async function GET() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });

  const custom = parseCustom(user.user_metadata?.[CUSTOM_KEY]).filter((c) => c.items.length > 0);
  const [coach, perso] = await Promise.all([
    getCoachToday(supabase, user.id),
    custom.length ? getPersoToday(supabase, user.id, custom) : Promise.resolve(null),
  ]);
  const order = perso ? [...custom.slice(perso.start), ...custom.slice(0, perso.start)] : [];

  return NextResponse.json(
    {
      coach: coach ? { programId: coach.programId, session: coach.session } : null,
      perso: order.map(customToSession),
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}

type WatchResult = {
  workoutId: string;
  title?: string;
  startedAt: string;
  durationSeconds: number;
  wasCompleted: boolean;
  exercises?: { id: string; name: string; sets: number; reps: string | null }[];
  /** Séries réellement faites sur la montre : [[kg, reps], …] par exercice. */
  log?: { id: string; n: string; s: [number, number][] }[];
};

/** Enregistre une séance faite sur la montre, comme une séance web (XP, historique, progression du programme). */
export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });

  const r = (await request.json().catch(() => null)) as WatchResult | null;
  if (!r?.workoutId || !r.startedAt) return NextResponse.json({ error: "bad_request" }, { status: 400 });

  const [programId, sessionId] = r.workoutId.includes("|") ? r.workoutId.split("|", 2) : [null, r.workoutId];
  const log = r.log?.length
    ? r.log.map((e) => ({ id: e.id, n: e.n, s: e.s.map(([kg, reps]) => [Math.max(0, kg), Math.max(0, Math.round(reps))]) }))
    : (r.exercises ?? []).map((e) => {
    const reps = parseInt(e.reps ?? "", 10);
    return { id: e.id, n: e.name, s: Array.from({ length: Math.max(1, e.sets) }, () => [0, Number.isFinite(reps) ? reps : 10]) };
  });
  const { data, error } = await supabase.rpc("avenx_record_workout", {
    p_session_id: sessionId,
    p_started_at: new Date(r.startedAt).toISOString(),
    p_minutes: Math.max(1, Math.round(r.durationSeconds / 60)),
    p_gym_id: null,
    p_program_id: programId,
    p_focus: r.title ?? null,
    p_log: log,
  });
  if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true, result: data });
}
