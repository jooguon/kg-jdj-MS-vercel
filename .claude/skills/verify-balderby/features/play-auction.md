# Play an auction

A player names themselves, draws the given word on the canvas within 15 seconds and picks one of the art styles. Then they watch the doodle appraised and repainted, and watch AI bidders raise the price until the hammer falls on a sale or no sale.

## Sub-features

- `lobby-enter`: the 작가명 field and the 화실 입장 button enter the studio.
- `studio-draw`: brushes and colours on the 그림판 canvas, a 15-second timer, and a word you can re-roll.
- `studio-style`: pick a style, or 🎲 랜덤. Today's trend chip shows its multiplier.
- `studio-submit`: 감정 맡기기 → stays disabled until there is ink and a style.
- `appraisal`: the doodle blurs into the new style. A fact about the style sits on top of the image, and a percent pill and a bottom progress bar show progress.
- `auction`: bids reveal one by one, then the SOLD/유찰 stamp. It moves to the certificate on its own.

## How to get to it (user POV)

- Open `/`, type a 작가명, press 화실 입장.
- From any page: the logo (처음으로) returns to the lobby.

## Driving it with drive.mjs

Preconditions:

- A fresh instance, and `doctor.sh` exits 0.

Steps:

- **Desktop run.** Run `node .claude/skills/verify-balderby/harness/drive.mjs <run> play`.
  - Expected: PASS on `submit enabled after drawing + style`, `POST /api/judge 200`, `judge returned a price`, `POST /api/transform 200` and `no page errors`.
  - Screens: `01-lobby`, `02-studio-ready`, `03-appraisal-transforming` (the fact text sits on the blurred image) and `04-auction-bidding`.
- **Phone run.** Run the same journey with `--mobile`.
  - Expected: the same checks pass.
  - Screens: the studio's style picker is a horizontal strip and the appraisal shows the fact on the image.
- **Another style.** Add `--style 수묵화` or any other Korean style name. `02-studio-ready.aria.txt` shows that style's button pressed.
- **Price format.** `network.json` → `/api/judge` → `price`.
  - Prices of 100 million won and up are rounded to the nearest million.
  - The auction and certificate screens show them as `N억 M,M00만`.

## Gotchas

- Mock appraisals always sell, at 40–97 points. To see an unsold certificate, use `--shill` and get a "lost" outcome (see shill.md). The 0-point "텅 빈 캔버스" path can't be reached here, because submit needs ink.
- The mock painting is the doodle itself, so the image does not change style. Real repainting needs an OpenAI key, which this skill never uses.
- The first visit to each page compiles on demand. A `Compiling…` badge in the bottom-left corner of early screenshots is the Next dev overlay, not the app.
- The appraisal lasts about 3 seconds in mock mode, so capture it right after submit (the journey does).
