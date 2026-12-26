import { useQueryClient } from '@tanstack/react-query'
import { useState, type ReactNode } from 'react'
import { listedSalon } from '../../api/cityList'
import type { SalonDetails } from '../../api/types'
import { LineIcon } from '../../components/LineIcon'
import { Facts } from '../../components/look'
import { Rating } from '../../components/Rating'
import { Button, Sheet } from '../../components/ui'
import { useT } from '../../i18n'
import { isApp } from '../../lib/platform'
import { groupWords, kindWords } from '../../lib/salonFilters'
import { hoursToday, kmBetween, kmText, nextFreeText, pillOf } from '../../lib/salonCard'
import { tagText } from '../../lib/ratings'
import { salonLink, shareText } from '../../lib/shareLink'
import { useLocation as useLocationStore } from '../../store/location'
import { Heart } from '../saved/Heart'
import type { useSalonSave } from '../saved/saving'

/**
 * The facts to decide by, right under the photo: rating, price group and kind; what customers say; open or closed, how far, and
 * the next free time. The next free time is as the city's list gave it a moment ago (the salon's page doesn't
 * tell it): opened from a link, it is left out.
 */
export function SalonFacts({ salon: s, now, bookable }: { salon: SalonDetails; now: number; /** Not paused, and taking bookings */ bookable: boolean }) {
  const t = useT()
  const qc = useQueryClient()
  const chosen = useLocationStore((x) => x.chosen)
  const place = useLocationStore((x) => x.place)
  const [telling, setTelling] = useState(false)
  const listed = listedSalon(qc, s.id)?.salon
  const group = groupWords(s.priceGroup ?? listed?.priceGroup)
  const kind = kindWords(s.category, true)
  const from = chosen ?? place
  const km = from ? kmBetween(from, { lat: s.latitude, lng: s.longitude }) : null
  const today = hoursToday(s, now)
  const open = today && pillOf(today, now)
  const free = bookable && listed?.load?.nextFree && Date.parse(listed.load.nextFree) > now ? nextFreeText(listed.load, new Date(now)) : null
  const [saysBefore, saysAfter = ''] = t('page.customersLine').split('{tags}')
  return (
    <>
      <div className="flex flex-wrap items-center gap-x-1.5 text-[0.9375rem] leading-snug">
        {s.rating && <Rating rating={s.rating} loud />}
        {group && (
          <>
            {s.rating && <Dot />}
            <button type="button" aria-haspopup="dialog" onClick={() => setTelling(true)} className="-my-2.5 inline-flex min-h-11 items-center font-semibold text-link underline decoration-dotted underline-offset-4">
              {t(group)}
            </button>
          </>
        )}
        {kind && (
          <>
            {(s.rating || group) && <Dot />}
            <span className="text-muted">{t(kind)}</span>
          </>
        )}
      </div>
      {s.brand && (
        <p className="text-sm break-words text-muted">
          {[s.brand.name, s.brand.branchName, s.brand.branches > 1 ? t('look.branchOf', { count: s.brand.branches }) : null].filter(Boolean).join(' · ')}
        </p>
      )}
      {s.rating && s.rating.tags.length > 0 && (
        // One line: a tag that doesn't fit whole falls to a second line that isn't shown (a screen reader still reads it)
        <p className="flex h-[1.4em] flex-wrap overflow-hidden text-sm leading-snug">
          <span className="whitespace-pre text-muted">{saysBefore}</span>
          {s.rating.tags.map((tag, i) => (
            <span key={tag.tag} className="whitespace-pre">
              {i > 0 && ' · '}
              {tagText(tag.tag, tag.label)} <span className="text-muted">({tag.count})</span>
            </span>
          ))}
          {saysAfter}
        </p>
      )}
      {(open || km !== null || free) && (
        <Facts className="text-sm leading-snug">
          {open && <span className={`font-semibold ${today.openNow ? 'text-good' : 'text-muted'}`}>{open.rest}</span>}
          {km !== null && <span className="whitespace-nowrap">{t('list.km', { km: kmText(km) })}</span>}
          {free && <span className="font-semibold">{free}</span>}
        </Facts>
      )}
      {group && (
        <Sheet open={telling} title={t(group)} onClose={() => setTelling(false)}>
          <div className="flex flex-col gap-4">
            <p>{t('page.priceGroupMeans')}</p>
            <Button variant="secondary" onClick={() => setTelling(false)}>
              {t('common.close')}
            </Button>
          </div>
        </Sheet>
      )}
    </>
  )
}
const Dot = () => (
  <span aria-hidden className="text-muted">
    ·
  </span>
)

const ACTION = 'flex min-h-12 min-w-0 flex-wrap content-center items-center justify-center gap-x-1 rounded-xl border border-edge bg-raised px-0.5 py-1.5 text-center text-[0.9375rem] font-semibold active:bg-line'

/** Directions, Share, Save: three of one size under the facts, never on the photo. With an older backend that can't save, two. */
export function SalonActions({ salon: s, save }: { salon: SalonDetails; save: ReturnType<typeof useSalonSave> }) {
  const t = useT()
  const [shared, setShared] = useState<'copied' | 'failed' | null>(null)
  const share = async () => {
    const came = await shareText(s.name, t('page.shareText', { salon: s.name, link: salonLink(s.id) }))
    setShared(came === 'done' ? null : came)
    if (came !== 'done') window.setTimeout(() => setShared(null), 3000)
  }
  const directions: ReactNode = (
    <>
      <span className="text-link">
        <LineIcon name="pin" size={20} />
      </span>
      {t('page.directions')}
    </>
  )
  return (
    <div className="flex flex-col gap-2">
      <div className={`grid gap-2 ${save.saved === undefined ? 'grid-cols-2' : 'grid-cols-3'}`}>
        {s.mapLink ? (
          // Until our own map: Google's, in the phone's browser or its app
          <a href={s.mapLink} {...(isApp() ? {} : { target: '_blank', rel: 'noopener noreferrer' })} className={ACTION}>
            {directions}
          </a>
        ) : (
          // No pin on the map: its address in words
          <a href="#address-title" className={ACTION} onClick={(e) => { e.preventDefault(); document.getElementById('address-title')?.scrollIntoView({ block: 'start' }) }}>
            {directions}
          </a>
        )}
        <button type="button" onClick={() => void share()} className={ACTION}>
          <span className="text-link">
            <LineIcon name={shared === 'copied' ? 'check' : 'share'} size={20} />
          </span>
          <span aria-live="polite">{shared === 'copied' ? t('bookings.copied') : t('page.share')}</span>
        </button>
        {save.saved !== undefined && (
          <button
            ref={save.heart}
            type="button"
            aria-pressed={save.saved}
            aria-label={t(save.saved ? 'saved.savedAria' : 'saved.saveAria')}
            aria-busy={save.busy || undefined}
            onClick={() => save.set(!save.saved)}
            className={ACTION}
          >
            <span className="text-link">
              <Heart on={save.saved} size={20} />
            </span>
            {t(save.saved ? 'saved.saved' : 'saved.save')}
          </button>
        )}
      </div>
      {shared === 'failed' && (
        <p role="alert" className="text-sm text-bad">
          {t('page.shareFailed')}
        </p>
      )}
    </div>
  )
}
