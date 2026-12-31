import { useEffect, useRef, useState } from 'react'
import { FILE_MAX_BYTES, isJpegOrPng, kindOf, VIDEO_MAX_BYTES } from '../../api/ticketFiles'
import { LineIcon, type LineIconName } from '../../components/LineIcon'
import { STEP_BACK } from '../../components/movements'
import { Button, Sheet, Spinner } from '../../components/ui'
import { t as tr, useT } from '../../i18n'
import { shrinkPhoto } from '../../lib/image'
import { sizeText } from '../help/files'
import { GrowingBox } from './GrowingBox'
import type { FileKind } from './outbox'

/** A file picked and checked, ready to be looked at before it goes. */
export interface Ready {
  blob: Blob
  kind: FileKind
  name: string
  type: string
}
/** Why it can't go, said before anything is sent up, with what to do. */
export interface Refused {
  title: string
  body?: string
}

/** Checks a picked file against the backend's limits, and makes a photo small enough for a slow connection. */
export async function prepare(f: File): Promise<Ready | Refused> {
  if (f.size === 0) return { title: tr('help.fileEmpty', { name: f.name }) }
  const kind = kindOf(f)
  if (kind.kind === 'video') {
    if (f.size > VIDEO_MAX_BYTES) return { title: tr('chat.tooBig', { size: sizeText(f.size) }), body: tr('chat.tooBigDo') }
    return { blob: f, kind: 'video', name: f.name || 'video.mp4', type: kind.type }
  }
  if (kind.kind === 'photo') {
    const small = await shrinkPhoto(f)
    const unread = small === f && !isJpegOrPng(f.type || 'image/jpeg')
    if (small.size > FILE_MAX_BYTES) return { title: tr(unread ? 'help.photoTooBigHeic' : 'help.photoTooBig') }
    // A photo this phone can't read (an iPhone's HEIC) goes as it is, to be downloaded
    if (unread) return { blob: f, kind: 'file', name: f.name, type: f.type }
    return { blob: small, kind: 'photo', name: small === f ? f.name || 'photo.jpg' : `${f.name.replace(/\.[^.]+$/, '') || 'photo'}.jpg`, type: small.type || 'image/jpeg' }
  }
  if (f.type.startsWith('video/') && f.size > FILE_MAX_BYTES) return { title: tr('help.videoKindUnplayable', { name: f.name }) }
  if (f.size > FILE_MAX_BYTES) return { title: tr('help.fileTooBig', { name: f.name, size: sizeText(f.size) }) }
  return { blob: f, kind: kind.kind === 'pdf' ? 'pdf' : 'file', name: f.name, type: f.type }
}

const WAYS: Array<{ id: 'camera' | 'gallery' | 'document'; icon: LineIconName; label: string; accept?: string; capture?: boolean }> = [
  { id: 'camera', icon: 'camera', label: 'chat.takePhoto', accept: 'image/*', capture: true },
  { id: 'gallery', icon: 'image', label: 'chat.gallery', accept: 'image/*,video/*' },
  { id: 'document', icon: 'file', label: 'chat.document' },
]

/** "Add a photo, video or file": three plain choices; what is picked is looked at before it goes. */
export function AddSheet({ open, onClose, onPicked }: { open: boolean; onClose: () => void; onPicked: (f: File) => void }) {
  const t = useT()
  const inputs = useRef<Record<string, HTMLInputElement | null>>({})
  return (
    <>
      {/* Outside the sheet: it closes when a way is tapped, and the phone's picker answers afterwards */}
      {WAYS.map((w) => (
        <input
          key={w.id}
          ref={(el) => {
            inputs.current[w.id] = el
          }}
          data-way={w.id}
          type="file"
          accept={w.accept}
          {...(w.capture ? { capture: 'environment' as const } : {})}
          className="sr-only"
          tabIndex={-1}
          aria-hidden="true"
          onChange={(e) => {
            const f = e.target.files?.[0]
            e.target.value = ''
            if (f) onPicked(f)
          }}
        />
      ))}
      <Sheet stepBack={STEP_BACK} open={open} title={t('chat.add')} onClose={onClose}>
        <div className="flex flex-col gap-2">
          {WAYS.map((w) => (
            <button
              key={w.id}
              type="button"
              className="flex min-h-14 items-center gap-4 rounded-2xl border border-line bg-bg px-4 py-2 text-left font-medium"
              onClick={() => {
                onClose()
                inputs.current[w.id]?.click()
              }}
            >
              <span className="text-link">
                <LineIcon name={w.icon} size={24} />
              </span>
              <span className="min-w-0 break-words">{t(w.label)}</span>
            </button>
          ))}
          <Button variant="secondary" className="mt-2" onClick={onClose}>
            {t('common.cancel')}
          </Button>
        </div>
      </Sheet>
    </>
  )
}

/** The file as it will go, whole screen: words can be added, another chosen, or left. The phone's Back closes it. */
export function Preview({ file, words, onWords, onOther, onCancel, onSend }: {
  file: Ready | null
  words: string
  onWords: (text: string) => void
  onOther: () => void
  onCancel: () => void
  onSend: () => void
}) {
  const t = useT()
  const [url, setUrl] = useState<string | null>(null)
  const title = useRef<HTMLHeadingElement>(null)
  const box = useRef<HTMLDivElement>(null)
  const cancel = useRef(onCancel)
  useEffect(() => {
    cancel.current = onCancel
  })
  useEffect(() => {
    if (!file) return
    const made = URL.createObjectURL(file.blob)
    setUrl(made)
    return () => URL.revokeObjectURL(made)
  }, [file])
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null
    title.current?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') cancel.current()
      if (e.key !== 'Tab') return
      const all = Array.from(box.current?.querySelectorAll<HTMLElement>('button, textarea, video') ?? [])
      const first = all[0]
      const last = all.at(-1)
      if (e.shiftKey && (document.activeElement === first || document.activeElement === title.current)) {
        e.preventDefault()
        last?.focus()
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault()
        first?.focus()
      }
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
      before?.focus()
    }
  }, [])
  const name = file ? (file.kind === 'photo' ? t('help.photo') : file.name) : t('common.loading')
  return (
    <div ref={box} role="dialog" aria-modal="true" aria-labelledby="preview-title" className="fixed inset-0 z-30 mx-auto flex max-w-lg flex-col bg-scrim">
      <div className="flex items-center justify-between px-1 py-1">
        <h2 id="preview-title" ref={title} tabIndex={-1} className="sr-only">
          {name}
        </h2>
        <button type="button" aria-label={t('common.cancel')} onClick={onCancel} className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full">
          <LineIcon name="x" size={26} />
        </button>
        <button type="button" onClick={onOther} className="min-h-12 px-4 font-semibold text-link">
          {t('chat.chooseOther')}
        </button>
      </div>
      <div className="flex min-h-0 flex-1 items-center justify-center p-2">
        {!file || !url ? (
          <Spinner label={t('common.loading')} />
        ) : file.kind === 'photo' ? (
          <img src={url} alt={t('help.photo')} className="max-h-full max-w-full object-contain" />
        ) : file.kind === 'video' ? (
          <video src={url} controls playsInline preload="metadata" className="max-h-full max-w-full" />
        ) : (
          <div className="flex flex-col items-center gap-3 px-6 text-center">
            <LineIcon name="file" size={64} />
            <p className="font-semibold [overflow-wrap:anywhere]">{file.name}</p>
            <p className="text-sm text-muted">{sizeText(file.blob.size)}</p>
          </div>
        )}
      </div>
      <div className="flex items-end gap-2 bg-surface px-3 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <GrowingBox aria-label={t('chat.addWords')} placeholder={t('chat.addWords')} value={words} onChange={(e) => onWords(e.target.value)} className="border-edge" />
        <button type="button" aria-label={t('chat.send')} disabled={!file} onClick={onSend} className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-action text-action-ink active:bg-action-deep disabled:opacity-60">
          <LineIcon name="send" />
        </button>
      </div>
    </div>
  )
}
