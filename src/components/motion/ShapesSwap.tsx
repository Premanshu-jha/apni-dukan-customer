import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { fade, still } from './move'

/**
 * Grey shapes while something is read for the first time, then the content in their place: both cross in `ms`, nothing moves up or
 * down. The content is laid out whole from its first frame and takes taps at once. Only the change from `loading` to not plays, so
 * a refresh, a poll or a return to kept data never does. Words in the shapes (`data-words`) go in 50 ms: two texts never lie over
 * each other.
 * @param as        the content's own element, with `className`; the shapes lie over it with the same class
 * @param className also gives the space between the parts, as the parent did
 * @param instantWithin  data that comes this soon is simply there (0: always crosses)
 */
export function ShapesSwap({ loading, shapes, ms = 200, instantWithin = 0, as: Tag = 'div', grow = false, className = '', children }: {
  loading: boolean
  shapes: ReactNode
  ms?: number
  instantWithin?: number
  as?: 'div' | 'main'
  /** Takes the room left in its column */
  grow?: boolean
  className?: string
  children?: ReactNode
}) {
  const content = useRef<HTMLElement>(null)
  const over = useRef<HTMLDivElement>(null)
  // The shapes shown last: the caller may no longer have them when the content comes
  const last = useRef<ReactNode>(null)
  const since = useRef(0)
  const [was, setWas] = useState(loading)
  const [leaving, setLeaving] = useState<ReactNode>(null)
  if (was !== loading) {
    setWas(loading)
    setLeaving(!loading && !still() && performance.now() - since.current >= instantWithin ? last.current : null)
  }
  useLayoutEffect(() => {
    if (loading) last.current = shapes
  })
  useLayoutEffect(() => {
    if (loading) since.current = performance.now()
  }, [loading])
  useLayoutEffect(() => {
    const [box, grey] = [content.current, over.current]
    if (leaving === null || !box || !grey) return
    let gone = false
    for (const words of grey.querySelectorAll<HTMLElement>('[data-words]')) void fade(words, 0, 50)
    void fade(grey, 0, ms)
    void fade(box, 1, ms, 0).then(() => {
      if (gone) return
      // At rest it is a plain part of the page again
      box.style.opacity = ''
      setLeaving(null)
    })
    return () => {
      gone = true
    }
  }, [leaving, ms])
  return (
    <div className={`relative flex min-w-0 flex-col ${grow ? 'flex-1' : ''}`}>
      <Tag ref={content as never} className={className}>
        {loading ? shapes : children}
      </Tag>
      {leaving !== null && (
        <div ref={over} aria-hidden inert className={`pointer-events-none absolute inset-x-0 top-0 z-[5] ${className}`}>
          {leaving}
        </div>
      )}
    </div>
  )
}
