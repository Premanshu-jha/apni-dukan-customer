import { create } from 'zustand'

/** Salons whose ads she just asked not to see: taken off the screen at once, with "Undo" till she moves on. */
export const useHiddenAds = create<{ salons: string[]; undo: string | null; name: string; hide: (salonId: string, name: string) => void; show: (salonId: string) => void; done: () => void }>((set) => ({
  salons: [],
  undo: null,
  name: '',
  hide: (salonId, name) => set((s) => ({ salons: [...s.salons.filter((x) => x !== salonId), salonId], undo: salonId, name })),
  show: (salonId) => set((s) => ({ salons: s.salons.filter((x) => x !== salonId), undo: null })),
  done: () => set({ undo: null }),
}))
