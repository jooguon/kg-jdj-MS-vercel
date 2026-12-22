#!/usr/bin/env node
// Copies the live gallery (Firestore, read-only) into a verification instance's local gallery store,
// so gallery screens and rankings look like production. Hidden works are skipped; owner ids are dropped.
//
//   GOOGLE_APPLICATION_CREDENTIALS=secret-key/<key>.json node scripts/seed-gallery.mjs <run-id>
import { initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import os from "node:os";

const runId = process.argv[2];
const home = process.env.VERIFY_HOME || path.join(process.env.TMPDIR || os.tmpdir(), "balderby-verify");
const runEnv = path.join(home, runId ?? "", "run.env");
if (!runId || !existsSync(runEnv)) { console.error("usage: seed-gallery.mjs <run-id>"); process.exit(2); }
const run = Object.fromEntries((await readFile(runEnv, "utf8")).split("\n").filter(Boolean).map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)]));
const dir = path.join(run.app, ".data", "gallery");
await mkdir(dir, { recursive: true });

initializeApp();
const db = getFirestore();
const arts = (await db.collection("arts").get()).docs.map((d) => d.data()).filter((a) => !a.hidden);
let n = 0;
for (const a of arts) {
  const imgs = await db.getAll(db.doc(`artImages/${a.id}_painting`), db.doc(`artImages/${a.id}_doodle`));
  if (imgs.some((s) => !s.exists)) continue;
  const { ownerUid, likes, comments, hidden, ...art } = a;
  await writeFile(path.join(dir, `${a.id}.json`), JSON.stringify(art));
  await writeFile(path.join(dir, `${a.id}.painting.webp`), Buffer.from(imgs[0].get("data")));
  await writeFile(path.join(dir, `${a.id}.doodle.webp`), Buffer.from(imgs[1].get("data")));
  n++;
}
console.log(`seeded ${n} of ${arts.length} live works into ${dir}`);
