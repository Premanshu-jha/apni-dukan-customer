/**
 * What was typed in Need help and My requests, kept until sent (per person and request). Signing out, or the session
 * ending, forgets all of it: on a shared phone the next person mustn't read it.
 */
/**
 * "Start a new request" on a closed request (My request): its subject and what they typed there, handed to Need help
 * once. It never replaces a draft of theirs: that stays, and they are asked whether to start this one instead.
 */
export const nextKey = (userId: string) => `ad.helpNext.${userId}`

export function forgetHelpDrafts() {
  try {
    const keys: string[] = []
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i)
      if (k && (k.startsWith('ad.helpDraft.') || k.startsWith('ad.helpNext.') || k.startsWith('ad.requestDraft.'))) keys.push(k)
    }
    keys.forEach((k) => window.localStorage.removeItem(k))
  } catch {
    /* storage blocked: nothing was kept */
  }
}
