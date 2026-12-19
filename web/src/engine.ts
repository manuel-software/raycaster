// The raycaster, ported from src/raycast.c, src/raycast_1.c, src/draw.c and
// src/draw_1.c. Same constants, same grid walk, same face and texture rules,
// so a frame here matches the C build pixel for pixel in layout.

import type { CubMap, Face } from "./cub";
import type { Texture } from "./xpm";

export const WIDTH = 1200;
export const HEIGHT = 800;
const HEIGHT2 = HEIGHT / 2;
export const SIZE = 64; // one map tile, in world units (BITS = 6)
const BITS = 6;
const PI = Math.PI;
export const DR = 0.00087266666; // angle between two rays: 1,200 rays ≈ 60° FOV
const BIG_LENGTH = 1_000_000;

export interface Player { x: number; y: number; angle: number; z?: number } // z: camera lift (jumping), world units

export interface Ray { angle: number; length: number; face: Face; hitX: number; hitY: number; door: boolean; cell: string }

// Bonus: a closed door (D) blocks like a wall and draws the door texture.
// An open door (O) is floor. Sprites are billboards clipped by `zbuf`.
// Game sprites may carry their own texture, a size (1 = a full tile, standing
// on the floor) and a lift above the floor in world units.
export interface Sprite { x: number; y: number; tex?: Texture; scale?: number; lift?: number }
export interface Bonus { door: Texture; sprite: Texture; sprites: Sprite[]; cells?: Record<string, Texture> }

export const trim = (a: number) => (a < 0 ? a + 2 * PI : a >= 2 * PI ? a - 2 * PI : a);
const nearestTile = (v: number) => (Math.trunc(v) >> BITS) << BITS;

export function startAngle(dir: "N" | "S" | "E" | "W"): number {
  return { N: (3 * PI) / 2, S: PI / 2, E: 0, W: PI }[dir];
}

export function cellAt(map: CubMap, x: number, y: number): string {
  const cx = Math.trunc(x) >> BITS;
  const cy = Math.trunc(y) >> BITS;
  return cx >= 0 && cy >= 0 && cx < map.width && cy < map.height ? map.grid[cy][cx] : " ";
}

export function isWall(map: CubMap, x: number, y: number): boolean {
  const c = cellAt(map, x, y);
  return c === "1" || c === "D" || c === "X"; // X: the game's exit
}

// Step from grid line to grid line until a wall (get_ray_length_to_wall).
function walk(map: CubMap, p: Player, x: number, y: number, ox: number, oy: number, max: number) {
  for (let i = 0; i < max; i++) {
    if (isWall(map, x, y)) { const cell = cellAt(map, x, y); return { len: Math.hypot(x - p.x, y - p.y), x, y, door: cell === "D", cell }; }
    x += ox;
    y += oy;
  }
  return { len: BIG_LENGTH, x, y, door: false, cell: "1" };
}

function toHorizontal(map: CubMap, p: Player, a: number) {
  if (Math.abs(Math.sin(a)) < 1e-9) return { len: BIG_LENGTH, x: 0, y: 0, door: false, cell: "1" };
  const aTan = -1 / Math.tan(a);
  if (a > PI) { // looking up: the next line is the top of our tile
    const y = nearestTile(p.y) - 0.0001;
    return walk(map, p, (p.y - y) * aTan + p.x, y, SIZE * aTan, -SIZE, map.height);
  }
  const y = nearestTile(p.y) + SIZE;
  return walk(map, p, (p.y - y) * aTan + p.x, y, -SIZE * aTan, SIZE, map.height);
}

function toVertical(map: CubMap, p: Player, a: number) {
  if (Math.abs(Math.cos(a)) < 1e-9) return { len: BIG_LENGTH, x: 0, y: 0, door: false, cell: "1" };
  const nTan = -Math.tan(a);
  if (a > PI / 2 && a < (3 * PI) / 2) { // looking left
    const x = nearestTile(p.x) - 0.0001;
    return walk(map, p, x, (p.x - x) * nTan + p.y, -SIZE, SIZE * nTan, map.width);
  }
  const x = nearestTile(p.x) + SIZE;
  return walk(map, p, x, (p.x - x) * nTan + p.y, SIZE, -SIZE * nTan, map.width);
}

export function castRay(map: CubMap, p: Player, angle: number): Ray {
  const h = toHorizontal(map, p, angle);
  const v = toVertical(map, p, angle);
  if (v.len < h.len) // a vertical grid line: an east or west face (get_ray_wall)
    return { angle, length: v.len, hitX: v.x, hitY: v.y, door: v.door, cell: v.cell, face: angle > PI / 2 && angle < (3 * PI) / 2 ? "EA" : "WE" };
  return { angle, length: h.len, hitX: h.x, hitY: h.y, door: h.door, cell: h.cell, face: angle > PI ? "SO" : "NO" };
}

export interface Frame { rays: Ray[]; zbuf: Float64Array }

// Fill one 1200x800 frame (draw_line for every column).
export function render(
  out: Uint32Array, map: CubMap, p: Player, tex: Record<Face, Texture>, shade: boolean, bonus?: Bonus,
): Frame {
  const zbuf = new Float64Array(WIDTH);
  const z = p.z ?? 0;
  const ceiling = abgr(map.ceiling);
  const floor = abgr(map.floor);
  const rays: Ray[] = [];
  let angle = trim(p.angle - DR * (WIDTH / 2));
  for (let i = 0; i < WIDTH; i++) {
    const ray = castRay(map, p, angle);
    rays.push(ray);
    const length = ray.length * Math.cos(p.angle - angle); // fish_bowl
    zbuf[i] = length;
    const rayHeight = Math.trunc((SIZE * HEIGHT) / Math.max(length, 1e-6));
    // A raised camera (z > 0) moves the whole wall down the screen. With z = 0
    // this is the C build's wall_offset and wall_height exactly.
    const offset = Math.trunc(HEIGHT2 - rayHeight / 2 + (z * HEIGHT) / Math.max(length, 1e-6));
    const wallOffset = Math.max(0, offset);
    const wallEnd = Math.min(HEIGHT, offset + rayHeight);
    const t = bonus?.cells?.[ray.cell] ?? (ray.door && bonus ? bonus.door : tex[ray.face]);
    const along = ray.face === "EA" || ray.face === "WE" ? ray.hitY : ray.hitX;
    const tx = ((Math.floor(along + 1) % SIZE) + SIZE) % SIZE;
    const texX = Math.floor((tx * t.w) / SIZE);
    const dim = shade ? Math.max(0.25, Math.min(1, 1 - length / (SIZE * 14))) : 1;
    let j = 0;
    for (; j < wallOffset; j++) out[j * WIDTH + i] = ceiling;
    for (; j < wallEnd; j++) {
      const ty = Math.trunc(((j - offset) * SIZE) / rayHeight);
      const texY = Math.min(t.h - 1, Math.max(0, Math.floor((ty * t.h) / SIZE)));
      const c = t.px[texY * t.w + texX];
      out[j * WIDTH + i] = dim === 1 ? c : darken(c, dim);
    }
    for (; j < HEIGHT; j++) out[j * WIDTH + i] = floor;
    angle = trim(angle + DR);
  }
  if (bonus) drawSprites(out, p, bonus, zbuf, shade, z);
  return { rays, zbuf };
}

const KEY = 0xff00ff; // magenta = transparent, as in the C build (KEY_COLOR)

// Billboards, far to near, one screen column at a time; a column is skipped
// where the wall in front of it is nearer (sprite_columns in src/bonus/).
function drawSprites(out: Uint32Array, p: Player, b: Bonus, zbuf: Float64Array, shade: boolean, z: number): void {
  const seen = b.sprites
    .map((s) => ({ s, dx: s.x - p.x, dy: s.y - p.y }))
    .map(({ s, dx, dy }) => {
      let diff = Math.atan2(dy, dx) - p.angle;
      while (diff > PI) diff -= 2 * PI;
      while (diff < -PI) diff += 2 * PI;
      return { s, diff, perp: Math.hypot(dx, dy) * Math.cos(diff) };
    })
    .filter((s) => s.perp > 4 && Math.abs(s.diff) < 0.9)
    .sort((a, b2) => b2.perp - a.perp);
  for (const { s: sp, ...s } of seen) {
    const t = sp.tex ?? b.sprite;
    const k = sp.scale ?? 1;
    const f = HEIGHT / s.perp; // pixels per world unit at this depth
    const size = Math.trunc(SIZE * k * f);
    const cx = Math.trunc(WIDTH / 2 + s.diff / DR);
    // Stands on the floor: a full-size sprite fills floor to ceiling, as in the C build.
    const floorY = HEIGHT2 + (SIZE / 2 + z - (sp.lift ?? 0)) * f;
    const left = cx - (size >> 1), top = Math.trunc(floorY - size);
    const dim = shade ? Math.max(0.25, Math.min(1, 1 - s.perp / (SIZE * 14))) : 1;
    for (let col = Math.max(0, left); col < Math.min(WIDTH, left + size); col++) {
      if (s.perp >= zbuf[col]) continue;
      const tx = Math.trunc(((col - left) * t.w) / size);
      for (let row = Math.max(0, top); row < Math.min(HEIGHT, top + size); row++) {
        const c = t.px[Math.trunc(((row - top) * t.h) / size) * t.w + tx];
        if ((c & 0xffffff) === KEY || (c >>> 24) === 0) continue;
        out[row * WIDTH + col] = dim === 1 ? c : darken(c, dim);
      }
    }
  }
}

const abgr = (rgb: number) => (0xff000000 | ((rgb & 0xff) << 16) | (rgb & 0xff00) | ((rgb >> 16) & 0xff)) >>> 0;

function darken(c: number, k: number): number {
  const r = (c & 0xff) * k, g = ((c >> 8) & 0xff) * k, b = ((c >> 16) & 0xff) * k;
  return (0xff000000 | (b << 16) | (g << 8) | r) >>> 0;
}
