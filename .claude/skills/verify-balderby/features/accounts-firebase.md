# Accounts and community (Firebase only)

On the Firebase deployment (`NEXT_PUBLIC_ACCOUNTS=1`, Firestore and Firebase Auth), these features are switched on:

- **Sign-in:** every visitor gets a quiet guest account, and can sign in with Google.
- **Tickets:** daily submission tickets, 3 for a guest and 10 for Google. Admins have no limit.
- **Records:** 내 기록 (`/me`).
- **Community:** gallery likes and a guestbook on each work.
- **유찰 창고 (`/rescue`):** unsold works can be rescued by 3 votes.
- **Admin (`/admin`):** stats, hiding and deleting works, the storeroom, the guestbook and the user list with bans.

## Sub-features

- `acct-guest`: anonymous sign-in on first visit, and the ticket chip in the top bar.
- `acct-google`: the Google popup. A guest links Google to the same account, or merges into an existing Google account.
- `acct-tickets`: one ticket per drawing (judge and transform share it). The server answers 429 when tickets run out.
- `acct-me`: the player's past auctions at `/me`.
- `social`: likes and the guestbook (40 characters, moderated) in the gallery detail.
- `rescue`: voting on unsold works at `/rescue`. 3 votes sells the work to charity.
- `admin`: `/admin` tabs 통계, 작품, 유찰 창고, 방명록 and 사용자. Admin is a custom claim.

## How to get to it (user POV)

- On https://kg-jdj-deploy.web.app: the top-bar ticket chip, the Google button, 내 기록, 유찰 창고 구경하기 → in the lobby, and the 관리자 link for admins.

## Driving it with drive.mjs

Preconditions:

- **Not available in this harness.** These features need production Firestore and Firebase Auth. Nothing about them is mocked, and there is no Firebase emulator setup in the repo.

Steps:

- **Report as not verified.** Say: "not verified: Firebase-only, needs NEXT_PUBLIC_ACCOUNTS=1 with Firestore".
- **Production checks only with the user's OK.**
  - They may be done against production through the `balderby-firebase` launch config or the live site, and only when the user asks.
  - Delete every test record and guest account you create straight away. Admin SDK scripts with `secret-key/` can do this.
  - Never put the service-account key or an admin email into code or evidence.

## Gotchas

- `balderby-firebase` (port 3001) is the user's checkout talking to production. Driving it creates real users and records.
- Google sign-in needs a real Google account in a popup. Don't automate it. Ask the user to sign in.
- The Vercel deployment builds without `NEXT_PUBLIC_ACCOUNTS`, so none of these features exist there.
