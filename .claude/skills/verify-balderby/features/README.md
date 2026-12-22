# 발더비 경매장 verification map

This folder is the source of truth for verifying what a player can do in 발더비 경매장. Read this index before you drive the app, then follow the matching feature file as the recipe.

## Baseline preconditions

- **Instance:** an instance started by `scripts/launch.sh <run-id>`.
  - It runs in mock mode (no OpenAI, no Firebase, no Upstash) on a private copy of the working tree.
  - It starts with an empty gallery store.
- **Health:** `scripts/doctor.sh <run-id>` exits 0.
- **Harness:** `playwright-core` is installed in `harness/` (`npm install --prefix .claude/skills/verify-balderby/harness`), and Google Chrome is installed.
- **Ownership:** never drive an instance this run did not launch. That includes the user's `npm run dev` on port 3000 and the `balderby-firebase` preview on port 3001, which writes to production.

## Driving conventions

- **Harness:** drive through `node .claude/skills/verify-balderby/harness/drive.mjs <run-id> <journey>`.
  - Add `--mobile` for the 390×844 touch layout.
  - The desktop and phone layouts differ (labels hidden under `sm:`, horizontal style picker), so prove UI changes on both.
- **Handles:** use the app's accessible names (`작가명`, `그림판`, `화실 입장`, `감정 맡기기 →`, `바람잡이 투입`, `증서 저장`, `전시관에서 보기`, `닫기`) and roles (`dialog`, `tablist`). Don't use CSS classes.
- **Fresh state:** a journey that needs an empty or known gallery gets a fresh `launch.sh` run. The store is `<instance>/app/.data/gallery/`, one JSON file plus two webp files per work.

## Proof and skip reporting

- **What to capture:**
  - The action and the state after it. Each journey writes numbered PNG and ARIA snapshots, `network.json` and `result.json` under `.verify/artifacts/<run-id>/`.
  - Side effects as well as screens: a stored file for a sale, a downloaded PNG for 증서 저장.
- **What to report:**
  - The `result.json` path and every FAIL line.
  - That mock mode stood in for the OpenAI calls.
- **When a feature can't be reached here:** report it as not verified and name the missing precondition. For example, Firebase-only features need `NEXT_PUBLIC_ACCOUNTS=1` and Firestore. Don't claim it through another path.

## Feature entry contract

Each feature file has an H1, a paragraph on the player-visible behavior, then four H2s in this order:

1. `Sub-features`
2. `How to get to it (user POV)`
3. `Driving it with drive.mjs`
4. `Gotchas`

## Features

| File | Feature |
| --- | --- |
| [play-auction.md](./play-auction.md) | Lobby → studio → appraisal → auction → certificate: the core loop. |
| [shill.md](./shill.md) | 바람잡이 투입: the one-time double-or-nothing gamble during the auction. |
| [certificate.md](./certificate.md) | The result screen, 증서 저장 and sharing. |
| [gallery.md](./gallery.md) | Auto-hanging sold works, the TOP 10 price ranking and the detail dialog. |
| [accounts-firebase.md](./accounts-firebase.md) | Google login, daily tickets, 내 기록, likes and guestbook, 유찰 창고 and /admin. These are Firebase-only and **not drivable** with this harness. |
