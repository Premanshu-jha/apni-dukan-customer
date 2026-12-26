import { useEffect, useState } from 'react'
import { needsHomeScreen, pushIsOn, pushSupported, turnOffPush, turnOnPush, type PushResult } from '../../api/push'
import { noTokenError, openNotificationSettings } from '../../api/appPush'
import { messageOf } from '../../api/errors'
import { Banner, Button, Card } from '../../components/ui'
import { storage } from '../../lib/storage'
import { t as tr, useT } from '../../i18n'
import { isApp } from '../../lib/platform'

const DISMISSED = 'ad.pushPromptDismissed'

function useSubscribed() {
  const [on, setOn] = useState<boolean | null>(null)
  useEffect(() => {
    void pushIsOn().then(setOn)
  }, [])
  return [on, setOn] as const
}

function resultText(r: PushResult): string | null {
  if (r === 'denied') return tr(isApp() ? 'profile.pushDeniedApp' : 'profile.pushDenied')
  if (r === 'unsupported') return tr('profile.pushUnsupported')
  if (r === 'not-configured') return tr('profile.pushNotConfigured')
  return null
}

/** What went wrong turning notifications on, in plain words (no token from Firebase: its own line). */
export function pushErrorText(e: unknown): string {
  return noTokenError(e) ? tr('profile.pushNoToken') : messageOf(e)
}

/**
 * The problem line under the notifications switch or card; in the app, notifications turned off for it in Android's
 * settings get a button straight there.
 */
export function PushProblem({ text }: { text: string }) {
  const t = useT()
  const settings = isApp() && text === t('profile.pushDeniedApp')
  return (
    <Banner tone="warn">
      <p>{text}</p>
      {settings && (
        <Button variant="secondary" className="mt-2" onClick={() => void openNotificationSettings()}>
          {t('profile.openSettings')}
        </Button>
      )}
    </Banner>
  )
}

/** After a booking: one card offering booking reminders by notification. */
export function NotificationsPrompt() {
  const t = useT()
  const [on, setOn] = useSubscribed()
  const [dismissed, setDismissed] = useState(storage.get(DISMISSED) === '1')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  if (!pushSupported() || on !== false || dismissed) return null
  return (
    <Card className="flex flex-col gap-3">
      <p className="font-semibold">{t('profile.remindersQuestion')}</p>
      <p className="text-sm text-muted">{t('profile.remindersBody')}</p>
      {error && <PushProblem text={error} />}
      <div className="flex gap-2">
        {/* Secondary: next to a booking, Get directions is the screen's one orange button */}
        <Button
          variant="secondary"
          busy={busy}
          className="flex-1"
          onClick={async () => {
            setBusy(true)
            setError(null)
            try {
              const r = await turnOnPush()
              if (r === 'on') setOn(true)
              else setError(resultText(r))
            } catch (e) {
              setError(pushErrorText(e))
            } finally {
              setBusy(false)
            }
          }}
        >
          {t('profile.turnOn')}
        </Button>
        <Button
          variant="ghost"
          onClick={() => {
            storage.set(DISMISSED, '1')
            setDismissed(true)
          }}
        >
          {t('profile.notNow')}
        </Button>
      </div>
    </Card>
  )
}

/**
 * On Home under the next booking, only while this phone can have notifications and they are off: one line saying
 * the reminder won't ring, and Turn on. Nothing once they are on (the bell still has every message).
 */
export function RemindersLine({ text }: { /** What doesn't ring, when it isn't a booking's reminder */ text?: string } = {}) {
  const t = useT()
  const [on, setOn] = useSubscribed()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  if (!pushSupported() || on !== false) return null
  return (
    <div className="flex flex-col gap-2 rounded-xl border border-warn/40 bg-warn/10 px-4 py-2">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm">{text ?? t('home.remindersOff')}</p>
        <Button
          variant="secondary"
          busy={busy}
          className="min-h-11 shrink-0"
          onClick={async () => {
            setBusy(true)
            setError(null)
            try {
              const r = await turnOnPush()
              if (r === 'on') setOn(true)
              else setError(resultText(r))
            } catch (e) {
              setError(pushErrorText(e))
            } finally {
              setBusy(false)
            }
          }}
        >
          {t('profile.turnOn')}
        </Button>
      </div>
      {error && <PushProblem text={error} />}
    </div>
  )
}

/** The switch on the profile screen. */
export function NotificationsRow() {
  const t = useT()
  const [on, setOn] = useSubscribed()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  if (!pushSupported()) {
    return (
      <p className="text-sm text-muted">
        {needsHomeScreen()
          ? t('profile.pushHomeScreen')
          : t(isApp() ? 'profile.pushNoBrowserApp' : 'profile.pushNoBrowser')}
      </p>
    )
  }
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0 [overflow-wrap:anywhere]">
          <p className="font-medium">{t('profile.bookingNotifications')}</p>
          <p className="text-sm text-muted">{t('profile.bookingNotificationsHint')}</p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={Boolean(on)}
          aria-label={t('profile.bookingNotifications')}
          disabled={busy || on === null}
          onClick={async () => {
            setBusy(true)
            setError(null)
            try {
              if (on) {
                await turnOffPush()
                setOn(false)
              } else {
                const r = await turnOnPush()
                if (r === 'on') setOn(true)
                else setError(resultText(r))
              }
            } catch (e) {
              setError(pushErrorText(e))
            } finally {
              setBusy(false)
            }
          }}
          className={`relative h-8 w-14 shrink-0 rounded-full transition ${on ? 'border border-brand bg-brand' : 'border border-edge bg-raised'} disabled:opacity-50`}
        >
          <span className={`absolute top-1 h-6 w-6 rounded-full transition ${on ? 'left-7 bg-brand-ink' : 'left-1 bg-ink'}`} />
        </button>
      </div>
      {error && <PushProblem text={error} />}
    </div>
  )
}
