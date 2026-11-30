import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { progressFromXp } from "@/lib/game/levels";
import { getPublicCard } from "@/lib/game/publicCard";

export const alt = "Profil d'athlète AVENX";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const nf = new Intl.NumberFormat("fr-FR");

export default async function Image({ params }: { params: Promise<{ username: string }> }) {
  const username = decodeURIComponent((await params).username);
  const [card, teko, tekoBold, logo] = await Promise.all([
    getPublicCard(username),
    readFile(join(process.cwd(), "assets/og/teko-latin-600-normal.woff")),
    readFile(join(process.cwd(), "assets/og/teko-latin-700-normal.woff")),
    readFile(join(process.cwd(), "public/brand/logo.png")),
  ]);
  const xp = card?.total_xp ?? 0;
  const p = progressFromXp(xp);
  const stats = [
    ["Niveau", String(p.level)],
    ["XP", nf.format(xp)],
    ["Séances", String(card?.sessions_count ?? 0)],
    ["Série", `${card?.current_streak ?? 0} j`],
  ];

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "56px 72px",
          background: "radial-gradient(circle at 80% 10%, #4c1d95 0%, #120e22 45%, #07060d 100%)",
          color: "#f4f0ff",
          fontFamily: "Teko",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
          <img src={`data:image/png;base64,${logo.toString("base64")}`} width={72} height={72} alt="" />
          <span style={{ fontSize: 44, fontWeight: 700, letterSpacing: 6, color: "#c4b5fd" }}>AVENX</span>
        </div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <span style={{ fontSize: 40, fontWeight: 600, letterSpacing: 8, color: p.rank.color, textTransform: "uppercase" }}>
            Rang {p.rank.name}
          </span>
          <span style={{ fontSize: 150, fontWeight: 700, lineHeight: 0.9, textTransform: "uppercase" }}>
            {card?.username ?? username}
          </span>
        </div>
        <div style={{ display: "flex", gap: 24 }}>
          {stats.map(([label, value]) => (
            <div
              key={label}
              style={{
                display: "flex",
                flexDirection: "column",
                padding: "14px 28px",
                border: "2px solid #3d3270",
                background: "rgba(17,13,32,0.8)",
                minWidth: 220,
              }}
            >
              <span style={{ fontSize: 28, fontWeight: 600, letterSpacing: 4, color: "#9b92c2", textTransform: "uppercase" }}>{label}</span>
              <span style={{ fontSize: 72, fontWeight: 700, lineHeight: 1, color: "#f5d76e" }}>{value}</span>
            </div>
          ))}
        </div>
      </div>
    ),
    {
      ...size,
      fonts: [
        { name: "Teko", data: teko, style: "normal", weight: 600 },
        { name: "Teko", data: tekoBold, style: "normal", weight: 700 },
      ],
    },
  );
}
