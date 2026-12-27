import { useEffect, useState, type ReactNode } from 'react'
import type { ChatFile, ChatMessage, ChatTopic } from '../../api/chat'
import { LineIcon, type LineIconName } from '../../components/LineIcon'
import { Button } from '../../components/ui'
import { t as tr, useT, wholeTimes } from '../../i18n'
import { dateTimeIst, timeIst } from '../../lib/ist'
import { serviceName } from '../../lib/serviceName'
import { sizeText } from '../help/files'
import { readBlob } from './blobs'
import { dropMessage, sendAgain, useOutbox, type WaitingFile, type WaitingMessage } from './outbox'
import { useSteadyUrl } from './useSteadyUrl'
import { VoicePlayer } from './Voice'

const TOPIC: Record<ChatTopic, string> = { BOOKING: 'chat.q1', SALON_PROBLEM: 'chat.q2', MY_SALON: 'chat.q2', OTHER: 'chat.q3' }
export const topicText = (topic: ChatTopic) => tr(TOPIC[topic])

/** My side, on the right: the bubble, and under it when it went and whether it was seen. */
export function Mine({ children, foot, failed = false }: { children: ReactNode; foot?: ReactNode; failed?: boolean }) {
  return (
    <div className="ml-12 flex flex-col items-end gap-1">
      <div className={`max-w-full rounded-2xl rounded-br-md px-4 py-2.5 [overflow-wrap:anywhere] ${failed ? 'border border-bad/60 bg-surface text-ink' : 'border border-brand bg-brand-deep text-brand-deep-ink'}`}>{children}</div>
      {foot}
    </div>
  )
}

/** Our side, on the left, with who writes: "Clozest support · Meena". */
export function Ours({ name, children, foot }: { name: string | null | undefined; children: ReactNode; foot?: ReactNode }) {
  return (
    <div className="mr-10 flex flex-col items-start gap-1">
      {name !== undefined && (
        <span className="pl-1 text-xs text-muted">
          {tr('chat.title')}
          {name && ` · ${name}`}
        </span>
      )}
      <div className="max-w-full rounded-2xl rounded-bl-md border border-line bg-raised px-4 py-2.5 [overflow-wrap:anywhere]">{children}</div>
      {foot}
    </div>
  )
}

export function Foot({ children, icon, tone = 'text-muted' }: { children: ReactNode; icon?: LineIconName; tone?: string }) {
  return (
    <span className={`flex items-center justify-end gap-1 px-1 text-xs ${tone}`}>
      {children}
      {icon && <LineIcon name={icon} size={15} />}
    </span>
  )
}

/** The visit a message is about. */
function VisitCard({ salonName, startsAt, services }: { salonName: string; startsAt: string; services?: string[] }) {
  return (
    <div className="-mx-2 mb-2 flex items-center gap-3 rounded-2xl border border-line bg-raised p-3 text-ink">
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand/15 text-link">
        <LineIcon name="salon" />
      </span>
      <span className="flex min-w-0 flex-col">
        <span className="font-semibold break-words">{salonName}</span>
        <span className="text-sm text-muted">{dateTimeIst(startsAt)}</span>
        {services && services.length > 0 && <span className="text-sm text-muted">{services.map(serviceName).join(', ')}</span>}
      </span>
    </div>
  )
}

const photoBox = 'block max-h-72 w-[236px] max-w-full rounded-xl object-contain'

function Picture({ f, url, onBroken }: { f: ChatFile; url: string; onBroken: () => void }) {
  const t = useT()
  const { src, broken } = useSteadyUrl(url, onBroken)
  return (
    <a href={url} target="_blank" rel="noreferrer" aria-label={t('help.openPhoto', { name: f.name ?? '' })} className="-mx-2 block">
      <img src={src} alt={f.name ?? t('help.photo')} loading="lazy" onError={broken} className={photoBox} />
    </a>
  )
}

function Film({ url, onBroken }: { url: string; onBroken: () => void }) {
  const { src, broken } = useSteadyUrl(url, onBroken)
  return <video controls preload="metadata" src={src} onError={broken} className={`-mx-2 ${photoBox} bg-black`} />
}

/** One file of a message, shown for what it is: a photo, a video, a voice message, a document, or only to download. */
function FileView({ f, onBroken }: { f: ChatFile; onBroken: () => void }) {
  const t = useT()
  // What it was, so a removed recording never reads as a document
  const name = f.name ?? t(f.contentType.startsWith('audio/') ? 'chat.voiceMsg' : 'help.aFile')
  if (f.removed || !f.url) return <p className="text-sm opacity-80">{t('help.removedLine', { name, note: t('help.fileRemovedNote') })}</p>
  if (f.contentType.startsWith('audio/')) return <VoicePlayer url={f.url} seconds={f.durationSeconds ?? 1} onBroken={onBroken} className="w-[220px]" />
  if (f.contentType.startsWith('image/')) {
    return <Picture f={f} url={f.url} onBroken={onBroken} />
  }
  if (f.contentType.startsWith('video/')) return <Film url={f.url} onBroken={onBroken} />
  const pdf = f.contentType === 'application/pdf'
  return (
    <a href={pdf ? f.url : (f.downloadUrl ?? f.url)} {...(pdf ? { target: '_blank', rel: 'noreferrer' } : {})} className="flex min-h-12 items-center gap-3">
      <LineIcon name="file" size={26} />
      <span className="min-w-0">
        <span className="underline">{f.name ?? t(pdf ? 'help.documentPdf' : 'help.fileName')}</span>
        <span className="block text-sm opacity-80">{sizeText(f.sizeBytes)}</span>
      </span>
    </a>
  )
}

/** A message that is in the conversation: mine or support's. */
export function Message({ m, named, onBroken }: { m: ChatMessage; named: boolean; onBroken: (seq: number) => void }) {
  const t = useT()
  const inside = (
    <div className="flex flex-col gap-2">
      {m.topic && !m.visit && <span className="text-sm opacity-90">{topicText(m.topic)}</span>}
      {m.visit && <VisitCard salonName={m.visit.salonName} startsAt={m.visit.startsAt} />}
      {m.files.map((f) => (
        <FileView key={f.id} f={f} onBroken={() => onBroken(m.seq)} />
      ))}
      {m.body && <p className="whitespace-pre-wrap">{wholeTimes(m.body)}</p>}
    </div>
  )
  const at = timeIst(m.at)
  if (m.fromSupport) {
    return (
      <Ours name={named ? m.supportName : undefined} foot={<Foot>{at}</Foot>}>
        {inside}
      </Ours>
    )
  }
  return (
    <Mine
      foot={
        <Foot icon={m.seen ? 'checks' : 'check'}>
          {at} · {t(m.seen ? 'chat.seen' : 'chat.sent')}
        </Foot>
      }
    >
      {inside}
    </Mine>
  )
}

/** A waiting file's own address on this phone, freed when it leaves the screen. */
export function useBlobUrl(key: string): string | null {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    let made: string | null = null
    let gone = false
    void readBlob(key).then((blob) => {
      if (!blob || gone) return
      made = URL.createObjectURL(blob)
      setUrl(made)
    })
    return () => {
      gone = true
      if (made) URL.revokeObjectURL(made)
    }
  }, [key])
  return url
}

function WaitingFileView({ f, progress, onCancel }: { f: WaitingFile; progress: number | null; onCancel: (() => void) | null }) {
  const t = useT()
  const url = useBlobUrl(f.key)
  if (f.kind === 'voice') return url ? <VoicePlayer url={url} seconds={f.seconds ?? 1} className="w-[220px]" /> : <span>{t('chat.voiceMsg')}</span>
  if ((f.kind !== 'photo' && f.kind !== 'video') || !url) {
    return (
      <span className="flex items-center gap-3">
        <LineIcon name={f.kind === 'video' || f.kind === 'photo' ? 'image' : 'file'} size={26} />
        <span className="min-w-0">
          {f.name}
          <span className="block text-sm opacity-80">{sizeText(f.size)}</span>
        </span>
      </span>
    )
  }
  return (
    <span className="relative -mx-2 block overflow-hidden rounded-xl">
      {f.kind === 'photo' ? <img src={url} alt={t('help.photo')} className={photoBox} /> : <video src={url} muted playsInline preload="metadata" className={`${photoBox} min-h-32 bg-black`} />}
      {f.kind === 'video' && progress !== null && (
        <span className="absolute inset-0 flex flex-col justify-end bg-scrim/55 p-3 text-white">
          {onCancel && (
            <button type="button" onClick={onCancel} aria-label={t('common.cancel')} className="mb-auto ml-auto flex h-12 w-12 items-center justify-center rounded-full bg-scrim/80">
              <LineIcon name="x" size={24} />
            </button>
          )}
          <span className="text-sm">{t('chat.sending', { percent: Math.round(progress * 100) })}</span>
          <span role="progressbar" aria-label={t('help.progressLabel', { name: f.name })} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress * 100)} className="mt-2 block h-1.5 overflow-hidden rounded-full bg-white/30">
            <span className="block h-full rounded-full bg-brand" style={{ width: `${Math.round(progress * 100)}%` }} />
          </span>
        </span>
      )}
    </span>
  )
}

/** A message of mine not in the conversation yet: on its way, waiting for the internet, or "Not sent". */
export function Waiting({ m, onDropped }: { m: WaitingMessage; onDropped: () => void }) {
  const t = useT()
  const offline = useOffline()
  const foot = m.status === 'failed' ? (
    <>
      <span role="alert" className="flex items-center gap-1 text-right text-sm text-bad">
        <LineIcon name="warn" size={17} />
        <span>
          {t('chat.notSent')}
          {m.error && `. ${m.error}`}
        </span>
      </span>
      <span className="flex flex-wrap justify-end gap-2">
        <Button variant="secondary" className="px-4 text-sm" onClick={() => { dropMessage(m.id); onDropped() }}>
          {t('chat.delete')}
        </Button>
        <Button variant="secondary" className="border-brand px-4 text-sm" onClick={() => sendAgain(m.id)}>
          {t('chat.again')}
        </Button>
      </span>
    </>
  ) : offline ? (
    <Foot icon="clock" tone="text-warn">
      {t('chat.waiting')}
    </Foot>
  ) : (
    <Foot>{t('chat.sendingNow')}</Foot>
  )
  return (
    <Mine failed={m.status === 'failed'} foot={foot}>
      <div className="flex flex-col gap-2">
        {m.topic && !m.visit && <span className="text-sm opacity-90">{topicText(m.topic)}</span>}
        {m.visit && <VisitCard salonName={m.visit.salonName} startsAt={m.visit.startsAt} services={m.visit.services} />}
        {m.files.map((f) => (
          <WaitingFileView key={f.key} f={f} progress={m.status === 'sending' ? (m.progress ?? null) : null} onCancel={() => { dropMessage(m.id); onDropped() }} />
        ))}
        {m.text && <p className="whitespace-pre-wrap">{wholeTimes(m.text)}</p>}
      </div>
    </Mine>
  )
}

/** No internet, as the phone says it. */
export function useOffline(): boolean {
  const [offline, setOffline] = useState(() => typeof navigator !== 'undefined' && navigator.onLine === false)
  useEffect(() => {
    const look = () => setOffline(navigator.onLine === false)
    window.addEventListener('online', look)
    window.addEventListener('offline', look)
    return () => {
      window.removeEventListener('online', look)
      window.removeEventListener('offline', look)
    }
  }, [])
  return offline
}

export const useWaiting = () => useOutbox((s) => s.list)
