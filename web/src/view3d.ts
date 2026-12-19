// The 3D view: the same .cub map (or quest level) as real geometry, an extra
// option next to the raycaster. Walls use the map's XPM textures per face, as
// the raycaster does; closed doors are panels; orbs glow; the player carries a
// torch. Loaded only when 3D is pressed. Built in code: no files, no network.
import * as THREE from "three";
import { createKit, webglAvailable, type Kit } from "./vendor/scene-kit/index";
import type { Texture } from "./xpm";

export type Face = "NO" | "SO" | "WE" | "EA";
export interface World { grid: string[]; floor: number; ceiling: number; tex: Record<Face, Texture>; door?: Texture; exit?: Texture }
export interface Thing { x: number; y: number }
export interface View { x: number; y: number; angle: number; z?: number }

const TILE = 64;
const WALL_H = 1;

function toTexture(t: Texture): THREE.DataTexture {
  const bytes = new Uint8Array(t.px.length * 4);
  bytes.set(new Uint8Array(t.px.buffer, t.px.byteOffset, t.px.byteLength));
  const d = new THREE.DataTexture(bytes, t.w, t.h, THREE.RGBAFormat);
  d.colorSpace = THREE.SRGBColorSpace;
  d.magFilter = THREE.NearestFilter;
  d.minFilter = THREE.NearestMipmapLinearFilter;
  d.generateMipmaps = true;
  d.flipY = true;
  d.needsUpdate = true;
  return d;
}

// One quad per exposed wall face, grouped by which texture the raycaster would
// draw on it: looking north you see a wall's south face with the NO texture.
function walls(grid: string[]): Record<Face, THREE.BufferGeometry> {
  const solid = (x: number, y: number) => { const c = grid[y]?.[x]; return c === "1" || c === " " || c === undefined; };
  const buf: Record<Face, number[]> = { NO: [], SO: [], WE: [], EA: [] };
  const uv: Record<Face, number[]> = { NO: [], SO: [], WE: [], EA: [] };
  const quad = (f: Face, a: number[], b: number[]) => {
    // a, b: bottom corners left-to-right as seen from the open side
    const [ax, az] = a, [bx, bz] = b;
    buf[f].push(ax, 0, az, bx, 0, bz, bx, WALL_H, bz, ax, 0, az, bx, WALL_H, bz, ax, WALL_H, az);
    uv[f].push(0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1);
  };
  for (let y = 0; y < grid.length; y++) for (let x = 0; x < grid[y].length; x++) {
    if (grid[y][x] !== "1") continue;
    if (!solid(x, y + 1)) quad("NO", [x + 1, y + 1], [x, y + 1]); // south face, seen looking north
    if (!solid(x, y - 1)) quad("SO", [x, y], [x + 1, y]);
    if (!solid(x + 1, y)) quad("WE", [x + 1, y], [x + 1, y + 1]); // east face, seen looking west
    if (!solid(x - 1, y)) quad("EA", [x, y + 1], [x, y]);
  }
  const out = {} as Record<Face, THREE.BufferGeometry>;
  for (const f of ["NO", "SO", "WE", "EA"] as Face[]) {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(buf[f], 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uv[f], 2));
    g.computeVertexNormals();
    out[f] = g;
  }
  return out;
}

function aim(kit: Kit, centre: THREE.Vector3, radius: number, dir: THREE.Vector3) {
  const c = kit.camera, v = (c.fov * Math.PI) / 360, h = Math.atan(Math.tan(v) * c.aspect);
  const dist = (radius * 1.05) / Math.sin(Math.min(v, h));
  c.position.copy(centre).add(dir.clone().normalize().multiplyScalar(dist));
  c.lookAt(centre);
  kit.controls?.target.copy(centre);
  kit.controls?.update();
}

export function mount(host: HTMLElement) {
  if (!webglAvailable()) return null;
  const stage = createKit({ host, background: 0x000000, fov: 60, orbit: { target: new THREE.Vector3(), minDistance: 2, maxDistance: 80 } });
  stage.controls!.enabled = false; // first person: the game moves the camera
  const low = !stage.budget.antialias;
  let overview = false;
  let centre = new THREE.Vector3(), radius = 5;
  let ceilingMesh: THREE.Mesh | null = null;
  const hemi = new THREE.HemisphereLight(0xb8c4ff, 0x2a2018, 0.35);
  const marker = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.45, 12), new THREE.MeshStandardMaterial({ color: 0x3d8bff, emissive: 0x1d4fd8, emissiveIntensity: 1.5 }));
  marker.rotation.z = -Math.PI / 2; // tip along +x, then turned by the player angle
  const markerPivot = new THREE.Group(); markerPivot.add(marker); markerPivot.visible = false;
  const { scene, camera } = stage;
  scene.add(hemi, markerPivot);
  const torch = new THREE.PointLight(0xffc27a, 2.2, 7, 1.4);
  scene.add(torch);
  let group = new THREE.Group();
  scene.add(group);
  const textures = new Map<Texture, THREE.DataTexture>();
  const tx = (t: Texture) => { let d = textures.get(t); if (!d) { d = toTexture(t); textures.set(t, d); } return d; };
  let key = "";
  let fogColor = new THREE.Color(0);

  const orbMat = new THREE.MeshStandardMaterial({ color: 0xffe08a, emissive: 0xffc040, emissiveIntensity: 2.2 });
  const orbGeo = new THREE.IcosahedronGeometry(0.13, 2);
  const foeMat = new THREE.MeshStandardMaterial({ color: 0xc0392b, roughness: 0.6 });
  const foeGeo = new THREE.CapsuleGeometry(0.18, 0.4, 4, 10);
  const orbs: THREE.Mesh[] = [], foes: THREE.Mesh[] = [];
  const orbLights: THREE.PointLight[] = [];

  function world(w: World) {
    const k = w.grid.join("\n") + w.floor + "," + w.ceiling;
    if (k === key) return;
    key = k;
    scene.remove(group);
    group.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); } });
    group = new THREE.Group(); scene.add(group);
    const geos = walls(w.grid);
    for (const f of ["NO", "SO", "WE", "EA"] as Face[]) group.add(new THREE.Mesh(geos[f], new THREE.MeshStandardMaterial({ map: tx(w.tex[f]), roughness: 0.9, side: THREE.DoubleSide })));
    const width = Math.max(...w.grid.map((r) => r.length)), height = w.grid.length;
    const plane = (color: number, y: number, flip: boolean) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshStandardMaterial({ color, roughness: 1, side: THREE.DoubleSide }));
      m.rotation.x = flip ? Math.PI / 2 : -Math.PI / 2; m.position.set(width / 2, y, height / 2); group.add(m);
      return m;
    };
    plane(w.floor, 0, false);
    ceilingMesh = plane(w.ceiling, WALL_H, true);
    centre = new THREE.Vector3(width / 2, 0, height / 2); radius = Math.hypot(width, height) / 2;
    if (overview) setOverview(true);
    for (let y = 0; y < height; y++) for (let x = 0; x < w.grid[y].length; x++) {
      const c = w.grid[y][x];
      const t = c === "D" ? w.door : c === "X" ? w.exit : undefined;
      if (!t) continue;
      // a door panel across the cell, oriented along the corridor it closes
      const ns = w.grid[y][x - 1] === "1" && w.grid[y][x + 1] === "1";
      const box = new THREE.Mesh(new THREE.BoxGeometry(ns ? 1 : 0.12, WALL_H, ns ? 0.12 : 1), new THREE.MeshStandardMaterial({ map: tx(t), roughness: 0.7 }));
      box.position.set(x + 0.5, WALL_H / 2, y + 0.5);
      group.add(box);
    }
    fogColor = new THREE.Color(w.ceiling).multiplyScalar(0.25);
    scene.background = fogColor;
    scene.fog = new THREE.Fog(fogColor, 1.5, low ? 7 : 11);
  }

  // Overview: the whole level from above, ceiling off, drag to turn, pinch to zoom.
  function setOverview(on: boolean) {
    overview = on;
    if (ceilingMesh) ceilingMesh.visible = !on;
    markerPivot.visible = on;
    hemi.intensity = on ? 1.4 : 0.35;
    stage.controls!.enabled = on;
    scene.fog = on ? null : (scene.fog ?? null);
    if (on) { camera.fov = 50; camera.updateProjectionMatrix(); aim(stage, centre, radius, new THREE.Vector3(0.35, 1.3, 1)); }
    else { camera.up.set(0, 1, 0); key = ""; }
  }

  function pool(list: THREE.Mesh[], n: number, geo: THREE.BufferGeometry, mat: THREE.Material) {
    while (list.length < n) { const m = new THREE.Mesh(geo, mat); scene.add(m); list.push(m); }
    list.forEach((m, i) => (m.visible = i < n));
  }


  return {
    world,
    frame(p: View, orbList: Thing[], foeList: Thing[] = []) {
      const x = p.x / TILE, z = p.y / TILE, eye = 0.5 + (p.z ?? 0) / TILE;
      markerPivot.position.set(x, 0.35, z); markerPivot.rotation.y = -p.angle;
      if (!overview) {
        camera.position.set(x, eye, z);
        camera.lookAt(x + Math.cos(p.angle), eye, z + Math.sin(p.angle));
        // the raycaster's 60° is horizontal: keep it on any screen shape
        const v = (2 * Math.atan(Math.tan(Math.PI / 6) / camera.aspect) * 180) / Math.PI;
        if (Math.abs(camera.fov - v) > 0.01) { camera.fov = v; camera.updateProjectionMatrix(); }
      }
      torch.position.set(x, eye + 0.1, z);
      pool(orbs, orbList.length, orbGeo, orbMat);
      const t = performance.now() / 1000;
      orbList.forEach((o, i) => { orbs[i].position.set(o.x / TILE, 0.45 + Math.sin(t * 2 + i) * 0.05, o.y / TILE); orbs[i].rotation.y = t + i; });
      const lights = Math.min(orbList.length, low ? 0 : 3);
      while (orbLights.length < lights) { const l = new THREE.PointLight(0xffc040, 0.8, 2.5); scene.add(l); orbLights.push(l); }
      orbLights.forEach((l, i) => { l.visible = i < lights; if (i < lights) l.position.set(orbList[i].x / TILE, 0.5, orbList[i].y / TILE); });
      pool(foes, foeList.length, foeGeo, foeMat);
      foeList.forEach((f, i) => foes[i].position.set(f.x / TILE, 0.4, f.y / TILE));
      stage.invalidate();
    },
    overview: (on: boolean) => setOverview(on),
    get isOverview() { return overview; },
    renderNow: () => stage.render(),
    dispose() { textures.forEach((d) => d.dispose()); stage.dispose(); },
  };
}

Object.assign(globalThis, { cub3d3d: { mount } });
