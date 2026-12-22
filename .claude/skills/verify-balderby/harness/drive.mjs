#!/usr/bin/env node
// Drives a verification instance of 발더비 경매장 in the system Google Chrome and records evidence.
//
//   node drive.mjs <run-id> play     [--mobile] [--style 인상주의] [--artist 검증봇] [--shill] [--headed]
//   node drive.mjs <run-id> gallery  [--mobile] [--headed]
//   node drive.mjs <run-id> shot <path> [--mobile]
//
// Evidence goes to <repo>/.verify/artifacts/<run-id>/<journey>[-mobile]/:
//   NN-<step>.png, NN-<step>.aria.txt, network.json (every /api call), console.json, result.json
// Exit code 0 only if every check in result.json passed.
import { chromium } from "playwright-core";
import { mkdir, readFile, writeFile, readdir } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import os from "node:os";

const [runId, journey, ...rest] = process.argv.slice(2);
if (!runId || !journey) {
  console.error("usage: node drive.mjs <run-id> <play|gallery|shot> [options]");
  process.exit(2);
}
const flag = (name) => rest.includes(`--${name}`);
const opt = (name, fallback) => {
  const i = rest.indexOf(`--${name}`);
  return i >= 0 && rest[i + 1] && !rest[i + 1].startsWith("--") ? rest[i + 1] : fallback;
};

const VERIFY_HOME = process.env.VERIFY_HOME || path.join(process.env.TMPDIR || os.tmpdir(), "balderby-verify");
const runEnvPath = path.join(VERIFY_HOME, runId, "run.env");
if (!existsSync(runEnvPath)) {
  console.error(`no run '${runId}' (expected ${runEnvPath}); start one with scripts/launch.sh`);
  process.exit(2);
}
const run = Object.fromEntries(
  (await readFile(runEnvPath, "utf8"))
    .split("\n")
    .filter(Boolean)
    .map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)]),
);
const mobile = flag("mobile");
const outDir = path.join(run.artifacts, `${journey}${mobile ? "-mobile" : ""}`);
await mkdir(outDir, { recursive: true });

const CHROME = process.env.CHROME_PATH || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const browser = await chromium.launch({ executablePath: CHROME, headless: !flag("headed") });
const context = await browser.newContext(
  mobile
    ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: "ko-KR", acceptDownloads: true }
    : { viewport: { width: 1280, height: 860 }, locale: "ko-KR", acceptDownloads: true },
);
const page = await context.newPage();

const network = [];
const consoleLog = [];
page.on("response", async (res) => {
  const url = new URL(res.url());
  if (!url.pathname.startsWith("/api/")) return;
  const entry = { method: res.request().method(), path: url.pathname + url.search, status: res.status() };
  try {
    if ((res.headers()["content-type"] || "").includes("json")) {
      const body = await res.json();
      // Keep the evidence small: drop data URLs and signed tokens.
      entry.body = JSON.parse(JSON.stringify(body, (k, v) => (typeof v === "string" && (v.startsWith("data:") || k === "token" || k === "sig") ? `<${v.length} chars>` : v)));
    }
  } catch {}
  network.push(entry);
});
page.on("console", (m) => (m.type() === "error" || m.type() === "warning") && consoleLog.push({ type: m.type(), text: m.text() }));
page.on("pageerror", (e) => consoleLog.push({ type: "pageerror", text: String(e) }));

let step = 0;
const checks = [];
async function capture(name) {
  step += 1;
  const base = path.join(outDir, `${String(step).padStart(2, "0")}-${name}`);
  await page.screenshot({ path: `${base}.png`, fullPage: false });
  await writeFile(`${base}.aria.txt`, await page.locator("body").ariaSnapshot());
  return base;
}
function check(name, pass, detail = "") {
  checks.push({ name, pass: !!pass, detail });
  console.log(`${pass ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`);
}
async function finish(extra = {}) {
  await writeFile(path.join(outDir, "network.json"), JSON.stringify(network, null, 2));
  await writeFile(path.join(outDir, "console.json"), JSON.stringify(consoleLog, null, 2));
  const result = { run: run.run_id, head: run.head, dirty_files: Number(run.dirty_files), journey, mobile, url: run.url, at: new Date().toISOString(), checks, ...extra };
  await writeFile(path.join(outDir, "result.json"), JSON.stringify(result, null, 2));
  await browser.close();
  const failed = checks.filter((c) => !c.pass).length;
  console.log(`${failed ? "FAILED" : "OK"}  ${checks.length - failed}/${checks.length} checks  evidence: ${outDir}`);
  process.exit(failed ? 1 : 0);
}
async function fail(e) {
  check("journey completed without error", false, String(e?.message || e).split("\n")[0]);
  await capture("error").catch(() => {});
  await finish();
}

async function draw() {
  const canvas = page.getByLabel("그림판");
  await canvas.scrollIntoViewIfNeeded();
  const box = await canvas.boundingBox();
  const at = (fx, fy) => [box.x + box.width * fx, box.y + box.height * fy];
  // An X plus a circle-ish loop: enough ink for the judge to score it.
  for (const [[ax, ay], [bx, by]] of [
    [at(0.2, 0.2), at(0.8, 0.8)],
    [at(0.8, 0.2), at(0.2, 0.8)],
  ]) {
    await page.mouse.move(ax, ay);
    await page.mouse.down();
    await page.mouse.move(bx, by, { steps: 12 });
    await page.mouse.up();
  }
  await page.mouse.move(...at(0.5, 0.25));
  await page.mouse.down();
  for (let i = 1; i <= 24; i++) {
    const t = (i / 24) * Math.PI * 2;
    await page.mouse.move(...at(0.5 + 0.25 * Math.sin(t), 0.5 - 0.25 * Math.cos(t)));
  }
  await page.mouse.up();
}

async function play() {
  const style = opt("style", "인상주의");
  const artist = opt("artist", `검증봇${run.run_id.replace(/[^a-z0-9]/gi, "").slice(-4)}`);

  await page.goto(run.url + "/");
  await page.getByRole("button", { name: "화실 입장" }).waitFor();
  await page.getByRole("textbox", { name: "작가명" }).fill(artist);
  await capture("lobby");
  await page.getByRole("button", { name: "화실 입장" }).click();

  await page.getByLabel("그림판").waitFor();
  await draw();
  await page.getByRole("button", { name: new RegExp(style) }).first().click();
  const submit = page.getByRole("button", { name: "감정 맡기기 →" });
  await submit.waitFor();
  check("submit enabled after drawing + style", await submit.isEnabled());
  await capture("studio-ready");

  const judgeRes = page.waitForResponse((r) => r.url().includes("/api/judge"));
  const transformRes = page.waitForResponse((r) => r.url().includes("/api/transform"), { timeout: 60_000 });
  await submit.click();
  await page.getByText("감정 중").first().waitFor();
  await page.waitForTimeout(1200);
  await capture("appraisal-transforming");
  const judge = await judgeRes;
  check("POST /api/judge 200", judge.status() === 200, `status ${judge.status()}`);
  const appraisal = await judge.json().catch(() => ({}));
  check("judge returned a price", typeof appraisal.price === "number", `price ${appraisal.price}, total ${appraisal.total}`);
  const transform = await transformRes;
  check("POST /api/transform 200", transform.status() === 200, `status ${transform.status()}`);

  // Auction: bids reveal one by one, then the hammer; it moves to the certificate on its own.
  const shillBtn = page.getByRole("button", { name: /바람잡이 투입/ });
  await shillBtn.waitFor({ timeout: 30_000 });
  await page.waitForTimeout(1500);
  await capture("auction-bidding");
  let shill = null;
  if (flag("shill")) {
    const shillRes = page.waitForResponse((r) => r.url().includes("/api/shill"));
    await shillBtn.click();
    shill = await (await shillRes).json();
    check("POST /api/shill answered", ["won", "lost"].includes(shill.outcome), `outcome ${shill.outcome}, price ${shill.price}`);
    await page.waitForTimeout(800);
    await capture("auction-shill");
  }

  const saveBtn = page.getByRole("button", { name: /증서 저장|증서 인쇄 중/ });
  await saveBtn.waitFor({ timeout: 60_000 });
  const finalPrice = shill ? shill.price : appraisal.price;
  const sold = finalPrice > 0;
  let artId = null;
  if (sold) {
    const exhibit = await page.waitForResponse((r) => r.url().includes("/api/exhibit"), { timeout: 30_000 }).catch(() => null);
    check("POST /api/exhibit 200 (auto-hang in gallery)", exhibit?.status() === 200, `status ${exhibit?.status()}`);
    const body = exhibit ? await exhibit.json().catch(() => ({})) : {};
    artId = body.id ?? null;
    await page.getByRole("link", { name: /전시관에서 보기/ }).waitFor({ timeout: 15_000 });
  }
  await page.waitForTimeout(600);
  await capture("certificate");

  // Desktop: "증서 저장" downloads a PNG. (iOS uses the share sheet; Android downloads.)
  if (!mobile) {
    const [download] = await Promise.all([page.waitForEvent("download", { timeout: 15_000 }), saveBtn.click()]);
    const file = path.join(outDir, download.suggestedFilename());
    await download.saveAs(file);
    const head = (await readFile(file)).subarray(0, 8).toString("hex");
    check("증서 저장 downloads a PNG", head === "89504e470d0a1a0a", `${download.suggestedFilename()}`);
  }

  if (sold) {
    // Side effect: the work is in this instance's gallery store with the right artist and price.
    const stored = path.join(run.app, ".data", "gallery", `${artId}.json`);
    const saved = existsSync(stored) ? JSON.parse(await readFile(stored, "utf8")) : null;
    check("work written to the instance gallery store", !!saved, stored);
    if (saved) check("stored artist and price match the auction", saved.artist === artist && saved.price === finalPrice, `artist ${saved.artist}, price ${saved.price}`);

    await page.getByRole("link", { name: /전시관에서 보기/ }).click();
    await page.waitForURL(/\/gallery/);
    const dialog = page.getByRole("dialog");
    await dialog.waitFor({ timeout: 15_000 });
    check("gallery opens the new work", (await dialog.getAttribute("aria-label")) === saved?.title, `dialog "${await dialog.getAttribute("aria-label")}"`);
    await capture("gallery-detail");
  } else {
    check("unsold work is not exhibited", !network.some((n) => n.path.startsWith("/api/exhibit")));
  }

  const errors = consoleLog.filter((c) => c.type !== "warning");
  check("no page errors", errors.length === 0, errors.map((e) => e.text).join(" | ").slice(0, 200));
  await finish({ artist, style, artId, price: finalPrice, sold, shill: shill?.outcome ?? null });
}

async function gallery() {
  await page.goto(run.url + "/gallery");
  await page.getByRole("heading", { name: /전시관/ }).first().waitFor();
  const dir = path.join(run.app, ".data", "gallery");
  const files = existsSync(dir) ? (await readdir(dir)).filter((f) => f.endsWith(".json")) : [];
  const stored = (await Promise.all(files.map(async (f) => JSON.parse(await readFile(path.join(dir, f), "utf8"))))).sort((a, b) => b.price - a.price);
  await capture("gallery");
  if (stored.length === 0) {
    check("empty gallery shows the empty state", await page.getByText("아직 걸린 작품이 없어요").isVisible());
    return finish({ works: 0 });
  }
  check("work count line matches store", await page.getByText(`낙찰된 발그림 ${stored.length}점`).isVisible(), `${stored.length} stored`);
  const top = page.getByRole("heading", { name: /최고가 낙찰 TOP/ });
  check("ranking heading shows TOP n", await top.isVisible(), await top.textContent());
  const first = page.locator("ol li").first();
  check("rank 1 is the highest-priced stored work", (await first.textContent()).includes(stored[0].title), stored[0].title);
  await first.getByRole("button").click();
  const dialog = page.getByRole("dialog");
  await dialog.waitFor();
  check("detail dialog opens for rank 1", (await dialog.getAttribute("aria-label")) === stored[0].title);
  await capture("gallery-detail");
  await page.getByRole("button", { name: "닫기" }).click();
  check("detail dialog closes", await dialog.isHidden());
  await finish({ works: stored.length });
}

async function shot() {
  const target = rest.find((a) => a.startsWith("/")) || "/";
  await page.goto(run.url + target);
  await page.waitForLoadState("networkidle");
  await capture(target.replace(/[^a-z0-9]+/gi, "_") || "root");
  check(`GET ${target} rendered`, true);
  await finish();
}

try {
  if (journey === "play") await play();
  else if (journey === "gallery") await gallery();
  else if (journey === "shot") await shot();
  else throw new Error(`unknown journey '${journey}'`);
} catch (e) {
  await fail(e);
}
