#!/usr/bin/env node
// Plays one full round of 발더비 경매장 in a visible Chrome window and records the screen for a guide video.
//
//   node record-guide.mjs <run-id> [--style 팝아트] [--artist "발더비 신인"]
//
// Needs an instance from scripts/launch.sh. Writes <artifacts>/guide-rec/:
//   frames/NNNNN.jpg   1920x1080 screencast frames (only when the page repaints)
//   frames.json        [{ f: "00001.jpg", t: seconds since recording start }]
//   events.json        [{ id, t, ...detail }] step marks the editor cuts on
// Then run make-guide.py on that folder.
import { chromium } from "playwright-core";
import { copyFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import os from "node:os";

const [runId, ...rest] = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = rest.indexOf(`--${name}`);
  return i >= 0 && rest[i + 1] ? rest[i + 1] : fallback;
};
const VERIFY_HOME = process.env.VERIFY_HOME || path.join(process.env.TMPDIR || os.tmpdir(), "balderby-verify");
const runEnv = path.join(VERIFY_HOME, runId ?? "", "run.env");
if (!runId || !existsSync(runEnv)) {
  console.error("usage: node record-guide.mjs <run-id>  (start one with scripts/launch.sh)");
  process.exit(2);
}
const run = Object.fromEntries((await readFile(runEnv, "utf8")).split("\n").filter(Boolean).map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)]));
const out = path.join(run.artifacts, "guide-rec");
await mkdir(path.join(out, "frames"), { recursive: true });

// ---- Drawings: strokes in canvas fractions (0..1), drawn like a person would. ----
const circle = (cx, cy, r, n = 28, a0 = -90) => Array.from({ length: n + 1 }, (_, i) => {
  const a = ((a0 + (360 * i) / n) * Math.PI) / 180;
  return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
});
const arc = (cx, cy, r, from, to, n = 24) => Array.from({ length: n + 1 }, (_, i) => {
  const a = ((from + ((to - from) * i) / n) * Math.PI) / 180;
  return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
});
const S = (ink, brush, pts) => ({ ink, brush, pts });
const THIN = "가는 붓", THICK = "굵은 붓";
const DRAWINGS = {
  눈사람: [
    S("먹", THIN, circle(0.5, 0.68, 0.2)), S("먹", THIN, circle(0.5, 0.33, 0.13)),
    S("먹", THIN, circle(0.45, 0.3, 0.012, 8)), S("먹", THIN, circle(0.55, 0.3, 0.012, 8)),
    S("먹", THIN, [[0.31, 0.62], [0.18, 0.5]]), S("먹", THIN, [[0.69, 0.62], [0.82, 0.5]]),
    S("주홍", THICK, [[0.5, 0.35], [0.6, 0.37]]), S("주홍", THICK, [[0.38, 0.46], [0.5, 0.48], [0.62, 0.46]]),
    S("군청", THIN, circle(0.5, 0.6, 0.015, 8)), S("군청", THIN, circle(0.5, 0.72, 0.015, 8)),
  ],
  무지개: [
    S("주홍", THICK, arc(0.5, 0.75, 0.4, 180, 360)), S("황금", THICK, arc(0.5, 0.75, 0.32, 180, 360)),
    S("초록", THICK, arc(0.5, 0.75, 0.24, 180, 360)), S("군청", THICK, arc(0.5, 0.75, 0.16, 180, 360)),
    S("먹", THIN, [...arc(0.13, 0.78, 0.06, 180, 360, 10), ...arc(0.22, 0.76, 0.07, 200, 360, 10)]),
    S("먹", THIN, [...arc(0.78, 0.76, 0.07, 180, 340, 10), ...arc(0.87, 0.78, 0.06, 180, 360, 10)]),
  ],
  해바라기: [
    S("초록", THICK, [[0.5, 0.5], [0.5, 0.95]]), S("초록", THIN, [[0.5, 0.75], [0.62, 0.66], [0.7, 0.7], [0.5, 0.75]]),
    S("황금", THICK, Array.from({ length: 49 }, (_, i) => {
      const a = (i / 48) * Math.PI * 2, r = 0.17 + 0.06 * Math.abs(Math.sin(a * 6));
      return [0.5 + r * Math.cos(a), 0.33 + r * Math.sin(a)];
    })),
    S("먹", THICK, circle(0.5, 0.33, 0.07, 18)),
  ],
  우산: [
    S("주홍", THICK, arc(0.5, 0.52, 0.36, 180, 360)),
    S("주홍", THIN, [...arc(0.23, 0.52, 0.09, 180, 0, 8), ...arc(0.41, 0.52, 0.09, 180, 0, 8), ...arc(0.59, 0.52, 0.09, 180, 0, 8), ...arc(0.77, 0.52, 0.09, 180, 0, 8)]),
    S("먹", THICK, [[0.5, 0.17], [0.5, 0.84], ...arc(0.44, 0.84, 0.06, 0, 180, 8)]),
  ],
  왕관: [
    S("황금", THICK, [[0.2, 0.72], [0.2, 0.33], [0.35, 0.55], [0.5, 0.24], [0.65, 0.55], [0.8, 0.33], [0.8, 0.72], [0.2, 0.72]]),
    S("주홍", THICK, circle(0.5, 0.62, 0.035, 10)), S("군청", THICK, circle(0.33, 0.64, 0.025, 8)), S("군청", THICK, circle(0.67, 0.64, 0.025, 8)),
  ],
  집: [
    S("먹", THIN, [[0.26, 0.52], [0.26, 0.88], [0.74, 0.88], [0.74, 0.52]]),
    S("주홍", THICK, [[0.2, 0.54], [0.5, 0.2], [0.8, 0.54], [0.2, 0.54]]),
    S("먹", THIN, [[0.44, 0.88], [0.44, 0.68], [0.56, 0.68], [0.56, 0.88]]),
    S("군청", THIN, [[0.31, 0.6], [0.4, 0.6], [0.4, 0.68], [0.31, 0.68], [0.31, 0.6]]),
  ],
  나무: [
    S("먹", THICK, [[0.46, 0.93], [0.47, 0.62]]), S("먹", THICK, [[0.55, 0.93], [0.54, 0.62]]),
    S("초록", THICK, circle(0.5, 0.38, 0.18)), S("초록", THICK, circle(0.34, 0.52, 0.11, 20)), S("초록", THICK, circle(0.66, 0.52, 0.11, 20)),
    S("주홍", THICK, circle(0.45, 0.35, 0.02, 8)), S("주홍", THICK, circle(0.58, 0.45, 0.02, 8)),
  ],
  수박: [
    S("초록", THICK, [...arc(0.5, 0.42, 0.36, 0, 180), [0.86, 0.42]]),
    S("주홍", THICK, arc(0.5, 0.42, 0.29, 10, 170)), S("주홍", THICK, [[0.24, 0.47], [0.76, 0.47]]),
    S("먹", THIN, [[0.38, 0.54], [0.39, 0.57]]), S("먹", THIN, [[0.5, 0.6], [0.5, 0.63]]), S("먹", THIN, [[0.62, 0.54], [0.61, 0.57]]),
  ],
  아이스크림: [
    S("황금", THICK, [[0.35, 0.5], [0.5, 0.93], [0.65, 0.5]]), S("황금", THIN, [[0.4, 0.6], [0.58, 0.72]]), S("황금", THIN, [[0.6, 0.6], [0.43, 0.72]]),
    S("주홍", THICK, circle(0.5, 0.38, 0.15)), S("초록", THICK, circle(0.5, 0.2, 0.1, 20)),
  ],
};

// ---- Browser ----
const CHROME = process.env.CHROME_PATH || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const browser = await chromium.launch({ executablePath: CHROME, headless: false, args: ["--window-position=60,40", "--hide-scrollbars"] });
const context = await browser.newContext({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1.2, locale: "ko-KR", acceptDownloads: true });
await context.addInitScript(() => {
  // A visible cursor and click ripple, since screen capture never shows the real pointer.
  // The Next.js dev badge is hidden; players never see it.
  const css = `nextjs-portal{display:none!important}
    #guide-cursor{position:fixed;left:0;top:0;z-index:2147483647;pointer-events:none;width:26px;height:26px;transform:translate(-3px,-2px);filter:drop-shadow(0 2px 3px rgb(0 0 0/.35))}
    .guide-ripple{position:fixed;z-index:2147483646;pointer-events:none;width:44px;height:44px;margin:-22px 0 0 -22px;border-radius:50%;border:3px solid #3b5bff;animation:guide-r .5s ease-out forwards}
    @keyframes guide-r{from{transform:scale(.3);opacity:1}to{transform:scale(1.3);opacity:0}}`;
  const boot = () => {
    if (document.getElementById("guide-cursor")) return;
    const s = document.createElement("style");
    s.textContent = css;
    document.head.append(s);
    const c = document.createElement("div");
    c.id = "guide-cursor";
    c.innerHTML = '<svg viewBox="0 0 24 24" width="26" height="26"><path d="M3 2l7.5 19 2.6-7.9L21 10.5z" fill="#17171c" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>';
    document.body.append(c);
    addEventListener("mousemove", (e) => (c.style.left = e.clientX + "px", c.style.top = e.clientY + "px"), true);
    addEventListener("mousedown", (e) => {
      const r = document.createElement("div");
      r.className = "guide-ripple";
      r.style.left = e.clientX + "px";
      r.style.top = e.clientY + "px";
      document.body.append(r);
      setTimeout(() => r.remove(), 600);
    }, true);
  };
  if (document.readyState === "loading") addEventListener("DOMContentLoaded", boot);
  else boot();
});
const page = await context.newPage();

// 1600x900 fits the studio, appraisal, auction and the top of the certificate, so nothing scrolls but the gallery.
// Warm up: compile the pages once and load every gallery image, so no compile pause or blank tile is recorded.
await page.goto(run.url + "/gallery");
await page.evaluate(async () => {
  for (let y = 0; y < document.body.scrollHeight; y += 700) { scrollTo(0, y); await new Promise((r) => setTimeout(r, 80)); }
  await Promise.all([...document.images].map((i) => (i.complete ? 0 : new Promise((r) => (i.onload = i.onerror = r)))));
});
await page.goto(run.url + "/");
await page.getByRole("button", { name: "화실 입장" }).waitFor();

// ---- Recording ----
const cdp = await context.newCDPSession(page);
const frames = [];
const events = [];
let t0 = null;
let n = 0;
const pending = [];
cdp.on("Page.screencastFrame", ({ data, metadata, sessionId }) => {
  cdp.send("Page.screencastFrameAck", { sessionId }).catch(() => {});
  t0 ??= metadata.timestamp;
  const f = `${String(++n).padStart(5, "0")}.jpg`;
  frames.push({ f, t: +(metadata.timestamp - t0).toFixed(3) });
  pending.push(writeFile(path.join(out, "frames", f), Buffer.from(data, "base64")));
});
const now = () => (t0 === null ? 0 : +(Date.now() / 1000 - t0).toFixed(3));
const mark = (id, detail = {}) => {
  events.push({ ...detail, id, t: now() });
  console.log(`${now().toFixed(1).padStart(6)}s  ${id}`, Object.keys(detail).length ? JSON.stringify(detail) : "");
};

// Smooth pointer moves, so viewers can follow the cursor.
let cursor = [800, 450];
async function glide(x, y, ms = 450) {
  const steps = Math.max(8, Math.round(ms / 16));
  const [x0, y0] = cursor;
  for (let i = 1; i <= steps; i++) {
    const k = i / steps, e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
    await page.mouse.move(x0 + (x - x0) * e, y0 + (y - y0) * e);
  }
  cursor = [x, y];
}
async function click(locator, { pause = 250 } = {}) {
  await locator.scrollIntoViewIfNeeded();
  const b = await locator.boundingBox();
  await glide(b.x + b.width / 2, b.y + b.height / 2);
  await page.waitForTimeout(pause);
  await page.mouse.down();
  await page.mouse.up();
}
const wait = (ms) => page.waitForTimeout(ms);
// Eased scroll on animation frames, smooth in the recording.
const smoothScroll = (y, ms) => page.evaluate(([y, ms]) => new Promise((done) => {
  const y0 = scrollY, t0 = performance.now();
  const step = (t) => {
    const k = Math.min(1, (t - t0) / ms), e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
    scrollTo(0, y0 + (y - y0) * e);
    if (k < 1) requestAnimationFrame(step); else done();
  };
  requestAnimationFrame(step);
}), [y, ms]);
const pageY = (locator) => locator.evaluate((el) => el.getBoundingClientRect().top + scrollY);
const currentWord = () => page.evaluate(() => [...document.querySelectorAll("span")].find((s) => s.textContent === "제시어")?.nextElementSibling?.textContent ?? "");

await cdp.send("Page.startScreencast", { format: "jpeg", quality: 92, maxWidth: 1920, maxHeight: 1080, everyNthFrame: 1 });
await page.mouse.move(...cursor);
await wait(800);
mark("lobby");
await wait(1200);

// 1. Lobby: name, then enter.
const name = page.getByRole("textbox", { name: "작가명" });
await click(name);
await name.pressSequentially(opt("artist", "발더비 신인"), { delay: 140 });
await wait(500);
mark("enter");
await click(page.getByRole("button", { name: "화실 입장" }));

// 2. Studio: get a word this script knows how to draw (one reroll, then re-enter).
let word = "";
for (let attempt = 0; attempt < 15; attempt++) {
  await page.getByLabel("그림판").waitFor();
  await wait(300);
  mark("studio");
  word = await currentWord();
  if (DRAWINGS[word]) break;
  const reroll = page.getByRole("button", { name: "바꾸기" });
  if (await reroll.isVisible()) {
    mark("reroll", { from: word });
    await click(reroll);
    await wait(700);
    word = await currentWord();
    if (DRAWINGS[word]) break;
  }
  mark("retry", { word });
  await page.getByRole("button", { name: "처음으로" }).click();
  await page.getByRole("button", { name: "화실 입장" }).click();
}
if (!DRAWINGS[word]) throw new Error(`no drawable word after retries (last: ${word})`);
mark("studio-ready", { word });
await wait(1600);

// 3. Draw.
const canvas = page.getByLabel("그림판");
const box = await canvas.boundingBox();
const at = ([fx, fy]) => [box.x + box.width * fx, box.y + box.height * fy];
let ink = "먹", brush = THIN;
mark("draw");
for (const s of DRAWINGS[word]) {
  if (s.ink !== ink) { await click(page.getByRole("radio", { name: s.ink }), { pause: 120 }); ink = s.ink; }
  if (s.brush !== brush) { await click(page.getByRole("button", { name: s.brush }), { pause: 120 }); brush = s.brush; }
  await glide(...at(s.pts[0]), 260);
  await page.mouse.down();
  for (const p of s.pts.slice(1)) {
    const [x, y] = at(p);
    await page.mouse.move(x, y, { steps: 3 });
    cursor = [x, y];
  }
  await page.mouse.up();
  await wait(60);
}
mark("drawn");
await wait(700);

// 4. Style, then submit.
const style = opt("style", "팝아트");
await click(page.getByRole("button", { name: new RegExp(style) }).first());
await wait(1400);
const submit = page.getByRole("button", { name: "감정 맡기기 →" });
mark("submit", { style });
// Real AI: the painting takes 20-60 s, so marks show where the editor can cut the wait.
const painted = page.waitForResponse((r) => r.url().includes("/api/transform"), { timeout: 180_000 }).then((r) => mark("painting", { status: r.status() }));
await click(submit, { pause: 400 });

// 5. Appraisal -> auction -> certificate (automatic).
const judge = await page.waitForResponse((r) => r.url().includes("/api/judge"), { timeout: 90_000 });
const appraisal = await judge.json();
mark("appraisal", { price: appraisal.price, total: appraisal.total, trend: appraisal.trend?.applied, title: appraisal.title });
await painted;
await page.getByRole("button", { name: /바람잡이 투입/ }).waitFor({ timeout: 60_000 });
mark("auction");
// A sold work hangs itself in the gallery; its id opens it there.
const exhibited = page.waitForResponse((r) => r.url().includes("/api/exhibit"), { timeout: 120_000 }).then((r) => r.json()).catch(() => null);
const shill = page.getByRole("button", { name: /바람잡이 투입/ });
await wait(2600);
const sb = await shill.boundingBox();
if (sb) await glide(sb.x + sb.width / 2, sb.y + sb.height / 2, 700); // point at it; this run doesn't gamble
mark("auction-shill-hint");
const saveBtn = page.getByRole("button", { name: /증서 저장|증서 인쇄 중/ });
await saveBtn.waitFor({ timeout: 90_000 });
mark("certificate");
await glide(800, 520, 400);
await wait(4800); // the certificate's top half fits the window; saving is left to the caption

// 6. Gallery: the new work in its frame, then a slow scroll through the ranking and the rest.
const art = await exhibited;
if (art?.id) {
  for (const kind of ["painting", "doodle"]) await copyFile(path.join(run.app, ".data", "gallery", `${art.id}.${kind}.webp`), path.join(out, `${kind}.webp`));
  await page.goto(`${run.url}/gallery?art=${art.id}`);
  await page.getByRole("dialog").waitFor({ timeout: 20_000 });
  await wait(300);
  mark("gallery", { artId: art.id });
  await wait(3000);
  await click(page.getByRole("button", { name: "닫기" }));
  await wait(700);
} else {
  await page.goto(`${run.url}/gallery`);
  await wait(300);
  mark("gallery", { artId: null });
}
await glide(1520, 450, 300);
mark("gallery-scroll");
const top = await pageY(page.getByRole("heading", { name: /최고가 낙찰 TOP/ }));
await smoothScroll(top - 90, 1400);
await wait(1200);
const restHeading = page.getByRole("heading", { name: "그 밖의 낙찰작" });
const restY = (await restHeading.count()) ? await pageY(restHeading) : top + 1200;
await smoothScroll(restY - 90, 4200);
await wait(500);
await smoothScroll(restY + 1400, 4200);
await wait(900);
mark("end");
await wait(300);

await cdp.send("Page.stopScreencast");
await Promise.all(pending);
await writeFile(path.join(out, "frames.json"), JSON.stringify(frames));
await writeFile(path.join(out, "events.json"), JSON.stringify(events, null, 2));
await browser.close();
console.log(`recorded ${frames.length} frames over ${frames.at(-1)?.t}s, word ${word}  ->  ${out}`);
