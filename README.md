# Clozest — customer app

The app customers use to find a salon near them and book a time. It is a mobile-first web app (it can be
added to the phone's home screen) and talks only to [apni-dukan-backend](https://github.com/Premanshu-jha/apni-dukan-backend).

Home lists the salons near the customer. Categories (like Swiggy's Food and Instamart) show only once open
(`CATEGORIES` in `src/features/home/categories.ts`, `live`): today only **Salon** is, so there are no tabs;
**Services** is hidden until it opens. Kirana isn't on `main` at all (not even hidden): it stays on the kirana branches
until it launches. Shop owners and the field team use separate apps (partner and admin), not
this one.

## Run it on your laptop

You need Node 22.12 or later and the backend running (on your laptop at `http://localhost:8080`, or on Railway). The unit tests (`npm test`) need Node 22.22.2 or later (jsdom 31).

```bash
npm install
cp .env.example .env.local     # then edit the two values
npm run dev                    # http://localhost:5173
```

| Setting | What it is | Example |
| --- | --- | --- |
| `VITE_API_URL` | The backend's address, no trailing slash | `http://localhost:8080` or `https://apni-dukan-backend-production.up.railway.app` |
| `VITE_TURNSTILE_SITE_KEY` | Cloudflare Turnstile **site** key (public). Leave empty when the backend has no `TURNSTILE_SECRET_KEY` | `0x4AAAAAAA…` |
| `VITE_GOOGLE_CLIENT_ID` | The Google **web** OAuth client id (public) for Continue with Google. Leave empty until it is created and the backend's `GOOGLE_SIGN_IN_CLIENT_IDS` lists it: empty, the button never shows (and the CSP opens nothing for Google). For the Android app: the GitHub variable of the same name. A value that isn't a client id stops the build | `123-abc.apps.googleusercontent.com` |
| `VITE_SUPPORT_EMAIL` | The support address on Contact, sign-in and the policies. Not set or empty: `support@clozest.in`. The build stops on a stand-in (`…@example.com`), a space or half an address; only `--mode e2e` may have one | `support@clozest.in` |
| `VITE_GOOGLE_MAPS_KEY` | Google's key for the map (Maps JavaScript API; public, limited at Google to our address, this API and a daily quota). Empty: no map anywhere, the CSP opens nothing for it; the way to a salon is its address, distance and direction, and a place is saved without a map | empty |

All are public values baked into the page at build time. No secret ever goes in this app.

The backend must allow this app's address in `CORS_ALLOWED_ORIGINS` (it already allows `http://localhost:5173`).

| Command | Does |
| --- | --- |
| `npm run dev` | Dev server with hot reload |
| `npm run typecheck` | TypeScript check |
| `npm run lint` | oxlint |
| `npm test` | Unit tests (Vitest) |
| `npm run e2e` | End-to-end tests (Playwright): a real browser drives the app against a fake backend |
| `npm run build` | Type-check and production build into `dist/` |
| `npm run icons` | Make the PNG icons from `public/icon.svg` and `scripts/brand/` (commit them) |

CI runs type-check, lint, unit tests, build, the end-to-end tests, the security-headers check (Caddy), `npm audit`
(high and critical) and a gitleaks secret scan on every pull request. Dependabot proposes npm and GitHub Actions
updates weekly.

**The `plist` override.** `package.json` overrides `plist` to `^5.0.1` because of GHSA-rwwr-mcmf-whxp (no fixed 3.x).
It is a build tool only, never in the app, and we use it only for Android. It breaks `native-run`'s pairing with an iOS
device: `plist` 5 returns a `Uint8Array` where `usbmuxd.js:92` expects a `Buffer`.
Whoever adds iOS must drop the override or add an audit exception. Without the override the advisory comes back, and CI
here runs plain `npm audit`, so an exception needs a script like the partner app's `scripts/audit.mjs`.
Remove the override once `@capacitor/cli` uses `plist` 5 itself.

### Tests

Every situation a customer can run into is listed in [`docs/scenarios.md`](docs/scenarios.md): the journey, what
the backend answers, what the screen shows, and which test proves it. New work adds or updates rows there, and
reviews walk the list against the code.

- **Unit tests** (`src/**/*.test.ts`): India time, money, phone numbers, the profile steps, the booking draft, and
  the API client (one shared refresh, the newest saved token, a refresh landing after sign-out, busy retry, error
  codes).
- **End-to-end tests** (`e2e/`): Playwright on a phone-sized Chromium, against `e2e/mockApi.ts`, a fake backend
  whose answers follow the backend's records and error codes (`.env.e2e` points the app at it). Journeys: sign-up
  to booking, blocked location, a time taken by someone else, move and cancel, a late cancel, messages, sign-out
  and the next person, two tabs sharing one session, a failed "sign out everywhere", a removed service in a saved
  draft. A failed run in CI keeps its traces as an artifact.
- **The tests' clock** (`e2e/clock.ts`): every end-to-end test starts at 11 am India time on Wednesday 23 December 2026,
  whenever it runs, so none depends on the hour, the weekday or the end of a month. A test about another time or day
  sets it itself with `page.clock`.

## Screens

Everything needs sign-in, because the backend's salon endpoints need a signed-in session, except the public pages
(About, Contact, Terms, Privacy), which anyone can open. The guards in
`src/app/guards.tsx` send people to the right step; a first-time visitor opening `/` signed out lands on About, while
anyone who has signed in on this browser before goes straight to sign-in.

| Route | Screen | Backend calls (`/api/v1/…`) |
| --- | --- | --- |
| `/language` | Public. Choose your language: each language in its own script; first on a phone where none was chosen, and from Change on sign-in | — |
| `/about` | Public. The customers' front page (a first-time visitor at `/` comes here): what Clozest is, booking is free, **Sign in or sign up**; "Own a salon?" opens partner.clozest.in | — |
| `/contact` | Public. Email, phone, address, grievance contact | — |
| `/terms`, `/privacy` | Public. Terms of service and privacy policy (DPDP Act), for customers | — |
| `/signin` | Mobile number + robot check; links to the public pages at the bottom | `POST auth/otp/send` |
| `/signin/code` | 6-digit SMS code, resend after 30 s | `POST auth/otp/verify` |
| `/signin/recover` | Lost phone: email + new number, a code to each | `POST auth/recover/start`, `auth/recover/complete` |
| `/welcome/email` | Step 2 of 3: email and its code | `POST auth/email/send-code`, `auth/email/verify` |
| `/welcome/name` | Step 3 of 3, last: "What should we call you?" | `PATCH auth/me` |
| `/` | Home: "Good morning/afternoon/evening, {first name}" (India time); the next booking ("Your booking") and "Want to book again?" → Book now; then where they are looking (one line, "Change"), search, price tabs and every salon of the city, nearest first | `GET salons/list?lat&lng[&q&qKind&group&stayInGroup&category&womenStaff&cursor]`, `salons/list/count`, `me/bookings?when=upcoming` (and `when=past`, first page, only when nothing is coming up) |
| `/salons/:id` | Salon: all its photos at once (outside, at most three inside; one large with `?photo=`), rating, price group, kind, brand, Directions, Share and Save, women staff, offers (and its offer-messages switch once visited), services to tick (with offer prices), what the salon says, who works there, its work (`?all-work=1`, one large with `?work=`, and "Something wrong with this photo?"), opening hours, address, landmark and number; `?offer=` picks the offer's services | `GET salons/{id}`, `salons/{id}/services`, `PUT salons/{id}/offer-messages`, `POST salons/{id}/work-photos/{photoId}/reports` |
| `/salons/:id/way`, `/bookings/:id/way` | The way there on Google's map; without it address, distance and direction. From a booking also "I can't find the salon" | `GET`/`PUT me/directions`, `POST directions`; `POST bookings/{id}/cant-find` |
| `/saved` | Saved salons, the last saved first: book, take off and Undo, 30 at a time | `GET me/saved-salons`, `PUT`/`DELETE me/saved-salons/{id}` |
| `/stopped-salons` | Salons whose messages are stopped, with Start again | `GET me/stopped-salons`, `PUT salons/{id}/messages` |
| `/salons/:id/book` | "Who would you like?" (Anyone, or a barber's photo card, only when the salon has more than one barber who does all the chosen services, or the only one is a woman), day chips (7 days) and free times, each with when the visit would end ("10:00 AM to 10:30 AM") | `GET salons/{id}/barbers?services[&date]` (`date` only with the list's "Women staff" on), `GET salons/{id}/availability?services&date[&staffId]` |
| `/salons/:id/confirm` | Summary ("With {barber}" when one was chosen) and Book now | `POST bookings` (with `Idempotency-Key`, `staffId` only when a barber was chosen) |
| `/bookings` | Upcoming / Past | `GET me/bookings?when=` |
| `/bookings/:id` | A ticket with the time, the salon, the barber and the start code; the address and the salon's number to copy; services, Move, Cancel, notifications offer; when the salon changed the barber you asked for: Keep, Another time or Cancel (never a late cancel then); a finished visit: "Something wrong with this visit? Tell us in a chat" | `GET bookings/{id}`, `POST bookings/{id}/cancel`, `POST bookings/{id}/keep-barber` |
| `/bookings/:id/move` | New day and time, and the barber (the same picker) | `POST bookings/{id}/reschedule` (with `staffId` when chosen) |
| `/help` | Help: the chat with Clozest support (with our newest reply and "New reply" when there is one), Common questions, and Contact | `GET helpdesk/chat/state` |
| `/help/chat` | Chat with Clozest support: typing, a voice message, photos, videos and files; quick topics and the visit it is about; Seen; lines for solved, opened again and a new question; older messages on request | `GET helpdesk/chat[?before|after]`, `GET helpdesk/chat/state`, `PUT helpdesk/chat/read`, `POST helpdesk/chat/messages`, `POST files/ticket`, `files/ticket/voice`, `files/ticket/videos` |
| `/help/answers` | Common questions: 18 searchable how-tos, each with "Take me there"; what isn't answered goes into the chat | — |
| `/notifications` | Messages: newest first, unread marked, tap to open the booking, Mark all read, Show older | `GET me/notifications?app=customer`, `POST me/notifications/read` |
| `/profile` | "Language: <name>" button at the top; name, mobile, email, notifications switch, come-back reminders and offers switches, Language, help email, sign out, sign out everywhere | `PATCH auth/me` (name; `language`), `PUT me/salon-preferences`, `POST auth/logout`, `auth/logout-all` |
| `/profile/email` | Change email (SMS code first when the old email is verified) | `POST auth/email/change-phone-code`, `auth/email/send-code`, `auth/email/verify` |
| `/profile/delete` | Delete account with an SMS code | `GET auth/me/delete` (is the number paused), `POST auth/me/delete-code`, `auth/me/delete` |

## Flows

### Agreeing to the privacy policy (DPDP)

The Digital Personal Data Protection Act asks for consent, from adults, to a notice people can read in their own
language. So:

- **The sign-in screen** says Clozest is for people aged 18 or over, with the privacy policy one tap away.
- **Right after the code**, a new account sees **Before you start** (`/welcome/agree`, `AgreeStep`): three lines on
  what happens to their details, links to the Privacy policy and Terms, and a tick "I am 18 or older, and I agree…".
  "Agree and continue" waits for the tick and sends `POST /auth/me/consent {version, adult: true}` with the
  version the backend gave (`user.policyVersion`); then the name. "Not now: sign out" signs out.
- **When the policy changes** (the backend's `app.policy.customer-version`, the same date as `BUSINESS.policiesUpdated`),
  everyone is asked again the next time the app reads their account: "Our privacy policy changed" with the date,
  and nothing else opens until they agree (`signUpSteps` puts `agree` first; `FinishingProfile` keeps the steps in
  order, so a typed `/welcome/name` comes back to it). Where they were going is kept for afterwards.
- **409 POLICY_CHANGED** (it changed while the screen was open): the app reads the account again, clears the tick
  and says "The policy changed just now".
- **403 CONSENT_NEEDED** on any other call (the server refuses until they agree, e.g. a policy deployed while the app
  was open): the client marks the account `consentNeeded`, so the agree screen opens. The tick is kept only for this
  person and this version, and forgotten on sign-out; someone under 18 is told to tap "Not now".
- **The privacy policy is in all six languages** (`i18n/<lang>/privacy.json`); the page ends with "If a translation
  differs, the English version applies". The Terms stay in English, as before.

### The app guides itself

No customer should need anyone to explain the app:

- **Help on every screen.** `Page` puts "? Help" at the top right of every screen (Home: beside the bell). Signed
  out it opens Contact. The number of support's answers they haven't read stands on it ("99+" from 100), from
  `GET helpdesk/chat/state`: asked when a screen opens or the app comes back (2-minute stale time, no timer), never
  signed out or before the sign-up is finished.
- **The help page puts the chat first:** "Chat with us" (or, when we replied and it isn't read, our reply itself with
  "New reply"), then Common questions (18 searchable how-tos, each with "Take me there"), then Contact, where our
  number (10 AM to 7 PM) and email stand as text to copy. Nothing in the app calls or opens WhatsApp or a mail app. The rules quoted are the backend's own (free to cancel until 1
  hour before and for 10 minutes after booking; 3 missed or late cancels in 60 days pause online booking for 30
  days; 2 upcoming bookings at most). Writing needs no email and no name. Opened from a screen, the chat knows it
  (`from`, a key the backend keeps as `about`; a link may bring `topic`, `booking` and `text`, never over words
  already typed).
- **Every error offers support:** `ErrorState` adds "Still not working? Write to us", the error filled in.
- **How booking works** on Home until the first booking: one line ("How booking works ›", with Got it) that opens to
  the 3 steps and the rules line, so on a 360×640 phone a new customer still sees the search box and the first salon
  (Home's Verify email banner is a one-line box there too, and "At home right now? Save as Home" waits until How booking works is
  put away). A one-time tip after the first finished visit (come-back reminders, offer messages), and one-line hints
  the first time on a salon, Pick a time and a booking.
- **The rules before booking:** Confirm booking says them under Book now, for everyone (someone from a salon's link
  never saw Home). Paused for missed bookings (403 `BOOKING_BLOCKED`): "Missed by mistake? Write to us" opens the
  form with the subject and until when.
- **A shared salon link** (`/salons/<id>`, e.g. from a salon's poster) opened signed out: the sign-in screen says why,
  and the person comes straight back to that salon after sign-in, also when the saved session turned out to have
  ended. Not the salon page the last person had open when their session ended: the next person starts at Home. A
  place to come back to is kept 30 minutes, so a link opened on a shared phone by someone who never signed in doesn't
  take the next person there later.
- **A shared phone:** a sign-out anywhere (this tab, another tab, the backend ending the session) forgets the last
  person's cached data, help drafts, where they were going and what they searched for.

### Sign-up and sign-in

Who goes where: the route guards (`src/app/guards.tsx`) and `nextAfterSignIn` (`src/features/auth/flow.ts`).

```mermaid
flowchart TD
  open([Open the app]) --> saved{Saved session?}
  saved -- no --> before{Signed in on this browser before?}
  before -- "no, opened at /" --> about["/about: what Clozest is, Sign in or sign up"]
  about --> phone
  before -- yes --> phone["/signin: mobile number + robot check"]
  saved -- yes --> refresh[Refresh the session]
  refresh -- refused --> phone
  refresh -- ok --> done{Email and name done?}
  phone -- "otp/send 202" --> code["/signin/code: 6-digit SMS code"]
  phone -- "SMS_PAUSED / CAPTCHA_*" --> phone
  phone -. lost phone .-> recover["/signin/recover: email + new number, a code to each"]
  recover -- both codes right --> done
  code -- "WRONG_CODE / CODE_EXPIRED / TOO_MANY_ATTEMPTS" --> code
  code -- "verify 200" --> done
  done -- email missing --> email["/welcome/email: email, then its code"]
  email --> done
  done -- name missing --> name["/welcome/name: What should we call you?"]
  name --> done
  done -- yes --> back([Back to where they started, or Home])
```

### Finding a salon and booking

`LocationGate`, `SalonList`, `SalonPage`, `BookTime`, `ConfirmBooking`. Every backend answer on Book has its own
branch; the Idempotency-Key in the draft means a retried tap never books twice.

```mermaid
flowchart TD
  home([Home: Salon tab]) --> loc{Location?}
  loc -- "not asked yet" --> explain[Why we need it → Allow location]
  explain --> loc
  loc -- blocked or off --> guide[Step-by-step guide → Try again]
  guide --> loc
  loc -- outside India --> india[Clozest works only in India]
  loc -- ok --> list[Every salon of the city, nearest first]
  list -- none --> empty[No salon near you that you can book right now → Tell me when one opens near me]
  list --> salon["/salons/:id: tick services"]
  salon --> time["/salons/:id/book: day chips, free times"]
  time --> confirm["/salons/:id/confirm: Book now + Idempotency-Key"]
  confirm -- 201 --> booked([Booking with start code])
  confirm -- SLOT_TAKEN --> time
  confirm -- PROFILE_INCOMPLETE --> step[Missing sign-up step] --> confirm
  confirm -- "BOOKING_BLOCKED / TOO_MANY_BOOKINGS / TOO_MANY_CHANGES / OVERLAPS_YOUR_BOOKING" --> msg[Banner: the reason, e.g. when booking opens again]
  confirm -- "network timeout, retried" --> same[Same key: never two bookings]
```

### A booking's life

What the customer sees on `/bookings/:id` (`BookingDetail`). Move is offered only while `canMove` is true (more than
1 hour to go and the salon taking changes); Cancel while `canChange` is true.

```mermaid
stateDiagram-v2
  [*] --> CONFIRMED: booked
  CONFIRMED --> CONFIRMED: moved (more than 1 h before)
  CONFIRMED --> CANCELLED_BY_CUSTOMER: cancelled (within 1 h = late, a strike)
  CONFIRMED --> CANCELLED_BY_SALON: salon cancels, with a reason
  CONFIRMED --> IN_SERVICE: salon starts it with the 4-digit code
  CONFIRMED --> CONFIRMED: moved to an earlier time it was offered (switch on, someone cancelled)
  CONFIRMED --> NO_SHOW: not started 10 min after the start (a strike)
  IN_SERVICE --> COMPLETED: done
  COMPLETED --> [*]
  CANCELLED_BY_CUSTOMER --> [*]
  CANCELLED_BY_SALON --> [*]
  NO_SHOW --> [*]
```

### Staying signed in (several tabs)

`src/api/client.ts` and `src/store/session.ts`.

```mermaid
sequenceDiagram
  participant Tab as A tab of the app
  participant Lock as Lock shared by all tabs
  participant Saved as Saved session (localStorage)
  participant API as Backend
  Tab->>API: call with access token
  API-->>Tab: 401 (expired)
  Tab->>Lock: one refresh at a time
  Lock->>Saved: read the newest refresh token
  Tab->>API: POST /auth/refresh
  alt new pair
    API-->>Tab: tokens
    Tab->>Saved: save (other tabs follow by storage event)
    Tab->>API: the call again
  else refused (expired, reused, account gone)
    API-->>Tab: 401
    Tab->>Saved: sign out here, drop push, draft and cache
  end
  Note over Tab,API: Signing out waits for a refresh on its way, and one landing after sign-out is thrown away
```

## How it works

### Folders

```
src/
  app/          routes (App.tsx), guards, shell with the bottom bar
  api/          client.ts (fetch, refresh, retries), errors.ts, types.ts, one file per backend area
  features/     auth, home, location, salon, bookings, profile — one folder per part of the app
  components/   Button, Field, Card, Banner, Sheet, Chip, CodeInput, Turnstile; look.tsx (a photo or a salon's first
                letters, notes, facts, copy buttons) and Rating
  store/        session, location, booking draft (Zustand)
  lib/          India time, money, phone, storage, device name, config, serviceName, accountLanguage
  i18n/         the app's languages: index.ts (t, useT, setLanguage, setAccount), sync.ts, LanguagePicker,
                LanguageToast, and one folder of JSON files per language (en, hi, te, mr, ta, kn)
public/         sw.js (push notifications), manifest, icon, offline.html and offline.js
```

### Sign-in and the session

- Sign-up order: phone code → email code → name (asked last). `missingSteps()` in `store/session.ts` decides what
  is still needed; the backend refuses bookings with `403 PROFILE_INCOMPLETE` until all three are done.
- The **access token** (15 minutes) is kept in memory only. The **refresh token** and the user are saved in
  `localStorage` (`ad.session`) so a reload keeps the person signed in.
- `api/client.ts`: any 401 → one refresh → the request again. Requests that hit an expired token at the same time
  share one refresh. A refused refresh signs the person out; a network blip doesn't.
- `SERVICE_BUSY` (503) → wait `Retry-After` (at most 5 s) and try once more, only for reads and for calls with an
  `Idempotency-Key`.
- **Several tabs:** all tabs share the saved refresh token. A refresh takes a lock shared by the tabs
  (`navigator.locks`) and reads the newest saved token inside it, and each tab follows the others through `storage`
  events. Without this, a second tab would send an already-swapped token, which the backend treats as theft and
  answers by signing the person out everywhere (`REFRESH_TOKEN_REUSED`).
- **Signing out while a refresh is on its way:** sign-out waits for it, and a refresh that still lands afterwards
  is thrown away (its new token is signed out too), so the session never comes back by itself.
- **When the backend ends the session** (expired, signed out everywhere, account deleted on another device), this
  browser drops its notification subscription, the booking draft, cached data and the saved return path.
- A device name ("Chrome on Android · 4f2a") is made once and sent with sign-in and refresh.
- Known trade-off for now: a refresh token in `localStorage` can be read by a script injected into the page. Before
  launch it can move to an HttpOnly cookie (needs a small backend change).

### The city's list, price tabs, search and filters

`api/cityList.ts` reads it; `features/salon/SalonList.tsx` draws it (`PriceTabs`, `SalonCard`, `ListStates`). Needs backend
`feat/city-and-profile-2026-12` (#188).

- **Every salon of the city, nearest first**, 30 a page (`GET /salons/list`, `cursor`). The next page comes by itself when 10
  cards are left; the end is said. No salon can pay to move up, and the list says so.
- **Nothing is read again by itself.** The list is kept for an hour, so opening a salon and coming back shows the same tab
  and the same card in the same place (`place.ts`). Older than 5 minutes it says from when it is, with Refresh, which reads
  one page. It is kept for a starting point: within 200 m of it, walking about changes nothing.
- **Price tabs** (All, ₹, ₹₹, ₹₹₹) come with the first page (`tabs`; null on later pages, empty: no tabs). A tab shows the
  cards All has already brought at once, then its own list.
- **A card** says when you can come (`lib/salonCard.ts` `pillOf`), how far, two prices, the price group, the brand, and
  today's offer only when it is really lower and still has a free time; its usual price is then left off, since two prices
  for one service would need the 30-day lowest beside them.
- **Search** (`q`; `qKind=SERVICE` when the app knows it is one): a name looks in the whole city and moves the tab to where the salon is
  (`foundIn`), with the filters off (`filtersIgnored`); a service stays in the tab. A tab tapped on the results is sent with
  `stayInGroup=true`: only what is in it, page after page; none there says how many are in All (`allCount`, "100+" from 100). Requests wait for a 300 ms pause, none
  below 2 letters. A word in Hindi or another script that the app itself uses for a service is sent as the English word
  (`englishSearch`). The text is kept for the tab of the browser and cleared on sign-out.
- **Filters:** kinds (several) and women staff. The button counts (`GET /salons/list/count`) and says "Show 12 salons"; none: "No salons with
  these choices" in words, with no button. With fewer than ten salons the sentence above the list also counts those just outside the city.
- **Limits:** the server's `Retry-After` is waited for, then asked once more; the cards on screen stay. Offline the cards stay
  too, with the time they were read.

### The salon's page: its profile

`features/salon/SalonPage.tsx`. Everything the owner didn't tell is simply not there; nothing says "not added".

- **Photos** (`PhotoBlock.tsx`): the outside one and at most three inside, all at once in one block 240 px high whatever their number,
  from the 640 px copies (`photoSmallUrl`, `insidePhotoSmallUrls`; null: the big one). A wide outside photo is cut from below, so the
  name board stays. A tap opens one large (`PhotoViewer.tsx`): X, two arrows under the photo (none further at the first and last),
  swipe, arrow keys. One that doesn't load keeps its place; large it says so, and Try again reads the salon again (links run out).
- **Women staff ›** under the three buttons, from `goodToKnow` (`WOMEN_STAFF`); absent means "not told", never "no".
- **The salon says** (`SalonSays.tsx`): `says` (a ready line's words are ours, `says.ready1` to `ready5`; the owner's own stay as
  typed), `knownFor` (a tap ticks it and goes to the services; they stand first in the price list) and `goodToKnow`. Codes this app has no
  words for are left out.
- **Who works here** (`WhoWorks.tsx`): `people`; a tap opens somebody, "Book with Ravi" chooses him for the visit.
- **Our work** (`OurWork.tsx`): `workPhotos`, six and then all. **"Something wrong with this photo?"** (`ReportPhoto.tsx`): one of five reasons;
  what happens is the server's answer (`hidden`, `already`), never decided here. Hidden or gone (404), it leaves the page at once.
- **The number and the landmark** are text to read or copy (`publicPhone`, `landmark`), also on the booking; nothing calls. A salon without a
  number may take no new online bookings: `notTakingBookings`, said on its page.
- **Next free** comes from `load`, so also for somebody who came by a link.

**Women staff in Pick a time.** A woman (told with her yes) has "Woman" under her name; the only one who does the service stands alone,
chosen. With the list's filter on, women stand first and the first one free that day is chosen (`freeThatDay`), "Anyone" says it may be a man,
and when none was told of for the service nobody is chosen and no times show until they say who. "Anyone" tapped by hand stays (`draft.anyone`).

**Rating.** Only the stars at first. "Did you pay more?" stands where the booking has a `priceQuestion`; the answer goes as `paidMore`, left out when
there is none (also takes an earlier one back). What was typed is kept in memory over a visit to the chat, never on the phone.

### Location and nearby salons

- Salons are found near the phone's location, or near a saved place. Before the browser's Allow/Block prompt the app
  explains why. If location is blocked or off, a guide shows the steps for Android, iPhone or a computer, and "Or
  enter an address" leads to the saved places.
- The location is saved on the phone (`ad.location`) and shown in one line with "Change" ("Lake View Apartments, Kondapur"), from
  `POST /me/places/reverse-geocode` (the point rounded to 3 decimals). Sparing with Google lookups: within 300 m of
  the last point looked up its words are shown again, and Home looks up at most 3 times a day, so the person's own
  10 a day stay for setting places. Kept on the phone (`ad.locationAddress`, forgotten on sign-out). Not shown for a
  point worse than 1 km, or when the search is off or used up.
- **Saved places** (`/places`, also Profile → Saved addresses): Home, Work and others with a name, up to 10, kept on
  the backend (`/api/v1/me/places`). Each is set like a salon's address in the partner app: the four fields typed,
  then "Find on map", or "Use current location" (the pin at the GPS point, empty fields filled from the address
  there); then the pin is dragged (or the map tapped) onto the building. The map is Google's
  (`components/PinMap.tsx`), loaded once there is a pin; without a key, or when it doesn't load, the place is saved from the location or the address.
- Picking a place keeps a copy of it on the phone (`ad.chosenPlace`) and Home's line says "Home, Flat 4B, …". Home
  reads the saved list and follows a change to the picked place, or goes back to the current location when it was
  deleted (here or on another phone). Signing out forgets both.
- Accuracy worse than 1 km (usual on laptops) shows a warning that results may be off.

### Booking

- The draft (salon, services, day, time, idempotency key) is saved on the phone (`ad.draft`), so a reload keeps it.
- Changing the services clears the chosen time (a different length of booking needs a different slot).
- Book sends an `Idempotency-Key`; a retried tap never makes two bookings. A new key is made after any final answer.
- A draft saved on an earlier day keeps its services but drops a day or time that has passed.
- `IDEMPOTENCY_KEY_REUSED` (an earlier try whose answer never arrived may have booked) → "Check My bookings", and a
  new key for the next try.
- `SLOT_TAKEN` (booking or moving) refreshes that salon's free times, then → back to the time screen with "Someone just booked that time". `TOO_MANY_BOOKINGS` (2 upcoming) links
  to My bookings. Other errors show the backend's own message.
- All times are shown in India time (`lib/ist.ts`), whatever zone the phone is set to.
- **Each free time shows when the visit ends:** the start, and under it "to 10:30 AM" (the start plus the minutes of
  the services picked, `durationMinutes` in the availability answer), on Pick a time; on Move, the booking's own
  length (what the move keeps).
- **Coming back after booking (Home):** the heading "Good morning / afternoon / evening, Riya" by the clock in India
  (before noon, until 5 PM, after; worked out again when the app comes back to the front), "What do you need today?"
  under it, then "Your booking": the soonest booking still to come or under way ("Tomorrow, 11:30 AM to 12:15 PM",
  services and price, status, start code), opening the booking; "See all N bookings" when there is more than one.
  Then "Want to book again?" with Book now, which opens the same salon with the same services ticked (`?services=`,
  as the come-back message does). Not offered at 2 upcoming bookings (a third is refused). With nothing coming up,
  Book now repeats the latest visit that happened (`['bookings','past-latest']`, one page, read only then), if its salon can
  still be opened. A first-time customer, a slow or failed bookings read: Home stays as before. Home reads the
  upcoming list at most every 30 s.
- **Email first, from a booking:** a customer whose email is still pending who taps Pick a time is sent to verify it
  (as before); the email screen then says "One step before you book" and that they come straight back with what
  they picked still there (one note in place of the usual text). Opened from Home's banner, it doesn't.
- Move is hidden within 1 hour of the start (`canMove` from the backend). Cancelling within 1 hour warns that it
  counts as a late cancel.
- **Free times stay current:** while a list of free times is on screen it is asked for again every 30 s, and at once
  when a message arrives, so a time someone just took goes and one just freed appears without a reload. A refresh
  that fails keeps the times with a note; a picked time that got taken is cleared with "That time isn't free any
  more".
- **"Tell me if an earlier time opens":** a switch on Confirm (off by default, kept in the draft, not shown for a
  booking within the hour; sent as `earlierAlert` only when on, so an older backend isn't refused) and on the
  booking page while it can still move (`PUT /bookings/{id}/earlier-alert`). When someone's cancel or move frees an
  earlier time that day that suits the booking, the backend sends a `BOOKING_EARLIER_SLOT` message whose link is
  `/bookings/{id}?earlier=<start>`. The booking page then shows "An earlier time opened" with one button, "Move to
  …" (the usual move): first to move gets it; if someone else was first, "Someone else took … first" and a way to see
  other times; a time that passed, or is now too soon for the salon, says so. A link for a time the booking is
  already at, or a broken one, shows nothing extra. Needs backend V33 (PR #44).

### My bookings and busy salons

- **Past bookings** come 30 at a time, latest first, with "Show more bookings": the next page starts after the last
  booking's `startsAt` and `id`, sent back exactly as received (keyset pages; the backend reads times to the
  microsecond). Upcoming bookings are a few at most and come in one answer (the backend refuses a cursor there). A
  failed page or a tap while offline keeps the list and says so; focus moves to the first new booking (or the count);
  `aria-busy` while loading; cards far off screen aren't drawn (`content-visibility`).
- **Bounded refreshes:** a refresh of a paged list (a booking changed, coming back to the app) asks every loaded page
  again, one after the other, so the pages stay joined with nothing missing or twice; each is a 304 when unchanged.
  At most 10 pages are loaded (300 past bookings, 300 messages), then a note says so — for past bookings only when
  the page after the cap (asked once) isn't empty, so exactly 300 shows no note. TanStack's `maxPages` isn't
  used: it would drop the latest page from the top, and the backend has no "page before" to bring it back.
- **Too many salon reads:** past 60 salon pages, service lists and free-time checks a minute the backend answers 429
  with `Retry-After`. The salon page, Confirm and the free times say "Too many tries — wait a minute, then try
  again." Nothing retries at once (a 4xx is final; the client repeats only `SERVICE_BUSY`), and a failed refresh
  of a salon page already on screen keeps it with a note. Free times on screen are the one exception: they are
  asked again every 30 s whatever the last answer was (2 reads a minute, far below the 60), so a 429 there clears
  on its own once the minute is over.
- **Busy backend:** `SERVICE_BUSY` (503, `Retry-After: 5`) is tried once more by the client after `Retry-After`, then
  by the query twice more, each after `Retry-After` too.

### Notifications

- `public/sw.js` shows the backend's Web Push messages (`{type, title, body, url}`) and opens the app on tap, only on
  this app's own pages.
- Offered once after a booking, and as a switch on Profile. Needs the backend's VAPID keys; without them the app says
  notifications aren't set up. On iPhone, notifications work only after "Add to Home Screen".
- Signing out or deleting the account turns them off for this browser first. After every sign-in the browser's
  subscription is sent again, which moves it to the person now signed in (one browser never gets another
  person's messages).
- **In-app messages:** the bell on Home shows the unread count (checked every minute and when the app comes back
  into view). The Messages screen lists the same messages the backend sends as notifications, so nothing is lost
  if notifications are blocked. Tapping one marks it read and opens its booking (only this app's own pages).
  When a push arrives while the app is open, the service worker tells the page, which refreshes the bell, the
  bookings and any free times on screen at once. Needs the backend's `GET /me/notifications` (backend PR #22).
- An open booking refreshes every 30 s while it can still change (booked or in progress), then stops.

### Choosing a barber (round 2026-12)

`GET /salons/{id}/barbers?services=a,b` (no date: the app never asks who is free that day) gives
`{choose, barbers:[{id, name, photoUrl, bestAt, freeThatDay}]}`: the barbers who do **all** the chosen services. The
picker (`features/salon/BarberPicker.tsx`) shows **Anyone** (chosen from the start), then a card with the photo, the
name and "Best at" for each; from 7 barbers a "See all" sheet. With one barber doing all of them there is no choice and
nothing about a barber is sent (also when `choose` is true but only one fits). A barber's face is never cut: his photo
is shown whole (`object-contain` on a blurred copy of itself) at any text size, language or photo shape; large text on a
short phone uses the tight layout (`useTightScreen`, `lib/textSize.ts`): a 56 px square photo beside the name.
Choosing him asks for his free times only (`availability?staffId=`); if nobody of his is free that day it offers "Show
anyone's times" and his next day. `POST /bookings` carries `staffId` only for a chosen barber: 409 `SLOT_TAKEN` brings
his nearest times and whether anyone is free (`details.nearest`, `details.anyBarberFree`); 409 `BARBER_NOT_AVAILABLE`
(he left, or no longer does these services) goes back to the times with a line saying so. The booking shows the barber
(`barber`), who was asked for (`requestedBarber`) and, if the salon changed him, `barberChanged`: then the booking
offers **Keep** (`POST bookings/{id}/keep-barber`; 409 `BARBER_CHANGED` when it changed again), **Another time** (the
move screen, same picker) or **Cancel**, which is never a late cancel while the change stands (`lateCancelFrom` is the
start). A `BOOKING_YOUR_BARBER_CHANGED` notification opens the booking. The fake backend (`e2e/mockApi.ts`) answers all
of this as the server does, including `UNKNOWN_FIELD` for any field the contract doesn't have.

### The salon's page and its photos

- **Photos:** the front one, then the inside ones (`insidePhotoUrls`, the owner's order): swipe the strip; a tap opens one large
  (`?photo=N`, a history entry: the phone's Back and Escape close the photo, not the salon; arrows, a swipe or the arrow keys
  move along). One photo alone: no counter. None: the salon's first letters.
- **Facts** (`SalonFacts.tsx`): rating, price group (a tap says what it means), kind, what customers say, open till, how far, next
  free time. The next free time comes from the list's card, so it is missing when the page was opened from a link. What the backend doesn't tell yet (work photos, public profile, landmark, who works here, women staff) isn't shown.
- **Directions, Share and Save** are three equal buttons. The first services are on the first screen; a list of more than 7 starts
  with 6 and "See all".
- **The way there** (`bookings/Directions.tsx`): Get directions opens the way inside the app (below); the address and the salon's
  number (only while it shows one) are text with copy buttons.
- **A booking is a ticket** (`bookings/Ticket.tsx`): the time, the salon, who and the code; one row in the last half hour and on Home.

### The way to the salon (`features/way`)

- **What it shows:** Google's map (`components/RouteMap.tsx`) with the salon, the person's own dot and one way; Google's distance and time in the same
  card with "Google Maps" beside them; "Riding? Stop before you look at the map.", our warning and Google's own; the address, landmark and
  number. No turns, no voice, no choice of ways. Under 50 m: the front photo, "Look for this board."
- **The yes to Google** (`GET`/`PUT me/directions`, kept with the account): one line in a sheet at the first tap. "Only show the address" is
  remembered on the phone; afterwards "Show the way" opens the sheet. The switch under You takes it back. Before the yes nothing goes to Google.
- **Paid calls:** the map's script loads only when a map opens (`lib/googleMap.ts`); the way is asked once each time the screen opens
  (`useTheWay.ts`), after the map has loaded and the phone is sure to 100 m (or 5 s later), and again only on a tap. The dot moves without asking.
- **In memory only:** the way, its time and distance, and the phone's place; nothing in storage, the query cache or a log.
- **Without a map** (no key, script not loaded, key refused, limit, no way, offline): address, "1.2 km, north-east" (our own sum), Copy address, and
  Try again only where it can help. Offline when it opened: the way comes by itself once back.
- **Google hears** our site's address, never the page's (`auth_referrer_policy=origin`). Shops on the map can't be tapped, so nothing but Google's own logo leads out.
- **The map isn't tried with a real key yet:** `docs/map-phone-test.md` has the steps.

### "I can't find the salon" (`bookings/lost.ts`, `LostCard.tsx`)

One box, always under the ticket (on the booking and on Home) or under the map's warnings, from 30 minutes before until the kept time ends. The server
decides every state (`cantFind` on a booking); the phone's clock only shows and hides the button. Asked for every 10 seconds once something was sent.
"Sent" is said only when the server has it. Nobody answered in 3 minutes: landmark, number, a later time (once, also after the start), send again (once), and whether
a miss would count. A change of state never moves what stands under the box, unless there is more to say.

### Without internet, and a lost answer (`main.tsx`, `api/errors.ts`, `api/bookings.ts`)

- **Nothing waits unseen.** Reads and changes are tried even when the phone says it is offline (`networkMode: 'always'`, for all of them in `main.tsx`), so
  they fail at once: "You're offline. Nothing was sent. Try again." A change is never kept and sent later. Only a chat message waits, and it says so.
- **What was read stays**, with when it was read; the internet back, everything is read again (`refetchOnReconnect` is set by hand: with `'always'`
  the library leaves it off). A screen looks at `data`, never at `isSuccess`: a refresh that failed is an error with data.
- **"Nothing was sent" is said only when it is sure** (`ApiError.nothingSent`: offline before and after). Any other lost connection may have reached the server:
  for a cancel, a move, "Keep it" and "I can't find the salon" the booking is read once (`orFindOut`); done, it is said as done; not known, "we don't know if it went
  through". A booking keeps its `Idempotency-Key` until the server gave a final answer, also after Back and another time, so it is never made twice.

### Back, and where the focus is (`lib/nav.ts`, `components/ui.tsx`)

- **The arrow does what the phone's Back does:** to the screen before; `Page`'s `back` is where to go when there is none. `backFixed`: sign-in steps and a booking just made.
  `backWith` takes news to the screen before ("Moved to …") without putting it in the history twice.
- **On Home, Back first clears** the words, the tab and the filters (one more step in the history while something is on, `SalonList.tsx`); the next leaves.
- **A new screen is told:** the tab's title, and the focus on the heading; on Home after Back, on the card that was opened.
- **To tap: 48 px** for every button and link that stands alone (`e2e/tap-size.spec.ts` looks at every screen).

### Continue with Google, on the email step (round 2026-12)

It proves the email of the person already signed in with their phone; it never signs anyone in and keeps only the email
(no Google name, photo or id). `/verify-email` shows it first, then "or type your email" and the form, then "Why we ask"
and "You still sign in with your mobile number." (words `google.*`, Lakshmi's).

- **Flow:** `POST auth/email/google/start` gives a one-time `nonce` (10 minutes, one per person; asking again replaces
  it, so the app asks once and keeps it for 9 minutes). Google's window gives an `idToken` made with that nonce;
  `POST auth/email/google {idToken}` answers with the person as `auth/email/verify` does, and the app goes on to where
  the person was (the booking still filled in) with "Email checked: {email}".
- **The button is there only when Google can answer:** `VITE_GOOGLE_CLIENT_ID` set, the app at native level 6 or more
  (`AppSettings.nativeInfo`), the script loaded (website), and `start` not 503 (`GOOGLE_SIGN_IN_OFF` while the backend has
  no client ids, `SERVICE_BUSY`). Otherwise nothing shows and typing is as before. Offline: the same, silently.
- **Website:** Google's own button (`accounts.google.com/gsi/client`, loaded only on this screen, "Continue with Google"
  in the person's language). The CSP opens only Google's `/gsi/` paths, and only when the client id is set.
- **Android app:** `GoogleSignInPlugin.java` (Credential Manager, "Sign in with Google"; adds the libraries
  `androidx.credentials` 1.3.0 and `googleid` 1.1.0, no permission): our own light button drawn by Google's rules
  (white, 1 px #747775 line, the G in its colours). Native level stays 6 (this round's; nothing of it is released yet).
  An older app has no such plugin: no button.
- **Words for each result:** closed window `google.closed`; Google not answering, `GOOGLE_TOKEN_INVALID`, off, busy:
  `google.failed` (the button goes, except after a refused token, when it asks for a new number); `GOOGLE_EMAIL_NOT_PROVEN`:
  `google.notProven`; `EMAIL_IN_USE`: `google.taken` with the email (read from the token for display only), what to do,
  and "Get that account back", which ends this phone's own session and opens `/signin/recover`; `TOO_MANY_REQUESTS`
  (20 an hour for both calls): today's words. `PHONE_CODE_REQUIRED` and the SMS code's own refusals: see Change email below.
- **Change email has the same button** (`/profile/email`, design-spec 5, row 9: "after the SMS code, as today"). A person whose
  email is already checked gets the phone's SMS code first, as before; on the next step Google comes first, then "or type
  your email" and the form (no "Why we ask" there: they have an email already). The SMS code goes with the token
  (`googleVerify(idToken, phoneCode)`), the person lands on Profile with "Email checked: {email}". The same `GoogleChoice`
  and `GoogleNote` as the email step, so the same notes (taken, not proven, closed, not answering) and the same hiding
  (no client id, backend off, old app: only the typed way). `PHONE_CODE_REQUIRED`, `WRONG_CODE`, `CODE_EXPIRED` and
  `TOO_MANY_ATTEMPTS` from Google's call send the person back to the SMS code step, as the typed email does; the design
  has no words of its own for them, so the SMS step's own line (`profile.changeEmailPhoneFirst`, six languages) is what is
  shown, with no English server line for `PHONE_CODE_REQUIRED`. An email not checked yet has no SMS step: Google goes
  straight through.
- **Switching it on, in this order** (one Google Cloud project; nothing secret is involved, and no client secret or key file is needed):
  1. **Consent screen:** app name Clozest, support email, the privacy policy link; scopes `openid` and `email` only; then **published**
     ("In production"): in "Testing" only the listed test users get past Google's window.
  2. **A Web application client.** Its id is the one the app asks for and the token is made for. The Android app needs no origin on it (a
     website running this app would: its address under "Authorized JavaScript origins").
  3. **Android clients in the same project**, one for each key an app is signed with: package `com.clozest.customer` and the key's
     **SHA-1**. The test APK: CI's step "The test APK's key fingerprints" prints it. Google Play: the **app signing key** in Play Console
     (App integrity), not the upload key. Their ids are used nowhere; without one, Google's window fails on that build only.
  4. **The server first:** `GOOGLE_SIGN_IN_CLIENT_IDS` = the Web client's id (Railway). Until then it answers 503 and no button shows.
  5. **Then the GitHub variable** `VITE_GOOGLE_CLIENT_ID` = the same Web id (Settings › Secrets and variables › Actions › **Variables**).
     It is built in: the next build has the button, and after a merge to main the screens reach installed apps from native level 6 on.
     Empty: nothing changes. Anything that isn't a client id stops the build (`google-client-id.ts`); an Android client's id looks the
     same and can't be told apart: with it, Google's window fails.
  **Off again:** empty the server's setting (at once, for every app); the variable only from the next build.

### Chat with Clozest support (round 2026-12)

One conversation per person, shared with the partner app (backend `SupportChat`, api.md section 1; a view over their
helpdesk requests, so older requests are in it and the old `/helpdesk/tickets` calls are no longer used by this app).
No ticket is picked or shown: the backend finds the right request. Code: `src/api/chat.ts` (calls, joining pages, the
refresh), `src/features/chat/*` (screen, composer, bubbles, outbox, recorder, files), `src/features/help/Help.tsx`.

- **Reading:** the newest 30, then "Show older messages" (30 before the first one). An open chat asks for what is new
  every 15 seconds with `after=<last seq>` (never in the background; a push asks at once); each `seq` is kept once, the
  later copy wins (Seen, fresh file links). Far behind (over 500 messages), only the newest page is read again.
- **Writing:** typing; a voice message (recorded here, up to 3 minutes and 5 MB, listened to before it is sent);
  photos (shrunk on the phone), videos (up to 100 MB, straight to storage) and files (up to 10 MB, only downloaded). A
  message may carry a topic (My booking, Problem with a salon, Something else) and the visit it is about (the next
  visits and the latest 5 past ones, "Show older visits"), so nobody has to explain. Nothing typed or recorded is
  lost: the draft is kept per person; **sending goes through an outbox** that survives closing the app. Every message
  has its own `clientMessageId`, the same one on every retry, so a lost answer never sends twice (the server answers
  `REPEATED`). Offline it says "Waiting for internet" and goes by itself; 429 `TOO_MANY_MESSAGES` shows "Not sent"
  with Send again; one phone sends at a time (a web lock). Signing out forgets drafts, recordings and the outbox.
- **What shows:** "Clozest support · first name" above our answers, Sent / Seen under theirs, day lines, "New reply"
  above the first unread answer, and lines for **Solved**, **Opened again** (a message within 7 days of a solve) and
  **New question** (after 7 days). An old voice message from before this update (or any `audio/*` file) is always a voice
  player: never "Document.pdf". Outside 10 AM-7 PM India time the page says "Our team replies 10 AM-7 PM", the
  confirmation says it too and Call becomes a voice message.
- **Load:** one conversation read per open chat, the state read when a screen opens (2-minute stale time, no timer),
  polling that stops when the app is hidden, the read mark sent once per newest message.
- **Android:** the voice message needs the microphone. Its permissions, and what older apps do, are in the round 2026-12 changelog entry (native level 6).

### Salon cards

Ready-made designs (`src/cards/`) that carry a salon's own photo, name, area and one line of words, drawn in the
reader's language. A card is a few facts (`CardInput`): a design number, a line code or typed words, the photo, and a
"made with AI" mark. The app draws the picture itself, on the screen (`SalonCard`) or as a 1080 px PNG with no
internet (`cardPicture`). Nine designs plus the owner's own picture. All of them can be looked at on `/cards-test`
in development and test builds.

What a customer sees (`src/features/cards`, the salon's page and Messages), when the backend sends a card:

- **Messages:** a small picture beside the message.
- **A reminder** opens the salon's page as before, with the card as the first photo ("From the salon").
  A tap on the card shows it large, with **Book**. The card's own link and number are not shown: nothing leaves the app.
- **A birthday wish** opens large at once: Share (the card as a picture) and "See the salon". No booking button.
- While the salon shows its number, its page has it as text (the owner is told so when he turns it on).
- On every card: "Stop messages from this salon" (with Undo) and "Tell us" (the chat with Clozest support answers;
  "It isn't my birthday" opens the birthday on You).
- A card that was taken off says so. Without internet the salon's first letter stands in, with "Try again". Messages
  without a card, and a backend without cards, look as before.
- Counted and sent to the backend (`features/cards/seen.ts`): picture shown, opened large; once each, gathered for 3 seconds.
- Sharing the picture in the Android app uses `@capacitor/share` and `@capacitor/filesystem` (`lib/appShare.ts`), so it
  needs a new app build (native level 7).

- A photo smaller than 200 px, with nothing to see in it, or missing: the drawn design takes its place. An ordinary
  photo is toned to the card's colours; a good one is left as it is. The owner's own picture is always shown whole.
- Words never cover the top of a photo, where faces are. Long names wrap, then shrink; nothing is cut.
- "Made with AI" is a band under the photo, on the screen and inside the picture file.
- Sharing a photo from another site needs that site to allow reading it (CORS); if it doesn't, `cardPicture` says
  `PHOTO_NOT_READABLE`.
- The fonts (OFL, `src/cards/fonts/LICENSE.txt`) and drawing code load only when a card is shown.
- **The folder is the same in the partner and customer apps.** Change it in both, then put the number that
  `copies.test.ts` prints into `src/cards/CHECKSUM`.
- Screenshots of every design in English and Telugu: `e2e/cards.spec.ts`
  (`npx playwright test cards --update-snapshots` after a wanted change).

## Deploying

**This app is not deployed on Railway.** Its Railway service was deleted on 22 December 2026. What replaced it:

- **The website** (`clozest.in` and `www.clozest.in`) is a separate static website on
  Cloudflare Pages. It never calls the API.
- **The app** is the Android app (the APK; see [The Play Store app](#the-play-store-app-android)). After every merge to
  `main`, CI's `android` job builds the screens, signs them and sends them to the backend as a
  [screen update](#app-updates-screen-updates-and-the-update-prompt), which phones pick up. A change to the app's native
  part needs a newer APK.

Build settings (`VITE_API_URL`, `VITE_TURNSTILE_SITE_KEY`, `VITE_GOOGLE_MAPS_KEY`, `PHOTO_ORIGIN` and the others) are
GitHub Actions variables and secrets, read at build time. The backend's `CORS_ALLOWED_ORIGINS` lists the app's address,
`https://app.clozest.in`.

CI still builds and tests the web build, but nothing serves it publicly. The `Caddyfile` stays because CI's `headers`
job starts Caddy with it. `railway.json` is left over from the deleted service; nothing in CI reads it.

### Security headers

`security-headers.ts` works them out from the build's variables; the build writes them to
`dist/security-headers.caddy`, which the `Caddyfile` imports, and `vite preview` (the end-to-end tests) sends the same.

| Header | Value |
| --- | --- |
| `Content-Security-Policy` | `default-src 'self'`; scripts from the site (plus `https://challenges.cloudflare.com` when the Turnstile key is set, also its frame); API calls only to `VITE_API_URL`; images from the site, `data:`, `blob:` and `PHOTO_ORIGIN`; with `VITE_GOOGLE_MAPS_KEY` also Google's map (script `maps.googleapis.com`; pictures, calls and frames from its hosts; its fonts; workers from `blob:`), never inline or evaluated scripts; styles allow inline (the map and the Turnstile widget); no plugins; `frame-ancestors 'none'` (never inside another site's frame) |
| `Strict-Transport-Security` | `max-age=63072000; includeSubDomains` |
| `Referrer-Policy` | `strict-origin-when-cross-origin` |
| `X-Content-Type-Options` | `nosniff` |
| `Permissions-Policy` | `geolocation=(self)` (salons near you), `microphone=(self)` (a voice message to support); camera, payment and the rest off |

These are the web build's headers. The Android app gets the Content-Security-Policy as a meta tag instead.
CI's `headers` job builds as for production, starts Caddy with the `Caddyfile` (the build at `/app/dist`) and
checks every header on the app, a deep link, `sw.js`, the manifest and the offline page
(`scripts/check-headers.mjs`). The dev server sends none (hot reload needs inline scripts).

### Installing and offline

`public/manifest.webmanifest` lists the SVG icon and PNGs (192, 512, maskable 512) plus `apple-touch-icon.png` for
iPhone, all made from `public/icon.svg` and `scripts/brand/icon-square.svg` by `npm run icons` (sharp); commit the PNGs
after changing them.
`public/sw.js` keeps a small offline page (`offline.html`, its CSS, `offline.js`, the icon and the logo; store
`offline-v5`):
opening the app without a connection shows "You're offline" with "Try again" instead of the browser's error, in the
language saved in the app (`offline.js` reads `localStorage.language`; English with none). Nothing else is cached. A new
version of `sw.js` waits after installing; the app shows "New version available — Reload" and only that button
switches over. Change `OFFLINE_CACHE` in `sw.js` when the offline page changes.

### Kirana switch

`VITE_KIRANA_ENABLED` (build-time, off unless `true`) is the app's kirana switch. Kirana on in the app needs the
backend's `KIRANA_ENABLED` on too (off, its kirana paths answer 404 `KIRANA_OFF`); the backend on with the app off
shows nothing of the kiranas'. The customer app has no kirana screens yet, so off and on look the same today; when
kirana screens are built they show only while it is on. There is one app branch, `main` (the `kirana-customer`
branch is gone): kirana work is merged into `main` and stays hidden.

#### Kirana in the Play Store app: by branch, and the launch switch

The android job (`.github/workflows/ci.yml`) decides kirana for each build with `scripts/kirana-build.mjs`:

| The build | `VITE_KIRANA_ENABLED` (GitHub variable) not `true` | set to `true` (launch) |
|---|---|---|
| `main`, and any branch not starting with `kirana` | kirana **off** | kirana **on** |
| A branch named `kirana…` (`kirana-orders`, `kirana/cart`): a push to it, or a PR from it | kirana **on**, as a **kirana test build** | kirana **on** |

- **Testing kirana on a phone:** push your work to a branch whose name starts with `kirana` (lower case). CI builds
  on every push to such a branch, PR or not. On the run's page, under **Artifacts**, download
  `clozest-customer-android-kirana-test` (a .zip), unzip it and copy `app-debug.apk` to the phone; open it there (allow
  "Install unknown apps" for Files or Chrome when asked). The backend it talks to (`VITE_API_URL`) needs
  `KIRANA_ENABLED=true`.
- **Which app is on the phone:** a kirana test build shows a small "Kirana test build" label at the bottom left
  (`components/TestBuildMark.tsx`; taps go through it). Nothing else shows it.
- **Installing over another app:** every test APK built in this repo (main or a branch's PR), kirana or not, is signed with the same debug key
  (the `ANDROID_DEBUG_KEYSTORE_BASE64` secret, the same in both app repos; a fork's or Dependabot's PR gets no
  secrets and uses GitHub's cache `android-debug-keystore-v1`, the old key), so a newer one installs over the last and you stay signed in. Android refuses
  one installed over the Play Store's Clozest (another key), over an APK from before this change, over a newer
  run's APK (an older one is a downgrade), or over one signed with the cache's key (from before the secret, or a fork's or Dependabot's PR; that cache key
  is also dropped after 7 days unused): then uninstall the
  app first (Settings › Apps › Clozest › Uninstall) and sign in again.
- **Back to the normal app:** uninstall the test APK, then install Clozest from the Play Store (or the latest
  APK from a run of `main`).
- **A kirana test build takes no screen updates:** it is built without `CAPGO_PUBLIC_KEY`, so main's screens (kirana
  off) never replace its own. To see newer kirana work, install the next test APK. It is never signed for the Play
  Store (no `app-release.aab`) and never sent to phones as a screen update.
- **Nothing kirana reaches users before launch:** only builds of `main` are sent to phones, and `main` is never a
  kirana branch, so they have kirana off until the variable is `true`. Kirana code can be merged into `main` at any
  time: it stays hidden.
- **Launch:** set the backend's `KIRANA_ENABLED=true` first. Then set the GitHub variable `VITE_KIRANA_ENABLED` to
  `true` and start a **new** run of `main`: merge anything, or push an empty commit
  (`git commit --allow-empty -m "Turn kirana on"` then `git push` on `main`). Its screens, with kirana on, reach
  phones as a screen update. Don't use "Re-run" on an old run: it keeps that run's build number, which was already
  sent, so nothing new is sent. Phones with a
  kirana test APK keep it until it is uninstalled.

## The Play Store app (Android)

The same app is also an Android app for the Play Store ("Clozest", `com.clozest.customer`), made with
[Capacitor](https://capacitorjs.com): the website's build runs inside an Android web view from the app's own files,
under an address of the app's own (`https://app.clozest.in`, `capacitor.config.ts` › `server.hostname`), which is never
loaded from the internet (no DNS record, on purpose). The backend's CORS list (`CORS_ALLOWED_ORIGINS`), the Turnstile
widget's hostnames and the R2 bucket's CORS policy list it. clozest.in itself is now a static website on Cloudflare
Pages that never calls the API: the web build of this app is no longer served publicly (the app is the only way in).
The Android project is in `android/`. It works as the partner app's does (see its README, "The Play Store app"); in short:

| | Website | Play Store app |
| --- | --- | --- |
| Notifications | Web Push (`sw.js`) | Firebase Cloud Messaging (`src/api/appPush.ts`, `POST /me/push-devices`), through the same functions in `push.ts` |
| A notification tapped | `sw.js` opens its page of this app, else My bookings | the same rule (`notificationTarget`, `src/lib/appEvents.ts`) |
| Service worker, offline page, "New version — Reload" | yes | none (updates come from the Play Store) |
| Phone's Back button | the browser's | closes an open sheet, else goes back, else puts the app in the background (`src/app/NativeBridge.tsx`) |
| A salon's link (`https://clozest.in/salons/...`, shared on WhatsApp) | opens the website | opens that salon in the app once `assetlinks.json` is live |
| A salon's short link (`https://clozest.in/s/...`) | opens the salon's web page | the same page in the browser; its button opens the app |
| Notifications turned off for the app | the browser's settings | "Open settings" goes straight to the app's notification settings (`AppSettingsPlugin.java`); a phone that gets no token from Firebase is told so plainly; a sign-out offline drops the token at the next start |
| An old Android System WebView | — | one screen asking to update it in the Play Store (`appShellWithoutBridge`, the app's user agent mark `ClozestAndroidApp`), never the website inside the app |

**Building it on a laptop** needs Node 22.12 or later (`node -v`): the Android build tools load `plist` 5, which older
Node can't.

`isApp()` (`src/lib/platform.ts`) is the one question. `npm run android` builds for the app (`APP_BUILD=true`: no
`viewport-fit=cover`, no web manifest, the Content-Security-Policy as a meta tag) and copies it into `android/`; CI's
`android` job builds the test APK (`app-debug.apk`) on every run and the signed Play Store bundle (`app-release.aab`)
once the upload key is set. CI's variables and secrets are the partner app's, with this app's own
`GOOGLE_SERVICES_JSON` (Firebase's file for `com.clozest.customer`) and upload key. Links to clozest.in open in the
app once the static website serves `/.well-known/assetlinks.json` with this app's signing fingerprints (the upload
key's, and Google Play's app signing key once on the Play Store). Permissions, each asked
when first needed: location (salons near you), notifications and the microphone (a voice message to support: `RECORD_AUDIO`
and `MODIFY_AUDIO_SETTINGS`, asked on the first tap on the microphone; a photo uses the phone's own camera app, so there
is no camera permission); no `VIBRATE`: the light tick (`TickPlugin`) is Android's own touch feedback and needs none; `allowBackup="false"`. Icons and start screens:
`npm run android-icons`. For the store listing: the privacy policy (`https://clozest.in/privacy`), account deletion
(in the app: You › Delete my account, and on the web), and the data safety form (Pooja's list, 21 Dec 2026):

- **Personal info:** name, email address, phone number, other info (birthday, day and month).
- **Location:** approximate and precise (salons near you; saved addresses).
- **Messages:** other in-app messages (the support chat).
- **Photos and videos:** sent in the support chat.
- **Audio:** voice or sound recordings (voice messages to support, `RECORD_AUDIO`).
- **Files and docs:** sent in the support chat.
- **App activity:** other user-generated content (ratings).
- **Device or other IDs:** the notification token.
- All are collected and none shared (Google's form doesn't count service providers as sharing); none sold or used for
  ads; encrypted in transit; deletion in the app (You › Delete my account) and on the web. Every type is required for
  the app's function except birthday, photos, videos, audio and files, which are optional.

### Filling the SMS code (Android)

In the Play Store app the SMS code goes into the box by itself (`src/lib/smsCode.ts`,
`android/.../SmsCodePlugin.java`). The app asks for **no SMS permission** and never sees any other message; CI's
`android` job fails if the merged manifest (the app with every library) ever asks for READ_SMS, RECEIVE_SMS,
SEND_SMS, RECEIVE_MMS or RECEIVE_WAP_PUSH, and prints the permissions it has. The website and iPhones are unchanged
(the box keeps `autocomplete="one-time-code"`, so iPhones and browsers can still suggest the code themselves).

- **When:** each screen starts listening just before it asks the backend for the code (an SMS that came before
  listening started is never offered), and stops when the code screen closes, so Google's prompt never appears on
  another screen. Waiting for listening to start never holds up sending for more than 1 s. Screens: sign-in (and
  "Send a new code"), recovery (the new number's code), changing the number (the new number's code, only when the
  second code goes to the verified email: with two SMS the one offered could be either), changing a verified email
  (the SMS code) and deleting the account (the code fills the box; deleting still needs the tap).
- **Two Google APIs, started together, one message per start:**
  - **SMS User Consent** (works today, with the approved template `clozest_signin_code`, "123456 is your Clozest
    code. … - Clozest Network"): Google shows its own prompt with the SMS; the person taps **Allow** once and the
    code fills. Deny, or 5 minutes without an SMS: nothing happens, typing works as always.
  - **SMS Retriever** (no prompt), once the SMS carries this app's 11-character hash (a DLT template with the hash,
    waiting for Jio's approval, and the backend change below). Google hands that SMS over without asking.
  - An SMS with the hash reaches both, so Google's prompt first waits 2 s: if the Retriever delivers the same SMS in
    that time the prompt is dropped, and after one message nothing more is shown until the next start. So the same
    SMS never brings a prompt and an autofill, nor two prompts.
- **Only our own SMS:** the Android side (`SmsCodeText.java`) accepts a message only in our templates' wording
  ("123456 is your Clozest code. … - Clozest Network", with or without "App code …") and sends the page **only the
  digits**, never the message. Any other message (a bank's code, a fake SMS, even one the person allowed) is dropped
  and listening starts again, so our SMS still comes through. The code is filled only if it has the box's length (6). A code being checked or typed in full stays; a part typed is replaced. Sign-in checks it at
  once, exactly as when the last digit is typed; the other screens wait for their button, as before.
- **In the background** (the person went to read the SMS): Google's prompt is shown when they come back to the app,
  never over another app. A code that came while the code screen was still opening is given to it once, if it is
  less than 5 minutes old.
- **Older apps:** this is a native change (`android/native-level` 4). Screens that use it reach only apps with the
  plugin; and even so they check `Capacitor.isPluginAvailable('SmsCode')` first (test APKs always get the newest
  screens). No Google Play services (some phones without Google): typing, as always.

**The app hash, per signing key** (`node scripts/sms-app-hash.mjs <certificate> [app id]`, Google's computation;
works in Windows cmd). Each key that signs the app has its own hash:
- **From the Play Store:** Play Console › the app › Test and release › App integrity › App signing › "App signing
  key certificate" › Download certificate (`deployment_cert.der`), then `node scripts/sms-app-hash.mjs
  deployment_cert.der`. (Not the upload key's: Google re-signs the app with the App signing key.)
- **Test APKs:** CI prints it in the `android` job ("The test APK's SMS app hash").

**What the backend must change for the Retriever (not done yet; only after Jio approves the template):**
- A new MSG91 template for the approved DLT text "{#number#} is your Clozest code. It works for a few minutes only.
  Do not share it with anyone. App code {#alphanumeric#} - Clozest Network", with two variables (e.g. `##OTP##` and
  `##HASH##`), and its template ID in a new variable (e.g. `MSG91_OTP_HASH_TEMPLATE_ID`).
- Two hashes as variables, one per app: `SMS_APP_HASH_CUSTOMER` (com.clozest.customer) and `SMS_APP_HASH_PARTNER`
  (com.clozest.partner), each the Play App Signing key's hash.
- In `Msg91SmsSender.sendOtp` (every code: sign-in, recovery, phone change, email change, delete, editing), pick the
  app from the request's `X-Clozest-Client` header (`customer-app` / `partner-app`, already sent by both apps on every
  call): that app's hash with the new template; anything else (the website, no hash set) the current template. No
  change in the apps' requests. A code sent to another phone (the new number in a phone change) still carries the
  requesting app's hash, which is right: it is the app on that phone that listens, if any.
- The second code of a phone change (to the number the account has now) and the recovery code go to the same app.

### Opening the salon a walk-in's link came from (Android)

The founder's decision (16 Dec 2026): a walk-in's first WhatsApp links `clozest.in/?from=<salon code>` (the salon's
link code, as in `clozest.in/s/87v5vig`; before 25 December 2026 its shop code, digits from 1001). The website's Download hands it to Google Play as the install referrer
(`referrer=from%3D<code>`, websites PR #46). After installing, choosing the language and signing up, the app opens
that salon's page. The salon's web page (`clozest.in/salons/<id>`, or `clozest.in/s/<code>`) sends the same
`from=`, with `day=` when it shows a day's free times: the app then opens Pick a time on that day.
- **Reading it:** `InstallReferrerPlugin` (Google's Install Referrer library 2.2) is read once per install, at start
  (`src/lib/fromSalon.ts readInstallReferrer`). Only the code crosses the bridge (`ReferrerCode`, junit), never the
  referrer itself. The page checks it again: a link code, or digits from 1001, at most 12 (native level 8; before it, digits only). A referrer clicked more than a day
  before (an old install getting this version) opens nothing. If Play's service can't be reached, it is asked again
  at the next start.
- **With the app installed:** the manifest already claims `https://clozest.in` (App Links, with the websites'
  `assetlinks.json`), so `clozest.in/?from=1042` opens in the app. The claim lists paths (`/`, `/salons/…`, About,
  Contact, Terms, Privacy): every other address opens in the browser, among them the short link `clozest.in/s/<code>`,
  which the app has no screen for. Its web page's button opens the app on `/salons/<id>`. `NativeBridge` keeps the code and goes to Home,
  so the code never stays in an address. A salon's own link (`/salons/<id>`) opens as before.
- **Kept on the phone** (`ad.fromSalon`): through the language, sign-in, sign-up and app kills. From an install it
  is kept for a day (the phone is the installer's); from a tapped link, for 30 minutes (as a remembered return: a
  shared phone's next person never lands on it). The newest one wins.
- **Opening it** (`FromSalonOpener`, in the signed-in guard): once they are signed in, have agreed and given their
  name, and are at Home. A screen they were going to (a salon's link) comes first, and the salon opens the next time
  Home shows. The page opens on top of Home, so Back goes Home. If no salon has the code, it is forgotten; if the
  look-up is busy or the phone is offline, it is kept.
- **Where the code goes:** only to `GET /api/v1/salons/by-code/{code}` → `{"id"}` (backend `feat/grow-pro` d5ff954,
  api.md §9): 404 `SALON_NOT_FOUND` (none, not a salon, not approved, hidden for not paying) and any 400 (the
  backend's `VALIDATION_FAILED`, or the server's request firewall refusing an odd path with a bare 400) forget the
  code; 429, 503 or offline keep it for the next time Home shows. It counts as a salon read.
- **A link naming a language** (the walk-in's WhatsApp, `clozest.in/privacy?lang=te#walk-in`, opened in the app):
  with no language chosen on this phone yet, `?lang` is the starting language (`startInLanguage`, as the phone's
  own language would be; the first screen still asks, showing it). Only the six app languages; a language chosen
  before is never replaced.
- **Older apps:** a native change (`android/native-level` 5). Screens check
  `Capacitor.isPluginAvailable('InstallReferrer')` first, and the website never reads anything. Not proven on a
  phone yet (needs a Play Store install from the link).

### App updates (screen updates and the update prompt)

The app's screens are the website built for the app, packed inside it, so normally a fix would need a new Play Store
release and Google's review. Instead the app updates its own screens, and asks for a Play Store update only when one
is really needed (`src/lib/appUpdates.ts`, `src/app/AppUpdate.tsx`; the backend side is "App updates" in its README;
nothing of this runs on the website).
- **Screen updates (live updates):** after every merge to `main`, CI's `send-screens` job signs the screens the `android` job
  built and sends them to the backend (`scripts/release-screens.mjs`), only once every other job of that run has passed:
  one that failed, was cancelled or was skipped stops it, and nothing reaches phones. A pull request runs the same job
  without the sending step. A new CI job must be added to what it waits for (`src/lib/releaseGate.test.ts`). The app asks the backend on every start (and when it comes
  back after half an hour): `GET /api/v1/app-updates/customer?nativeLevel=&versionCode=&debug=`. A newer bundle is
  downloaded quietly by [Capgo's updater](https://github.com/Cap-go/capacitor-updater) (self-hosted: it talks only to
  our backend and storage, sends no statistics) and used **from the next time the app is opened** (`switchScreensAtStart`
  in `main.tsx`, before anything shows, after a quick look of at most 2 s that the backend still offers it; offline, it
  is used), never in the middle of a booking. Nothing on screen mentions it. A bundle is installed only if
  it was signed with our private key. New screens are marked as working only once the app's first screen has been
  drawn (`markScreensWorking`, `AppUpdate.tsx`); screens that don't get that far within 10 s go back to the previous
  ones by themselves, and that bundle is never downloaded again on that phone (nor one that failed to download three
  times). When the super admin pulls a release back, phones move back to the one before over their next two openings
  (the first fetches it, the next uses it).
- **Faster than the next start:** the app also asks every 10 minutes while it is on screen (never in the background),
  and when it comes back after being left for 5 minutes or more (Home, another app, the screen off) with new screens
  ready, it switches to them on the same screen, under a short "Updating the app…" cover. Never while something is
  open there: a sheet, text typed in a field, or the Subscription screen (a payment's answer would be lost); those wait
  for the next start. A quick WhatsApp reply (under 5 minutes) changes nothing. When the backend is down, open apps
  still ask only every 10 minutes; the quick look before switching (2 s at most) is never counted in App versions, and
  going back to the app's own screens needs the backend to say so at that moment.
- **Urgent fixes:** a release marked urgent (the super admin's **Mark urgent** on App releases, or a PR titled
  `[urgent] …`: CI sends the rest of the title as the note, `scripts/urgent-note.mjs`) shows a banner once it is
  downloaded, above the screen (never over it): "A fix for the app is ready. Save anything you're typing, then tap
  Restart", **Later** (hides that fix; a newer urgent one shows again) or **Restart** (switches at once, same screen).
  One banner at a time: Google Play's "new version" waits while it shows. Only on phones whose screens don't have that fix yet. Every other release stays silent. Use it for money,
  bookings, crashes, privacy or wrong information people act on.
- **Counted for the admin:** the first check of the day (the phone's date) adds `&first=true`, so the admin website's
  Analytics shows how many phones run each version (only the number: nothing about the phone or the person). The day
  is saved only once the backend answered, so a check that failed offline still counts the next time.
- **The native level** (`android/native-level`): screens are offered only to apps whose native part can run them. Raise
  it by 1 in any change to the app's native files (`android/app/src/main/**`, the Gradle files, `capacitor.config.ts`)
  or when a native plugin (any package with Android code) is added, removed or moves to another major or minor
  version; CI's `scripts/check-native-level.mjs` fails the PR otherwise, naming what changed. Phones with an older app
  then keep their screens until they get the new app from the Play Store. Plugin patch updates (Dependabot) need no
  raise.
- **Must update:** when the super admin sets an "oldest allowed version" above this app's, the app shows only "Please
  update the app to continue" from the next time it is opened (never over a screen someone is using). Update now opens
  Google Play's full-screen update, or the Play Store page when Google can't; when the Play Store has no update for
  this phone yet, the screen says to try again in a few hours, and Check again asks at once.
- **A newer version on Google Play:** a banner above the screen (in the page, never over a title or Back), "A new
  version of the app is available. [Later] [Update]": it downloads while the app is used, then "Restart" installs it;
  Later puts it off until the next start. Only in a Play Store install (Google's in-app updates); never in a test APK.
- **Google's review:** a version Google is still reviewing (newer than the "version on the Play Store" the super admin
  set on the admin website) keeps the screens it was submitted with. After Google approves a release, set that number
  on the admin website (App releases) so its phones get screen updates.
- **Setting it up (once):** on a laptop, in this repo, `npx capgo key create` makes `.capgo_key_v2` (private) and
  `.capgo_key_v2.pub` (public); it also writes the public key into `capacitor.config.ts`: undo that change
  (`git checkout capacitor.config.ts`), the key comes from CI. Put the public key's text in the GitHub variable
  `CAPGO_PUBLIC_KEY` and the private key's text in the secret `CAPGO_PRIVATE_KEY`, then delete both files from the
  laptop (keep a safe copy of the private one: losing it means a new Play Store release before screen updates work
  again). Make a long random token (`openssl rand -hex 32`) and put it in the GitHub secret `APP_RELEASE_TOKEN` and in
  the backend's Railway variable `APP_RELEASE_TOKEN_CUSTOMER`. Without these the app downloads no screen updates and CI
  sends none; everything else works.
- **Test APKs** (`debug`) always get the newest screen update, before the app is on the Play Store, so a release can be
  tried on a phone straight away.

## Languages

The app is in English, Hindi, Telugu, Marathi, Tamil and Kannada (about 1,550 texts per language, 275 of them the
backend's fixed messages). The language is chosen on the sign-in screen (each shown in its own script) and changed
any time under Profile → Language (also from the "Language: <name>" button with a globe at the top of Profile); it
applies at once and keeps whatever was typed. The language code is the partner app's (`src/i18n/index.ts`, `sync.ts`,
`src/lib/accountLanguage.ts` are the same files); a fix in one goes to the other.

- **Per account, saved on the account.** Signed in, the choice is the account's: kept on the phone as
  `language:<userId>` (two people sharing a phone each get theirs back when they sign in) and saved on the account with
  `PATCH /api/v1/auth/me {"language": "hi"}` (backend V83), so push and inbox messages are written in it. Signed out,
  the sign-in screen shows the phone's last choice (`localStorage.language`). At sign-in, first that applies: a
  language tapped on the sign-in screen just now; one chosen on this phone and not yet saved on the account; the
  account's own (`language` from `/me`, also over this phone's older one); else the phone's, saved on the account once.
- **Sending it** (`src/i18n/sync.ts`): fire and forget, one call at a time per account (tapping through the languages
  sends the first and then only the newest). A failed call waits on the phone (`language.unsynced:<userId>`) and goes
  again at the next start; a 400 (an older backend) is dropped. Never sent for an account that signed out meanwhile;
  two phones never send their languages back and forth.
- **The phone's own language** (`navigator.languages`) is shown on the very first open when the app has it; the
  sign-in screen still offers the others. Signing in (or recovering the account) with it on screen counts as choosing
  it: kept on the phone and saved on the account unless the account has its own.
- **Kept texts, no English flash.** The chosen language's texts are kept on the phone (`localStorage["language.texts"]`,
  not for English): a cold start shows them at once, and the download refreshes them. English is in the main download;
  each other language is a download of its own, fetched when chosen. Offline at start-up with nothing kept, English
  until the phone is back online. A language whose file is gone (a new deploy) reloads the app once.
- **Confirmation** (`LanguageToast`): after choosing, a line at the bottom for 5 seconds, in the new language, says it
  changed and where to change it again (Profile → Language, in that language's words).
- **Where the words are.** `src/i18n/<language>/<area>.json`, the same keys in every language; a text a language lacks
  shows in English. Blanks are `{name}`; counts use `{ "one": …, "other": … }`. In a component `const t = useT()` then
  `t('salon.bookNow')`; outside React `t()` from `src/i18n`, called when the text is needed.
- **The backend's messages.** `messageOf(e)` (`src/api/errors.ts`) looks for the app's words for the error's code
  (`error.json`), then for the backend's exact English message (`server.json`), else shows it as it came. Field
  reasons (`fieldError`) go through `server.json` too. Messages built with names or numbers in them stay English.
- **Push and the inbox** come in the account's saved language. A message written before that, in English only, shows
  the title its type has here (`notifications.type<TYPE>`, `titleOf`) when the app is in another language; its body
  stays as sent. A salon's "what went well" tags are shown in the reader's language.
- **Service names.** A name from the service list is spelt in the reader's script (`serviceName()`,
  `src/lib/serviceName.ts` and `service.json`, copied from the partner app: "Haircut" → "हेयरकट"); a name the salon
  typed is shown as typed; saved as given. Booking cards (Home's "Your booking", My bookings) and a booking's page
  show its services' pictures (`BookingServiceIcons`, at most 3), for someone who can't read the names.
- **Short words in tight places.** A booking's status pill never wraps or shrinks; the salon's name beside it wraps,
  and the services line keeps two lines so the price shows.
- **Outside the app's words.** The robot check (Turnstile) is drawn in Hindi for Hindi and in English otherwise
  (Cloudflare has no Telugu, Marathi, Tamil or Kannada), with a line in the language saying so. The phone's own menus
  in the location help are named in English, as most phones show them.
- **Dates and numbers.** Day and month names follow the language; times keep the app's own words; digits stay 0-9
  everywhere, never grouped.
- **Not translated.** The legal pages (About, Terms, Privacy, Contact) stay in English, the language they are binding
  in; their links, "Last updated" and About's way in are translated. Names people type, and everything saved, stay
  as entered.
- **CI check.** `src/i18n/i18n.test.ts` fails when a language lacks a text English has, has one English doesn't, an
  empty one, or different blanks. The first translations were written by AI (rules shared with the partner app) and
  should be read once by a native speaker of each language; `docs/i18n-to-check.md` lists the ones not read yet.

## Changelog

### 0.28.1 — the way back from 0.28.0: screens only (not released; used only if Premanshu says "pull it back")

- **Screens:** `src/`, `e2e/` and `docs/` are exactly as they were before 0.28.0 (main at `5a9da6f`, version 0.27.0). The movements, their
  words, tests and scenarios (PM10 to PM59) are in git history at 0.28.0.
- **Kept on purpose:** `android/` with native level 9 and `TickPlugin`. The level may only go up (`scripts/check-native-level.mjs`), and CI
  sends nothing when it goes down. No screen asks for the tick any more, so it does nothing.
- **Also kept:** `tar` 8.2.3 and `ws` 8.23.4 (without them the audit stops CI).
- It reaches apps with native level 9 as a normal screen update. Apps with level 8 still have the old screens.

### 0.28.0 — premium movements (not released yet, January 2027; needs a new app build)

- **Native change:** `android/native-level` 8 → 9, once for the round: `TickPlugin`, one light tick by Android's own touch feedback
  (`performHapticFeedback`, `CONTEXT_CLICK`). The phone's touch vibration setting decides; no permission is added. An older app keeps
  its screens until it gets the new app.
- **`tick()`** (`src/lib/tick.ts`): the one way for a screen to ask for it. Nothing on the website, in an app without the plugin or with
  "Remove animations" on (read at every tick); it never fails and is never waited for. It is asked for when another time is picked.
- **The ten movements** (`docs/scenarios.md`, PM10 to PM59). The shared parts are in `src/components/motion/`, the same files for both
  apps: every number comes in from outside (`src/components/movements.ts` has this app's), and a Sheet, Button or Page without them is
  as it was. All of it goes through `move()`: the final state first, then the movement over it, from where it is now; with "Remove
  animations" (read at each call) nothing moves. No library was added.
  1. **Shapes:** every first read has grey shapes that cross into the content in 200 ms (Home with the price tabs' row, a salon, times,
     Confirm, My bookings, a booking, Saved, Messages). Never on a refresh, a poll, "Show more" or kept data. `ad.tabs` on the phone
     remembers whether the city's list had price tabs, so that no empty row stands there. Shapes can be as tall as the screen before, which
     would keep its scroll place: a tab, Saved, Messages, "Past" and "Move to another time" open at their top (`useOpensAtTopUnlessBack()`
     in `lib/nav.ts`). The phone's Back keeps its place.
  2. **One line** slides along the bottom bar and the price tabs; the tabs' row glides with it.
  3. **The heart** fills from its foot, with one bounce, for the person's own tap only.
  4. **A card's photo grows** into the salon's page and settles into its first photo; Back takes it away at once. The photo and the
     window it is seen through only ever move (`transform`), so they stay together while the page under them is still being built. The
     photo is there from its first frame: where the browser hasn't kept it, it is drawn from the card's own picture. A tap on a card now also
     opens the page at its top: from a scrolled list it opened up to 116 px down, with the photo's top behind the bar.
  5. **Large photos follow the finger** and lean up to 6 degrees; at rest only one is drawn. A sideways move is
     taken from the browser (`preventDefault`), or it swallows the next tap after a quick swipe. The next one's big file is still not read ahead.
  6. **A light tick** when another time is picked.
  7. **The total's changed digits roll** on the salon's page after an own tick or untick. A price read again, and Confirm's total, never do.
  8. **The screen steps back** (0.92) behind every sheet; over a photo, a card or a live map it only gets dark. A sheet is drawn outside
     the page now. Closed, it is gone at once (for Android's Back, taps and screen readers) and only a drawing of it leaves.
     Whatever scrolls or measures the page while a panel closes goes through `atFullSize()`.
  9. **"Hold to cancel"** (1 second), an extra way under "Yes, cancel it", which stays first, filled and one tap. How to hold stands under it
     from the start. Not there with "Remove animations", nor when the text is so large that the panel would have to scroll for it. While a
     cancel is on its way "Keep it" is off; the panel can still be left, and then the page's own "Cancel booking" shows the loader and can't
     ask a second time (it could, before this round). If it failed the page says so, in view wherever it was scrolled to. A cancel belongs
     to the booking, not to the page (`useCancelBooking`): left and opened again, the page shows that it is still on its way, or what
     became of it, once; only for the person who sent it, and never after a sign-out. No rule or word of a late cancel changed.
  10. **A working button** shows its loader in the place of its words and keeps its size; the words come back beside it after 2.5 s. A tick
     only on the two cancel buttons; "You're booked!" draws its own, once.
- **Build tools:** `tar` 8.2.3 and `ws` 8.23.4, for new high warnings (neither is in the app).

### Unreleased — the next round, 27 December 2026 (needs the server's `feat/loyalty-switch-2026-12`, which goes live first: an older server refuses `readyWords`)

- **The nearest salon is far** (over 5 km): "The nearest salon in Hyderabad that you can book right now is about 24 km away." above the cards, with **"Tell
  me when one opens near me"** right there; a city without a salon says it in its own line; with no bookable salon anywhere it is the one thing to do, and
  "we'll come to you sooner" is gone. The distance is the first card's (`salonCard.ts` `farAway`): only for all salons (no words, filter or
  tab), and not when the phone's point is too rough to say it. The city is named because one just over its border may be nearer and isn't in
  this list. The button opens today's chat with the request and her area (100 m) written; nothing is sent before she taps Send, and what she
  had typed stays above it. Our team knows such a message by its screen key **`salons/tell-me`** (`about`). Once the server has it, the
  button says so, for places within 5 km, for this account on this phone until sign-out (`chat/tellMe.ts`); while it waits for internet it
  says that. In the chat: "We'll write to you here when a salon opens near you." **Somebody has to keep that promise by hand.** Nothing is
  sent automatically.
- **The time is the server's, not the phone's** (`src/lib/serverClock.ts`, Sneha's QA10): a phone 20 minutes fast hid the start code and
  "I can't find the salon" while the salon waited; a slow one called a late cancel free. Every sign-in and refresh brings an access token
  with the second it was made (`iat`); the difference to the phone's clock is added wherever a person is shown or offered something by a
  time. A slow answer is never taken for a wrong clock. Use `serverNow()` for that, `Date.now()` only to measure how long something took.
  Known from the first call after opening. **A clock changed while the app is open** shows against `performance.now()`, which nobody can set:
  more than a minute apart, the time may be wrong, and a new token is asked for within half a minute (`api/clockWatch.ts`). That clock stands
  still while the phone sleeps, so a phone whose clock was right asks for nothing when it is only ahead. Until the token comes, whether a cancel
  is late goes by the later of what the time can be (`latestNow()`), so it is never called free when it isn't.
- **A refresh whose answer is lost** (Sneha's R1; `api/client.ts`, `unanswered`). The server may have swapped the token already: it gives another
  pair for the old one within 30 seconds, then signs this device out, and after 60 seconds every device ("a stolen copy"). So the app asks
  again by itself, same token, after 2, 7 and 17 seconds, never later than 25 seconds after the first call left (asleep meanwhile: not at all).
  After that nothing asks by itself; the next call that needs a token does, as before (and if that one is lost too, the same series
  starts again). Everything that can ask (a 401, the start, the clock's
  watch, this) goes through `refreshSession()`: one request at a time, across tabs too. **Never call `/auth/refresh` another way, or on a timer.**
- **"Know somebody who'd like {salon}?"** with Share under the thanks for 4 or 5 stars, once, and only while the salon is
  on Clozest. The same link and words as on the salon's page (`useShareSalon`).
- **"Right now", because a paused salon isn't in the list** (Sneha's F1): `GET /salons/list` leaves out a salon that has paused, isn't paid or has
  no number, and doesn't say so. Every sentence that says how many salons there are, which is nearest, or that there is none, says it of
  those she can book right now. A new sentence about the list must do the same.
- **What the request holds and how it ends** (`chat/tellMe.ts`): it is one only while the app's own words stand in the message (`asks`); written
  over, it goes as an ordinary message. Untouched it says `readyWords: true`, and our team isn't rung. The empty "My area:" is gone. Above
  the box: "Your message has your location, to about 100 m." whenever a place stands in the words. The server keeps it as a request of its
  own, never the chat's `request`; "You've asked us" ends when the chat says that request is solved, else after 12 months.
- **Deleting the account while online booking is paused** (DRAFT words): the server allows it now; the screen says first until which day the pause
  stays on the number.
- **Policy words of this round: DRAFT, Premanshu has not approved them** (commits titled "DRAFT"): `privacy.rights1`, `keepDelete`, `walkIn1` (somebody
  who phoned), `collectLocation` (the place in "Tell me when one opens near me", at most 12 months), `why1` (our team may call
  about a booking that didn't reach the salon), `salonLine` (a reward's last day), Terms C25. They are true only with the
  round's server. **The date isn't changed yet:** it gets one new day on the release day, with the command in `docs/scenarios.md`, "The date of
  the policy words".
- **More in the Messages list** (server e703b395; an older one just doesn't send them): `CANT_FIND_*`, `STRIKE_REMOVED` open their booking;
  `ACCOUNT_MOVED`, `EMAIL_ADDED` come without a page and open You (`places` in `Inbox.tsx`). A kind the app doesn't know is shown as sent, with "•".
- **"Want a reminder for next time?" is one line** on Home and on a finished visit; tapped, it opens the same switches (read only then).
- **Loyalty ended at a salon** (its owner switched it off, or the plan ended: never said which; server `feat/loyalty-switch-2026-12`, api
  in Arjun's contract). An earned reward then has a last day: "You have 50% off here. Book in the app by 26 Jan." on the salon page, "You
  can still use it: book by {day}" at Confirm where it lowers nothing, "you can use your 50% reward again until {day}" in the cancel
  question. At the times, for as long as the server says (90 days): "Loyalty at {salon} has ended…", or the reward that ended with its
  day. The rule says what happens then (Pooja). The day is the server's `lastDay` / `rewardLastDay`, never worked out from `rewardEnds`
  (the midnight after it); **missing or null, no day is said anywhere** and today's words stay, so the app works with the server of
  27 December too (`src/lib/loyaltyDay.ts`). Past, or when the salon takes no bookings by then: the salon page doesn't promise it. The
  message `BOOKING_LOYALTY_ENDS` has a % sign in the list and opens the salon. Nobody is asked to agree again: `policiesUpdated` stays.
- **Continue with Google:** the Android build takes the GitHub variable `VITE_GOOGLE_CLIENT_ID`; without it nothing changes. See
  "Switching it on".

### Unreleased — the city's list, price levels and the new look (needs backend `feat/city-and-profile-2026-12`; the backend goes live first)

- **The policy words: DRAFT, Premanshu has not approved them** (27 December 2026; commits of their own, titled "DRAFT"). Pooja's final English, C1 to C40,
  in `privacy`, `auth`, `places`, `legal`, `howto`, `report`, `way` (six languages) and `Terms.tsx` (English): what Google gets, "I can't find the salon",
  "Did you pay more?", photo reports, days of use, price groups, how salons are listed, when an account can't be deleted yet, late cancels. Lines about ads and OpenStreetMap are out (`collectAds`, `adsLine`,
  `shareOsm`, `agreeAds`). Dated 28 December 2026: everybody agrees again once. Every place that date stands: `docs/scenarios.md`, "The date of the policy words".
- **A loyalty reward is for a booking in the app:** "your next booking here" and "a later booking" (`salon.myReward`, `salon.rewardKept`). The salon's counter
  looks only under the number it types and doesn't find a reward earned in the app.
- **The agree screen's title** stands whole under the bar when the bar cuts it.
- **The unread "Customers see your new number"** is asked again (`GET /auth/me`) before it is shown when the app is opened, and when he comes back to the
  app: gone when he has chosen another number since; not read, it stays (`useStillSeen` in `lib/numberSeen.ts`).
- **Customers see his new number: never found out by accident** (`lib/numberSeen.ts`, `features/profile/NumberSeen.tsx`; needs `customersSeePhone`, backend
  `6f2e24eb`). An owner whose salon shows the number he signs in with is told on "Change number" before the codes, and where to show another one. The app
  asks `GET /auth/me` then (a sign-in and a refresh say null) and sends no code before the answer, for at most 4 seconds; not read, it says what is so for
  sure ("if your salon's page shows…"), the change goes on, and he is told right after it. After "lost phone" a sheet says it, from that answer itself, and
  stays, also when the app is closed, until "Got it": every push to him goes nowhere at that moment. Before the codes nothing is said there.
- **Deleting a saved address** takes no tap in its first half second either (`FirstHalfSecond`, which every sheet uses too). A unit test fails when that
  half second gets longer.
- **A sheet takes no tap in its first half second** (`Scrim` in `components/ui.tsx`, so every sheet, as in the salon app). It opens under the finger, and
  the second half of a double tap on "Cancel booking" cancelled at once, also when that counts as late. A tap that comes too soon lights up the
  sheet's edge. The keyboard and screen readers count at once. In the browser tests the hand waits for it (`page` in `e2e/helpers.ts`).
- **Which person a profile is** (Sneha's L1 and L2; needs the backend's `person` and 409 `PERSON_CHANGED`, backend first): a salon can put somebody
  else on a profile, so the id alone is nobody. The app keeps the number beside the name they saw (`lib/askedFor.ts`) and sends it whenever it
  books, moves or keeps with a named person. Another person there by now: nothing is booked, "Lakshmi can't be booked here any more. Raju is
  there now.", whether the salon told us that he is a woman, and nobody is chosen until they choose (`salon/PersonGone.tsx`). While a change
  waits for her answer, "An earlier time" never offers the person the booking is with. Three Help answers put right.
- **For the go-live: once this app is out, the server never goes back below `69d5750f`.** `unchanged`, and "Anyone" at the same time, come from
  there; below `ebab8481` booking or moving with a named person is refused ("'person' is not a field of this request").
- **Which person, last round** (Sneha's P1 to P5 and the server's addition; needs the backend's `unchanged`, backend first):
  - Every tap on a name when moving goes along as `byName`, also when no question is open; never when the app or "Anyone" chose. A move that
    changed nothing (`unchanged`) is never "Moved": "Your booking is as it was: …"; unless a
    try before it, whose answer was lost, had moved it.
  - A corrected name keeps her tap. Somebody just refused is never chosen again from an older list: "We couldn't read who works here." with Try
    again (`salon/useBarberChoice.ts`, `notThere`), and the app never puts the new person in the place of the one she chose.
  - The picked time stays after "can't be booked here any more" and goes by itself when whoever she chooses next isn't free then.
  - Pick a time opened again says that "Anyone" is chosen now (`was` in the draft). Nobody left who does the service: other services, other
    salons, or back to the booking (`salon/NobodyDoes.tsx`).
  - "May be a man or a woman" under "Anyone" was cut in Tamil: the card is as wide as its longest word.
- **After Kabir's last walk** (needs the backend's "After Kabir's walk": `byName`, `womanNotTold`, `with` in the earlier-time link; backend first):
  - **A new time is no yes to a new person.** While the salon's change of person waits for an answer, "An earlier time opened" names on its button
    whose time it is ("Move to 11:30 AM with Lakshmi") and books her; without a name, or when she can't be booked, there is no button: "First
    choose below who serves you." (`bookings/EarlierTime.tsx`). Move says to the server which person was tapped by hand (`byName`).
  - Someone chosen as a woman is never booked under that profile once the salon doesn't say so any more (Pick a time, Confirm, Book again).
  - "The salon hasn't told us that Raju is a woman." on the booking, on the server's word (`womanNotTold`).
  - **A booking made clears the search**, the filters and the tab, so Home shows it on top.
  - **Common questions:** six more answers (a woman, a changed person, the door, is it free, missed bookings, the chat after 7 PM).
- **Zoya's look (brand review), C1 to C7, and one contract point:**
  - **A time is one piece:** "12:45 PM", "10 AM" and "సాయంత్రం 7" never break over two lines, in any language. `t()` and `lib/ist.ts` put a
    no-break space in it (`wholeTimes` in `i18n/index.ts`; call it on words that come from the server or are typed). `plainSpaces` takes it out
    of words that leave the screen. On a card "Filling fast" and the next free time stand on one line, or one under the other without the dot.
  - **My bookings with nothing booked** looks as Saved salons does (`components/EmptyScreen.tsx`, used by both).
  - **You:** "Write to support", "Common questions" and "Manage addresses" are rows with an icon and an arrow (`components/LinkRow.tsx`). The
    third way to the language is gone; the top bar's button and the Language card stay.
  - **Sign-in:** "Send code" is orange from the start; tapped without a whole number, the field has the focus and says what is missing.
  - The chat has the top bar's own arrow; "Anyone" shows the faces clear; Contact's first sentence has its link under it.
  - **Somebody else will serve you** is `barberChanged` alone. `barber` and `requestedBarber` can be one id with two names (a new person on the
    same profile, backend `880034fe`); then nothing is asked for in the old name (`lib/askedFor.ts`).
  - **A build with a stand-in for our email stops** (`support-email.ts`, see `VITE_SUPPORT_EMAIL`).
- **The last small batch** (the server at `dd14c882`):
  - A booking that doesn't count as missed says the salon didn't answer only when something was sent and nobody did.
  - Booking sends `expectedPriceIsFrom` beside the total: a fixed price that became "from" books nothing until it is seen.
    **A server from before this refuses the field, so no booking works until the backend is live: backend first.**
  - Lakshmi's (AI reviewer) third read: the lines about moving and cancelling late, and Kannada's "doesn't count".
- **After QA and security (Sneha, Nikhil), and the server's last fixes:**
  - With "Women staff" on, or when moving a booking with a woman, a list of people that can't be read is said, with Try again. No times and nobody chosen until she says who;
    "Anyone" always says "May be a man or a woman", on Confirm too. "Anyone" tapped where no woman was told of now works (it did nothing).
  - "I can't find the salon" and the salon's answer stay on Home and the booking while the salon's change of person waits for an answer.
  - Moving late says beforehand that a cancel afterwards counts as late. Cancel terms come from the server's `lateCancelFrom` alone.
  - Where somebody is stands in web addresses to about 100 m only (`round3`): the list, its count, Saved salons, "Ask us to add a salon".
  - Directions: a yes taken back on another phone asks once, not without end; the way is asked for only once Google has drawn the map.
  - A day's limit is said in the server's words, never as "wait a minute". With hundreds of cards a typed letter draws none again.
  - Saved salons: a quick Undo keeps the row and the focus, also when the first answer comes late.
  - `releaseGate.test.ts` fails when a test step in CI says anything but its command (`|| true`, its own `if`, another shell).
- **Last round before the final reviews:** after booking the arrow stays right after Directions, and the phone's Back meets the salon
  once; at the door, large text puts the code under the time; My bookings says when it is offline; quick typing needs one Back; a missed
  booking given away on the salon's word never says "Missed". Lakshmi's (AI reviewer) corrected Hindi, Telugu, Tamil, Kannada and Marathi.
- **Home lists every salon of the city**, nearest first, with price tabs, one search for names and services, and filters for the
  kind of salon and women staff. The next salons come by themselves; coming back from a salon keeps the place.
- **New cards:** a wide photo, when you can come, how far, two prices, the price group and today's offer.
- **The salon's page** puts the facts and the first prices on the first screen, with Directions, Share and Save as three buttons.
- **Pick a time** says "Choose a time." instead of a grey button. **A booking** is a ticket with its code.
- **Contact** has our number, email and hours as text to copy; Help is the chat first.
- **Removed:** "Featured nearby" ads in full, links and Call on salon cards, Share and Copy location, every Call and WhatsApp
  button, the place chips on Home, the field team's level (Premium, City Brand).
- **Directions inside the app**, on Google's map, with address, distance and direction when there is no map. No Google Maps link is left. OpenStreetMap is gone.
- **"I can't find the salon"**: one tap at the door, the salon's answer in the same place, and what to do when nobody answers.
- **You:** "Show the way on Google's map", to take the yes back.
- Saved salons: a salon without a photo keeps its first letters beside the heart.
- **The salon's profile:** all its photos at once and each one large; what it says, what it is known for, good to know, women staff, who
  works there, its work, landmark and number (as text). **A work photo can be reported.**
- **Women staff in Pick a time**, for whoever filtered by it. **Rating** asks "Did you pay more?" (only Clozest sees it).
- **Saved salons** have the city list's own card.
- Large text: two-line buttons and switches have room in Tamil and Kannada at 130%; a booking's number is never cut in its title; the times stand
  before what the colours mean; "Got it" goes under a hint's words. Pick a time and Confirm always open at their top.
- **Home:** a visit ahead stands first, one note at a time, and the reminders line only from the day before. **You:** our email is only on Contact now.
- Fixed: Back pressed the moment the chat opened stayed in the chat.
- **After the UX review (26 December 2026):**
  - Without internet, Book, Cancel, Move, "Keep it", a rating and every switch say at once that nothing was sent. Before, they waited without a word and went out later by
    themselves, also after the person had given up. An answer lost on the way is looked up, or said to be unknown.
  - The price on a salon's card is never covered by the price group.
  - A salon's page and Saved salons left open tell the time as it is now; "You're booked!" is said once.
  - A woman who chose a woman: women first when she moves the booking, and "Anyone" says "May be a man or a woman". When the salon says she agreed to somebody else, it is said to her
    (needs the backend's piece 3b).
  - The arrow and the phone's Back do the same; on Home Back first clears a search. Each new screen is told to a screen reader; the focus is never lost behind a sheet or after "See all".
  - At the door the salon's name is whole on the ticket and over the map. Everything that stands alone can be tapped on 48 px.
  - "Google Maps" stands under an address looked up with it (Home, "Find salons near"), as Google asks.

### Unreleased — before the Google Play release: tests on any day, and screens sent only when everything passed (26 December 2026)

- **Screens reach phones only after a fully green run.** Before, CI's `android` job sent them by itself after a merge to `main`, even when the tests of the same run failed. Now the job `send-screens` sends them, and only when every other job (`build`, `e2e`, `headers`, `android`, `secrets`) passed. Pull requests get their test APK as before. `src/lib/releaseGate.test.ts` fails when a job is added that the sending doesn't wait for.
- **e2e on a fixed day:** every e2e test starts at 11 am India time on Wednesday 23 December 2026 (`e2e/clock.ts`), in the test, in the fake backend and on the page. Before, three tests failed every Saturday and two every Sunday: the test salon is closed on Sundays. The app was right. A Saturday has its own test now: the weekly closing day says closed.
- **Words.** Hindi, an earlier time that is now too near (`bookings.earlierTooSoon`): it said "too early", now that too little time is left. Telugu: "sign in" is లాగిన్ everywhere (it was సైన్ ఇన్ in five places).

### Unreleased — services look the same as on the salon's web page

- On the salon page, Confirm and a booking, a service has its picture in navy on a round cream background, its name in bold, the minutes under the name and the price in bold. An offer's price on the salon page is the light orange, as on the web page.
- One look, `components/ServiceRow.tsx`, with the theme's `service` and `service-ink`; the small pictures on booking cards and the search chips stay as they were.
- Every tick box in the app has our own look (24 px, the real checkbox under it); a picked row has a 2 px blue edge and a light blue fill. At 10 services the rest are quiet and still readable, not faded.
- On Confirm and a booking, prices that don't fit beside a long service name go under it, never over it.
- An offer's old and new price stay together on one line; a total that wraps ends at the right.

### Unreleased — privacy words for the salon's web page

- The privacy policy says that stars and what a customer praised count in the salon's totals, which anyone can see in the app and on clozest.in, without the name; the comment is seen only by the salon. The policy's date is set on the day of the release.

### Unreleased — came late, and links with a salon's link code (the backend goes live first)

- A booking marked missed, whose customer came late and was added as a walk-in, says "Came late" in a quiet colour, and that it doesn't count as a missed booking (`cancelReasonCode` `CAME_LATE`). No "Cancelled by the salon", nothing to complain about.
- **Native change:** `android/native-level` 7 → 8: Google Play's install referrer may carry a link code too (`ReferrerCode`). It reaches phones only with a new app build; an older app still reads the number.
- `clozest.in/?from=` opens the salon with its link code (`87v5vig`, as in `clozest.in/s/87v5vig`) as with its number, once the backend's look-up knows link codes.

### Unreleased — from the first walk through the app against the real backend

- Home: while someone searches, or has a chip or filter on, the results come right under the search box; the tips, the next booking, "Want to book again?", saved salons and the ad step aside until it is cleared, and the box stays under the thumb.
- A service nobody near offers says so ("No salon within 2 km offers ‘Threading’ yet"), never "No salon named". A card names the area first, so a long address no longer cuts it off. "Find me again" says it looked.
- "Want to book again?" offers only a visit that really happened.
- Salon page: without internet it says so, with "Try again". Someone with 2 upcoming bookings is told there (and on Pick a time), before picking anything.
- Pick a time: a closed day says closed, not full; the count of visits says what it is for.
- Confirm and the booking, for a time within the hour: only the rules that hold for it. After the 10 minutes the salon keeps a booking: "The salon kept this until …", with Call (if the salon shows its number) and "Book another time".
- A missed mark the salon took back says so in our words (`cancelReasonCode`), not "Reason: No-show undone". The place bar on Home is one line with address search on or off.
- A booking that is over no longer says "Pay at the salon"; "Call us" and "WhatsApp us" go one under the other when they don't fit.

### Unreleased — salon cards: a reminder opens on the card

- A salon page opened from a card starts on the card, also when the salon has photos and the card answers after them.
- A tap on a card's link or Call is counted at once, and so is whatever waits when the app is left.
- Tests: "shown" is counted only on the screen; the shared birthday picture keeps its "Made with AI" mark.

### Unreleased — privacy, Terms and agreement words for salon cards

- The privacy policy, the agreement and the Terms say what is counted about salons' cards, who checks them and what
  happens to them when an account is deleted. Six languages (the Terms in English). The policy date is set at release.

### Unreleased — a salon's own picture on its card

- A salon's own photo (once checked) is shown whole, with its line or words under it and "Made with AI" where it
  applies. A very tall photo is made smaller, never cut. No photo to show: the drawn card stands in.
- From the screen review: a tall photo is whole on the salon page too and small pictures keep their shape, the focus
  follows what is shown on the large card, "Book" there brings the services to the screen, and a link tile says Video,
  Page or Post.

### Unreleased — salon cards (23 December 2026; the backend goes live first; needs a new app build)

The salon's card in Messages, on its page and large, with Book, its video or page, Call, Stop and Tell us (see Salon
cards above).

**The new app build (`android/native-level` 7)** brings two native plugins for sharing a picture, the day of a salon's
free-times link through an install (someone who installs from the salon's web page opens that salon on that day), and
App Links for this app's own pages only, so a salon's short link (`clozest.in/s/<code>`) opens its web page.

### Unreleased — part B screens (23 December 2026)

- **Make-up, Bridal make-up, Mehendi, Saree draping** read in the reader's script; saree draping has the general picture (the salon chair).
A salon's "free times" link (`/salons/<id>?day=YYYY-MM-DD`) opens Pick a time on that day, with what you had there last time (else the first service). It says when the day is full, closed, over or bookings are paused, offers the first free time, and on an open day says these are the times still free. The day is kept through sign-in. Through an install it is kept too: the salon's web page sends it to Google Play beside the salon's code (`referrer=from%3D<code>%26day%3D<day>`), and an app at native level 7 or more reads it.
The salon page ends with its business registration line, as the owner gave it, else "the salon hasn't told us yet" (also with an older backend).
### Unreleased — save a salon, and stop one salon's messages (23 December 2026)

Needs the backend that has these calls; with an older one none of it shows.

- **Save:** a heart on the salon page's photo, with Undo; on a salon's own link, Save beside Book. A saved row on Home
  and the Saved list (`/saved`), 30 at a time.
- **Stop messages from this salon** at the foot of the salon page, Start again, and **Salons whose messages you stopped** in You
  (`/stopped-salons`). While stopped, the salon's offer switch isn't shown.
- Calls: `GET/PUT/DELETE me/saved-salons`, `PUT salons/{id}/messages`, `GET me/stopped-salons`; `GET salons/{id}` also
  answers `saved` and `messagesStopped`. Scenario rows SV1–SV9, SM1–SM2.

### Unreleased — "barber" no longer named (23 December 2026)

So a parlour or a spa feels at home too. Words only: field names and the API are unchanged.

- The lines about who serves a booking now use the person's name or "someone", in all six languages. Scenario rows
  ST1–ST3.
### Unreleased — the lowest price before an offer (needs backend `feat/part-a-2026-12`; the backend goes live first)

- **A price is crossed out only when it is really lower** than the lowest of the 30 days before the offer, with that
  price written under it (a rule from 1 January 2027). "% off" only when the backend says so. Salon list badge, salon
  page, Pick a time, Confirm, Move; the booking page shows what each service costs.
- **The price is on the Continue button**; times carry no offer mark.
- **Moving sends the price shown**; if it changed, nothing moves and the new price is shown.
- **End of the salon page:** how to complain, how salons are ordered, business registration.
- **After review:** "Offers" lists only the services really cheaper; a salon-page row keeps today's price, with the
  offer under it. Pick a time says one price for an offer's hours only when every time in them costs the same, and
  crosses out no offer total. The registration line is on every salon.
- **Policy date 25 December 2026** (`policiesUpdated`; the backend's `app.policy.customer-version` is the same day): everyone
  is asked to agree once more. The policy texts changed too (parts A to D).

### Unreleased — round 2026-12 review fixes, the customer app (21 December 2026)

- **Every sheet scrolls** (UX review H1): the shared `Sheet` has a maximum height and scrolls inside itself, so at 130%
  text on a 360x640 phone the Filter sheet's title and first choices are on the screen and the last button can be
  reached (they were 221 px (English) and 294 px (Telugu) above the screen). Scenario SH1; `e2e/sheet-scroll.spec.ts`.
- **Focus and screen readers** (UX review M1 and Lows): after Stop the "Listen first, then send" line has the focus, and
  after Send, Delete or Cancel the message box; "Change" on the chat's topic line sends the focus to the choices; Clear
  all in the Filter sheet keeps it in the sheet, and a filter chip that takes itself away passes it to the next chip or
  the Filter button; the large photo's Next and Previous dim but keep the focus (`aria-disabled`, not `disabled`). The
  Filter sheet reads out the new count, and its button says "Show salons" (not the title "Show me" again) while the
  number is unknown. One photo reads "Photo 1 of 1" (no "See all 1 photos"). The barber's next-free-day button reads
  "See Ravi's times on Tue 23 Dec" in all six languages (new text in `barber.nextDay`, `look.showSome`). Scenarios
  FC1-FC6.
- **Walk-in visit in the chat** (QA review L1; needs backend feat/round-2026-12, which now takes a walk-in visit id for
  the account that was asked to rate it): "Something wrong with this visit?" and "Tell Clozest" send `booking`, so support
  gets the visit card and the salon's phone. The fake backend's chat takes a walk-in visit (`bookingNo` null); the old test
  comment "the backend would refuse" is gone. Scenario WV8.
- **Texts** (Pooja's final wording of 21 Dec, Lakshmi's translations in hi, te, kn, mr and ta; the policy's version and
  date are not changed here: that is the release step, so everyone agrees again then): the privacy policy's
  `collectAccount`, `collectBookings`, `collectBirthday`, `shareGoogle`, `shareWhatsApp` (MSG91, not 360dialog),
  `keepDelete`, `walkIn2` (one thank-you, once for each salon, never to a number with an account) and `walkIn3`
  (STOP stops all of them); new `salonLine`, `keepChat` (chat files 6 months after the request), `keepDirect` (emails and
  WhatsApp chats with support: 12 months), `walkInAccount` and `walkInBirthday`; `profile.birthdayLine`. Contact:
  complaints "within 7 days, with their number", "We reply in the chat" (no more email replies or "My requests"),
  "WhatsApp: we read it every day"; `legal.contactHelpAfter` and `help.myRequestsTitle` are deleted. The lines that
  say what the backend now does ship with it: the thank-you once for each salon, the come-back off switch for walk-in
  visits, birthday wishes for a walk-in's account (needs backend feat/round-2026-12). The data safety list for Play is
  in "Permissions" above. Te: `walkInAccount`'s `{tab}` has a space before its ending (the app's rule; the file had it
  glued).
- **Last fixes of the round:** Delete on a voice recording has a 5 second Undo ("Voice message deleted", as the partner
  app); leaving inside the window finishes the delete. The backend's `RATED_RECENTLY` sentence (a walk-in visit's salon
  rated in the last 30 days) is translated into all six languages; the visit page shows no stars when the backend gives no
  `rateUntil` (the account works in that salon); the fake backend answers both. Privacy `walkIn3` no longer says STOP is
  "confirmed in one reply", and `walkInAccount` says the visit "may also show" in the account (Lakshmi, section L).
  Terms: "or book with a parent or guardian" is gone, so they match the 18+ policy. Scenarios WV6, WV12, VU1, TX4, TX5.
- **Come-back wording** (Pooja's addendum, Lakshmi's section J): only salons on Grow and Pro send come-back reminders, so
  `howto.comeBackA` says "many salons send you one message … (the salon decides whether, and how many days)" and
  `guide.visitTipBody` "Many salons can message you …", in all 6 languages (needs backend 1901859 or later).
- **Walk-in visits in My bookings › Past** (UX review FC7; needs backend feat/round-2026-12 at 3b9df3a or later, which
  lists the walk-in visits the account was asked to rate in its past list, read-only): they show as ordinary past cards
  and open the existing visit page (no number, no Move or Cancel), so a visit stays findable after its message in the
  bell is gone. Not in Upcoming. The app needed no change: the list already shows what it is given; the fake backend's
  past list now holds them, and "Book again" on Home may now be a walk-in salon. Scenarios WV3, FC7.

### Unreleased — round 2026-12, the customer app: choose a barber, chat with Clozest support (needs backend feat/round-2026-12)

- **Choose a barber** (optional; "Anyone" is chosen from the start): photo cards, only barbers who do all the chosen
  services, "Best at", his own free times, "Anyone" offered when he has none that day; one barber, no choice; the booking
  shows him; when the salon changes him, Keep, Another time or Cancel (never late). See "Choosing a barber".
- **Search in the city and filters:** a name finds a salon anywhere in the city (near ones first, then "Elsewhere in
  {city}"); the Filter button (kind, level) with the count of salons on its button; level and kind on every card; the
  Licensed badge is gone; the salon page shows the front and inside photos with a large view. See "Search in the city,
  filters, and the salon's photos".
- **Continue with Google** on the email step and on Change email (needs `VITE_GOOGLE_CLIENT_ID` and the backend's client
  ids; none exist yet: the button stays hidden until they do). See "Continue with Google, on the email step".
- **Chat with Clozest support** replaces Need help (the request form) and My requests: one conversation, typing, a
  voice message, photos, videos, files, topics, the linked visit, Seen, the unread count on Help, "Our team replies 10
  AM-7 PM". No email is needed to write. A support notification that carries the old address `/help/requests/{id}`
  opens the chat. Complaints go through Help and the chat; there is no report button. See "Chat with Clozest support".
- **Android permissions and the native level:** `android/native-level` 5 → 6. New: `RECORD_AUDIO` and
  `MODIFY_AUDIO_SETTINGS` (Capacitor asks for both when the web view records, to send a voice message to support);
  `<uses-feature android.hardware.microphone required="false">` (the Play Store still lists the app for phones
  without one); `<queries>` for the camera intent (Android 11+, "Take a photo" uses the phone's own camera app, so
  **no camera permission** is added); `AppSettingsPlugin.openAppDetails` (opens the app's settings page when the
  microphone was refused). Web: `Permissions-Policy: microphone=(self)` (was `microphone=()`). Older installed apps keep
  their old screens (the native level gates this update) and so keep Need help and My requests, which the backend still
  serves; they cannot record. A phone or browser that cannot record shows no microphone button.
- **Walk-in visits to rate** (needs backend feat/round-2026-12, api.md "How was your visit? at once"): a walk-in at a
  salon whose phone number is on this account gets "How was your visit?" when the visit ends, with the link
  `/bookings/{id}?rate=1`. The page opens that visit read-only as "Your visit": a line saying the salon added it, the
  salon, services, date, "Done" and the stars (first star focused). A walk-in visit has no booking number (`bookingNo`
  null), no start code and nothing to change (`canChange`, `canMove` false): no Move, Cancel, earlier-time switch or "Pay
  at the salon"; rating, changing the rating for 14 days, and its refusals (`OWN_SALON`, `RATING_CLOSED`) work as for
  a booking, in the six languages (the 14-days message is new in `server.json`). Another account, or a visit that isn't
  there, gets 404 "No such booking.": the app says so in one plain message and leads back to My bookings. The visit is
  in My bookings › Past (read-only). The support chat links it (since 21 Dec the backend takes a walk-in visit id for the account that was asked
  to rate it), so "Something wrong with this visit?" and "Tell Clozest" send `booking`.
  Online bookings' rating request now comes when the visit ends (09:00-21:00), not 10 minutes later: nothing changes in
  the app. Come-back reminders and birthday wishes may also reach these accounts from salons they walked into: the
  types `BOOKING_COME_BACK` and `BOOKING_RATE_VISIT` were already in the app; `BOOKING_BIRTHDAY` gets its title in the
  six languages. The five rating stars now share the card (they were 3 rem each and ran past a 360 px screen at 130% text, on
  every visit's page). Scenarios WV1-WV10; `e2e/walk-in-visit.spec.ts`; fake backend `MockApi.walkInVisit`.
- **Fake backend:** `e2e/chatMock.ts` answers the chat as the server does (pages of 30, `after` pages of at most 100
  with a few given again, events, unread to 100, the read mark that never moves back, `clientMessageId` repeats,
  topic, booking and file checks, the hourly limit with Retry-After); `e2e/ticketFiles.ts` takes voice
  (`POST /files/ticket/voice`: types, 5 MB, 3 minutes, 30 uploads a day, `FILES_FULL`).
- **Tests:** e2e `barber`, `chat` (more than one page of messages; offline; a lost answer; Telugu and Hindi long names
  at 360 px and 130% text in all 6 languages; voice, photo, video, file; night hours with a fixed clock), the old
  help specs now go through the chat; unit `timeline`, `chat` (joining pages), `draft`.
- **Texts:** all from the design branch's `strings.json` by script (6 languages), `barber.*` and `chat.*` new.
- **Not done yet in this round** (own steps): search by salon name over the whole city and by category, Continue with
  Google, the salon's photos, levels and brands.

### Unreleased — the privacy policy for walk-ins, birthdays and the salons' view of your number (17 December 2026)

Wording by Pooja (legal), translations by Lakshmi: partner `design/policy-plans` `docs/policy/drafts.md` and
`docs/policy/drafts-i18n.md`, copied by the partner repo's `scripts/policy/copy_policy.py` (it fails on a missing key,
an unfilled placeholder or a "Before" that isn't the live text).

- **Privacy (six languages):** `why2` (the salons you book see your number; after a visit, the owner only),
  `collectBirthday` (new; owner only), `keepDelete` (the birthday goes with the account), and a new section "If you
  give your number at a salon" (`walkInTitle`, `walkIn1`–`walkIn3`) with the id `walk-in`, which the first WhatsApp to
  a walk-in links to (`/privacy#walk-in` opens the page there).
- **Agree screen** (`auth.agreePoint2`): "The salons you book see your name and your number."
- **Booking screen** (Confirm, `salon.salonSeesYou`): "The salon sees your name and number.", under "Pay at the salon".
- **Profile:** `profile.birthdayLabel` and `profile.birthdayLine`, the policy's words for the birthday row
  (`BirthdayRow.tsx`, "the birthday on Profile" below).
- `policiesUpdated` is `2026-12-17`: everyone agrees again (the backend's `app.policy.customer-version` must be the same
  day).

### Unreleased — the birthday on Profile (needs backend feat/grow-pro 49818b2)

- **Review panel fixes:** the month is asked first, then the day (as the partner app); a day the new month doesn't
  have is cleared with "Pick the day again: Jun has 30 days."; after Save, Cancel or Remove the focus goes back to
  the row, and Save says "Birthday saved.". Sign-out forgets a walk-in's salon still waiting to open (the referrer
  stays marked as read). Book now stays focusable (busy, aria-disabled) while the prices are read again after
  PRICE_CHANGED. Inner screens' titles wrap in full instead of being cut at 2 lines. New texts
  `profile.birthdaySaved`, `profile.birthdayPickDayAgain` in English in all 6 files, for Lakshmi. Scenario rows
  W20, L19, L20, B11, B12; the walk-in rows are now W1–W20 (R was taken by the brand rows).
- **Profile has an optional birthday** (day and month, no year) under the email, as the policy and the delete page
  promise: "Not added" with Add; then the day and month (e.g. "14 Jul", the app's own month words) with Change and
  Remove. Remove takes it away at once (`DELETE /api/v1/me/birthday`, 204) and says "Birthday removed.". 29 February
  is offered; a day the month doesn't have is cleared when the month changes. `GET` answers the birthday or nothing,
  `PUT {month, day}` saves it (backend api.md §1.7). Loading, a failed read (with Try again), and offline (what was
  picked stays; nothing removed) each say so; every button and list is a 48 px target.
- **The top bar with large text** (found while checking the birthday): with the phone's text at 130% the tab screens'
  bar ran 50–60 px past a 360 px screen. Its sizes are now px, so every control stays a full 44 px target and nothing
  is hidden. Help's word beside the "?" shows only when the bar has room (a container query in rem: from 390 px at
  the usual text size, wider with larger text; an old WebView without container queries shows the "?" alone, still
  read out). Checked on Home, My bookings and You in all 6 languages at 360 and 390 px.
- Texts: Nisha's `profile.birthdayLabel` and `profile.birthdayLine` (the policy's words, the same lines as on
  feat/policy-plans), and new `profile.birthdayNone`, `birthdayDay`, `birthdayMonth`, `birthdayRemoved`,
  `birthdayLoadFailed` in English in all 6 files, for Lakshmi (language reviewer). Scenarios B1–B10.

### Unreleased — the walk-in's salon after install (Android; needs a backend look-up by shop code)

- **The Play Store app opens the salon a walk-in's link came from**, after the language, sign-in and sign-up: from
  Google Play's install referrer (the website's Download), or from `clozest.in/?from=<code>` opened in the installed
  app. Digits only, from 1001. The code is kept on the phone through app kills, and goes nowhere but the salon
  look-up. See "Opening the salon a walk-in's link came from".
- **Native change:** `android/native-level` 4 → 5 (`InstallReferrerPlugin`, `ReferrerCode`,
  `com.android.installreferrer:installreferrer` 2.2). Phones with an older app keep their screens until they install
  the new app.
- **Needs the backend:** `GET /api/v1/salons/by-code/{code}` → `{"id"}` (feat/grow-pro d5ff954, api.md §9); any 400
  or 404 forgets the code. A link's `?lang` (clozest.in/privacy?lang=te#walk-in) is the starting language when none
  was chosen. Scenarios W1–W19.

### Unreleased — a Pro loyalty reward on the free times (needs backend feat/grow-pro, cecafee or later)

- **The free times show an earned loyalty reward.** `GET /salons/{id}/availability` (signed in) now sends `reward
  {percent}` and each start's `rewardTotalPaise` (api.md §4.3): what the booking will cost at that start with the
  reward, priced exactly as `POST /bookings` prices it. The app works nothing out: it shows "Your loyalty reward: 50%
  off" once above the times, and on each time the reward lowers, the time's `pricePaise` struck with
  `rewardTotalPaise` beside it ("₹100 with your reward, instead of ₹200" for screen readers). A time where the offer
  is lower shows no reward price. While moving a booking both are null and nothing shows.
- **Confirm charges what it shows:** with the reward, the time's price struck and `rewardTotalPaise` as the total,
  with the reward's line and "Usual prices above; your reward is in the total."; at a time where it lowers nothing,
  "Your loyalty reward (50% off) stays for a later booking: it doesn't lower the price at the time you picked."
- **Never booked at a price they didn't see:** Book sends the total Confirm shows as `expectedPricePaise` (backend N3,
  feat/grow-pro cb4de1d). If the price changed meanwhile (an offer started or ended, the reward was used elsewhere)
  the answer is 409 `PRICE_CHANGED` and nothing is booked. Confirm says "The price changed just now. It is now ₹150.
  Check it, then tap Book now again.", reads the prices again (Book waits for them) and books only on the next tap.
  New text `salon.priceChanged` in 6 languages (hi/te/kn/mr/ta drafts for Lakshmi). Needs the backend with N3 live
  first (an older backend refuses the unknown field).
- **The booking page** says "Booked with your loyalty reward: 50% off." for a booking whose lines are `LOYALTY`
  (it said "offer price"); "offer price" stays for `OFFER` lines and for older backends without `pricedAs`.
- **Times on a small phone:** a time's end ("11:30 AM వరకు") may now wrap before or after the time, never inside
  it: in Telugu with text at 130% it went past the chip.
- New texts `salon.rewardLine`, `salon.rewardKept`, `salon.rewardPricesNote`, `salon.rewardPriceSr`,
  `bookings.rewardPrice` in all 6 languages; hi/te/kn/mr/ta from the partner app's reviewed loyalty words, checked
  by Lakshmi (language reviewer; `rewardKept` said "a later visit", b05e4ab; "a later booking" since 27 December). `e2e/mockApi.ts` prices the free times and bookings with a reward as the
  backend does (`loyaltyReward`). Scenarios L1–L15.

### Unreleased — the SMS code fills itself (Android)

- **The Play Store app fills the SMS code** for sign-in, recovery, a phone change (when the second code goes to the
  email), changing a verified email and deleting the account: Google's SMS User Consent (one tap on Allow, with
  today's approved template) and, once Jio approves the template with the app hash and the backend sends it, Google's
  SMS Retriever (no tap). One SMS never brings both. Only our own SMS
  wording is accepted and only the digits reach the page. No SMS permission; CI checks the merged manifest has none,
  runs the native unit tests (`testDebugUnitTest`) and prints the test APK's app hash. See "Filling the SMS code (Android)".
- **Native change:** `android/native-level` 3 → 4 (`SmsCodePlugin`, `play-services-auth-api-phone` 18.3.0). Phones
  with an older app keep their screens until they install the new app.
- The website and iPhones are unchanged. No backend change for the prompt; the Retriever needs the backend change
  written in that section.

### Unreleased — writing to support while a request is open, round 3 (review panel rechecks; needs backend #103 at V115)

- **A slow list after they typed** no longer leaves them stuck: "It's about something else" is chosen for them, so the subject and Send stay as they were.
- **Follow-up reads keep their 4 s limit** even when a call never ends: `within()` has its own timer and aborts the read (`helpApi.one(id, signal)`).
- **The screen they came from:** a booking's Help button sends `bookings/<short code>` so support sees "Booking SB12"; digits-only, dashed or long parts still become `:id` (never a phone number); a `from` the backend would refuse is sent as nothing.
- **Several open, none chosen:** "Write to us" puts the focus on the first request card.
- **My request after it closes:** with `canAdd: false` (resolved over 7 days ago), or after 409 TICKET_CLOSED / 429 TOO_MANY_REOPENS, there is no "Write again" box but "Resolved on {date}. Need more help? Start a new request", which carries "About CLZ-…" and what they typed. New `error.TICKET_CLOSED` and `error.TOO_MANY_REOPENS` texts in all 6 languages.
- **Moved messages:** a request support split shows "Our team moved some of your messages to CLZ-…" with a link.
- The e2e mock answers a re-sent new question with the same files with the same ticket (201), as the backend does.
- UX re-check: "Start a new request" never replaces an unsent Need help draft (it hands its subject and words over once; a draft with their words stays, with "You had started a message before" and "Start a new one about …" / "Keep mine"); the focus goes to the message box, and to "Start a new request" after a refusal. "Keep it" and Esc give the focus back to "Not needed? Discard"; after a discard the warning no longer says the words are kept. "Resolved on" uses the full date (`fullDate`, the partner app's month words). Language review: ta `discardKeep`, kn `movedTo`. The words typed on a closed request are never lost: they show there ("What you wrote here (not sent yet)", 6 languages) and stay in its draft until the new request is sent; the hand-over to Need help stays through reloads until they choose; "Keep mine" focuses the message box. Each add now says which app it came from (`app: 'CUSTOMER'`), so support's "Opened from" names this app's screen (backend V116; older backends ignore it).
- **"Not needed? Discard"** after a request was resolved meanwhile: just after the warning (keyboard-reachable, 44 px), one confirm, then only this unsent draft is cleared (words, subject, files, saved draft); texts in all 6 languages (scenario O32).
- **Times in time order:** times the backend sends are compared with the part after the second made 9 digits long (`timeKey` / `compareTimes` in `src/lib/ist.ts`; the backend writes 0, 3, 6 or 9 digits, so `…00.120Z` used to sort after `…00.120456Z`): open requests (the same moment: the lower id first, as the backend), upcoming bookings on Home, the Help dot's "replied since you looked" check (`replied.ts`) and `isEarlier` for an earlier time offered. The e2e mock orders its open list, My requests (`last_message_at DESC, id`) and saved places (`kind, created_at, id`) the same way.

### Unreleased — writing to support while a request is open, round 2 (review panel; needs backend #103)

- **Chosen for them only when it is safe:** one open request is chosen only if it is from this app, written on in the
  last 7 days and not past its due date, and the link brought nothing in (no screen subject, no error words). Otherwise
  nothing is chosen (they tap), and an error link (`?text=`) starts as a new request. Requests from the partner app,
  WhatsApp, email or taken by our team are listed with a small label. The list is now `GET /helpdesk/tickets?open=true`
  (every open one, up to 100) (`openRequests.ts`, `OpenRequestPicker.tsx`).
- **What is hidden is never sent:** the subject box shows only for a new request; adding, the link's subject shows as
  "About: …" with Remove and goes as the screen key `about` (`?from=` on every Help link, from the page's path), never as words in the message.
- **A safe add** (`addToOpen.ts`): offline says so at once; a quick re-check (no retries, 4 s); a request resolved or no
  longer theirs, 409 TICKET_CLOSED and 429 TOO_MANY_REOPENS fall back to a new request with the warning brought into
  view and focused, and the subject filled "About CLZ-1001: …"; a lost answer is checked on the request before Send can be
  tapped again (never sent twice). A slow list never blocks writing: the new-request form after about 2 s, the picker
  (nothing chosen) when it comes.
- **Words:** "Sent. CLZ-1001 is back with our support team. We'll reply here and by email." (no time promise), the
  offline line, "About: …", Remove and the source labels, in all six languages.
- **Tap targets and focus:** a chosen card has a 2 px edge; "Add photo, video or file" and the support email link are 44
  px tall; Send's reason is tied to it when it is off; after Write to us the message box gets the focus when there is no subject box; "Show N more" moves the focus to the first card shown.
- `e2e/mockApi.ts` follows the backend: the order of refusals (400 before 404), TICKET_CLOSED, the repeat kept once
  (same words and files, within 2 minutes) before the limits and the files, TOO_MANY_REOPENS, 5 new requests an hour,
  `?open=true`, `source`, `dueBy`, `about`. `playwright.config.ts`: `E2E_PORT` as the partner app has, and a running server reused
  only with `E2E_REUSE=1`. Scenario rows O1–O24 redone with honest verdicts; `e2e/support-add-to-open.spec.ts` (19).

### Unreleased — writing to support while a request is open

- **One problem, one request:** "Write to us" with a request still open (OPEN or WAITING) now adds the message to it
  by default (`src/features/help/openRequests.ts`, `OpenRequestPicker.tsx`, `NeedHelp.tsx`). One open: its card (CLZ
  number, status, subject in full, "Sent …") is already chosen, the subject box hides and the button says "Add to
  CLZ-1001"; several: newest sent first, the 3 newest then "Show N more", and Send waits for a tap. "It's about
  something else" is a card as big as the others and makes a new request as before. Nothing open: the form is unchanged.
- **Nothing typed is lost:** one message box for both choices, the subject kept while hidden, and the draft (per
  person) now also keeps the choice across a reload or leaving. A subject from a link goes as the first line of the
  added message. Photos, videos and files go in both paths.
- **When it changes underneath:** the list is read once more just before adding; a request resolved meanwhile, or no
  longer theirs (404), turns the form into a new request with a plain warning, keeping the words. A list that can't be
  read (503, offline) gives the normal new-request form. A double tap adds once (the backend keeps a repeat once).
- **No backend change:** `GET /api/v1/helpdesk/tickets` and `POST /api/v1/helpdesk/tickets/{id}/messages` already did
  this. Under load: the list Need help already reads (`useMyRequestsGlance`, at most 2 minutes old) plus one read before an add; no polling.
- Texts in all six languages (`help.openTitle` … `help.addedTitle`), reusing the reviewed words (रिक्वेस्ट, రిక్వెస్ట్,
  கோரிக்கை, ರಿಕ್ವೆಸ್ಟ್, विनंती; each language's "Resolved"). `e2e/mockApi.ts`: a new question's subject is the typed one
  or the message's first words, as TicketService.ask; `failMyRequests` answers the list 503. Scenario rows O1–O17;
  `e2e/support-add-to-open.spec.ts` (360 and 390 px, a long Telugu subject).

### Unreleased — the new Clozest brand

- **The owner's new logo:** `src/components/Logo.tsx` draws `public/brand/logo-on-dark.svg` (the approved artwork
  through svgo, its viewBox cropped to the drawing, whole numbers; 5 KB gzipped, cached once and kept by the service
  worker), read as its name by screen readers. Sign-in, Language-first, About show it 56 px tall (64 px from 390 px
  wide) with "Near You. For You." under it as live text.
- **Navy and orange** (`src/index.css`, from the design spec): navy surfaces (#0a1f44, #0f2752, #15305f, line
  #24467e), `brand` blue #3d9bff for selection, focus, switches and progress, a new `action` orange #f58a07 with navy
  text for the one main button per screen (flat, no gradient; pressed #e36a00), `accent` orange #ff9a1a for offers,
  stars and unread, `bad` #ff8a8a (#ff7b7b failed on its pill), a new `edge` #5a7bb5 for input borders, and
  `shadow-bar`/`shadow-bar-up`. the old gradient's `brand-deep` is gone; `brand-deep` is now a deep blue #1c63c4 with
  white `brand-deep-ink` (5.8:1), only to fill a selected chip, segment or option, always with a `border-brand` edge
  (owner-approved: two blues, two oranges). `src/theme.test.ts` checks every pair (table in the PR).
- **Contrast fixed from before:** placeholders use 75% of `text-muted` (4.8:1; muted/60 was 3.6:1), the empty rating
  stars `text-edge` (text-line was 1.6:1), a switch's knob is navy when on (white on blue was 2.6:1), and a danger
  button's hover is bad/20 (bad/25 was 4.2:1 on a surface).
- **A top bar on the tab screens** (Home, My bookings and You; `src/components/AppHeader.tsx`): the logo with "Near
  You. For You." under it (tapping it opens Home), and the language (globe and a short name), Help (a round "?", the
  word read out), the bell and the person's initial (a shortcut to You). They moved there from Home's greeting row.
  The bottom bar is solid with the active tab bold and underlined; inner screens keep `Page`'s back + title + Help
  bar, now solid with a shadow. On the tab screens `Page` shows its title as a heading (`InTabShell`), with a little
  less space (8 px at the top, 12 px between blocks) so the first salon still shows on a 360×640 phone.
- **App icon and start screen:** `public/icon.svg` and the PNGs, the Android launcher icons (round, square and the
  adaptive foreground on #0a1f44), the start screens (the mark a quarter of the width on navy) and the notification
  icon, all from the brand artwork (`scripts/brand/`, `npm run icons` and `npm run android-icons`). The manifest,
  `theme-color`, Capacitor's background and the Android colours are #0a1f44. `android/native-level` is 3: the new
  icons come with the new APK. Screen updates built at level 3 reach only apps at level 3 (the backend's AppUpdates),
  so a phone on an older APK keeps the old screens until it installs the new one from the Play Store. There are no
  public installs yet, so that is fine for this round.
- **The support number is +91 63016 47629** (`BUSINESS.phone`): every call and WhatsApp link and the offline page.
- **Offline page:** the new colours, an orange "Try again"; the service worker's store is `offline-v4` (with the
  logo), and `offline-v3` is dropped when the new version takes over.
- **Under load:** no new requests. The logo is one static file the browser and the service worker cache.
- **One orange button per screen** (the panel's review): the email banner's Verify now and Save as Home are outlined
  (`border-edge text-link`), Add an address's Use current location is secondary; Save address stays the main one.
- **The main button disabled is grey** (`bg-raised text-muted border-line`, not a faded orange); while busy it stays
  orange with its spinner (`aria-busy`), and a tap or Enter is ignored. Other buttons are disabled while busy, as
  before.
- **The top bar, lighter:** Help and the bell without borders (the bell an outline icon, no emoji), the language as
  the globe with its short name beside it, Help's word shown from 390 px, the initial in a solid blue circle (ringed
  on its own screen; an emoji or any script kept whole). The logo link is 44 px high. The bottom bar's tabs have
  outline icons.
- **Placeholders** at 75% of the muted colour (4.8:1); a switch that is off has a raised track with the edge border;
  the selected search chip is solid blue with navy text; on the selected day the busy dot is navy, and "Full" is a
  hollow ring.
- **Offline page:** the logo (kept by the service worker) and a full-width Try again (up to 320 px, 48 px high).
- **A brighter blue at the end of the C's gradient (the owner's decision):** `cz-b` now runs #3d9bff to #2b7be0
  (was #1c63c4); nothing else in the artwork changes. `public/brand/logo-on-dark.svg`, `public/icon.svg` and
  `scripts/brand/` carry it (the same as svgo of the changed source; renders checked at 32 and 64 px), and the
  PWA, launcher, adaptive and start-screen PNGs are made again by `npm run icons` and `npm run android-icons`.
  The service worker's store is `offline-v5`, so installed apps keep the new logo; `offline-v4` is dropped.
- **Design review fixes:** Home shows at most one note above the salons (the most important pending one), the
  rest behind "N more things"; "Email verified" is a toast over the screen that doesn't move the top bar; on a
  booking "Turn on" reminders is secondary (Get directions stays the one orange button); icons in buttons and
  links never shrink; a disabled button is grey at 60% with a not-allowed cursor (label ≥ 3:1); the service
  pictures sit inline before the services; the map never draws over a sheet; `color-scheme: dark`.
- **Icons:** the adaptive foreground at 56% (inside the safe zone), and at 48 px the globe lighter and a little
  thicker. The logo and `public/icon.svg` are rounded to whole numbers by svgo (renders checked the same at 32, 64 and
  256 px).
- **Words (the owner's decisions, in all six languages; a native speaker checks them later):**
  - Finding salons: "Clozest needs your location to show salons within {km} km. We use it only to find salons and
    addresses near you, and never sell it. See the privacy policy." (linked).
  - Contact: the grievance officer can be written to or called (the support number, as a phone link).
  - The privacy policy lists OpenStreetMap, for map pictures (the map area you look at), and Meta (WhatsApp)
    (`shareWhatsApp`): chats with support on WhatsApp pass through Meta and our WhatsApp provider (360dialog), are kept
    in the WhatsApp Business app on the support phone, and Meta may process them outside India. What we collect
    (`collectBookings`) now says messages to support come "in the app or on WhatsApp", and the account-deletion text
    (`keepDelete`) says support messages stay on the ticket without the name, number or email. Brand names stay in Latin
    script with no case ending (the word for "company" carries it). It is dated 11 December 2026
    (`BUSINESS.policiesUpdated`; the backend's version too, in its own PR): everyone agrees again once.
- **A filled-in value never runs into the next word:** names, phone numbers, dates and other values are followed
  by a space before a Telugu, Kannada, Hindi or Marathi word ("Ravi తో", not "Raviతో"); a unit test scans every
  i18n file.
- **A time never runs into the next word:** in Telugu a space now follows "4:30 PM" before కి / కే / తో (8 texts:
  booking, moving a booking, prices, opening hours); a unit test checks every language.
- **The bell's count** is read every minute only while the app is in view (one query for the whole app).
- **Two oranges that look different, as the two blues do, and where each goes:** `accent` is now the light orange
  (peach) **#ffbe7b** (was #ff9a1a, which looked the same as the main button's #f58a07: 1.16:1, now 1.51:1). The main
  button stays `action` #f58a07, the only main-orange fill on a screen; pressed stays `action-deep` #e36a00. Peach is
  for good news only: offer prices, "% off", stars, the unread badge and dots (9.98:1 on navy, 7.97 on raised).
  No orange alpha tints (over navy they mix to a muddy grey): the salon card's offer pill is a 1.5 px `ring-accent/55`
  with peach text; the salon page's offer and unread messages are `bg-surface` with `border-accent/45` and a 4 px solid
  peach strip on the left. The bell's badge is 18 px, peach with navy text. Audit fixes: "Rate your visit" is now
  `text-link` (a prompt, not good news). "Look near another place" is the main button on the "outside India" screen,
  "Tell me when one opens near me" where there is no salon anywhere (outlined when a booking or "Book now" stands above it). `src/theme.test.ts` enforces the rules (no orange tints in any form
  or in CSS, raw orange hex in a utility or an inline style included; action only as a main-button fill; peach never a button, a large fill or behind
  light text); `e2e/helpers.ts` checks the screen every e2e test ends on, and `e2e/orange-placement.spec.ts` checks
  each screen the rules name (one main-orange fill at most, no large peach fill, navy text on peach).

### Unreleased — run by Clozest Network Private Limited

- **The operator is now the company:** every public page says "Clozest is operated by Clozest Network Private
  Limited." (was "Premanshu Jha, a sole proprietor"). The Terms are an agreement with Clozest Network Private Limited,
  which runs Clozest; the privacy policy names it as the data fiduciary. In all six languages the company name stays
  in Latin script and never takes a case ending: the word for "company" (कंपनी, సంస్థ, நிறுவனம், ಸಂಸ್ಥೆ) carries it.
- **Who we are, from the Certificate of Incorporation:** CIN U62099TS2026PTC226997 (incorporated 2 December 2026) and
  the registered office, on Contact, in the Terms and in the privacy policy (`BUSINESS.cin`,
  `BUSINESS.registeredOffice`: fix the address there only). Contact keeps the Yapral address, now labelled
  "Contact address".
- **The privacy policy says** that data collected earlier, when Clozest was run by Premanshu Jha as a sole
  proprietor, is now held by the company under the same policy.
- **The grievance officer stays a named person** (the IT Rules ask for one): Contact says "write to Premanshu Jha,
  Director, at ...", with the role in the reader's language (`BUSINESS.grievanceOfficer`), and that a complaint is
  acknowledged within 24 hours and resolved within 15 days.
- **Privacy policy dated 9 December 2026:** the data fiduciary changed, so `BUSINESS.policiesUpdated` and the
  backend's `app.policy.customer-version` are 2026-12-09, and everyone agrees again once.
- **Deploy order:**
  1. the apps and the static websites first;
  2. wait until most phones run the new screens (admin, App versions);
  3. the backend last, off-peak (it then asks everyone to agree to the 9 December policy).

### Unreleased — the test APK's debug key from a secret

- **The test APK's key is the `ANDROID_DEBUG_KEYSTORE_BASE64` secret** (CI writes it to `~/.android/debug.keystore`;
  the same key in both app repos), no longer only GitHub's cache, which drops it after 7 days unused. The key no
  longer changes by itself, so the static sites' `assetlinks.json` can name its fingerprint (CI prints it: "The test
  APK's key fingerprint"). Without the secret, CI uses the cache as before.
- **One uninstall, once:** the first test APK with this key doesn't install over one signed with the cache's key.
  Uninstall Clozest first (testers do this anyway for the app's own address).

### Unreleased — the app's own address

A native change (native level 2): reaches phones only as a new app (a new test APK, later the Play Store), never as a
screen update. Before installing it: add `https://app.clozest.in` to the backend's `CORS_ALLOWED_ORIGINS` and to the
R2 bucket's CORS policy (support files upload straight to R2), and check the Turnstile widget's hostnames (the
backend's README, "Cloudflare in front of the API", step 2). Testers: send any unsent help message first (drafts are
kept only on the phone), then uninstall the old test APK and install the new one; an app updated over one from before
this change starts signed out with its saved data gone.

- **The Play Store app has its own address, `app.clozest.in`,** instead of sharing clozest.in with the website, which
  is now a separate static page. Only the app's screens use it; nobody types or sees it.
- **In the app, a first-time visitor goes from the language straight to Sign in** (they chose to install the app).
- **A salon's link tapped while signed out comes back after sign-in,** even after the last session ended on that phone,
  or when the session that was open ends right after the tap (the app always starts at its first screen, so the link
  is remembered when it arrives); no extra screens for Back.
- **Privacy policy dated 4 December 2026:** Cloudflare's network protection is named among the services (every request
  to our servers passes through it), and a line that some services process data outside India (our servers are in
  Singapore), in all six languages (native-speaker check pending); everyone agrees again once.
  Deploy the backend (which asks for this version) together with the new test APKs, so nobody agrees to the new version
  while an old APK still shows the 3 December text.
- Links to clozest.in (a salon's page shared on WhatsApp) open in the app once the static site serves
  `assetlinks.json` with the app's signing fingerprints (the test APK's debug key too).

### Unreleased — privacy (DPDP)

Needs the backend's privacy round (`consentNeeded` and `policyVersion` on the user, `POST /auth/me/consent`); with
an older backend nobody is asked (no `consentNeeded`) and everything else works as before. Words in all six languages
(native-speaker check pending for the new lines).

- **Agreeing to the privacy policy, 18 or over,** before using the app: a new account right after the code, everyone
  again when the policy changes (see Flows). The sign-in screen says who Clozest is for, with the policy linked.
- **The privacy policy rewritten and translated** into Hindi, Telugu, Marathi, Tamil and Kannada: Firebase added to
  the services; the salon sees your number only until the booking is over; after deleting the account a locked,
  encrypted copy is kept for one year as DPDP rule 8(3) requires, then erased; a one-year security log; 18 or over;
  what happens after a data breach; withdrawing consent by deleting the account; changes asked again. Where to delete
  the account is named with the app's own words ("You → Delete my account").
- **Policies dated 3 December 2026**; the address corrected to G.K. Habitat Royale, Yapral, 500087.
- The name step says "Last step." (it was "Step 2 of 2", one step more now).

### Unreleased — how busy salons are, and seeing everything

Needs the backend's round (`load` on each salon card, `days` in the free-times answer); with an older backend the
cards have no label and the day buttons no colours, and everything else works as before. Words in all six languages
(native-speaker check pending for the new lines).

- **Busy labels on salon cards** (`salon/busy.tsx`, `lib/busy.ts`), as BookMyShow shows showtimes: "● Many free
  times · Next free: 11:30 AM" (green), "● Filling fast · Next free: 5:30 PM" (amber), "● Full today · Next free:
  Tomorrow 10:00 AM" (red); after closing or on a closed day, about the next day ("Tomorrow: Many free times").
  Never "no bookings": an empty salon reads "Many free times".
- **Coloured day buttons** in Pick a time and Move: a dot under each day for the chosen services, "Today, Full" for
  a screen reader, a line saying what the colours mean. They come in the same free-times answer as the times
  (`useDayLoads`, no extra request) and stay while another day loads (never another set of services' colours, and
  none when this day's answer failed). Today full: Pick a time opens on the first day with free times and says so;
  "Try {day}" skips days that are full too.
- **Nothing on screen is lost to a weak signal:** a booking's failed refresh keeps its start code, directions, Move
  and Cancel with a note (it used to become an error page); the same for the upcoming list, and for Messages when
  "Show older" or a refresh fails.
- **No dead ends:** a booking that isn't there any more offers "Back to My bookings" (not a Try again that can't
  help); a booking cancelled meanwhile says so on its next refresh; no past bookings offers Find a salon; no barber
  doing all the chosen services offers Change services (on a move: Back to your booking); a
  salon with no services offers Find another salon; lists that stop at their newest 300 (or 30 requests) offer
  "Need an older one? Write to us".
- **Shown in full:** long salon names on the cards (two lines, no longer cut to one) and once on the salon's page when
  longer than its header's two lines; every rating tag with its count ("Clean (9), On time (4)"); the
  current-location address on Home in one line (the first salon stays on the first screen), the whole of it a tap away.
- **Mark all read** marks every message up to the newest one shown (`{upTo}`), so one that arrives meanwhile stays
  unread; a failed mark says so.
- `docs/scenarios.md`: rows checked against `main` before the round and corrected (56, 335, 418, 437, 438, 730);
  rows B.1–B.30 for this round.

### Unreleased — getting there, and what happens next

Works with the backend as it is (the map link is the same field); with the backend's round the link opens the route
straight away. No new APK needed. Words in all six languages.

- **Get directions** (`bookings/Directions.tsx`), the same on the salon page (outlined: Book stays the main button),
  a booking (under the code) and Home's next booking (the whole block on the day, one link on other days): one big
  button opening Google Maps with the route to the salon's pin, then Share location (the phone's share sheet, or
  WhatsApp where there is none, as in the Android app) and Copy location (for a Rapido or auto driver), and the
  address in words.
- **What happens next**, right after booking: the 1-hour reminder (only when the booking is more than 75 minutes
  away, as the backend sends it), come 5 minutes early with the code, move or cancel before the time.
- **Home**: the next booking's code is big; "Notifications are off, so the 1-hour reminder won't ring this phone ·
  Turn on" only while they are off and a reminder is still to come; with nothing ahead, "Book the same again at:"
  chips for up to three other salons they went to (from the past page Home already reads; each shown only while its
  salon is on the app).
- **Profile is now "You" in English** (the tab and the screen; help answers say "the “You” tab"). The other
  languages keep their word for Profile, since a pronoun as a tab name reads as part of the sentence there.

### Unreleased — the language first

No backend change, no new APK needed (nothing native changed).

- **The language comes first.** On a phone where no language was ever chosen, the app opens on "Choose your
  language" (`i18n/LanguageFirst.tsx`, route `/language`), before About, sign-in and recover: one big button per
  language, each in its own script with its English name under it. On a phone set to a language the app has, the
  question is in it and that language is first, worked out once from the phone's setting so the buttons never move
  when its words arrive. One tap downloads it, keeps it on the phone and goes on (to About on a fresh visit, to
  sign-in from a sign-in link or a salon's link, with its notices); from a salon's link the screen says the salon
  comes next. A slow download never holds the screen: another tap (English) takes over. A language that can't
  download says so in that language and in English. Phones with a language already chosen never see it.
- **The account's own language wins at sign-in.** A language picked while signed out (the first screen, Change) is
  the phone's: an account that already has one keeps it (someone helping set the phone up, or the last person on a
  shared phone, doesn't change it); an account with none gets the pick. A change while signed in is the account's.
- **The language one tap away on Home**: "🌐 हिन्दी" beside Help and the bell (`i18n/LanguageButton.tsx`), as well
  as in Profile.
- **Sign-in shows "🌐 Language: हिन्दी · बदलें (Change)"** (`LanguageLine`) instead of the six buttons; Change opens
  the language screen with Back, and coming back keeps the number typed and the "number probably changed" notice.

### Unreleased — kirana by branch

No backend change, no new APK needed (nothing native changed). See [Kirana switch](#kirana-switch).

- **A "Kirana test build" label** at the bottom left of a kirana test build, so it is plain which app is on the
  phone (`components/TestBuildMark.tsx`, `KIRANA_TEST_BUILD` in `lib/config.ts`; never in the website or a release).
- **The same debug key for every test APK** (GitHub's cache): a newer test APK installs over the last without
  uninstalling. One uninstall is needed once, for an APK from before this change.
- **The native level check skips a force-pushed branch's old commit** (it isn't in the clone) instead of failing the
  build; the PR's own check still compares with its target.
- **Kirana test APKs from kirana branches.** The android job turns kirana on for a branch named `kirana…` (a push to
  it, which now runs CI, or a PR from it). Such a build is a kirana test build: built without the screen-update key
  (main's screens never replace it), no Play Store bundle, never sent to phones, and its artifact is
  `clozest-customer-android-kirana-test`. The customer app has no kirana screens yet, so today it only proves the
  rule.
- **`main` stays kirana off** until the GitHub variable `VITE_KIRANA_ENABLED` is `true` (the launch switch); the android
  job now passes that switch to the app's build (before, it never did). The rule is `scripts/kirana-build.mjs`,
  tested with the workflow's guards in `src/lib/kiranaBuild.test.ts`.

### Unreleased — help one tap away, and switching where to find salons

No backend change needed. Every text is in all six languages (Hindi, Telugu, Kannada, Tamil and Marathi to be
checked by native speakers).

- **Call us and WhatsApp us, everywhere help is:** Need help (under Write to us, and under the form), Profile's help
  card, a booking's page, the email screen, the SMS-code and recovery screens, Contact (a new first section, "Can't
  sign in?"), the crash screen, "Please update the app", the old-WebView screen, and the offline page (a call needs
  no internet). Plain links (`tel:`, `wa.me` with the first words typed and the screen named), so they work outside
  the router and without an email. In the Play Store app WhatsApp opens as a plain link (the app hands it over). Under them: "Calls 10 AM–7 PM · WhatsApp anytime" (`help.callHours`).
- **No loop to the email screen:** writing to us still needs a verified email, but Need help now says so on the page
  ("Verify your email to write here", one tap to verify and come back with the form and the words) instead of sending
  people there; Help from the email screen lands on Need help with Call and WhatsApp in sight. The email screen says
  why it opened ("One step before you write to us / change your name").
- **Saving a place needs no email** (`/places/new` and `/places/:id` left the email guard): browsing salons near an
  address works from the first day; booking still asks for the email.
- **Switching where to find salons, in one tap:** a row of chips on Home once a place is saved (Current location,
  Home, Work, the others, ＋ Add place / ＋ Add Home), the picked one filled in; "Showing salons near Work" for a few
  seconds after a switch (a chip, the list, a place just saved). Both location bars end in a plain link,
  "Change". "At home right now? Save as Home" (once, on a good GPS fix, with no Home saved) opens a new Home already
  taking the location. "Drag the pin onto your exact building" is said above the map every time.
- **Find on map from the area, city and pincode** (the house or flat line isn't needed to search; saving still
  asks for it).
- **Dead ends opened up:** a failed Book now says why right above the button, with the next step (See my bookings,
  Back to the salon, Pick another time, or Write to us with what happened filled in); "No free times" offers the next
  day; "No salons near you" and "only in India" offer "Look near another place"; a booking marked missed has "Tell
  us" under it; one cancelled by the salon has "Book another time"; Move booking ends with "Moved to …" in focus;
  "Cancelled" is brought into sight; a 1–2 star rating says Clozest can act ("Tell Clozest"); "Running late? Move it"
  on an upcoming booking.
- **Plain words:** "accurate to 30 m" (not "±30 m"), "Find me again" (not "Update"); the Play Store app's
  location steps are the phone's Settings (it has no address bar); Pick a time lists the services picked; recovery
  says the email code comes only to a verified email; the SMS-code screen says what to check.
- **New answers** in How do I…?: the SMS code, the email code, why an email, a salon that let you down, running late.

### Unreleased — analytics

Needs apni-dukan-backend's analytics round first (V93: the backend must allow the `X-Clozest-Client` header, or the
browser refuses the website's calls). Nothing changes on screen.

- **Every call says which app it is** (`X-Clozest-Client: customer-app` or `customer-web`, `src/api/client.ts`), so the
  super admin's Analytics counts people using the Play Store app and the website (once a day each; only counts are kept).
- **The first update check of the day says so** (`first=true`), for the Analytics' App versions.
- **Screen updates arrive sooner:** a check every 10 minutes while the app is open, and new screens switched in when
  the app comes back after 5 minutes away (same screen).
- **"A fix for the app is ready" [Later] [Restart]** for a release marked urgent (on the admin website, or a PR titled
  `[urgent] …`), in all six languages (Hindi, Telugu, Kannada, Tamil and Marathi to be checked by native speakers).

### Unreleased — app updates

Needs apni-dukan-backend's app updates round (V92: `GET /app-updates/customer`, the releases CI sends) and the admin
app's App releases page. The website is unchanged.

- **The app updates its own screens:** each merge to `main` reaches phones the next time they open the app, without a
  Play Store release (signed with our key; never in the middle of something; a release that fails to start goes back
  by itself; the super admin can pull one back). See [App updates](#app-updates-screen-updates-and-the-update-prompt).
- **"Please update the app to continue"** when this version is older than the oldest one allowed, with Google Play's
  update in one tap.
- **A banner when Google Play has a newer version:** Update downloads it while the app is used, then Restart.
- **CI:** `android/native-level` must go up with any change to the app's native part (checked on every PR); after a
  merge, the screens are sent as an update.

### Unreleased — the Play Store app (Android)

Needs apni-dukan-backend's FCM round (V89) for notifications in the app; the website works with the old backend too.

- **An Android app for the Play Store** from the same code (Capacitor, `android/`), built by CI as a test APK and, with
  the upload key, a signed Play Store bundle. See [The Play Store app](#the-play-store-app-android).
- **Notifications in the app through Firebase**, with the same switch and prompt as on the website; a tap opens the
  booking, as on the website.
- **The phone's Back button** closes a sheet, goes back, or puts the app in the background; a salon's shared link
  opens it in the app.
- **Notifications blocked:** Open settings goes straight there; a phone without Google services is told why; signing
  out offline on a shared phone still stops the earlier person's messages (at the next start). An old Android System
  WebView gets one screen asking for its update.
- **Fix (website too):** on a phone narrower than 400 px, the afternoon greeting ("Good afternoon, Riya") stays on one
  line, so the search box and the first salon show without scrolling.
- The website is otherwise unchanged.

### 0.27.0 — 2026-11-21

Uses the backend with V85 (the salon search), `lastReplyAt` on My requests and the search limit; deploy the backend
first. An older backend ignores `q`, so a search would show every nearby salon under "matching"; without `lastReplyAt`
the Help dot falls back to "We replied" requests only.

- **Help on every screen** (beside the bell on Home), with a dot when support replied; signed out it opens Contact.
- **The help page answers first:** Write to us, My requests with counts, 18 searchable how-to answers with "Take me
  there"; readable before the email is verified. Help from a screen fills in what it is about; Profile has Need help
  first.
- **Errors offer support:** "Still not working? Write to us" under every error.
- **How booking works** for first-timers, tips at the right moment (after a first visit, saving a place), and
  one-line hints on the salon page, Pick a time and a booking.
- **Shared salon links** bring a signed-out person back to that salon after sign-in.
- **Search nearby salons by name or service**, with service chips; Hindi and other scripts' service words searched
  as the English word salons use; a limited search says so and tries again by itself.
- **The rules on Confirm booking** under Book now; "Missed by mistake? Write to us" when online booking is paused.

### 0.26.1 — 2026-11-21

- One app branch: `main`. A kirana switch, `VITE_KIRANA_ENABLED`, off by default (see Kirana switch).

### 0.26.0 — 2026-11-20

Uses the backend with V83 (each user's language); deploy the backend first. On an older backend nothing breaks: the
language stays on the phone and messages stay in English.

- **Languages:** the whole app in Hindi, Telugu, Marathi, Tamil and Kannada as well as English (about 960 texts per
  language, including 253 of the backend's fixed messages), chosen on the sign-in screen and under Profile → Language
  (see Languages above).
- **About and Contact in every language**, with the language choice at the top of About for first-time visitors.
  Terms, Privacy stay in English (the text that applies); in another language their title is translated and a
  line at the top says so.
- **The language is the account's**, saved on it (`PATCH /auth/me {"language"}`), so push and inbox messages come in
  it; each account on a shared phone gets its own back at sign-in; sent once, never in a storm, again at the next start
  if it failed.
- **First open in the phone's language** when the app has it; signing in with it on screen keeps it.
- **No English flash:** the chosen language's texts are kept on the phone for a cold start. The offline page speaks the
  saved language.
- **After choosing a language**, a short line in the new language says where to change it again; a "Language: <name>"
  button with a globe at the top of Profile.
- **Service names from the service list in the reader's script**, and **each booking shows its services' pictures**
  (Home, My bookings, the booking's page).
- **Old messages** in the inbox show their type's title in the reader's language.
- **Kirana category removed** from `categories.ts` (it was hidden; it stays on the kirana branches).
- Booking status pills never wrap (the salon's name wraps instead); Turnstile in Hindi for Hindi, with a line when it
  is in English.

### 0.25.2 — 2026-11-16

- **A salon not taking online bookings for now** (its Clozest subscription unpaid; the salon's page reads
  `notTakingBookings`) says "This salon isn't taking online bookings right now. You can still visit it, or pick
  another salon nearby", with the reason next to the disabled Pick a time. A booking already made there stays and can
  still be moved. Nothing about payments is shown to customers.

### 0.25.1 — 2026-11-15

- **Full business address on the Contact page**: the Udyam-registered
  address with its PIN code, as Razorpay's website check asks for, in place of just the city.

### 0.25.0 — 2026-11-15

- **Public pages for customers** (and anyone opening clozest.in): About, Contact, Terms and Privacy, open without
  signing in. Each says "Clozest is operated by Premanshu Jha, a sole proprietor." Business details live in one
  place, `src/lib/business.ts`.
- **Nothing about paying Clozest**: customers pay nothing. The salons' subscription, its price and its refund, delivery
  and salon policies are on the partner app (partner.clozest.in), the site registered with Razorpay; About's "Own a
  salon?" links there.
- **A first-time visitor opening clozest.in sees About first** (logo, what Clozest is, "Booking is free for
  customers", Sign in or sign up) instead of the sign-in form. Anyone who has signed in on this browser before (signed
  out, session ended, the installed app) still goes straight to sign-in. Back on a public page opened from a link goes
  to About (Home when signed in) in its place, so the phone's Back can't loop; `Page` got `backReplace` for that.
- Links to the pages at the bottom of sign-in, Profile and every public page.

### 0.24.0 — 2026-11-15

- **Service pictures, second set** (the same file as the partner app 0.25.0): 28 pictures, each checked with a blind
  recognition test, so every one reads as its service at phone size. New: trim (a clipper), moustache, head massage
  (champi), braids; waxing, bridal/groom (wedding rings), shave, hair wash and body spa redrawn; the general picture is
  a salon chair. A saved picture the app doesn't know yet is drawn from the service's name, as before.

### 0.23.0 — 2026-11-14

Needs the backend with V61–V62 (service pictures). Deploy the backend first; an older one simply sends no pictures.

- **A picture for every service** on the salon page and the confirm screen: thin-line SVG (scissors, moustache,
  razor, colour, hair dryer, face, hand, feet, lipstick, crown…), the salon's choice, or the one the service's name
  fits. The same drawings as the partner app (`lib/serviceIcons.ts`); most are from Lucide (ISC licence), the
  salon-only ones drawn for Clozest in the same style. Names written in Devanagari are read too.
- **Confirm screen during an offer:** "Usual prices above; the offer price is in the total." under the services, so
  the lines (usual prices) and the total (offer price) don't look like they don't add up.

### 0.22.0 — 2026-11-14

Needs the backend with V55–V58 (the trade licence checked automatically). Deploy the backend first.

- **"Licensed" instead of "Registered" / "Unregistered"** on the salon cards: shown only when the salon's trade
  licence passed our automatic check and is still valid today. Any other salon shows no badge (many genuine local
  salons have no licence; "Unregistered" read as an accusation).
- **The salon page says it too**: the "Licensed" pill with "Its trade licence was checked by Clozest (valid until
  31 Mar 2027)", only while the licence is valid in India today.
- Scenarios in `docs/scenarios.md`; the cards' journey in `e2e/ratings.spec.ts`.

### 0.21.0 — 2026-11-14

Fixes from a salon customer trying the app:

- **Home greets by the time of day** ("Good morning, Riya", India time) and, for someone who has booked, shows
  **"Your booking"** (the next one: day, time from–to, services, start code) and **"Want to book again?" → Book now**
  (the same salon, the same services ticked; with nothing coming up, the latest visit that happened; not at 2 upcoming).
- **Pick a time shows how long the visit is:** each free time says when it would end ("10:00 AM to 10:30 AM"). On
  Move the end is the booking's own length; backend PR #59 makes Move's free times use it too.
- **No more times that clash with my own booking:** they were offered, then refused at Book now; the app leaves
  them out from the bookings it already holds. A booking cancelled while Move is open goes back to the booking.
- **The email step explains itself when a booking leads there:** "One step before you book", and that the booking
  carries on after.
- **Change number:** a wrong-code (or other) message now always gets the focus, so screen readers read it (it was
  sometimes lost).
- Tests: the fake backend refreshes like the real one (a tab reloaded mid-refresh stays signed in), which ends the
  change-phone and email tests that failed now and then.

### 0.20.0 — 2026-11-13

- **Any kind of file with a support request** (needs the backend's round-5 helpdesk, V54): "📎 Add photo, video or
  file" takes Word, Excel, zip and other files (at most 10 MB; videos 100 MB) besides photos and PDFs; an iPhone HEIC
  photo the browser can't read goes as a file instead of being refused. Such files show as a download; a PDF has a
  "Download" link too.
- **Fewer requests for thousands of users**: a resolved request (and a tab in the background) is no longer re-read
  every 30 seconds.
- A playing video keeps its place when its link is renewed on the hour (and a paused one picks up its new link).
- A file that can't be shown says so when attached ("Attached as a file…"); its row on the message names its kind
  ("DOCX file", "iPhone photo (HEIC)"); a video in a format we can't play goes as a file under 10 MB.

### 0.19.0 — 2026-11-13

- **Files sent by email show in My requests** (needs the backend's round-4b helpdesk, V52–V53): photos, PDFs and
  videos in their email to support@clozest.in show on that message, as the app's do; any other file is counted
  ("📎 1 more file sent by email (only in that email: we see it there)").

### 0.18.0 — 2026-11-13

- **Photos, videos and PDFs with a support request** (needs the backend's round-4a helpdesk, V49–V51): "📎 Add photo,
  video or PDF" on Need help and in My requests. Up to 5 per message; photos are shrunk on the phone first, videos (up
  to 100 MB) go straight to storage with their progress shown, and Send waits for them. With a file the words are
  optional. Support's files show in the request too: photos (tap for full size), videos to play, PDFs to open.
  Files are deleted 6 months after a request is resolved. An iPhone HEIC photo the browser can't read, a 6th file
  and a video over 100 MB are refused at once with what to do; a send whose answer was lost is kept once.
- **Signing out forgets what was typed** in Need help and My requests (a shared phone).
- The Content-Security-Policy allows the R2 address for the video's upload (`connect-src`) and playback (`media-src`).

### 0.17.0 — 2026-11-13

- **"Support replied"** (needs the backend's round-3 helpdesk): when support replies to a question, it shows in
  Notifications ("✉ Support replied on CLZ-1042") and as a push; tapping it opens the request in My requests. The
  email still comes too. Only the ticket number shows, never the reply or the subject (a push can show on a locked phone).

### 0.16.0 — 2026-11-12

- **My requests** (needs the backend's round-2 helpdesk): Profile → "My requests" lists what you asked support,
  with its status (with our support team, we replied, resolved). Open one to read the whole conversation, support's
  replies included (also sent by email), and add to it in the app. Writing on a resolved request opens it again.
  What you type is kept until it's sent. After sending a question, "See it in My requests" opens it; Need help
  links to it at the top ("Asked before?").
  The arrows never go round in a loop; a send repeated after a lost answer is kept once; the box keeps the focus
  after Send; the character count matches the backend's (invisible characters don't count).
- **Changing the mobile number no longer asks for an email first**: with no verified email the second code goes to
  the number you have now; the screen says so before you start, with what to do if that SIM is gone.

### 0.15.0 — 2026-11-12

- **The email after sign-up, not during it.** Sign-up is the phone code, then the name, then Home. While the email
  isn't verified, Home (and Profile) show "🔒 Verify your email to secure your account" with **Verify now**, and
  anything that does something asks for it first: booking (Pick a time), writing to us (Need help says so on the
  page; Call us and WhatsApp us need no email), changing the name (`EmailVerifiedOnly` in `src/app/guards.tsx`).
  Saving a place doesn't (browsing salons near an address works from the first day), nor do changing the phone and
  deleting the account. Once verified the app goes straight on to where the person was going, with what they picked still there (a
  booking's salon, services and time). Browsing (salons, bookings, messages) never asks. The email screen is now
  `/verify-email` (an old `/welcome/email` link goes there); Back leaves it for later.
- **Need help** (`/help`, needs backend V46): the customer writes to support in the app; it becomes a ticket (CLZ-1001)
  and the reply comes by email. What is typed is kept until it's sent. Profile's help card opens it ("Write to
  support", the address still shown), and "Let us know" (no salons near you) opens it with the subject and location
  filled in.
- The support address is **support@clozest.in** (it was a domain we don't use).
- Home shows only the categories that are open: no tabs while only Salon is (`src/features/home/categories.ts`).
- After review: deleting the account never asks for an email; Back on the email screen forgets the detour; where to
  go after verifying is kept per tab and per person; "Email verified" shows on whatever screen it leads to; the code
  step links to the support address; Need help keeps its draft per person, counts like the backend, names the field
  it refuses, and a booking has "Need help with this booking?".
- Scenarios 1, 26, 32, 43, 293, 302, 303 updated; 289–312 added in `docs/scenarios.md`.

### 0.14.0 — 2026-11-11

- **The logo's orange in the app.** Offers (offer cards, offer prices, the % on time chips, the offer-price lines on
  confirm, move and booking), star ratings (they were the warning yellow) and new messages (the bell's count, the unread
  dot) use the accent orange. The home question uses Poppins. `src/theme.test.ts` checks navy on orange and text on an
  offer card are AA.
- The salon list's offer badge, the confirm and booking offer prices and unread messages' cards are orange too; "That
  offer has ended" is a plain grey note so it isn't mistaken for a deal. Unread messages' dot is read as "Unread" by
  screen readers (its label was on an element they skip).
- End-to-end test fix: "too many wrong codes" waits for the new codes to be sent before typing them (typing earlier was
  wiped when the send finished, so the test failed now and then, on `main` too).
- Scenarios 287–288 in `docs/scenarios.md`.

### 0.13.0 — 2026-11-11

- **New look from the Clozest logo.** The theme's colours (`src/index.css`) now come from the dark logo: background
  `#0b0f26` (today `#0a1f44`: see the new Clozest brand), surfaces `#121736`/`#1a2048`, the logo's blue `#3d5bff` on buttons, borders and focus rings (the main
  button fades into the pin's violet `#5b21e6`, with a soft blue glow), links `#8c9cff`, and `#ff8a1f`, a lighter cut
  of the logo's orange `#ff7a00`, as the highlight colour (it was sky blue). `src/theme.test.ts` checks the theme's
  text and button pairs are WCAG AA, now including white on the violet end of the button, and that brand blue is
  never used as text (it is under 4.5:1 on the navy; text in the brand's colour uses link).
- **The logo** (`src/components/Logo.tsx`) is drawn in code on the sign-in screens: the location pin is the "C", then
  "LOZEST" and the orange sparkle. Screen readers hear "Clozest".
- **Poppins** (600, 700) for the logo and screen titles, bundled with the app (`@fontsource/poppins`), so the security
  headers' `font-src 'self'` still holds. Body text keeps the phone's own font.
- **Icons:** `public/icon.svg` is the new dark app icon; the PNGs, the manifest's colours, `theme-color` and the
  offline page follow. The service worker's offline store is `offline-v2`, so installed apps store the new offline page.
- The "Selected" label on Choose place is link-coloured (it was brand blue, under AA as text).
- Scenarios 281–286 in `docs/scenarios.md`.

### 0.12.1 — 2026-11-11

- Moving a saved place's pin with the arrow keys: the map follows when the pin nears its edge, so it stays in sight.
- Screen readers hear each keyboard move of the pin ("Pin moved east.").
- The day's address searches used up now says when they come back, in India time ("Try again after 11:15 PM", or
  "tomorrow, 9:30 AM": the window is 24 hours from the first search), not "Try again tomorrow".
- Scenarios 240 and 243 in `docs/scenarios.md`.

### 0.12.0 — 2026-11-11

Needs the backend with `POST /auth/me/phone/send-code` and `POST /auth/me/phone`.

- **Change your mobile number** (Profile → Mobile → Change): a code to the new number and a second one to your email. The same
  account moves to the new number (bookings and history stay); other devices are signed out, this one carries on. A
  number that already has an account is refused.
- A refresh on its way while the number changes waits for the new tokens instead of signing out (`replacingSession`).
- A lost answer after the change went through: the sign-in screen says the number probably moved and fills it in (an
  old-number sign-in would make a new, empty account). This device's notifications are registered again after the
  change. The "number is now …" notice shows once.
- Scenarios 267–280 in `docs/scenarios.md`; end-to-end journeys in `e2e/change-phone.spec.ts`.
### 0.11.0 — 2026-11-11

Needs the backend with V40 (saved places).

- **Saved places.** Home, Work and other addresses (up to 10), set exactly like a salon's address in the partner app:
  type it and "Find on map", or "Use current location" (fills the empty fields from the address there); either way a
  pin on the map to drag onto the building. Home and Work are one each; another place needs a name.
- **The current location in words:** under "Near your current location", the address there ("Lake View Apartments,
  Kondapur"); looked up again only after moving 300 m, at most 3 times a day, and kept on the phone.
- **A place picker above the salons:** "Near Home · Flat 4B, …" or "Near your current location"; Change opens the
  list (current location and every saved place), where each can be changed or deleted and new ones added.
- Location blocked or not allowed: "Or enter an address" instead of a dead end.
- The security headers allow the map tiles (`VITE_MAP_TILES`, default OpenStreetMap's).
- Scenarios 237–266 in `docs/scenarios.md`; end-to-end journeys in `e2e/places.spec.ts`.
### 0.10.0 — 2026-11-11

Needs the backend with V37–V39 (salon offers); against an older backend nothing about offers shows.

- **Salon offers:**
  - The salon card has a badge: "20% off · till 16 Nov", "· today" on its last day, "from 14 Nov" before it starts.
  - The salon's page lists its offers (the discount, the services, the days and hours) and shows each service's
    offer price next to its own.
  - Free times inside an offer are marked "%" (read out as "offer price"); Confirm shows the total crossed out and
    the offer price; the booking keeps it ("Booked at the salon's offer price"), even if the salon ends the offer.
  - The offer message opens the salon with the offer's services picked.
- **Offer messages can be stopped:** for one salon with the switch on its page (only salons you visited, since only
  they send them), or for every salon with "Offers from salons I've visited" on Profile, next to the come-back
  reminders. Each switch sends only its own choice; the two share one "Try again" when they can't be read.

### 0.9.0 — 2026-11-10

Needs the backend with V34–V36 (ratings, salon cards, come-back reminders).

- **Salon cards** show the rating ("★ 4.6 (12)", or "New" until 5 ratings), the address, the first services with
  prices ("+2 more"), and whether it is open now ("Open · till 9:00 PM", "Opens at 10:00 AM", "Closed today"), and "Registered" or "Unregistered" (whether the
  salon gave the field team its registration document, which is optional).
- Review fixes: a refused rating comment says why under the comment; "Keep my rating" puts back the saved rating;
  a come-back link whose services are all gone keeps the person's own picks; the come-back switch isn't shown as on
  when it couldn't be read; a salon open till the end of the day says "till midnight"; the cards' "Opens at" uses the
  time the list was read.
- **The salon's page** shows its rating with what customers liked most, its own opening hours and its holidays.
- **Rating a visit.** A completed booking's page asks "How was your visit?": stars, what went well, a comment only the
  salon sees; it can be changed for 14 days. My bookings (Past) marks visits still to rate. The "How was your visit?"
  message opens the booking with the stars ready.
- **Come-back reminders.** "Time for your next Haircut?" opens the salon with the same services picked. Profile has a
  switch to turn these messages off.
- More review fixes: the stars are one tab stop with arrow keys; the come-back switch waits while a change saves;
  each page of salon cards keeps the time it was read; a rating that closed while the form was open says so.
- "Registered" means the salon's document was checked by our field team. A salon with no working barber that day
  shows "Closed today".
- The location screen says "within 2 km" (it said 5 km; the list and the backend use 2 km).
- Scenarios 204–219 in `docs/scenarios.md`; end-to-end journeys in `e2e/ratings.spec.ts`.

### 0.8.0 — 2026-11-09

- "Tell me if an earlier time opens": a switch on Confirm (kept in the draft; not shown within the hour) and on the
  booking page; the message's link opens the booking with "Move to …" for the offered time in one tap; an offer
  whose time passed or is too soon says so. Sent only when on, so this app also works with an older backend. Needs
  backend PR #44 (V33).
- Free times on screen refresh every 30 s and when a message arrives (no reload needed to see a time taken or freed);
  a failed refresh keeps the times with a note, and a picked time that got taken is cleared with the reason.
- A refused move reads the booking again (e.g. its last hour began: Move goes at once).
- The new switch keeps focus while saving and is read with its explanation; after a move from an offer, focus goes
  to the result.
- The late allowance is 10 minutes: Confirm says so ("Arrive by" already comes from the backend).
- A reusable `Switch` (role="switch") in `components/ui.tsx`.
- Scenarios 176–203 in `docs/scenarios.md`; end-to-end journeys in `e2e/earlier-slot.spec.ts`.

### 0.7.0 — 2026-11-07

- Security headers on Railway: a `Caddyfile` (Railpack serves the build with Caddy) with CSP, HSTS, Referrer-Policy,
  nosniff and Permissions-Policy, worked out from the build's variables (`security-headers.ts`); `vite preview`
  sends the same, so every end-to-end test runs under the CSP and fails if it blocks anything; CI starts Caddy and
  checks the headers. `railway.json` picks Railpack.
- A screen that fails while drawing shows "Something went wrong on this screen" with "Start again" instead of a blank
  page (around each screen, the bottom bar stays; and around the whole app).
- Two reminders no longer replace each other: notifications have no `tag`.
- Installable everywhere: PNG icons (192, 512, maskable) and the iPhone icon from `icon.svg` (`npm run icons`), a
  complete manifest; an offline page when opened without a connection; a new version waits for "New version
  available — Reload" instead of switching silently. The service worker is registered also where push isn't offered.
- A refresh answered 409 `TRY_AGAIN` (another tab or request swapped the same token first) uses the newer token that
  was saved and retries the call once; never a loop.
- Dependabot (npm and GitHub Actions, weekly) and `npm audit --audit-level=high` in CI.
- Signing out (and a session ended by the backend) closes the booking messages still in the phone's tray, so the next
  person on a shared phone can't read them (as the partner app does).
- Removed the old `vercel.json` (a rewrite without the security headers): the app runs on Railway with Caddy only.
- CI: the build job's checkout keeps no token (`persist-credentials: false`), like the other jobs.
- Sign-in codes: 429 `TRY_LATER` (a network that must wait, backend #34's OTP back-off) shows "Too many tries from
  this network. Try again in N minutes." from `Retry-After`; `LOCKED_FOR_TODAY` (now only the guessing network) keeps
  the backend's words.
- Tests: an unchanged bell poll and message list are 304s and change nothing on screen (`inbox-etag.spec`).
- Day chips follow the salon's booking window: today plus its `maxDaysAhead` (1–30, `GET /salons/{id}`), when booking
  and when moving a booking; today plus the backend's default 7 (8 chips) until the salon is read (or from an older
  backend). The fake backend sends the bell's
  and the inbox's own `"n1-…"` ETags.
- Free and late cancels (backend apni-dukan-backend#34, "API changes in this version"): the free times' `freeCancelMinutes`
  and each start's `lateCancelFrom` come with the picked time; Confirm warns when that is less than the free minutes away
  (a start under about 1 h 10 min away), worded by the actual timing: under 1 h, it can't be moved and cancelling
  counts as late after its first 10 minutes; 60–70 min, until when it can be moved and until when cancelling is free. A booking shows "Free to cancel until …" from its own `lateCancelFrom` (or "Cancelling now counts as a late
  cancel."), and the cancel sheet's late warning uses it too, so a cancel within 10 minutes of booking isn't called late.
  An older backend without these fields: 1 hour before the start, as before.
- Tests: unit tests of the late-cancel rules; end-to-end the warning, free cancel within 10 minutes, a late cancel past
  `lateCancelFrom`; the fake backend sends `freeCancelMinutes`/`lateCancelFrom` and keeps `createdAt` on a move.
- Tests: unit tests of the error boundary, the service worker (stand-in globals), the update offer and the 409
  refresh; end-to-end headers, install icons and offline page.

### 0.6.0 — 2026-11-06

Uses the backend's scale PR (apni-dukan-backend#33, "Pages (the exact contract)"; merge that first):

- Past bookings 30 at a time with "Show more bookings" (cursor from the last booking, exactly as received); a failed
  or offline tap keeps the list and says so; focus on the first new booking or the count; `aria-busy`; at most 300
  loaded. Upcoming bookings stay one answer.
- 429 on a salon page, its services or free times: "Too many tries — wait a minute, then try again.", never retried
  at once (free times on screen are asked again every 30 s since 0.8.0); a failed refresh no longer replaces a salon
  page already on screen.
- Messages: at most 10 pages (300) loaded, then "Showing the latest 300 messages."
- A failed read is retried after the backend's `Retry-After` (503 SERVICE_BUSY: 5 s), not after 1 s.
- Tests: the fake backend pages past bookings and messages, refuses cursors and counts salon reads like the real one;
  end-to-end journeys for ties across a page end, exactly 30, a failed page, offline, focus, the caps, 429; unit
  tests of the paging helpers, the retry delay and the 429 words.

### 0.5.0 — 2026-11-06

- ETags: the API client keeps the last answer to each read in memory only (per person, at most 200 addresses), sends
  its ETag as `If-None-Match` and shows the kept data on a 304, so a booking, the bell or a list re-read with nothing
  changed downloads nothing. Answers stay `no-store` (a shared phone keeps nothing after sign-out); the memory is
  forgotten on sign-out, when the session ends and when another person signs in. A 304 is never an error and never
  retried. Needs the backend's scale PR (#31).
- A 304 for which nothing is kept (a cache or proxy on the way, or the person signed out or changed while the
  read was on its way) is asked once more without `If-None-Match` and past any cache, instead of becoming an error.
- Tests: the fake backend answers ETags and 304s like the real one; an end-to-end refresh answered 304; unit tests
  of the ETag memory.

### 0.4.0 — 2026-11-06

- Salons are listed within 2 km (was 5 km), 30 at a time with "Show more salons", so a dense area with hundreds of
  salons loads quickly. Needs the backend's scale PR (pages with `afterDistance` and `afterId`).
- "N salons within 2 km, nearest first" (no longer the wrong "within 5 km" count when the list was cut at 50).
- A failed "Show more salons" keeps the salons already shown and says so (offline is told at once); the button stays
  focusable while loading, focus moves to the first new salon, and the count is announced.
- Messages: "99+ unread" once there are more than 99 (the backend now counts up to 100).
- Tests: the fake backend pages like the real one and caps unread at 100; end-to-end journeys for a dense area,
  exactly 30 salons, a failed page and 99+ unread.

### 0.3.0 — 2026-11-04

- Flow diagrams in this README: sign-up and sign-in, booking, a booking's life, staying signed in.

Second review round (four independent reviews: customer app, backend, backend inbox, contract between them).

- "Sign out on all devices" never fails quietly: if the backend can't be reached, this device stays signed in and
  says the other devices are still signed in.
- A service the salon removed is dropped from a saved draft (it used to be sent with every booking and fail).
- Confirm shows an error with retry instead of an empty ₹0 summary when loading fails.
- `BOOKING_BLOCKED` says when online booking opens again; `TOO_MANY_CHANGES` ends the attempt (new key).
- `PROFILE_INCOMPLETE` refreshes the profile and comes back to Confirm after the missing step.
- `CAPTCHA_REQUIRED` resets the robot check like `CAPTCHA_FAILED`.
- Change email: a wrong or used-up SMS code goes back to the SMS step instead of leaving the person stuck.
- A complete user is sent on from the sign-up steps; resend buttons can't fire twice and email has a 30 s wait.
- A saved location older than 30 minutes is checked again (quietly, when allowed); a failed Update says so; the
  location is forgotten on sign-out.
- A browser subscription the backend didn't accept is dropped, so the switch never says On wrongly; iPhone users
  see how to get notifications (Add to Home Screen).
- Dialogs: focus moves in, Tab stays inside, Escape closes, focus returns.
- Money with paise shows two decimals (₹99.50); the service worker opens a fresh window when it can't navigate.
- Leaving Confirm after a taken time no longer bounces to the salon page (found by the new end-to-end tests).
- End-to-end tests in CI.

Scenario audit (146 customer scenarios, `docs/scenarios.md`) and its fixes:

- Outside India: "Clozest works only in India" instead of "Some fields are not valid".
- Confirm sends exactly the services it shows (a removed one is never sent).
- Moving: the free times count the booking's own time as free (`moving=`), so a move by a few minutes is offered.
- When Move isn't offered more than an hour ahead, the reason given is the salon not taking changes.
- `OVERLAPS_YOUR_BOOKING` (one person, two bookings at once) ends the attempt with the backend's message.
- 17 end-to-end journeys now, including: profile incomplete at booking, a move losing its time, a salon taken
  off the app, no salons nearby, outside India, expired and too-many-tries codes, signing out in one of two tabs.

### 0.2.0 — 2026-11-04

- In-app messages: bell with the unread count on Home, Messages screen, mark one or all read, older pages.
- A push that arrives while the app is open refreshes the bell and the bookings.
- Profile: a help card with the support email (`VITE_SUPPORT_EMAIL`). (0.15.0: "Write to support" opens Need help.)
- The booking screen stops refreshing once the booking is finished or cancelled.
- Wording: the email step no longer promises receipts (none are sent); "No free times" covers closed days too.
- Review fixes: several tabs no longer sign the person out everywhere; signing out during a refresh stays signed
  out; a session ended by the backend drops this browser's notifications, draft and return path; notifications are
  claimed for whoever signs in; `IDEMPOTENCY_KEY_REUSED` is handled; a taken time disappears at once; a saved draft
  drops past days; the next person to sign in starts at Home, not on the previous person's page.
- Tests: 24 (added: the newest saved refresh token is used, a late refresh after sign-out, the stale draft).

### 0.1.0 — 2026-11-04

- First version of the customer app: sign-in (phone, email, name), account recovery, location with a guide when it
  is off, nearby salons, salon page, time picker, booking, My bookings, booking detail with start code, move,
  cancel, profile, change email, delete account, push notifications, dark theme.
- Unit tests for India time, money, phone numbers, the session steps, the API client (shared refresh, busy retry,
  error codes) and the sign-in form.
- CI: type-check, lint, tests, build, gitleaks (with read access to pull requests, which the scan needs).
