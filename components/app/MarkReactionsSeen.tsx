"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { createClient } from "@/lib/supabase/client";

/** Marque les réactions comme vues à l'ouverture de la boîte, pour éteindre la pastille de l'onglet Social. */
export function MarkReactionsSeen() {
  const router = useRouter();
  useEffect(() => {
    const t = setTimeout(async () => {
      const { error } = await createClient().rpc("avenx_reactions_mark_seen");
      if (!error) router.refresh();
    }, 4000);
    return () => clearTimeout(t);
  }, [router]);
  return null;
}
