import { expect, test } from "@playwright/test";

// 손맛과 소리: 느린 휴대폰에서도 던지기가 먹는지, 수거함 '뚝딱'이 누르면 바로·안 눌러도 저절로 되는지. 서버 응답은 흉내라 기록이 남지 않는다.

const HOOK = () => {
  const w = window as unknown as { __snd: string[] };
  w.__snd = [];
  (window as unknown as { __ac: number }).__ac = 0;
  const O = window.AudioContext;
  window.AudioContext = class extends O {
    constructor() {
      super();
      (window as unknown as { __ac: number }).__ac++;
    }
  };
  for (const C of [AudioBufferSourceNode, OscillatorNode]) {
    const s = C.prototype.start as (this: AudioScheduledSourceNode, ...a: number[]) => void;
    (C.prototype as { start: typeof s }).start = function (...a) {
      w.__snd.push(this.context.state);
      return s.apply(this, a);
    };
  }
};
const snd = () => (window as unknown as { __snd: string[] }).__snd.length;

test.beforeEach(async ({ context, baseURL }) => {
  const token = process.env.VERCEL_OIDC_TOKEN;
  if (!token || !baseURL || !process.env.E2E_BASE_URL) return;
  const origin = new URL(baseURL).origin;
  await context.route(`${origin}/**`, (route) => route.continue({ headers: { ...route.request().headers(), "x-vercel-trusted-oidc-idp-token": token } }));
});

test("빠르게 던진 뒤 화면이 잠깐 멈춰도 던져진다(느린 휴대폰)", async ({ page }) => {
  test.skip(test.info().project.name !== "pixel-7", "한 기종이면 충분");
  await page.goto("/join");
  await expect(page.getByTestId("join-page")).toHaveAttribute("data-ready", "1", { timeout: 30_000 });
  await page.goto("/capture");
  const pad = page.getByTestId("capture-button");
  await expect(pad).toBeVisible({ timeout: 30_000 });
  await page.waitForTimeout(4500); // 카메라 없는 기기 — 켜기를 기다리는 동안이 지나면 던질 때 기본 카메라(파일 창)가 열린다
  const b = (await pad.boundingBox())!;
  const [x, y] = [b.x + b.width / 2, b.y + b.height * 0.6];
  const cdp = await page.context().newCDPSession(page);
  const t0 = Date.now() / 1000;
  const touch = (type: "touchStart" | "touchMove" | "touchEnd", yy: number, t: number) =>
    cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y: yy, id: 1 }], timestamp: t });
  const chooser = page.waitForEvent("filechooser", { timeout: 8000 });
  await touch("touchStart", y, t0);
  for (let i = 1; i <= 7; i++) await touch("touchMove", y - i * 35, t0 + i * 0.016);
  // 손을 떼는 순간 화면이 450ms 멈춤 — 손가락이 움직인 시각으로 재야 빠른 던지기로 읽힌다
  const stall = page.evaluate(() => {
    const end = performance.now() + 450;
    while (performance.now() < end);
  });
  await Promise.all([stall, touch("touchEnd", 0, t0 + 8 * 0.016)]);
  await chooser;
});

const item = (id: string, name: string, kk: string, evolved: boolean) => ({
  id, name, icon: "CupSoda", points: 30, bonus: 20, newItem: !evolved, setDone: null, evolved, kkaebi: { name: kk, evo: `${kk}대왕` },
});
const BIN = {
  items: [item("can_soda", "탄산음료 캔", "톡깨비", false), item("can_beer", "맥주 캔", "캔깨비", true)],
  sets: [], points: 60, cellId: "K103_76", road: "아차산로33길", bin: { id: "B02", label: "아차산로33길" }, alleys: null,
};

for (const tap of [true, false])
  test(`수거함 '뚝딱' — ${tap ? "누르면 바로 정화되고 소리가 난다" : "안 눌러도 저절로 정화되고 밀린 소리가 없다"}`, async ({ page }) => {
    await page.addInitScript(HOOK);
    await page.route("**/api/bins/*/verify", (r) => r.fulfill({ json: BIN }));
    await page.goto("/bin/B02?t=test");
    const guide = page.getByTestId("bin-guide");
    await expect(guide).toHaveAttribute("data-bonk", "0", { timeout: 30_000 });
    expect(await page.evaluate(() => (window as unknown as { __ac: number }).__ac)).toBe(0); // 장치는 누를 때만(화면을 늦추지 않게)
    if (tap) {
      await expect(guide).toContainText("톡 눌러");
      await guide.click();
      await expect(guide).toHaveAttribute("data-bonk", "1", { timeout: 800 });
      await expect.poll(() => page.evaluate(snd)).toBeGreaterThanOrEqual(1);
    } else await expect(guide).toHaveAttribute("data-bonk", "1", { timeout: 6000 });
    const items = page.getByTestId("bin-item");
    await expect(items.nth(0)).toHaveAttribute("data-phase", "1", { timeout: 4000 });
    await expect(items.nth(1)).toHaveAttribute("data-phase", "2", { timeout: 6000 });
    if (tap) return void (await expect.poll(() => page.evaluate(snd)).toBeGreaterThanOrEqual(4)); // 뚝딱 · 정화 2 · 진화
    const n = await page.evaluate(snd);
    await page.getByTestId("bin-road").click();
    await page.waitForTimeout(800);
    expect(await page.evaluate(snd)).toBe(n);
  });
