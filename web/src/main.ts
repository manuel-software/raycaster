import { CubError, FACES, parseCub, type CubMap, type Face } from "./cub";
import { DR, HEIGHT, SIZE, WIDTH, cellAt, isWall, render, startAngle, trim, type Bonus, type Frame, type Player, type Sprite } from "./engine";
import { parseXpm, type Texture } from "./xpm";
import { createCaptureShare } from "./vendor/canvas-capture-share/index";
import { MAPS, TEXTURES } from "./assets.gen";
import { Quest, type Weapon } from "./game/quest";

const MOVE_SPEED = 180; // world units per second (C: 5 per key repeat)
const TURN_SPEED = 2.4; // radians per second (C: 0.1 per key repeat)
const MOUSE_TURN = 0.0025;
const TOUCH_TURN = 0.006;
const RADIUS = 10; // keep this far from walls so the camera never clips
const PICKUP = 26; // walk this close to an orb to collect it
const FRAME_MS = 140; // sprite animation: 4 frames, like the C loop hook

const basename = (p: string) => p.split("/").pop() ?? p;
const slug = (n: string) => n.replace(/\.cub$/, "");

export interface Ui {
  canvas: HTMLCanvasElement;
  hud: HTMLElement;
  info: HTMLElement;
  error: HTMLElement;
  status: HTMLElement;
  stick: HTMLElement;
  use: HTMLElement;
  quest: HTMLElement; // level, doors, health bars
  card: HTMLElement; // level cleared / you fell
  pad: HTMLElement; // touch: attack, jump, dodge, weapon
}

export function start(ui: Ui): void {
  const { canvas } = ui;
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const ctx = canvas.getContext("2d")!;
  // The raycaster fills a fixed 1200x800 buffer; the visible canvas shows it
  // scaled (crisp pixels), so snapshots can be taken at 4K.
  const buffer = Object.assign(document.createElement("canvas"), { width: WIDTH, height: HEIGHT });
  const bctx = buffer.getContext("2d")!;
  const image = bctx.createImageData(WIDTH, HEIGHT);
  const pixels = new Uint32Array(image.data.buffer);

  const textureText: Record<string, string> = { ...TEXTURES };
  const textureCache = new Map<string, Texture>();
  const mapText: Record<string, string> = { ...MAPS };

  let map!: CubMap;
  let mapName = "";
  let tex!: Record<Face, Texture>;
  let player: Player = { x: 0, y: 0, angle: 0 };
  let minimap = true;
  let shade = false;
  let frame: Frame | null = null;
  const keys = new Set<string>();

  // Game state: orbs to collect and a timer that starts on the first move.
  let orbs: Sprite[] = [];
  let total = 0;
  let startedAt = 0;
  let finishedIn = 0;

  // Quest mode (generated levels); null while walking a .cub map.
  let quest: Quest | null = null;

  function cached(name: string): Texture {
    let t = textureCache.get(name);
    if (!t) { t = parseXpm(textureText[name]); textureCache.set(name, t); }
    return t;
  }
  const texture = (path: string, face: Face) =>
    cached(textureText[basename(path)] ? basename(path) : `wall_${{ NO: "north", SO: "south", WE: "west", EA: "east" }[face]}.xpm`);

  function load(name: string, view?: Player): boolean {
    try {
      leaveQuest();
      const m = parseCub(mapText[name]);
      const missing = FACES.filter((f) => !textureText[basename(m.textures[f])]).map((f) => basename(m.textures[f]));
      map = m;
      mapName = name;
      tex = Object.fromEntries(FACES.map((f) => [f, texture(m.textures[f], f)])) as Record<Face, Texture>;
      reset();
      if (view && !isWall(map, view.x, view.y)) player = { ...view };
      showError(missing.length ? `Using built-in textures for: ${missing.join(", ")}. Drop the .xpm files to use yours.` : "");
      history.replaceState(null, "", `#map=${encodeURIComponent(name)}`);
      buttons();
      return true;
    } catch (e) {
      showError(e instanceof CubError ? `Error\n${e.message}` : `Error\ncould not read ${name}`);
      return false;
    }
  }

  function reset(): void {
    if (quest) { quest.retry(); syncQuest(); return; }
    const s = map.start;
    player = { x: (s.x << 6) + SIZE / 2, y: (s.y << 6) + SIZE / 2, angle: startAngle(s.dir) };
    // Fresh doors and orbs: parseCub again so opened doors close.
    const fresh = parseCub(mapText[mapName]);
    map.grid = fresh.grid;
    orbs = fresh.sprites.map((c) => ({ x: (c.x << 6) + SIZE / 2, y: (c.y << 6) + SIZE / 2 }));
    total = orbs.length;
    startedAt = 0;
    finishedIn = 0;
    status();
  }

  function showError(msg: string): void {
    ui.error.textContent = msg;
    ui.error.hidden = !msg;
  }

  const seconds = (ms: number) => (ms / 1000).toFixed(1);
  const bestKey = () => `cub3d-best-${mapName}`;
  function status(): void {
    const el = ui.status;
    if (quest) {
      el.hidden = !quest.message;
      el.dataset.done = "false";
      if (el.textContent !== quest.message) el.textContent = quest.message;
      return;
    }
    el.hidden = total === 0;
    if (!total) return;
    const got = total - orbs.length;
    const t = finishedIn || (startedAt ? performance.now() - startedAt : 0);
    const best = Number(localStorage.getItem(bestKey()) ?? 0);
    el.dataset.done = String(finishedIn > 0);
    el.textContent = finishedIn
      ? `All ${total} orbs in ${seconds(finishedIn)} s${best ? ` · best ${seconds(best)} s` : ""}`
      : `Orbs ${got}/${total} · ${seconds(t)} s`;
  }

  // Map picker: the repo's valid maps plus anything dropped on the page.
  const picker = ui.hud.querySelector<HTMLElement>("[data-maps]")!;
  function buttons(): void {
    const q = Object.assign(document.createElement("button"), { type: "button", textContent: "Quest" });
    q.dataset.quest = "";
    q.title = "Generated levels: open every door, reach the exit";
    q.setAttribute("aria-pressed", String(!!quest));
    q.addEventListener("click", () => { startQuest(quest ? quest.level : quest0().save.unlocked); canvas.focus(); });
    picker.replaceChildren(q, ...Object.keys(mapText).map((n) => {
      const b = Object.assign(document.createElement("button"), { type: "button", textContent: slug(n) });
      b.setAttribute("aria-pressed", String(!quest && n === mapName));
      b.addEventListener("click", () => { load(n); canvas.focus(); });
      return b;
    }));
  }

  function tryMove(dx: number, dy: number): void {
    // Like the bonus build: keep a margin from walls and slide along them.
    const sx = Math.sign(dx) * RADIUS, sy = Math.sign(dy) * RADIUS;
    if (!isWall(map, player.x + dx + sx, player.y) && !isWall(map, player.x + dx + sx, player.y + RADIUS) && !isWall(map, player.x + dx + sx, player.y - RADIUS)) player.x += dx;
    if (!isWall(map, player.x, player.y + dy + sy) && !isWall(map, player.x + RADIUS, player.y + dy + sy) && !isWall(map, player.x - RADIUS, player.y + dy + sy)) player.y += dy;
  }

  // Space / E / the Use button: open or close the door in front.
  function useDoor(): boolean {
    const fx = player.x + Math.cos(player.angle) * SIZE, fy = player.y + Math.sin(player.angle) * SIZE;
    const c = cellAt(map, fx, fy);
    const cx = Math.trunc(fx) >> 6, cy = Math.trunc(fy) >> 6;
    if (quest && c === "X") { quest.useExit(); return true; }
    const inside = (Math.trunc(player.x) >> 6) === cx && (Math.trunc(player.y) >> 6) === cy;
    if (c !== "D" && (c !== "O" || inside)) return false;
    const row = map.grid[cy];
    map.grid[cy] = row.slice(0, cx) + (c === "D" ? "O" : "D") + row.slice(cx + 1);
    if (quest && c === "D") quest.doorOpened(cx, cy);
    return true;
  }

  function collect(): void {
    const before = orbs.length;
    orbs = orbs.filter((o) => Math.hypot(o.x - player.x, o.y - player.y) > PICKUP);
    if (orbs.length === before || finishedIn) return;
    if (!orbs.length) {
      finishedIn = performance.now() - (startedAt || performance.now());
      const best = Number(localStorage.getItem(bestKey()) ?? 0);
      if (!best || finishedIn < best) localStorage.setItem(bestKey(), String(Math.round(finishedIn)));
    }
  }

  function update(dt: number): void {
    if (quest && quest.phase !== "play") { quest.update(dt, { tryMove }); return; }
    const run = keys.has("ShiftLeft") || keys.has("ShiftRight") ? 1.8 : 1;
    if (keys.has("ArrowLeft")) player.angle = trim(player.angle - TURN_SPEED * dt);
    if (keys.has("ArrowRight")) player.angle = trim(player.angle + TURN_SPEED * dt);
    let fwd = 0, side = 0;
    if (keys.has("KeyW") || keys.has("ArrowUp")) fwd += 1;
    if (keys.has("KeyS") || keys.has("ArrowDown")) fwd -= 1;
    if (keys.has("KeyD")) side += 1;
    if (keys.has("KeyA")) side -= 1;
    fwd += stick.fwd;
    side += stick.side;
    input.fwd = fwd;
    input.side = side;
    if (fwd || side) {
      if (!startedAt && total) startedAt = performance.now();
      const len = Math.hypot(fwd, side) || 1;
      const step = (MOVE_SPEED * run * dt) / Math.max(1, len);
      const c = Math.cos(player.angle), s = Math.sin(player.angle);
      tryMove((c * fwd - s * side) * step, (s * fwd + c * side) * step);
      if (!quest) collect();
    }
    if (quest) quest.update(dt, { tryMove });
  }

  function bonus(): Bonus | undefined {
    if (!map.bonus) return undefined;
    const n = Math.floor(performance.now() / FRAME_MS) % 4;
    if (quest) return { door: cached("door.xpm"), sprite: cached("sprite_0.xpm"), sprites: quest.sprites(performance.now()), cells: { X: quest.exitTexture() } };
    return { door: cached("door.xpm"), sprite: cached(`sprite_${n}.xpm`), sprites: orbs };
  }

  function draw(): void {
    frame = render(pixels, map, player, tex, shade, bonus());
    bctx.putImageData(image, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(buffer, 0, 0, canvas.width, canvas.height);
    const k = canvas.width / WIDTH;
    if (quest) { ctx.save(); ctx.scale(k, k); quest.overlay(ctx, WIDTH, HEIGHT, performance.now(), !!(input.fwd || input.side)); ctx.restore(); }
    if (minimap) { ctx.save(); ctx.scale(k, k); drawMinimap(); ctx.restore(); }
  }

  const CELL: Record<string, string> = { "1": "#e8e0d0", D: "#c06a20", O: "#5a3a1a", X: "#4fbf5a" };
  function drawMinimap(): void {
    const cell = Math.max(3, Math.min(10, Math.floor(260 / Math.max(map.width, map.height))));
    const ox = 16, oy = HEIGHT - 16 - map.height * cell;
    ctx.save();
    ctx.globalAlpha = 0.85;
    ctx.fillStyle = "rgba(0,0,0,.55)";
    ctx.fillRect(ox - 6, oy - 6, map.width * cell + 12, map.height * cell + 12);
    for (let y = 0; y < map.height; y++)
      for (let x = 0; x < map.width; x++) {
        const c = map.grid[y][x];
        if (c === " ") continue;
        const solid = c === "1" || c === "D" || c === "X";
        ctx.fillStyle = CELL[c] ?? "#3a3550";
        ctx.fillRect(ox + x * cell, oy + y * cell, cell - (solid ? 0 : 1), cell - (solid ? 0 : 1));
      }
    const k = cell / SIZE;
    ctx.fillStyle = "#ffc83d";
    for (const o of orbs) ctx.fillRect(ox + o.x * k - cell / 4, oy + o.y * k - cell / 4, cell / 2, cell / 2);
    for (const d of quest?.dots() ?? []) { ctx.fillStyle = d.color; ctx.fillRect(ox + d.x * k - cell / 3, oy + d.y * k - cell / 3, (cell * 2) / 3, (cell * 2) / 3); }
    const px = ox + player.x * k, py = oy + player.y * k;
    ctx.strokeStyle = "rgba(255,210,80,.35)";
    ctx.beginPath();
    for (let i = 0; frame && i < frame.rays.length; i += 24) {
      const r = frame.rays[i];
      ctx.moveTo(px, py);
      ctx.lineTo(px + Math.cos(r.angle) * r.length * k, py + Math.sin(r.angle) * r.length * k);
    }
    ctx.stroke();
    ctx.fillStyle = "#ff3b3b";
    ctx.beginPath();
    ctx.arc(px, py, Math.max(2.5, cell / 2.5), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // --- Quest mode ---------------------------------------------------------
  const input = { fwd: 0, side: 0 };
  let questModel: Quest | null = null; // kept between levels (art is built once)
  const quest0 = () => (questModel ??= new Quest());
  function startQuest(level: number, carry = false): void {
    const q = quest0();
    if (carry && quest) q.next(); else q.start(level);
    quest = q;
    q.onChange = () => hudDirty = true;
    syncQuest();
    showError("");
    history.replaceState(null, "", `#quest=${q.level}`);
    buttons();
  }
  function syncQuest(): void {
    if (!quest) return;
    map = quest.map;
    mapName = `quest-${quest.level}`;
    tex = Object.fromEntries(FACES.map((f) => [f, texture(map.textures[f], f)])) as Record<Face, Texture>;
    player = quest.player;
    orbs = []; total = 0;
    document.body.dataset.mode = "quest";
    ui.quest.hidden = false;
    hudDirty = true;
    lastPhase = "";
  }
  function leaveQuest(): void {
    if (!quest) return;
    quest = null;
    document.body.dataset.mode = "map";
    ui.quest.hidden = true;
    ui.card.hidden = true;
  }
  const WEAPON_KEYS: Record<string, Weapon> = { Digit1: "fists", Digit2: "sword", Digit3: "gun" };
  function questKey(code: string): boolean {
    if (!quest) return false;
    switch (code) {
      case "Space": quest.jump(); return true;
      case "KeyE": useDoor(); return true;
      case "KeyQ": quest.dodge(input); return true;
      case "KeyJ": case "Enter": quest.attack(); return true;
      case "KeyX": quest.cycle(); return true;
      case "KeyN": if (quest.phase === "won") startQuest(0, true); return true;
      case "KeyR": reset(); return true;
    }
    if (WEAPON_KEYS[code]) { quest.select(WEAPON_KEYS[code]); return true; }
    return false;
  }
  let hudDirty = true;
  let lastPhase = "";
  const q$ = <T extends HTMLElement>(s: string) => ui.quest.querySelector<T>(s)!;
  const c$ = <T extends HTMLElement>(s: string) => ui.card.querySelector<T>(s)!;
  function questHud(): void {
    if (!quest) return;
    // Text changes every frame only for the clock; the rest on events.
    q$("[data-q-time]").textContent = `${quest.time.toFixed(1)} s`;
    if (hudDirty) {
      hudDirty = false;
      const inv = quest.inv;
      q$("[data-q-level]").textContent = `Level ${quest.level}`;
      q$("[data-q-doors]").textContent = `Doors ${quest.opened.size}/${quest.dungeon.doors.length}`;
      q$("[data-q-foes]").textContent = `Enemies ${quest.enemies.length}`;
      q$<HTMLElement>("[data-q-hp]").style.width = `${quest.hpFrac() * 100}%`;
      q$("[data-q-hp-text]").textContent = String(inv.hp);
      q$<HTMLElement>("[data-q-armor]").style.width = `${quest.armorFrac() * 100}%`;
      q$("[data-q-weapon]").textContent = inv.weapon === "gun" ? `Gun · ${inv.ammo}` : inv.weapon === "sword" ? "Sword" : "Fists";
      q$("[data-q-doors]").toggleAttribute("data-done", quest.doorsLeft === 0);
    }
    if (quest.phase !== lastPhase) {
      lastPhase = quest.phase;
      ui.card.hidden = quest.phase === "play";
      if (quest.phase === "won") {
        const best = quest.save.best[String(quest.level)];
        c$("[data-q-title]").textContent = `Level ${quest.level} cleared`;
        c$("[data-q-body]").textContent = `${quest.time.toFixed(1)} s · ${quest.kills} defeated · best ${(best / 1000).toFixed(1)} s. Level ${quest.level + 1} is bigger, with tougher enemies.`;
        c$("[data-q-next]").hidden = false;
        c$<HTMLButtonElement>("[data-q-next]").focus();
      } else if (quest.phase === "dead") {
        c$("[data-q-title]").textContent = `You fell on level ${quest.level}`;
        c$("[data-q-body]").textContent = `Tip: dodge (Q) through a swing, jump (Space) over slime, and pick up the shield. Deepest level cleared: ${quest.save.deepest || "none yet"}.`;
        c$("[data-q-next]").hidden = true;
        c$<HTMLButtonElement>("[data-q-retry]").focus();
      }
    }
  }
  c$("[data-q-next]").addEventListener("click", () => { startQuest(0, true); canvas.focus(); });
  c$("[data-q-retry]").addEventListener("click", () => { reset(); canvas.focus(); });
  c$("[data-q-share]").addEventListener("click", () => { void capture.snapshot(); });
  const pad = (s: string, f: () => void) => ui.pad.querySelector<HTMLElement>(s)!.addEventListener("pointerdown", (e) => { e.preventDefault(); f(); });
  pad("[data-p-attack]", () => quest?.attack());
  pad("[data-p-jump]", () => quest?.jump());
  pad("[data-p-dodge]", () => quest?.dodge(input));
  pad("[data-p-swap]", () => quest?.cycle());

  // Capture, record and share (shared library, vendored from the pipeline).
  const recBtn = ui.hud.querySelector<HTMLElement>("[data-rec]")!;
  const capture = createCaptureShare({
    canvas,
    render: () => draw(),
    name: () => (quest ? `cub3d-quest-${quest.level}` : `cub3d-${slug(mapName)}`),
    share: () => {
      if (quest) return { title: "cub3D quest", text: quest.share(), url: `${location.origin}${location.pathname}#quest=${quest.level}` };
      const v = `x=${Math.round(player.x)}&y=${Math.round(player.y)}&a=${player.angle.toFixed(3)}`;
      const url = `${location.origin}${location.pathname}#map=${encodeURIComponent(mapName)}&${v}`;
      const text = finishedIn
        ? `I collected all ${total} orbs in ${seconds(finishedIn)} s. Beat that:`
        : `Walking ${slug(mapName)} in a raycaster built from scratch`;
      return { title: "cub3D in the browser", text, url };
    },
    onRecordingChange: (on) => { recBtn.setAttribute("aria-pressed", String(on)); recBtn.textContent = on ? "Stop" : "Record"; },
  });

  // Keyboard
  canvas.addEventListener("keydown", (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    keys.add(e.code);
    if (e.code.startsWith("Arrow") || e.code === "Space") e.preventDefault();
    if (e.repeat) return;
    if (quest && questKey(e.code)) { syncToggles(); return; }
    switch (e.code) {
      case "KeyR": reset(); break;
      case "KeyM": minimap = !minimap; break;
      case "KeyF": shade = !shade; break;
      case "KeyP": void capture.snapshot(); break;
      case "KeyV": capture.toggleRecording(); break;
      case "KeyG": void cycle3d(); break;
      case "Space": case "KeyE": useDoor(); break;
      default: if (/^Digit[1-9]$/.test(e.code)) { const n = Object.keys(mapText)[Number(e.code[5]) - 1]; if (n) load(n); }
    }
    syncToggles();
  });
  canvas.addEventListener("keyup", (e) => keys.delete(e.code));
  canvas.addEventListener("blur", () => keys.clear());

  // Mouse look with pointer lock (click to capture, Esc to release)
  canvas.addEventListener("click", () => {
    canvas.focus();
    if (quest && document.pointerLockElement === canvas) { quest.attack(); return; }
    if (matchMedia("(pointer: fine)").matches) canvas.requestPointerLock?.();
  });
  document.addEventListener("mousemove", (e) => {
    if (document.pointerLockElement === canvas) player.angle = trim(player.angle + e.movementX * MOUSE_TURN);
  });

  // Touch, twin-stick: the joystick (bottom left) walks and strafes, a drag
  // anywhere on the view turns.
  const look = { id: -1, x: 0 };
  canvas.addEventListener("pointerdown", (e) => {
    canvas.focus();
    if (e.pointerType === "mouse") return;
    Object.assign(look, { id: e.pointerId, x: e.clientX });
  });
  canvas.addEventListener("pointermove", (e) => {
    if (e.pointerId !== look.id) return;
    player.angle = trim(player.angle + (e.clientX - look.x) * TOUCH_TURN);
    look.x = e.clientX;
  });
  const endLook = (e: PointerEvent) => { if (e.pointerId === look.id) look.id = -1; };
  canvas.addEventListener("pointerup", endLook);
  canvas.addEventListener("pointercancel", endLook);

  const stick = { id: -1, cx: 0, cy: 0, fwd: 0, side: 0 };
  const knob = ui.stick.firstElementChild as HTMLElement;
  ui.stick.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    const r = ui.stick.getBoundingClientRect();
    Object.assign(stick, { id: e.pointerId, cx: r.left + r.width / 2, cy: r.top + r.height / 2 });
    try { ui.stick.setPointerCapture(e.pointerId); } catch { /* synthetic or ended pointer */ }
    moveStick(e);
  });
  function moveStick(e: PointerEvent): void {
    if (e.pointerId !== stick.id) return;
    const r = ui.stick.getBoundingClientRect().width / 2;
    let dx = (e.clientX - stick.cx) / r, dy = (e.clientY - stick.cy) / r;
    const len = Math.hypot(dx, dy);
    if (len > 1) { dx /= len; dy /= len; }
    stick.fwd = Math.abs(dy) < 0.15 ? 0 : -dy;
    stick.side = Math.abs(dx) < 0.15 ? 0 : dx;
    knob.style.transform = `translate(${dx * 50}%, ${dy * 50}%)`;
  }
  ui.stick.addEventListener("pointermove", moveStick);
  const endStick = (e: PointerEvent) => {
    if (e.pointerId !== stick.id) return;
    Object.assign(stick, { id: -1, fwd: 0, side: 0 });
    knob.style.transform = "";
  };
  ui.stick.addEventListener("pointerup", endStick);
  ui.stick.addEventListener("pointercancel", endStick);
  ui.use.addEventListener("click", () => { useDoor(); });

  // 3D view: an extra option, fetched on first use (view3d.js), drawn on a
  // canvas over the raycaster that ignores input, so every control still works.
  type View3D = { overview(on: boolean): void; readonly isOverview: boolean; world(w: unknown): void; frame(p: Player, orbs: { x: number; y: number }[], foes?: { x: number; y: number }[]): void; dispose(): void };
  let view3d: View3D | null = null;
  // created on first use, so the page holds one canvas until 3D is asked for
  let canvas3d!: HTMLCanvasElement;
  const btn3d = ui.hud.querySelector<HTMLButtonElement>("[data-view3d]")!;
  const load3d = () => new Promise<void>((ok, fail) => {
    if ((globalThis as { cub3d3d?: unknown }).cub3d3d) return ok();
    const s = Object.assign(document.createElement("script"), { src: "view3d.js" });
    s.onload = () => ok(); s.onerror = () => fail(new Error("3D view failed to load"));
    document.head.append(s);
  });
  async function setView3d(on: boolean): Promise<void> {
    if (on && !view3d) {
      btn3d.disabled = true;
      try { await load3d(); } catch { btn3d.disabled = false; return; }
      canvas3d ??= Object.assign(document.createElement("canvas"), { id: "view3d" });
      canvas3d.setAttribute("aria-hidden", "true");
      canvas.after(canvas3d);
      canvas3d.hidden = false;
      view3d = (globalThis as unknown as { cub3d3d: { mount(c: HTMLCanvasElement): View3D | null } }).cub3d3d.mount(canvas3d);
      btn3d.disabled = false;
      if (!view3d) { canvas3d.hidden = true; btn3d.hidden = true; return; }
    } else if (!on && view3d) { view3d.dispose(); view3d = null; }
    if (canvas3d) canvas3d.hidden = !view3d;
    syncView3d();
  }
  function syncView3d(): void {
    btn3d.setAttribute("aria-pressed", String(!!view3d));
    btn3d.textContent = !view3d ? "3D" : view3d.isOverview ? "Map 3D" : "3D";
    document.body.dataset.view = !view3d ? "2d" : view3d.isOverview ? "overview" : "3d";
  }
  function frame3d(): void {
    if (!view3d) return;
    const door = map.bonus || quest ? cached("door.xpm") : undefined;
    view3d.world({ grid: map.grid, floor: map.floor, ceiling: map.ceiling, tex, door, exit: quest ? quest.exitTexture() : undefined });
    const foes = quest ? quest.enemies.map((e) => ({ x: e.x, y: e.y })) : [];
    const things = quest ? quest.items.map((i) => ({ x: i.x, y: i.y })) : orbs;
    view3d.frame(player, things, foes);
  }

  // Toolbar
  const syncToggles = () => {
    ui.hud.querySelector("[data-minimap]")!.setAttribute("aria-pressed", String(minimap));
    ui.hud.querySelector("[data-shade]")!.setAttribute("aria-pressed", String(shade));
  };
  ui.hud.querySelector("[data-snap]")!.addEventListener("click", () => { void capture.snapshot(); });
  recBtn.addEventListener("click", () => { capture.toggleRecording(); });
  ui.hud.querySelector("[data-share]")!.addEventListener("click", () => { void capture.shareLink(); });
  ui.hud.querySelector("[data-minimap]")!.addEventListener("click", () => { minimap = !minimap; syncToggles(); canvas.focus(); });
  ui.hud.querySelector("[data-shade]")!.addEventListener("click", () => { shade = !shade; syncToggles(); canvas.focus(); });
  ui.hud.querySelector("[data-reset]")!.addEventListener("click", () => { reset(); canvas.focus(); });
  // 3D button cycles: raycaster -> 3D first person -> 3D overview -> raycaster
  const cycle3d = async () => {
    if (!view3d) await setView3d(true);
    else if (!view3d.isOverview) { view3d.overview(true); canvas3d.style.pointerEvents = "auto"; syncView3d(); }
    else { canvas3d.style.pointerEvents = ""; await setView3d(false); }
  };
  ui.hud.querySelector("[data-view3d]")!.addEventListener("click", () => { void cycle3d(); canvas.focus(); });

  // Drop your own .cub (and its .xpm textures) on the page
  addEventListener("dragover", (e) => e.preventDefault());
  addEventListener("drop", async (e) => {
    e.preventDefault();
    const files = [...(e.dataTransfer?.files ?? [])];
    let cub = "";
    for (const f of files) {
      const text = await f.text();
      if (f.name.endsWith(".xpm")) { textureText[f.name] = text; textureCache.delete(f.name); }
      else if (f.name.endsWith(".cub")) { mapText[f.name] = text; cub = f.name; }
    }
    if (cub) load(cub); else if (mapName) load(mapName);
  });

  // Main loop
  let last = performance.now();
  let fps = 0;
  const loop = (now: number) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    fps = fps * 0.9 + (dt > 0 ? 1 / dt : 0) * 0.1;
    if (map) { update(dt); if (view3d) frame3d(); else draw(); status(); questHud(); }
    ui.info.textContent = map
      ? `${mapName}  x ${(player.x / SIZE).toFixed(1)}  y ${(player.y / SIZE).toFixed(1)}  ${Math.round((player.angle * 180) / Math.PI)}°  ${Math.round(fps)} fps`
      : "";
    requestAnimationFrame(loop);
  };

  // #quest=N opens quest level N (up to the furthest level reached, or any
  // level from a shared link). #map=name[&x=..&y=..&a=..] reopens a spot.
  const hash = new URLSearchParams(location.hash.slice(1));
  const fromHash = hash.get("map") ?? "";
  const view = hash.has("x") ? { x: Number(hash.get("x")), y: Number(hash.get("y")), angle: trim(Number(hash.get("a")) || 0) } : undefined;
  const okView = view && [view.x, view.y, view.angle].every(Number.isFinite) ? view : undefined;
  if (!load(mapText[fromHash] ? fromHash : "example.cub", okView)) load(Object.keys(mapText)[0]);
  const questLevel = Number(hash.get("quest"));
  if (hash.has("quest")) startQuest(Number.isFinite(questLevel) && questLevel >= 1 ? Math.min(questLevel, 99) : 1);
  syncToggles();
  canvas.focus();
  requestAnimationFrame(loop);

  // For tests: expose a tiny read-only probe.
  (globalThis as Record<string, unknown>).__cub3d = {
    get map() { return mapName; },
    get player() { return { ...player }; },
    get orbs() { return { left: orbs.length, total, done: finishedIn > 0 }; },
    view3d: (on: boolean) => setView3d(on),
    overview3d: () => { if (view3d && !view3d.isOverview) void cycle3d(); },
    cell: (x: number, y: number) => map.grid[y][x],
    fov: DR * WIDTH,
    load,
    // Quest mode: state and a few levers for deterministic tests.
    quest: {
      start: (n: number) => startQuest(n),
      get state() {
        if (!quest) return null;
        return { level: quest.level, phase: quest.phase, hp: quest.inv.hp, armor: quest.inv.armor, ammo: quest.inv.ammo,
          weapon: quest.inv.weapon, weapons: [...quest.inv.weapons], doors: quest.dungeon.doors.length, opened: quest.opened.size,
          enemies: quest.enemies.length, foes: quest.enemies.map((e) => e.hp), items: quest.items.map((i) => i.kind), z: quest.player.z ?? 0, safe: quest.invulnerable,
          exit: quest.dungeon.exit, doorCells: quest.dungeon.doors, start: quest.dungeon.start, save: quest.save, kills: quest.kills };
      },
      set calm(v: boolean) { if (quest) quest.calm = v; },
      // Put a thing next to the player, `cells` tiles ahead.
      spawn(kind: string, cells = 1.5) {
        if (!quest) return;
        const x = player.x + Math.cos(player.angle) * SIZE * cells, y = player.y + Math.sin(player.angle) * SIZE * cells;
        if (["grunt", "spitter", "brute"].includes(kind)) {
          quest.enemies.push({ kind: kind as "grunt", x, y, hp: 40, max: 40, speed: 95, dmg: 9, cool: 0.5, windup: 0, hurt: 0, aggro: true, target: null, repath: 0, phase: 0 });
        } else quest.items.push({ kind: kind as "health", x, y } as never);
      },
      clear() { if (quest) { quest.enemies = []; quest.items = []; quest.shots = []; } },
      hurt(n: number) { quest?.hurt(n); },
      grid: () => quest?.map.grid ?? [],
      generate: (n: number) => { const q = new Quest(); q.start(n); return { grid: q.map.grid, doors: q.dungeon.doors, exit: q.dungeon.exit, start: q.dungeon.start, enemies: q.enemies.length, items: q.items.map((i) => i.kind), w: q.map.width, hp: q.enemies.map((e) => e.max) }; },
    },
    // Put the player at a cell centre facing an angle (deterministic tests).
    place(x: number, y: number, angle: number) {
      player = { x: (x << 6) + SIZE / 2, y: (y << 6) + SIZE / 2, angle, z: 0 };
      if (quest) quest.player = player;
    },
  };
}
