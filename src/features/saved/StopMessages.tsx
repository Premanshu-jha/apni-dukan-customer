import { useEffect, useRef, useState } from 'react'
import { isApiError, messageOf } from '../../api/errors'
import { useSalonMessages } from '../../api/saved'
import { LOADER } from '../../components/movements'
import { Banner, Button } from '../../components/ui'
import { useT } from '../../i18n'

/**
 * At the bottom of a salon's page: "Stop messages from this salon" (its reminders, wishes and offers only), or, once
 * stopped, that it is and "Start again". `stopped` is undefined with a backend that can't: nothing then. `can`: the
 * salon can message them, or they stopped it already. `told`: the server says so itself (salonMessages); an older one
 * doesn't, and `can` is then what shows the offer switch (a completed visit).
 */
export function StopMessages({ id, stopped, can, told }: { id: string; stopped: boolean | undefined; can: boolean; told: boolean }) {
  const t = useT()
  const messages = useSalonMessages()
  const [again, setAgain] = useState(false)
  // Older server: once shown it stays for this visit of the page, so "Start again" is still answered here
  const [shown, setShown] = useState(can)
  if (can && !shown) setShown(true)
  const box = useRef<HTMLElement>(null)
  const acted = useRef(false)
  // The button tapped goes away with the change: the focus stays with the part that answers it
  useEffect(() => {
    if (acted.current) box.current?.querySelector('button')?.focus()
  }, [stopped])
  const offer = told ? can : can || shown
  // Nothing to stop or start (the server's NONE): only the answer to a "Start again" just tapped is left, without
  // saying that this salon can send messages
  if (stopped === undefined || !(offer || again)) return null
  const set = (on: boolean) => {
    if (messages.isPending) return
    acted.current = true
    setAgain(false)
    messages.mutate({ id, on }, { onSuccess: () => setAgain(on) })
  }
  const failed = messages.isError && (
    <Banner tone="bad">
      {isApiError(messages.error, 'NETWORK') ? t(messages.variables?.on ? 'saved.startFailed' : 'saved.stopFailed') : messageOf(messages.error)}
    </Banner>
  )
  return (
    <section ref={box} className={stopped ? 'flex flex-col items-start gap-2 rounded-2xl border border-line bg-surface p-4' : 'flex flex-col items-start gap-1 border-t border-line pt-3'}>
      {stopped ? (
        <>
          <div role="status" className="flex flex-col gap-2">
            <p className="font-semibold">{t('saved.stopped')}</p>
            <p className="text-sm text-muted">{t('saved.stoppedHint')}</p>
          </div>
          {failed}
          <Button variant="secondary" progress={LOADER} busy={messages.isPending} onClick={() => set(true)}>
            {t('saved.startAgain')}
          </Button>
        </>
      ) : (
        <>
          <div role="status" className="w-full empty:hidden">
            {again && <p className="mb-1 rounded-2xl border border-good/40 bg-good/10 px-4 py-3 text-sm text-good">{t(offer ? 'saved.started' : 'saved.startedOnly')}</p>}
          </div>
          {failed}
          {offer && (
            <>
              <button type="button" aria-busy={messages.isPending || undefined} onClick={() => set(false)} className="min-h-12 text-left font-medium text-link">
                {t('saved.stop')}
              </button>
              {!again && <p className="text-sm text-muted">{t('saved.stopHint')}</p>}
            </>
          )}
        </>
      )}
    </section>
  )
}
