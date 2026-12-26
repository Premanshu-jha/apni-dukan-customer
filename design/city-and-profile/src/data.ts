import { face, room, store, work, type WorkKind } from './art'
/** Made-up salons, people, prices and numbers (98480 12345 is the direction's own example number). */
export type Group = 'POCKET' | 'MID' | 'HIGHER'
export interface P { name: string; paise: number; from?: boolean }
export interface Salon {
  id: string; name: string; area: string; photo: string | null; rating?: [number, number] | null; km: number; open: boolean | 'opens'; till?: string
  load?: ['MANY' | 'FILLING' | 'FULL', string]; group: Group | null; kind: string; knownFor?: string[]; prices: P[]; more?: number; brand?: [string, number]; deal?: P
}
export const front = {
  sree: store({ sign: 'SREE STYLE', wall: '#a84c38', trim: '#e0b15a' }),
  lotus: store({ sign: 'LOTUS', wall: '#7d4a75', trim: '#f0c6cf', sky: ['#22305f', '#d8779a'] }),
  city: store({ sign: 'CITY CUTS', wall: '#2f5d6b', trim: '#7fd0c7', sky: ['#0f2350', '#5d86b5'] }),
  mint: store({ sign: 'MINT & ROSE', wall: '#3c6e5c', trim: '#ffd9a8', sky: ['#24386b', '#e9a06a'] }),
  nawab: store({ sign: 'NAWAB', wall: '#44352b', trim: '#d9a441' }),
  peacock: store({ sign: 'PEACOCK', wall: '#1f5573', trim: '#4fc3a1', sky: ['#1b2c5c', '#c77f6a'] }),
}
export const inside = [room({ wall: '#7a4a3c', floor: '#c99a6b', seat: '#b8433a' }), room({ wall: '#3b5a63', floor: '#b9a68e', seat: '#e0b15a', round: true }), room({ wall: '#6a5570', floor: '#c4a9a0', seat: '#d8779a' })]
export const SALONS: Salon[] = [
  { id: 'a', name: 'Sree Style Salon', area: 'Yapral, Shop 4, Main Road', photo: front.sree, rating: [4.6, 120], km: 0.4, open: true, till: '21:00', load: ['MANY', '17:00'], group: 'MID', kind: 'UNISEX_SALON', knownFor: ['Beard trim', 'Facial'], prices: [{ name: 'Haircut', paise: 25000 }, { name: 'Hair colour', paise: 120000, from: true }], more: 9 },
  { id: 'b', name: 'Lotus Beauty Parlour', area: 'Yapral, near GK Colony park', photo: front.lotus, rating: [4.8, 64], km: 0.9, open: true, till: '20:00', load: ['FILLING', '17:45'], group: 'MID', kind: 'BEAUTY_PARLOUR', knownFor: ['Threading', 'Facial'], prices: [{ name: 'Threading', paise: 6000 }, { name: 'Facial', paise: 120000 }], more: 14 },
  { id: 'c', name: 'City Cuts Men’s Salon', area: 'Sainikpuri, 2nd Avenue', photo: front.city, rating: [4.3, 210], km: 1.6, open: true, till: '21:30', load: ['MANY', '17:00'], group: 'POCKET', kind: 'MENS_SALON', prices: [{ name: 'Haircut', paise: 15000 }, { name: 'Beard trim', paise: 8000 }], more: 5, deal: { name: 'Haircut', paise: 12000 } },
  { id: 'd', name: 'Mint & Rose', area: 'AS Rao Nagar, Radhika Road', photo: front.mint, rating: [4.7, 388], km: 4.2, open: true, till: '20:30', load: ['FULL', '10:00'], group: 'HIGHER', kind: 'UNISEX_SALON', brand: ['Mint & Rose', 12], knownFor: ['Hair colour', 'Bridal make-up'], prices: [{ name: 'Haircut', paise: 90000 }, { name: 'Facial', paise: 280000 }], more: 31 },
  { id: 'f', name: 'Peacock Hair Studio', area: 'Alwal, Temple Road', photo: front.peacock, rating: null, km: 6.1, open: false, group: null, kind: 'BEAUTY_PARLOUR', knownFor: ['Bridal make-up'], prices: [{ name: 'Bridal make-up', paise: 1200000, from: true }], more: 2 },
  { id: 'e', name: 'Nawab Grooming Lounge', area: 'Banjara Hills, Road No. 12', photo: front.nawab, rating: [4.9, 57], km: 15.3, open: 'opens', till: '18:00', load: ['MANY', '18:00'], group: 'HIGHER', kind: 'MENS_SALON', knownFor: ['Clean shave'], prices: [{ name: 'Haircut', paise: 150000 }, { name: 'Clean shave', paise: 80000 }], more: 12 },
]
export interface Person { id: string; name: string; photo: string | null; woman?: boolean; best: string[] }
export const PEOPLE: Person[] = [
  { id: 'lakshmi', name: 'Lakshmi', woman: true, best: ['Facial', 'Threading'], photo: face({ woman: true, style: 'bun', top: '#a3273f', bg: '#f0c9a8', bindi: true }) },
  { id: 'ravi', name: 'Ravi', best: ['Beard trim', 'Haircut'], photo: face({ style: 'side', beard: true, top: '#27365f', bg: '#bcd3e6' }) },
  { id: 'suresh', name: 'Suresh', best: ['Hair colour'], photo: face({ style: 'short', skin: '#8f5a3a', top: '#7a5a2a', bg: '#d8dfb8' }) },
  { id: 'fatima', name: 'Fatima', woman: true, best: ['Hair colour', 'Waxing'], photo: face({ woman: true, style: 'long', skin: '#c98d63', top: '#2f6f6a', bg: '#e3c3d6' }) },
  { id: 'imran', name: 'Imran', best: ['Clean shave'], photo: face({ style: 'curl', skin: '#a96c47', top: '#c5563f', bg: '#c3ded4' }) },
  { id: 'deepa', name: 'Deepa', woman: true, best: ['Mehendi'], photo: face({ woman: true, style: 'curl', skin: '#9c6340', top: '#b8862d', bg: '#cfc6ea', bindi: true }) },
  { id: 'anil', name: 'Anil', best: [], photo: null },
  { id: 'kavitha', name: 'Kavitha', woman: true, best: ['Pedicure'], photo: face({ woman: true, style: 'long', skin: '#b97a50', top: '#6d4a8e', bg: '#f1d79e', bindi: true }) },
]
const w: [WorkKind, string, string][] = [['fade', 'Haircut', '#4d6a80'], ['bun', 'Bridal make-up', '#8a4a3c'], ['bob', 'Haircut', '#5f7a62'], ['long', 'Hair colour', '#6d4a5e'], ['mehendi', 'Mehendi', '#3f6a66'], ['braid', 'Bridal make-up', '#5a5f8a'], ['curls', 'Hair spa', '#7a6a45'], ['nails', 'Manicure', '#46607c'], ['fade', 'Haircut', '#7a5040'], ['bob', 'Hair colour', '#6a557a'], ['bun', 'Hair spa', '#486f58'], ['long', 'Hair straightening', '#80604c']]
export const WORK = w.map(([k, service, bg], i) => ({ id: `w${i}`, service, url: work(k, bg) }))
export const SERVICES: (P & { min: number })[] = [
  { name: 'Haircut', paise: 25000, min: 30 }, { name: 'Beard trim', paise: 15000, min: 20 }, { name: 'Facial', paise: 90000, min: 45 }, { name: 'Threading', paise: 5000, min: 15 }, { name: 'Hair colour', paise: 120000, from: true, min: 90 }, { name: 'Head massage', paise: 20000, min: 20 },
]
export const ADDRESS = 'Shop 4, Main Road, Yapral, Hyderabad 500087'
export const PHONE = '+91 98480 12345'
