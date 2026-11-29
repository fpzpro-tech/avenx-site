export function Bar({ ratio, label, tone, thin }: { ratio: number; label: string; tone?: "green" | "gold"; thin?: boolean }) {
  const pct = Math.round(Math.max(0, Math.min(1, ratio)) * 100);
  return (
    <div
      className={`g-bar${tone ? ` ${tone}` : ""}${thin ? " thin" : ""}`}
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={pct}
    >
      <i style={{ width: `${Math.max(pct, 2)}%` }} />
    </div>
  );
}
