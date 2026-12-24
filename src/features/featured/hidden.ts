import { create } from 'zustand'
import { todayIst } from '../../lib/ist'
import { storage } from '../../lib/storage'

const KEY = 'clozest.ads.quiet'

/** One "no" today: Home shows no other ad in its place until tomorrow (India's day). Kept on the phone. */
interface Quiet {
  salonId: string
  day: string
}

const kept = () => (storage.getJson<Quiet[]>(KEY) ?? []).filter((q) => q.day === todayIst())

interface HiddenAds {
  /** Salons whose ads she just asked not to see: taken off the screen at once */
  salons: string[]
  /** What "Undo" would bring back, till she moves on */
  undo: string | null
  name: string
  /** The ad she hid: after "Undo" it gets the focus again */
  adId: string | null
  quiet: Quiet[]
  /** Salons she booked while the app was open: their ad no longer says "you haven't booked it" */
  booked: string[]
  hide: (salonId: string, name: string, adId: string) => void
  /** "Undo" */
  show: (salonId: string) => void
  /** "This isn't right to show": no other ad takes its place today */
  quieten: (salonId: string) => void
  bookedAt: (salonId: string) => void
  done: () => void
  /** Signed out: the next person on this phone starts clean */
  clear: () => void
}

export const useHiddenAds = create<HiddenAds>((set, get) => {
  const keep = (quiet: Quiet[]) => {
    storage.setJson(KEY, quiet)
    return quiet
  }
  const without = (salonId: string) => get().quiet.filter((q) => q.salonId !== salonId && q.day === todayIst())
  return {
    salons: [],
    undo: null,
    name: '',
    adId: null,
    quiet: kept(),
    booked: [],
    hide: (salonId, name, adId) => {
      get().quieten(salonId)
      set((s) => ({ salons: [...s.salons.filter((x) => x !== salonId), salonId], undo: salonId, name, adId }))
    },
    show: (salonId) => set((s) => ({ salons: s.salons.filter((x) => x !== salonId), undo: null, quiet: keep(without(salonId)) })),
    quieten: (salonId) => set({ quiet: keep([...without(salonId), { salonId, day: todayIst() }]) }),
    bookedAt: (salonId) => set((s) => ({ booked: [...s.booked.filter((x) => x !== salonId), salonId] })),
    done: () => set({ undo: null }),
    clear: () => {
      storage.remove(KEY)
      set({ salons: [], undo: null, name: '', adId: null, quiet: [], booked: [] })
    },
  }
})
