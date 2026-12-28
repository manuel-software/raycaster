import { expect, test, type Page } from "@playwright/test";

// Quest mode: generated levels, enemies, combat, items, progress.
type Cell = { x: number; y: number };
type State = {
  level: number; phase: string; hp: number; armor: number; ammo: number; weapon: string; weapons: string[];
  doors: number; opened: number; enemies: number; foes: number[]; items: string[]; z: number; safe: boolean;
  exit: Cell; doorCells: Cell[]; start: Cell; save: { unlocked: number; deepest: number }; kills: number;
};
const q = (page: Page) => page.evaluate(() => (globalThis as any).__raycaster.quest.state as State);
const run = (page: Page, fn: string, ...args: unknown[]) =>
  page.evaluate(([fn, args]) => (globalThis as any).__raycaster.quest[fn as string](...(args as unknown[])), [fn, args] as const);
const ANGLE: Record<string, number> = { "1,0": 0, "-1,0": Math.PI, "0,1": Math.PI / 2, "0,-1": (3 * Math.PI) / 2 };

// Stand on the floor next to `c`, facing it, and press E.
async function use(page: Page, grid: string[], c: Cell) {
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const x = c.x - dx, y = c.y - dy;
    if (grid[y]?.[x] !== "0" && grid[y]?.[x] !== "O") continue;
    await page.evaluate(([x, y, a]) => (globalThis as any).__raycaster.place(x, y, a), [x, y, ANGLE[`${dx},${dy}`]]);
    await page.keyboard.press("KeyE");
    return;
  }
  throw new Error(`no floor next to ${c.x},${c.y}`);
}

async function open(page: Page, level: number, calm = true) {
  await page.goto(`demo/#quest=${level}`);
  await page.reload();
  await page.waitForFunction(() => (globalThis as any).__raycaster?.quest.state);
  if (calm) await page.evaluate(() => { (globalThis as any).__raycaster.quest.calm = true; });
  await page.locator("canvas").focus();
}

test.describe("quest", () => {
  let errors: string[];
  test.beforeEach(({ page }) => {
    errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
  });
  test.afterEach(() => expect(errors).toEqual([]));

  test("opens from the toolbar at level 1 with a HUD @mobile", async ({ page }) => {
    await page.goto("demo/");
    await page.getByRole("button", { name: "Quest", exact: true }).click();
    await expect(page).toHaveURL(/#quest=1$/);
    const s = await q(page);
    expect(s).toMatchObject({ level: 1, phase: "play", hp: 100, weapon: "fists", opened: 0 });
    await expect(page.locator("[data-q-level]")).toHaveText("Level 1");
    await expect(page.locator("[data-q-doors]")).toHaveText(`Doors 0/${s.doors}`);
    await expect(page.locator("#status")).toContainText("open all");
  });

  test("levels are the same every time, closed, connected, and grow harder", async ({ page }) => {
    await page.goto("demo/");
    await page.waitForFunction(() => "__raycaster" in globalThis);
    const levels = await page.evaluate(() => Array.from({ length: 15 }, (_, i) => (globalThis as any).__raycaster.quest.generate(i + 1)));
    expect(await run(page, "generate", 4)).toEqual(levels[3]);
    let prev = levels[0];
    for (const l of levels) {
      const g: string[] = l.grid, H = g.length, W = g[0].length;
      expect(g[0]).toMatch(/^1+$/); expect(g[H - 1]).toMatch(/^1+$/);
      expect(g.every((r) => r[0] === "1" && r[W - 1] === "1")).toBe(true);
      expect(g[l.exit.y][l.exit.x]).toBe("X");
      expect(l.doors.length).toBeGreaterThan(0);
      // Breadth-first from the start through floor and doors reaches every open cell.
      const seen = new Set([`${l.start.x},${l.start.y}`]), todo = [l.start];
      while (todo.length) {
        const c = todo.pop()!;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const k = `${c.x + dx},${c.y + dy}`;
          if (g[c.y + dy][c.x + dx] !== "1" && !seen.has(k)) { seen.add(k); todo.push({ x: c.x + dx, y: c.y + dy }); }
        }
      }
      const open = g.join("").replace(/1/g, "").length;
      expect(seen.size).toBe(open);
      expect(l.w).toBeGreaterThanOrEqual(prev.w);
      expect(l.enemies).toBeGreaterThanOrEqual(prev.enemies);
      expect(Math.max(...l.hp)).toBeGreaterThanOrEqual(Math.max(...prev.hp));
      prev = l;
    }
    expect(levels[14].enemies).toBeGreaterThan(levels[0].enemies * 3);
  });

  test("the exit stays sealed until every door is open, then the level is cleared", async ({ page }) => {
    await open(page, 1);
    const s = await q(page);
    const grid: string[] = await run(page, "grid");
    await use(page, grid, s.exit);
    expect((await q(page)).phase).toBe("play");
    await expect(page.locator("#status")).toContainText("sealed");
    for (const [i, d] of s.doorCells.entries()) {
      await use(page, grid, d);
      expect((await q(page)).opened).toBe(i + 1);
    }
    await expect(page.locator("[data-q-doors]")).toHaveText(`Doors ${s.doors}/${s.doors}`);
    await use(page, grid, s.exit);
    const won = await q(page);
    expect(won.phase).toBe("won");
    expect(won.save.unlocked).toBe(2);
    await expect(page.locator("#qcard")).toContainText("Level 1 cleared");
    await page.getByRole("button", { name: "Next level" }).click();
    expect((await q(page)).level).toBe(2);
    await expect(page).toHaveURL(/#quest=2$/);
    // Progress stays: the Quest button reopens the furthest level.
    await page.getByRole("button", { name: "example", exact: true }).click();
    await page.getByRole("button", { name: "Quest", exact: true }).click();
    expect((await q(page)).level).toBe(2);
  });

  test("sword and gun hit enemies, and enemies fall", async ({ page }) => {
    await open(page, 3); // from level 2 on you carry a sword and a gun
    await run(page, "clear");
    await run(page, "spawn", "grunt", 1.2);
    expect((await q(page)).weapon).toBe("sword");
    await page.keyboard.press("KeyJ");
    expect((await q(page)).foes[0]).toBeLessThan(40);
    await page.waitForTimeout(500);
    await page.keyboard.press("KeyJ");
    expect(await q(page)).toMatchObject({ enemies: 0, kills: 1 });
    await page.keyboard.press("Digit3");
    await run(page, "spawn", "grunt", 1.2);
    await page.waitForTimeout(500); // the sword's swing cooldown
    await page.keyboard.press("Enter");
    const s = await q(page);
    expect(s.weapon).toBe("gun");
    expect(s.ammo).toBe(11);
    expect(s.foes[0]).toBeLessThan(40);
  });

  test("enemies chase and hit you; a dodge makes you safe for a moment", async ({ page }) => {
    await open(page, 1, false);
    await run(page, "clear");
    await run(page, "spawn", "grunt", 2.5);
    await expect.poll(async () => (await q(page)).hp, { timeout: 5000 }).toBeLessThan(100);
    await page.keyboard.press("KeyQ");
    expect((await q(page)).safe).toBe(true);
  });

  test("jump lifts you off the floor and lands you again", async ({ page }) => {
    await open(page, 1);
    await page.keyboard.press("Space");
    await expect.poll(async () => (await q(page)).z).toBeGreaterThan(10);
    await expect.poll(async () => (await q(page)).z).toBe(0);
  });

  test("health packs heal and shields add armour", async ({ page }) => {
    await open(page, 1);
    await run(page, "clear");
    await run(page, "hurt", 50);
    expect((await q(page)).hp).toBe(50);
    await run(page, "spawn", "health", 0.3);
    await run(page, "spawn", "shield", 0.3);
    await page.keyboard.down("KeyW");
    await page.waitForTimeout(150);
    await page.keyboard.up("KeyW");
    expect(await q(page)).toMatchObject({ hp: 85, armor: 25 });
    await run(page, "hurt", 30); // armour takes two thirds
    expect(await q(page)).toMatchObject({ hp: 75, armor: 5 });
  });

  test("falling shows Retry, which restarts the level @mobile", async ({ page }) => {
    await open(page, 2);
    await run(page, "hurt", 500);
    await expect(page.locator("#qcard")).toContainText("You fell on level 2");
    await page.getByRole("button", { name: "Retry" }).click();
    expect(await q(page)).toMatchObject({ level: 2, phase: "play", hp: 100 });
  });

  test("touch: Attack, Jump and Dodge buttons @mobile", async ({ page, isMobile }) => {
    test.skip(!isMobile, "touch controls are shown on touch screens");
    await open(page, 3);
    await run(page, "clear");
    await run(page, "spawn", "grunt", 1.2);
    for (const name of ["Attack", "Jump", "Dodge", "Swap", "Use"]) await expect(page.getByRole("button", { name, exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Attack" }).dispatchEvent("pointerdown");
    expect((await q(page)).foes[0]).toBeLessThan(40);
    await page.getByRole("button", { name: "Jump" }).dispatchEvent("pointerdown");
    await expect.poll(async () => (await q(page)).z).toBeGreaterThan(0);
    await page.getByRole("button", { name: "Dodge" }).dispatchEvent("pointerdown");
    expect((await q(page)).safe).toBe(true);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(1);
  });
});
