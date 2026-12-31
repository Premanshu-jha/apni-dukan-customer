import { useEffect, useRef, useState, type ReactNode } from 'react'
import { isApiError, messageOf, salonReadMessage } from '../../api/errors'
import { useSaveSalon } from '../../api/saved'
import { useT } from '../../i18n'
import { useTightScreen } from '../../lib/textSize'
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
 * Saving from a salon's page: its Save button, and what it said last. `saved` is undefined with a backend that
 * can't save: no heart then.
 */
export function useSalonSave(id: string, saved: boolean | undefined) {
  const save = useSaveSalon()
  const failure = useSaveFailure()
  const [note, setNote] = useState<{ done: true } | { text: string; retry: boolean; wanted: boolean } | null>(null)
  const heart = useRef<HTMLButtonElement>(null)
  const sending = useRef(false)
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
    // A second tap while the first is on its way changes nothing, also one that comes before this is drawn as saving
    if (sending.current || save.isPending) return
    sending.current = true
    setNote(null)
    save.mutate(
      { id, saved: wanted },
      {
        onSuccess: () => setNote(wanted ? { done: true } : null),
        onError: (e) => setNote({ ...failure(e, wanted), wanted }),
        onSettled: () => {
          sending.current = false
        },
      },
    )
  }
  // Changed by a tap here (or put back after it failed), not by a refresh: only then the heart fills
  const own = save.isPending || save.isError || (note !== null && 'done' in note)
  return { saved, set, note, busy: save.isPending, own, heart }
}

type Save = ReturnType<typeof useSalonSave>

/** The bottom of a salon's page: what saving said last, above the page's own bar. */
export function SaveFooter({ save, children }: { save: Save; children: ReactNode }) {
  const t = useT()
  const note = save.note
  return (
    <>
      <Toast
        className="mb-2"
        text={note && ('done' in note ? t('saved.savedToast') : note.text)}
        act={note ? ('done' in note ? t('saved.undo') : note.retry ? t('common.retry') : undefined) : undefined}
        onAct={() => {
          if (!note) return
          save.set('done' in note ? false : note.wanted)
          // The note goes: the heart it was about takes the focus
          save.heart.current?.focus()
        }}
      />
      {children}
    </>
  )
}
