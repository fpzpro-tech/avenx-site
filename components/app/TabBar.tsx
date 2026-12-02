"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";

const TABS = [
  {
    href: "/app",
    label: "Accueil",
    icon: <path d="M3 11.5 12 4l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z" />,
  },
  {
    href: "/app/monde",
    label: "Monde",
    icon: (
      <>
        <path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z" />
        <circle cx="12" cy="9.5" r="2.5" />
      </>
    ),
  },
  {
    href: "/app/training",
    label: "Training",
    icon: <path d="M2 12h3M19 12h3M5 8v8M19 8v8M8 6v12M16 6v12M8 12h8" />,
  },
  {
    href: "/app/social",
    label: "Social",
    icon: (
      <>
        <circle cx="9" cy="8" r="3.5" />
        <path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.6a3.5 3.5 0 0 1 0 6.8M18 14a6.5 6.5 0 0 1 3.5 6" />
      </>
    ),
  },
  {
    href: "/app/profil",
    label: "Profil",
    icon: (
      <>
        <path d="M12 2.5 20 7v10l-8 4.5L4 17V7z" />
        <circle cx="12" cy="10.5" r="2.8" />
        <path d="M7.5 17a5 5 0 0 1 9 0" />
      </>
    ),
  },
];

export function TabBar({ badges = {} }: { badges?: Record<string, number> }) {
  const real = usePathname();
  // Onglet allumé dès le toucher, sans attendre la fin du chargement.
  const [tapped, setTapped] = useState<{ href: string; from: string } | null>(null);
  const path = tapped && tapped.from === real ? tapped.href : real;
  return (
    <nav className="tabbar" aria-label="Navigation de l'app">
      {TABS.map((t) => {
        const active = t.href === "/app" ? path === "/app" : path.startsWith(t.href);
        return (
          <Link
            key={t.href}
            href={t.href}
            prefetch
            className={active ? "on" : ""}
            aria-current={active ? "page" : undefined}
            onClick={() => setTapped({ href: t.href, from: real })}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              {t.icon}
            </svg>
            <span>{t.label}</span>
            {(badges[t.href] ?? 0) > 0 && (
              <b className="tab-badge" aria-label={`${badges[t.href]} nouvelle(s) réaction(s)`}>
                {badges[t.href] > 9 ? "9+" : badges[t.href]}
              </b>
            )}
          </Link>
        );
      })}
    </nav>
  );
}
