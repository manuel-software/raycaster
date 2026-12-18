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

export interface Player { x: number; y: number; angle: number }

export interface Ray { angle: number; length: number; face: Face; hitX: number; hitY: number }

export const trim = (a: number) => (a < 0 ? a + 2 * PI : a >= 2 * PI ? a - 2 * PI : a);
const nearestTile = (v: number) => (Math.trunc(v) >> BITS) << BITS;

export function startAngle(dir: "N" | "S" | "E" | "W"): number {
  return { N: (3 * PI) / 2, S: PI / 2, E: 0, W: PI }[dir];
}

export function isWall(map: CubMap, x: number, y: number): boolean {
  const cx = Math.trunc(x) >> BITS;
  const cy = Math.trunc(y) >> BITS;
  return cx >= 0 && cy >= 0 && cx < map.width && cy < map.height && map.grid[cy][cx] === "1";
}

// Step from grid line to grid line until a wall (get_ray_length_to_wall).
function walk(map: CubMap, p: Player, x: number, y: number, ox: number, oy: number, max: number) {
  for (let i = 0; i < max; i++) {
    if (isWall(map, x, y)) return { len: Math.hypot(x - p.x, y - p.y), x, y };
    x += ox;
    y += oy;
  }
  return { len: BIG_LENGTH, x, y };
}

function toHorizontal(map: CubMap, p: Player, a: number) {
  if (Math.abs(Math.sin(a)) < 1e-9) return { len: BIG_LENGTH, x: 0, y: 0 };
  const aTan = -1 / Math.tan(a);
  if (a > PI) { // looking up: the next line is the top of our tile
    const y = nearestTile(p.y) - 0.0001;
    return walk(map, p, (p.y - y) * aTan + p.x, y, SIZE * aTan, -SIZE, map.height);
  }
  const y = nearestTile(p.y) + SIZE;
  return walk(map, p, (p.y - y) * aTan + p.x, y, -SIZE * aTan, SIZE, map.height);
}

function toVertical(map: CubMap, p: Player, a: number) {
  if (Math.abs(Math.cos(a)) < 1e-9) return { len: BIG_LENGTH, x: 0, y: 0 };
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
    return { angle, length: v.len, hitX: v.x, hitY: v.y, face: angle > PI / 2 && angle < (3 * PI) / 2 ? "EA" : "WE" };
  return { angle, length: h.len, hitX: h.x, hitY: h.y, face: angle > PI ? "SO" : "NO" };
}

export interface Frame { rays: Ray[] }

// Fill one 1200x800 frame (draw_line for every column).
export function render(
  out: Uint32Array, map: CubMap, p: Player, tex: Record<Face, Texture>, shade: boolean,
): Frame {
  const ceiling = abgr(map.ceiling);
  const floor = abgr(map.floor);
  const rays: Ray[] = [];
  let angle = trim(p.angle - DR * (WIDTH / 2));
  for (let i = 0; i < WIDTH; i++) {
    const ray = castRay(map, p, angle);
    rays.push(ray);
    const length = ray.length * Math.cos(p.angle - angle); // fish_bowl
    const rayHeight = Math.trunc((SIZE * HEIGHT) / Math.max(length, 1e-6));
    const wallHeight = Math.min(rayHeight, HEIGHT);
    const wallOffset = Math.trunc(HEIGHT2 - wallHeight / 2);
    const t = tex[ray.face];
    const along = ray.face === "EA" || ray.face === "WE" ? ray.hitY : ray.hitX;
    const tx = ((Math.floor(along + 1) % SIZE) + SIZE) % SIZE;
    const texX = Math.floor((tx * t.w) / SIZE);
    const offset = Math.trunc(HEIGHT2 - rayHeight / 2);
    const dim = shade ? Math.max(0.25, Math.min(1, 1 - length / (SIZE * 14))) : 1;
    let j = 0;
    for (; j < wallOffset; j++) out[j * WIDTH + i] = ceiling;
    for (; j < wallOffset + wallHeight && j < HEIGHT; j++) {
      const ty = Math.trunc(((j - offset) * SIZE) / rayHeight);
      const texY = Math.min(t.h - 1, Math.max(0, Math.floor((ty * t.h) / SIZE)));
      const c = t.px[texY * t.w + texX];
      out[j * WIDTH + i] = dim === 1 ? c : darken(c, dim);
    }
    for (; j < HEIGHT; j++) out[j * WIDTH + i] = floor;
    angle = trim(angle + DR);
  }
  return { rays };
}

const abgr = (rgb: number) => (0xff000000 | ((rgb & 0xff) << 16) | (rgb & 0xff00) | ((rgb >> 16) & 0xff)) >>> 0;

function darken(c: number, k: number): number {
  const r = (c & 0xff) * k, g = ((c >> 8) & 0xff) * k, b = ((c >> 16) & 0xff) * k;
  return (0xff000000 | (b << 16) | (g << 8) | r) >>> 0;
}
