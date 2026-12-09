import { notFound } from "next/navigation";
import { ChatRoom } from "@/components/app/ChatRoom";
import { getChatRoom } from "@/lib/chat/chat";
import { getPremiumMembers } from "@/lib/premium/members";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Conversation · AVENX" };

type Props = { params: Promise<{ id: string }> };

export default async function ConversationPage({ params }: Props) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const supabase = await createClient();
  const room = await getChatRoom(supabase, id);
  if (!room) notFound();
  const gold = await getPremiumMembers(supabase, { ids: [room.other.id] });
  return <ChatRoom initial={room} gold={gold.ids.has(room.other.id)} />;
}
