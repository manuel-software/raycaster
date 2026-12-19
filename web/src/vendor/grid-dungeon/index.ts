// grid-dungeon: seeded levels for tile games, plus the grid helpers their
// enemies need (breadth-first paths, line of sight). No dependencies.
//
// A level is a grid of one-character cells:
//   "1" wall, "0" floor, "D" closed door (sits in a one-cell doorway),
//   "X" the exit (a wall cell on the far room's edge).
// The outer ring is always wall, so the grid is a closed .cub-style map.

export type Rng = () => number;

/** Small, fast, seeded PRNG (mulberry32). Same seed, same sequence. */
export function rng(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Turn any string into a 32-bit seed (FNV-1a). */
export function seedOf(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return h >>> 0;
}

export interface Cell { x: number; y: number }
export interface Room { x: number; y: number; w: number; h: number }
export interface Spawn extends Cell { kind: string; room: number }

/** What to place. `where`: "start" = the first room, "far" = rooms in the far half, else any room but the first. */
export interface Placement { kind: string; count: number; where?: "start" | "far" | "any" }

export interface DungeonOptions {
  seed: number;
  width: number; // cells, at least 12
  height: number;
  rooms: number; // wanted; fewer if they do not fit
  minRoom?: number; // default 3
  maxRoom?: number; // default 7
  /** Chance that a doorway gets a door (default 0.8). At least one door is always placed. */
  doorChance?: number;
  place?: Placement[];
}

export interface Dungeon {
  width: number;
  height: number;
  grid: string[]; // grid[y][x]
  rooms: Room[];
  start: Cell & { dir: "N" | "S" | "E" | "W" };
  doors: Cell[];
  exit: Cell;
  spawns: Spawn[];
}

const DIRS: [number, number][] = [[1, 0], [-1, 0], [0, 1], [0, -1]];

export function generate(o: DungeonOptions): Dungeon {
  const r = rng(o.seed);
  const W = Math.max(12, o.width), H = Math.max(12, o.height);
  const minR = o.minRoom ?? 3, maxR = Math.max(minR, o.maxRoom ?? 7);
  const g: string[][] = Array.from({ length: H }, () => Array<string>(W).fill("1"));
  const int = (lo: number, hi: number) => lo + Math.floor(r() * (hi - lo + 1));

  // 1. Rooms: random rectangles at least two walls apart, inside the border.
  //    A bad first room can block the rest, so start over a few times and
  //    keep the layout with the most rooms.
  let rooms: Room[] = [];
  for (let attempt = 0; attempt < 12 && rooms.length < o.rooms; attempt++) {
    const got: Room[] = [];
    for (let tries = 0; got.length < o.rooms && tries < o.rooms * 60; tries++) {
      const w = int(minR, maxR), h = int(minR, maxR);
      if (w > W - 4 || h > H - 4) continue;
      const room = { x: int(2, W - w - 2), y: int(2, H - h - 2), w, h };
      if (got.some((q) => room.x < q.x + q.w + 2 && q.x < room.x + room.w + 2 && room.y < q.y + q.h + 2 && q.y < room.y + room.h + 2)) continue;
      got.push(room);
    }
    if (got.length > rooms.length) rooms = got;
  }
  if (rooms.length < 2) throw new Error("grid-dungeon: no room for two rooms; make the grid bigger");
  for (const q of rooms) for (let y = q.y; y < q.y + q.h; y++) for (let x = q.x; x < q.x + q.w; x++) g[y][x] = "0";

  // 2. Corridors: join each room to the nearest earlier one (a tree), L-shaped.
  const mid = (q: Room) => ({ x: q.x + (q.w >> 1), y: q.y + (q.h >> 1) });
  for (let i = 1; i < rooms.length; i++) {
    const a = mid(rooms[i]);
    let best = 0, bd = Infinity;
    for (let j = 0; j < i; j++) { const b = mid(rooms[j]); const d = Math.abs(a.x - b.x) + Math.abs(a.y - b.y); if (d < bd) { bd = d; best = j; } }
    const b = mid(rooms[best]);
    const hFirst = r() < 0.5;
    const cx = hFirst ? b.x : a.x, cy = hFirst ? a.y : b.y;
    for (let x = Math.min(a.x, b.x); x <= Math.max(a.x, b.x); x++) g[cy][x] = "0";
    for (let y = Math.min(a.y, b.y); y <= Math.max(a.y, b.y); y++) g[y][cx] = "0";
  }

  // 3. Doors: a corridor cell just outside a room, walled on both sides.
  const inRoom = (x: number, y: number) => rooms.findIndex((q) => x >= q.x && x < q.x + q.w && y >= q.y && y < q.y + q.h);
  const doorway = (x: number, y: number) =>
    g[y][x] === "0" && inRoom(x, y) < 0 &&
    ((g[y][x - 1] === "1" && g[y][x + 1] === "1" && g[y - 1][x] !== "1" && g[y + 1][x] !== "1") ||
     (g[y - 1][x] === "1" && g[y + 1][x] === "1" && g[y][x - 1] !== "1" && g[y][x + 1] !== "1"));
  const candidates: Cell[] = [];
  for (const q of rooms) {
    for (let x = q.x; x < q.x + q.w; x++) for (const y of [q.y - 1, q.y + q.h]) if (doorway(x, y)) candidates.push({ x, y });
    for (let y = q.y; y < q.y + q.h; y++) for (const x of [q.x - 1, q.x + q.w]) if (doorway(x, y)) candidates.push({ x, y });
  }
  const doors: Cell[] = [];
  const chance = o.doorChance ?? 0.8;
  for (const c of candidates) {
    if (g[c.y][c.x] !== "0" || DIRS.some(([dx, dy]) => g[c.y + dy][c.x + dx] === "D")) continue;
    if (r() < chance) { g[c.y][c.x] = "D"; doors.push(c); }
  }
  if (!doors.length && candidates.length) { const c = candidates[0]; g[c.y][c.x] = "D"; doors.push(c); }

  // 4. Start in the first room; the exit goes on the edge of the room farthest
  //    away (doors count as passable: they open).
  const s = mid(rooms[0]);
  const dist = distances(g.map((row) => row.join("")), (c) => c !== "1", s);
  const far = rooms.map((q, i) => ({ i, d: dist[mid(q).y * W + mid(q).x] })).sort((a, b) => b.d - a.d);
  let exit: Cell | undefined;
  for (const { i } of far) {
    const q = rooms[i];
    const edge: Cell[] = [];
    for (let x = q.x + 1; x < q.x + q.w - 1; x++) edge.push({ x, y: q.y - 1 }, { x, y: q.y + q.h });
    for (let y = q.y + 1; y < q.y + q.h - 1; y++) edge.push({ x: q.x - 1, y }, { x: q.x + q.w, y });
    const ok = edge.filter((c) => g[c.y][c.x] === "1" && DIRS.filter(([dx, dy]) => g[c.y + dy]?.[c.x + dx] === "0").length === 1);
    if (ok.length) { exit = ok[Math.floor(r() * ok.length)]; break; }
  }
  if (!exit) throw new Error("grid-dungeon: no wall for the exit");
  g[exit.y][exit.x] = "X";

  // 5. Spawns on free room cells (not the start cell, not next to a door).
  const used = new Set([`${s.x},${s.y}`]);
  const farRooms = far.slice(0, Math.max(1, Math.ceil(far.length / 2))).map((f) => f.i).filter((i) => i !== 0);
  const spawns: Spawn[] = [];
  for (const p of o.place ?? []) {
    const pool = p.where === "start" ? [0] : p.where === "far" && farRooms.length ? farRooms : rooms.map((_, i) => i).filter((i) => i !== 0);
    for (let n = 0; n < p.count; n++) {
      for (let tries = 0; tries < 40; tries++) {
        const ri = pool[Math.floor(r() * pool.length)], q = rooms[ri];
        const x = int(q.x, q.x + q.w - 1), y = int(q.y, q.y + q.h - 1);
        if (used.has(`${x},${y}`) || DIRS.some(([dx, dy]) => "DX".includes(g[y + dy][x + dx]))) continue;
        used.add(`${x},${y}`);
        spawns.push({ kind: p.kind, x, y, room: ri });
        break;
      }
    }
  }

  // Face the most open direction from the start cell.
  const run = ([dx, dy]: [number, number]) => { let n = 0; while (g[s.y + dy * (n + 1)][s.x + dx * (n + 1)] === "0") n++; return n; };
  const dir = (["E", "W", "S", "N"] as const)[DIRS.map(run).reduce((bi, v, i, a) => (v > a[bi] ? i : bi), 0)];
  return { width: W, height: H, grid: g.map((row) => row.join("")), rooms, start: { ...s, dir }, doors, exit, spawns };
}

/** Steps from `from` to every cell (-1 = unreachable), moving in 4 directions. */
export function distances(grid: string[], passable: (c: string) => boolean, from: Cell): Int32Array {
  const H = grid.length, W = grid[0].length;
  const d = new Int32Array(W * H).fill(-1);
  const queue = [from.y * W + from.x];
  d[queue[0]] = 0;
  for (let h = 0; h < queue.length; h++) {
    const i = queue[h], x = i % W, y = (i / W) | 0;
    for (const [dx, dy] of DIRS) {
      const nx = x + dx, ny = y + dy, j = ny * W + nx;
      if (nx < 0 || ny < 0 || nx >= W || ny >= H || d[j] >= 0 || !passable(grid[ny][nx])) continue;
      d[j] = d[i] + 1;
      queue.push(j);
    }
  }
  return d;
}

/** The neighbour of `from` one step closer to `to`, or null if there is no path. */
export function nextStep(grid: string[], passable: (c: string) => boolean, from: Cell, to: Cell): Cell | null {
  const W = grid[0].length;
  const d = distances(grid, passable, to);
  const here = d[from.y * W + from.x];
  if (here <= 0) return null;
  for (const [dx, dy] of DIRS) {
    const x = from.x + dx, y = from.y + dy;
    if (d[y * W + x] === here - 1) return { x, y };
  }
  return null;
}

/** True if nothing blocks the straight line between two points given in cells (fractions allowed). */
export function lineOfSight(grid: string[], blocks: (c: string) => boolean, ax: number, ay: number, bx: number, by: number): boolean {
  const steps = Math.ceil(Math.hypot(bx - ax, by - ay) * 4);
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const c = grid[Math.floor(ay + (by - ay) * t)]?.[Math.floor(ax + (bx - ax) * t)];
    if (c === undefined || blocks(c)) return false;
  }
  return true;
}
