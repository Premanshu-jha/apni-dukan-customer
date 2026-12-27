import { useEffect, useState } from 'react'
import { create } from 'zustand'
import { authApi } from '../api/auth'
import { storage } from './storage'

/**
 * Whether customers see the number this person signs in with (he owns a salon whose page shows it), asked from GET /auth/me: a sign-in
 * and a refresh say null, so never from the session. 'unknown': it couldn't be read, or took too long.
 */
export type SeenByCustomers = 'asking' | 'yes' | 'no' | 'unknown'

/** Changing the number never waits longer than this for the answer. */
export const ASK_MS = 4000

/** Missing: a server from before the question, which says nothing. */
const ask = (): Promise<SeenByCustomers> =>
  authApi.me().then(({ customersSeePhone: c }): SeenByCustomers => (c === null ? 'unknown' : c ? 'yes' : 'no'), (): SeenByCustomers => 'unknown')

export function useSeenByCustomers(): SeenByCustomers {
  const [seen, setSeen] = useState<SeenByCustomers>('asking')
  useEffect(() => {
    let gone = false
    const timer = setTimeout(() => setSeen((s) => (s === 'asking' ? 'unknown' : s)), ASK_MS)
    void ask().then((answer) => {
      // Late: only a yes still counts, so that nothing goes away under the finger
      if (!gone) setSeen((s) => (s === 'asking' || answer === 'yes' ? answer : s))
    })
    return () => {
      gone = true
      clearTimeout(timer)
    }
  }, [])
  return seen
}

const KEY = 'ad.numberSeen'

/**
 * Whom to tell that customers see his new number (features/profile/NumberSeen.tsx): kept on the phone until he says he has read it, as
 * after "lost phone" every push to him goes nowhere. `justSaid`: the server said so a moment ago, in this visit.
 */
export const useNumberSeen = create<{ userId: string | null; justSaid: boolean; tell: (userId: string) => void; done: () => void }>((set) => ({
  userId: storage.get(KEY),
  justSaid: false,
  tell: (userId) => {
    storage.set(KEY, userId)
    set({ userId, justSaid: true })
  },
  done: () => {
    storage.remove(KEY)
    set({ userId: null, justSaid: false })
  },
}))

/**
 * Whether to show it now. He may have chosen another number since (in the salon app), so what was kept is asked again: when the app is
 * opened with it, before it is shown, and each time he comes back to the app. Only a no takes it away; what can't be read keeps it.
 */
export function useStillSeen(): boolean {
  const [show, setShow] = useState(() => useNumberSeen.getState().justSaid)
  useEffect(() => {
    let gone = false
    const again = () => {
      void ask().then((answer) => {
        if (gone) return
        if (answer === 'no') useNumberSeen.getState().done()
        else setShow(true)
      })
    }
    const back = () => {
      if (document.visibilityState === 'visible') again()
    }
    if (!useNumberSeen.getState().justSaid) again()
    const timer = setTimeout(() => setShow(true), ASK_MS)
    document.addEventListener('visibilitychange', back)
    return () => {
      gone = true
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', back)
      useNumberSeen.setState({ justSaid: false })   // shown again later (signed in again): asked first
    }
  }, [])
  return show
}
