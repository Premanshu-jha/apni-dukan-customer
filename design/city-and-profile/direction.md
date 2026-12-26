# Design direction for this round

Kabir, lead of product design, 26 Dec 2026. For Riya (screens), the developers (build), Lakshmi (five languages) and Padma (owner's screens, checks after me).

**Source:** `/home/claude/plan-final-2026-12-26.md`. If this file and the plan disagree, the plan wins; tell me. Law: `play-legal-2026-12-26.md` part 2. Speed: `plan-fast-city-list.md`. Directions: `plan-in-app-directions.md`.
**Code read:** customer `cdaa0b10`, partner `191627f5`, backend `b46b998e`, websites `36792b03`, admin `83edfa48`.
**Marks:** [NEW] = not in the code. [CHANGED] = exists, file named. "Settled" = the plan left it open and I chose; all are listed in part 10.

## Contents
1. Rules for every screen · 2. Behaviour table · 3. Customer app (C1–C12) · 4. Partner app (P1–P13) · 5. Admin website (A1–A5) · 6. Web page (W1) · 7. What is removed · 8. What the backend gives · 9. The words · 10. What I settled · 11. Checks before anyone sees it

---

# 1. Rules for every screen

1. **One job, one orange button.** The next thing a person wants is the biggest thing on the screen.
2. **Use today's parts:** `Page`, `Card`, `Button`, `Sheet`, `Chip`, `Banner`, `Switch`, `EmptyState`, `ErrorState`, `Loading` (`components/ui.tsx`), `ServiceRow`, `LineIcon`. Dark background, today's colours. No new style.
3. **Two voices, never mixed:** "The salon says" and "Customers say".
4. **Empty parts are not shown** to customers. No "not added yet".
5. **Price group is about price only.** No gold, crown, star or "best" beside it. All groups look the same.
6. **Nothing opens another app** in the customer app, except the phone's Share menu, the two Google links on the legal pages, and Google's own logo on its map (Google requires it).
7. **Touch areas 48 px.** Works at 360 px wide with text at 130%. A label may wrap to two lines; it is never cut.
8. **Back** is always the arrow and the phone's Back button, and both do the same.

**States every screen has, unless its own section says otherwise**

| State | What shows |
|---|---|
| Loading | Grey shapes the size of the real thing, so nothing jumps. Never a blank screen |
| Error, nothing to show yet | `ErrorState` with "Try again" |
| Error, something already on screen | Keep it; one line says it may be out of date |
| Offline | Keep what is there: "You're offline. This may be out of date." Buttons that need internet say so when tapped, and nothing typed is lost |
| First time | At most one `Hint`, once for each account |

---

# 2. Behaviour table for the new parts

| | Missed it | See it again | Share | Trust | Annoyance to avoid | Little content | A lot of content |
|---|---|---|---|---|---|---|---|
| **City list and tabs** | Always on Home, same order | Back returns to the same card and tab | Share from a salon's page | "Nearest first. No salon can pay to move up." | Tabs that move by themselves without saying so | Under about 10 salons: one list, no tabs | Next 30 load before the end; no page numbers |
| **Profile on the salon page** | It never disappears | Heart saves the salon | One Share button | "The salon says" label | Long text; anything that pops up | Parts vanish; photos, prices and hours still make a full page | Services stay above the long parts; "See all" for photos and people |
| **Women staff** | Shown on the page and when booking | Filter stays on until taken off | Goes with the salon's link (no name) | She agreed; hidden after one credible complaint | Being given a man silently | Blank means "not told" | Women first in the row of people |
| **Directions** | On the booking, Home and the salon page | Open it as often as needed | Copy address | Says once that Google draws the route | Asking for location again and again | No location: the salon and its address only | One route only, no choices |
| **"I can't find the salon"** | Button stays until the kept time ends | The answer stays on the booking | No | "Seen", and the time kept | Sending twice by nervous taps | No answer: landmark, number, copy, move | First answer counts; later ones are ignored |
| **"Did you pay more?"** | Open with the rating for 14 days | "Change rating" shows it again | No | Says who sees it | Asking twice; blocking Send | Skipped if there is no fixed price | One question only |
| **Owner's profile** | Stays in the Salon tab | Change any time | QR and link | "See it as a customer" | Scores, "60% complete", reminders | A page with nothing added is fine | 12 photos, 3 services: fixed limits |
| **QR code** | Stays in "Share your salon" | Show, save or print any time | WhatsApp, print | "Not for payment" | Printing costs | Before approval: when it will be ready | One code for each branch, with the area on it |

---

# 3. Customer app

## C1. Home, salon list [CHANGED]
`home/Home.tsx`, `salon/SalonList.tsx`, `salon/SalonSearchBox.tsx`. **Job: find a salon to open.**

**In order**
1. As today: greeting, next booking, place bar. They step aside while searching, as today.
2. Search box and Filter button. Then the service chips.
3. **Price tabs** (new): `All` · `₹ Pocket-friendly` · `₹₹ Mid-range` · `₹₹₹ Higher-priced`. One row, slides sideways if it doesn't fit. "All" is open first. A tab with no salon isn't there.
4. One line. In All: "Nearest first. No salon can pay to move up." In a price tab: "Shows usual prices, not quality."
5. The cards. The next 30 load when 10 cards are left. No button in normal use.

**The card** (today's, same height): photo, name, rating; area; busy label; offer badge; **"Known for: Beard trim, Facial"** if the owner told us; two services with prices; price group · men's/women's; distance · open or closed. A brand adds one small line: "Brand name · 12 branches". The ad above the list is gone.
If the "Known for" services are also the priced ones, show them once, with prices.

**Taps:** card → C3. Tab → cards of that group already on the phone show at once, then the rest. Open tab again → top of the list. Filter → C2.
**Back:** if words, a tab or a filter are on, the first Back clears them; the next leaves the app (settled).

**When the tab moves by itself**

| Where they are | What is found | What happens | Words |
|---|---|---|---|
| All | Anything | Stays | none |
| A price tab | Something in this tab only | Stays | none |
| A price tab, typing a **name** | Also in other groups | Moves to All | "Found in All" |
| A price tab | Only in one other group | Moves there | "Found in ₹₹₹ Higher-priced" |
| A price tab | Only elsewhere, in several groups or without a group | Moves to All | "Found in All" |
| Any | Nothing in the city | Stays | "No salon named 'Raju' in Hyderabad" + "Ask us to add this salon" |
| Search cleared | | Back to the tab they were on | none |

- The line stands above the first card and is read out. It goes when they type again or tap a tab.
- A **name** search ignores filters: "Filters are off while you search by name." They come back when the search is cleared.
- A **service** (a chip, or a word on our service list) keeps the filters, covers the whole city, and stays in the tab if anything matches there (settled).
- "Spa" is both: treat it as a service; salons with it in their name show too, in distance order.
- Move only after today's typing pause (`SEARCH_DEBOUNCE_MS`), never in the middle of a word.

**States**

| State | What shows |
|---|---|
| Loading | Grey cards; tabs come with the first answer |
| Fewer than about 10 salons, or one group only | No tabs. "All 3 salons on Clozest in Hyderabad so far"; "Ask us to add a salon" at the end |
| None in the city | "No salon in Karimnagar yet. The nearest ones:", cards, "Ask us to add a salon" |
| City not known | "The nearest salons:" |
| Service found nowhere | "No salon in Hyderabad offers 'Keratin' yet." + "Clear search" |
| No location | Today's `LocationGate` |
| End of the list | "That's every salon on Clozest in Hyderabad." |
| Next page fails | Cards stay: "Couldn't load more." + "Try again" |
| Offline | Cards stay, with the time they were read |
| Away over 5 minutes | "Refresh" at the top; nothing moves by itself |
| First time | One hint: "Tap a salon to see its photos, prices and free times." |

**What people will try**

| They try | What happens |
|---|---|
| Scroll far, open a salon, come back | Same card, same tab |
| Tap ₹₹₹ expecting "best" | The line says prices, not quality |
| Spell a name wrong | Found, by today's rule for slips |
| Open a salon 15 km away | The distance is on the card and again before booking (C6) |
| Ask why this salon is first | The "Nearest first" line |
| Walk about while scrolling | The list keeps its starting point; a new one starts after about 200 m |

## C2. Filter [CHANGED]
`salon/FilterSheet.tsx`. **Job: leave out what doesn't suit me.**
**In order:** "Kind of salon" chips (as today) → **"Women staff"** chip, with "A woman can serve you. Told by the salon." → "Show 12 salons" (above 100: "Show 100+ salons") → "Clear all". The "Level" part goes: the tabs do that.
**Taps:** a chip turns on or off; "Show" applies. **Back** or outside: closes, changes nothing. Chosen filters stay as chips under the search box (`FilterChips`), one tap to remove.
**Nothing in this tab:** "No salons here with: Women staff." + "See 4 in All" + "Clear filters". **Nothing in the city:** "No salon in Hyderabad has told us this yet." + "Clear filters".
**Loading, failed, offline:** the button says "Show salons" without a number, as today. **First time:** nothing.
**They try:** two kinds together → either counts; "Women staff" narrows both.

## C3. Salon page [CHANGED]
`salon/SalonPage.tsx`, `SalonGallery.tsx`, `AboutSalon.tsx`. **Job: decide, then pick services.**

**In order**
1. Photos (as today). Heart, and **Share** beside it.
2. Name if long. Rating · price group · men's/women's. Brand line.
3. **Customers say:** Clean (12), On time (9). From 5 ratings, as today.
4. **The salon says:** its line; "Known for" (up to 3, with service pictures); "Good to know" as small chips with words.
5. Open or closed now · distance · **Get directions**.
6. Offers, reward, message switch (as today).
7. **Services and prices** (as today), with the footer "Pick a time".
8. **Who works here** [new here]: faces, name, "Best at", "Woman" if told. From 7 people "See all", as `BarberPicker`.
9. **Our work** [new]: small squares, 3 across, 6 at first, then "See all 12 photos". Each with its service name.
10. Opening hours.
11. **Address and phone:** full address, landmark, the salon's number as text, "Copy address", "Copy number". No call button.
12. "Questions or a complaint about this salon?" → **"Tell us in a chat"** and "Contact". Then the list-order line and the registration line (as today).

**Taps**
- Photo → today's large viewer. A work photo's viewer adds **"Something wrong with this photo?"** → C4.
- "Known for" service → jumps to it in Services and ticks it.
- A person → small sheet: photo, name, "Best at", **"Book with Ravi"** → Services, with him chosen.
- Share → the phone's menu: "{salon} on Clozest. See its prices and free times: {link}". Always the clozest.in link.
- "Women staff" → "A woman can serve you. Told by the salon." + "Is this wrong? Tell us" (chat).
- Price group → "From this salon's usual prices. It doesn't show quality."

**Back:** the same card in the list; from a shared link, Home. A viewer or sheet closes first.
**States:** today's stay (paused, not taking bookings, gone, failed refresh, offline). **Little content:** parts 3, 4, 8 and 9 vanish; photos → services → hours → address is a full page. **No photo:** today's scissors picture. **No rating:** "New". **Owner hasn't agreed to show a number:** no phone line. **First time:** today's `hint.salon`.

**What people will try**

| They try | What happens |
|---|---|
| Call the salon | The number is there to read or copy |
| Ask the family | Share; they see the same page without the app |
| "Is there a woman?" | Good to know, the faces, and again at booking |
| Judge by one photo | Swipe: 3 or more photos |
| Find the price fast | "Known for" jumps to it; Services come before the long parts |

## C4. Something wrong with this photo [NEW, a sheet]
**Job: report one photo in two taps.** Signed-in people only (everyone in the app is).
**In order:** the photo, small → "What's wrong?" → `This is me` · `It shows nudity or a faked picture` · `Someone in it is under 18` · `This isn't the salon's work` · `Something else` → "Send".

| Choice | What happens to the photo | Words |
|---|---|---|
| This is me | Hidden at once, only that photo | "Thank you. We've hidden this photo. Our team will look within one working day." |
| Nudity or faked | Always hidden at once | same |
| Under 18 | Hidden at once (settled) | same |
| The others | Stays until our team looks | "Thank you. Our team will look at it." |
| "This is me" after an earlier false report, or a photo our team already put back | Stays until our team looks | "Thank you. Our team will look at it." |

**Back:** closes, sends nothing. **Offline or failed:** the choice stays; "Not sent. Try again."
**They try:** reporting twice → "You already told us. We're looking at it." Without the app → the email on the website and in the policy.

## C5. Pick a time: who will serve you [CHANGED]
`salon/BookTime.tsx`, `BarberPicker.tsx`. **Job: a time, with the right person.**
- A woman who agreed is marked **"Woman"** under her name, and shown even if she is the only one for that service (today one person means no choice is shown).
- **Came with "Women staff" on:** women stand first, the first one free that day is chosen, and "Anyone" says "May be a man or a woman" (settled).
- **No woman does the service:** "No woman here does Beard trim. Choose another service, or anyone."
- **No time that day** (today's words): "No free time with Lakshmi on this day" → "See Lakshmi's times on Monday" / "See anyone's times".
- **Salon changes the person later:** today's `BarberChanged` (keep, move, cancel free). For a chosen woman the owner asks first: P8.
**Back:** the salon page, services still ticked. Other states and tries as today.

## C6. Confirm booking [CHANGED, small]
`salon/ConfirmBooking.tsx`. **Job: check, then book.** Under the salon's name: **full address, number as text, distance** ("4.2 km away"). From 5 km the distance stands out: "This salon is 15 km away." No extra step (5 km settled). In errors, "Call us" becomes "Tell us in a chat". Everything else, Back included, as today.

## C7. Your booking [CHANGED]
`bookings/BookingDetail.tsx`, `home/YourBooking.tsx`. **Job: get there and be served.**
**In order:** note or banner → salon, time, person → start code and "kept until" → **the way: address, landmark, Get directions, number as text, Copy address** → **"I can't find the salon"** (C9) → services and total → the rest as today.
**Taps:** Get directions → C8. Move and Cancel as today.
**Gone:** the Call button after the kept time, "Share location", "Copy location", and "Call us" at the end (now "Tell us in a chat").
**On Home:** on the day, Get directions and Copy address; in the last 30 minutes also "I can't find the salon". On other days only Get directions.
**Back:** My bookings, as today. **States:** as today; offline keeps the code, address and number on screen.
**They try:** finding the place without internet → address, landmark and number are there. Showing it to an auto driver → tap the address: large text.

## C8. Directions [NEW]
Replaces the Google link in `bookings/Directions.tsx`. Opens from C3, C7 and Home. **Job: reach the door.**

**In order**
1. Salon's name; "1.2 km · about 6 min by two-wheeler", or "400 m · about 5 min walking".
2. The map: salon pin, their dot, the route.
3. Bottom panel: address, landmark ("Opposite the water tank"), number as text, large **Copy address**. In the last 30 minutes before a visit, "I can't find the salon" too.
4. "Riding? Stop before you look at the map." Then Google's own notice.

**First tap ever**, a small sheet: "To show the way, your location and the salon's go to Google." → **Show the way** / "Only show the address". After "Only show the address", the screen keeps a "Show the way" button.
**Taps:** round location button → centres their dot. Pinch and drag. No tabs, no turn list, no voice. **Back:** where they came from.

| State | What shows |
|---|---|
| Loading | Bottom panel at once; grey map above |
| Said no to Google | No map at all: address, landmark, number, Copy address |
| Location off | Salon on the map and its address. "Turn on location to see the way." + "Turn on" |
| Rough location | Route, plus "Your location isn't exact." |
| Google fails, limit reached, offline | Address, "1.2 km, north-east", Copy address, "Try again". Never a blank box |
| Under about 50 m | "You're here. Look for the board." with the shop-front photo |
| No pin | Address only |

**They try:** driving with it → the "Riding?" line. Google Maps → Copy address, paste there. Leaving the route → the dot moves; over 200 m off, "Draw the way again" (one new request, settled).

## C9. "I can't find the salon" [NEW, inside C7 and C8]
**Job: get help at the door.** Shown from 30 minutes before the visit until the kept time ends (`heldUntil`, 10 minutes after the start).

| Step | What shows |
|---|---|
| Ready | Button "I can't find the salon". Under it: "We'll tell the salon. Your time is kept until 5:10 PM." |
| Sent | "Sent. Waiting for the salon." |
| Seen | "Seen by the salon." |
| Coming out | "**The salon is coming out.** Stay where you are." |
| Will call | "**The salon will call you.** Keep your phone near." |
| 3 minutes, no answer | "The salon hasn't answered yet." → landmark → number as text → Copy address → **Move to a later time** → "Send again" (once, settled) |
| Kept time over, protected | "The salon didn't answer, so this doesn't count as missed." + "Book another time" |
| Kept time over, not protected | "Your time is over, and this counts as missed. Something wrong? Tell us in a chat." |

- In the "no answer" step the server says which line is true: "If you can't make it, it won't count as missed." or "If you can't make it, it counts as missed."
- **Move to a later time** opens `MoveBooking` with later times only. Today's 1-hour rule needs this one exception, once for each booking (settled).
- **Offline:** "Not sent. Check your internet." + "Send again", with number and address. Never "Sent" before the server says so.
- **Back:** leaves; the message goes on. The answer stays on the booking and also comes as a notification.

**They try:** tapping many times → one message. Writing words → no box; the number is there. Arriving meanwhile → they show the code; "Start" ends all this. Cancelling instead → the cancel sheet says whether it counts.

## C10. Rate your visit [CHANGED]
`ratings/RateVisit.tsx`. **Job: rate in ten seconds.**
**In order:** stars → word → what went well → **price box** → comment → Send.
**Price box** (own border): "Your booking was ₹250. Did you pay more?" → `No` · `Yes` · `I added a service`. Under it: "Only Clozest sees this. If several people say so, we ask the salon, without names." Nothing is chosen beforehand, a second tap takes it off, and Send never waits for it. After "Yes": "Want to tell us more? Tell us in a chat."
**Not shown:** "from" prices, walk-in visits, visits not completed.
**After sending:** today's rating card; the price answer isn't repeated. "Change rating" shows it again. **Back, failed, closed:** as today.
**They try:** paid less → "No".

## C11. Contact, for people who can't sign in [CHANGED]
- `auth/PhoneStep.tsx`: a small "Contact" link at the bottom.
- `CodeStep`, `RecoverStep`, `EmailStep`: `CallUs` becomes the link **"Contact us"** → `/contact`; Back returns with the typed number kept.
- `ErrorBoundary`, `UpdateWebView`, `AppUpdate`: links may not work there, so number and email stand as text.
- `legal/Contact.tsx`: company name, address, website, customer care, grievance officer, email, phone. Plain text with "Copy". No call or WhatsApp button.

## C12. Help, You and the rest [CHANGED, removals]
- `help/Help.tsx`: chat card, then "Common questions", then a small "Contact" link. The Call, WhatsApp and Email tiles go.
- `chat/ChatScreen.tsx`: the call button goes.
- `HowToList`, `Profile.tsx`: "Call us" → "Tell us in a chat".
- `cards/CardViewer.tsx`: the outside link and Call go; Book and See the salon stay.
- `saved/SavedSalons.tsx`: price group in place of level.
- `places/EditPlace.tsx`, `components/PinMap.tsx`: Google's map in place of OpenStreetMap, same look and use.
- `auth/AgreeStep.tsx`: the ads line goes; one new policy date for everything (Pooja's words).

---

# 4. Partner app

For the owner, unless said. Helpers and barbers keep today's rights. Padma checks this part.

## P1. Start and "Before you start": parlours run from home [CHANGED]
`shop/Start.tsx`, `shop/RegisterReady.tsx`. **Job: nobody fills in a form and is then refused.**
Under "Register my salon", one line that is a button: "Parlours run from home can't join yet. Tap here and we'll tell you when you can." The same line stands on "Before you start", above "I'm at my salon".
**Tap** → sheet "Tell me when I can join": "We'll send a notification to this phone number's account: +91 ..." → **Tell me** → "Done. We'll tell you here." Tapping again later: "You're on the list." + "Take me off".
**Back:** closes the sheet. **Failed, offline:** "Not saved. Try again."
**They try:** registering anyway from a shop → fine. Asking when → "We don't know the date yet."

## P2. Kind of salon [CHANGED]
`shop/SalonKind.tsx`. **Job: say what the salon is.** The whole "Which one is most like yours?" part (level) goes.
**In order:** kind → how many work there → **"Is your salon part of a brand with other branches?"** `No` · `Yes` → on Yes, today's brand sheet (brand's name, branch, "our team checks it") → Save and continue → photos.
**Back:** step 1, or the review when opened from there. States as today. The button waits until all three are answered.
**They try:** looking for "Premium" → a line: "Your price group comes from your own prices. You'll see it before you send."

## P3. Salon details: the number customers can call [CHANGED]
`shop/Register.tsx` (`RegisterDetails`), also from Setup. **Job: choose the public number.**
After the owner's name: "**Which number can customers call?** Everyone can see it on your salon's page, before booking. It can be different from the one you sign in with."
Two choices: `+91 98480 12345 (the one you sign in with)` · `Another number` → a field, then an SMS code sent there once. Nothing is chosen beforehand.
**States:** wrong code, too many codes, offline: today's code words. Changed later in Setup → live after the code; the old number shows until then.
**Existing owners:** first `auth/AgreeStep.tsx` with the new policy (its number point changes), then a card on Today, "Which number can customers call?", until answered. The number shows only after both.
**They try:** leaving it empty → "Customers need a number to call." A landline → allowed; it can't get an SMS, so our team calls it (settled).

## P4. Check and send: the price group [CHANGED]
`shop/Register.tsx` (`SalonReview`). **Job: see everything once, then send.**
The "Level" row becomes:
- "**Price group: ₹₹ Mid-range.** Worked out from your prices. Customers see it." + "How?" + "**Is this wrong? Tell us**".
- No group: "**No price group yet.** Add Haircut or Beard trim and customers can find you by price too." (names the services that count for this kind). Sending still works.
- Bridal specialist: "Customers find you by searching Bridal."
Also a row "Number customers can call".
**"How?"** → sheet: her services that count, each with its price and range ("Facial ₹900: up to ₹999 is ₹ Pocket-friendly"), then "We take the middle one. Offers don't count. Nobody can pay to change it."
**"Tell us"** → sheet: "What's wrong?" → `A price is typed wrong` (goes to Services) · `My prices are right, the group isn't` (one box, sent to our team) → "Sent. You can still send your salon."
**Back and other states:** as today.

## P5. Waiting, and the day it is approved [CHANGED]
`shop/Home.tsx` (`SalonBeingChecked`), `guide/SetupChecklist.tsx`, `guide/setupSteps.ts`.
- **While waiting**, under "Meanwhile": **"Tell customers about your salon"** → P6 (first), then "Add your staff" as today. "Your QR code is ready the day you're approved."
- **On approval**, one card on Today: "**{salon} is on Clozest.** Your QR code is ready." → **Show my QR** → P11 / "Later". It goes after either tap; the QR stays in "Share your salon".
- The checklist gets two good-to-do steps: "Tell customers about your salon" and "Show your QR code" (today's share step, new words). Both can be skipped.

## P6. Your salon's page [NEW] (`/setup/page`, first row in `setup/SetupHub.tsx`)
**Job: choose what to add, and see it as a customer.**
**In order**
1. "Tell customers about your salon. Add what you like, any time."
2. **See it as a customer** (button).
3. Rows, each with what is there now: What we stand for · Known for · Good to know · Our work (photos) · How to find us (landmark).
4. "From your setup": photos, services and prices, staff, hours, price group, number. Links to today's screens.

A row with nothing says only "Add". No count, no percent, no red mark.
**Taps:** row → P7a–P7e, each with one Save, which comes back here with "Saved. Customers see it now." (before approval: "Saved. Customers see it once you're approved.").
**See it as a customer** → the page exactly as in the app, with a bar "This is what customers see" and Close. Buttons on it do nothing and say so.
**Back:** where it was opened from. **Loading, error, offline:** the shared ones. **First time:** "Three taps are enough to start: Known for."
**They try:** asking if it moves them up → a line at the end: "This never changes your place in the list."

### P7a. What we stand for [NEW]
Pick one ready line (shown in every language), or "Write my own" (up to 80 letters). Only one is used.
Ready lines: "We listen first, then we start." · "We tell you the price before we begin." · "We keep to your time." · "We are patient with children." · "Simple looks, done neatly." · "We love weddings and functions." · "New to the area? You're welcome here."
Own words: "Shown as you type it, in your language." No phone number, link or price (today's own-line check, `setup/OwnLine.tsx`), then today's words check. While checking: "We're checking your words. It takes a moment." Refused: the reason, and the old line stays. "Take it off" removes it.

### P7b. Known for [NEW]
Her own services that are on, as picture tiles (as `BestAt` in `setup/StaffDetail.tsx`). "Tap up to 3." The 4th tap: "Take one off first." A service switched off drops out by itself. No services yet → "Add your services first" + button.

### P7c. Good to know [NEW]
Switches, only those that fit the kind: **Women staff** · Women only · Separate room for women · AC · Parking · Children welcome · No steps at the door. (Women only isn't offered to a men's salon.) "Tap only what is true. If a customer tells us it isn't, we ask you."
**Women staff on** → sheet: "Who is it?" → her staff as faces, one or more → tick "**She said yes to customers seeing this**" → Save. Without the tick it can't be saved.
- If she is switched off or removed, the claim drops by itself: "Women staff is off now, because Lakshmi is off."
- **Hidden after a complaint:** the row says "**Hidden while we check.** A customer told us no woman could serve her." → "Reply" (one box) → "Sent. We'll answer you here."

### P7d. Our work [NEW]
Up to 12 photos in a grid, each with its service. "Add a photo" → `Take a photo` · `Choose from this phone` → photo → "Which service is this?" (tap one, needed) → tick "**My own work. The person is 18 or older and agreed to this photo on Clozest.**" → Send.
Tip at the camera: "Hair, hands or the back of the head work well. A face only if she agreed. Nobody under 18."

| Photo's state | Words |
|---|---|
| Going up | "Sending 1 of 3" (keeps going if she leaves, as `photoOutbox`) |
| Being checked | "Checking" |
| On | service name |
| Not used | The reason: "This looks copied." "We can't tell whose work this is." "Someone looks under 18." "This looks made with AI." + "Reply" |
| Hidden | "**Hidden.** A customer says this is a photo of her. We'll look within one working day." + "Reply" + "Remove it" |
| Back again | "Back on your page. We looked, and it's fine." |

**Taps:** a photo → large, "Change service", "Show first", "Remove". We never say who reported it.
**Full:** "12 photos is the most. Remove one to add another." **Offline:** kept on the phone, sent later.

### P7e. How to find us [NEW]
One box, up to 60 letters: "What is near your door?" Example under it: "Opposite the water tank, above the medical shop." Shown with directions. No phone number or link.

## P8. A customer can't find the salon [NEW], and giving a woman's booking away [CHANGED]
`day/Today.tsx`, `day/AppointmentSheet.tsx`, `notifications/Inbox.tsx`.
**Notification** (sound, on the owner's, helpers' and that barber's phones): "**Ravi can't find your salon.** 5:00 PM, Haircut. Tap to answer."
**Tap → Today, a card at the top** (also there when the app is simply open): "Ravi can't find your salon. The time is kept until 5:10 PM." → **Coming out** · **I'll call Ravi** · small: "See booking".
- "Seen" is sent when this card is really on the screen.
- **I'll call Ravi** (owners and helpers): answers, and opens the phone with the number. A barber sees only "Coming out" (he has no number, as today).
- **First answer wins.** Others see "Suresh is going out." and the buttons go.
- After an answer: "Ravi knows." The card goes when the visit starts or the kept time ends.
- **Nobody answered:** "Ravi wrote at 4:58 PM and nobody answered." with "Call Ravi". If it doesn't count as missed: "We didn't count this as missed for Ravi."
- Marking the no-show works as today, at today's time.
- **Offline:** "Not sent. Try again, or call Ravi." The number is on the booking.
- Two customers at once → two cards, oldest first.

**Give to someone else, when the customer chose a woman:** other women who agreed are listed first. A man is under "Ask her first": tap → "{customer} chose a woman. Ask before you change it." → **Call {customer}** → tick "I asked, and the answer was yes" → Give to Ravi. The customer then gets today's notice, with free cancel.

## P9. Services and prices [CHANGED]
`setup/Services.tsx`, `setup/PriceRight.tsx`, `shop/RegisterServices.tsx`. **Job: right prices.**
- A line on top: "Price group: ₹₹ Mid-range · How?" (P4's sheet).
- After a save that would move the group: "Keep these prices and you move to ₹₹₹ Higher-priced on 25 January. Customers see your new prices now." In the first 7 days after approval it moves at once: "Your price group is now ₹₹₹ Higher-priced." On the day it moves, a notification.
- Prices put back before that day: "Your price group stays ₹₹ Mid-range."
- **"Is this price right?"** (today only below half) also asks for a big jump up and for an odd first price: "Haircut ₹1,500. Is this price right?" → "Yes, ₹1,500" / "Change it".
- Service list gets "Bridal trial", "Body massage, 60 minutes" and "Eyebrow threading". Adding Bridal trial shows: "Customers book a trial to talk about their date. You can call them after they book. For a wedding day, block the time with a Break, up to 90 days ahead." + "Add a break" → `day/TimeOff.tsx` (unchanged).

## P10. Message cards [CHANGED, removals]
`cards/*`. "To new people nearby" goes: slot, ad designs, counts, trial words. The link row, `LinkSheet.tsx` and "Show my number" go (the number is always on the page). Next visit and birthday cards stay. Row's words: "Cards for your customers".
An owner with an ad or a link gets one line, once: "We removed ads and outside links for every salon. Your cards still go out."

## P11. Share your salon and QR [CHANGED]
`share/SharePage.tsx`, `share/poster.ts`. **Job: get the code in front of a customer.**
**In order**
1. **Show my QR** (main button) → full screen, white, brightest: salon's name, **area or branch**, the code, "See our prices and free times", "**Not for payment**". Close with X or Back.
2. Send on WhatsApp · Share · Copy link (as today).
3. Poster (as today: save, share, print), black and white. New words: "See our prices and free times. Book in the Android app." · "Not for payment" · area or branch under the name. "Pay at the salon" goes.
4. "Put it on the mirror or by the waiting chairs, not beside your payment QR."
5. "**iPhone customers** can see your prices and free times, but can't book yet."
6. **Put your link on Google** → P12.

**Not approved yet, suspended, hidden, paused:** as today, plus "Your QR code is ready the day you're approved."
**Old posters** keep working: same link.
**They try:** scanning with a payment app → it isn't a payment code; the poster says so. Two branches → each code has its own area on it.

## P12. Put your link on Google [NEW, one page]
**Job: free customers from Google.** Four short steps with "Copy link" on top: open your business on Google → Edit profile → Bookings or Website → paste, save. "No Google profile yet?" → today's `GoogleListingCard` steps. Tanvi checks Google's own words before it is drawn.

## P13. Contact, plans, ratings [CHANGED]
- `components/ContactUs.tsx`: signed in → "Write to us" (chat). Signed out, or the app is broken → "Contact us" (page) or the number as text. Applies to `auth/CodeStep`, `SignUpWayOut`, `AgreeStep`, `shop/Home`, `day/Today`, `help/NeedHelp`, `pro/ProHelp`, `ErrorBoundary`, `UpdateWebView` (settled: his "not in apps" covers both apps). **Pro's "Call me back" stays.** Calling a customer stays.
- `legal/Contact.tsx`: as C11.
- `subscription/plans.ts`, `ChangePlanPage.tsx`, `plans.json`: Featured nearby goes from Pro and the trial. Pro: insights, loyalty, priority support.
- `ratings/Ratings.tsx`: a chat link under a comment: "Is this comment not right? Tell us in a chat."
- Price question from our team, as a normal chat message: "Some customers told us they paid more than the price shown. Is there a reason?" Never how many, who or when.

---

# 5. Admin website

English only, today's look. **A number on "More" says what waits.** All decisions are written into the salon's Timeline with who and when.

## A1. Salon checks [NEW] `/salon-checks`, a row on `more/More.tsx`
**Job: clear what waits, oldest first, most urgent on top.** Tabs, like `cards/SalonCards.tsx`: **Photos · Women staff · Prices · Price group**. Each tab shows its count.

| Tab | Each item shows | Buttons |
|---|---|---|
| **Photos** (work photos) | Photo, service, salon, why it is here, the reporter's words, the owner's reply, how long left. Order: nudity or faked (2 hours) → under 18 → "This is me" (1 working day) → copied (7 days) → the check couldn't decide | "Put it back" · "Take it off" · "Can't tell: keep it off" · "The report was false" |
| **Women staff** | Salon, who is ticked, the customer's words, the owner's reply | "Credible: hide it" · "It's true: show it again" · "Take it off" · "Ask the owner" (chat) |
| **Prices** | Salon, "4 of 22 said they paid more, last 30 days", bookings behind it, earlier answers | "Ask the owner" (opens the chat with the words of P13) · "It's explained" · "Look again in 30 days". No automatic penalty |
| **Price group** | "Tell us" notes and typing mistakes: her services, prices, ranges, group | "Fix this price" (owner is told) · "The group is right" (with a reason) |

- "Can't tell" leaves no mark against the salon. "The report was false" puts the photo back, protects it from being hidden that way again, and sends that person's next reports to us first.
- The reporter's name is for our team only. Never in words sent to the owner.
- A colleague decided meanwhile → "Someone else decided this." and the list reads again (today's pattern in `cards/Checks.tsx`).
**Back:** More. **Empty:** "Nothing to decide." **Error, loading:** today's.
**They try:** opening the salon → its name links to `ShopDetail`. Undoing → "Taken off" list for 30 days, as cards have.

## A2. Salon's page [CHANGED] `shops/ShopDetail.tsx`, `shops/LevelSection.tsx`
"Level" becomes "Price group" (read only: group, how it was worked out, next change and its date). The brand part stays. New: public number (and "landline: call it to confirm"), profile, work photos, women-staff ticks. A new sign-up from a home is sent back with the words of P1.
## A3. Salon cards [CHANGED] `cards/*`
Ads and outside links leave the lists and filters. Old ones can't be put back.
## A4. Parlours run from home [NEW, small] a row on More
Count and list: name, area if known, date, "Tell them all" (super admin, asks twice). Only used when Pooja clears it.
## A5. Old levels
`lib/labels.ts`, analytics and leads filters: old level names go, price groups come.

---

# 6. The salon's web page (built last)

## W1. clozest.in/salons/… [CHANGED] `customer/functions/_lib/render.js`
**Job: answer someone standing in the salon, on any phone, without the app.**

**In order**
1. Photo with name and area. **Open or closed now.** Rating.
2. **iPhone only:** "Booking works in the Android app for now. You can see prices and free times here."
3. **Services and prices.** Tap one → free times under it (as today).
4. **The salon says** (line, Known for, Good to know) and **Customers say**.
5. **Our work**, then photos from inside.
6. Hours. Address, landmark, number as text, "Get directions" (may open Google Maps here: it is the website).
7. **The app:** "Next time, book before you come." → Google Play. On Android the "Book" bar stays at the bottom, as today; on iPhone there is no bar.

**Never here:** staff names or faces, "Woman" beside a person, price question, who reported what. "Women staff" as a fact is fine. A home parlour has no page.
**Taps:** Share → the phone's menu. Photo → large. "Something wrong with this page?" → today's email line, which also covers photos.
**States:** as today (stale answer, no times, paused, gone, not approved: "This salon isn't on Clozest now"). Works without JavaScript, as today. The profile and number show only after the owner agreed to the new policy.
**They try:** booking on iPhone → line 2 has told them; the number is there. Finding the wait → tap a service, first free time. Choosing a language → as today.
**Other pages** (`index.html` a6, both privacy and terms, delete-account, partner plans): Pooja's list, part 2 section 7.

---

# 7. What is removed, and must not stay behind

| Removed | Where it hides |
|---|---|
| **Ads** | C: `features/featured/*`, `/featured` route, `Featured` in `SalonList`, `api` calls, `featured.json` ×6, `auth.agreeAds`, `salon` "Ads are separate", the "toServices" state from an ad. P: `NEW_PEOPLE` in `cards/*` and `api/cards.ts`, `cards.json`, `plans.json` `fFeatured…`, `auth.agreeAd`, `howto.otherSalonsA`. Admin: ad lists. Backend: `NearbyAds`, `SalonAds`, `SalonAdController`, stored ad views, hides and pictures |
| **Calling in the customer app** | `tel:` in `SalonPage`, `BookingDetail`, `CardViewer`, `AboutSalon`, `Contact`; `CallUs`, `CallButton`, `CALL_LINK` |
| **WhatsApp in the customer app** | `whatsAppLink`, Help tile, `CallUs`, the fallback in `Directions.tsx`, words in `howto`, `legal`, `auth`, `help` |
| **Share and copy location** | `Directions.tsx`, `bookings.shareLocation`, `copyLocation`, `locationText`; every `mapLink` used as a link |
| **Social links** | P: `LinkSheet`, `api` fields, words. C: `CardViewer`, the gallery's video tile in `SalonPage`. W: "watch" part. Backend: `SocialLink` on cards |
| **Level question** | `SalonKind.tsx` part 2, `level.json` ×6 in both apps, filter's Level part, `Pick your salon's level first.`, old enum values, admin labels |
| **"Within 2 km"** | `SALONS_RADIUS_KM` and every sentence with {km}: `look`, `salon`, `places`, `legal`, `city`, `home` |
| **OpenStreetMap** | `PinMap` in both apps, `VITE_MAP_TILES`, policy line |
| **"Pay at the salon" on the poster** | `share.posterPay` ×6 |

**How to prove it's gone:** a test that fails on these words and imports: `Featured`, `NEW_PEOPLE`, `tel:` and `wa.me` in the customer app, `SALONS_RADIUS_KM`, `NEIGHBOURHOOD`, `tile.openstreetmap`. **Two exceptions:** the plain text number on Contact, and the owner's "Call {customer}".
**An older app on a phone** must not break: old addresses and fields go on answering until those versions are gone (the backend lead decides how long).

---

# 8. What the backend gives each screen

Names are proposals; the backend lead may rename them, but every field must exist. All dates ISO, money in paise. "null" is always meant and said here.

## List: `GET /salons/list` (C1, C2) [NEW, Siddharth's design]
**Asks:** `lat, lng, q, qKind (NAME|SERVICE|null = server decides), group (null = All), categories[], womenStaff, cursor`.

| Field | Meaning |
|---|---|
| `salons[]` | as `SalonSummary` today, with changes below; 30 at most |
| `next` | cursor; null = end |
| `city` | name for the sentences; null = not known |
| `scope` | `CITY` · `NEAREST_NO_SALON_IN_CITY` · `NEAREST_CITY_UNKNOWN` |
| `cityTotal` | exact below 10, else null |
| `tabs[]` | groups to show, in order; **empty = show no tabs** (the server applies "about 10 salons, two groups") |
| `shownGroup` | the group these cards are of; null = All |
| `foundIn` | null = nothing moved; else `GROUP` or `ALL` with the group |
| `matchedBy` | `NAME` · `SERVICE` · null |
| `filtersIgnored` | true on a name search with filters on |
| `allCount` | with filters: how many in All (to 100), when this tab is empty |

**Card:** drop `farInCity`, `level`, `registered`. Add `priceGroup` (`POCKET`·`MID`·`HIGHER`·null), `brand {name, branches}|null`, `knownFor [{name, icon}]` (0–3), `photoSmallUrl` (240 px; null = use `photoUrl`). `GET /salons/count` takes the same filters and answers to 100.
The app keeps the tab the person was on; the server doesn't.

## Salon: `GET /salons/{id}` (C3, C6)
Drop `level`, `licensedUntil`, `mapLink` as a link. Add:

| Field | Meaning |
|---|---|
| `priceGroup`, `distanceMetres` | from the point sent; distance null without one |
| `publicPhone` | text; null until the owner agreed and chose |
| `landmark` | null = none |
| `shareUrl` | the clozest.in link |
| `says {readyLine: code|null, ownWords|null}` | one at most |
| `knownFor [{serviceId, name}]` | only services on offer |
| `goodToKnow []` | codes: `WOMEN_STAFF, WOMEN_ONLY, WOMEN_ROOM, AC, PARKING, CHILDREN, NO_STEPS`. Hidden or untold ones are absent |
| `people [{id, name, photoUrl, bestAt[], woman}]` | active staff; `woman` true only with her yes, never false-as-a-fact |
| `workPhotos [{id, url, smallUrl, serviceName}]` | only those that are on |

**Staff choice** (`/salons/{id}/barbers`, C5): add `woman`; send one person too when she is a woman who agreed (`choose` true); `freeThatDay` as today.
**Report a photo** (C4): `POST /salons/{id}/work-photos/{photoId}/reports {reason: ME|NUDITY_OR_FAKE|UNDER_18|NOT_THEIRS|OTHER}` → `{hidden: bool, already: bool}`.

## Booking: `GET /bookings/{id}` (C7–C10)
Add `publicPhone`, `landmark`, `salonLatitude`, `salonLongitude`, and:

| `cantFind` field | Meaning |
|---|---|
| `canSend`, `sendFrom`, `sendUntil` | when the button shows |
| `state` | `NONE · SENT · SEEN · COMING_OUT · WILL_CALL · NO_ANSWER · ENDED` |
| `sentAt, seenAt, answeredAt` | null until then |
| `canSendAgain` | once |
| `protected` | true: a miss won't count; decides which sentence shows |
| `canMoveLater` | true after no answer, until the kept time ends, once |

`POST /bookings/{id}/cant-find` (safe to repeat). The move call accepts a time less than 1 hour ahead only when `canMoveLater`. The cancel answer and `lateCancelFrom` follow `protected`. The server, not the phone, counts the 3 minutes. No strike when protected. The app asks every 10 seconds while this screen is open, besides the notification.

`priceQuestion {pricePaise}` or null (null for "from" prices, walk-ins, unfinished visits). `rating` takes `paidMore: NO|YES|ADDED_SERVICE|null`.

**Directions** (C8): `POST /directions {fromLat, fromLng, salonId}` → `{mode: WALK|TWO_WHEELER, metres, seconds, line, warnings[], straightMetres, bearing}`; errors `LIMIT`, `NO_ROUTE`, `UNAVAILABLE`. Points are not stored or logged. The person's yes to Google is kept with the account and a date.

## Partner app

| Screen | Read | Write |
|---|---|---|
| P1 | `homeParlourWaiting: bool` | put on / take off the list |
| P2 | `brand {asked, name, branch, linked}` | `partOfBrand: bool`, names |
| P3 | `publicPhone {number, sameAsSignIn, confirmed, landline}`, `needsAnswer` | choose, send code, confirm |
| P4, P9 | `priceGroup {now, counted [{serviceName, pricePaise, group, ranges}], next {group, on}|null, missing [serviceNames], bridalOnly, correctsUntil}` | "Tell us" note |
| P6, P7 | `page {readyLine, ownWords, ownWordsState, knownFor[], goodToKnow[], womenStaff {staffIds[], state: ON|HIDDEN|OFF, reason}, landmark}` + the version, as other setup calls | one call for each part |
| P7d | `workPhotos [{id, url, serviceId, state: CHECKING|ON|REFUSED|HIDDEN, reason, order, repliedAt}]`, `max: 12` | add, service, order, remove, reply |
| P8 | on the day: `cantFind [{bookingId, customerName, service, startsAt, keptUntil, state, answeredBy, canCall, countsAsMissed}]` | seen, answer `COMING_OUT|WILL_CALL` (409 with who answered first) |
| P8 | `askFirst: bool` on each person in "Give to" | `customerSaidYes: true` needed for those |
| P9 | `PRICE_LOOKS_ODD {why: DROP|JUMP|FIRST}` | `priceChecked: true`, as today's `PRICE_UNDER_HALF` |
| P11 | `shareUrl`, `areaOrBranch` | — |

**Notifications:** `SALON_CANT_FIND`, `SALON_PRICE_GROUP_MOVES`, `SALON_PRICE_GROUP_MOVED`, `SALON_WORK_PHOTO_HIDDEN`, `_BACK`, `_REFUSED`, `SALON_WOMEN_STAFF_HIDDEN`, `_BACK`, `HOME_PARLOURS_OPEN` (owners); `CANT_FIND_ANSWERED`, `CANT_FIND_NO_ANSWER` (customers). Each opens its screen.
**Admin:** lists for A1 with `dueBy`, reporter (team only), owner's reply, decisions; counts for More.
**Web page** (`SalonWebPageViews`): add `says, knownFor, goodToKnow, workPhotos, publicPhone, landmark, priceGroup`; drop `link` and `level`. No staff, as today.

---

# 9. The words, for Lakshmi

Rules: spoken words, short, no English legal words. {…} stays as it is. **Check first:** the three tab names on a 360 px phone. Every other new sentence stands in quotes in parts 3 to 6; Riya copies them into `src/i18n/en/*.json` first, and Lakshmi works from that file, so nothing is typed twice.

| Key idea | English | Note for the translator |
|---|---|---|
| Tab 1 | All | |
| Tab 2 | ₹ Pocket-friendly | Easy on the pocket. Not "cheap", not "low" |
| Tab 3 | ₹₹ Mid-range | In the middle. If long: only "Medium" |
| Tab 4 | ₹₹₹ Higher-priced | Costs more. Never "premium", "best" or "luxury" |
| Order | Nearest first. No salon can pay to move up. | |
| Not quality | Shows usual prices, not quality. | |
| Moved | Found in {group} | |
| City so far | All {count} salons on Clozest in {city} so far | one / many |
| Women staff | Women staff | Women work here. Not "for women only" |
| Its meaning | A woman can serve you. Told by the salon. | |
| Women only | Women only | Customers are women. Must differ clearly from the last one |
| Voices | The salon says / Customers say | The pair must sound different |
| Known for | Known for | What people come here for |
| Way there | Get directions | exists |
| To Google | To show the way, your location and the salon's go to Google. | Pooja checks each language |
| Riding | Riding? Stop before you look at the map. | An order, kindly |
| Lost | I can't find the salon | As a person would say it aloud |
| Coming | The salon is coming out. Stay where you are. | |
| Calling | The salon will call you. Keep your phone near. | |
| No answer | The salon hasn't answered yet. | |
| Won't count | If you can't make it, it won't count as missed. | Must not be mixed up with the next one |
| Will count | If you can't make it, it counts as missed. | |
| Paid | Your booking was {price}. Did you pay more? | Neutral, no blame |
| Who sees | Only Clozest sees this. If several people say so, we ask the salon, without names. | Pooja checks |
| Added | I added a service | |
| Photo | Something wrong with this photo? / This is me | "I am the person in it" |
| Owner: number | Which number can customers call? Everyone can see it on your salon's page, before booking. It can be different from the one you sign in with. | The plan's exact words |
| Owner: photo tick | My own work. The person is 18 or older and agreed to this photo on Clozest. | Pooja checks |
| Owner: her yes | She said yes to customers seeing this | |
| Owner: lost customer | {name} can't find your salon. | No "he" or "she": we don't know |
| Owner: buttons | Coming out / I'll call {name} | |
| Owner: QR | See our prices and free times. Book in the Android app. / Not for payment | Poster: short lines |
| Owner: home | Parlours run from home can't join yet. Tap here and we'll tell you when you can. | |

**Speak of the customer by name, never "he" or "his"**, in every language where that is possible. 

---

# 10. What I settled where the plan left it open

1. **"Move to a later time"** breaks today's 1-hour rule. One exception: after an unanswered message, until the kept time ends, once for each booking.
2. **The lost message** can be sent again once. After its one protected use in 90 days the button still works; the screen says honestly that a miss will count.
3. **A service search** stays in the open tab if anything matches; a name search looks everywhere and moves.
4. **Back on Home** first clears words, tab and filters.
5. **Women staff filter on:** the first free woman is chosen for them; "Anyone" says it may be a man.
6. **"Ask her first":** the owner calls and ticks that she said yes; the customer is still told and can cancel free.
7. **15 km:** the distance stands out from 5 km; no extra step.
8. **"Under 18" reports** also hide a photo at once. The plan names only nudity, faked pictures and "This is me".
9. **The brand question** moves into "Kind of salon", since the level question that held it goes.
10. **A landline** as public number is checked by a call from our team.
11. **The partner app** loses our own Call and WhatsApp buttons too. Pro's "Call me back" and calling a customer stay.
12. **Crash and update screens** show our number as text: links may not work there.
13. **Google's logo on the map** opens Google if tapped. Google requires it; it is an exception we can't remove.
14. **The Book bar on Android's web page** stays at the bottom, though the plan puts the app last: someone who found a free time wants it at once.
15. **Later messages** ("Still right?" every 3 months, "Open now") are not drawn now.

---

# 11. Checks before anyone sees it

1. Riya draws in this order: C1, C3, C9, C8, P6–P7, P8, the rest. Padma checks P1–P13 before drawing starts on them.
2. Each screen: 360 px, text 130%, all six languages, dark, offline, slow.
3. **Five walks**, each by someone who hasn't seen the design: a haircut today; a parlour with women staff; new in the city; lost at the door with no answer; an iPhone at the QR code. Then two owners: a one-chair barber, and a parlour owner with four staff.
4. The tab names shown to people without explanation: "What do you expect here?" If "₹₹₹" is heard as "best", change the word.
5. Pooja: C4, C8's sheet, C10's line, P3, P7d. Tanvi: C8, P12.
6. Nothing goes to Premanshu until all this has passed.

**Biggest risk: "I can't find the salon" without an answer.** It is the only new part that needs a busy barber to act within minutes. Test it with real phones on silent, screens off and weak signal, before the rest is polished. If owners miss it, the number and the landmark must carry the customer alone.
