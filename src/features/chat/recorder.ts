import { useCallback, useEffect, useRef, useState } from 'react'
import { VOICE_MAX_SECONDS } from '../../api/ticketFiles'

/** What the backend takes (VoiceFormat), the smallest and most common on Android first; an iPhone records MP4. */
const TYPES = ['audio/webm;codecs=opus', 'audio/ogg;codecs=opus', 'audio/mp4;codecs=mp4a.40.2', 'audio/mp4']
/** Plain speech: three minutes are about 700 KB. */
const BITS_PER_SECOND = 32_000
/** How many bars the moving picture of the voice has. */
export const BARS = 44

export interface Recording {
  blob: Blob
  seconds: number
}

/** Whether this phone can record at all (an old web view or a page without https can't): else no microphone is shown. */
export function canRecord(): boolean {
  return typeof MediaRecorder !== 'undefined' && typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia && TYPES.some((t) => MediaRecorder.isTypeSupported(t))
}

const extension = (type: string) => (type.includes('mp4') ? 'm4a' : type.includes('ogg') ? 'ogg' : 'webm')
export const voiceName = (blob: Blob) => `voice.${extension(blob.type)}`

type Phase = 'idle' | 'asking' | 'recording'

/**
 * Records one voice message: tap to start, tap to stop. It also stops by itself after 3 minutes, when a call takes the
 * microphone, and when the app goes to the background; what was recorded then waits to be listened to. Nothing is ever
 * sent from here.
 * @param onDone   a recording (one under a second is dropped: a slip of the thumb)
 * @param onRefused 'denied': the microphone isn't allowed; 'busy': another app has it, or there is none
 */
export function useRecorder({ onDone, onRefused }: { onDone: (r: Recording) => void; onRefused: (why: 'denied' | 'busy') => void }) {
  const [phase, setPhase] = useState<Phase>('idle')
  const [seconds, setSeconds] = useState(0)
  const [levels, setLevels] = useState<number[]>([])
  const live = useRef<{ recorder: MediaRecorder; stream: MediaStream; startedAt: number; keep: boolean; audio: AudioContext | null; timer: number } | null>(null)
  const calls = useRef({ onDone, onRefused })
  useEffect(() => {
    calls.current = { onDone, onRefused }
  })
  const asked = useRef(0)

  const finish = useCallback((keep: boolean) => {
    asked.current++   // a permission question still open: its answer comes too late
    const now = live.current
    if (!now) {
      setPhase('idle')
      return
    }
    now.keep = keep
    if (now.recorder.state !== 'inactive') now.recorder.stop()
  }, [])

  useEffect(() => {
    const hidden = () => {
      if (document.visibilityState === 'hidden' && live.current) finish(true)
    }
    document.addEventListener('visibilitychange', hidden)
    return () => {
      document.removeEventListener('visibilitychange', hidden)
      finish(false)
    }
  }, [finish])

  const start = useCallback(async () => {
    if (live.current) return
    const mine = ++asked.current
    setPhase('asking')
    let stream: MediaStream
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 } })
    } catch (e) {
      if (mine !== asked.current) return
      setPhase('idle')
      const name = e instanceof DOMException ? e.name : ''
      calls.current.onRefused(name === 'NotAllowedError' || name === 'SecurityError' ? 'denied' : 'busy')
      return
    }
    if (mine !== asked.current) {
      stream.getTracks().forEach((t) => t.stop())
      return
    }
    const mimeType = TYPES.find((t) => MediaRecorder.isTypeSupported(t))
    let recorder: MediaRecorder
    try {
      recorder = new MediaRecorder(stream, { mimeType, audioBitsPerSecond: BITS_PER_SECOND })
    } catch {
      stream.getTracks().forEach((t) => t.stop())
      setPhase('idle')
      calls.current.onRefused('busy')
      return
    }
    const parts: Blob[] = []
    const now = { recorder, stream, startedAt: Date.now(), keep: true, audio: null as AudioContext | null, timer: 0 }
    live.current = now
    recorder.ondataavailable = (e) => {
      if (e.data.size > 0) parts.push(e.data)
    }
    recorder.onstop = () => {
      window.clearInterval(now.timer)
      stream.getTracks().forEach((t) => t.stop())
      void now.audio?.close().catch(() => {})
      live.current = null
      setPhase('idle')
      const length = (Date.now() - now.startedAt) / 1000
      if (now.keep && length >= 1 && parts.length) {
        // The type without its codec, as the backend names it
        const blob = new Blob(parts, { type: (recorder.mimeType || mimeType || 'audio/webm').split(';')[0] })
        calls.current.onDone({ blob, seconds: Math.min(VOICE_MAX_SECONDS, Math.max(1, Math.round(length))) })
      }
    }
    recorder.onerror = () => finish(true)
    // A phone call takes the microphone away
    stream.getAudioTracks()[0]?.addEventListener('ended', () => finish(true))
    let level = () => 0
    try {
      const audio = new AudioContext()
      const meter = audio.createAnalyser()
      meter.fftSize = 256
      audio.createMediaStreamSource(stream).connect(meter)
      const data = new Uint8Array(meter.fftSize)
      level = () => {
        meter.getByteTimeDomainData(data)
        return Math.min(1, Math.max(...data.map((v) => Math.abs(v - 128))) / 80)
      }
      now.audio = audio
    } catch {
      /* no meter on this phone: the bars stay low, the recording is fine */
    }
    setSeconds(0)
    setLevels([])
    setPhase('recording')
    recorder.start()
    now.timer = window.setInterval(() => {
      const passed = (Date.now() - now.startedAt) / 1000
      setSeconds(Math.floor(passed))
      setLevels((l) => [...l, level()].slice(-BARS))
      if (passed >= VOICE_MAX_SECONDS) finish(true)
    }, 150)
  }, [finish])

  return { phase, seconds, levels, start, stop: () => finish(true), cancel: () => finish(false) }
}

/** "0:21" */
export const clockOf = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`
