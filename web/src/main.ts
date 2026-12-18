import { CubError, FACES, parseCub, type CubMap, type Face } from "./cub";
import { DR, HEIGHT, SIZE, WIDTH, isWall, render, startAngle, trim, type Frame, type Player } from "./engine";
import { parseXpm, type Texture } from "./xpm";
import { createCapture } from "./capture";
import { MAPS, TEXTURES } from "./assets.gen";

const MOVE_SPEED = 180; // world units per second (C: 5 per key repeat)
const TURN_SPEED = 2.4; // radians per second (C: 0.1 per key repeat)
const MOUSE_TURN = 0.0025;
const RADIUS = 10; // keep this far from walls so the camera never clips

const basename = (p: string) => p.split("/").pop() ?? p;

export interface Ui {
  canvas: HTMLCanvasElement;
  hud: HTMLElement;
  info: HTMLElement;
  error: HTMLElement;
  capture: HTMLElement;
}

export function start(ui: Ui): void {
  const { canvas } = ui;
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const ctx = canvas.getContext("2d")!;
  const image = ctx.createImageData(WIDTH, HEIGHT);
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

  const capture = createCapture(canvas, ui.capture, () => draw());

  function texture(path: string, face: Face): Texture {
    const name = textureText[basename(path)] ? basename(path) : `wall_${{ NO: "north", SO: "south", WE: "west", EA: "east" }[face]}.xpm`;
    let t = textureCache.get(name);
    if (!t) { t = parseXpm(textureText[name]); textureCache.set(name, t); }
    return t;
  }

  function load(name: string): boolean {
    try {
      const m = parseCub(mapText[name]);
      const missing = FACES.filter((f) => !textureText[basename(m.textures[f])]).map((f) => basename(m.textures[f]));
      map = m;
      mapName = name;
      tex = Object.fromEntries(FACES.map((f) => [f, texture(m.textures[f], f)])) as Record<Face, Texture>;
      reset();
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
    const s = map.start;
    player = { x: (s.x << 6) + SIZE / 2, y: (s.y << 6) + SIZE / 2, angle: startAngle(s.dir) };
  }

  function showError(msg: string): void {
    ui.error.textContent = msg;
    ui.error.hidden = !msg;
  }

  // Map picker: the repo's valid maps plus anything dropped on the page.
  const picker = ui.hud.querySelector<HTMLElement>("[data-maps]")!;
  function buttons(): void {
    picker.replaceChildren(...Object.keys(mapText).map((n) => {
      const b = Object.assign(document.createElement("button"), { type: "button", textContent: n.replace(/\.cub$/, "") });
      b.setAttribute("aria-pressed", String(n === mapName));
      b.addEventListener("click", () => { load(n); canvas.focus(); });
      return b;
    }));
  }

  function tryMove(dx: number, dy: number): void {
    // Like move.c, refuse to step into a wall, but per axis, so you slide.
    const sx = Math.sign(dx) * RADIUS, sy = Math.sign(dy) * RADIUS;
    if (!isWall(map, player.x + dx + sx, player.y) && !isWall(map, player.x + dx + sx, player.y + RADIUS) && !isWall(map, player.x + dx + sx, player.y - RADIUS)) player.x += dx;
    if (!isWall(map, player.x, player.y + dy + sy) && !isWall(map, player.x + RADIUS, player.y + dy + sy) && !isWall(map, player.x - RADIUS, player.y + dy + sy)) player.y += dy;
  }

  function update(dt: number): void {
    const run = keys.has("ShiftLeft") || keys.has("ShiftRight") ? 1.8 : 1;
    if (keys.has("ArrowLeft")) player.angle = trim(player.angle - TURN_SPEED * dt);
    if (keys.has("ArrowRight")) player.angle = trim(player.angle + TURN_SPEED * dt);
    let fwd = 0, side = 0;
    if (keys.has("KeyW") || keys.has("ArrowUp")) fwd += 1;
    if (keys.has("KeyS") || keys.has("ArrowDown")) fwd -= 1;
    if (keys.has("KeyD")) side += 1;
    if (keys.has("KeyA")) side -= 1;
    fwd += touch.fwd;
    if (fwd || side) {
      const len = Math.hypot(fwd, side) || 1;
      const step = (MOVE_SPEED * run * dt) / Math.max(1, len);
      const c = Math.cos(player.angle), s = Math.sin(player.angle);
      tryMove((c * fwd - s * side) * step, (s * fwd + c * side) * step);
    }
  }

  function draw(): void {
    frame = render(pixels, map, player, tex, shade);
    ctx.putImageData(image, 0, 0);
    if (minimap) drawMinimap();
  }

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
        ctx.fillStyle = c === "1" ? "#e8e0d0" : "#3a3550";
        ctx.fillRect(ox + x * cell, oy + y * cell, cell - (c === "1" ? 0 : 1), cell - (c === "1" ? 0 : 1));
      }
    const k = cell / SIZE;
    const px = ox + player.x * k, py = oy + player.y * k;
    ctx.strokeStyle = "rgba(255,210,80,.35)";
    ctx.beginPath();
    for (let i = 0; frame && i < frame.rays.length; i += 24) {
      const r = frame.rays[i];
      ctx.moveTo(px, py);
      ctx.lineTo(px + Math.cos(r.angle) * r.length * k, py + Math.sin(r.angle) * r.length * k);
    }
    ctx.stroke();
    ctx.fillStyle = "#ffcf40";
    ctx.beginPath();
    ctx.arc(px, py, Math.max(2.5, cell / 2.5), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Keyboard
  canvas.addEventListener("keydown", (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    keys.add(e.code);
    if (e.code.startsWith("Arrow") || e.code === "Space") e.preventDefault();
    if (e.repeat) return;
    switch (e.code) {
      case "KeyR": reset(); break;
      case "KeyM": minimap = !minimap; break;
      case "KeyF": shade = !shade; break;
      case "KeyP": capture.snapshot(`cub3d-${mapName.replace(/\.cub$/, "")}`); break;
      case "KeyV": setRec(capture.toggleRecording(`cub3d-${mapName.replace(/\.cub$/, "")}`)); break;
      case "Escape": if (!ui.capture.hidden) ui.capture.hidden = true; break;
      default: if (/^Digit[1-9]$/.test(e.code)) { const n = Object.keys(mapText)[Number(e.code[5]) - 1]; if (n) load(n); }
    }
    syncToggles();
  });
  canvas.addEventListener("keyup", (e) => keys.delete(e.code));
  canvas.addEventListener("blur", () => keys.clear());

  // Mouse look with pointer lock (click to capture, Esc to release)
  canvas.addEventListener("click", () => { canvas.focus(); if (matchMedia("(pointer: fine)").matches) canvas.requestPointerLock?.(); });
  document.addEventListener("mousemove", (e) => {
    if (document.pointerLockElement === canvas) player.angle = trim(player.angle + e.movementX * MOUSE_TURN);
  });

  // Touch: drag sideways to turn, up/down to walk
  const touch = { id: -1, x: 0, y: 0, fwd: 0 };
  canvas.addEventListener("pointerdown", (e) => {
    canvas.focus();
    if (e.pointerType !== "touch") return;
    Object.assign(touch, { id: e.pointerId, x: e.clientX, y: e.clientY, fwd: 0 });
  });
  canvas.addEventListener("pointermove", (e) => {
    if (e.pointerId !== touch.id) return;
    player.angle = trim(player.angle + (e.clientX - touch.x) * 0.006);
    touch.x = e.clientX;
    touch.fwd = Math.max(-1, Math.min(1, (touch.y - e.clientY) / 60));
  });
  const endTouch = (e: PointerEvent) => { if (e.pointerId === touch.id) Object.assign(touch, { id: -1, fwd: 0 }); };
  canvas.addEventListener("pointerup", endTouch);
  canvas.addEventListener("pointercancel", endTouch);

  // Toolbar
  const recBtn = ui.hud.querySelector<HTMLElement>("[data-rec]")!;
  const setRec = (on: boolean) => { recBtn.setAttribute("aria-pressed", String(on)); recBtn.textContent = on ? "Stop" : "Record"; };
  const syncToggles = () => {
    ui.hud.querySelector("[data-minimap]")!.setAttribute("aria-pressed", String(minimap));
    ui.hud.querySelector("[data-shade]")!.setAttribute("aria-pressed", String(shade));
  };
  ui.hud.querySelector("[data-snap]")!.addEventListener("click", () => capture.snapshot(`cub3d-${mapName.replace(/\.cub$/, "")}`));
  recBtn.addEventListener("click", () => setRec(capture.toggleRecording(`cub3d-${mapName.replace(/\.cub$/, "")}`)));
  ui.hud.querySelector("[data-minimap]")!.addEventListener("click", () => { minimap = !minimap; syncToggles(); canvas.focus(); });
  ui.hud.querySelector("[data-shade]")!.addEventListener("click", () => { shade = !shade; syncToggles(); canvas.focus(); });
  ui.hud.querySelector("[data-reset]")!.addEventListener("click", () => { reset(); canvas.focus(); });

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
    if (map) { update(dt); draw(); }
    ui.info.textContent = map
      ? `${mapName}  x ${(player.x / SIZE).toFixed(1)}  y ${(player.y / SIZE).toFixed(1)}  ${Math.round((player.angle * 180) / Math.PI)}°  ${Math.round(fps)} fps`
      : "";
    requestAnimationFrame(loop);
  };

  const fromHash = decodeURIComponent(/map=([^&]+)/.exec(location.hash)?.[1] ?? "");
  if (!load(mapText[fromHash] ? fromHash : "example.cub")) load(Object.keys(mapText)[0]);
  syncToggles();
  canvas.focus();
  requestAnimationFrame(loop);

  // For tests: expose a tiny read-only probe and a deterministic step.
  (globalThis as Record<string, unknown>).__cub3d = {
    get map() { return mapName; },
    get player() { return { ...player }; },
    fov: DR * WIDTH,
    load,
  };
}
