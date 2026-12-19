// Pixel art for the quest, drawn from text so it needs no image files.
// One character per pixel; "." is transparent. Rows shorter than the widest
// row are padded with ".".

import type { Texture } from "../xpm";

const rgba = (hex: number, a = 255) => ((a << 24) | ((hex & 0xff) << 16) | (hex & 0xff00) | ((hex >> 16) & 0xff)) >>> 0;

const PALETTE: Record<string, number> = {
  k: 0x14121c, w: 0xf4f1ea, W: 0xffffff, r: 0xd12a4a, R: 0x8c1530, o: 0xf08a24, y: 0xffc83d, Y: 0xfff1a8,
  g: 0x4fbf5a, G: 0x2c7a36, h: 0x9be36a, p: 0x8a4fd1, P: 0x55288f, l: 0xd8b4ff, b: 0x2f7de1, B: 0x1a3f7a,
  c: 0x9fd8ff, s: 0xb9c2cc, S: 0x6b7480, n: 0x8a5a2b, N: 0x5a3a1a, m: 0xc9906b, M: 0x7a3a1a, t: 0x3b2d4a,
};

export function pixelArt(rows: string[], tint?: (rgb: number) => number): Texture {
  const w = Math.max(...rows.map((r) => r.length)), h = rows.length;
  const px = new Uint32Array(w * h);
  rows.forEach((row, y) => [...row.padEnd(w, ".")].forEach((ch, x) => {
    const c = PALETTE[ch];
    px[y * w + x] = c === undefined ? 0 : rgba(tint ? tint(c) : c);
  }));
  return { w, h, px };
}

// A pale flash for "just got hit": each colour 65% of the way to white.
const flash = (c: number) => {
  const m = (v: number) => Math.round(v + (255 - v) * 0.65);
  return (m(c >> 16) << 16) | (m((c >> 8) & 0xff) << 8) | m(c & 0xff);
};

const GRUNT_A = [
  "................",
  "......GGGG......",
  "....GGggggGG....",
  "...GggggggggG...",
  "..GgggggggggggG.",
  "..GggWkgggWkggG.",
  "..GggWkgggWkggG.",
  "..Ggggggggggggg.",
  "...GggrrrrrggG..",
  "...GggRwRwRggG..",
  "..GGgggggggggGG.",
  ".Gg.GggggggggG.gG",
  ".G..GggggggggG..G",
  "....GggG..GggG..",
  "....GggG..GggG..",
  "...GGGG....GGGG.",
];
const GRUNT_B = [...GRUNT_A.slice(0, 13), "...GggG....GggG.", "..GGGG......GGGG", "................"];

const SPITTER = [
  "................",
  ".....PPPPPP.....",
  "...PPppppppPP...",
  "..PppplllpppP...",
  ".PppplWWWlpppP..",
  ".PpplWWkkWlppP..",
  ".PpplWkkkkWlpP..",
  ".PpplWWkkWlppP..",
  ".PppplWWWlpppP..",
  "..PppplllpppP...",
  "...PPpppppPP....",
  ".....PggggP.....",
  "......gGGg......",
  ".......gg.......",
  "......h..h......",
  "................",
];

const BRUTE = [
  "..w..........w..",
  "..ww........ww..",
  "...wMMMMMMMMw...",
  "..MMmmmmmmmmMM..",
  ".MmmmmmmmmmmmmM.",
  ".MmmyykmmkyymmM.",
  ".MmmmmmmmmmmmmM.",
  ".MmmmMMMMMMmmmM.",
  ".MmmMwRwRwRMmmM.",
  "MMmmmMMMMMMmmmMM",
  "MmMmmmmmmmmmmMmM",
  "MmMmmmmmmmmmmMmM",
  "MM.MmmmmmmmmM.MM",
  "...MmmmMMmmmM...",
  "...MmmM..MmmM...",
  "..MMMM....MMMM..",
];

const SLIME = [
  "................",
  "................",
  "................",
  "................",
  "................",
  "................",
  "......GGGG......",
  "....GGhhggGG....",
  "...GghWhgggGG...",
  "..GghhhgggggG...",
  "..GggggggggggG..",
  "..GGggggggggGG..",
  "...GGGGGGGGGG...",
  "................",
  "................",
  "................",
];

const HEALTH = [
  "................",
  "................",
  "................",
  "................",
  "................",
  "................",
  "..ssssssssssss..",
  "..swwwwrrwwwws..",
  "..swwwwrrwwwws..",
  "..swwrrrrrrwws..",
  "..swwrrrrrrwws..",
  "..swwwwrrwwwws..",
  "..swwwwrrwwwws..",
  "..ssssssssssss..",
  "..SSSSSSSSSSSS..",
  "................",
];

const AMMO = [
  "................",
  "................",
  "................",
  "................",
  "................",
  "................",
  "................",
  "....y..y..y.....",
  "...yYyyYyyYy....",
  "...yyyyyyyyy....",
  "..nnnnnnnnnnnn..",
  "..nNNNNNNNNNNn..",
  "..nNyyNNNNNNNn..",
  "..nNNNNNNNNNNn..",
  "..nnnnnnnnnnnn..",
  "................",
];

const GUN = [
  "................",
  "................",
  "................",
  "................",
  "................",
  "................",
  "................",
  "..SSSSSSSSSSSS..",
  "..SssssssssssSk.",
  "..SSSSSSSSSSSS..",
  ".......SnnS.....",
  "......SnnNS.....",
  ".....SnnNS......",
  ".....SnNNS......",
  "................",
  "................",
];

const SWORD = [
  "................",
  "................",
  ".............ws.",
  "............wsS.",
  "...........wsS..",
  "..........wsS...",
  ".........wsS....",
  "........wsS.....",
  ".......wsS......",
  "...y..wsS.......",
  "....yysS........",
  ".....yy.........",
  "....nNyy........",
  "...nN...y.......",
  "..nN............",
  "................",
];

const SHIELD = [
  "................",
  "................",
  "................",
  "...yyyyyyyyyy...",
  "...ybbbbbbbbby..",
  "...ybbbcbbbbby..",
  "...ybbcybbbbby..",
  "...ybbbyyybbby..",
  "...ybbbbybbbby..",
  "....ybbbbbbby...",
  "....ybbbbbbby...",
  ".....ybbbbby....",
  "......ybbby.....",
  ".......yby......",
  "........y.......",
  "................",
];

export interface QuestArt {
  grunt: Texture[]; spitter: Texture[]; brute: Texture[]; hurt: Record<string, Texture>;
  slime: Texture; health: Texture; ammo: Texture; gun: Texture; sword: Texture; shield: Texture;
  exitLocked: Texture; exitOpen: Texture;
}

// The exit: a 64x64 gate. Locked = red bars; open = a glowing green arch.
function gate(open: boolean): Texture {
  const w = 64, h = 64, px = new Uint32Array(w * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const frame = x < 6 || x > 57 || y < 6;
      const arch = Math.hypot(x - 32, y - 30) > 26 && y < 30;
      let c: number;
      if (frame || arch) c = ((x >> 3) + (y >> 3)) & 1 ? 0x4a4458 : 0x5c566c; // stone
      else if (open) {
        const d = Math.hypot(x - 32, (y - 40) * 0.8) / 30;
        const glow = Math.max(0, 1 - d);
        const g = Math.round(120 + 135 * glow), r = Math.round(40 + 120 * glow * glow);
        c = (r << 16) | (g << 8) | Math.round(90 + 80 * glow);
      } else c = (x - 6) % 10 < 3 ? 0xd12a4a : 0x1a0c14; // bars
      px[y * w + x] = rgba(c);
    }
  return { w, h, px };
}

export function questArt(): QuestArt {
  const grunt = [pixelArt(GRUNT_A), pixelArt(GRUNT_B)];
  const spitter = [pixelArt(SPITTER)];
  const brute = [pixelArt(BRUTE)];
  return {
    grunt, spitter, brute,
    hurt: { grunt: pixelArt(GRUNT_A, flash), spitter: pixelArt(SPITTER, flash), brute: pixelArt(BRUTE, flash) },
    slime: pixelArt(SLIME), health: pixelArt(HEALTH), ammo: pixelArt(AMMO),
    gun: pixelArt(GUN), sword: pixelArt(SWORD), shield: pixelArt(SHIELD),
    exitLocked: gate(false), exitOpen: gate(true),
  };
}

/** Draw a texture onto a 2D canvas, scaled up with crisp pixels. */
export function blit(ctx: CanvasRenderingContext2D, t: Texture, x: number, y: number, scale: number, alpha = 1): void {
  ctx.save();
  ctx.globalAlpha = alpha;
  for (let j = 0; j < t.h; j++)
    for (let i = 0; i < t.w; i++) {
      const c = t.px[j * t.w + i];
      if (!(c >>> 24)) continue;
      ctx.fillStyle = `rgb(${c & 0xff},${(c >> 8) & 0xff},${(c >> 16) & 0xff})`;
      ctx.fillRect(x + i * scale, y + j * scale, scale + 0.5, scale + 0.5);
    }
  ctx.restore();
}
