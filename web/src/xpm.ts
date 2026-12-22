// Minimal XPM reader for the textures the raycaster ships: returns RGBA pixels as
// 0xAABBGGRR words (little-endian ImageData order).

export interface Texture { w: number; h: number; px: Uint32Array }

// The X11 names our XPMs use. grayN is N% of 255, as X11 defines it.
function namedColor(name: string): number | null {
  const n = name.toLowerCase();
  if (n === "none") return 0;
  if (n === "black") return rgb(0, 0, 0);
  if (n === "white") return rgb(255, 255, 255);
  if (n === "gainsboro") return rgb(220, 220, 220);
  const g = /^gr[ae]y(\d{1,3})$/.exec(n);
  if (g) { const v = Math.round((Number(g[1]) * 255) / 100); return rgb(v, v, v); }
  return null;
}

const rgb = (r: number, g: number, b: number) => ((0xff << 24) | (b << 16) | (g << 8) | r) >>> 0;

function parseColor(spec: string): number {
  if (spec.startsWith("#")) {
    const h = spec.slice(1);
    const step = h.length / 3; // #RGB, #RRGGBB or #RRRRGGGGBBBB
    const ch = (i: number) => parseInt(h.slice(i * step, i * step + 2).padEnd(2, h[i * step]), 16);
    return rgb(ch(0), ch(1), ch(2));
  }
  return namedColor(spec) ?? rgb(255, 0, 255); // magenta marks unknown names
}

export function parseXpm(text: string): Texture {
  const strings = [...text.matchAll(/"((?:[^"\\]|\\.)*)"/g)].map((m) => m[1]);
  const [w, h, ncolors, cpp] = strings[0].trim().split(/\s+/).map(Number);
  if (!(w > 0 && h > 0 && ncolors > 0 && cpp > 0)) throw new Error("bad XPM header");
  const palette = new Map<string, number>();
  for (let i = 1; i <= ncolors; i++) {
    const line = strings[i];
    const key = line.slice(0, cpp);
    const m = /\bc\s+(\S+)/.exec(line.slice(cpp));
    palette.set(key, m ? parseColor(m[1]) : 0);
  }
  const px = new Uint32Array(w * h);
  for (let y = 0; y < h; y++) {
    const row = strings[1 + ncolors + y] ?? "";
    for (let x = 0; x < w; x++) px[y * w + x] = palette.get(row.slice(x * cpp, x * cpp + cpp)) ?? 0;
  }
  return { w, h, px };
}
