import { Link } from 'react-router'
import { useEffect, useRef, useState } from 'react'
import { useRateVisit } from '../../api/bookings'
import { fieldError, isApiError, messageOf } from '../../api/errors'
import type { Booking, RatingTag } from '../../api/types'
import { LineIcon } from '../../components/LineIcon'
import { Banner, Button, Card, Chip } from '../../components/ui'
import { useT } from '../../i18n'
import { chatLink } from '../help/helpLink'
import { dateTimeIst } from '../../lib/ist'
import { isWalkInVisit } from '../bookings/walkIn'
import { canRate, MAX_COMMENT, TAGS, tagText } from '../../lib/ratings'

/** The key of the word for each number of stars (translated where shown). */
const WORDS = ['', 'ratings.wordPoor', 'ratings.wordNotGreat', 'ratings.wordOkay', 'ratings.wordGood', 'ratings.wordExcellent']

/**
 * Rating a completed visit (and changing the rating until `rateUntil`): stars, what went well, and a comment only the
 * salon sees. After `rateUntil` the rating stays as it was, read only.
 * @param focus opened from the "How was your visit?" message: the card is scrolled to and its first star focused
 */
export function RateVisit({ booking, focus }: { booking: Booking; focus: boolean }) {
  const t = useT()
  const rate = useRateVisit()
  const mine = booking.rating
  const [editing, setEditing] = useState(mine === null)
  const [stars, setStars] = useState(mine?.stars ?? 0)
  const [tags, setTags] = useState<RatingTag[]>(mine?.tags ?? [])
  const [comment, setComment] = useState(mine?.comment ?? '')
  const [saved, setSaved] = useState(false)
  const first = useRef<HTMLButtonElement | null>(null)
  const [now] = useState(Date.now)
  const open = canRate(booking.rateUntil, now) && !isApiError(rate.error, 'RATING_CLOSED')
  const commentError = fieldError(rate.error, 'comment')

  useEffect(() => {
    if (focus && open && first.current) {
      first.current.scrollIntoView({ block: 'center' })
      first.current.focus()
    }
  }, [focus, open])

  if (!open && !mine) {
    // Closed while the form was open: say so, rather than the form just vanishing
    return isApiError(rate.error, 'RATING_CLOSED') ? <Banner tone="warn">{messageOf(rate.error)}</Banner> : null
  }

  if (mine && (!editing || !open)) {
    return (
      <Card className="flex flex-col gap-2">
        <p className="font-semibold">{t('ratings.yourRating')}</p>
        <p role="img" aria-label={t('ratings.starsOutOf5', { count: mine.stars })} className="flex gap-1 text-accent">
          {[1, 2, 3, 4, 5].map((n) => (
            <span key={n} className={n <= mine.stars ? '' : 'text-edge'}>
              <LineIcon name="star" size={26} />
            </span>
          ))}
        </p>
        {mine.tags.length > 0 && (
          <p className="text-sm text-muted">{mine.tags.map((tg) => tagText(tg)).join(' · ')}</p>
        )}
        {mine.comment && <p className="break-words text-sm">“{mine.comment}”</p>}
        {saved && <Banner tone="good">{t('ratings.thanks')}</Banner>}
        {/* A bad visit, saved: the comment went to the salon only, so say that Clozest can act too */}
        {mine.stars <= 2 && (
          <p className="rounded-xl bg-raised px-3 py-2 text-sm">
            {t('ratings.badVisit')}{' '}
            <Link
              className="font-semibold text-link underline"
              // A walk-in visit the account was asked to rate is linked like a booking (the backend takes its id for that
              // account); it has no number, so its words name the visit by salon and day
              to={isWalkInVisit(booking)
                ? chatLink({ topic: 'SALON_PROBLEM', booking: booking.id, text: t('bookings.walkInHelpText', { salon: booking.salonName, when: dateTimeIst(booking.startsAt) }) })
                : chatLink({ topic: 'SALON_PROBLEM', booking: booking.id, text: t('ratings.badVisitText', { no: booking.bookingNo ?? '', salon: booking.salonName }) })}
            >
              {t('ratings.tellClozest')}
            </Link>
          </p>
        )}

        {open && (
          <Button variant="secondary" onClick={() => setEditing(true)}>
            {t('ratings.changeRating')}
          </Button>
        )}
        {open && <p className="text-xs text-muted">{t('ratings.changeUntil', { when: dateTimeIst(booking.rateUntil!) })}</p>}
      </Card>
    )
  }

  const save = () =>
    rate.mutate(
      { id: booking.id, rating: { stars, tags, comment: comment.trim() || null } },
      {
        onSuccess: () => {
          setEditing(false)
          setSaved(true)
        },
      },
    )

  return (
    <Card className="flex flex-col gap-3">
      <div>
        <p className="font-semibold">{t('ratings.howWasVisit')}</p>
        <p className="text-sm text-muted">{t('ratings.helpsOthers', { salon: booking.salonName })}</p>
      </div>
      <div role="radiogroup" aria-label={t('ratings.stars')} className="flex gap-1">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            ref={n === 1 ? first : undefined}
            type="button"
            role="radio"
            aria-checked={stars === n}
            aria-label={t('ratings.starCount', { count: n })}
            // A radio group: one tab stop (the chosen star, else the first), arrow keys move and choose
            tabIndex={stars === n || (stars === 0 && n === 1) ? 0 : -1}
            onClick={() => setStars(n)}
            onKeyDown={(e) => {
              const step = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -1 : 0
              if (!step) return
              e.preventDefault()
              const next = ((n - 1 + step + 5) % 5) + 1
              setStars(next)
              ;(e.currentTarget.parentElement?.children[next - 1] as HTMLElement | undefined)?.focus()
            }}
            // Five equal shares of the card: at a 360 px phone with the text at 130%, five fixed 3 rem stars were wider than the screen
            className={`flex min-h-12 min-w-0 flex-1 items-center justify-center ${n <= stars ? 'text-accent' : 'text-edge'}`}
          >
            <LineIcon name="star" size={42} />
          </button>
        ))}
      </div>
      {stars > 0 && <p className="text-sm text-muted">{t(WORDS[stars])}</p>}
      <div role="group" aria-label={t('ratings.whatWentWell')} className="flex flex-wrap gap-2">
        {TAGS.map((tg) => (
          <Chip
            key={tg.tag}
            selected={tags.includes(tg.tag)}
            onClick={() => setTags(tags.includes(tg.tag) ? tags.filter((x) => x !== tg.tag) : [...tags, tg.tag])}
          >
            {tagText(tg.tag)}
          </Chip>
        ))}
      </div>
      <label className="flex flex-col gap-2 text-sm">
        <span className="font-medium text-muted">{t('ratings.commentLabel')}</span>
        <textarea
          value={comment}
          maxLength={MAX_COMMENT}
          rows={3}
          onChange={(e) => setComment(e.target.value)}
          aria-invalid={commentError ? true : undefined}
          aria-describedby={commentError ? 'rate-comment-error' : undefined}
          className="rounded-xl border border-edge bg-surface p-3 text-base text-ink focus:border-brand focus:outline-none"
        />
        {commentError && (
          <span id="rate-comment-error" className="text-sm text-bad">
            {t('ratings.commentError', { error: commentError })}
          </span>
        )}
        <span className="self-end text-xs text-muted">
          {comment.length}/{MAX_COMMENT}
        </span>
      </label>
      {rate.isError && !commentError && <Banner tone="bad">{messageOf(rate.error)}</Banner>}
      <Button busy={rate.isPending} disabled={stars === 0} onClick={save}>
        {mine ? t('ratings.saveRating') : t('ratings.sendRating')}
      </Button>
      {mine && (
        <Button
          variant="secondary"
          onClick={() => {
            // The next "Change rating" starts from the saved rating, not from these abandoned changes
            setStars(mine.stars)
            setTags(mine.tags)
            setComment(mine.comment ?? '')
            rate.reset()
            setEditing(false)
          }}
        >
          {t('ratings.keepRating')}
        </Button>
      )}
    </Card>
  )
}
