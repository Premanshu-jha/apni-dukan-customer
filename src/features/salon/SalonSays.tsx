import { useId, type ReactNode } from 'react'
import type { SalonDetails } from '../../api/types'
import { LineIcon } from '../../components/LineIcon'
import { ServiceCircle } from '../../components/ServiceRow'
import { useT, wholeTimes } from '../../i18n'
import { serviceName } from '../../lib/serviceName'

/** "Good to know", in the order it is shown. "Women staff" isn't here: it stands under the three buttons (WomenStaff). */
const GOOD: Record<string, string> = {
  WOMEN_ONLY: 'page.womenOnly',
  WOMEN_ROOM: 'page.womenRoom',
  AC: 'page.ac',
  PARKING: 'page.parking',
  CHILDREN: 'page.children',
  NO_STEPS: 'page.noSteps',
}
/** The ready lines this app has words for; any other isn't shown (never a code on the screen). */
const READY = ['ready1', 'ready2', 'ready3', 'ready4', 'ready5']

/** What the salon stands for, in the reader's language when it is a ready line, as typed when it is the owner's own; null: nothing to show. */
export function saysLine(says: SalonDetails['says'], t: (key: string) => string): string | null {
  if (says?.ownWords) return wholeTimes(says.ownWords)
  return says?.readyLine && READY.includes(says.readyLine) ? t(`says.${says.readyLine}`) : null
}

const Small = ({ id, children }: { id: string; children: ReactNode }) => (
  <h3 id={id} className="text-sm text-muted">
    {children}
  </h3>
)

/**
 * "The salon says": what it stands for, what it is known for (a tap ticks that service and goes to it) and what is good to know.
 * The salon's own words, never mixed with what customers say. A part it didn't tell isn't shown; nothing told: no box at all.
 */
export function SalonSays({ salon: s, onKnownFor }: { salon: Pick<SalonDetails, 'says' | 'knownFor' | 'goodToKnow'>; onKnownFor: (serviceId: string) => void }) {
  const t = useT()
  const id = useId()
  const line = saysLine(s.says, t)
  const known = s.knownFor ?? []
  const good = Object.keys(GOOD).filter((g) => s.goodToKnow?.includes(g))
  if (!line && known.length === 0 && good.length === 0) return null
  return (
    <section aria-labelledby={id} className="flex flex-col gap-2.5 rounded-2xl border border-line bg-surface p-3.5">
      <h2 id={id} className="flex items-center gap-2.5 font-semibold">
        <span aria-hidden className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-raised text-link">
          <LineIcon name="salon" size={18} />
        </span>
        {t('page.salonSays')}
      </h2>
      {line && <p className="font-display text-lg leading-snug font-semibold break-words">{line}</p>}
      {known.length > 0 && (
        <div className="flex flex-col gap-2">
          <Small id={`${id}-known`}>{t('page.knownFor')}</Small>
          {/* Three across while their words fit, fewer with large text or long words */}
          <ul aria-labelledby={`${id}-known`} className="flex flex-wrap gap-2">
            {known.map((k) => (
              <li key={k.serviceId} className="min-w-min flex-[1_1_5.25rem]">
                <button
                  type="button"
                  onClick={() => onKnownFor(k.serviceId)}
                  className="flex h-full min-h-[5.5rem] w-full flex-col items-center gap-1 rounded-xl border border-edge bg-raised px-1.5 py-2 text-center text-sm leading-tight font-semibold active:bg-line"
                >
                  <ServiceCircle service={k} />
                  <span className="my-auto max-w-full break-words">{serviceName(k.name)}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      {good.length > 0 && (
        <div className="flex flex-col gap-2">
          <Small id={`${id}-good`}>{t('page.goodToKnow')}</Small>
          <ul aria-labelledby={`${id}-good`} className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
            {good.map((g) => (
              <li key={g} className="inline-flex min-h-7 items-center gap-1.5 text-sm">
                <span className="text-link">
                  <LineIcon name="check" size={18} />
                </span>
                {t(GOOD[g])}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  )
}
