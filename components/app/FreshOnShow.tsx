"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** Relit l'écran s'il vient du cache de navigation (rendu il y a plus de quelques secondes). */
export function FreshOnShow({ renderedAt, maxAgeMs = 3000 }: { renderedAt: number; maxAgeMs?: number }) {
  const router = useRouter();
  useEffect(() => {
    if (Date.now() - renderedAt > maxAgeMs) router.refresh();
  }, [renderedAt, maxAgeMs, router]);
  return null;
}
