import { useEffect, useRef, useState, type ReactNode } from 'react'
import { isApiError, messageOf, salonReadMessage } from '../../api/errors'
import { useSaveSalon } from '../../api/saved'
import { Button } from '../../components/ui'
import { useT } from '../../i18n'
import { useTightScreen } from '../../lib/textSize'
import { Heart } from './Heart'
import { Toast } from './Toast'

/** The words for a save or a take-off that failed, and whether trying again can help. */
export function useSaveFailure() {
  const t = useT()
  return (e: unknown, wanted: boolean): { text: string; retry: boolean } => {
    if (isApiError(e, 'NETWORK')) return { text: t(wanted ? 'saved.saveFailed' : 'saved.takeOffFailed'), retry: true }
    // 100 saved already, or the salon is gone: the same tap again would be refused again
    const final = isApiError(e, 'TOO_MANY_SAVED') || isApiError(e, 'SALON_NOT_FOUND')
    return { text: isApiError(e, 'TOO_MANY_REQUESTS') ? salonReadMessage(e) : messageOf(e), retry: !final }
  }
}

/** How long "Saved. It's on your Home now." stays: less with large text on a low screen, where it covers most of it. */
const SAVED_NOTE_MS = 10_000
const SAVED_NOTE_TIGHT_MS = 5_000

/**
 * Saving from a salon's page: the heart on the photo, and what it said last. `saved` is undefined with a backend that
 * can't save: no heart then.
 */
export function useSalonSave(id: string, saved: boolean | undefined) {
  const save = useSaveSalon()
  const failure = useSaveFailure()
  const [note, setNote] = useState<{ done: true } | { text: string; retry: boolean; wanted: boolean } | null>(null)
  const heart = useRef<HTMLButtonElement>(null)
  const tight = useTightScreen()
  // One salon's note never shows on another's page
  useEffect(() => setNote(null), [id])
  // "Saved" goes by itself (the heart can still take it off), so it doesn't cover the page for good; a failure stays
  useEffect(() => {
    if (!note || !('done' in note)) return
    const gone = window.setTimeout(() => setNote(null), tight ? SAVED_NOTE_TIGHT_MS : SAVED_NOTE_MS)
    return () => window.clearTimeout(gone)
  }, [note, tight])
  const set = (wanted: boolean) => {
    // A second tap while the first is on its way changes nothing
    if (save.isPending) return
    setNote(null)
    save.mutate(
      { id, saved: wanted },
      {
        onSuccess: () => setNote(wanted ? { done: true } : null),
        onError: (e) => setNote({ ...failure(e, wanted), wanted }),
      },
    )
  }
  return { saved, set, note, busy: save.isPending, heart }
}

type Save = ReturnType<typeof useSalonSave>

/** "Save" / "Saved" on the salon's photo. */
export function SavePill({ save, className }: { save: Save; className: string }) {
  const t = useT()
  return (
    <button
      ref={save.heart}
      type="button"
      aria-pressed={save.saved === true}
      aria-label={t(save.saved ? 'saved.savedAria' : 'saved.saveAria')}
      aria-busy={save.busy || undefined}
      onClick={() => save.set(!save.saved)}
      className={`absolute z-[1] flex min-h-12 items-center gap-2 rounded-full bg-scrim/85 px-4 text-sm font-semibold text-ink ${className}`}
    >
      <span className={save.saved ? 'text-link' : ''}>
        <Heart on={save.saved === true} />
      </span>
      {t(save.saved ? 'saved.saved' : 'saved.save')}
    </button>
  )
}

/**
 * The bottom of a salon's page: what saving said last above today's bar. Opened from the salon's own link with nothing
 * ticked, the bar is Save beside Book instead (it never saves by itself).
 */
export function SaveFooter({ save, link, children }: { save: Save; link: boolean; children: ReactNode }) {
  const t = useT()
  const [nudge, setNudge] = useState(false)
  // "Undo" on a page opened from its link takes the heart away: the bar's Save takes the focus once it is back
  const barSave = useRef<HTMLButtonElement>(null)
  const refocus = useRef(false)
  useEffect(() => {
    // Not while the take-off is on its way: a busy button can't take the focus
    if (!link || save.busy || !refocus.current) return
    refocus.current = false
    barSave.current?.focus()
  }, [link, save.busy])
  useEffect(() => {
    if (!link) setNudge(false)
  }, [link])
  const note = save.note
  return (
    <>
      <Toast
        className="mb-2"
        text={note && ('done' in note ? t('saved.savedToast') : note.text)}
        act={note ? ('done' in note ? t('saved.undo') : note.retry ? t('common.retry') : undefined) : undefined}
        onAct={() => {
          if (!note) return
          refocus.current = 'done' in note
          save.set('done' in note ? false : note.wanted)
          // The note goes: the heart it was about takes the focus
          save.heart.current?.focus()
        }}
      />
      {link ? (
        <>
          {nudge && (
            <p role="alert" className="mb-2 text-sm font-semibold text-warn">
              {t('saved.tickFirst')}
            </p>
          )}
          <p className="mb-2 text-sm">{t('saved.linkHint')}</p>
          <div className="grid grid-cols-[1fr_1.8fr] gap-2">
            <Button ref={barSave} variant="secondary" className="px-2!" busy={save.busy} onClick={() => save.set(true)}>
              <Heart />
              {t('saved.save')}
            </Button>
            <Button
              onClick={() => {
                setNudge(true)
                document.getElementById('services-title')?.scrollIntoView({ block: 'start' })
                // What to tick takes the focus (the title clears the header: scroll-mt on it)
                document.querySelector<HTMLInputElement>('#services-title ~ ul input[type=checkbox]')?.focus({ preventScroll: true })
              }}
            >
              {t('saved.book')}
            </Button>
          </div>
        </>
      ) : (
        children
      )}
    </>
  )
}
