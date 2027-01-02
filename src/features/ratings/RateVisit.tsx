import { Link } from 'react-router'
import { useEffect, useId, useRef, useState } from 'react'
import { useRateVisit } from '../../api/bookings'
import { useSalon } from '../../api/salons'
import { fieldError, isApiError, messageOf } from '../../api/errors'
import type { Booking, PaidMore, RatingTag } from '../../api/types'
import { LineIcon } from '../../components/LineIcon'
import { TEXT_LINK } from '../../components/look'
import { LOADER } from '../../components/movements'
import { Banner, Button, Card, Chip } from '../../components/ui'
import { useT } from '../../i18n'
import { chatLink } from '../help/helpLink'
import { useShareSalon } from '../salon/useShareSalon'
import { dateTimeIst } from '../../lib/ist'
import { rupees } from '../../lib/money'
import { isWalkInVisit } from '../bookings/walkIn'
import { canRate, MAX_COMMENT, TAGS, tagText } from '../../lib/ratings'
import { serverNow } from '../../lib/serverClock'

/** The key of the word for each number of stars (translated where shown). */
const WORDS = ['', 'ratings.wordPoor', 'ratings.wordNotGreat', 'ratings.wordOkay', 'ratings.wordGood', 'ratings.wordExcellent']

/** "Did you pay more?": the answers, with their words. */
const PAID: Array<{ answer: PaidMore; words: string }> = [
  { answer: 'NO', words: 'ratings.paidNo' },
  { answer: 'YES', words: 'ratings.paidYes' },
  { answer: 'ADDED_SERVICE', words: 'ratings.paidAdded' },
]

/**
 * Right after a good rating (4 or 5 stars; after a bad visit the next thing she wants is help): the salon for a friend, in one tap. Only while the salon can be opened: a link to one that
 * has left Clozest helps nobody.
 */
function ShareAfterVisit({ salonId }: { salonId: string }) {
  const salon = useSalon(salonId)
  return salon.data && !isApiError(salon.error, 'SALON_NOT_FOUND') ? <ShareRow salon={salon.data} /> : null
}

function ShareRow({ salon }: { salon: { id: string; name: string } }) {
  const t = useT()
  const { shared, share } = useShareSalon(salon)
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-t border-line pt-3">
      <p className="min-w-0 flex-1 basis-40 leading-snug break-words">{t('ratings.shareSalon', { salon: salon.name })}</p>
      <Button variant="secondary" className="ml-auto" onClick={share}>
        <LineIcon name={shared === 'copied' ? 'check' : 'share'} size={20} />
        <span aria-live="polite">{shared === 'copied' ? t('bookings.copied') : t('page.share')}</span>
      </Button>
      {shared === 'failed' && (
        <p role="alert" className="w-full text-sm text-bad">
          {t('page.shareFailed')}
        </p>
      )}
    </div>
  )
}

/** What they had given so far. */
interface Unsent {
  stars: number
  tags: RatingTag[]
  comment: string
  paid: PaidMore | null
}
/** Ratings begun and not sent, by booking: still there after a look at the chat and back. Only while the app is open, never on the phone. */
const unsent = new Map<string, Unsent>()

/**
 * Rating a completed visit (and changing the rating until `rateUntil`): only the stars at first; after a tap on one what went
 * well, "Did you pay more?" where one price was said (only Clozest sees the answer), and a comment only the salon sees. After `rateUntil` the rating stays as it was, read only.
 * @param focus opened from the "How was your visit?" message: the card is scrolled to and its first star focused
 */
export function RateVisit({ booking, focus }: { booking: Booking; focus: boolean }) {
  const t = useT()
  const rate = useRateVisit()
  const mine = booking.rating
  const asked = booking.priceQuestion ?? null
  const before = unsent.get(booking.id)
  const [editing, setEditing] = useState(mine === null || before !== undefined)
  const [stars, setStars] = useState(before?.stars ?? mine?.stars ?? 0)
  const [tags, setTags] = useState<RatingTag[]>(before?.tags ?? mine?.tags ?? [])
  const [comment, setComment] = useState(before?.comment ?? mine?.comment ?? '')
  const [paid, setPaid] = useState<PaidMore | null>(before ? before.paid : (asked?.answer ?? null))
  const question = useId()
  useEffect(() => {
    if (editing && stars > 0) unsent.set(booking.id, { stars, tags, comment, paid })
    else unsent.delete(booking.id)
  }, [booking.id, editing, stars, tags, comment, paid])
  const [saved, setSaved] = useState(false)
  const first = useRef<HTMLButtonElement | null>(null)
  // Sent: the card is much lower than the form was, so it is brought to the screen, with the focus on what became of it
  const card = useRef<HTMLParagraphElement | null>(null)
  useEffect(() => {
    if (!saved || editing) return
    card.current?.focus({ preventScroll: true })
    card.current?.scrollIntoView?.({ block: 'center' })
  }, [saved, editing])
  const [now] = useState(serverNow)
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
        <p ref={card} tabIndex={-1} className="font-semibold outline-none!">{t('ratings.yourRating')}</p>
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
        {saved && mine.stars >= 4 && <ShareAfterVisit salonId={booking.salonId} />}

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
      { id: booking.id, rating: { stars, tags, comment: comment.trim() || null, ...(asked && paid ? { paidMore: paid } : {}) } },
      {
        onSuccess: () => {
          setEditing(false)
          setSaved(true)
        },
      },
    )

  return (
    <Card className="flex flex-col gap-4">
      <div>
        <p className="font-semibold">{t('ratings.howWasVisit')}</p>
        <p className="text-sm text-muted">{t('ratings.helpsOthers', { salon: booking.salonName })}</p>
      </div>
      <div className="flex flex-col gap-1">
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
      <p role="status" className={`text-center ${stars > 0 ? 'text-lg font-semibold' : 'text-sm text-muted'}`}>{t(stars > 0 ? WORDS[stars] : 'ratings.tapStar')}</p>
      </div>
      {/* The rest only once a star is tapped: one thing at a time, and never a grey button */}
      {stars > 0 && (
      <>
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
      {asked && (
        <div role="group" aria-labelledby={question} className="flex flex-col gap-3 rounded-xl border border-line bg-bg p-3.5">
          <p id={question} className="leading-snug font-semibold">
            {t('ratings.paidMore', { price: rupees(asked.pricePaise) })}
          </p>
          {/* Nothing is chosen beforehand, and a second tap takes an answer off. As wide as their words need: one under the other with large text */}
          <div className="flex flex-wrap gap-2">
            {PAID.map((a) => (
              <button
                key={a.answer}
                type="button"
                aria-pressed={paid === a.answer}
                onClick={() => setPaid(paid === a.answer ? null : a.answer)}
                className={`min-h-12 max-w-full rounded-xl border px-2 py-1.5 text-sm leading-snug transition ${a.answer === 'ADDED_SERVICE' ? 'flex-[2_1_8.5rem]' : 'flex-[1_1_3.25rem]'} ${paid === a.answer ? 'border-brand bg-brand-deep font-semibold text-brand-deep-ink' : 'border-edge bg-surface'}`}
              >
                <span className="pillword">{t(a.words)}</span>
              </button>
            ))}
          </div>
          <p className="text-sm text-muted">{t('ratings.paidWho')}</p>
          <div role="status" className="empty:hidden">
            {paid === 'YES' && (
              <p className="flex flex-wrap items-center gap-x-1.5 border-t border-line pt-1.5 text-sm">
                {t('ratings.paidTellMore')}{' '}
                <Link className={TEXT_LINK} to={chatLink({ topic: 'SALON_PROBLEM', booking: booking.id, text: t('ratings.badVisitText', { no: booking.bookingNo ?? '', salon: booking.salonName }) })}>
                  {t('page.tellUsChat')}
                </Link>
              </p>
            )}
          </div>
        </div>
      )}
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
      <Button progress={LOADER} busy={rate.isPending} onClick={save}>
        {mine ? t('ratings.saveRating') : t('ratings.sendRating')}
      </Button>
      </>
      )}
      {mine && (
        <Button
          variant="secondary"
          onClick={() => {
            // The next "Change rating" starts from the saved rating, not from these abandoned changes
            setStars(mine.stars)
            setTags(mine.tags)
            setComment(mine.comment ?? '')
            setPaid(asked?.answer ?? null)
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
