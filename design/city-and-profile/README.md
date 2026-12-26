# City list, salon page, directions, "I can't find the salon": the customer app's screens

Drawn by Riya (product designer), 26 Dec 2026, on customer `cdaa0b10`. For the developers. **Behaviour:** `direction.md` (Kabir), with `direction-changes-1.md` winning where they differ. **Why:** `plan.md`, `plan-directions.md`. **This file:** sizes, parts, motion, focus, words, and the few places where the drawing differs from the direction (part 3).

Partner screens are not here yet.

## 1. How to see it
- **Live, in the browser:** `npx vite -c design/city-and-profile/vite.config.ts`, open the address, pick a drawing. `?s=c1-01-all&lang=te` opens one directly. They are built from the app's real `src/` (styles, `Page`, `Card`, `Button`, `Sheet`, `SalonGallery`, `ServiceRow`, logo, words), so what you see is what those parts do. Copy the markup from `src/screens/*.tsx`.
- **Pictures:** `overview/` has one picture for each group, today's screen beside the new one. `shots/` has every state: `<id>.<language>.<width>.webp`, `.today.` is the real app with its fake backend, `.tall.` the whole page.
- **Made again with:** `shoot.mjs` (drawings), `today.capture.ts` (today's app), `sheet.mjs` (overviews). `shoot.mjs` also prints a warning for: page wider than the phone, touch area under 44 px, cut words, two orange buttons.
- **Never shipped:** nothing here is imported by the app or built by CI. Leave `shots/` and `overview/` out when this branch's words go to main.
- Salons, people and prices are made up; the pictures are drawn in code (`src/art.ts`). The email shows as `support@example.com` (the test setting). Striped map areas are placeholders: Google draws the real one.

## 2. Rules used on every screen
- Colours, radii and type only from `src/index.css`. No new colour. **Sizes in rem, never px,** so they follow the phone's text size (checked at 130%).
- Page margin 16; between parts 16 (12 in the list); card padding 12 to 16, radius 16; buttons 48 high, radius 12; small links at least 44 high.
- **One orange button a screen.** When the next step changes, the orange moves (C7, C9).
- **Motion:** today's 150 ms colour change on press. New: the tab's underline grows from its middle in 200 ms; an answer card fades in over 150 ms where the old one stood. Nothing slides or bounces. All of it off with reduced motion.
- **Contrast:** only today's checked pairs (`src/theme.test.ts`). Links that stand inside text are underlined.
- **Focus:** a sheet takes the focus and gives it back to what opened it (`Sheet` does this). Order is top to bottom as drawn unless said below.

New shared parts (`src/parts.tsx`): `Quiet` (outlined button with icon: today's quiet "Get directions", now shared), `Note` (one line about the screen, with an optional action), `TextButton` (44 px link), `CopyButton`, `PhotoPills`. **New icons, need the icon check:** copy (two sheets), "show where I am" (target), large letters (two As).

## 3. What differs from the direction, and why
1. **C1, card:** rating moved under the name, price group and kind beside the photo, the rest across the full width. Same facts. At 360 px the old layout cut long names after one word and broke times over two lines.
2. **C1, tabs stay under the top bar** while scrolling. "Tap the open tab again → top of the list" only works if the tab can be reached far down.
3. **C1, end of the list** also has "Ask us to add a salon".
4. **C3, "Pick one or more services" in the footer is a button** that goes to Services. With everything filled in, Services start about a screen and a half down (part 4, C3), and the direction wants prices found fast.
5. **C3, "Good to know"**: only "Women staff" looks like a button (only it opens something); the others are plain words with a tick.
6. **C5, no free time that day:** the second photo of her is gone, so both buttons are seen at 360 × 720.
7. **C7 to C9, the answer stands exactly where the button was**, below the address. On the booking and in Directions the landmark, number and Copy address are right above it, so "no answer" doesn't repeat them. On Home, where they aren't shown, it does.
8. **C9, when the salon is coming out or will call, "Get directions" is no longer orange:** "Stay where you are" and an orange "go" would contradict each other. In "no answer", "Bookings can't be moved within 1 hour" goes away, because this one can.
9. **C7, Home: "Book now" (again) is outlined while a booking is shown today**; today there are two orange buttons.
10. **C8, notes stand above the map, not on it.** Nothing of ours covers Google's map except the pin, the dot, the line and the round button.
11. **C11, sign-in needs no change:** its bottom row already has "Contact".

## 4. Screen by screen

### C1. Home, list and tabs · `home/Home.tsx`, `salon/SalonList.tsx`, `salon/SalonSearchBox.tsx` (box unchanged) · `src/screens/list.tsx`
- **Tabs (new, `PriceTabs`):** height 48, side padding 12, at least 48 wide, text 0.9375rem, underline 3 px in `link`, line under the row in `line`. Sticks at 56 px (60 px from 390 wide), background `bg`. The open tab scrolls to the middle of the row. `role="tablist"`; left and right arrows move, one tab stop. The list is its `tabpanel`.
- **Card (changed):** padding 12, gap 8. Photo 92 × 92, radius 12. Name 1.0625rem, two lines at most. Then rating · area (one line, cut at its end), group · kind, brand (0.75rem). Full width under it: busy label, offer, "Known for:", prices, distance · open. "+9 more" and times never break inside.
- "Known for" and the priced services the same: one line with prices.
- **Line above the first card:** 0.875rem muted. City sentences 1rem semibold as `h2`. "Found in …" is a `Note`, `role="status"`.
- **Loading:** four grey cards of the card's own size; no tabs yet.
- **Focus:** search → clear → Filter → chips → chosen filters → tabs → (Refresh / Try again) → cards. After the tab moves by itself the focus stays in the search box.

### C2. Filter · `salon/FilterSheet.tsx` · `src/screens/list.tsx`
`Sheet`, today's chips. "Women staff" has its own small heading "Who serves you" and its sentence under it (`aria-describedby`). Level part removed. Chosen: `FilterChips`, unchanged.

### C3. Salon page · `salon/SalonPage.tsx`, `SalonGallery.tsx`, `AboutSalon.tsx` · `src/screens/salon.tsx`
- **Photos** as today. Share and Save: two 48 px pills, 8 apart. (Opened from the salon's own link, today's Save bar at the bottom stays; then only Share is on the photo.)
- **Two voices (new, `Voice`):** card, padding 14, 32 px round icon and title. Customers: people icon, light orange. Salon: scissors icon, blue. Never in one card. The salon's line: Poppins 1.125rem.
- **Known for:** up to 3 tiles, one row, 88 high, `ServiceCircle` + name. One alone fills the row. Tap: ticks the service and scrolls to it; the footer's count changes.
- **Person card:** `ChoiceCard` of `BarberPicker.tsx`, 118 wide, photo 104 high, "Woman" 0.75rem semibold in `link`. Share this one component with C5.
- **Our work:** 3 across, gap 6, square, radius 12, service name 0.75rem semibold on a dark fade. "See all": 2 across on its own page.
- **Address and phone:** address selectable; number 1.125rem, selectable, no link. The two copy buttons go under each other when they don't fit.
- **Where Services start:** 1128 px down at 360 wide with everything filled in, 501 px with little content. The footer button and "Known for" both jump there.
- **Focus:** Back → Help → photos → Share → Save → price group → Known for → Women staff → Get directions → services → people → work → copy buttons → chat → Contact → footer.
- **Seen today, worth fixing:** the ring round the chosen small photo is cut at its top (the row needs 4 px of room above).

### C4. Something wrong with this photo (new) · from `PhotoViewer` · `src/screens/salon.tsx`
Link 44 high above the arrows. Sheet: photo 80 × 80, five rows at least 48 high, `role="radio"`, arrows move. "Send" is grey until one is chosen. **Hidden at once:** the photo behind the sheet turns grey too, and it is gone from the page. "This is me" and "under 18" follow the same guards (changes-1, 12): the app shows what the server answers (`hidden`, `already`) and never decides itself.

### C5. Pick a time · `salon/BookTime.tsx`, `BarberPicker.tsx` · `src/screens/rest.tsx`
The person card of C3. With "Women staff" on: women → Anyone ("May be a man or a woman") → the others. At large text keep today's `tight` card (photo beside the name) and put "Woman" under the name. Footer as today.

### C6. Confirm · `salon/ConfirmBooking.tsx` · `src/screens/rest.tsx`
Under the name: address, then number · distance, 0.875rem muted. From 5 km the distance becomes its own row: border and words in `warn`, 1rem semibold. In errors `CallUs` becomes the chat link.

### C7. Your booking · `bookings/BookingDetail.tsx`, `home/YourBooking.tsx` · `src/screens/lost.tsx`
Way card: address row (the whole row is a button, 48 high, "AA" circle 40) → landmark → Get directions → number → Copy address. **Large letters:** `Sheet`, address 1.75rem Poppins, landmark 1.25rem, number 1.5rem.

### C8. Directions (new screen) · `src/screens/way.tsx`
Suggested addresses: `/bookings/:id/way`, `/salons/:id/way`.
- Distance 1.25rem Poppins bold, the rest muted, `role="status"`. **Map:** full width, 46% of the screen's height (38% in the last 30 minutes), at least 230. Under it "Riding?", then address, landmark, number, Copy address, C9, Google's notice.
- Pin: cream (`service`) with the scissors, navy edge. Dot: blue, white ring, pale circle. Line: `link` 6 px on navy 11 px. Round button 48, bottom right, 36 above the edge so Google's terms stay readable. **Keep clear:** bottom left 84 × 24 for Google's logo, bottom right 126 × 20 for its terms.
- Loading: the panel at once, "Riding?" keeps its room so nothing jumps.
- **Map for screen readers:** the distance line and the address say it all; the map itself is skipped (`aria-hidden`), the round button is not.

### C9. "I can't find the salon" (new) · `LostCard` in `src/screens/lost.tsx`
One component for C7, C8 and Home. Icon circle 48. Three small bars show sent, seen, answered. **Coming out / will call:** green edge and circle, title Poppins 1.125rem. The words are in one `role="status"`, so each change is read out once. The button is off from the tap until the server answers, with the spinner. From the notification: scroll to this card and focus it.

### C10. Rate your visit · `ratings/RateVisit.tsx` · `src/screens/rest.tsx`
Price box: `fieldset`, background `bg`, border `line`, padding 14; `Chip`s that can be taken off. The three answers share one row (1 : 1 : 2.1), so choosing one never moves the others. The word for the stars is centred under them. **Only the rating card is new:** the drawing leaves out the services, "Book again" and the "Something wrong with this visit?" card, which stay as today; `CallUs` at the end goes.

### C11. Contact · `CodeStep`, `RecoverStep`, `EmailStep`, `ErrorBoundary`, `UpdateWebView`, `AppUpdate`, `legal/Contact.tsx`
Code step: `CallUs` becomes "Contact us". Make "Wrong number? Change it" 44 high too (20 today). Crash and update screens: number 1.25rem and email as selectable text. Contact: rows with "Copy" (48 high), which says "Copied" for 3 seconds. Grievance paragraph as today, without links to call or write.

### C12. Help and removals
Pictures 01 to 07. `HowToList`: "Call us" becomes "Tell us in a chat". `PinMap` in Google's map, same height (224), same pin.

## 5. Words
- **`words/en.json` is final English, ready for the app.** Each top name is a file in `src/i18n/en/`. New files: `list`, `page`, `report`, `way`, `lost`. Add to today's: `look`, `barber`, `ratings`, `legal`, `help`. No key clashes with today's.
- `words/te.json`, `words/hi.json`: **Riya's drafts for C1, C3, C5, C8, C9.** Lakshmi owns the final ones, and Marathi, Tamil and Kannada. `ui.help` and all words already in the app are used as they are.
- "Known for:" in the list ends with a colon, on the page it doesn't. `barber.nextDay`, `barber.showAny` stay today's words.
- Pooja checks: `way.consent`, `ratings.paidWho`, `report.*`, `legal.*`.
- Go with this round: every sentence with "{km} km" in `salon`, `look`, `city`; `look.level`, `level.json`, `featured.json`, `auth.agreeAds`, `bookings.shareLocation`, `copyLocation`, `locationText`.
