# Dánrawò · danrawo.ibileworld.com

Irinkerindo's phone app for the **Paríẹ̀** (proverbs), **Kájúẹ̀** (questions) and **Fakọyọ** (one big question) street quiz. Paríẹ̀ and Kájúẹ̀ use the same prize ladder: the 1st answer right banks ₦1,000; the player can walk away with it or play on, and 1 of the next 2 right wins ₦3,000 (miss both and they leave with nothing). Fakọyọ is one question with 2 minutes on the clock, hit or miss, for ₦2,000. Only reporters an admin has added can open it. Only reporters an admin has added can open it.

Sign-in works the same way as **Kíláàsì LMS**, with reporters in the place of teachers and no family/parent accounts:

- **Reporters** sign in with **Continue with Google** or a **one-time email link** (no passwords). Once signed in, they **stay signed in** on that phone: sessions last a year and renew whenever the app is used.
- **Admins** add reporters (and other admins) at **`/admin`** → *Reporters & admins*, and can **Deactivate / Reactivate** anyone. Deactivating signs them out at once; nothing is deleted.
- People in **`ADMIN_EMAILS`** are always admins and can't be locked out.
- Anyone not on the list gets "This email isn't on the Dánrawò reporters list" and never sees the quiz. The quiz page holds the answers, so a middleware checks sign-in before serving any page.

Plays are saved on each reporter's phone first, so the quiz works without data, and are sent to the server whenever the phone is online. Admins see every reporter's plays at **`/plays`** (*All plays*): monthly totals, a per-reporter table with their prize float, the **We'll check** plays waiting for a decision (Yes / No win, which then updates the reporter's phone), and a spreadsheet (CSV) download.

## What's in here

```
public/              the website (plain HTML, no build step)
  index.html         the quiz app
  signin.html        sign-in page (the only page served before sign-in)
  admin.html         Reporters & admins
  plays.html         All plays (admins)
  cards.html         Question cards: upload the checked spreadsheet (admins)
  _headers, robots.txt
  manifest.webmanifest, sw.js, offline.html, icons/   lets phones install it as an app
functions/
  _middleware.js     checks sign-in before serving any page
  api/[[path]].js    every /api/* request goes to lib/router.js
lib/                 the server code (same layout as Kíláàsì)
  router.js          list of all API addresses
  auth.js            email sign-in links, Google sign-in, sessions
  admin.js           reporters & admins, deactivate/reactivate
  plays.js           plays sent from phones; All plays page; deciding "We'll check"
  cards.js           producer's question cards, sent to every phone
cards/
  fakoyo-cards.csv          the approved Fakọyọ list (built in, like danrawo-cards.csv)
  fakoyo-draft.csv          Claude's original Fakọyọ drafts, kept for picking more later
  danrawo-cards.csv         the reviewed card list (built in; later changes: upload at /cards)
  build_seed.mjs            rebuilds lib/seed-cards.js from danrawo-cards.csv and fakoyo-cards.csv
  danrawo-cards-draft.csv   Claude's original drafts, kept for picking more cards later
  build_drafts.py           rebuilds the drafts sheet
  email.js           sign-in emails (via Resend)
  util.js            small helpers
schema.sql           database tables (run once)
```

Costs: Cloudflare free plan (Pages + D1) and Resend free plan (3,000 emails/month).

---

## Setting it up (once)

The `danrawo` Pages project already exists and is connected to the `ayobaayan/danrawo` GitHub repository.

### 1. Database (Cloudflare D1)
1. dash.cloudflare.com → **Storage & Databases → D1 → Create** → name it `danrawo`.
2. Open it → **Console** → paste the whole of `schema.sql` → **Execute**.

### 2. Pages settings
In **Workers & Pages → danrawo**:
1. **Settings → Build** → **Build output directory**: change `/` to **`public`**.
2. **Settings → Bindings → Add → D1 database**: variable name `DB`, database `danrawo`.
3. **Settings → Variables and Secrets** (Production):

| Name | Type | Value |
|---|---|---|
| `ADMIN_EMAILS` | Text | the email(s) of the people who manage reporters, comma-separated |
| `APP_URL` | Text | `https://danrawo.ibileworld.com` |
| `EMAIL_FROM` | Text | `Dánrawò <danrawo@ibileworld.com>` |
| `RESEND_API_KEY` | Secret | the same Resend key Kíláàsì uses works (ibileworld.com is already verified) |
| `GOOGLE_CLIENT_ID` | Text | step 3 |
| `GOOGLE_CLIENT_SECRET` | Secret | step 3 |

4. **Deployments → Retry deployment**: bindings and settings only apply to deploys made after you add them.

Until the database is connected, the site shows "Dánrawò isn't connected to its database yet" instead of the quiz.

### 3. "Continue with Google" (optional; email links work without it)
The easiest way is to reuse Kíláàsì's Google client. In console.cloud.google.com → **APIs & Services → Credentials** → open Kíláàsì's **OAuth client ID** and add:
- Authorised JavaScript origins: `https://danrawo.ibileworld.com`
- Authorised redirect URIs: `https://danrawo.ibileworld.com/api/auth/google/callback`

Then copy the same Client ID and Client secret into the Dánrawò settings above.

### 4. Test before email is set up (optional)
Add `DEV_SHOW_LINK` = `1` to the **Preview** environment only. The sign-in page then shows the link on screen instead of emailing it. **Never set this in Production**: anyone on the list could be signed in by anyone.

### 5. First sign-in
1. Go to danrawo.ibileworld.com and sign in with an `ADMIN_EMAILS` address.
2. Tap **Manage reporters** (or go to `/admin`). Add each reporter's name and the email they'll sign in with (their Gmail, if they'll use Google).
3. Tap **Copy WhatsApp invite** and send it to them.

---

## Putting Dánrawò on a phone as an app

Open danrawo.ibileworld.com and sign in first, then:
- **Android (Chrome):** ⋮ menu → **Add to home screen** → **Install**. The app shares Chrome's sign-in, so there's no need to sign in again.
- **iPhone (Safari):** Share button → **Add to Home Screen** → **Add**. An iPhone keeps the app's sign-in separate from Safari, so sign in once more inside the app. Email links open in Safari, so in the app use **Continue with Google**, or ask for an email and type the **6-digit code** from it.

The app never stores the quiz on the phone (it holds the answers): it needs data to open, and shows a "No connection" page without it.

## Week to week

- **New reporter**: `/admin` → add them → Copy WhatsApp invite.
- **A reporter leaves or loses their phone**: `/admin` → **Deactivate**. They're signed out of every phone at once. **Reactivate** lets them back in.
- **Plays**: `/plays` (or **All plays** at the bottom of the quiz). Decide any **We'll check** plays after watching the footage; download the month as a spreadsheet for the accounts.
- **Quiz cards**: the master list is `cards/danrawo-cards.csv`, with the columns **Game** (Paríẹ̀, Kájúẹ̀ or Fakọyọ), **Question** and **Answer**, one question per row, checked by a native speaker. It is built into the app (`lib/seed-cards.js`): for any game that has no cards yet in the database, the app loads that game's built-in list by itself, so no SQL or upload is needed. It never reloads a game that already has cards (even taken-out ones). The approved Fakọyọ list (`cards/fakoyo-cards.csv`) is built in the same way. A one-time update (`applyOnce` in `lib/cards.js`, recorded in the `done_once` table) brings an existing database in line with these lists: questions reworded from English into Yoruba (Note column starts "English: …") replace their English versions, missing approved questions are added, and unapproved Fakọyọ drafts are taken out of use. Straight after, a second one-time step deletes every question that is out of use; phones that last synced before that get the whole question list again (`cardsAll`), so deleted questions leave them too. To add questions later, upload a CSV UTF-8 file at **`/cards`** with the same three columns, holding only the new questions (or the whole list: questions already there are matched by their wording and just get any changed answer). Admins can also type in a single Paríẹ̀ proverb, Kájúẹ̀ question or Fakọyọ question, on the Cards page or in the quiz's Question cards screen; it goes to every phone. Admins can **Edit** any question or answer on the Cards page; phones get the change next time they have data. Fixing tone marks or an answer keeps the card; rewording a question saves it as a new card and takes the old wording out. Reporters can't add, edit or remove questions; once the producer's questions reach a phone, it uses only those. Only admins see the **Question cards** button on the quiz page; there, each question has **Take out of use** next to each question, which takes it off every phone. An upload never takes questions out; to stop using one, press **Take out of use** next to it in the list on the same page. A reworded question counts as a new one, so take the old wording out by hand. Each Paríẹ̀ play gets a random fresh proverb; each Kájúẹ̀ play is dealt 3 random fresh questions, never two that give each other away. "Fresh" means no reporter has used it in that city this month.

## Local testing

`wrangler pages dev` needs a test `wrangler.toml` with a D1 binding (`DB`), `ADMIN_EMAILS` and `DEV_SHOW_LINK = "1"`. Keep it out of this repository, like Kíláàsì, so the dashboard settings stay in charge.

- **Fakọyọ (added Dec 2026)**: game code `f`. Databases made before it only allowed Paríẹ̀ and Kájúẹ̀ (`CHECK (game IN ('p','k'))`), so the first time the new version runs it copies the `plays` and `cards` tables into new ones without that limit, in one all-or-nothing step (`lib/cards.js`, `allowAllGames`). No SQL to run by hand.
