# The map with a real key: what to test on a phone

Until this is done, Google's map is only proven against a stand-in (`e2e/fakeMap.ts`). About 20 minutes, one Android phone (a cheap one
is best), one other person if you can.

**Before (Google Cloud, only Premanshu):** billing in INR; "Maps JavaScript API" turned on; a key for the map: Websites
`https://app.clozest.in/*`, that one API only, a quota for each day. Put it in GitHub as the Actions **variable** `VITE_GOOGLE_MAPS_KEY` (it is
public by nature; never the server's route key). The backend has its own key and `DIRECTIONS` settings. Then CI's `android` job makes the test APK.

1. **It loads.** Open a salon, Directions, "Show the way". The map comes, dark, with your dot, the salon's pin and the line. *If the
   address comes instead with "Couldn't draw the way.", the key's website limit may not work inside the app: note it, take only that limit off,
   try again. Google says such limits are not reliable in apps like ours.*
1b. **A wrong key sends nothing.** In a test build with a made-up key: Directions shows the address, and the server's log has no `POST /directions`. The
   app waits for the map's `tilesloaded` before it asks. *Not proven: that Google never sends `tilesloaded` before it refuses a key.*
2. **Nothing is blocked.** With the phone on a computer, `chrome://inspect`, Console: no "Content Security Policy" line, no Google error
   (`RefererNotAllowedMapError`, `ApiNotActivatedMapError`, `BillingNotEnabledMapError`). A blocked host goes into `security-headers.ts`.
3. **Google's name and logo.** The logo (bottom left) and the terms (bottom right) are whole; our round button covers neither; "Google Maps" stands above the
   map. Tapping the logo is the one thing that may open Google.
4. **Pinch, drag, the round button.** One finger moves the map, two zoom. A tap on a shop or a bus stop on the map opens nothing.
5. **Walk or ride a real way.** Under about 1 km it says walking, else two-wheeler. Is the way right for the lanes? The dot follows. Leave the way by over
   200 m: "Draw the way again". At the door: the board's photo.
6. **Language.** In Telugu and Hindi the map's own names follow; Google's warning may stay English.
7. **Bad moments.** Flight mode before opening; flight mode with the way on screen; location off; Google's daily quota set to 1 for a moment:
   each shows the address, never a grey or empty box, never Google's own error box.
8. **Saved places.** You, Saved addresses, Add: "Use current location", drag the pin, + and −, save.
9. **Slow phone, slow data.** How long from the tap to the line? Is scrolling still smooth?
10. **Afterwards**, in Google's console: one map load and one route for each opening, not more.
