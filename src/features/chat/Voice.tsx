import { useEffect, useRef, useState } from 'react'
import { LineIcon } from '../../components/LineIcon'
import { useT } from '../../i18n'
import { clockOf } from './recorder'
import { useSteadyUrl } from './useSteadyUrl'

/** A voice's shape, the same for every message (decoration): how far it has played is lighter. */
const SHAPE = Array.from({ length: 30 }, (_, i) => 5 + Math.round(Math.abs(Math.sin(i * 1.7) * 11 + Math.cos(i * 0.62) * 9)))

function Wave({ at }: { at: number }) {
  return (
    <svg aria-hidden="true" viewBox={`0 0 ${SHAPE.length * 5} 28`} preserveAspectRatio="none" className="h-7 min-w-0 flex-1">
      {SHAPE.map((h, i) => (
        <rect key={i} x={i * 5 + 1} y={14 - h / 2} width="3" height={h} rx="1.5" fill="currentColor" opacity={i / SHAPE.length < at ? 1 : 0.45} />
      ))}
    </svg>
  )
}

/** The one that plays: another started stops it, so two never talk at once. */
let sounding: HTMLAudioElement | null = null

/**
 * A voice message to play, stop and go on with. Its length comes with it (a recording made in a browser doesn't say).
 * `onBroken`: its link ran out or it can't be played: a fresh link is asked for (useSteadyUrl).
 */
export function VoicePlayer({ url, seconds, onBroken, className = '', solid = false }: {
  url: string
  seconds: number
  onBroken?: () => void
  className?: string
  /** The button in the brand's blue (listening before sending), not see-through as in a bubble */
  solid?: boolean
}) {
  const t = useT()
  const audio = useRef<HTMLAudioElement | null>(null)
  const [playing, setPlaying] = useState(false)
  const [at, setAt] = useState(0)
  const { src, broken } = useSteadyUrl(url, () => onBroken?.())

  useEffect(() => {
    const el = audio.current
    return () => {
      el?.pause()
      if (sounding === el) sounding = null
    }
  }, [])

  function toggle() {
    const el = audio.current
    if (!el) return
    if (!el.paused) {
      el.pause()
      return
    }
    if (sounding && sounding !== el) sounding.pause()
    sounding = el
    void el.play().catch(() => setPlaying(false))
  }

  return (
    <div role="group" aria-label={t('chat.voiceLen', { seconds })} className={`flex max-w-full items-center gap-2 ${className}`}>
      <button
        type="button"
        aria-label={t(playing ? 'chat.pause' : 'chat.play')}
        onClick={toggle}
        className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full ${solid ? 'bg-brand text-brand-ink' : 'bg-white/15 text-white'}`}
      >
        <LineIcon name={playing ? 'pause' : 'play'} size={24} />
      </button>
      <Wave at={playing || at > 0 ? at / seconds : 0} />
      <span className="shrink-0 text-sm tabular-nums">{clockOf(playing || at > 0 ? at : seconds)}</span>
      {/* Read only when played: a long chat downloads nothing by itself */}
      <audio
        ref={audio}
        src={src}
        preload="none"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => {
          setPlaying(false)
          setAt(0)
        }}
        onTimeUpdate={(e) => setAt(Math.min(seconds, e.currentTarget.currentTime))}
        onError={() => {
          setPlaying(false)
          broken()
        }}
      />
    </div>
  )
}

/** The voice as it is being recorded: higher bars when it hears more. */
export function LiveWave({ levels, bars }: { levels: number[]; bars: number }) {
  const shown = [...Array.from({ length: Math.max(0, bars - levels.length) }, () => 0), ...levels]
  return (
    <svg aria-hidden="true" viewBox={`0 0 ${bars * 5} 48`} preserveAspectRatio="none" className="h-12 w-full text-link">
      {shown.map((l, i) => {
        const h = 4 + l * 40
        return <rect key={i} x={i * 5 + 1} y={24 - h / 2} width="3" height={h} rx="1.5" fill="currentColor" />
      })}
    </svg>
  )
}
