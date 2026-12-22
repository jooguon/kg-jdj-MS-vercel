# 바람잡이 투입 (shill)

During the live auction, the player may send in a shill once. Success doubles the hammer price and changes the winner. If the shill is caught, the sale is void (0원, 유찰). The outcome is fixed by the signed auction ticket, so retrying gives the same result.

## Sub-features

- `shill-button`: 바람잡이 투입 is enabled only while bidding is running and the price is above 0.
- `shill-won`: the price doubles (rounded) and a new winner appears.
- `shill-lost`: the price drops to 0 and the certificate shows 아쉽게도 유찰되었습니다 with no gallery hang.
- `shill-once`: after one use the button reads 바람잡이 투입 완료 and is disabled.

## How to get to it (user POV)

- In the auction screen, press the red 바람잡이 투입 button under the bid list before the hammer falls.

## Driving it with drive.mjs

Preconditions:

- A fresh instance, and `doctor.sh` exits 0.

Steps:

- **Gamble.** Run `node .claude/skills/verify-balderby/harness/drive.mjs <run> play --shill` (add `--mobile` for the phone layout).
  - Expected: `POST /api/shill answered` passes with `outcome won|lost` and the new price.
  - Screen: `05-auction-shill` shows the shill row in the bid list.
- **Won.** `/api/exhibit` returns 200, and the stored price equals the doubled price from `/api/shill` (checked by `stored artist and price match the auction`).
- **Lost.** `unsold work is not exhibited` passes, and `06-certificate.png` shows 유찰.

## Gotchas

- The outcome is effectively random per drawing (about 50/50). Don't rerun until you get the outcome you wanted and then call it verified. Report which one you got, and launch again for the other only if it matters.
- The shill request must land while bidding. The journey clicks about 1.5 seconds into the auction. If the bid list has already finished, the button is disabled and the click times out.
