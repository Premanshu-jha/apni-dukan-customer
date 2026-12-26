# Changes to the design direction, 2: the customer screens after review (26 Dec 2026)

From Kabir (behaviour, K) and Zoya (brand, Z), joined and decided by Claude. Wins over the direction, over the first drawings and over changes-1 where they differ. Mocks: /home/claude/zoya-review/1-home-card.png, 2-salon-first-view.png, 3-booking-ticket.png (rough: ignore the stray "·", the low dot and the hard-cut title).

## Where the two differed, decided
- **C1 card:** Zoya's wide photo, Kabir's facts. Photo full card width x 132, crop 50% 30%, bottom fade. On it, bottom left, a pill: "● Next free: 5:00 PM", or "Filling fast · Next free: 5:45 PM" (yellow), "Full today · Next free: Tomorrow 10:00 AM", "Closed · Opens 6:00 PM". Under it: name + rating at the right; "0.4 km · Yapral · Unisex"; one price line, "Haircut ₹250 · Facial ₹900" with the price group (drop the second price when it doesn't fit on one line). Brand line and offer badge stay when they exist. Off the card: "Known for", "+9 more", hours, street, shop number.
- **C3 first view:** photo 208 high with only "1 / 4" on it, no strip of small photos. Then name (22/700), rating · price group · kind, "Customers say: Clean (12) · On time (9)" on one line, "Open · till 9:00 PM · 0.4 km · Next free: 5:00 PM", then three equal 48 px buttons Directions, Share, Save (Zoya; not on the photo), "Women staff ›" if told, offers, **Services**. Goal: services start by about 470 px at 360 x 720 and two prices show without scrolling. Tighten spacing before dropping a fact.
- **C3 footer, nothing ticked:** Kabir's. Services off screen: one orange "See services and prices" that jumps there. On screen: only the text "Tick what you want, then pick a time." Never a grey dead button.
- **C7/C9:** Zoya's ticket is the booking card. In the last 30 minutes the ticket is compact (time, salon, "With Ravi", code in one row), and **directly under it** is the "I can't find the salon" block, in all its states, always in this one place and inside the first screen. After "coming out" etc. nothing jumps.

## Kabir's list, all accepted (K1 to K20)
1. See C1 card above. The two prices: the kind's most common service, then the first "Known for".
2. Service search or chip: the searched service and its price come first.
3. Offer words: "Haircut ₹120 today, 2:00 PM to 5:00 PM". Hide it when no free time is left inside those hours.
4. None in the city: "Ask us to add a salon" stands directly under "No salon in Karimnagar yet. The nearest ones:".
5. C3 order after Services: The salon says, Who works here, Our work, hours, address. The offer-messages switch goes below Services.
6. Long price lists: the first 6 services, "Known for" first, then "See all 33 services".
7. See C3 footer above.
8. Titles in the top bar: one line with "…" (Zoya); the full name stands below.
9. C5, no woman told: "The salon hasn't told us of a woman for Beard trim. Choose another service, or choose who you'd like." Nobody is chosen; where the times stand: "Choose who you'd like to see free times." "Anyone" shows no women's faces here.
10. C5, only one does it: no "Anyone" card; she stands alone, already chosen, "Woman" under her name.
11. C5, Lakshmi full with "Women staff" on: another free woman comes first: orange "See Fatima's times today", then "See Lakshmi's times on Mon 28 Dec", then "Show anyone's times" with "May be a man or a woman".
12. See C7/C9 above. C8: the same block directly under "Riding?", above the address; at "You're almost there", directly under the photo.
13. C7, C8, C9 and Home: "Copy number" beside "Copy address".
14. C9 words. Sent: "No answer by 4:52 PM? We'll show you what to do." Coming out / Will call: after 3 minutes "Nobody yet? Call the salon: +91 98480 12345" + "Copy number".
15. C2 and C4: a sheet puts the first focus on its title, not on the first choice.
16. C7, another day: "You're booked! See you on Mon 28 Dec, 5:00 PM." "Running late? Move it…" only on the day itself. "On the day" is redrawn at 2:00 PM with "Move to another time".
17. C8, under 50 m: "You're almost there. Look for this board." Without a photo: "You're almost there. Look for the salon's board."
18. C6: the error says "Try again" once. Sample data must agree with C5.
19. C11: "10 AM to 7 PM" under the number, on the crash screen too. "Can't sign in?…" only when signed out; "Signed in?…" with the chat link only when signed in.
20. C12: the agree screen uses the new date and Pooja's points as placeholders. Saved salons uses the new card. "Closed now" is never green.
Also: "It counts as missed" is said once, in the no-answer card, when true; every waiting or answered state says only "Your time is kept until 5:10 PM."

## Zoya's list, accepted (Z)
- **Home top:** no "What do you need today?" and no place box: one 44 px line under the greeting: pin, place, "Change" ("Find me again" is inside Change). Services as 40 px cream circles with 13 px labels. Search hint: "Salon or service".
- **No photo:** 96 px band, gradient #1c63c4 to #15305f, the salon's initials in Poppins 48/700. No typed symbols (✂ ⌖): SVGs only; check the empty box before "Drag the pin" in C12.
- **Sunlight:** border #5a7bb5 on everything tappable; #5a7bb5 at 60% on salon cards.
- **Time slots:** start 16/600, end 12 px, slot 52 px high.
- **Ticket:** gradient 165° #1c63c4, #15305f 62%, #0f2752; time 28/700, code 52/700 (smaller in the compact one), dashed line with notches; on the blue top only #ffffff or #eef3ff. The same look on Home's "Your booking". Status pill only for Cancelled, Missed, Done.
- **Telugu:** 15 px and weight 500 on chips, pills and tabs; no Telugu or Hindi under 13 px; 16 px free space above the footer.
- **Nice-to-haves taken:** Google's map in its dark style (Tanvi confirms it is allowed and free of extra cost); "Clear all" as a text link; a grab bar on sheets; C10 shows the rest only after a star is tapped; a proper "You're booked!" moment with a 48 px green tick; logo on the crash screen; "Showing all price groups" instead of "Found in All"; "Turn on" orange when location is off; + and − stay on the address map.

## For others
- **Backend:** the card's photo copy is about 640 px wide; the card needs the searched service first, the second price, area name, next free time, and whether an offer still has a free time inside its hours.
- **Pooja:** a salon whose owner hasn't yet agreed to show a number takes no online bookings until he has. Confirm.
- **Partner screens:** the same borders, no-photo band, sheet focus, Telugu sizes and SVG rule.
