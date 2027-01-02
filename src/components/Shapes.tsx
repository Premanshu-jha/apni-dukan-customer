import { useT } from '../i18n'

/**
 * What stands on a screen while it is read for the first time, in the size of what comes, so nothing jumps (motion/ShapesSwap.tsx
 * crosses them). Places of words are in rem and grow with the text; photos in px.
 */
const GREY = 'block animate-pulse bg-raised motion-reduce:animate-none'

/** Said once to a screen reader; the shapes themselves are hidden from it. */
export function LoadingSaid() {
  const t = useT()
  return (
    <span role="status" className="sr-only">
      {t('common.loading')}
    </span>
  )
}

/** So many cards of one height. `round`: a picture's place at the left, as a message has. */
export function CardShapes({ count, height, gap = 'gap-3', round = false }: { count: number; height: string; gap?: string; round?: boolean }) {
  return (
    <>
      <LoadingSaid />
      <span aria-hidden className={`flex flex-col ${gap}`}>
        {Array.from({ length: count }, (_, i) => (
          <span key={i} style={{ height }} className="flex gap-3 rounded-2xl border border-line bg-surface p-4">
            {round && <span className={`${GREY} h-9 w-9 shrink-0 rounded-full`} />}
            <span className="flex flex-1 flex-col gap-3">
              <span className="flex justify-between gap-3">
                <span className={`${GREY} h-4 w-1/2 rounded`} />
                <span className={`${GREY} h-4 w-1/5 rounded`} />
              </span>
              <span className={`${GREY} h-3.5 w-2/5 rounded`} />
              <span className={`${GREY} h-3.5 w-3/5 rounded`} />
            </span>
          </span>
        ))}
      </span>
    </>
  )
}

/** A line with a button at its end, as high as the button. */
export function LineShape() {
  return (
    <span aria-hidden className="flex h-12 items-center justify-between">
      <span className={`${GREY} h-3.5 w-1/5 rounded`} />
      <span className={`${GREY} h-3.5 w-1/4 rounded`} />
    </span>
  )
}

/** One booking: its ticket, three lines, a button. */
export function BookingShapes() {
  return (
    <>
      <LoadingSaid />
      <span aria-hidden className="flex flex-col gap-3">
        <span className={`${GREY} h-[17.1rem] rounded-2xl`} />
        <span className={`${GREY} h-4 w-3/4 rounded`} />
        <span className={`${GREY} h-4 w-1/2 rounded`} />
        <span className={`${GREY} h-4 w-2/3 rounded`} />
        <span className={`${GREY} h-12 rounded-xl`} />
      </span>
    </>
  )
}

/** Three rows of three times, in the real grid, under the words that say what is being done. */
export function TimeShapes() {
  const t = useT()
  return (
    <div className="flex flex-col gap-2">
      <p role="status" data-words className="text-sm text-muted">
        {t('salon.checkingTimes')}
      </p>
      <span aria-hidden className="grid grid-cols-[repeat(auto-fill,minmax(6rem,1fr))] gap-2">
        {Array.from({ length: 9 }, (_, i) => (
          <span key={i} className={`${GREY} h-[52px] rounded-xl`} />
        ))}
      </span>
    </div>
  )
}

/** Confirm: what is booked, in one card. Its button's place is ConfirmButtonShape, in the bar at the foot. */
export function ConfirmShapes() {
  return (
    <>
      <LoadingSaid />
      <span aria-hidden className={`${GREY} h-[20.7rem] rounded-2xl`} />
    </>
  )
}
export function ConfirmButtonShape() {
  return <span aria-hidden className={`${GREY} h-12 rounded-xl`} />
}

/** The price tabs' row: four words. */
export function TabShapes() {
  return (
    <span aria-hidden className="flex h-12 items-center gap-6 overflow-hidden px-5">
      {['w-6', 'w-24', 'w-20', 'w-24'].map((w, i) => (
        <span key={i} className={`${GREY} h-4 shrink-0 rounded ${w}`} />
      ))}
    </span>
  )
}
