import { FriendsHub } from "@/components/app/FriendsHub";
import { getAthlete } from "@/lib/game/profile";
import { feedOf, getFriendsData } from "@/lib/social/friends";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Amis" };

type Props = { searchParams: Promise<{ vue?: string }> };

export default async function AmisPage({ searchParams }: Props) {
  const vue = (await searchParams).vue;
  const me = (await getAthlete())!;
  const data = await getFriendsData(await createClient(), me.userId);
  const tab = vue === "amis" || vue === "bloques" ? vue : "fil";

  return (
    <main className="screen">
      <div className="screen-title rise">
        <h1>Amis</h1>
        <span className="g-tag">{data.followers.length} abonné{data.followers.length > 1 ? "s" : ""}</span>
      </div>
      <FriendsHub userId={me.userId} data={data} feed={feedOf(data.following)} tab={tab} />
    </main>
  );
}
