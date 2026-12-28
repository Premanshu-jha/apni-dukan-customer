import { create } from 'zustand'
import { storage } from '../lib/storage'
import { todayIst } from '../lib/ist'
import type { OfferPrice, RewardPrice, Slot, Slots } from '../api/types'
import { serverNow } from '../lib/serverClock'

const KEY = 'ad.draft'

/** What the person has picked so far. Kept on the phone so it survives a reload. */
export interface Draft {
  salonId: string
  serviceIds: string[]
  date: string | null
  startAt: string | null
  /**
   * The picked time's cancel terms from the free times: from when a cancel counts as late, and for how long after
   * booking it never does. Only for the time it was given with (`startAt` equal); a draft saved before has none.
   */
  terms?: CancelTerms | null
  /** The picked time's price from the free times (the salon's offer, if one applies there); only for that time. */
  price?: SlotPrice | null
  /** The barber they chose; none: anyone (kept through Back, Confirm and a change of day). */
  barber?: ChosenBarber | null
  /** They tapped "Anyone" themselves: with "Women staff" on, nobody is chosen for them again. */
  anyone?: boolean
  /** Whom they had chosen before the app took that one off: said until they choose themselves, also when the screen is opened again. */
  was?: { name: string; askedWoman?: boolean } | null
  /** One key per booking attempt, so a retried Book never makes two bookings. */
  idempotencyKey: string
  /** "Tell me if an earlier time opens", as set on Confirm (kept across a taken time or a sign-up step). */
  earlierAlert?: boolean
}

/** The name goes with it, so "Ravi isn't taking bookings here any more" can be said once he is gone from the list. */
export interface ChosenBarber {
  id: string
  name: string
  /** The services he was chosen for: with others picked since, he may simply not do them all */
  services?: string[]
  /** Told of as a woman when chosen: once the salon doesn't say so any more (a new person on that profile), nobody is chosen */
  woman?: boolean
  /** Which person the profile was when they saw the name (sent with the booking: somebody else there by now, and nothing is booked) */
  person?: number
}

export interface CancelTerms {
  startAt: string
  lateCancelFrom: string
  freeCancelMinutes: number
}

/**
 * What the chosen services cost at one start time: with the offer, listPricePaise is the price without it; with the
 * customer's loyalty reward, rewardTotalPaise is the booking's total there (a draft saved before has neither).
 */
export interface SlotPrice {
  startAt: string
  pricePaise: number
  listPricePaise: number | null
  rewardTotalPaise?: number | null
  /** The reward's percent (the free times' `reward`), when the customer has one here. */
  rewardPercent?: number | null
  /** The reward's last day, when it has one that is known */
  rewardLastDay?: string
  /** This time's offer lines, when an offer prices it (a draft saved before has none). */
  lines?: OfferPrice[]
  /** The total to cross out here; missing when nothing is really cheaper. */
  lowestTotalPaise?: number
  /** The services the reward prices at this time, when the backend says which (their offer lines are not in `lines`). */
  rewardLines?: RewardPrice[]
}

/** A free time's price as the draft keeps it (nothing worked out here); null from a backend that sends no price. */
export function slotPriceOf(slots: Slots, s: Slot): SlotPrice | null {
  if (typeof s.pricePaise !== 'number') return null
  const rewardPercent = slots.reward?.percent ?? null
  const rewarded = rewardPercent !== null && typeof s.rewardTotalPaise === 'number' ? s.rewardServiceIds : undefined
  const lines = s.offerIds?.length
    ? slots.offerPrices?.filter((p) => p.offerId !== null && s.offerIds!.includes(p.offerId) && !rewarded?.includes(p.serviceId))
    : undefined
  return {
    startAt: s.startAt,
    pricePaise: s.pricePaise,
    listPricePaise: s.listPricePaise ?? null,
    rewardTotalPaise: rewardPercent === null ? null : (s.rewardTotalPaise ?? null),
    rewardPercent,
    ...(slots.reward?.lastDay ? { rewardLastDay: slots.reward.lastDay } : {}),
    ...(lines?.length ? { lines } : {}),
    ...(rewarded ? { rewardLines: (slots.rewardPrices ?? []).filter((r) => rewarded.includes(r.serviceId)) } : {}),
    ...(typeof s.lowestTotalPaise === 'number' ? { lowestTotalPaise: s.lowestTotalPaise } : {}),
  }
}

interface DraftState {
  draft: Draft | null
  /** Starts a draft for this salon, or keeps the one already open for it. */
  open: (salonId: string) => Draft
  toggleService: (serviceId: string) => void
  pickDate: (date: string) => void
  pickSlot: (startAt: string | null, terms?: CancelTerms | null, price?: SlotPrice | null) => void
  /** null: anyone. The day and time stay; the screen takes the time off once his free times say he isn't free then. */
  pickBarber: (barber: ChosenBarber | null, anyone?: boolean, was?: Draft['was']) => void
  setEarlierAlert: (on: boolean) => void
  /** Forgets picked services this salon no longer offers. */
  keepOnly: (salonId: string, serviceIds: string[]) => void
  /** Picks exactly these services at this salon (a "book again" link), with no day or time yet. */
  pickOnly: (salonId: string, serviceIds: string[], barber?: ChosenBarber | null) => void
  /** A new key after an answer from the backend that is final for that attempt. */
  newAttempt: () => void
  clear: () => void
}

/** A draft saved on an earlier day keeps its services; a day or time already gone is dropped. */
function dropPast(draft: Draft | null): Draft | null {
  if (!draft) return null
  const gone = (draft.date !== null && draft.date < todayIst()) || (draft.startAt !== null && Date.parse(draft.startAt) <= serverNow())
  return gone ? { ...draft, date: null, startAt: null } : draft
}

function save(draft: Draft | null) {
  if (draft) storage.setJson(KEY, draft)
  else storage.remove(KEY)
}

export const useDraft = create<DraftState>((set, get) => {
  const update = (patch: Partial<Draft>) => {
    const d = get().draft
    if (!d) return
    const next = { ...d, ...patch }
    save(next)
    set({ draft: next })
  }
  return {
    draft: dropPast(storage.getJson<Draft>(KEY)),

    open: (salonId) => {
      const d = dropPast(get().draft)
      if (d && d.salonId === salonId) {
        if (d !== get().draft) {
          save(d)
          set({ draft: d })
        }
        return d
      }
      const fresh: Draft = { salonId, serviceIds: [], date: null, startAt: null, idempotencyKey: crypto.randomUUID() }
      save(fresh)
      set({ draft: fresh })
      return fresh
    },
    toggleService: (serviceId) => {
      const d = get().draft
      if (!d) return
      const has = d.serviceIds.includes(serviceId)
      // A different set of services needs a different length of time: the picked slot no longer holds.
      update({
        serviceIds: has ? d.serviceIds.filter((s) => s !== serviceId) : [...d.serviceIds, serviceId],
        startAt: null,
      })
    },
    pickDate: (date) => update({ date, startAt: null }),
    pickSlot: (startAt, terms = null, price = null) => update({ startAt, terms, price }),
    pickBarber: (barber, anyone = false, was = null) => update({ barber, anyone, was }),
    setEarlierAlert: (on) => update({ earlierAlert: on }),
    newAttempt: () => update({ idempotencyKey: crypto.randomUUID() }),
    keepOnly: (salonId, serviceIds) => {
      const d = get().draft
      if (!d || d.salonId !== salonId) return
      const kept = d.serviceIds.filter((s) => serviceIds.includes(s))
      if (kept.length !== d.serviceIds.length) update({ serviceIds: kept, startAt: null })
    },
    pickOnly: (salonId, serviceIds, barber = null) => {
      get().open(salonId)
      update({ serviceIds: [...new Set(serviceIds)].slice(0, MAX_SERVICES), date: null, startAt: null, barber, anyone: false, was: null })
    },
    clear: () => {
      save(null)
      set({ draft: null })
    },
  }
})

/** Backend limit: at most 10 services in one booking. */
export const MAX_SERVICES = 10
