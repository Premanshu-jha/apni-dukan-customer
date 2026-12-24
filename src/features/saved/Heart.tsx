const HEART = 'M12 20.5S3.5 15.6 3.5 9.3A4.7 4.7 0 0 1 12 6.5a4.7 4.7 0 0 1 8.5 2.8c0 6.3-8.5 11.2-8.5 11.2Z'

/** The heart of "Save": filled once saved. Hidden from screen readers: the words beside it, or its button, say it. */
export function Heart({ on = false, size = 22 }: { on?: boolean; size?: number }) {
  return (
    <svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" width={size} height={size} className="shrink-0" fill={on ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth={1.9} strokeLinejoin="round">
      <path d={HEART} />
    </svg>
  )
}
