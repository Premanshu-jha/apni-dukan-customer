import { useEffect, useRef, useState, type RefObject } from 'react'
import { STEP_BACK } from '../../components/movements'
import { Button, Sheet } from '../../components/ui'
import { LineIcon } from '../../components/LineIcon'
import { VOICE_MAX_SECONDS } from '../../api/ticketFiles'
import { useT } from '../../i18n'
import { dayLabel, dateOfIst } from '../../lib/ist'
import { openAppDetails } from '../../lib/appSettings'
import { isApp } from '../../lib/platform'
import { storage } from '../../lib/storage'
import { cleanedLength } from '../help/text'
import { AddSheet, prepare, Preview, type Ready, type Refused } from './AddFile'
import { dropBlob, keepBlob, readBlob } from './blobs'
import { useBlobUrl } from './Bubbles'
import { outgoing, useChatDraft, voiceKey, type PickedVisit } from './draft'
import { GrowingBox } from './GrowingBox'
import { queueMessage, type WaitingFile } from './outbox'
import { BARS, canRecord, clockOf, useRecorder, voiceName } from './recorder'
import { asks, holdsPlace } from './tellMe'
import { SalonThumb } from './VisitPicker'
import { LiveWave, VoicePlayer } from './Voice'

/** How long a deleted recording can be brought back. */
const UNDO_MS = 5000

/** The backend's most for one message (TicketService.MESSAGE_MAX). */
const WORDS_MAX = 5000

/**
 * The box at the bottom: typing, a photo, video or file (looked at first), or a voice message (listened to first).
 * Nothing goes out by itself, and nothing typed or recorded is lost: words and a recording not sent stay on this phone.
 */
export function Composer({ userId, box, onChangeVisit, onSent }: {
  userId: string
  box: RefObject<HTMLTextAreaElement | null>
  onChangeVisit: () => void
  onSent: () => void
}) {
  const t = useT()
  const { draft, change, clear } = useChatDraft()
  const [adding, setAdding] = useState(false)
  const [preview, setPreview] = useState<{ file: Ready | null } | null>(null)
  const [refused, setRefused] = useState<Refused | null>(null)
  const [mic, setMic] = useState<'denied' | 'busy' | null>(null)
  const [voice, setVoice] = useState<{ seconds: number; name: string; size: number; type: string } | null>(null)
  const [able] = useState(canRecord)
  /** A recording just deleted, kept on the phone for a few seconds so "Undo" brings it back (a slip of the thumb isn't final). */
  const [undo, setUndo] = useState<typeof voice>(null)
  const kept = `voice:${userId}`
  const picking = useRef(0)
  // A recording just made (not one found again after a reload) moves the focus to its "Listen first" line
  const [justRecorded, setJustRecorded] = useState(false)
  // After a panel closes the focus goes to the message box, once the box is back on screen
  const wantBox = useRef(false)
  const [, redraw] = useState(0)
  const toBox = () => {
    wantBox.current = true
    redraw((n) => n + 1)
  }

  // A recording made before the app closed still waits to be listened to
  useEffect(() => {
    const saved = storage.getJson<typeof voice>(voiceKey(userId))
    if (!saved) {
      // A recording deleted inside its Undo window and then the app left: the delete is finished now
      void dropBlob(kept)
      return
    }
    let gone = false
    void readBlob(kept).then((blob) => {
      if (gone) return
      if (blob) setVoice(saved)
      else storage.remove(voiceKey(userId))
    })
    return () => {
      gone = true
    }
  }, [userId, kept])

  const recorder = useRecorder({
    onDone: ({ blob, seconds }) => {
      const made = { seconds, name: voiceName(blob), size: blob.size, type: blob.type }
      void keepBlob(kept, blob).then(() => {
        storage.setJson(voiceKey(userId), made)
        setJustRecorded(true)
        setUndo(null)
        setVoice(made)
      })
    },
    onRefused: setMic,
  })
  const { start } = recorder

  useEffect(() => {
    if (!wantBox.current || recorder.phase === 'recording' || voice || !box.current) return
    wantBox.current = false
    box.current.focus()
  })

  const words = draft.text
  const length = cleanedLength(words)
  const tooLong = length > WORDS_MAX

  async function send(files: Array<{ blob: Blob; file: Omit<WaitingFile, 'key'> }>, withWords = true) {
    const waiting: WaitingFile[] = []
    for (const f of files) {
      const key = crypto.randomUUID()
      await keepBlob(key, f.blob)
      waiting.push({ ...f.file, key })
    }
    const now = useChatDraft.getState().draft
    queueMessage({ ...outgoing(now, withWords, waiting.length), files: waiting })
    if (withWords) clear()
    else change({ topic: null, visit: null, about: asks(now) ? now.about : null })
    onSent()
  }

  async function picked(f: File) {
    const mine = ++picking.current
    setPreview({ file: null })
    const ready = await prepare(f)
    if (mine !== picking.current) return
    if ('title' in ready) {
      setPreview(null)
      setRefused(ready)
    } else setPreview({ file: ready })
  }

  async function dropVoice() {
    storage.remove(voiceKey(userId))
    setVoice(null)
    await dropBlob(kept)
  }

  /** Delete: the panel goes at once; the recording stays on the phone for 5 seconds, then it is erased. */
  function deleteVoice() {
    storage.remove(voiceKey(userId))
    setUndo(voice)
    setVoice(null)
    toBox()
  }
  useEffect(() => {
    if (!undo) return
    const id = window.setTimeout(() => {
      setUndo(null)
      void dropBlob(kept)
    }, UNDO_MS)
    return () => window.clearTimeout(id)
  }, [undo, kept])
  // Leaving inside the window (another screen, the app closed) finishes the delete: nothing of it stays on the phone
  const pending = useRef(false)
  useEffect(() => {
    pending.current = undo !== null
  }, [undo])
  useEffect(() => {
    const finish = () => {
      if (pending.current) void dropBlob(kept)
    }
    window.addEventListener('pagehide', finish)
    return () => {
      window.removeEventListener('pagehide', finish)
      finish()
    }
  }, [kept])

  async function sendVoice() {
    const blob = await readBlob(kept)
    if (!blob || !voice) return
    await send([{ blob, file: { kind: 'voice', name: voice.name, type: voice.type, size: voice.size, seconds: voice.seconds } }], false)
    await dropVoice()
    toBox()
  }

  if (recorder.phase === 'recording') {
    return (
      <Panel>
        <div className="flex items-center justify-center gap-3" role="status" aria-label={t('chat.recording')}>
          <span aria-hidden className="h-3 w-3 animate-pulse rounded-full bg-bad motion-reduce:animate-none" />
          <span className="font-semibold">{t('chat.recording')}</span>
          <span aria-hidden className="font-display text-2xl font-semibold tabular-nums">{clockOf(recorder.seconds)}</span>
        </div>
        <div className="my-4">
          <LiveWave levels={recorder.levels} bars={BARS} />
        </div>
        <p className="mb-4 text-center text-sm text-muted">
          {t('chat.speakNow')} {t('chat.upTo', { minutes: VOICE_MAX_SECONDS / 60 })}.
        </p>
        <div className="grid grid-cols-[1fr_2fr] gap-2">
          <Button
            variant="secondary"
            className="px-2"
            onClick={() => {
              recorder.cancel()
              toBox()
            }}
          >
            {t('common.cancel')}
          </Button>
          <Button autoFocus onClick={recorder.stop}>
            <LineIcon name="stop" />
            {t('chat.stop')}
          </Button>
        </div>
      </Panel>
    )
  }
  if (voice) {
    return (
      <Panel>
        <ListenHeading focus={justRecorded}>{t('chat.listenFirst')}</ListenHeading>
        <Listen blobKey={kept} seconds={voice.seconds} />
        <div className="grid grid-cols-[1fr_2fr] gap-2">
          <Button
            variant="secondary"
            className="px-2"
            onClick={deleteVoice}
          >
            {t('chat.delete')}
          </Button>
          <Button onClick={() => void sendVoice()}>
            <LineIcon name="send" />
            {t('chat.send')}
          </Button>
        </div>
      </Panel>
    )
  }

  return (
    <div className="sticky bottom-0 z-10 border-t border-line bg-surface px-2 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
      {undo && (
        <div role="status" className="flex items-center justify-between gap-3 px-3 pb-2 text-sm">
          <span>{t('chat.voiceDeleted')}</span>
          <button
            type="button"
            className="min-h-12 px-3 font-semibold text-link underline"
            onClick={() => {
              storage.setJson(voiceKey(userId), undo)
              setJustRecorded(true)
              setVoice(undo)
              setUndo(null)
            }}
          >
            {t('chat.undo')}
          </button>
        </div>
      )}
      {draft.visit && <About visit={draft.visit} onChange={onChangeVisit} />}
      {/* The box shows about five lines: the place may stand below them, and nobody sends it without knowing */}
      {holdsPlace(words) && (
        <p id="chat-place" className="flex items-start gap-2 px-3 pb-2 text-sm leading-snug text-muted">
          <span className="mt-0.5 shrink-0">
            <LineIcon name="pin" size={18} />
          </span>
          <span className="min-w-0">{t('chat.hasPlace')}</span>
        </p>
      )}
      {tooLong && (
        <p role="alert" className="px-3 pb-2 text-sm text-bad">
          {t('help.tooLong', { max: String(WORDS_MAX), length: String(length) })}
        </p>
      )}
      <div className="flex items-end gap-1">
        <button type="button" aria-label={t('chat.add')} onClick={() => setAdding(true)} className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-link hover:bg-raised">
          <LineIcon name="plus" size={26} />
        </button>
        <GrowingBox
          ref={box}
          aria-label={t('chat.ph')}
          placeholder={t('chat.ph')}
          value={words}
          aria-invalid={tooLong || undefined}
          aria-describedby={holdsPlace(words) ? 'chat-place' : undefined}
          onChange={(e) => change({ text: e.target.value })}
          className={tooLong ? 'border-bad' : 'border-edge'}
        />
        {length > 0 || !able ? (
          <button
            type="button"
            aria-label={t('chat.send')}
            disabled={length === 0 || tooLong}
            // The keyboard and the focus stay in the box, ready for the next line
            onPointerDown={(e) => e.preventDefault()}
            onClick={() => {
              void send([])
              box.current?.focus()
            }}
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-action text-action-ink active:bg-action-deep disabled:opacity-60"
          >
            <LineIcon name="send" />
          </button>
        ) : (
          <button
            type="button"
            aria-label={t('chat.speak')}
            aria-busy={recorder.phase === 'asking' || undefined}
            onClick={() => void start()}
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-action text-action-ink active:bg-action-deep"
          >
            <LineIcon name="mic" size={24} />
          </button>
        )}
      </div>

      <AddSheet open={adding} onClose={() => setAdding(false)} onPicked={(f) => void picked(f)} />
      {preview && (
        <Preview
          file={preview.file}
          words={words}
          onWords={(text) => change({ text })}
          onOther={() => {
            picking.current++
            setPreview(null)
            setAdding(true)
          }}
          onCancel={() => {
            picking.current++
            setPreview(null)
          }}
          onSend={() => {
            const f = preview.file
            if (!f || tooLong) return
            setPreview(null)
            void send([{ blob: f.blob, file: { kind: f.kind, name: f.name, type: f.type, size: f.blob.size } }])
          }}
        />
      )}
      <Sheet stepBack={STEP_BACK} open={refused !== null} title={refused?.title ?? ''} onClose={() => setRefused(null)}>
        {refused?.body && <p className="mb-4 text-muted">{refused.body}</p>}
        <div className="flex flex-col gap-2">
          <Button
            onClick={() => {
              setRefused(null)
              setAdding(true)
            }}
          >
            {t('chat.chooseOther')}
          </Button>
          <Button variant="secondary" onClick={() => setRefused(null)}>
            {t('common.cancel')}
          </Button>
        </div>
      </Sheet>
      <Sheet stepBack={STEP_BACK} open={mic !== null} title={t(mic === 'busy' ? 'chat.micBusyTitle' : 'chat.micTitle')} onClose={() => setMic(null)}>
        {mic === 'denied' && isApp() ? (
          <>
            <p className="mb-4 text-muted">{t('chat.micBody')}</p>
            <ol className="flex flex-col gap-3">
              {['chat.mic1', 'chat.mic2', 'chat.mic3'].map((step, i) => (
                <li key={step} className="flex items-center gap-3">
                  <span aria-hidden className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-raised font-semibold text-link">
                    {i + 1}
                  </span>
                  <span className="min-w-0">{t(step)}</span>
                </li>
              ))}
            </ol>
          </>
        ) : (
          <p className="text-muted">{t(mic === 'busy' ? 'chat.micBusyBody' : 'chat.micWeb')}</p>
        )}
        <div className="mt-5 flex flex-col gap-2">
          {mic === 'denied' && isApp() ? (
            <Button
              onClick={() => {
                setMic(null)
                void openAppDetails()
              }}
            >
              {t('chat.openSettings')}
            </Button>
          ) : (
            <Button
              onClick={() => {
                setMic(null)
                void start()
              }}
            >
              {t('common.retry')}
            </Button>
          )}
          <Button
            variant="secondary"
            onClick={() => {
              setMic(null)
              requestAnimationFrame(() => box.current?.focus())
            }}
          >
            {t('chat.typeInstead')}
          </Button>
        </div>
      </Sheet>
    </div>
  )
}

function Panel({ children }: { children: React.ReactNode }) {
  return <div className="sticky bottom-0 z-10 rounded-t-3xl border-t border-line bg-surface px-5 pt-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">{children}</div>
}

/** "Listen first, then send": read out as the panel opens when it came from a recording just made, so the screen reader never starts from the top. */
function ListenHeading({ focus, children }: { focus: boolean; children: string }) {
  const line = useRef<HTMLParagraphElement>(null)
  useEffect(() => {
    if (focus) line.current?.focus()
  }, [focus])
  return (
    <p ref={line} tabIndex={-1} className="mb-3 text-center font-semibold outline-none">
      {children}
    </p>
  )
}

function Listen({ blobKey, seconds }: { blobKey: string; seconds: number }) {
  const url = useBlobUrl(blobKey)
  return (
    <div className="mb-4 min-h-[66px] rounded-2xl border border-line bg-bg p-2 pr-4 text-link">{url && <VoicePlayer url={url} seconds={seconds} solid className="w-full" />}</div>
  )
}

/** The visit the next message is about, above the words, with Change. */
function About({ visit, onChange }: { visit: PickedVisit; onChange: () => void }) {
  const t = useT()
  return (
    <div className="mb-2 flex items-center gap-2 rounded-2xl border border-line bg-raised p-2">
      <SalonThumb url={visit.photoUrl} />
      <span className="min-w-0 flex-1 text-sm leading-snug break-words">
        <span className="block text-muted">{t('chat.about')}</span>
        <span className="font-semibold">{visit.salonName}</span>
        <span className="text-muted"> · {dayLabel(dateOfIst(visit.startsAt))}</span>
      </span>
      <button type="button" onClick={onChange} className="min-h-12 min-w-12 shrink-0 px-2 text-sm font-semibold text-link">
        {t('chat.change')}
      </button>
    </div>
  )
}
