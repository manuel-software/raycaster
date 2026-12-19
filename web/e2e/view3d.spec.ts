import { expect, test, type Page } from "@playwright/test";

// The 3D view is an extra option over the raycaster: not loaded until asked
// for, it draws the same map in first person and as a whole-map overview, and
// the raycaster comes back after the cycle. Controls keep moving the player.

async function colours(page: Page): Promise<number> {
  const png = await page.locator("#view3d").screenshot();
  return page.evaluate(async (b64) => {
    const img = new Image(); img.src = `data:image/png;base64,${b64}`; await img.decode();
    const c = document.createElement("canvas"); c.width = img.width; c.height = img.height;
    const x = c.getContext("2d")!; x.drawImage(img, 0, 0);
    const d = x.getImageData(0, 0, c.width, c.height).data, seen = new Set<number>();
    for (let i = 0; i < d.length; i += 4 * 11) seen.add((d[i] >> 4) << 8 | (d[i + 1] >> 4) << 4 | d[i + 2] >> 4);
    return seen.size;
  }, png.toString("base64"));
}

test("3D view: first person, overview, back to the raycaster @mobile", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto("demo/#map=bonus.cub&x=200&y=160&a=1.000");
  await expect(page.locator("#view3d")).toHaveCount(0);
  expect(await page.evaluate(() => [...document.scripts].some((s) => s.src.endsWith("view3d.js")))).toBe(false);

  const btn = page.locator("[data-view3d]");
  await btn.click();
  await expect(page.locator("body")).toHaveAttribute("data-view", "3d");
  await expect(page.locator("#view3d")).toBeVisible();
  await page.waitForTimeout(600);
  expect(await colours(page)).toBeGreaterThan(30);

  await btn.click();
  await expect(page.locator("body")).toHaveAttribute("data-view", "overview");
  await page.waitForTimeout(600);
  expect(await colours(page)).toBeGreaterThan(30);

  await btn.click();
  await expect(page.locator("body")).toHaveAttribute("data-view", "2d");
  await expect(page.locator("#view3d")).toBeHidden();
  expect(errors).toEqual([]);
});

test("3D view keeps the game controls", async ({ page }) => {
  await page.goto("demo/#map=bonus.cub&x=200&y=160&a=1.000");
  await page.locator("[data-view3d]").click();
  await expect(page.locator("body")).toHaveAttribute("data-view", "3d");
  const before = await page.evaluate(() => (globalThis as unknown as { __cub3d: { player: { x: number; y: number } } }).__cub3d.player);
  await page.locator("canvas").first().focus();
  await page.keyboard.down("KeyW"); await page.waitForTimeout(300); await page.keyboard.up("KeyW");
  const after = await page.evaluate(() => (globalThis as unknown as { __cub3d: { player: { x: number; y: number } } }).__cub3d.player);
  expect(Math.hypot(after.x - before.x, after.y - before.y)).toBeGreaterThan(5);
});
