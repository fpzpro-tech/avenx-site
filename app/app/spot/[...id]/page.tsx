import { notFound } from "next/navigation";
import { SpotCommunity } from "@/components/app/SpotCommunity";
import { getAthlete } from "@/lib/game/profile";
import { ACTIVITY_LABEL, agoLabel, getMeetups, getSnapshot, getSpot, publicLabel, splitMeetups } from "@/lib/spots/community";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Fiche spot" };

type Props = { params: Promise<{ id: string[] }> };

export default async function SpotPage({ params }: Props) {
  const id = (await params).id.map(decodeURIComponent).join("/");
  if (!/^[\w/.:-]{1,80}$/.test(id)) notFound();
  const me = (await getAthlete())!;
  const supabase = await createClient();
  const spot = await getSpot(supabase, id);
  if (!spot) notFound();
  const [snap, meetups, label] = await Promise.all([
    getSnapshot(supabase, spot.id),
    getMeetups(supabase, spot.id, me.userId),
    publicLabel(supabase, me.userId, me.username),
  ]);
  const { upcoming, past } = splitMeetups(meetups);
  const activity = snap.activity.slice(0, 12).map((a) => ({ ...a, text: ACTIVITY_LABEL[a.kind] ?? "était là", ago: agoLabel(a.at) }));

  return (
    <main className="screen">
      <div className="spot-hero rise">
        <p className="g-kicker" style={{ color: "#22d3ee" }}>
          Spot street workout{spot.city ? ` · ${spot.city}` : ""}
        </p>
        <h1 className="g-title">{spot.name}</h1>
        {spot.address && <p className="g-muted">{spot.address}</p>}
      </div>

      <SpotCommunity
        userId={me.userId}
        label={label}
        spot={spot}
        snap={snap}
        activity={activity}
        upcoming={upcoming}
        past={past}
      />
    </main>
  );
}
