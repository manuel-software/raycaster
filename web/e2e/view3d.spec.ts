import { expect, test, type Page } from "@playwright/test";

type Probe = {
  player: { x: number; y: number; angle: number };
  view3d: boolean;
  place(x: number, y: number, a: number): void;
  load(name: string): boolean;
  quest: { start(n: number): void; set calm(v: boolean) };
};
const cub = (page: Page) => page.evaluateHandle(() => (globalThis as unknown as { __cub3d: Probe }).__cub3d);

// A small fingerprint of the visible frame: distinct colours and a coarse hash.
const frame = (page: Page) => page.evaluate(() => {
  const c = document.querySelector("canvas")!;
  const d = c.getContext("2d")!.getImageData(0, 0, c.width, c.height).data;
  const seen = new Set<number>();
  let hash = 0;

  for (let i = 0; i < d.length; i += 4 * 61) {
    const v = (d[i] << 16) | (d[i + 1] << 8) | d[i + 2];
    seen.add(v);
    hash = (hash * 31 + v) >>> 0;
  }

  return { colours: seen.size, hash };
});

test.describe("3D view", () => {
  let errors: string[];

  test.beforeEach(async ({ page }) => {
    errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
    await page.goto("demo/#map=bonus.cub");
    await expect(page.locator("canvas")).toBeVisible();
    await page.waitForFunction(() => "__cub3d" in globalThis);
    await (await cub(page)).evaluate((c) => c.place(1, 6, 0));
  });

  test.afterEach(() => expect(errors).toEqual([]));

  test("draws the same spot in 3D and goes back to 2D @mobile", async ({ page }) => {
    await page.waitForTimeout(200);
    const flat = await frame(page);
    const button = page.getByRole("button", { name: "3D", exact: true });
    await button.click();
    await expect(button).toHaveAttribute("aria-pressed", "true");
    await expect.poll(async () => (await cub(page)).evaluate((c) => c.view3d)).toBe(true);
    await expect.poll(async () => (await frame(page)).hash, { timeout: 15_000 }).not.toBe(flat.hash);
    expect((await frame(page)).colours).toBeGreaterThan(20);

    await button.click();
    await expect(button).toHaveAttribute("aria-pressed", "false");
    await expect.poll(async () => (await frame(page)).hash).toBe(flat.hash);
  });

  test("the game keeps running in 3D: walking moves the player", async ({ page }) => {
    await page.keyboard.press("KeyT");
    await expect.poll(async () => (await cub(page)).evaluate((c) => c.view3d)).toBe(true);
    const before = await (await cub(page)).evaluate((c) => c.player.x);
    await page.locator("canvas").first().focus();
    await page.keyboard.down("KeyW");
    await page.waitForTimeout(400);
    await page.keyboard.up("KeyW");
    expect(await (await cub(page)).evaluate((c) => c.player.x)).toBeGreaterThan(before + 20);
  });

  test("a shared link reopens the 3D view", async ({ page }) => {
    await page.goto("demo/#map=bonus.cub&x=96&y=416&a=0&m=3d");
    await page.reload();
    await page.waitForFunction(() => "__cub3d" in globalThis);
    await expect.poll(async () => (await cub(page)).evaluate((c) => c.view3d), { timeout: 15_000 }).toBe(true);
    await expect(page.getByRole("button", { name: "3D", exact: true })).toHaveAttribute("aria-pressed", "true");
  });

  test("quest levels render in 3D with the HUD on top", async ({ page }) => {
    await (await cub(page)).evaluate((c) => { c.quest.start(1); c.quest.calm = true; });
    await page.getByRole("button", { name: "3D", exact: true }).click();
    await expect.poll(async () => (await cub(page)).evaluate((c) => c.view3d)).toBe(true);
    await expect.poll(async () => (await frame(page)).colours, { timeout: 15_000 }).toBeGreaterThan(20);
  });

  test("snapshot captures the 3D view as a 4K PNG", async ({ page }) => {
    await page.getByRole("button", { name: "3D", exact: true }).click();
    await expect.poll(async () => (await cub(page)).evaluate((c) => c.view3d)).toBe(true);
    await page.getByRole("button", { name: "Snapshot" }).click();
    const img = page.getByTestId("capture-sheet").locator("img");
    await expect(img).toBeVisible();
    const size = await img.evaluate((i: HTMLImageElement) => i.decode().then(() => Math.max(i.naturalWidth, i.naturalHeight)));
    expect(size).toBe(3840);
  });
});
