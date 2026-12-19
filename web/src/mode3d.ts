// "3D" view: the same map, textures, doors and sprites as real geometry, seen
// from the 2D game's player. The game loop, input, HUD and capture stay in
// main.ts: each frame it calls draw() and copies this canvas into its own.
// Bundled on its own (dist/mode3d.js) and loaded only when "3D" is pressed.

import * as THREE from "three";
import { createKit, type Kit } from "./vendor/scene-kit/index";
import type { CubMap, Face } from "./cub";
import type { Player, Sprite } from "./engine";
import type { Texture } from "./xpm";

export interface View3dState {
  map: CubMap;
  player: Player;
  tex: Record<Face, Texture>;
  door?: Texture;
  sprite?: Texture;
  sprites: Sprite[];
  cells?: Record<string, Texture>;
  shade: boolean;
}

export interface View3d {
  readonly canvas: HTMLCanvasElement;
  /** Render one frame at width x height (the 2D canvas's backing size). */
  draw(s: View3dState, width: number, height: number): void;
  dispose(): void;
}

const TILE = 64; // world units per cell in the 2D engine
const HFOV = 60; // the raycaster's horizontal field of view
const SOLID = new Set(["1", "D", "X"]);

const color = (rgb: number) => new THREE.Color().setRGB(((rgb >> 16) & 255) / 255, ((rgb >> 8) & 255) / 255, (rgb & 255) / 255, THREE.SRGBColorSpace);

function textureOf(cache: WeakMap<Texture, THREE.Texture>, t: Texture): THREE.Texture {
  let out = cache.get(t);

  if (!out) {
    // Row 0 of the XPM is the top; WebGL's v = 0 is the bottom.
    const data = new Uint8Array(t.w * t.h * 4);
    const src = new Uint8Array(t.px.buffer, t.px.byteOffset, t.px.byteLength);

    for (let y = 0; y < t.h; y++) data.set(src.subarray(y * t.w * 4, (y + 1) * t.w * 4), (t.h - 1 - y) * t.w * 4);

    // Magenta is the colour key (KEY in engine.ts): make it transparent.
    for (let i = 0; i < data.length; i += 4)
      if (data[i] === 255 && data[i + 1] === 0 && data[i + 2] === 255) data[i + 3] = 0;
    out = new THREE.DataTexture(data, t.w, t.h, THREE.RGBAFormat);
    out.magFilter = THREE.NearestFilter;
    out.minFilter = THREE.NearestMipmapLinearFilter;
    out.generateMipmaps = true;
    out.colorSpace = THREE.SRGBColorSpace;
    out.needsUpdate = true;
    cache.set(t, out);
  }

  return out;
}

// One quad per visible wall face: faces between two solid cells are skipped.
// u follows the world axis on every face and v = 1 is the top, as in engine.ts.
function quad(pos: number[], uv: number[], idx: number[], a: number[], b: number[]) {
  const i = pos.length / 3;
  pos.push(a[0], 0, a[1], b[0], 0, b[1], b[0], 1, b[1], a[0], 1, a[1]);
  uv.push(a[2], 0, b[2], 0, b[2], 1, a[2], 1);
  idx.push(i, i + 1, i + 2, i, i + 2, i + 3);
}

function buildWalls(s: View3dState, cache: WeakMap<Texture, THREE.Texture>): THREE.Group {
  const g = new THREE.Group();
  const groups = new Map<Texture, { pos: number[]; uv: number[]; idx: number[] }>();
  const at = (x: number, y: number) => s.map.grid[y]?.[x] ?? " ";
  const solid = (x: number, y: number) => SOLID.has(at(x, y)) || at(x, y) === " ";
  const add = (t: Texture, a: number[], b: number[]) => {
    let q = groups.get(t);

    if (!q) groups.set(t, (q = { pos: [], uv: [], idx: [] }));
    quad(q.pos, q.uv, q.idx, a, b);
  };

  for (let y = 0; y < s.map.height; y++)
    for (let x = 0; x < s.map.width; x++) {
      const c = at(x, y);

      if (!SOLID.has(c)) continue;

      const pick = (f: Face) => s.cells?.[c] ?? (c === "D" && s.door ? s.door : s.tex[f]);

      // Winding faces outward. EA on +x, WE on -x, SO on +y, NO on -y.
      if (!solid(x + 1, y)) add(pick("EA"), [x + 1, y + 1, 1], [x + 1, y, 0]);
      if (!solid(x - 1, y)) add(pick("WE"), [x, y, 0], [x, y + 1, 1]);
      if (!solid(x, y + 1)) add(pick("SO"), [x, y + 1, 0], [x + 1, y + 1, 1]);
      if (!solid(x, y - 1)) add(pick("NO"), [x + 1, y, 1], [x, y, 0]);
    }

  for (const [t, q] of groups) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(q.pos, 3));
    geo.setAttribute("uv", new THREE.Float32BufferAttribute(q.uv, 2));
    geo.setIndex(q.idx);
    geo.computeVertexNormals();
    g.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: textureOf(cache, t), side: THREE.DoubleSide })));
  }

  return g;
}

export function mount(host: HTMLElement): View3d {
  const kit: Kit = createKit({ host, fov: 60 });
  // Unlit, untoned colours: walls, floor and ceiling look as they do in 2D.
  // "Shading" becomes fog, the 3D form of the 2D distance dimming.
  kit.renderer.toneMapping = THREE.NoToneMapping;
  const cache = new WeakMap<Texture, THREE.Texture>();
  const scene = kit.scene;
  const fog = new THREE.Fog(0x000000, 1.5, 14);

  const floorMat = new THREE.MeshBasicMaterial();
  const ceilMat = new THREE.MeshBasicMaterial({ side: THREE.BackSide });
  const plane = new THREE.PlaneGeometry(1, 1);
  const floor = new THREE.Mesh(plane, floorMat);
  floor.rotation.x = -Math.PI / 2;
  const ceil = new THREE.Mesh(plane, ceilMat);
  ceil.rotation.x = -Math.PI / 2;
  ceil.position.y = 1;
  scene.add(floor, ceil);

  let walls: THREE.Group | null = null;
  let wallsKey = "";
  const spritePool: THREE.Sprite[] = [];

  const syncWalls = (s: View3dState) => {
    const key = `${s.map.width}x${s.map.height}:${s.map.grid.join("")}:${Object.values(s.tex).map((t) => t.w).join()}`;

    if (key === wallsKey && walls) return;

    if (walls) {
      scene.remove(walls);
      walls.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
    }

    walls = buildWalls(s, cache);
    wallsKey = key;
    scene.add(walls);
    floor.scale.set(s.map.width, s.map.height, 1);
    floor.position.set(s.map.width / 2, 0, s.map.height / 2);
    ceil.scale.copy(floor.scale);
    ceil.position.set(s.map.width / 2, 1, s.map.height / 2);
    floorMat.color = color(s.map.floor);
    ceilMat.color = color(s.map.ceiling);
  };

  const syncSprites = (s: View3dState) => {
    while (spritePool.length < s.sprites.length) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ alphaTest: 0.5 }));
      spritePool.push(sp);
      scene.add(sp);
    }

    spritePool.forEach((sp, i) => {
      const it = s.sprites[i];
      const t = it?.tex ?? s.sprite;
      sp.visible = !!it && !!t;

      if (!sp.visible) return;

      const k = it.scale ?? 1;
      sp.material.map = textureOf(cache, t!);
      sp.scale.set(k, k, 1);
      sp.position.set(it.x / TILE, (it.lift ?? 0) / TILE + k / 2, it.y / TILE);
    });
  };

  return {
    canvas: kit.canvas,
    draw(s, width, height) {
      syncWalls(s);
      syncSprites(s);

      const r = kit.renderer;
      const size = r.getSize(new THREE.Vector2());

      if (size.x !== width || size.y !== height || r.getPixelRatio() !== 1) {
        r.setPixelRatio(1);
        r.setSize(width, height, false);
      }

      const cam = kit.camera;
      const aspect = width / height;
      cam.aspect = aspect;
      cam.fov = Math.min(100, (2 * Math.atan(Math.tan((HFOV * Math.PI) / 360) / aspect) * 180) / Math.PI);
      cam.updateProjectionMatrix();

      const px = s.player.x / TILE, pz = s.player.y / TILE, eye = 0.5 + (s.player.z ?? 0) / TILE;
      cam.position.set(px, eye, pz);
      cam.lookAt(px + Math.cos(s.player.angle), eye, pz + Math.sin(s.player.angle));
      scene.fog = s.shade ? fog : null;
      kit.render();
    },
    dispose: () => kit.dispose(),
  };
}

declare global {
  interface Window { cub3d3d?: { mount: typeof mount } }
}

window.cub3d3d = { mount };
