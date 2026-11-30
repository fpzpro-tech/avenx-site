/**
 * Avatar AVENX généré dans le navigateur à partir d'une photo : la photo ne quitte pas l'appareil
 * tant que l'athlète n'a pas choisi de l'enregistrer.
 * Style maison : aplats peints, encrage des contours, dégradé nuit violette vers or, halo de rang.
 */

const SIZE = 512;

/** Charge un fichier image et le recadre en carré centré (SIZE × SIZE). */
export async function squareCanvas(file: File): Promise<HTMLCanvasElement> {
  const bmp = await createImageBitmap(file);
  const side = Math.min(bmp.width, bmp.height);
  const sx = (bmp.width - side) / 2;
  // Légèrement vers le haut : les visages sont souvent dans le tiers supérieur.
  const sy = Math.max(0, (bmp.height - side) / 2 - (bmp.height > bmp.width ? side * 0.12 : 0));
  const c = document.createElement("canvas");
  c.width = c.height = SIZE;
  const ctx = c.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bmp, sx, sy, side, side, 0, 0, SIZE, SIZE);
  bmp.close?.();
  return c;
}

function boxBlur(src: Float32Array, w: number, h: number, ch: number, r: number) {
  const tmp = new Float32Array(src.length);
  const out = new Float32Array(src.length);
  const k = 2 * r + 1;
  for (let y = 0; y < h; y++)
    for (let c = 0; c < ch; c++) {
      let acc = 0;
      for (let x = -r; x <= r; x++) acc += src[(y * w + Math.min(w - 1, Math.max(0, x))) * ch + c];
      for (let x = 0; x < w; x++) {
        tmp[(y * w + x) * ch + c] = acc / k;
        acc += src[(y * w + Math.min(w - 1, x + r + 1)) * ch + c] - src[(y * w + Math.max(0, x - r)) * ch + c];
      }
    }
  for (let x = 0; x < w; x++)
    for (let c = 0; c < ch; c++) {
      let acc = 0;
      for (let y = -r; y <= r; y++) acc += tmp[(Math.min(h - 1, Math.max(0, y)) * w + x) * ch + c];
      for (let y = 0; y < h; y++) {
        out[(y * w + x) * ch + c] = acc / k;
        acc += tmp[(Math.min(h - 1, y + r + 1) * w + x) * ch + c] - tmp[(Math.max(0, y - r) * w + x) * ch + c];
      }
    }
  return out;
}

// Nuit profonde → violet → violet électrique → or → lumière.
const PALETTE: [number, number, number][] = [
  [10, 6, 22],
  [38, 18, 84],
  [102, 58, 232],
  [214, 160, 66],
  [255, 241, 210],
];

function gradientMap(t: number): [number, number, number] {
  const x = Math.max(0, Math.min(0.9999, t)) * (PALETTE.length - 1);
  const i = Math.floor(x);
  const f = x - i;
  const a = PALETTE[i];
  const b = PALETTE[i + 1];
  return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
}

/** Transforme la photo carrée en avatar AVENX. */
export function stylize(photo: HTMLCanvasElement, rankColor = "#9d6bff"): HTMLCanvasElement {
  const w = photo.width;
  const h = photo.height;
  const data = photo.getContext("2d")!.getImageData(0, 0, w, h).data;
  const rgb = new Float32Array(w * h * 3);
  for (let i = 0, j = 0; i < data.length; i += 4, j += 3) {
    rgb[j] = data[i];
    rgb[j + 1] = data[i + 1];
    rgb[j + 2] = data[i + 2];
  }
  // Aplats « peints » : deux flous successifs.
  const soft = boxBlur(boxBlur(rgb, w, h, 3, 3), w, h, 3, 2);

  // Luminance et contraste automatique (percentiles 2 % – 98 %).
  const lum = new Float32Array(w * h);
  for (let p = 0; p < w * h; p++) lum[p] = (0.299 * soft[p * 3] + 0.587 * soft[p * 3 + 1] + 0.114 * soft[p * 3 + 2]) / 255;
  const sorted = Float32Array.from(lum).sort();
  const lo = sorted[Math.floor(sorted.length * 0.02)];
  const hi = sorted[Math.floor(sorted.length * 0.98)];
  const span = Math.max(0.05, hi - lo);

  // Contours (Sobel sur la luminance légèrement floutée).
  const L = boxBlur(lum, w, h, 1, 1);
  const edge = new Float32Array(w * h);
  for (let y = 1; y < h - 1; y++)
    for (let x = 1; x < w - 1; x++) {
      const p = y * w + x;
      const gx = -L[p - w - 1] - 2 * L[p - 1] - L[p + w - 1] + L[p - w + 1] + 2 * L[p + 1] + L[p + w + 1];
      const gy = -L[p - w - 1] - 2 * L[p - w] - L[p - w + 1] + L[p + w - 1] + 2 * L[p + w] + L[p + w + 1];
      edge[p] = Math.sqrt(gx * gx + gy * gy);
    }

  const out = document.createElement("canvas");
  out.width = w;
  out.height = h;
  const octx = out.getContext("2d")!;
  const img = octx.createImageData(w, h);
  const LEVELS = 6;
  for (let p = 0; p < w * h; p++) {
    const t = Math.max(0, Math.min(1, (lum[p] - lo) / span));
    const q = Math.round(t * (LEVELS - 1)) / (LEVELS - 1);
    const [gr, gg, gb] = gradientMap(q);
    // Garde un peu de la couleur d'origine (peau, vêtements) pour rester reconnaissable.
    const mix = 0.28;
    let r = gr * (1 - mix) + soft[p * 3] * mix;
    let g = gg * (1 - mix) + soft[p * 3 + 1] * mix;
    let b = gb * (1 - mix) + soft[p * 3 + 2] * mix;
    // Encrage.
    const e = Math.min(1, Math.max(0, (edge[p] - 0.18) * 3.2));
    r = r * (1 - e) + 7 * e;
    g = g * (1 - e) + 4 * e;
    b = b * (1 - e) + 15 * e;
    img.data[p * 4] = r;
    img.data[p * 4 + 1] = g;
    img.data[p * 4 + 2] = b;
    img.data[p * 4 + 3] = 255;
  }
  octx.putImageData(img, 0, 0);

  // Trame diagonale discrète + halo de rang + vignette.
  octx.globalCompositeOperation = "soft-light";
  octx.strokeStyle = "rgba(255,255,255,0.12)";
  octx.lineWidth = 1;
  for (let d = -h; d < w; d += 6) {
    octx.beginPath();
    octx.moveTo(d, h);
    octx.lineTo(d + h, 0);
    octx.stroke();
  }
  octx.globalCompositeOperation = "screen";
  const halo = octx.createRadialGradient(w * 0.5, h * 0.95, w * 0.05, w * 0.5, h * 0.95, w * 0.75);
  halo.addColorStop(0, `${rankColor}55`);
  halo.addColorStop(1, "transparent");
  octx.fillStyle = halo;
  octx.fillRect(0, 0, w, h);
  octx.globalCompositeOperation = "multiply";
  const vig = octx.createRadialGradient(w / 2, h * 0.45, w * 0.32, w / 2, h / 2, w * 0.75);
  vig.addColorStop(0, "rgba(255,255,255,1)");
  vig.addColorStop(1, "rgba(60,40,110,1)");
  octx.fillStyle = vig;
  octx.fillRect(0, 0, w, h);
  octx.globalCompositeOperation = "source-over";
  return out;
}

export const toBlob = (c: HTMLCanvasElement, type: "image/jpeg" | "image/png" | "image/webp", q = 0.9) =>
  new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("blob"))), type, q));
