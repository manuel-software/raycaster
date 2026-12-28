import { expect, test, type Page } from "@playwright/test";

type Probe = { map: string; player: { x: number; y: number; angle: number } };
const probe = (page: Page) => page.evaluate(() => {
  const c = (globalThis as unknown as { __raycaster: Probe }).__raycaster;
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
    await page.waitForFunction(() => "__raycaster" in globalThis);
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
    await page.waitForFunction(() => "__raycaster" in globalThis);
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

  test("snapshot saves a 4K PNG and opens the share sheet @mobile", async ({ page }) => {
    await page.getByRole("button", { name: "Snapshot" }).click();
    const sheet = page.getByTestId("capture-sheet");
    await expect(sheet.locator("img")).toBeVisible({ timeout: 20_000 }); // 4K PNG encode is slow on CI runners
    const size = await sheet.locator("img").evaluate((i: HTMLImageElement) => [i.naturalWidth, i.naturalHeight]);
    expect(size).toEqual([3840, 2560]);
    const download = page.waitForEvent("download");
    await sheet.getByTestId("save-file").click();
    expect((await download).suggestedFilename()).toMatch(/^raycaster-example-.*\.png$/);
    await expect(sheet.getByRole("link", { name: "WhatsApp" })).toHaveAttribute("href", /wa\.me/);
  });

  test("records a video", async ({ page }) => {
    await page.getByRole("button", { name: "Record" }).click();
    await page.waitForTimeout(1200);
    await page.getByRole("button", { name: "Stop" }).click();
    const video = page.getByTestId("capture-sheet").locator("video");
    await expect(video).toBeVisible();
    const bytes = await video.evaluate(async (v: HTMLVideoElement) => (await (await fetch(v.src)).blob()).size);
    expect(bytes).toBeGreaterThan(5_000);
  });

  test("a shared link reopens the same map, spot and direction", async ({ page }) => {
    await page.goto("demo/#map=bonus.cub&x=200&y=160&a=1.000");
    await page.reload(); // a hash-only change does not reload the page
    await page.waitForFunction(() => "__raycaster" in globalThis);
    const s = await probe(page);
    expect(s.map).toBe("bonus.cub");
    expect(s.player).toEqual({ x: 200, y: 160, angle: 1 });
  });

  test("serves the expected build", async ({ page, request }) => {
    const v = await (await request.get("demo/version.json")).json();
    await expect(page.locator("[data-version]")).toHaveText(v.version);
    if (process.env.EXPECT_SHA) expect(v.sha).toBe(process.env.EXPECT_SHA);
  });

  test("bonus: Space opens a door and E closes it", async ({ page }) => {
    await page.getByRole("button", { name: "bonus_door", exact: true }).click();
    await page.evaluate(() => (globalThis as any).__raycaster.place(9, 6, 0)); // facing the door at (10, 6)
    const cell = () => page.evaluate(() => (globalThis as any).__raycaster.cell(10, 6));
    expect(await cell()).toBe("D");
    await page.locator("canvas").focus();
    await page.keyboard.press("Space");
    expect(await cell()).toBe("O");
    await page.keyboard.press("KeyE");
    expect(await cell()).toBe("D");
  });

  test("bonus: walking into every orb finishes the run with a time", async ({ page }) => {
    await page.getByRole("button", { name: "bonus_door", exact: true }).click();
    await expect(page.locator("#status")).toHaveText(/Orbs 0\/4/);
    // Orbs sit at (2,2), (11,2), (7,6), (14,6). Stand next to each and step in.
    for (const [x, y] of [[7, 6], [2, 2], [11, 2], [14, 6]]) {
      await page.evaluate(([x, y]) => (globalThis as any).__raycaster.place(x - 1, y, 0), [x, y]);
      await page.locator("canvas").focus();
      await page.keyboard.down("KeyW");
      await page.waitForTimeout(450);
      await page.keyboard.up("KeyW");
    }
    const o = await page.evaluate(() => (globalThis as any).__raycaster.orbs);
    expect(o).toEqual({ left: 0, total: 4, done: true });
    await expect(page.locator("#status")).toHaveText(/All 4 orbs in \d+\.\d s/);
  });

  test("bonus: sprites are drawn without their magenta key colour @mobile", async ({ page }) => {
    await page.getByRole("button", { name: "bonus_door", exact: true }).click();
    await page.waitForTimeout(300);
    const magenta = await page.evaluate(() => {
      const c = document.querySelector("canvas")!;
      const d = c.getContext("2d")!.getImageData(0, 0, c.width, c.height).data;
      let n = 0;
      for (let i = 0; i < d.length; i += 4) if (d[i] === 255 && d[i + 1] === 0 && d[i + 2] === 255) n++;
      return n;
    });
    expect(magenta).toBe(0);
    expect(await wallShare(page)).toBeGreaterThan(0.1);
  });

  test("touch: the joystick walks and Use opens doors @mobile", async ({ page, isMobile }) => {
    test.skip(!isMobile, "touch controls are shown on touch screens");
    await page.getByRole("button", { name: "bonus_door", exact: true }).click();
    await page.evaluate(() => (globalThis as any).__raycaster.place(5, 6, 0));
    const before = await probe(page);
    const stick = page.getByTestId("stick");
    await expect(stick).toBeVisible();
    const box = (await stick.boundingBox())!;
    const cx = box.x + box.width / 2, cy = box.y + box.height / 2;
    await stick.dispatchEvent("pointerdown", { pointerId: 7, pointerType: "touch", clientX: cx, clientY: cy, isPrimary: true });
    await stick.dispatchEvent("pointermove", { pointerId: 7, pointerType: "touch", clientX: cx, clientY: cy - box.height / 2, isPrimary: true });
    await page.waitForTimeout(500);
    await stick.dispatchEvent("pointerup", { pointerId: 7, pointerType: "touch", clientX: cx, clientY: cy, isPrimary: true });
    expect((await probe(page)).player.x).toBeGreaterThan(before.player.x + 30); // forward = east
    await page.evaluate(() => (globalThis as any).__raycaster.place(9, 6, 0));
    await page.getByRole("button", { name: "Use" }).tap();
    expect(await page.evaluate(() => (globalThis as any).__raycaster.cell(10, 6))).toBe("O");
  });

  test("share falls back to links when the system share sheet is missing @mobile", async ({ page }) => {
    await page.evaluate(() => { Object.defineProperty(navigator, "share", { value: undefined }); });
    await page.getByRole("button", { name: "Share" }).click();
    const sheet = page.getByTestId("capture-sheet");
    await expect(sheet).toBeVisible();
    await expect(sheet.getByRole("link", { name: "WhatsApp" })).toHaveAttribute("href", /map%3Dexample\.cub/);
  });
});
