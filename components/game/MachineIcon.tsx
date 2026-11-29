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
