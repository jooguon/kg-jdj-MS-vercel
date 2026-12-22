# Gallery

Every sold, exhibitable work hangs itself in 발더비 전시관 at `/gallery`.

- **Header:** shows how many works there are.
- **Ranking:** 최고가 낙찰 TOP 10 ranks works by price. 1st is a yellow card with a crown, 2nd and 3rd are large rows, and 4th to 10th are slim rows.
- **The rest:** shown in random order under 그 밖의 낙찰작.
- **Detail dialog:** clicking any work opens it, with a painting/original toggle.

## Sub-features

- `gallery-hang`: a sale calls `/api/exhibit` and the work appears in the store and the gallery.
- `gallery-rank`: the top 10 by price, in order, with the price formatted in 억/만.
- `gallery-detail`: a dialog named by the work title, with the painting/original toggle and a 닫기 button.
- `gallery-focus`: `/gallery?art=<id>` opens that work's dialog straight away (used by 전시관에서 보기 →).
- `gallery-empty`: an empty store shows 아직 걸린 작품이 없어요.

## How to get to it (user POV)

- Press 전시관 in the top bar, or 지금까지 낙찰된 작품 보기 → in the lobby.
- Press 전시관에서 보기 → on a sold certificate.

## Driving it with drive.mjs

Preconditions:

- A fresh instance, and `doctor.sh` exits 0.

Steps:

- **Empty state.** Before any play, run `node .claude/skills/verify-balderby/harness/drive.mjs <run> gallery`. Expected: `empty gallery shows the empty state` passes.
- **Hang and focus.** Run `drive.mjs <run> play`. Expected: `work written to the instance gallery store` and `gallery opens the new work` pass, and `06-gallery-detail.png` shows the dialog.
- **Ranking.** After one or more plays, run `drive.mjs <run> gallery` (and again with `--mobile`). Expected: the count line, `최고가 낙찰 TOP n`, rank 1 = the highest stored price, and the dialog opening and closing all pass.
- **More than 10 works.** Run `play` 11 or more times on one instance, then `gallery`. The 11th and later works must appear under 그 밖의 낙찰작, not in the ranking. Check `01-gallery.aria.txt`.

## Gotchas

- The sort tabs (낙찰가순, 인기순, 최신순), likes and the guestbook only exist with Firebase accounts. In this harness the gallery shows the price ranking only.
- Works below the top 10 are shuffled on every load. Don't assert their order.
- The store is per instance, so a new `launch.sh` run starts with an empty gallery.
