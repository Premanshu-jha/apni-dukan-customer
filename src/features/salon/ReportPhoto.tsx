import { useState } from 'react'
import { Link } from 'react-router'
import { isApiError } from '../../api/errors'
import { useReportPhoto } from '../../api/salons'
import type { PhotoReport, WorkPhoto } from '../../api/types'
import { LineIcon } from '../../components/LineIcon'
import { Photo, TEXT_LINK } from '../../components/look'
import { LOADER, STEP_BACK } from '../../components/movements'
import { Banner, Button, Sheet } from '../../components/ui'
import { useT } from '../../i18n'
import { chatLink } from '../help/helpLink'

const WHY: Array<{ reason: PhotoReport; words: string }> = [
  { reason: 'ME', words: 'report.me' },
  { reason: 'NUDITY_OR_FAKE', words: 'report.nudityOrFake' },
  { reason: 'UNDER_18', words: 'report.under18' },
  { reason: 'NOT_THEIRS', words: 'report.notTheirs' },
  { reason: 'OTHER', words: 'report.other' },
]

type Done = 'hidden' | 'willLook' | 'already' | 'gone'

/**
 * "What's wrong?" with one work photo: one choice, then Send. What happens to the photo is the server's to decide, and only its
 * answer is shown: hidden at once, our team will look, or told before. Not sent: the choice stays, Send tries again.
 */
export function ReportPhoto({ salonId, salon, photo, onClose }: { salonId: string; salon: string; photo: WorkPhoto; onClose: () => void }) {
  const t = useT()
  const send = useReportPhoto(salonId)
  const [reason, setReason] = useState<PhotoReport | null>(null)
  const done: Done | null = send.data
    // Hidden is what matters most to them, also when they told us of it before
    ? send.data.hidden ? 'hidden' : send.data.already ? 'already' : 'willLook'
    : isApiError(send.error, 'PHOTO_NOT_FOUND') ? 'gone' : null
  const off = done === 'hidden' || done === 'gone'
  const small = 'h-20 w-20 shrink-0 rounded-xl'

  if (done) {
    return (
      <Sheet stepBack={STEP_BACK} key="done" open title={t('page.photoWrong')} onClose={onClose}>
        <div className="flex flex-col gap-5">
          <div className="flex items-center gap-4">
            {off ? (
              <span aria-hidden className={`flex items-center justify-center bg-raised text-muted ${small}`}>
                <LineIcon name="lock" size={30} />
              </span>
            ) : (
              <Thumb photo={photo} className={small} />
            )}
            <p role="status" className="min-w-0 leading-snug">
              {t(`report.${done}`)}
            </p>
          </div>
          <Button variant="secondary" onClick={onClose}>
            {t('common.close')}
          </Button>
        </div>
      </Sheet>
    )
  }
  // Past ten photos a day: said once, with the chat for the rest (trying again wouldn't help)
  const tooMany = isApiError(send.error, 'TOO_MANY_REQUESTS')
  return (
    <Sheet stepBack={STEP_BACK} key="ask" open title={t('report.title')} onClose={onClose}>
      <div className="flex flex-col gap-4">
        <Thumb photo={photo} className={small} />
        <div role="radiogroup" aria-label={t('report.title')} className="flex flex-col gap-2">
          {WHY.map(({ reason: r, words }, i) => {
            const on = reason === r
            return (
              <button
                key={r}
                type="button"
                role="radio"
                aria-checked={on}
                // A radio group: one tab stop, the arrow keys move and choose
                tabIndex={on || (reason === null && i === 0) ? 0 : -1}
                onClick={() => setReason(r)}
                onKeyDown={(e) => {
                  const step = e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1 : e.key === 'ArrowUp' || e.key === 'ArrowLeft' ? -1 : 0
                  if (!step) return
                  e.preventDefault()
                  const next = (i + step + WHY.length) % WHY.length
                  setReason(WHY[next].reason)
                  ;(e.currentTarget.parentElement?.children[next] as HTMLElement | undefined)?.focus()
                }}
                className={`flex min-h-12 items-center gap-3 rounded-xl border px-3.5 py-2 text-left leading-snug ${on ? 'border-brand bg-brand-deep font-semibold text-brand-deep-ink' : 'border-edge bg-bg'}`}
              >
                <span aria-hidden className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${on ? 'border-white' : 'border-muted'}`}>
                  {on && <span className="h-2.5 w-2.5 rounded-full bg-white" />}
                </span>
                <span className="min-w-0 break-words">{t(words)}</span>
              </button>
            )
          })}
        </div>
        {send.isError && (
          <Banner tone="bad">
            {tooMany ? (
              <>
                {t('report.tooMany')}{' '}
                <Link to={chatLink({ topic: 'SALON_PROBLEM', text: `${t('guide.aboutSalon', { name: salon })}\n` })} className={TEXT_LINK}>
                  {t('page.tellUsChat')}
                </Link>
              </>
            ) : (
              t('report.notSent')
            )}
          </Banner>
        )}
        {/* Always in sight: on a low screen with large text the choices filled it, and nothing showed that Send is below */}
        {!tooMany && (
          <div className="sticky -bottom-5 -mx-5 -mb-5 bg-surface px-5 pt-2 pb-5 shadow-bar-up">
            <Button className="w-full" progress={LOADER} busy={send.isPending} disabled={reason === null} onClick={() => reason && send.mutate({ photoId: photo.id, reason })}>
              {t('report.send')}
            </Button>
          </div>
        )}
      </div>
    </Sheet>
  )
}

function Thumb({ photo, className }: { photo: WorkPhoto; className: string }) {
  return <Photo urls={[photo.smallUrl, photo.url]} className={`${className} object-cover`} instead={<span aria-hidden className={`block bg-raised ${className}`} />} />
}
