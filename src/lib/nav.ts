import { useEffect, useLayoutEffect, useRef } from 'react'
import { useLocation, useNavigate, useNavigationType, type NavigateFunction } from 'react-router'

/** How many app screens are behind this one in the tab's history (react-router keeps the index). */
export function screensBehind(): number {
  const idx = (window.history.state as { idx?: number } | null)?.idx
  return typeof idx === 'number' ? idx : 0
}

/**
 * Back to the screen that opened this one (so the phone's Back doesn't loop through the screens again), or, opened
 * straight from a link, on to `fallback` in its place.
 */
export function goBack(navigate: NavigateFunction, fallback: string, steps = 1): void {
  if (screensBehind() >= steps) void navigate(-steps)
  else void navigate(fallback, { replace: true })
}

/** The path of each screen in the tab's history, as far as this visit knows it. */
const trail: string[] = []
export function noteScreen(path: string): void {
  trail[screensBehind()] = path
}

/**
 * A step with nothing left to do here (Back to Pick a time after booking) sends on to `to`: back to it when it is the very screen before,
 * so that Back doesn't meet it twice; else in this one's place. Null: stay.
 */
export function useSendOn(to: string | null): void {
  const navigate = useNavigate()
  const sent = useRef(false)
  useEffect(() => {
    if (to === null || sent.current) return
    sent.current = true
    if (screensBehind() > 0 && trail[screensBehind() - 1] === to) void navigate(-1)
    else void navigate(to, { replace: true })
  }, [to, navigate])
}

/** What a screen hands to the one before it. */
let handed: { path: string; state: unknown } | null = null

/**
 * To `path` with something to say there. When that is the very screen before this one, back to it, so that Back doesn't meet the same
 * screen twice; else in this one's place.
 */
export function backWith(navigate: NavigateFunction, path: string, state: unknown): void {
  if (screensBehind() > 0 && trail[screensBehind() - 1] === path) {
    handed = { path, state }
    void navigate(-1)
  } else void navigate(path, { replace: true, state })
}

/** What was handed to this screen by backWith; once. */
export function takeHanded<T>(path: string): T | null {
  if (handed?.path !== path) return null
  const { state } = handed
  handed = null
  return state as T
}

/** The screen opens at its top, wherever the one before was scrolled to: what it is about stands there (the salon, its address). */
export function useOpensAtTop(): void {
  useLayoutEffect(() => {
    // Not returned: newer browsers answer a promise, which React would take for the clean-up
    void window.scrollTo(0, 0)
  }, [])
}

/**
 * As above, for a screen that is come back to: the phone's Back keeps its place, and so does a change of its address after it came. Its
 * grey shapes may be as tall as the screen before, which then no longer pulls the page up.
 */
export function useOpensAtTopUnlessBack(): void {
  const { pathname } = useLocation()
  const how = useNavigationType()
  useLayoutEffect(() => {
    if (how !== 'POP') void window.scrollTo(0, 0)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only another screen counts
  }, [pathname])
}
