/** Pictogrammes d'appareils (trait simple), en attendant le vrai catalogue illustré. */
const ICONS: Record<string, React.ReactNode> = {
  "chest-press": (
    <>
      <path d="M14 42V12M14 12h10M14 30h14l6-8M28 30v12M34 22h10M44 16v12" />
      <rect x="18" y="24" width="8" height="12" rx="2" />
    </>
  ),
  "hack-squat": (
    <>
      <path d="M8 42h36M12 42l22-32M20 42l20-28M30 12l8 4" />
      <circle cx="40" cy="20" r="5" />
    </>
  ),
  "lat-pulldown": (
    <>
      <path d="M30 6v36M30 6h-8M12 14h22M22 14v6M20 34h14M24 30v8" />
      <path d="M12 14l-2 4M34 14l2 4" />
    </>
  ),
  smith: (
    <>
      <path d="M10 6v36M38 6v36M6 42h36M10 20h28" />
      <rect x="4" y="16" width="4" height="8" rx="1" />
      <rect x="40" y="16" width="4" height="8" rx="1" />
    </>
  ),
  "leg-press": (
    <>
      <path d="M6 40h36M10 40l8-16h10M36 8l6 6-12 12-6-6z" />
      <path d="M18 24l6-6" />
    </>
  ),
  poulies: (
    <>
      <path d="M8 6v36M40 6v36M8 6h32M8 42h32" />
      <circle cx="14" cy="12" r="2.5" />
      <circle cx="34" cy="12" r="2.5" />
      <path d="M14 14l8 14M34 14l-8 14M22 28h4" />
    </>
  ),
  dumbbell: (
    <>
      <path d="M14 24h20" />
      <rect x="8" y="16" width="6" height="16" rx="1.5" />
      <rect x="34" y="16" width="6" height="16" rx="1.5" />
      <path d="M5 20v8M43 20v8" />
    </>
  ),
  barbell: (
    <>
      <path d="M4 24h40" />
      <rect x="9" y="14" width="5" height="20" rx="1" />
      <rect x="34" y="14" width="5" height="20" rx="1" />
      <path d="M15 18v12M33 18v12" />
    </>
  ),
  bench: (
    <>
      <path d="M6 26h30l6-10M12 26v14M30 26v14M8 40h8M26 40h8" />
    </>
  ),
  pullup: (
    <>
      <path d="M6 10h36M10 10v32M38 10v32" />
      <circle cx="24" cy="20" r="3.5" />
      <path d="M18 10l4 6M30 10l-4 6M24 24v10M24 34l-4 8M24 34l4 8" />
    </>
  ),
  kettlebell: (
    <>
      <path d="M17 18a7 7 0 0 1 14 0" />
      <path d="M15 20h18l3 6a12 12 0 1 1-24 0z" />
    </>
  ),
  band: (
    <>
      <path d="M10 10c10 6 18 6 28 0M10 38c10-6 18-6 28 0M10 10v28M38 10v28" />
    </>
  ),
  cardio: (
    <>
      <path d="M6 40h36M10 40l6-14h18l6 14M22 26l4-14h6" />
      <circle cx="34" cy="10" r="3" />
    </>
  ),
};

export function MachineIcon({ id }: { id: keyof typeof ICONS | string }) {
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true">
      {ICONS[id] ?? ICONS.smith}
    </svg>
  );
}

export const FEATURED_MACHINES = [
  { id: "chest-press", name: "Chest press" },
  { id: "hack-squat", name: "Hack squat" },
  { id: "lat-pulldown", name: "Tirage vertical" },
  { id: "smith", name: "Smith machine" },
  { id: "leg-press", name: "Presse à cuisses" },
  { id: "poulies", name: "Poulies" },
];
