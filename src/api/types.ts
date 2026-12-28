// Response and request shapes, written to match the backend's records
// (auth/api/AuthResponses.java, salon/api/BookingResponses.java, BookingRequests.java).
// Instants are ISO strings in UTC; dates are yyyy-MM-dd; money is in paise.

export interface User {
  id: string
  phone: string | null
  name: string | null
  email: string | null
  emailVerified: boolean
  admin: boolean
  /** The language the account reads ("hi"; its messages come in it); null until chosen. Missing from older backends. */
  language?: string | null
  /**
   * True until this person agrees (18 or over) to this app's privacy policy, in its current version: the app then asks
   * first (/welcome/agree), before anything else. Missing from older backends: nothing to ask.
   */
  consentNeeded?: boolean
  /** The privacy policy's current version, its date ("2026-12-03"): what POST /auth/me/consent agrees to. */
  policyVersion?: string | null
  /**
   * He owns a salon whose page shows customers this number, whatever it is changed to. null: not looked up (a sign-in, a refresh), so
   * ask GET /auth/me (lib/numberSeen.ts). Missing from older backends.
   */
  customersSeePhone?: boolean | null
}

export interface Tokens {
  accessToken: string
  accessExpiresAt: string
  refreshToken: string
  refreshExpiresAt: string
  user: User
  newUser: boolean
}

export type RatingTag = 'ON_TIME' | 'CLEAN' | 'FRIENDLY' | 'SKILLED' | 'GOOD_VALUE'

export interface TagCount {
  tag: RatingTag
  label: string
  count: number
}

/** A salon's ratings. average is null until it has 5 ratings (the app shows "New"). */
export interface RatingSummary {
  count: number
  average: number | null
  /** What customers said went well, most mentioned first (empty on the list's cards). */
  tags: TagCount[]
}

/** A service's name and price on a salon card. */
export interface PriceLine {
  name: string
  pricePaise: number
  priceIsFrom: boolean
}

/** What a salon usually costs, worked out by the backend from its own list prices: price, never quality. */
export type PriceGroup = 'POCKET' | 'MID' | 'HIGHER'

/** A salon of the city's list (GET /salons/list; the backend's SalonListResponses.ListedSalon). */
export interface ListedSalon {
  id: string
  name: string
  addressLine: string
  area: string
  city: string
  distanceKm: number
  distanceMetres: number
  photoUrl: string | null
  /** The whole photo, 640 px wide (about 40 KB); null: use photoUrl. */
  photoSmallUrl: string | null
  rating: RatingSummary
  /** At most two, in the order to show them: the service searched for, then the kind's most common, then the next. */
  prices: PriceLine[]
  serviceCount: number
  today: DayHours | null
  openNow: boolean | null
  closedToday: boolean
  offer: OfferBadge | null
  /** The offer runs today and a time inside its hours is still free; false: none is; null: no offer, or not today. */
  offerFreeToday: boolean | null
  load: SalonLoad | null
  category: string | null
  priceGroup: PriceGroup | null
  /** A brand our team approved, with how many live salons it has. */
  brand: { name: string; branches: number } | null
  /** What the salon says it is known for: up to three of its services (not on the card: on the salon's page). */
  knownFor: Array<{ name: string; icon: string | null }>
}

/** A page of GET /salons/list (SalonListPage), 30 salons at most. */
export interface SalonListPage {
  salons: ListedSalon[]
  /** Sent back as `cursor` for the next page; null: the end. */
  next: string | null
  /** The customer's city; null: not known. */
  city: string | null
  scope: 'CITY' | 'NEAREST_NO_SALON_IN_CITY' | 'NEAREST_CITY_UNKNOWN'
  /** Exact below 10; null from 10 on, without a city, and after the first page. */
  cityTotal: number | null
  /** The groups to show as tabs, in order; empty: none; null after the first page. */
  tabs: PriceGroup[] | null
  /** The group these salons are of; null: all. Another one than asked for when the search moved (foundIn). */
  shownGroup: PriceGroup | null
  foundIn: { where: 'GROUP' | 'ALL'; group: PriceGroup | null } | null
  matchedBy: SearchKind | null
  /** Filters were on, and a search by name leaves them out. */
  filtersIgnored: boolean
  /** The tab asked for has none with these filters, or none of a search it was tapped on: how many there are in all (to 100). */
  allCount: number | null
}

export type SearchKind = 'NAME' | 'SERVICE'

/**
 * MANY: less than three quarters of the day's bookable time taken. FILLING: three quarters or more, a time still free. FULL: no time free
 * for even the shortest service. Customers are never told how few bookings a salon has.
 */
export type BusyLevel = 'MANY' | 'FILLING' | 'FULL'

export interface SalonLoad {
  /** The day the level is about: today while it still has bookable time, else the next day the salon works. */
  date: string
  level: BusyLevel
  /** The first free start from now on (within 7 days and the salon's booking window); null if none. */
  nextFree: string | null
  /** nextFree as "HH:mm" in India time. */
  nextFreeTime: string | null
}

/** A day button's colour for the chosen services; level null: can't be booked that day at all. */
export interface DayLoad {
  date: string
  level: BusyLevel | null
}

/**
 * One service's offer price beside the lowest price of the 30 days before the offer was announced (the law from
 * 1 January 2027), all worked out by the backend: the app never works out a price or a percentage.
 */
export interface OfferPrice {
  serviceId: string
  name: string
  /** Null only in the owner's preview. */
  offerId: string | null
  offerPricePaise: number
  priceIsFrom: boolean
  /** Null when there was no earlier price (then `lower` is false). */
  lowestPricePaise: number | null
  lowestPriceIsFrom: boolean
  /** BEFORE_OFFER: the service was under 30 days old. */
  lowestPeriod: 'LAST_30_DAYS' | 'BEFORE_OFFER' | null
  /** Really cheaper than that lowest price: only then is it crossed out. */
  lower: boolean
}

/** A card's offer. Only percentOff and the days are sent by an older backend: then no badge shows. */
export interface OfferBadge {
  percentOff: number
  startsOn: string
  endsOn: string
  id?: string
  from?: string | null
  until?: string | null
  percentShown?: number | null
  lower?: boolean
  /** The first really cheaper service in the salon's order; null when none is. */
  service?: { name: string; price: OfferPrice } | null
  moreServices?: number
}

/** A salon's offer (SalonOfferResponses.OfferView): dates yyyy-MM-dd, times "HH:mm" in India time. */
export interface Offer {
  id: string
  percentOff: number
  allServices: boolean
  /** The services it covers; empty when allServices */
  serviceIds: string[]
  startsOn: string
  endsOn: string
  /** Each day from; null: all day */
  from: string | null
  until: string | null
  /** "20% off" may be said only when this is a number (never percentOff). Missing from older backends, as below. */
  percentShown?: number | null
  /** Some service is really cheaper. */
  lower?: boolean
  /** The services on this page it makes cheaper than today's price, in the salon's order. */
  prices?: OfferPrice[]
}

export interface DayHours {
  /** 1 = Monday … 7 = Sunday */
  weekday: number
  open: string
  close: string
}

export interface SalonDetails {
  /** As on its card in the city's list; null: none, missing from an older backend */
  priceGroup?: PriceGroup | null
  id: string
  name: string
  addressLine: string
  area: string
  city: string
  pincode: string
  latitude: number
  longitude: number
  hours: DayHours[]
  pausedUntil: string | null
  /**
   * The salon isn't taking new online bookings for now (its Clozest subscription isn't paid); bookings already made
   * stay. Missing from older backends.
   */
  notTakingBookings?: boolean
  /** The signed-in customer's earned reward here (backend 97b396d; this page only); null: none; missing: older backend */
  myReward?: SlotsReward | null
  photoUrl: string | null
  /** How many days after today it takes online bookings (1–30, the owner's setting); missing from older backends. */
  maxDaysAhead?: number
  /** Its closed days (holidays) within its booking window, yyyy-MM-dd. */
  closedDates: string[]
  rating: RatingSummary
  /** Its offers running now or still to come, soonest first. Missing from older backends. */
  offers?: Offer[]
  /** Whether I get its offer messages: null if I never completed a visit there; false once I stopped them. */
  offerMessages?: boolean | null
  /**
   * Its trade licence's last valid day (yyyy-MM-dd) when it passed our automatic check and is valid today: the page
   * says "Licensed". Null otherwise, or missing from an older backend.
   */
  licensedUntil?: string | null
  /** Its kind (as on the card), and the brand it belongs to; missing from older backends. */
  category?: string | null
  level?: string | null
  brand?: { name: string; branchName: string | null; branches: number } | null
  /** Its inside photos a person approved, in order (the front photo is `photoUrl`). */
  insidePhotoUrls?: string[]
  /** Whether I saved it (this page only). Missing from older backends: no heart then. */
  saved?: boolean
  /** Whether I stopped all its reminders, wishes and offers. Missing from older backends: nothing is offered then. */
  messagesStopped?: boolean
  /**
   * Whether to offer the stop (this page only): ON: the salon can message me; STOPPED: I stopped it; NONE: neither
   * (I never came, or I work there). Missing from older backends: worked out as before.
   */
  salonMessages?: 'NONE' | 'ON' | 'STOPPED'
  /** The business registration the owner told us of, for the page's last line. Missing from older backends. */
  registration?: { paper: string; number?: string | null }
  /**
   * The number customers can call, as the owner chose it: 10 digits, or 11 with a 0 for a landline; null: none (such a salon may
   * take no new online bookings: `notTakingBookings`). Shown as text only.
   */
  publicPhone?: string | null
  /** What the salon says it stands for: a ready line's code (the words are says.ready1 to ready5) or the owner's own words; null: nothing. */
  says?: { readyLine: string | null; ownWords: string | null } | null
  /** Up to three of its services that can be booked, in the owner's order. */
  knownFor?: Array<{ serviceId: string; name: string; icon: string | null }>
  /** What the owner told us is true there. What isn't in it wasn't told, which is no "no". */
  goodToKnow?: string[]
  /** What is near its door; null: none. */
  landmark?: string | null
  /** Who works there and can be booked, the oldest first; empty past very many salons a day. */
  people?: BarberCard[]
  /** Photos of its work that were checked, in the owner's order, at most 12. */
  workPhotos?: WorkPhoto[]
  /** How busy it is and its next free time, as on its card; null: it takes no online bookings, or nobody can be booked this week. */
  load?: SalonLoad | null
  /** 640 px wide copies of photoUrl and of each of insidePhotoUrls (as many, in the same order); null: use the big one. */
  photoSmallUrl?: string | null
  insidePhotoSmallUrls?: (string | null)[]
}

/** A photo of the salon's work (WorkPhotoViews.WorkPhoto). */
export interface WorkPhoto {
  id: string
  url: string
  /** 640 px wide; null: use url. */
  smallUrl: string | null
  /** Null: the salon doesn't offer that service any more. */
  serviceName: string | null
}

/** What is wrong with a work photo (the backend's PhotoReport). */
export type PhotoReport = 'ME' | 'NUDITY_OR_FAKE' | 'UNDER_18' | 'NOT_THEIRS' | 'OTHER'

export interface SalonService {
  id: string
  name: string
  durationMinutes: number
  pricePaise: number
  priceIsFrom: boolean
  /** Its price in the salon's best offer for it (only at that offer's days and hours); null if none. */
  offerPricePaise?: number | null
  /** That offer's price with its 30-day lowest; its days and hours are the offer's (by offerId). */
  offerPrice?: OfferPrice | null
  /** Its picture (lib/serviceIcons); null for one saved before pictures (the one its name fits is drawn). */
  icon?: string | null
}

/** A service a barber is best at (the owner's choice, up to 3). */
export interface BestAt {
  serviceId: string
  name: string
}

/** A barber who does all the chosen services (BookingResponses.BarberCard). */
export interface BarberCard {
  id: string
  name: string
  photoUrl: string | null
  bestAt: BestAt[]
  /** Whether they have any free time on the day asked; null when no day was asked. */
  freeThatDay: boolean | null
  /** The salon says she is a woman, with her yes; false says nothing. Missing from older backends. */
  woman?: boolean
  /** Which person this profile is: the same id with another number is somebody else (lib/askedFor.ts). Missing from older backends. */
  person?: number
}

/**
 * GET /salons/{id}/barbers: choose is false while the salon has fewer than two working barbers (no choice shown), unless one of
 * those who do the services is a woman: then she is shown, also alone.
 */
export interface BarberChoice {
  choose: boolean
  barbers: BarberCard[]
}

/** A booking's barber; photoUrl only on the one it is with, while the visit is ahead or under way. */
export interface BarberShown {
  id: string
  name: string
  photoUrl: string | null
  /** As BarberCard's */
  person?: number
}

export interface Slot {
  startAt: string
  /** "16:30", India time */
  time: string
  /** 1 hour before the start: a cancel after it counts as late, unless within freeCancelMinutes of booking. */
  lateCancelFrom?: string
  /** What the chosen services cost at this start (with the salon's offer, if one applies). */
  pricePaise?: number
  /** Their price without the offer; null when no offer applies at this start. */
  listPricePaise?: number | null
  /** The offers that price this start: its service lines are those `offerPrices` of the answer. */
  offerIds?: string[]
  /** The total to cross out: the 30-day lowest of each really cheaper service, plus what is paid for the others. */
  lowestTotalPaise?: number | null
  /**
   * With the customer's loyalty reward (`Slots.reward`): what the booking will cost at this start, priced exactly as
   * POST /bookings prices it (each service the lower of its offer price and the reward's price). Null when there's no
   * reward, when it lowers nothing at this start (the reward is then kept for a later booking), or while moving a
   * booking. Shown as it is: the app works nothing out from it.
   */
  rewardTotalPaise?: number | null
  /** The services the reward prices at this start (rewardPrices has their prices); missing from an older backend. */
  rewardServiceIds?: string[]
}

/** A service priced with the loyalty reward: what is paid, and its own price. */
export interface RewardPrice {
  serviceId: string
  name: string
  pricePaise: number
  listPricePaise: number
}

/** A Pro loyalty reward the signed-in customer has earned at this salon. */
export interface SlotsReward {
  percent: number
  /** Loyalty has ended here: the last India day it can be booked with (lib/loyaltyDay.ts); left out: none, or an older backend */
  lastDay?: string | null
}

export interface Slots {
  date: string
  durationMinutes: number
  /** A booking can be cancelled without a strike for this long after it is made (10), whatever its start. */
  freeCancelMinutes?: number
  starts: Slot[]
  /** The offer prices behind the starts' `offerIds`. Missing from older backends. */
  offerPrices?: OfferPrice[]
  rewardPrices?: RewardPrice[]
  /** Every day from today to the end of the booking window, with how busy it is (missing from older backends). */
  days?: DayLoad[]
  /** The customer's earned loyalty reward here, which this booking uses; null when none, or while moving a booking. */
  reward?: SlotsReward | null
  /**
   * The salon's loyalty rule and the customer's count toward it (Arjun's H2 (a), decided, not built yet); null while
   * the salon's loyalty isn't running; missing from an older backend (then nothing new shows)
   */
  loyalty?: SlotsLoyalty | null
  /**
   * Loyalty has ended here, for 90 days, for a customer who lost something by it: visits counted (both null), or a reward that ended
   * unused. Null: nothing to say, or a booking is moved; missing from an older backend
   */
  loyaltyEnded?: { rewardPercent: number | null; rewardLastDay?: string | null } | null
}

/** A salon's running loyalty: every {every}th visit {percent}% off; {count} visits counted since the last reward. */
export interface SlotsLoyalty {
  every: number
  percent: number
  count: number
  /** The India day the count started here (backend 97b396d); missing from an older backend */
  countedSince?: string | null
}

export type BookingStatus =
  | 'CONFIRMED'
  | 'IN_SERVICE'
  | 'COMPLETED'
  | 'CANCELLED_BY_CUSTOMER'
  | 'CANCELLED_BY_SALON'
  | 'NO_SHOW'

export interface ServiceLine {
  serviceId: string
  name: string
  durationMinutes: number
  /** What I pay (with an offer: the offer price) */
  pricePaise: number
  priceIsFrom: boolean
  /** The price before the salon's offer or the loyalty reward; null if booked at its own price */
  listPricePaise?: number | null
  /** OFFER (the salon's offer), LOYALTY (the customer's loyalty reward) or LIST (missing from older backends). */
  pricedAs?: 'OFFER' | 'LOYALTY' | 'LIST'
  /** On a LOYALTY line: the reward's percent; null otherwise. */
  loyaltyPercent?: number | null
  /** The offer it was booked with, and its 30-day lowest; null without one. Missing from older backends. */
  offerPrice?: OfferPrice | null
}

export interface Booking {
  /**
   * A booking priced with a loyalty reward: when that reward stops being valid (backend 97b396d); null: none, or it
   * doesn't end; missing from an older backend
   */
  rewardEnds?: string | null
  /** The last India day before rewardEnds: a cancel gives the reward back until then. Null with it; missing from an older backend */
  rewardLastDay?: string | null
  id: string
  /**
   * The booking's number; null on a walk-in visit the salon added for this phone number, which this account may only
   * see and rate (api.md "How was your visit?"; never moved or cancelled).
   */
  bookingNo: string | null
  salonId: string
  salonName: string
  salonAddress: string
  services: ServiceLine[]
  totalPricePaise: number
  /** The total before the salon's offer or the loyalty reward; null if booked without either */
  totalListPricePaise?: number | null
  /** As a free time's lowestTotalPaise. */
  totalLowestPricePaise?: number | null
  priceIsFrom: boolean
  startsAt: string
  endsAt: string
  /** Arrive by this time, or the booking may be marked a no-show. */
  heldUntil: string
  status: BookingStatus
  /** The 4-digit code to show at the salon; only while CONFIRMED. */
  startCode: string | null
  cancelReason: string | null
  /** NO_SHOW_UNDONE: the salon took back a missed mark; CAME_LATE: it added the late customer as a walk-in (the app has the words); null: somebody typed the reason. Missing from an older backend. */
  cancelReasonCode?: string | null
  /** Can still be cancelled. */
  canChange: boolean
  /** Can still be moved (not within 1 hour of the start). */
  canMove: boolean
  createdAt: string
  /** A cancel after this moment counts as late: the later of 1 hour before the start and 10 minutes after booking. */
  lateCancelFrom?: string
  /**
   * "Tell me if an earlier slot opens": a message comes when someone's cancel or move frees an earlier time that day.
   * Missing from a backend older than V33 (then it is off).
   */
  earlierAlert?: boolean
  /** My rating of this visit; null if not rated. */
  rating: MyRating | null
  /** While set, I can rate the visit (or change my rating) until then: 14 days after a completed visit. */
  rateUntil: string | null
  /** The barber it is with now. Missing from a backend before this round. */
  barber?: BarberShown | null
  /** The barber I asked for; null for anyone. */
  requestedBarber?: BarberShown | null
  /** I asked for someone, the salon gave it to another, and I haven't said I keep it: keep, move or cancel (never late). */
  barberChanged?: boolean
  /** Only in the answer of a move: it changed nothing (the same time and person, or the same request a second time). Never "Moved" then. */
  unchanged?: boolean
  /** I chose somebody shown as "Woman" for it. Missing from an older backend. */
  choseWoman?: boolean
  /** I chose a woman, and the salon hasn't told us that the one it is with now is one: the server's word, never worked out here. */
  womanNotTold?: boolean
  /** The salon gave it to somebody else and says that I agreed. False again after "Keep it" or another change. */
  salonSaysYes?: boolean
  /** The salon's photo, or null. */
  salonPhotoUrl?: string | null
  /** The number to call and what is near the door, as on the salon's page. Only when this one booking is read: null in lists and in the answer of a change. */
  publicPhone?: string | null
  landmark?: string | null
  /** "Did you pay more?", asked with the rating, and what I answered before; null: not asked (a "from" price, a walk-in, too late to rate). */
  priceQuestion?: { pricePaise: number; answer: PaidMore | null } | null
  /** Null for a walk-in visit; missing from an older backend */
  cantFind?: CantFind | null
}

/** "I can't find the salon": what was sent for this booking, and what came of it. The server decides every state. */
export interface CantFind {
  state: 'NONE' | 'SENT' | 'SEEN' | 'COMING_OUT' | 'WILL_CALL' | 'NO_ANSWER' | 'ENDED'
  /** Between these two, while nothing was sent */
  canSend: boolean
  sendFrom: string
  sendUntil: string
  /** The latest sending */
  sentAt: string | null
  seenAt: string | null
  answeredAt: string | null
  /** 3 minutes after the sending */
  noAnswerAt: string | null
  canSendAgain: boolean
  /** A miss won't count, or didn't; true from the sending on, while nobody answered */
  wontCount: boolean
  /** It may move to a later time although it is too late for an ordinary move */
  canMoveLater: boolean
}

export type PaidMore = 'NO' | 'YES' | 'ADDED_SERVICE'

export interface MyRating {
  stars: number
  tags: RatingTag[]
  /** Only the salon sees it. */
  comment: string | null
  ratedAt: string
  updatedAt: string
}

export interface RateVisit {
  stars: number
  tags: RatingTag[]
  comment: string | null
  /** Left out: no answer, also when there was one. Sent only where the booking has a priceQuestion. */
  paidMore?: PaidMore
}

export interface SalonPreferences {
  /** "Time for your next haircut?" messages after a visit. */
  comeBackReminders: boolean
  /** Offer messages from salons I visited (each salon can also be stopped on its page). Missing from older backends. */
  salonOffers?: boolean
}

export interface CancelResult {
  booking: Booking
  countedAsLate: boolean
}

export interface ErrorBody {
  code: string
  message: string
  details?: Record<string, unknown>
}

/** POST /helpdesk/tickets: the ticket made from "Need help". */
export interface HelpTicket {
  id: string
  /** CLZ-1042 */
  number: string
  /** The verified email our reply goes to. */
  sentTo: string
}

/** GET /helpdesk/tickets: one of my requests. OPEN: with support; WAITING: support replied; RESOLVED. */
export interface MyRequest {
  id: string
  /** CLZ-1042 */
  number: string
  subject: string | null
  status: 'OPEN' | 'WAITING' | 'RESOLVED'
  createdAt: string
  lastMessageAt: string
  /**
   * When support last wrote on it (null: not yet). Set also by a reply that resolves the request (then RESOLVED, not
   * WAITING), so "We replied" is told from this, not from the status. Missing from a backend before this round.
   */
  lastReplyAt?: string | null
  /**
   * Where it came from: this app (CUSTOMER), the partner app, WHATSAPP, EMAIL or EMAIL_MANUAL (taken by our team by
   * phone or letter). Only this app's are ever chosen for them in Write to us. Missing from a backend before V114.
   */
  source?: 'CUSTOMER' | 'PARTNER' | 'WHATSAPP' | 'EMAIL' | 'EMAIL_MANUAL'
  /** When the grievance promise says it is resolved by (15 days); null once resolved. Missing before V114. */
  dueBy?: string | null
  /** When it was resolved; null while open. Missing before V115. */
  resolvedAt?: string | null
  /** Writing on it is taken (open, or resolved within 7 days); false: start a new request. Missing before V115. */
  canAdd?: boolean
}

/** A message on my request: mine, or support's reply (with the support person's first name when known). */
export interface MyRequestMessage {
  seq: number
  fromSupport: boolean
  supportName: string | null
  body: string
  /** Files sent with an email (they stay in the email). */
  attachments: number
  at: string
  /** Photos, videos and PDFs sent with it in the app (or by support). Missing from a backend before round 4a. */
  files?: RequestFile[]
}

/** A file on a message: a photo, video or PDF (shown), or any other kind (application/octet-stream: only downloaded). */
export interface RequestFile {
  id: string
  contentType: string
  sizeBytes: number
  name: string | null
  /** Opens it for at least 15 minutes (a file of a kind we don't show: downloads it); null once removed */
  url: string | null
  /** Saves it under its name; null once removed */
  downloadUrl?: string | null
  /** Deleted (6 months after the request was resolved, or the account was deleted) */
  removed: boolean
}

/** GET /helpdesk/tickets/{id} and the answer to adding a message. */
export interface MyRequestDetail {
  ticket: MyRequest
  messages: MyRequestMessage[]
  /** Where some of their messages on it were moved by support (new requests), oldest first. Missing before V115. */
  movedTo?: Array<{ ticketId: string; number: string; at: string }>
}
