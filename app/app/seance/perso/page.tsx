import { SessionBuilder } from "@/components/app/SessionBuilder";
import { getAthlete } from "@/lib/game/profile";
import { CUSTOM_KEY, parseCustom } from "@/lib/training/session";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Mes séances" };

type Props = { searchParams: Promise<{ t?: string; nouvelle?: string }> };

export default async function PersoPage({ searchParams }: Props) {
  const sp = await searchParams;
  const a = (await getAthlete())!;
  const {
    data: { user },
  } = await (await createClient()).auth.getUser();
  const sessions = parseCustom(user?.user_metadata?.[CUSTOM_KEY]);
  return (
    <main className="screen">
      <div className="screen-title rise">
        <h1>Mes séances</h1>
      </div>
      <SessionBuilder userId={a.userId} gymId={a.gym?.id ?? null} sessions={sessions} editId={sp.t ?? (sp.nouvelle ? "new" : null)} />
    </main>
  );
}
