# Directions inside the customer app

Tanvi (integrations), 26 Dec 2026. Plan only. Code read: customer `cdaa0b10`, backend `b46b998e`. Provider pages read 26 Dec 2026, some as copies saved earlier (dates given where older than a week).

**Short answer: yes, with Google.** It is Google's map inside our app, not a map we make. Scope settled by Premanshu: only where the salon is and how to get there.

## 1. What the customer gets

One screen: the salon, their own dot, the route line, distance and minutes, and the written address.

- **Work for us:** medium: one screen and one backend call. **Phone load:** one map, loaded only after the tap. **Permission:** location while open, which the app already has. **In the background:** nothing.
- **Written turns: leave them out at first.** Many lanes have no name to read out, and the line with a moving dot does the job. They come with the same route request, so adding them later costs nothing extra.
- **Voice guidance is out.** It needs native code and more permissions, and Google bars building it from its other services ([terms 3.2.3(d)](https://cloud.google.com/maps-platform/terms), copy of 27 Oct).

## 2. What Rapido uses

Google Maps Platform, by [Google's customer story](https://cloud.google.com/customers/rapido-maps) (2024, copy of 22 Nov) and a [Google blog post by Rapido's head of engineering](https://mapsplatform.google.com/resources/blog/how-rapido-is-building-customer-and-rider-trust-in-india-with-google-maps/) (1 Aug 2024). They mention two-wheeler navigation for captains. Not known: whether that is still so today, and what the passenger's map uses.

## 3. Providers

Prices are per 1,000 after the free monthly amount, before tax.

| | Google | Mapbox | Ola Maps | Mappls (MapmyIndia) | OpenStreetMap-based (Stadia as the example) |
|---|---|---|---|---|---|
| Map load | [$2.10; 70,000 free](https://developers.google.com/maps/billing-and-pricing/pricing-india) (India price) | [$5 falling to $2.50; 50,000 free](https://www.mapbox.com/pricing) | [₹141; 100,000 free](https://maps.olakrutrim.com/pricing) | Not published | [From $20 a month](https://stadiamaps.com/pricing/), 1 credit a map tile |
| Route | Walk or car $1.50; 70,000 free. Two-wheeler $4.50; 7,000 free | $2 falling to $1.20; 100,000 free | ₹199; 100,000 free | Not published | 20 credits a route |
| Two-wheeler | [Yes, India](https://developers.google.com/maps/documentation/routes/coverage-two-wheeled); beta | [No](https://docs.mapbox.com/api/navigation/directions/) | Its Android kit has ["Bike/Car" and walking](https://maps.olakrutrim.com/docs/sdks/navigation-sdks/android); not confirmed for the web service | [Yes, and walking](https://developer.mappls.com/documentation/sdk/rest-apis/mappls-routing-api/readme) | Valhalla (open source): [scooter and walking](https://valhalla.github.io/valhalla/api/route/api-reference/) |
| Turns in our 6 languages, if added later | [Languages supported](https://developers.google.com/maps/faq); test the turns | No Hindi or Telugu | [Yes, all](https://maps.olakrutrim.com/docs/multilingual-support) | Not stated | Hindi yes, Telugu no (Valhalla) |
| Terms for our use | Allowed on a Google map only | No bar found; route results [can't be stored](https://www.mapbox.com/legal/service-terms) | [Allowed](https://maps.olakrutrim.com/legal-docs/terms-conditions-2026.pdf) with "Ola Maps" shown; can end with 15 days' notice | Logo must stay; full API terms not found | Stadia: paid plan for commercial use |
| Works in our web-in-Android app | [Yes, Android WebView](https://developers.google.com/maps/faq) | Expected; not tested | Has a [web kit](https://maps.olakrutrim.com/products); not tested | Has a web kit; not tested | Yes, with our present map code |
| Billing | [INR; card, UPI, NetBanking](https://docs.cloud.google.com/billing/docs/resources/currency) | Dollars; we have a card there | INR, prepaid credit | Ask sales | Dollars |

- **Is Google the right pick? Yes, with three corrections.** (1) "70,000 free, then $1.50" is for walking and car routes. Two-wheeler routes have 7,000 free, then $4.50. (2) The map is charged separately from the route. (3) Ola can't simply be swapped in: Google's route may not be drawn on Ola's map, so map and route would change together, about one screen of work. Ola is a fair plan B, not an automatic backup.
- **Web map or native map:** the web (JavaScript) map costs $2.10 after 70,000. Google's native Android map is [free without limit](https://developers.google.com/maps/billing-and-pricing/pricing-india) if loaded [without a "map ID"](https://developers.google.com/maps/billing-and-pricing/sku-details/maps). But it is [drawn behind our web page](https://capacitorjs.com/docs/apis/google-maps), which must be see-through there, and it needs a new Play Store version. It saves ₹0 up to 70,000 openings, about ₹6,000 a month at 1,00,000 and ₹1.86 lakh at 10,00,000. Start with the web map; look again past 1,00,000.
- **Hyderabad lanes:** no provider publishes this. My judgement is Google first; prove it by walking and riding 20 real salon routes before building.
- **Where data goes:** each provider sees the phone's address and map area. I found no promise from any of them that it stays in India.
- **Running our own OpenStreetMap server** means a server, map updates and night-time faults to look after. Not now.

**A problem we have today:** Google forbids using its address search [with a non-Google map](https://cloud.google.com/maps-platform/terms/maps-service-terms?hl=zh-TW) (6.2, version of 15 Oct; the archived 24 Nov version says the same). `EditPlace.tsx` puts Google's address result on the OpenStreetMap map. Moving that map to Google fixes this and Pooja's worry together. The partner app's address map needs the same check.

## 4. Monthly cost, one opening per booking

₹95 to the dollar is my planning rate. **GST is extra.** Each opening is one map load and one route. Saved-address maps add map loads.

| Bookings a month | Google, recommended* | Google, all two-wheeler | Mapbox (no two-wheeler) | Ola Maps | Stadia** |
|---|---|---|---|---|---|
| 1,000 | ₹0 | ₹0 | ₹0 | ₹0 | ₹1,900 |
| 10,000 | ₹0 | ₹1,283 | ₹0 | ₹0 | ₹1,900 |
| 1,00,000 | ₹9,263 | ₹45,743 | ₹23,750 | ₹0 | ₹7,600 |
| 10,00,000 | ₹3,17,063 | ₹6,10,043 | ₹4,41,750 | ₹3,06,000 | ₹52,250 |

Formula: (loads − free) ÷ 1,000 × price + (routes − free) ÷ 1,000 × price, tier by tier.
\* The first 7,000 two-wheeler routes are free; after that, riders get the car route. Example for 1,00,000: 30 × $2.10 + 23 × $1.50 = $97.50.
\** Assumes 25 map tiles an opening, on the cheapest plan that fits.

Google's figures need an Indian billing account with [most use in India](https://developers.google.com/maps/billing-and-pricing/india).

## 5. Recommendation: Google, web map

1. "Get directions" opens the screen in section 1. Within about 1 km the route is for walking, else for a two-wheeler, and the time says which. No tabs. The dot moves while the screen is open; no new route is asked for.
2. The phone asks our backend, and the backend asks Google. Our route key stays secret. The map's own key works only from the app's address.
3. Nothing loads until the customer taps, so other screens stay fast. Measure on a cheap phone on slow 4G.
4. Show Google's required walking and two-wheeler [warning](https://developers.google.com/maps/documentation/routes/vehicles) (copy of 8 Nov) and its logo.
5. **If the network or Google fails:** the written address, distance, direction ("1.2 km, north-east"), Copy address and Try again. Never a blank box.
6. **Spending cap:** a Google [per-day quota](https://developers.google.com/maps/billing-and-pricing/manage-costs), which stops use when reached (a Google "budget" only sends emails), plus our own monthly counter like `MAPBOX_MONTHLY_CAP`. Start within the free amounts: **₹0**. Raise it by hand.

No new phone permission or native code is expected, so it should ship as a screen update.

**Keep a small "Open in Google Maps"? I advise yes**, as a plain link under our map. It gives voice and re-routing free to those who want it, and still works when our map is down or capped. It sends the customer out only when they choose it, to an app most Android phones have. Against: it breaks your "nothing outside the app" rule. Middle way: show it only when our map fails.

## 6. Privacy

- **Leaves the phone:** the customer's exact point and the salon's go to our backend, then Google. The phone's network address and map area go straight to Google. Send no name, number or booking. Don't store the customer's point or log it.
- **Policy:** say that when you tap Directions, your location and the salon's go to Google to draw the route; that Google may keep and use this under its own policy; and link Google's policy and Maps terms, which [Google requires](https://cloud.google.com/maps-platform/terms). Remove OpenStreetMap once it is gone. Asking when they tap also gives the consent Google wants.
- **Google's data safety form:** precise and approximate location, collected, for app functionality. My view: mark it **shared** too, since Google [uses this data for its own services](https://cloud.google.com/maps-platform/terms) (4.4). So a contract with Google does not turn the form into "not shared", as Pooja's note hoped. Pooja decides the final answer.

## 7. Only Premanshu can click

1. Decide: Google, and whether the small link stays.
2. In Google Cloud, project "clozest": check that billing is in the company's name, in INR, with India pricing, and that a payment method works. Banks may refuse automatic card payments; UPI autopay is offered.
3. Accept any new terms, and turn on "Maps JavaScript API" and "Routes API".
4. Create two keys (we give the exact limits) and paste the route key into Railway himself.
5. Set the daily quotas and a budget email (we give the numbers).
6. Approve the policy words once, and submit the data safety form.
