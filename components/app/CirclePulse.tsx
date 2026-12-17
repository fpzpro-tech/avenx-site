"use client";
/* eslint-disable @next/next/no-img-element */

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { PULSE_EVENT, getCirclePulse, pulseVerb, type PulseItem } from "@/lib/social/pulse";

const KEY = "avenx.pulse";
const CHECK_KEY = "avenx.pulse.checkedAt";
/** On ne relit pas l'activité du cercle plus souvent que ça. */
const THROTTLE_MS = 3 * 60e3;
/** Premier passage sur un appareil : on ne remonte pas plus loin que ça. */
const FIRST_LOOK_MS = 6 * 3600e3;
const TOAST_MS = 6500;

type Seen = { toast: string; dot: string };

function readSeen(): Seen {
  const fallback = new Date(Date.now() - FIRST_LOOK_MS).toISOString();
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "null");
    if (v && typeof v.toast === "string" && typeof v.dot === "string") return v;
  } catch {
    /* rien */
  }
  return { toast: fallback, dot: fallback };
}

function writeSeen(s: Seen) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* rien */
  }
}

function announce(count: number) {
  window.dispatchEvent(new CustomEvent(PULSE_EVENT, { detail: count }));
}

const nf = new Intl.NumberFormat("fr-FR");

/**
 * Notification discrète quand un ami suivi ou un membre de ma salle vient de bouger :
 * un petit bandeau qui s'efface seul (une fois par activité) et un point sur l'onglet Social
 * jusqu'à ce qu'on y passe. Jamais pendant une séance en cours.
 */
export function CirclePulse({ userId, gymId }: { userId: string; gymId: string | null }) {
  const path = usePathname();
  const supabase = useMemo(() => createClient(), []);
  const [toast, setToast] = useState<{ item: PulseItem; others: number } | null>(null);
  const [plus, setPlus] = useState(0);
  const pathRef = useRef(path);
  useEffect(() => {
    pathRef.current = path;
  }, [path]);

  const check = useCallback(
    async (force = false) => {
      try {
        const last = Number(sessionStorage.getItem(CHECK_KEY) ?? 0);
        if (!force && Date.now() - last < THROTTLE_MS) return;
        sessionStorage.setItem(CHECK_KEY, String(Date.now()));
      } catch {
        /* rien */
      }
      const items = await getCirclePulse(supabase, userId, gymId).catch(() => [] as PulseItem[]);
      if (!items.length) return;
      const seen = readSeen();
      const newest = items[0].at;
      const onSocial = pathRef.current.startsWith("/app/social");
      const inSession = pathRef.current.startsWith("/app/seance");

      // Point sur l'onglet Social : tout ce qui est arrivé depuis mon dernier passage dans Social.
      const dotCount = onSocial ? 0 : items.filter((i) => i.at > seen.dot).length;
      announce(dotCount);

      // Bandeau : une seule fois par activité, et pas en pleine séance (on le gardera pour après).
      const fresh = items.filter((i) => i.at > seen.toast);
      if (fresh.length && !inSession) {
        setToast({ item: fresh[0], others: fresh.length - 1 });
        seen.toast = newest;
      }
      if (onSocial) seen.dot = newest;
      writeSeen(seen);
    },
    [supabase, userId, gymId],
  );

  // Au lancement, puis à chaque retour dans l'app (onglet ou appli remis au premier plan).
  useEffect(() => {
    void check();
    const onVisible = () => {
      if (document.visibilityState === "visible") void check();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [check]);

  // Passer dans Social éteint le point ; sortir d'une séance relance une vérification.
  const prevPath = useRef(path);
  useEffect(() => {
    const was = prevPath.current;
    prevPath.current = path;
    if (path.startsWith("/app/social")) {
      const seen = readSeen();
      seen.dot = new Date().toISOString();
      writeSeen(seen);
      announce(0);
    }
    if (was.startsWith("/app/seance") && !path.startsWith("/app/seance")) void check(true);
  }, [path, check]);

  // Le « +120 XP » du bandeau compte de 0 à la valeur, puis le bandeau s'efface seul.
  useEffect(() => {
    if (!toast) return;
    const target = toast.item.gained;
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    let raf = 0;
    const t0 = performance.now() + 300;
    const step = (t: number) => {
      const k = Math.min(1, Math.max(0, (t - t0) / 1100));
      setPlus(Math.round(target * (1 - Math.pow(1 - k, 3))));
      if (k < 1) raf = requestAnimationFrame(step);
    };
    if (reduce) raf = requestAnimationFrame(() => setPlus(target));
    else raf = requestAnimationFrame(step);
    const hide = setTimeout(() => setToast(null), TOAST_MS);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(hide);
    };
  }, [toast]);

  if (!toast) return null;
  const { item, others } = toast;
  const who = item.relation === "ami" ? "Ton ami" : "De ta salle";
  const href = others > 0 ? "/app/social" : `/app/athlete/${encodeURIComponent(item.username)}`;

  return (
    <div className="pulse-toast" role="status" aria-live="polite">
      <Link href={href} className="pulse-toast-body" onClick={() => setToast(null)}>
        <span className="pulse-av" aria-hidden>
          {item.avatarUrl ? <img src={item.avatarUrl} alt="" /> : item.username.slice(0, 1).toUpperCase()}
        </span>
        <span className="pulse-text">
          <span>
            <b>{item.username}</b> {pulseVerb(item.kind)}
          </span>
          <small>
            {who}
            {others > 0 ? ` · et ${others} autre${others > 1 ? "s" : ""} de ton cercle` : ""}
          </small>
        </span>
        {item.gained > 0 && <b className="pulse-xp">+{nf.format(plus)} XP</b>}
      </Link>
      <button type="button" className="pulse-close" aria-label="Fermer" onClick={() => setToast(null)}>
        ×
      </button>
    </div>
  );
}
