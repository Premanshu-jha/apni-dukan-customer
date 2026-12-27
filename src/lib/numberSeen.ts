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

export function useSeenByCustomers(): SeenByCustomers {
  const [seen, setSeen] = useState<SeenByCustomers>('asking')
  useEffect(() => {
    let gone = false
    const timer = setTimeout(() => setSeen((s) => (s === 'asking' ? 'unknown' : s)), ASK_MS)
    authApi
      .me()
      // Missing: a server from before the question, which says nothing
      .then(({ customersSeePhone: c }): SeenByCustomers => (c === null ? 'unknown' : c ? 'yes' : 'no'), (): SeenByCustomers => 'unknown')
      .then((answer) => {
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
 * after "lost phone" every push to him goes nowhere.
 */
export const useNumberSeen = create<{ userId: string | null; tell: (userId: string) => void; done: () => void }>((set) => ({
  userId: storage.get(KEY),
  tell: (userId) => {
    storage.set(KEY, userId)
    set({ userId })
  },
  done: () => {
    storage.remove(KEY)
    set({ userId: null })
  },
}))
