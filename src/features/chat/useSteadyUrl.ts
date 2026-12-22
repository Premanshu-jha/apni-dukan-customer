import { useState } from 'react'

/**
 * A file's link that keeps still: each read of the chat may bring a newer one, and taking it would start a playing
 * voice message or video over. The first is used until it stops working; then the newest, and if that is the same one a
 * fresh one is asked for (once for each link).
 */
export function useSteadyUrl(url: string, askAgain: () => void): { src: string; broken: () => void } {
  const [src, setSrc] = useState(url)
  const [dead, setDead] = useState<string | null>(null)
  if (dead === src && url !== src) setSrc(url)
  return {
    src,
    broken: () => {
      if (dead === src) return
      setDead(src)
      if (url === src) askAgain()
    },
  }
}
