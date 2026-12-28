// Quest mode: generated levels. Open every door, then reach the exit.
// Each level is bigger, with more and tougher enemies. Enemies chase (by
// sight, then by path), hit in melee or spit slime that rolls along the
// floor: jump over it or dodge through it. Pick up a sword, a gun, ammo,
// shields (armour) and health packs. Progress and best times stay in the
// browser (localStorage).

import type { CubMap } from "../cub";
import { SIZE, trim, type Player, type Sprite } from "../engine";
import type { Texture } from "../xpm";
import { generate, lineOfSight, nextStep, seedOf, type Dungeon, type Placement } from "../vendor/grid-dungeon/index";
import { blit, questArt, type QuestArt } from "./art";

export type Weapon = "fists" | "sword" | "gun";
export type EnemyKind = "grunt" | "spitter" | "brute";
export type ItemKind = "health" | "ammo" | "gun" | "sword" | "shield";

export const WEAPONS: Record<Weapon, { dmg: number; reach: number; arc: number; cd: number }> = {
  fists: { dmg: 12, reach: 50, arc: 0.5, cd: 0.35 },
  sword: { dmg: 36, reach: 88, arc: 0.65, cd: 0.45 },
  gun: { dmg: 30, reach: 64 * 14, arc: 0, cd: 0.28 },
};

const KINDS: Record<EnemyKind, { hp: number; speed: number; dmg: number; reach: number; cd: number; scale: number; lift: number }> = {
  grunt: { hp: 40, speed: 95, dmg: 9, reach: 46, cd: 0.9, scale: 0.75, lift: 0 },
  spitter: { hp: 30, speed: 70, dmg: 12, reach: 64 * 7, cd: 1.8, scale: 0.6, lift: 14 },
  brute: { hp: 130, speed: 62, dmg: 22, reach: 58, cd: 1.4, scale: 1, lift: 0 },
};

const MAX_HP = 100, MAX_ARMOR = 50;
const JUMP_V = 270, GRAVITY = 950, OVER_SLIME = 12; // z above this clears slime
const DASH_SPEED = 540, DASH_TIME = 0.16, DODGE_SAFE = 0.32, DODGE_CD = 0.8;
const WINDUP = 0.32; // melee enemies telegraph: dodge or back off in time
const ENEMY_R = 14, PICKUP_R = 30, SIGHT = 64 * 8;

export interface Enemy {
  kind: EnemyKind; x: number; y: number; hp: number; max: number;
  speed: number; dmg: number; cool: number; windup: number; hurt: number;
  aggro: boolean; target: { x: number; y: number } | null; repath: number; phase: number;
}
interface Shot { x: number; y: number; vx: number; vy: number; ttl: number }
interface Item { kind: ItemKind; x: number; y: number }
export interface Inventory { hp: number; armor: number; weapons: Weapon[]; weapon: Weapon; ammo: number }

export interface Plan {
  level: number; width: number; height: number; rooms: number; doorChance: number;
  place: Placement[]; hpMul: number; dmgMul: number; speedMul: number;
}

/** How a level scales with its number (1, 2, 3, ...). */
export function plan(level: number, inv?: Inventory): Plan {
  const n = Math.max(1, Math.floor(level));
  const has = (w: Weapon) => inv?.weapons.includes(w) ?? false;
  const place: Placement[] = [
    { kind: "grunt", count: Math.min(1 + n, 10) },
    { kind: "spitter", count: n >= 2 ? Math.min(n - 1, 6) : 0 },
    { kind: "brute", count: n >= 4 ? Math.min(Math.floor((n - 2) / 2), 4) : 0 },
    { kind: "health", count: Math.max(1, 3 - Math.floor(n / 4)) },
    { kind: "ammo", count: 1 + Math.floor(n / 2) },
    { kind: "shield", count: n % 2 ? 1 : 0 },
    { kind: "sword", count: has("sword") ? 0 : 1, where: "start" },
    { kind: "gun", count: has("gun") ? 0 : 1, where: "far" },
  ];
  return {
    level: n, width: 14 + 2 * Math.min(n, 12), height: 14 + 2 * Math.min(n, 12),
    rooms: Math.min(4 + n, 14), doorChance: Math.min(0.95, 0.6 + 0.05 * n), place,
    hpMul: 1 + 0.12 * (n - 1), dmgMul: 1 + 0.1 * (n - 1), speedMul: Math.min(1.5, 1 + 0.04 * (n - 1)),
  };
}

export function buildLevel(p: Plan): Dungeon {
  return generate({ seed: seedOf(`raycaster-quest-${p.level}`), width: p.width, height: p.height, rooms: p.rooms, doorChance: p.doorChance, place: p.place });
}

// Each level gets its own sky and floor.
const THEMES: [number, number][] = [
  [0x87ceeb, 0xcaa472], [0x2b2d55, 0x5b4a3a], [0xf2a65a, 0x6b4f3a], [0x1b3b36, 0x4d5b3a],
  [0x3a1f3d, 0x2e2a2a], [0xbfd7e0, 0x7c8b8f], [0x120f1f, 0x3b2f52],
];

const SAVE_KEY = "raycaster-quest";
export interface Save { unlocked: number; best: Record<string, number>; deepest: number }
export function loadSave(): Save {
  try {
    const s = JSON.parse(localStorage.getItem(SAVE_KEY) ?? "{}");
    return { unlocked: Math.max(1, Number(s.unlocked) || 1), best: s.best ?? {}, deepest: Number(s.deepest) || 0 };
  } catch { return { unlocked: 1, best: {}, deepest: 0 }; }
}
const store = (s: Save) => { try { localStorage.setItem(SAVE_KEY, JSON.stringify(s)); } catch { /* private mode */ } };

export const freshInventory = (level = 1): Inventory => level > 1
  ? { hp: MAX_HP, armor: 0, weapons: ["fists", "sword", "gun"], weapon: "sword", ammo: 12 }
  : { hp: MAX_HP, armor: 0, weapons: ["fists"], weapon: "fists", ammo: 0 };

export interface Input { fwd: number; side: number }
export interface World { tryMove(dx: number, dy: number): void }

export type Phase = "play" | "won" | "dead";

export class Quest {
  readonly art: QuestArt = questArt();
  level = 1;
  dungeon!: Dungeon;
  map!: CubMap;
  player: Player = { x: 0, y: 0, angle: 0, z: 0 };
  inv: Inventory = freshInventory();
  private startInv: Inventory = freshInventory();
  enemies: Enemy[] = [];
  items: Item[] = [];
  shots: Shot[] = [];
  opened = new Set<string>();
  phase: Phase = "play";
  calm = false; // tests: enemies stand still
  time = 0; // seconds played on this level
  kills = 0;
  message = "";
  private messageFor = 0;
  private vz = 0;
  private dash = { t: 0, safe: 0, cd: 0, dx: 0, dy: 0 };
  private attackCd = 0;
  swing = 0; // 1 → 0 after an attack (weapon animation)
  flash = 0; // 1 → 0 after taking damage
  save: Save = loadSave();
  onChange: () => void = () => {};

  start(level: number, inv?: Inventory): void {
    this.level = Math.max(1, Math.floor(level));
    this.inv = inv ? structuredClone(inv) : freshInventory(this.level);
    this.inv.hp = Math.max(this.inv.hp, 1);
    this.startInv = structuredClone(this.inv);
    const p = plan(this.level, this.inv);
    const d = (this.dungeon = buildLevel(p));
    const [ceiling, floor] = THEMES[(this.level - 1) % THEMES.length];
    this.map = {
      textures: { NO: "wall_north.xpm", SO: "wall_south.xpm", WE: "wall_west.xpm", EA: "wall_east.xpm" },
      floor, ceiling, width: d.width, height: d.height, grid: [...d.grid],
      start: d.start, sprites: [], bonus: true,
    };
    const centre = (c: { x: number; y: number }) => ({ x: (c.x << 6) + SIZE / 2, y: (c.y << 6) + SIZE / 2 });
    this.player = { ...centre(d.start), angle: { N: (3 * Math.PI) / 2, S: Math.PI / 2, E: 0, W: Math.PI }[d.start.dir], z: 0 };
    this.enemies = d.spawns.filter((s) => s.kind in KINDS).map((s) => {
      const k = KINDS[s.kind as EnemyKind];
      const hp = Math.round(k.hp * p.hpMul);
      return { kind: s.kind as EnemyKind, ...centre(s), hp, max: hp, speed: k.speed * p.speedMul, dmg: Math.round(k.dmg * p.dmgMul),
        cool: 1, windup: 0, hurt: 0, aggro: false, target: null, repath: 0, phase: Math.random() * 6 };
    });
    this.items = d.spawns.filter((s) => !(s.kind in KINDS)).map((s) => ({ kind: s.kind as ItemKind, ...centre(s) }));
    this.shots = [];
    this.opened.clear();
    this.phase = "play";
    this.time = 0;
    this.kills = 0;
    this.vz = 0;
    this.dash = { t: 0, safe: 0, cd: 0, dx: 0, dy: 0 };
    this.say(`Level ${this.level}: open all ${d.doors.length} doors, then find the exit`, 4);
  }

  retry(): void { this.start(this.level, this.startInv); }
  next(): void { this.start(this.level + 1, { ...this.inv, hp: Math.max(this.inv.hp, 60) }); }

  get doorsLeft(): number { return this.dungeon.doors.length - this.opened.size; }
  get invulnerable(): boolean { return this.dash.safe > 0; }

  say(text: string, seconds = 2.2): void { this.message = text; this.messageFor = seconds; }

  // --- player actions -------------------------------------------------------

  jump(): void { if (this.phase === "play" && (this.player.z ?? 0) <= 0) this.vz = JUMP_V; }

  dodge(input: Input): void {
    if (this.phase !== "play" || this.dash.cd > 0) return;
    const a = this.player.angle, c = Math.cos(a), s = Math.sin(a);
    let fwd = input.fwd, side = input.side;
    if (!fwd && !side) fwd = -1; // no direction: hop back
    const len = Math.hypot(fwd, side);
    this.dash = { t: DASH_TIME, safe: DODGE_SAFE, cd: DODGE_CD, dx: (c * fwd - s * side) / len, dy: (s * fwd + c * side) / len };
  }

  select(w: Weapon): void {
    if (!this.inv.weapons.includes(w)) { this.say(`No ${w} yet`); return; }
    this.inv.weapon = w;
    this.onChange();
  }
  cycle(): void {
    const ws = this.inv.weapons;
    this.select(ws[(ws.indexOf(this.inv.weapon) + 1) % ws.length]);
  }

  attack(): void {
    if (this.phase !== "play" || this.attackCd > 0) return;
    let w = this.inv.weapon;
    if (w === "gun" && this.inv.ammo <= 0) { this.say("Out of ammo"); w = this.inv.weapons.includes("sword") ? "sword" : "fists"; }
    const spec = WEAPONS[w];
    this.attackCd = spec.cd;
    this.swing = 1;
    const p = this.player;
    if (w === "gun") {
      this.inv.ammo--;
      // Hitscan: the nearest enemy under the crosshair with nothing in between.
      let best: Enemy | null = null, bd = Infinity;
      for (const e of this.enemies) {
        const d = Math.hypot(e.x - p.x, e.y - p.y);
        const off = Math.abs(angleDiff(Math.atan2(e.y - p.y, e.x - p.x), p.angle));
        if (d < spec.reach && off < Math.atan2(ENEMY_R * 1.4, d) + 0.02 && d < bd && this.sees(p, e)) { best = e; bd = d; }
      }
      if (best) this.hit(best, spec.dmg);
    } else {
      for (const e of this.enemies) {
        const d = Math.hypot(e.x - p.x, e.y - p.y);
        const off = Math.abs(angleDiff(Math.atan2(e.y - p.y, e.x - p.x), p.angle));
        if (d < spec.reach + ENEMY_R && (off < spec.arc || d < ENEMY_R * 2) && this.sees(p, e)) this.hit(e, spec.dmg);
      }
    }
    this.onChange();
  }

  /** E / Use on the exit. Doors are handled by the caller, which reports them here. */
  doorOpened(x: number, y: number): void {
    const key = `${x},${y}`;
    if (this.opened.has(key)) return;
    this.opened.add(key);
    const left = this.doorsLeft;
    this.say(left ? `${left} door${left > 1 ? "s" : ""} to go` : "Every door is open. Find the exit!");
    this.onChange();
  }

  useExit(): void {
    if (this.phase !== "play") return;
    if (this.doorsLeft > 0) { this.say(`The exit is sealed: open ${this.doorsLeft} more door${this.doorsLeft > 1 ? "s" : ""}`); return; }
    this.phase = "won";
    const s = this.save;
    const key = String(this.level);
    const ms = Math.round(this.time * 1000);
    if (!s.best[key] || ms < s.best[key]) s.best[key] = ms;
    s.unlocked = Math.max(s.unlocked, this.level + 1);
    s.deepest = Math.max(s.deepest, this.level);
    store(s);
    this.onChange();
  }

  // --- simulation -----------------------------------------------------------

  update(dt: number, world: World): void {
    if (this.messageFor > 0 && (this.messageFor -= dt) <= 0) this.message = "";
    this.swing = Math.max(0, this.swing - dt * 4);
    this.flash = Math.max(0, this.flash - dt * 2.5);
    if (this.phase !== "play") return;
    this.time += dt;
    this.attackCd = Math.max(0, this.attackCd - dt);
    const p = this.player;
    // Jump
    if (this.vz || (p.z ?? 0) > 0) {
      p.z = (p.z ?? 0) + this.vz * dt;
      this.vz -= GRAVITY * dt;
      if (p.z <= 0) { p.z = 0; this.vz = 0; }
    }
    // Dodge dash
    const dsh = this.dash;
    dsh.cd = Math.max(0, dsh.cd - dt);
    dsh.safe = Math.max(0, dsh.safe - dt);
    if (dsh.t > 0) { dsh.t -= dt; world.tryMove(dsh.dx * DASH_SPEED * dt, dsh.dy * DASH_SPEED * dt); }
    this.pickups();
    this.moveEnemies(dt);
    this.moveShots(dt);
  }

  private pickups(): void {
    const p = this.player, inv = this.inv;
    this.items = this.items.filter((it) => {
      if (Math.hypot(it.x - p.x, it.y - p.y) > PICKUP_R) return true;
      switch (it.kind) {
        case "health": if (inv.hp >= MAX_HP) return true; inv.hp = Math.min(MAX_HP, inv.hp + 35); this.say("+35 health"); break;
        case "shield": if (inv.armor >= MAX_ARMOR) return true; inv.armor = Math.min(MAX_ARMOR, inv.armor + 25); this.say("Shield: +25 armour"); break;
        case "ammo": inv.ammo += 10; this.say("+10 ammo"); break;
        case "gun": inv.weapons.push("gun"); inv.ammo += 12; inv.weapon = "gun"; this.say("Gun! Tap Attack or click to shoot"); break;
        case "sword": inv.weapons.push("sword"); inv.weapon = "sword"; this.say("Sword! Hits everything in front of you"); break;
      }
      this.onChange();
      return false;
    });
  }

  private blocks = (c: string) => c === "1" || c === "D" || c === "X";
  private sees(a: { x: number; y: number }, b: { x: number; y: number }): boolean {
    return lineOfSight(this.map.grid, this.blocks, a.x / SIZE, a.y / SIZE, b.x / SIZE, b.y / SIZE);
  }

  private solid(x: number, y: number): boolean {
    const c = this.map.grid[Math.floor(y / SIZE)]?.[Math.floor(x / SIZE)];
    return c === undefined || this.blocks(c);
  }

  private step(e: Enemy, dx: number, dy: number): void {
    const r = ENEMY_R;
    if (!this.solid(e.x + dx + Math.sign(dx) * r, e.y - r) && !this.solid(e.x + dx + Math.sign(dx) * r, e.y + r)) e.x += dx;
    if (!this.solid(e.x - r, e.y + dy + Math.sign(dy) * r) && !this.solid(e.x + r, e.y + dy + Math.sign(dy) * r)) e.y += dy;
  }

  private moveEnemies(dt: number): void {
    const p = this.player;
    for (const e of this.enemies) {
      e.hurt = Math.max(0, e.hurt - dt);
      e.cool = Math.max(0, e.cool - dt);
      e.phase += dt;
      if (this.calm) continue;
      const d = Math.hypot(p.x - e.x, p.y - e.y);
      const sees = d < SIGHT && this.sees(e, p);
      if (sees) e.aggro = true;
      if (!e.aggro) continue;
      const k = KINDS[e.kind];
      // Where to go: straight at the player when in sight, else along a path.
      let gx = p.x, gy = p.y;
      if (!sees) {
        e.repath -= dt;
        if (e.repath <= 0 || !e.target) {
          e.repath = 0.5;
          const walk = (c: string) => c === "0" || c === "O";
          const n = nextStep(this.map.grid, walk, { x: Math.floor(e.x / SIZE), y: Math.floor(e.y / SIZE) }, { x: Math.floor(p.x / SIZE), y: Math.floor(p.y / SIZE) });
          e.target = n ? { x: (n.x << 6) + SIZE / 2, y: (n.y << 6) + SIZE / 2 } : null;
        }
        if (!e.target) continue;
        gx = e.target.x; gy = e.target.y;
      } else e.target = null;
      let dir = 1;
      if (e.kind === "spitter" && sees) dir = d < SIZE * 3 ? -1 : d > SIZE * 5 ? 1 : 0; // keep its distance
      const melee = e.kind !== "spitter";
      if (melee && sees && d < k.reach) dir = 0; // close enough: swing
      if (e.windup > 0) dir = 0;
      const gd = Math.hypot(gx - e.x, gy - e.y) || 1;
      if (dir) this.step(e, ((gx - e.x) / gd) * e.speed * dt * dir, ((gy - e.y) / gd) * e.speed * dt * dir);
      // Keep apart from each other.
      for (const o of this.enemies) {
        if (o === e) continue;
        const od = Math.hypot(o.x - e.x, o.y - e.y);
        if (od > 0 && od < ENEMY_R * 2) this.step(e, ((e.x - o.x) / od) * 20 * dt, ((e.y - o.y) / od) * 20 * dt);
      }
      // Attack
      if (melee) {
        if (e.windup > 0) {
          e.windup -= dt;
          if (e.windup <= 0) { e.cool = k.cd; if (Math.hypot(p.x - e.x, p.y - e.y) < k.reach + 10) this.hurt(e.dmg); }
        } else if (sees && d < k.reach && e.cool <= 0) e.windup = WINDUP;
      } else if (sees && d < k.reach && e.cool <= 0) {
        e.cool = k.cd;
        const v = 230;
        this.shots.push({ x: e.x, y: e.y, vx: ((p.x - e.x) / d) * v, vy: ((p.y - e.y) / d) * v, ttl: 4 });
      }
    }
  }

  private moveShots(dt: number): void {
    const p = this.player;
    this.shots = this.shots.filter((s) => {
      s.x += s.vx * dt; s.y += s.vy * dt; s.ttl -= dt;
      if (s.ttl <= 0 || this.solid(s.x, s.y)) return false;
      if (Math.hypot(s.x - p.x, s.y - p.y) < 18) {
        if ((p.z ?? 0) > OVER_SLIME) return true; // jumped over it: it rolls on
        this.hurt(12 * plan(this.level).dmgMul);
        return false;
      }
      return true;
    });
  }

  hurt(dmg: number): void {
    if (this.invulnerable || this.phase !== "play") return;
    const absorbed = Math.min(this.inv.armor, dmg * 0.66);
    this.inv.armor = Math.round(this.inv.armor - absorbed);
    this.inv.hp = Math.max(0, Math.round(this.inv.hp - (dmg - absorbed)));
    this.flash = 1;
    if (this.inv.hp <= 0) { this.phase = "dead"; this.say("", 0); }
    this.onChange();
  }

  private hit(e: Enemy, dmg: number): void {
    e.hp -= dmg;
    e.hurt = 0.15;
    e.aggro = true;
    e.windup = 0; // a hit interrupts its swing
    if (e.hp > 0) return;
    this.enemies = this.enemies.filter((o) => o !== e);
    this.kills++;
    // Sometimes they drop something useful.
    const roll = (seedOf(`${this.level}-${this.kills}`) % 100) / 100;
    if (roll < 0.3) this.items.push({ kind: this.inv.hp < 60 ? "health" : "ammo", x: e.x, y: e.y });
  }

  // --- drawing --------------------------------------------------------------

  sprites(now: number): Sprite[] {
    const a = this.art;
    const out: Sprite[] = [];
    for (const it of this.items) out.push({ x: it.x, y: it.y, tex: a[it.kind], scale: 0.45, lift: 4 + Math.sin(now / 300 + it.x) * 3 });
    for (const e of this.enemies) {
      const k = KINDS[e.kind];
      const frames = a[e.kind];
      const tex = e.hurt > 0 ? a.hurt[e.kind] : frames[Math.floor(e.phase * 5) % frames.length];
      const bob = e.kind === "spitter" ? Math.sin(e.phase * 3) * 6 : 0;
      const lunge = e.windup > 0 ? 1.08 : 1;
      out.push({ x: e.x, y: e.y, tex, scale: k.scale * lunge, lift: k.lift + bob });
    }
    for (const s of this.shots) out.push({ x: s.x, y: s.y, tex: a.slime, scale: 0.35, lift: 0 });
    return out;
  }

  exitTexture(): Texture { return this.doorsLeft > 0 ? this.art.exitLocked : this.art.exitOpen; }

  /** Dots for the minimap, in world units. */
  dots(): { x: number; y: number; color: string }[] {
    const ex = this.dungeon.exit;
    return [
      ...this.items.map((i) => ({ x: i.x, y: i.y, color: i.kind === "health" ? "#ff6b81" : "#9fd8ff" })),
      ...this.enemies.map((e) => ({ x: e.x, y: e.y, color: "#ff3b3b" })),
      { x: (ex.x << 6) + 32, y: (ex.y << 6) + 32, color: this.doorsLeft ? "#d12a4a" : "#4fbf5a" },
    ];
  }

  /** Weapon, crosshair and damage flash, drawn over the 1200x800 frame. */
  overlay(ctx: CanvasRenderingContext2D, W: number, H: number, now: number, moving: boolean): void {
    const bob = moving ? Math.sin(now / 110) * 8 : 0;
    const w = this.inv.weapon;
    ctx.save();
    // Crosshair
    ctx.strokeStyle = "rgba(255,255,255,.8)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(W / 2 - 10, H / 2); ctx.lineTo(W / 2 - 4, H / 2); ctx.moveTo(W / 2 + 4, H / 2); ctx.lineTo(W / 2 + 10, H / 2);
    ctx.moveTo(W / 2, H / 2 - 10); ctx.lineTo(W / 2, H / 2 - 4); ctx.moveTo(W / 2, H / 2 + 4); ctx.lineTo(W / 2, H / 2 + 10);
    ctx.stroke();
    const sw = this.swing;
    if (w === "sword") {
      ctx.translate(W * 0.68 - sw * 160, H - 300 + bob + sw * 40);
      ctx.rotate(-sw * 1.1);
      blit(ctx, this.art.sword, 0, 0, 20);
    } else if (w === "gun") {
      // First-person pistol, barrel towards the crosshair.
      const x = W / 2 + 70, y = H - 210 + bob + sw * 26;
      if (sw > 0.55) {
        ctx.fillStyle = `rgba(255,214,110,${sw})`;
        ctx.beginPath(); ctx.arc(x + 30, y - 40, 46 * sw, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = `rgba(255,250,220,${sw})`;
        ctx.beginPath(); ctx.arc(x + 30, y - 40, 20 * sw, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = "#2a2d35"; ctx.fillRect(x + 8, y - 22, 44, 34); // muzzle
      ctx.fillStyle = "#6b7480"; ctx.fillRect(x - 12, y + 4, 84, 90); // slide
      ctx.fillStyle = "#8a939e"; ctx.fillRect(x - 12, y + 4, 84, 14);
      ctx.fillStyle = "#3a3f4a"; ctx.fillRect(x - 30, y + 90, 120, 130); // grip
      ctx.fillStyle = "#e0a37a"; ctx.fillRect(x - 46, y + 120, 150, 110); // hand
    } else {
      ctx.fillStyle = "#e0a37a";
      const jab = sw * 90;
      ctx.fillRect(W * 0.62 - jab * 0.6, H - 150 + bob - jab, 120, 160);
      ctx.fillRect(W * 0.26, H - 120 - bob, 110, 160);
    }
    ctx.restore();
    if (this.flash > 0) {
      ctx.fillStyle = `rgba(209,42,74,${0.45 * this.flash})`;
      ctx.fillRect(0, 0, W, H);
    }
    if (this.invulnerable) {
      ctx.fillStyle = "rgba(159,216,255,.18)";
      ctx.fillRect(0, 0, W, H);
    }
  }

  share(): string {
    if (this.phase === "won") return `I cleared level ${this.level} of the Raycaster quest in ${this.time.toFixed(1)} s. Your turn:`;
    return `I'm on level ${this.level} of the Raycaster quest. Open every door, reach the exit:`;
  }

  hpFrac(): number { return this.inv.hp / MAX_HP; }
  armorFrac(): number { return this.inv.armor / MAX_ARMOR; }
}

export function angleDiff(a: number, b: number): number {
  let d = trim(a) - trim(b);
  if (d > Math.PI) d -= 2 * Math.PI;
  if (d < -Math.PI) d += 2 * Math.PI;
  return d;
}
