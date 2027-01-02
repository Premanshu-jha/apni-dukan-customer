import { useEffect, useRef, useState } from 'react'
import { messageOf } from '../../api/errors'
import { useBirthday, useRemoveBirthday, useSetBirthday, type Birthday } from '../../api/birthday'
import { LOADER } from '../../components/movements'
import { Banner, Button } from '../../components/ui'
import { useT } from '../../i18n'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
/** Days in each month, 29 for February (a birthday on 29 Feb is a birthday). */
const DAYS = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]

/**
 * The customer's own birthday on Profile (optional, day and month only): the salons they visited in the last 12
 * months see it and can wish them on the day (profile.birthdayLine, the policy's words). Add, Change and Remove; Remove
 * takes it away at once.
 */
export function BirthdayRow() {
  const t = useT()
  // "It isn't my birthday" on a wish comes here: the row is brought into view
  const row = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (window.location.hash === '#birthday') row.current?.scrollIntoView?.({ block: 'center' })
  }, [])
  return (
    <div ref={row} role="group" aria-label={t('profile.birthdayLabel')}>
      <BirthdayInner />
    </div>
  )
}

function BirthdayInner() {
  const t = useT()
  const birthday = useBirthday()
  const save = useSetBirthday()
  const remove = useRemoveBirthday()
  const [editing, setEditing] = useState(false)
  const [day, setDay] = useState('')
  const [month, setMonth] = useState('')
  const [error, setError] = useState<string | null>(null)
  // What was just done, said in the row (and read out): saved or removed
  const [done, setDone] = useState<'saved' | 'removed' | null>(null)
  // The day picked doesn't exist in the month picked since (31, then June): say so where the day is picked
  const [dayAgain, setDayAgain] = useState<number | null>(null)
  // Where the focus goes when the form opens or closes: the month first; back on the row's own button after
  const firstPicker = useRef<HTMLSelectElement>(null)
  const rowButton = useRef<HTMLButtonElement>(null)
  const [focusRow, setFocusRow] = useState(false)
  useEffect(() => {
    if (editing) firstPicker.current?.focus()
  }, [editing])
  useEffect(() => {
    if (!focusRow || editing) return
    rowButton.current?.focus()
    setFocusRow(false)
  }, [focusRow, editing])

  const monthName = (m: number) => t(`misc.monthShort${MONTHS[m - 1]}`)
  const shown = (b: Birthday) => t('misc.dayMonth', { day: b.day, month: monthName(b.month) })
  const daysIn = month ? DAYS[Number(month) - 1] : 31

  function open(b: Birthday | null) {
    setDay(b ? String(b.day) : '')
    setMonth(b ? String(b.month) : '')
    setError(null)
    setDone(null)
    setDayAgain(null)
    setEditing(true)
  }

  function close(what: 'saved' | 'removed' | null) {
    setEditing(false)
    setDone(what)
    setFocusRow(true)
  }

  function submit() {
    setError(null)
    save.mutate(
      { month: Number(month), day: Number(day) },
      {
        onSuccess: () => close('saved'),
        // What they picked stays (offline: tap Save again)
        onError: (e) => setError(messageOf(e)),
      },
    )
  }

  function drop() {
    setError(null)
    remove.mutate(undefined, {
      onSuccess: () => close('removed'),
      onError: (e) => setError(messageOf(e)),
    })
  }

  const label = <p className="text-sm text-muted">{t('profile.birthdayLabel')}</p>
  const line = <p className="text-sm text-muted">{t('profile.birthdayLine')}</p>

  if (birthday.isPending) {
    return (
      <div className="flex flex-col gap-1" aria-busy="true">
        {label}
        <p className="text-muted">{t('common.loading')}</p>
      </div>
    )
  }
  if (birthday.isError && !birthday.data) {
    return (
      <div className="flex flex-col gap-1">
        {label}
        <p role="alert" className="text-sm text-bad">
          {t('profile.birthdayLoadFailed')} {messageOf(birthday.error)}
        </p>
        <button type="button" className="inline-flex min-h-12 items-center self-start text-link underline" onClick={() => birthday.refetch()}>
          {t('common.retry')}
        </button>
      </div>
    )
  }

  const current = birthday.data ?? null
  if (editing) {
    return (
      <div className="flex flex-col gap-3">
        {label}
        {/* The month first, then the day (as the partner app asks it): the days offered follow the month */}
        <div className="flex flex-wrap gap-3">
          <div className="flex min-w-[8rem] flex-[2] flex-col gap-1">
            <label htmlFor="birthday-month" className="text-sm text-muted">
              {t('profile.birthdayMonth')}
            </label>
            <select
              id="birthday-month"
              ref={firstPicker}
              value={month}
              onChange={(e) => {
                const m = Number(e.target.value)
                setMonth(e.target.value)
                // A day this month doesn't have (31, then June) is cleared, and it says why
                if (Number(day) > DAYS[m - 1]) {
                  setDay('')
                  setDayAgain(m)
                } else setDayAgain(null)
              }}
              className="min-h-12 rounded-xl border border-edge bg-surface px-3 text-base text-ink focus:border-brand focus:outline-none"
            >
              <option value="" disabled>
                –
              </option>
              {MONTHS.map((m, i) => (
                <option key={m} value={String(i + 1)}>
                  {monthName(i + 1)}
                </option>
              ))}
            </select>
          </div>
          <div className="flex min-w-[6rem] flex-1 flex-col gap-1">
            <label htmlFor="birthday-day" className="text-sm text-muted">
              {t('profile.birthdayDay')}
            </label>
            <select
              id="birthday-day"
              value={day}
              aria-describedby={dayAgain !== null ? 'birthday-day-again' : undefined}
              onChange={(e) => {
                setDay(e.target.value)
                setDayAgain(null)
              }}
              className="min-h-12 rounded-xl border border-edge bg-surface px-3 text-base text-ink focus:border-brand focus:outline-none"
            >
              <option value="" disabled>
                –
              </option>
              {Array.from({ length: daysIn }, (_, i) => (
                <option key={i + 1} value={String(i + 1)}>
                  {i + 1}
                </option>
              ))}
            </select>
          </div>
        </div>
        {dayAgain !== null && (
          <p id="birthday-day-again" role="status" className="text-sm text-warn">
            {t('profile.birthdayPickDayAgain', { month: monthName(dayAgain), days: DAYS[dayAgain - 1] })}
          </p>
        )}
        {line}
        {error && <Banner tone="bad">{error}</Banner>}
        <div className="flex flex-wrap gap-2">
          <Button progress={LOADER} busy={save.isPending} disabled={!day || !month || remove.isPending} onClick={submit} className="flex-1">
            {t('common.save')}
          </Button>
          <Button variant="ghost" disabled={save.isPending} onClick={() => close(null)}>
            {t('common.cancel')}
          </Button>
        </div>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-1">
      {/* Its Add or Change on the right, as Name, Mobile and Email have it (Ananya's review): never wrapped below */}
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0 flex-1">
          {label}
          <p className="[overflow-wrap:anywhere]">{current ? shown(current) : t('profile.birthdayNone')}</p>
        </div>
        <div className="flex shrink-0 gap-1">
          <button ref={rowButton} type="button" className="inline-flex min-h-12 min-w-12 items-center justify-end pl-2 text-link" onClick={() => open(current)}>
            {current ? t('common.change') : t('common.add')}
          </button>
          {current && (
            <button
              type="button"
              className="inline-flex min-h-12 items-center px-2 text-bad"
              disabled={remove.isPending}
              aria-busy={remove.isPending || undefined}
              onClick={drop}
            >
              {t('common.remove')}
            </button>
          )}
        </div>
      </div>
      {line}
      {done === 'saved' && current && <Banner tone="good">{t('profile.birthdaySaved')}</Banner>}
      {done === 'removed' && !current && <Banner tone="good">{t('profile.birthdayRemoved')}</Banner>}
      {error && <Banner tone="bad">{error}</Banner>}
    </div>
  )
}
