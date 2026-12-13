import { decorFor } from "@/lib/game/decor";

/** Pseudo-aléatoire stable : les étincelles restent à la même place d'un affichage à l'autre. */
const rnd = (i: number, salt: number) => {
  const x = Math.sin(i * 12.9898 + salt * 78.233) * 43758.5453;
  return x - Math.floor(x);
};

/**
 * Décor qui évolue à chaque niveau, posé par-dessus la scène du personnage (voir lib/game/decor.ts).
 * Teinte de l'ambiance (couleur du rang, surtout le ciel et les bords) + lumières en mode « screen ».
 * Pas de z-index ni d'opacité sur le conteneur : les fusions se font bien avec l'image en dessous.
 */
export function SceneDecor({
  level,
  rampe = true,
  highlight = false,
  className = "",
}: {
  level: number;
  rampe?: boolean;
  /** Fait flasher le dernier néon allumé (pop-up de level). */
  highlight?: boolean;
  className?: string;
}) {
  const d = decorFor(level);
  return (
    <div
      className={`scene-decor t${d.tier} ${className}`}
      style={{ ["--deco" as string]: d.color, ["--glow" as string]: d.glow }}
      aria-hidden
    >
      <i className="sd-tint" />
      <i className="sd-grade" />
      {Array.from({ length: d.beams }).map((_, k) => (
        <i key={`b${k}`} className="sd-beam" style={{ ["--k" as string]: k }} />
      ))}
      <i className="sd-glow" />
      {Array.from({ length: d.sparks }).map((_, k) => (
        <i
          key={`s${k}`}
          className="sd-spark"
          style={{
            left: `${4 + rnd(k, 1) * 92}%`,
            animationDelay: `${-(rnd(k, 2) * 6).toFixed(2)}s`,
            animationDuration: `${(4.5 + rnd(k, 3) * 3.5).toFixed(2)}s`,
            ["--s" as string]: `${(2 + rnd(k, 4) * 3).toFixed(1)}px`,
            ["--dx" as string]: `${((rnd(k, 5) - 0.5) * 40).toFixed(0)}px`,
          }}
        />
      ))}
      <i className="sd-frame" />
      {rampe && (
        <span className="sd-rampe">
          {Array.from({ length: 10 }).map((_, k) => (
            <i key={k} className={k < d.step ? (highlight && k === d.step - 1 ? "on fresh" : "on") : ""} />
          ))}
        </span>
      )}
    </div>
  );
}
