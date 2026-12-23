import { create } from 'zustand'

/** Salons whose ads she just asked not to see: taken off the screen at once, with "Undo" till she moves on. */
export const useHiddenAds = create<{ salons: string[]; undo: string | null; hide: (salonId: string) => void; show: (salonId: string) => void; done: () => void }>((set) => ({
  salons: [],
  undo: null,
  hide: (salonId) => set((s) => ({ salons: [...s.salons.filter((x) => x !== salonId), salonId], undo: salonId })),
  show: (salonId) => set((s) => ({ salons: s.salons.filter((x) => x !== salonId), undo: null })),
  done: () => set({ undo: null }),
}))
