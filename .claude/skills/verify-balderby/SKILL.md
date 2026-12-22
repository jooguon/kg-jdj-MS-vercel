---
name: verify-balderby
description: Launch an isolated copy of 발더비 경매장 (the Next.js doodle-auction web app in this repo) and drive it in real Chrome to prove a change works — draw, appraise, auction, certificate download, gallery hang and ranking — capturing screenshots, ARIA snapshots, API responses and stored files. Use after changing anything a player sees or any /api route, before telling the user it works.
---

# verify-balderby

발더비 경매장 is a web game: a player draws a doodle in 15 seconds, the server appraises it and repaints it in an art style, a simulated auction sells it, the player gets a certificate, and sold works hang in the gallery (`/gallery`, ranked by price). The surface is the browser UI on desktop and phone widths; the `/api/*` routes are internal to it.

This skill runs the app in **mock mode** on a **private copy of the working tree**:

- No OpenAI key, so the appraisal, the painting and moderation use built-in samples. Mock appraisals always sell, at 40–97 points.
- No Firebase and no Upstash, so the gallery is stored as files in the copy.
- Nothing touches the user's checkout, their running dev server, or production.

Uncommitted edits are included in the copy, so you verify what is on disk now.

Everything lives in `.claude/skills/verify-balderby/`:

| File | Purpose |
| --- | --- |
| `scripts/launch.sh` | Start an instance. |
| `scripts/doctor.sh` | Read-only health check. |
| `harness/drive.mjs` | Drive Chrome and record evidence. |
| `scripts/cleanup.sh` | Stop an instance and delete it, keeping the evidence. |
| `features/` | The verification map. Read `features/README.md` before driving. |

## Launch

From the repo root:

```bash
bash .claude/skills/verify-balderby/scripts/launch.sh my-run
```

- **Arguments:** both are optional, `[run-id] [port]`. The port defaults to the first free one in 3100–3199.
- **What it does:**
  1. APFS-clones the working tree into `$TMPDIR/balderby-verify/<run-id>/app`. It skips `.git`, `.next`, `.data`, `secret-key/`, `.env*` and `.claude`.
  2. Starts `next dev` there with a scrubbed environment (`env -i`) in its own process group.
  3. Waits until the lobby actually renders (the page contains `화실 입장`).
- **Ready:** the line `READY run_id=<id> url=http://localhost:<port>`, followed by `state=` and `artifacts=` paths. A first launch takes about 15 seconds.
- **Before the first launch:** `node_modules` must exist in the repo (`npm install`). The harness needs `playwright-core`. Install it once with `npm install --prefix .claude/skills/verify-balderby/harness`. It drives the installed Google Chrome, so no browser download is needed. Set `CHROME_PATH` if Chrome is elsewhere.

Teardown is `cleanup.sh <run-id>`; see Cleanup.

## Doctor

```bash
bash .claude/skills/verify-balderby/scripts/doctor.sh my-run
```

- **Run it:** first, and again whenever anything looks off.
- **Checks:** read-only. It changes nothing, and exits 0 only if all of these pass:
  - The process is alive.
  - The port is owned by this run's process group, not the user's own `npm run dev` or preview on port 3000/3001.
  - The server's working directory is the instance copy.
  - None of `OPENAI_API_KEY`, `NEXT_PUBLIC_ACCOUNTS`, `GALLERY_STORE`, Upstash or `GOOGLE_APPLICATION_CREDENTIALS` is in the server environment.
  - `secret-key/` was not copied.
  - The lobby renders and `/gallery` returns 200.
- **Info lines:** the HEAD commit, how many files were dirty at launch, the gallery store path and its work count, and the server log path.
- **If it fails:** don't drive that instance. Clean it up and launch a new one.

## Drive

```bash
node .claude/skills/verify-balderby/harness/drive.mjs my-run play                 # desktop 1280x860
node .claude/skills/verify-balderby/harness/drive.mjs my-run play --mobile --shill --style 팝아트
node .claude/skills/verify-balderby/harness/drive.mjs my-run gallery [--mobile]
node .claude/skills/verify-balderby/harness/drive.mjs my-run shot /gallery [--mobile]
```

Journeys:

- **`play`:** the full player path. Each step asserts what the player should see.
  1. Fills `작가명`, then 화실 입장.
  2. Draws on `그림판`, picks a style, then 감정 맡기기 →.
  3. Appraisal: `/api/judge` and `/api/transform` both return 200.
  4. Auction, optionally with 바람잡이 투입 (`--shill`).
  5. Certificate.
  6. Desktop only: 증서 저장 downloads a PNG.
  7. Sold works: `/api/exhibit` returns 200, the work file exists in the instance store with the same artist and price, and 전시관에서 보기 → opens its detail dialog in `/gallery`.

  Options:

  | Option | Default |
  | --- | --- |
  | `--style <name>` | 인상주의 |
  | `--artist <name>` | 검증봇xxxx |
  | `--mobile` | off (390×844 touch phone) |
  | `--shill` | off |
  | `--headed` | off (watch the browser) |

- **`gallery`:**
  - Checks the count line and the `최고가 낙찰 TOP n` heading against the stored files.
  - Checks that rank 1 is the highest-priced stored work.
  - Opens rank 1's detail dialog, then closes it with 닫기.
  - An empty store must show `아직 걸린 작품이 없어요`. Run `play` first to have works.
- **`shot <path>`:** a screenshot and ARIA snapshot of any page. Use it for pages that have no journey yet.

Handles are the app's own accessible names:

| Kind | Names |
| --- | --- |
| Textbox | `작가명` |
| Canvas | `그림판` (by label) |
| Buttons | `화실 입장`, `감정 맡기기 →`, `바람잡이 투입`, `증서 저장`, `닫기`, plus the style buttons by their Korean name |
| Links | `전시관에서 보기` |
| Roles | the gallery `dialog`, named by the work title |

To extend a journey, edit `harness/drive.mjs` and keep using roles and names, not CSS classes. The Tailwind classes change all the time.

## Evidence

Each journey writes to `<repo>/.verify/artifacts/<run-id>/<journey>[-mobile]/`. That folder is gitignored and survives cleanup.

| File | Contents |
| --- | --- |
| `NN-<step>.png` and `NN-<step>.aria.txt` | Each step's screen and accessibility tree. |
| `network.json` | Every `/api/*` call: method, path, status, and the JSON body with data URLs and tokens elided. |
| `console.json` | Browser errors and warnings. |
| `result.json` | Run id, commit, dirty-file count, viewport, every check with pass/fail, plus the price, artId, artist and shill outcome. |
| `balderby-lot-*.png` | The downloaded certificate (desktop `play`). |
| `server.log` | Copied in at cleanup, one level up in the run folder. |

Proof standards:

- **Drive the real path:** click, draw and type like a player. Don't call `/api/*` directly or set React state to skip a step.
- **Capture the state after the action,** not only the final screen. A screenshot of the certificate alone does not prove the gallery was updated. `play` also checks the stored file and reopens it from `/gallery`.
- **Report the evidence path and the `result.json` checks.** If a check fails, report the failure. Don't weaken the check to make it pass.
- **Mock mode replaces only the OpenAI boundary.** Score, price, auction, signing, storage and every page are the real code. Say so when you report, and say that real-model output and Firebase-only features were not exercised (see `features/accounts-firebase.md`).

## Guide video

Record one round in a visible Chrome window, then cut it into a captioned 1920×1080 H.264 MP4. The cut is set by an edit spec, a JSON list of clips:

```bash
node .claude/skills/verify-balderby/harness/record-guide.mjs my-run [--style 초현실주의] [--artist "발더비 신인"]
python3 .claude/skills/verify-balderby/harness/make-cut.py .verify/artifacts/my-run/guide-rec .claude/skills/verify-balderby/harness/guide.edit.json .verify/artifacts/my-run/balderby-guide.mp4
```

- **`record-guide.mjs`:** plays the round with a drawn cursor and click ripples, and hides the Next.js dev badge.
  - It keeps the word only if it has a drawing for it. Otherwise it uses `바꾸기` once, then re-enters the studio until it gets one: 눈사람, 무지개, 해바라기, 우산, 왕관, 집, 나무, 수박 or 아이스크림.
  - The window is 1600×900. The studio, appraisal, auction and the top of the certificate fit without scrolling. Only the gallery scrolls, slowly, through the TOP 10 and the other works.
  - It saves 1920×1080 screencast frames, `frames.json`, `events.json` (step marks), and the work's `doodle.webp` and `painting.webp` for the compare card.
- **`make-cut.py`:** builds the video from an edit spec. The docstring has the format.
  - Recording clips cut between event marks such as `"submit+0.8"`. Setting `seconds` speeds a clip up to that length, and `badge` labels a fast-forward.
  - Cards: `title`, `examples` (the real-AI images in `public/examples/`), `end`, and `compare`, a before/after of the doodle and the painting.
  - `fade` 0 gives hard cuts.
  - It writes `<out>.plan.json` with each clip's start, length and speed.
- **Edit specs:**
  - `guide.edit.json` is the 69-second how-to-play guide.
  - `.verify/artifacts/surreal2/demo50.edit.json` is the 50-second silent presentation cut. Its captions match that recording.
- **Caption timing:** keep each caption on screen for at least one second per three words. Check `plan.json` after changing a caption.
- **Real AI results:**
  1. Launch with `VERIFY_REAL_AI=1` and the key from `scripts/read-secret.mjs OPENAI_API_KEY`. Each round costs one appraisal and one painting.
  2. Run `scripts/seed-gallery.mjs <run-id>` with `GOOGLE_APPLICATION_CREDENTIALS` set. It copies the live gallery read-only, so the ranking looks real.

  In mock mode the video shows the sample title and comment, and the painting is the doodle itself.
- **Disk:** the frames take about 300 MB per minute in `guide-rec/`. Delete them once the video is final.

## Cleanup

```bash
bash .claude/skills/verify-balderby/scripts/cleanup.sh my-run
```

- Stops only the process group recorded at launch. It never kills by name.
- Copies `server.log` into the artifacts folder, then deletes `$TMPDIR/balderby-verify/<run-id>`.
- Run it after every run, including failed ones, so no `next dev` keeps a port.
- Afterwards, `ls .verify/artifacts/<run-id>` must still list the evidence.

## Isolation

- **Parallel runs:** each run has its own copy, port and `next dev` lockfile. Several can run at once, and they never collide with the user's own dev server in the checkout. Next 16 allows only one `next dev` per project directory, which is why the copy exists.
- **The user's servers:** never point `drive.mjs` at the user's server on port 3000/3001. The `balderby-firebase` launch config talks to production Firestore and Firebase Auth. Driving it creates real guest accounts and real records.
