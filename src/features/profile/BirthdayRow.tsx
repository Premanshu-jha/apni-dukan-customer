import { useState } from 'react'
import { messageOf } from '../../api/errors'
import { useBirthday, useRemoveBirthday, useSetBirthday, type Birthday } from '../../api/birthday'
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
  return (
    <div role="group" aria-label={t('profile.birthdayLabel')}>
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
  const [removed, setRemoved] = useState(false)

  const monthName = (m: number) => t(`misc.monthShort${MONTHS[m - 1]}`)
  const shown = (b: Birthday) => t('misc.dayMonth', { day: b.day, month: monthName(b.month) })
  const daysIn = month ? DAYS[Number(month) - 1] : 31

  function open(b: Birthday | null) {
    setDay(b ? String(b.day) : '')
    setMonth(b ? String(b.month) : '')
    setError(null)
    setRemoved(false)
    setEditing(true)
  }

  function submit() {
    setError(null)
    save.mutate(
      { month: Number(month), day: Number(day) },
      {
        onSuccess: () => setEditing(false),
        // What they picked stays (offline: tap Save again)
        onError: (e) => setError(messageOf(e)),
      },
    )
  }

  function drop() {
    setError(null)
    remove.mutate(undefined, {
      onSuccess: () => {
        setEditing(false)
        setRemoved(true)
      },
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
        <div className="flex flex-wrap gap-3">
          <div className="flex min-w-[6rem] flex-1 flex-col gap-1">
            <label htmlFor="birthday-day" className="text-sm text-muted">
              {t('profile.birthdayDay')}
            </label>
            <select
              id="birthday-day"
              value={day}
              onChange={(e) => setDay(e.target.value)}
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
          <div className="flex min-w-[8rem] flex-[2] flex-col gap-1">
            <label htmlFor="birthday-month" className="text-sm text-muted">
              {t('profile.birthdayMonth')}
            </label>
            <select
              id="birthday-month"
              value={month}
              onChange={(e) => {
                setMonth(e.target.value)
                // 31 picked, then a 30-day month: the day is cleared rather than sent wrong
                if (Number(day) > DAYS[Number(e.target.value) - 1]) setDay('')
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
        </div>
        {line}
        {error && <Banner tone="bad">{error}</Banner>}
        <div className="flex flex-wrap gap-2">
          <Button busy={save.isPending} disabled={!day || !month || remove.isPending} onClick={submit} className="flex-1">
            {t('common.save')}
          </Button>
          <Button variant="ghost" disabled={save.isPending} onClick={() => setEditing(false)}>
            {t('common.cancel')}
          </Button>
        </div>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-1">
      <div className="flex flex-wrap items-center justify-between gap-x-3">
        <div className="min-w-0">
          {label}
          <p className="[overflow-wrap:anywhere]">{current ? shown(current) : t('profile.birthdayNone')}</p>
        </div>
        <div className="flex gap-1">
          <button type="button" className="inline-flex min-h-12 items-center px-2 text-link" onClick={() => open(current)}>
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
      {removed && !current && <Banner tone="good">{t('profile.birthdayRemoved')}</Banner>}
      {error && <Banner tone="bad">{error}</Banner>}
    </div>
  )
}
