# City list, salon page, directions, "I can't find the salon": the customer app's screens

Drawn by Riya (product designer), 26 Dec 2026, on customer `cdaa0b10`; **redrawn the same day after review.** For the developers. **What wins:** `direction-changes-2.md`, then `direction-changes-1.md`, then `direction.md` (behaviour). **Why:** `plan.md`, `plan-directions.md`. **This file:** sizes, parts, motion, focus, words, and where the drawing differs (part 3).

The partner screens are in their own folder.

## 1. How to see it
- **Start with** `overview/0-first-looks.png`: before, and new, side by side.
- **Live:** `npx vite -c design/city-and-profile/vite.config.ts`, then pick a drawing. `?s=c1-01-all&lang=te` opens one directly. They are built from the app's real `src/` (styles, `Page`, `Card`, `Button`, `ServiceRow`, logo, words). Copy the markup from `src/screens/*.tsx` and `src/parts.tsx`.
- **Pictures:** `overview/` has one for each group. `shots/` has every state: `<id>.<language>.<width>.webp`; `.today.` the real app; `.tall.` the whole page; `.large.` text at 130%.
- **Made again with:** `shoot.mjs` (drawings; needs `FONTCONFIG_FILE` set to the Android-like fonts, else Telugu and Hindi come out wrong; also warns of a page too wide, touch areas under 44 px, cut words, two orange buttons), `measure.mjs` (the first views, in px), `today.capture.ts` (today's app), `sheet.mjs` (overviews). Android's fonts (Roboto, Noto Sans) must be the system fonts, or widths differ.
- **Never shipped:** nothing here is imported by the app or built by CI. Leave `shots/` and `overview/` out when the words go to main.
- Salons, people and prices are made up; the pictures are drawn in code. **The streets in C8 and C12 are a stand-in for Google's map,** and say so.

## 2. Rules used on every screen
- Colours, radii and type only from `src/index.css`. No new colour. **Sizes in rem,** so they follow the phone's text size (checked at 130%).
- Page margin 16; between parts 12 to 16; radius 16 (cards), 12 (buttons), 20 (ticket). Buttons 48 high, links at least 44.
- **Sunlight (`src/app.css`, for the whole app):** everything that can be tapped has the `edge` border (#5a7bb5); `line` is only for boxes that do nothing. Salon cards: `edge` at 60%.
- **One orange button a screen,** never a grey one: a sentence, or nothing (C3, C5).
- **Top bar title:** one line, cut with "…"; the full name stands below. It doesn't grow past 5.2% of the width, so "Booking K7M2QX" stays whole at large text.
- **No typed symbols** (✂ ⌖ ★): SVG only. **No photo** (`NoPhoto`): 96 px band, 165° `brand-deep` to `raised`, first letters of the first two words, Poppins 48/700.
- **Telugu, Hindi:** chips, pills, tabs (class `pillword`) 15 px weight 500; nothing under 13 px; 16 px free above a footer.
- **Sheets (`Sheet` in `src/parts.tsx`):** grab bar 40 × 4; the first focus goes to the title (`tabindex="-1"`), and back to what opened it on closing.
- **Motion:** 150 ms colour change on press; the tab's underline grows from its middle in 200 ms; an answer fades in over 150 ms where the old one stood. All off with reduced motion.
- **On the ticket's blue:** only white or `ink`.

**New icons, need the icon check:** copy, "show where I am" (target), large letters (two As), star.

## 3. Where the drawing differs from what was decided, and why
1. **C1, price line:** 14 px, not 15, and the price group stands at the right end, under the rating. At 15 px the second price almost never fitted at 360. At 14 px "Haircut ₹250 · Beard trim ₹150 · ₹₹ Mid-range" fits. The second price is shown whole or not at all.
2. **C1, offer's sample hours are 2:00 PM to 7:00 PM,** not to 5:00 PM: at 4:48 PM with the next free time at 5:00 PM, the decided rule would hide the example.
3. **C3, "Women staff ›"** stands between the three buttons and Services, and no longer also in "Good to know".
4. **C5, photos of people are 88 high** (104 on the salon page): with 52 px times, the last times and the colours' meaning would otherwise fall under the footer.
5. **C5, the colours' meaning stands under the day row,** not under the times: it explains the days' dots, and there the footer can't cover it.
6. **C9, every short state is one box of the same height (142),** so nothing under it moves when the answer comes. Two states are taller, and grow downwards only: "no answer", and "Nobody yet?" after 3 minutes.
7. **C9, "Copy number" in "Nobody yet?"** has no icon: with it the number breaks at 360.
8. **C10, the visit's card** has the ticket's blue, without the code.

Kept from the first drawing: tabs stay under the top bar while scrolling; "Ask us to add a salon" also at the end of the list; when the salon is coming or will call, "Get directions" isn't orange; "Book now" (again) on Home is outlined while a booking is shown; notes stand above the map, never on it.

## 4. The first views, measured at 360 × 720 (px from the top)

| Screen | English | Telugu | Hindi |
|---|---|---|---|
| C1 first card | 361–589 | 361–590 | 361–590 |
| C1 second card starts (bar at 664) | 601 | 602 | 602 |
| C3 "Services" | 482 | 501 | 482 |
| C3 first and second price (footer at 671) | 536–555, 607–626 | 556–575, 627–646 | 536–555, 607–626 |
| C3 with an offer: second price | 649–668 | | |
| C7 last 30 minutes: ticket | 68–161 | 68–161 | 68–161 |
| C7/C9 block: ready, sent, seen, coming, will call | 173–316 | 173–316 | 173–315 |
| C9 "Nobody yet?" | 173–342 | 173–396 | 173–361 |
| C9 no answer, with "Move" and "Send again" | 173–524 | 173–524 | 173–524 |
| Home, last 30 minutes: block | 242–384 | | |
| C8 last 30 minutes: block | 375–517 | | |

**Not in the first view:** a salon with a three-line name and a brand shows one price (615–634) and the start of the next. At 130% text C1 shows most of one card, and C3 shows the footer's orange button instead of prices when they are below. C8 "no answer" ends at 726, 6 px under the edge ("Send again" is above it).

## 5. Screen by screen

### C1. Home, list and tabs · `home/Home.tsx`, `salon/SalonList.tsx`, `salon/SalonSearchBox.tsx` · `src/screens/list.tsx`
- **Top:** greeting (Poppins 20/700), then one 44 px line: pin, place, "Change" (one button, never wider than the page: a long place is cut with "…", "Change" stays whole; `c1-21`). "Find me again" is the first row inside Change (`c1-20`). "What do you need today?" and the place box are gone.
- **Services (`ServicePicks`):** 40 px cream circles, 13 px labels, at least 68 wide, the row slides. Chosen: 3 px `brand` ring, 2 px gap, label in `link`.
- **Tabs (`PriceTabs`):** 48 high, side padding 12, underline 3 px. Sticks at 56 px (60 from 390 wide). `role="tablist"`, arrows move.
- **Card (`SalonCard`):** photo full width × 132, `object-position: 50% 30%`, fade of 80 px into `surface`. Pill 8 px from the corner, 32 high, `scrim` 85%, 14/500, dot 10 px: green, yellow with yellow words, or a hollow red ring; none when closed. Below, padding 12: name 17/600 (two lines at most) and rating; "0.4 km · Yapral · Unisex"; brand (13 px) if any; prices; offer pill if any. At large text the rating goes under the name.
- **Which prices:** the kind's most common service, then the first "Known for". A service searched for stands first. **Offer:** hidden when no free time is left inside its hours.
- **None in the city:** "Ask us to add a salon" directly under the sentence. **Several groups found:** "Showing all price groups".
- **Focus:** Change → search → clear → Filter → services → chosen filters → tabs → cards.

### C2. Filter · `salon/FilterSheet.tsx`
Kinds, then "Women staff" with its sentence. "Clear all" is a text link under the orange button.

### C3. Salon page · `salon/SalonPage.tsx`, `SalonGallery.tsx`, `AboutSalon.tsx` · `src/screens/salon.tsx`
- **Order:** photo → name → facts → Directions, Share, Save → (paused note) → Women staff → offer → **Services** → offer-messages switch → The salon says → Who works here → Our work → hours → address and phone → complaint.
- **Photo** 208 high, only "1 / 4" on it. **Name** Poppins 22/700. Gaps 4 between fact lines, 12 between parts, 20 after Services. Facts wrap whole, without a loose dot (`Facts`).
- **Three buttons:** equal, 48 high, `raised` with `edge`. At large text the icon stands over a long word.
- **Services:** "Known for" first, then the salon's order; 6, then "See all 33 services" (one list up to 7). Row 63 high.
- **Footer:** first price row out of sight → orange "See services and prices" (scrolls to it); checked again when the text size or a part above changes. In sight → only "Tick what you want, then pick a time." Ticked → count, price, "Pick a time".
- **Ready line:** from the word files by its code (`says.readyLine` → `says.ready1` to `ready5`, the codes the partner screens use; the backend's own names win), so it shows in the customer's language. Only the owner's own words (`says.ownWords`) stay as typed.
- **From a service search:** that service stands first in Services, before "Known for", not ticked (`c3-23`).
- **First visit:** no guide hint (`guide.hintSalon` goes): the footer says it.
- "Known for" tiles tick the service and scroll to it.

### C4. Something wrong with this photo (new) · from `PhotoViewer`
As before, with the new sheet. "Send" is off until one is chosen. The app shows what the server answers and never decides itself.

### C5. Pick a time · `salon/BookTime.tsx`, `BarberPicker.tsx` · `src/screens/rest.tsx`
- **Footer, never a grey button:** times shown, none chosen → "Choose a time." (14 px, 600, `ink`). Time chosen → orange "Continue with 6:00 PM · ₹900". No footer at all: no woman told and nobody chosen; the person is full (the three buttons); loading.
- **Order:** who → day → what the colours mean → times. At 130% text in Telugu the legend's last line can still start below the footer (scroll).
- **Times (`Slot`):** 52 high, start 16/600, end 12 (13 in Telugu and Hindi); as many across as fit (3 at 360; 2 at 130%).
- **No woman told:** nobody chosen, no women's faces on "Anyone", and a dashed box where the times stand. **Only one does it:** she stands alone, chosen. **She is full:** another free woman first (orange), then her next day, then "Show anyone's times" with "May be a man or a woman".

### C6. Confirm · `salon/ConfirmBooking.tsx`
Same service, person, time and price as C5. The title is `book.confirmTitle`: a shorter Telugu one, as `salon.confirmTitle` was cut. The error is one sentence and one "Try again".

### C7. Your booking · `bookings/BookingDetail.tsx`, `home/YourBooking.tsx` · `src/screens/lost.tsx`
- **Ticket (`Ticket`):** 165°, `brand-deep` → `raised` 62% → `surface`, border `link` 45%, radius 20. Time Poppins 28/700, date, salon 18/600, person; photo 80 × 80. Fold: 2 px dashes, `ink` 45%, 18 px half circles in the page's colour. Code Poppins 52/700.
- **Last 30 minutes, and on Home (`SmallTicket`):** one row, 93 high: time 24/700, salon, person | "Your code", 34/700.
- **Just booked:** 48 px green tick, "You're booked!" 22/700, "See you on …", read out once.
- **"Running late?"** only on the day itself. **Status pill** only for Cancelled, Missed, Done. "Missed" and "Done" have one shape: `scrim` at 85%, no ring, `ink` text ("Missed" in `bad`).
- **Time over:** no code and no "Show this code…"; the ticket keeps "The salon kept this until 5:10 PM", with the "Missed" pill when it counts.

### C8. Directions (new) · `src/screens/way.tsx`
- Distance Poppins 22/700. Map 44% of the screen's height, 31% in the last 30 minutes, at least 210. Then "Riding?", **the C9 block**, address, landmark, number, both copy buttons, Google's notice.
- **Google's dark style:** Tanvi confirms it is allowed and free. Pin: cream, scissors, navy edge. Line: `link` 6 px on navy 11. **Keep clear:** bottom left 84 × 24, bottom right 126 × 20.
- **Under 50 m:** "You're almost there. Look for this board." with the photo and the C9 block directly under it; other words without a photo. **Location off:** "Turn on" is orange.

### C9. "I can't find the salon" (new) · `LostCard` in `src/screens/lost.tsx`
One component for C7, C8 and Home, directly under the ticket (C7, Home) or "Riding?" (C8). Words in one `role="status"`. "Your time is kept until 5:10 PM." in every waiting and answered state; whether it counts as missed is said once, in "no answer". From the notification: scroll to it and focus it. The button (ready, sending) has no outer box round it; the height stays. After 3 minutes: "coming out" says "Nobody yet?", "will call" says "No call yet?".

### C10. Rate your visit · `ratings/RateVisit.tsx`
Only the stars (42 px) and "Tap a star" at first; the rest comes after a tap. Only the rating card is new; services, "Book again" and "Something wrong with this visit?" stay as today; `CallUs` goes.
- **Developers:** keep the stars and the typed words when the customer goes to the chat and comes back.

### C11. Contact
"10 AM to 7 PM" under the number, on the crash screen too, which now has the logo. "Can't sign in?" only when signed out; "Signed in?" and the chat only when signed in. Make "Wrong number? Change it" 44 high (20 today).

### C12. Help and removals
Saved salons: Home's card, heart 48 px on the photo. Agree: **the date and the three points are placeholders, Pooja writes them.** Address map: the same pin, + and − stay, a real pin before "Drag the pin". `c12-03` to `c12-05` are the real app with the calls removed.

**Check on a real phone:** does a blue focus box show on "Photo 2 of 12" (the large photo) and on the chat's title after a touch? If so, hide it there.

## 6. Words
- **`words/en.json` is final English, except `auth.point1` to `point3` (Pooja).** Each top name is a file in `src/i18n/en/`. New files: `list`, `page`, `report`, `way`, `lost`, `book`, `booking`. Add to today's: `look`, `barber`, `ratings`, `legal`, `help`, `auth`. `says` holds the ready lines.
- `words/te.json`, `words/hi.json`: **Riya's drafts.** Lakshmi owns the final ones, and Marathi, Tamil and Kannada. To check first: `says.*`, `book.chooseTime`, `book.confirmTitle`, `lost.noCallYet`.
- Pooja checks: `way.consent`, `ratings.paidWho`, `report.*`, `legal.*`, `lost.wontCount`, `lost.willCount`, `lost.over*`.
- Go with this round: `home.subtitle`, `level.json`, `look.level`, `featured.json`, `auth.agreeAds`, `bookings.shareLocation`, `copyLocation`, `locationText`.

## 7. What the backend must send for the card
Photo copy about 640 px wide; area name; next free time; the two prices, with the searched service first; whether an offer still has a free time inside its hours.
