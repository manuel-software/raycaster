// .cub parser and validator, following the C rules in src/:
// - NO/SO/WE/EA texture paths, F/C "r,g,b" colours, in any order
// - then the map: 1 wall, 0 floor, N/S/E/W the player, space = outside
// - a tab counts as 4 spaces (elements_convert_tab)
// - every walkable cell needs 8 neighbours that exist and are not space
//   (is_map_closed), and there is exactly one player.
// Bonus maps (raycaster_bonus) may also use D (a closed door) and 2 (a sprite,
// collected as an orb in the browser game). Doors and sprites need the
// same closed surroundings as floor.

export type Face = "NO" | "SO" | "WE" | "EA";
export const FACES: Face[] = ["NO", "SO", "WE", "EA"];

export interface CubMap {
  textures: Record<Face, string>;
  floor: number; // 0xRRGGBB
  ceiling: number;
  width: number;
  height: number;
  grid: string[]; // grid[y][x], padded with spaces to width
  start: { x: number; y: number; dir: "N" | "S" | "E" | "W" };
  sprites: { x: number; y: number }[]; // cells that held a 2 (now floor)
  bonus: boolean; // uses D or 2
}

export class CubError extends Error {}

function color(value: string, id: string): number {
  const parts = value.split(",").map((s) => s.trim());
  if (parts.length !== 3 || parts.some((p) => !/^\d{1,3}$/.test(p) || Number(p) > 255))
    throw new CubError(`${id} must be three numbers from 0 to 255, like 220,100,0`);
  const [r, g, b] = parts.map(Number);
  return (r << 16) | (g << 8) | b;
}

export function parseCub(text: string): CubMap {
  const lines = text.replace(/\r/g, "").split("\n");
  const textures: Partial<Record<Face, string>> = {};
  let floor: number | undefined;
  let ceiling: number | undefined;
  let i = 0;
  for (; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;
    const m = /^(NO|SO|WE|EA|F|C)\s+(.+)$/.exec(line);
    if (!m) break; // first non-element line starts the map
    const [, id, value] = m;
    if (id === "F" || id === "C") {
      if ((id === "F" ? floor : ceiling) !== undefined) throw new CubError(`${id} is set twice`);
      if (id === "F") floor = color(value, id); else ceiling = color(value, id);
    } else {
      if (textures[id as Face]) throw new CubError(`${id} is set twice`);
      textures[id as Face] = value.trim();
    }
  }
  for (const f of FACES) if (!textures[f]) throw new CubError(`missing ${f} texture`);
  if (floor === undefined) throw new CubError("missing F (floor colour)");
  if (ceiling === undefined) throw new CubError("missing C (ceiling colour)");

  const raw = lines.slice(i).map((l) => l.replace(/\t/g, "    "));
  while (raw.length && !raw[raw.length - 1].trim()) raw.pop();
  if (!raw.length) throw new CubError("no map");
  if (raw.some((l) => !l.trim())) throw new CubError("empty line inside the map");
  const bad = raw.join("").match(/[^ 01NSEWD2]/);
  if (bad) throw new CubError(`unexpected character '${bad[0]}' in the map`);

  const width = Math.max(...raw.map((l) => l.length));
  const grid = raw.map((l) => l.padEnd(width, " "));
  const height = grid.length;

  const players: CubMap["start"][] = [];
  grid.forEach((row, y) => [...row].forEach((c, x) => {
    if ("NSEW".includes(c)) players.push({ x, y, dir: c as "N" });
  }));
  if (players.length !== 1) throw new CubError(`the map needs exactly one player, found ${players.length}`);

  const at = (x: number, y: number) => (y >= 0 && y < height && x >= 0 && x < width ? grid[y][x] : " ");
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const c = grid[y][x];
      if (c === "1" || c === " ") continue;
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++)
          if ((dx || dy) && at(x + dx, y + dy) === " ")
            throw new CubError(`the map is not closed around row ${y + 1}, column ${x + 1}`);
    }

  const start = players[0];
  grid[start.y] = grid[start.y].slice(0, start.x) + "0" + grid[start.y].slice(start.x + 1);
  const sprites: CubMap["sprites"] = [];
  grid.forEach((row, y) => [...row].forEach((c, x) => { if (c === "2") sprites.push({ x, y }); }));
  for (let y = 0; y < height; y++) grid[y] = grid[y].replace(/2/g, "0");
  const bonus = sprites.length > 0 || grid.some((r) => r.includes("D"));
  return { textures: textures as Record<Face, string>, floor, ceiling, width, height, grid, start, sprites, bonus };
}
