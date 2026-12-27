/**
 * A loyalty reward's last day (yyyy-MM-dd, India), once loyalty has ended at its salon: good all of that day. Missing (undefined or
 * null): it has none, or the server doesn't say it, and then no day is said anywhere. Never worked out from `rewardEnds`, the midnight
 * after it.
 */
export type LastDay = string | null | undefined

/** Not over yet, as far as is known: a page left open past midnight says nothing of a reward that ended meanwhile. */
export const goodOn = (lastDay: LastDay, today: string): boolean => !lastDay || today <= lastDay

/** What to say at the times, where the count stood, once loyalty has ended (the server says for how long). */
export type EndedLine = { kind: 'visits' } | { kind: 'reward'; percent: number; day: string }

/** Null: nothing. A reward whose last day isn't known, or isn't over, is never said to have ended. */
export function endedLine(ended: { rewardPercent: number | null; rewardLastDay?: LastDay } | null | undefined, today: string): EndedLine | null {
  if (!ended) return null
  if (ended.rewardPercent == null) return { kind: 'visits' }
  return ended.rewardLastDay && ended.rewardLastDay < today ? { kind: 'reward', percent: ended.rewardPercent, day: ended.rewardLastDay } : null
}
