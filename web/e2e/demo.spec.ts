import { expect, test, type Page } from "@playwright/test";

type Probe = { map: string; player: { x: number; y: number; angle: number } };
const probe = (page: Page) => page.evaluate(() => {
  const c = (globalThis as unknown as { __cub3d: Probe }).__cub3d;
  return { map: c.map, player: { ...c.player } };
});

// Fraction of canvas pixels that are not the ceiling or floor colour:
// > 0 means walls were drawn.
const wallShare = (page: Page) => page.evaluate(() => {
  const c = document.querySelector("canvas")!;
  const d = c.getContext("2d")!.getImageData(0, 0, c.width, c.height).data;
  const sky = [135, 206, 235], sand = [202, 164, 114];
  let walls = 0;
  for (let i = 0; i < d.length; i += 4 * 97) {
    const px = [d[i], d[i + 1], d[i + 2]];
    if (![sky, sand].some((k) => k.every((v, j) => Math.abs(v - px[j]) < 3))) walls++;
  }
  return walls / (d.length / (4 * 97));
});

test.describe("browser demo", () => {
  let errors: string[];
  test.beforeEach(async ({ page }) => {
    errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
    await page.goto("demo/");
    await expect(page.locator("canvas")).toBeVisible();
    await page.waitForFunction(() => "__cub3d" in globalThis);
  });
  test.afterEach(() => expect(errors).toEqual([]));

  test("draws the example map facing north @mobile", async ({ page }) => {
    const s = await probe(page);
    expect(s.map).toBe("example.cub");
    expect(s.player.angle).toBeCloseTo((3 * Math.PI) / 2, 5);
    const share = await wallShare(page);
    expect(share).toBeGreaterThan(0.1);
    expect(share).toBeLessThan(0.9);
  });

  test("W walks forward and a wall stops you", async ({ page }) => {
    const before = await probe(page);
    await page.locator("canvas").focus();
    await page.keyboard.down("KeyW");
    await page.waitForTimeout(4500); // 11 tiles of corridor at 180 units/s
    const stopped = await probe(page);
    await page.waitForTimeout(500);
    const after = await probe(page);
    await page.keyboard.up("KeyW");
    expect(stopped.player.y).toBeLessThan(before.player.y - 64);
    expect(after.player.y).toBeCloseTo(stopped.player.y, 3); // pressed against the wall
  });

  test("arrows turn, r resets", async ({ page }) => {
    await page.locator("canvas").focus();
    await page.keyboard.down("ArrowRight");
    await page.waitForTimeout(400);
    await page.keyboard.up("ArrowRight");
    expect((await probe(page)).player.angle).not.toBeCloseTo((3 * Math.PI) / 2, 2);
    await page.keyboard.press("KeyR");
    expect((await probe(page)).player.angle).toBeCloseTo((3 * Math.PI) / 2, 5);
  });

  test("map buttons switch maps and update the address", async ({ page }) => {
    await page.getByRole("button", { name: "cube", exact: true }).click();
    expect((await probe(page)).map).toBe("cube.cub");
    await expect(page).toHaveURL(/#map=cube\.cub$/);
    await page.reload();
    await page.waitForFunction(() => "__cub3d" in globalThis);
    expect((await probe(page)).map).toBe("cube.cub");
  });

  test("an invalid dropped map shows an Error like the C binary", async ({ page }) => {
    const dt = await page.evaluateHandle(() => {
      const d = new DataTransfer();
      d.items.add(new File(["NO a\nSO b\nWE c\nEA d\nF 1,2,3\nC 1,2,3\n\n111\n1N0\n111\n"], "open.cub"));
      return d;
    });
    await page.dispatchEvent("body", "drop", { dataTransfer: dt });
    await expect(page.locator("#error")).toContainText("Error");
    await expect(page.locator("#error")).toContainText("not closed");
  });

  test("snapshot downloads a PNG", async ({ page }) => {
    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: "Snapshot" }).click();
    expect((await download).suggestedFilename()).toMatch(/^cub3d-example-.*\.png$/);
    await expect(page.locator("#capture img")).toBeVisible();
  });

  test("serves the expected build", async ({ page, request }) => {
    const v = await (await request.get("demo/version.json")).json();
    await expect(page.locator("[data-version]")).toHaveText(v.version);
    if (process.env.EXPECT_SHA) expect(v.sha).toBe(process.env.EXPECT_SHA);
  });
});
