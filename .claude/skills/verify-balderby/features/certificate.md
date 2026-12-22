# Certificate

After the hammer the player lands on the certificate: the painting with the original doodle as an inset, the lot number, title, artist, style and word, the result (낙찰가 or 유찰), the appraiser's comment, and actions to share, save the certificate image and see the work in the gallery.

## Sub-features

- `cert-result`: the headline and price for a sale, or 아쉽게도 유찰되었습니다 for no sale.
- `cert-save`: 증서 저장 saves `balderby-lot-NNNN.png`.
  - Desktop and Android: it downloads.
  - iPhone and iPad: the share sheet (이미지 저장) opens.
- `cert-share`: 친구에게 자랑하기 (sold) or 친구에게 공유하기 (unsold) opens the share sheet, or copies the link.
- `cert-gallery`: 전시관에서 보기 → appears once the sold work is hung.

## How to get to it (user POV)

- Finish an auction. The app moves here on its own about 2.4 seconds after the hammer.

## Driving it with drive.mjs

Preconditions:

- A fresh instance, and `doctor.sh` exits 0.

Steps:

- **Sold certificate and save.** Run `node .claude/skills/verify-balderby/harness/drive.mjs <run> play`.
  - Expected: PASS on `증서 저장 downloads a PNG`.
  - Files: the PNG is saved next to the screenshots (it starts with the PNG signature), and `05-certificate.png` shows the price.
- **Phone layout.** Run `play --mobile`. `06-certificate.png` or `05-certificate.png` shows the phone layout. The journey does not press 증서 저장 there, because headless Chrome has no share sheet.

## Gotchas

- The certificate image is drawn as soon as the screen shows, so the download is instant. A slow save means drawing broke. Look in `console.json`.
- The iPhone share-sheet path and the real Android gallery can't be proven in headless Chrome. Say so, and ask the user to try on a phone if that path changed.
