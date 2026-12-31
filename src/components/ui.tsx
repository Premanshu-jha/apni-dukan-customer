import { useContext, useEffect, useId, useLayoutEffect, useRef, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type Ref, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { Link, useLocation, useNavigate, useNavigationType } from 'react-router'
import { HelpButton } from '../features/help/HelpButton'
import { isHelpScreen, useHelpLink } from '../features/help/helpLink'
import { useT } from '../i18n'
import { goBack } from '../lib/nav'
import { LineIcon } from './LineIcon'
import { ButtonFace, type Progress } from './motion/ButtonFace'
import { fade } from './motion/move'
import { ShapesSwap } from './motion/ShapesSwap'
import { panelIn, type StepBack } from './motion/stepBack'
import { InTabShell } from './tabShell'

type Variant = 'primary' | 'secondary' | 'danger' | 'ghost'

const variants: Record<Variant, string> = {
  // Disabled: grey, not a faded orange (navy on half-faded orange reads as brown); busy stays orange (see Button)
  primary:
    'bg-action text-action-ink font-semibold active:bg-action-deep disabled:opacity-60 disabled:bg-raised disabled:text-muted disabled:border disabled:border-line',
  secondary: 'bg-raised text-ink border border-line hover:bg-line',
  danger: 'bg-bad/15 text-bad border border-bad/40 hover:bg-bad/20',
  ghost: 'text-ink hover:bg-raised',
}

/** A button's look, for the one that is held (motion/HoldButton.tsx). */
export const buttonLook = (variant: Variant, className = '') =>
  `inline-flex min-h-12 items-center justify-center gap-2 rounded-xl px-5 py-1.5 text-base transition disabled:cursor-not-allowed disabled:opacity-60 aria-disabled:cursor-progress ${variants[variant]} ${className}`

/**
 * `progress`: its words turn into a loader while busy, and into a tick when done; without it, a small spinner beside the words.
 * `stays`: while busy it is only blocked, as the main button is, so that the focus can come back to it.
 */
export function Button({
  variant = 'primary',
  busy = false,
  progress,
  stays = variant === 'primary',
  className = '',
  children,
  disabled,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; busy?: boolean; progress?: Progress; stays?: boolean; ref?: Ref<HTMLButtonElement> }) {
  return (
    <button
      type="button"
      {...rest}
      // The main button stays orange while busy (with the spinner): the tap, and Enter in a form (it clicks the default
      // button), are only blocked. Other buttons are disabled while busy, as before.
      disabled={disabled || (busy && !stays)}
      aria-busy={busy || rest['aria-busy'] || undefined}
      aria-disabled={(busy && stays) || rest['aria-disabled'] || undefined}
      onClick={busy && stays ? (e) => e.preventDefault() : rest.onClick}
      className={buttonLook(variant, className)}
    >
      {progress ? (
        <>
          {busy && <SaysLoading />}
          <ButtonFace busy={busy} {...progress}>
            {children}
          </ButtonFace>
        </>
      ) : (
        <>
          {busy && <Spinner small />}
          {children}
        </>
      )}
    </button>
  )
}

export function Field({
  label,
  hint,
  error,
  id,
  ...rest
}: InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string; error?: string; id: string; ref?: Ref<HTMLInputElement> }) {
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="text-sm font-medium text-muted">
        {label}
      </label>
      <input
        id={id}
        {...rest}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : hint ? `${id}-hint` : undefined}
        className={`min-h-12 rounded-xl border bg-surface px-4 text-base text-ink placeholder:text-muted/75 focus:border-brand focus:outline-none ${error ? 'border-bad' : 'border-edge'}`}
      />
      {error ? (
        <p id={`${id}-error`} className="text-sm text-bad">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-sm text-muted">
          {hint}
        </p>
      ) : null}
    </div>
  )
}

export function Card({ children, className = '', id }: { children: ReactNode; className?: string; id?: string }) {
  return <div id={id} className={`rounded-2xl border border-line bg-surface p-4 ${className}`}>{children}</div>
}

/** What the small spinner says, for a loader that is only drawn (motion/HoldButton.tsx takes it as `saying`). */
export function SaysLoading() {
  const t = useT()
  return (
    <span role="status" className="sr-only">
      {t('ui.spinnerLoading')}
    </span>
  )
}

export function Spinner({ small = false, label }: { small?: boolean; label?: string }) {
  const t = useT()
  const size = small ? 'h-4 w-4 border-2' : 'h-8 w-8 border-[3px]'
  return (
    <span role="status" className="inline-flex items-center gap-3">
      <span className={`${size} animate-spin rounded-full border-muted/30 border-t-brand`} aria-hidden />
      <span className={label ? 'text-muted' : 'sr-only'}>{label ?? t('ui.spinnerLoading')}</span>
    </span>
  )
}

export function Loading({ label }: { label?: string }) {
  const t = useT()
  return (
    <div className="flex min-h-40 items-center justify-center">
      <Spinner label={label ?? t('common.loading')} />
    </div>
  )
}

type Tone = 'info' | 'good' | 'warn' | 'bad'
const tones: Record<Tone, string> = {
  info: 'border-line bg-raised text-ink',
  good: 'border-good/40 bg-good/10 text-good',
  warn: 'border-warn/40 bg-warn/10 text-warn',
  bad: 'border-bad/40 bg-bad/10 text-bad',
}

/** live={false} inside a region that already announces its changes (else each would be read out twice). */
export function Banner({ tone = 'info', children, live = true }: { tone?: Tone; children: ReactNode; live?: boolean }) {
  return (
    <div role={live ? (tone === 'bad' ? 'alert' : 'status') : undefined} className={`rounded-xl border px-4 py-3 text-sm ${tones[tone]}`}>
      {children}
    </div>
  )
}

export function ErrorState({ message, onRetry, action }: { message: string; onRetry?: () => void; action?: ReactNode }) {
  const t = useT()
  const { pathname } = useLocation()
  // Still failing after Try again: a way to tell us, with what went wrong already written in (signed out: Contact)
  const help = useHelpLink(t('ui.errorHelpAbout'), t('ui.errorHelpText', { message, screen: pathname }))
  return (
    <div className="flex flex-col items-center gap-4 py-10 text-center">
      <p className="text-muted">{message}</p>
      {onRetry && (
        <Button variant="secondary" onClick={onRetry}>
          {t('common.retry')}
        </Button>
      )}
      {action}
      {!isHelpScreen(pathname) && (
        <p className="text-sm text-muted">
          {t('ui.errorStillBefore')}{' '}
          <Link to={help} className="inline-flex min-h-12 items-center font-semibold text-link underline">
            {t('ui.errorWriteToUs')}
          </Link>
        </p>
      )}
    </div>
  )
}

export function EmptyState({ title, body, action }: { title: string; body?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-3 py-12 text-center">
      <p className="text-lg font-semibold">{title}</p>
      {body && <p className="max-w-xs text-muted">{body}</p>}
      {action}
    </div>
  )
}

/** How much of the bar has to give way for a title that must be whole: 0 nothing, 1 the word "Help", 2 the title's own first word. `key` null: not asked. */
function useTitleFit(key: string | null) {
  const bar = useRef<HTMLHeadingElement>(null)
  const [fit, setFit] = useState({ key, step: 0 })
  const step = key !== null && fit.key === key ? fit.step : 0
  useLayoutEffect(() => {
    if (key === null) return
    const look = () => {
      const el = bar.current
      if (el && step < 2 && el.scrollWidth > el.clientWidth) setFit({ key, step: step + 1 })
    }
    look()
    // A turned phone or another text size: tried again from the whole title
    const again = () => setFit({ key, step: 0 })
    window.addEventListener('resize', again)
    let gone = false
    void document.fonts?.ready.then(() => gone || look())
    return () => {
      gone = true
      window.removeEventListener('resize', again)
    }
  }, [key, step])
  return { bar, step }
}

/** Whether the bar's title is cut with "…" (asked only with a title). */
function useTitleCut(bar: RefObject<HTMLHeadingElement | null>, title: string | undefined): boolean {
  const [cut, setCut] = useState(false)
  useLayoutEffect(() => {
    if (title === undefined) return
    const look = () => setCut(bar.current !== null && bar.current.scrollWidth > bar.current.clientWidth + 1)
    look()
    window.addEventListener('resize', look)
    void document.fonts?.ready.then(look)
    return () => window.removeEventListener('resize', look)
  }, [bar, title])
  return title !== undefined && cut
}

/**
 * A new screen is told: the tab's title is the screen's, and the focus goes to its heading, so that a screen reader says where they
 * are and the next Tab starts there. Not on the app's first screen, not on Home reached by Back (the list puts the focus on the card),
 * and never away from where something else put it (a sheet, a star to tap, the tab bar).
 */
function useArrival(root: RefObject<HTMLElement | null>, title: string | undefined) {
  const { key, pathname } = useLocation()
  const how = useNavigationType()
  useEffect(() => {
    document.title = title ? `${title} · Clozest` : 'Clozest'
  }, [title])
  useEffect(() => {
    if (key === 'default' || (how === 'POP' && pathname === '/')) return
    if (document.activeElement && document.activeElement !== document.body) return
    const head = root.current?.querySelector<HTMLElement>('h1')
    if (!head) return
    head.tabIndex = -1
    head.focus({ preventScroll: true })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when the screen opens
  }, [])
}

/**
 * A screen with a title bar; `back` shows a back arrow (`onBack` runs first, e.g. to forget something). The bar also
 * has Help at the right (not on the help screens themselves); `help` says what this screen is about, to start Need
 * help's subject with (a salon's name, a booking's number), or false for none.
 */
export function Page({
  title,
  shortTitle,
  titleBelow = false,
  back,
  backReplace,
  backFixed = false,
  onBack,
  help,
  children,
  footer,
  tight = false,
  shapes,
}: {
  /** The screen is read for the first time: grey shapes in the place of `children`, which then cross into them (motion/ShapesSwap.tsx) */
  shapes?: ReactNode
  /** Less room between the parts, for a screen that must show a lot; 'small': large text on a low phone, the bar and the button closer too */
  tight?: boolean | 'small'
  title?: string
  /** What the title must never lose (a booking's number): with large text Help becomes its icon first, then this stands alone */
  shortTitle?: string
  /** A name that doesn't fit in the bar is shown whole under it (nothing else on the screen says it) */
  titleBelow?: boolean
  back?: boolean | string
  /** Always to `back`, whatever screen was before: a sign-in step, or a booking just made (behind it are the steps that made it) */
  backFixed?: boolean
  /** With a string `back`: go there in place of this screen (no history entry), so Back can't loop */
  backReplace?: boolean
  onBack?: () => void
  help?: false | { about?: string; text?: string; screen?: string }
  children: ReactNode
  footer?: ReactNode
}) {
  const navigate = useNavigate()
  const t = useT()
  const { pathname } = useLocation()
  const inTabShell = useContext(InTabShell)
  const withHelp = help !== false && !isHelpScreen(pathname)
  const { bar, step } = useTitleFit(shortTitle === undefined ? null : `${title} ${t('ui.help')}`)
  const root = useRef<HTMLDivElement>(null)
  useArrival(root, title)
  const cut = useTitleCut(bar, titleBelow ? title : undefined)
  // Read: what is in the bar at the foot comes as the content does; the bar itself stands there from the first frame
  const foot = useRef<HTMLDivElement>(null)
  const reading = shapes !== undefined
  const wasReading = useRef(reading)
  useLayoutEffect(() => {
    const read = wasReading.current && !reading
    wasReading.current = reading
    if (!read) return
    for (const el of Array.from(foot.current?.children ?? []) as HTMLElement[]) void fade(el, 1, 200, 0).then((there) => there && (el.style.opacity = ''))
  }, [reading])
  if (inTabShell && !back)
    return (
      <div ref={root} className="flex flex-1 flex-col">
        {/* Tighter than inner screens: the top bar takes 56 px, and the first salon must still show on a 360×640 phone */}
        <main className="flex flex-1 flex-col gap-3 px-4 pt-2 pb-4">
          {title && <h1 className="font-display text-xl font-bold">{title}</h1>}
          {children}
        </main>
        {footer && (
          <div className="sticky bottom-0 border-t border-line bg-bg/95 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur">
            {footer}
          </div>
        )}
      </div>
    )
  return (
    <div ref={root} className="flex flex-1 flex-col">
      {(title || back) && (
        <header data-bar="top" className="sticky top-0 z-10 flex min-h-14 items-center gap-2 bg-surface px-2 shadow-bar">
          {back && (
            <button
              type="button"
              aria-label={t('common.back')}
              onClick={() => {
                onBack?.()
                // The arrow and the phone's Back do the same; `back` is where to go when no screen is behind
                if (typeof back !== 'string') navigate(-1)
                else if (backReplace || backFixed) navigate(back, { replace: backReplace })
                else goBack(navigate, back)
              }}
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full hover:bg-raised"
            >
              <LineIcon name="back" size={24} />
            </button>
          )}
          {/* One line, cut with "…" (index.css): a screen whose title can be long shows it whole below */}
          {title && <h1 ref={bar} aria-label={step === 2 ? title : undefined} className={`bar-title min-w-0 flex-1 font-display font-semibold ${back ? '' : 'px-2'}`}>{step === 2 ? shortTitle : title}</h1>}
          {withHelp && (
            <span className="ml-auto shrink-0 pr-1">
              <HelpButton iconOnly={step > 0} about={help ? help.about : undefined} text={help ? help.text : undefined} screen={help ? help.screen : undefined} />
            </span>
          )}
        </header>
      )}
      <ShapesSwap as="main" grow loading={reading} shapes={shapes} className={`flex flex-1 flex-col px-4 ${tight ? 'gap-3 py-3' : 'gap-4 py-4'}`}>
        {/* The bar's title has all of it for a screen reader */}
        {cut && <p aria-hidden className="leading-snug font-semibold break-words">{title}</p>}
        {children}
      </ShapesSwap>
      {footer && (
        <div ref={foot} data-bar="bottom" className={`sticky bottom-0 z-[9] border-t border-line bg-bg/95 px-4 backdrop-blur ${tight === 'small' ? 'pt-2 pb-[max(8px,env(safe-area-inset-bottom))]' : 'pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]'}`}>
          {footer}
        </div>
      )}
    </div>
  )
}

/** How long after a sheet (or a question) opens a tap in it still belongs to the tap that opened it. */
const OPENING_MS = 500

/**
 * What comes up right under the finger: a sheet, or a question in the place of the button that asked it. The second half of a double
 * tap (or an impatient tap while its question was on the way) would answer what nobody has read yet. So for the first half second no
 * tap or click in it counts, a finger put down in that time neither; its edge lights up instead (`group-data-[too-soon]/scrim`), so a
 * tap is never lost without a sign. The keyboard and a screen reader (a click without a pointer: `detail` 0) count at once.
 */
export function FirstHalfSecond({ className = '', onClick, children }: { className?: string; onClick?: () => void; children: ReactNode }) {
  const [opening, setOpening] = useState(true)
  const [tooSoon, setTooSoon] = useState(false)
  const early = useRef(true)
  useEffect(() => {
    // From when it is on the screen, not from when it was made (a slow phone)
    let timer: ReturnType<typeof setTimeout> | undefined
    const frame = requestAnimationFrame(() => {
      timer = setTimeout(() => setOpening(false), OPENING_MS)
    })
    return () => {
      cancelAnimationFrame(frame)
      clearTimeout(timer)
    }
  }, [])
  useEffect(() => {
    if (!tooSoon) return
    const timer = setTimeout(() => setTooSoon(false), 700)
    return () => clearTimeout(timer)
  }, [tooSoon])
  return (
    <div
      data-opening={opening || undefined}
      data-too-soon={tooSoon || undefined}
      className={`group/scrim ${className}`}
      onPointerDownCapture={() => {
        early.current = opening
      }}
      onClickCapture={(e) => {
        const held = e.detail > 0 && (opening || early.current)
        early.current = false
        if (!held) return
        e.preventDefault()
        e.stopPropagation()
        setTooSoon(true)
      }}
      onClick={onClick}
    >
      {children}
    </div>
  )
}

/**
 * A sheet that comes up while the screen behind steps back (motion/stepBack.ts). It is drawn outside the screen, which would else take
 * it along; closed, it is gone at once, and only a drawing of it leaves.
 */
function Stepped({ how, onClose, panel, children }: { how: StepBack; onClose: () => void; panel: RefObject<HTMLDivElement | null>; children: ReactNode }) {
  const dim = useRef<HTMLSpanElement>(null)
  const first = useRef(how)
  useLayoutEffect(() => {
    const box = dim.current?.parentElement
    if (!box || !panel.current || !dim.current) return
    return panelIn(box, panel.current, dim.current, first.current)
  }, [panel])
  return createPortal(
    <FirstHalfSecond className="fixed inset-0 z-30 flex items-end justify-center" onClick={onClose}>
      <span ref={dim} aria-hidden className="absolute inset-0 bg-scrim" />
      {children}
    </FirstHalfSecond>,
    document.body,
  )
}

/** The dark part around a sheet, with the sheet in it. */
function Scrim({ onClose, children }: { onClose: () => void; children: ReactNode }) {
  return (
    <FirstHalfSecond className="fixed inset-0 z-30 flex items-end justify-center bg-scrim/60" onClick={onClose}>
      {children}
    </FirstHalfSecond>
  )
}

/**
 * A panel that slides up over the screen, for confirmations and choices. The first focus goes to its title, so a screen
 * reader hears what it is and no choice looks chosen; on closing, back to what opened it.
 */
export function Sheet({
  open,
  title,
  onClose,
  stepBack,
  children,
}: {
  open: boolean
  title: string
  onClose: () => void
  /** It slides in and the screen behind steps back (movements.ts); left out: both are there at once */
  stepBack?: StepBack
  children: ReactNode
}) {
  const panel = useRef<HTMLDivElement>(null)
  const head = useRef<HTMLHeadingElement>(null)
  // The latest onClose, so a parent re-render (a new inline function) doesn't re-run the focus handling
  const close = useRef(onClose)
  useEffect(() => {
    close.current = onClose
  }, [onClose])
  // Coming from below the screen, or going back to a button that isn't in sight: the page must not scroll for it
  const quiet = stepBack !== undefined
  useEffect(() => {
    if (!open) return
    const before = document.activeElement as HTMLElement | null
    const focusable = () =>
      Array.from(panel.current?.querySelectorAll<HTMLElement>('button:not([disabled]), a[href], input, select, textarea, [tabindex="0"]') ?? [])
        // Tab passes over the choices of a group that aren't its one stop: they are no first or last stop either
        .filter((el) => el.tabIndex >= 0)
    head.current?.focus({ preventScroll: quiet })
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close.current()
      if (e.key !== 'Tab') return
      const list = focusable()
      if (!list.length) return
      const first = list[0]
      const last = list[list.length - 1]
      if (e.shiftKey && (document.activeElement === first || document.activeElement === head.current)) {
        e.preventDefault()
        last.focus()
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault()
        first.focus()
      }
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
      before?.focus({ preventScroll: quiet })
    }
  }, [open, quiet])
  if (!open) return null
  const sheet = (
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
        className="relative max-h-[calc(100dvh-0.5rem)] w-full max-w-lg overflow-y-auto overscroll-contain rounded-t-3xl border-t border-line bg-surface px-5 pt-2 pb-[max(1.25rem,env(safe-area-inset-bottom))] group-data-[too-soon]/scrim:outline-3 group-data-[too-soon]/scrim:-outline-offset-3 group-data-[too-soon]/scrim:outline-brand"
      >
        <span aria-hidden className="mx-auto mb-3 block h-1 w-10 rounded-full bg-edge" />
        <h2 ref={head} tabIndex={-1} className="mb-3 font-display text-lg font-semibold outline-none!">{title}</h2>
        {children}
      </div>
  )
  return stepBack ? <Stepped how={stepBack} onClose={onClose} panel={panel}>{sheet}</Stepped> : <Scrim onClose={onClose}>{sheet}</Scrim>
}

/** The switch as it is drawn, 32 px high, inside a button of 48. */
export function SwitchTrack({ on }: { on: boolean }) {
  return (
    <span className={`relative block h-8 w-14 rounded-full border transition ${on ? 'border-brand bg-brand' : 'border-edge bg-raised'}`}>
      <span className={`absolute top-[3px] h-6 w-6 rounded-full transition ${on ? 'left-[27px] bg-brand-ink' : 'left-[3px] bg-ink'}`} />
    </span>
  )
}

/** An on/off switch with its label and a line of explanation; `busy` while the change is being saved. */
export function Switch({
  label,
  hint,
  on,
  busy = false,
  disabled = false,
  onChange,
}: {
  label: string
  hint?: string
  on: boolean
  busy?: boolean
  disabled?: boolean
  onChange: (on: boolean) => void
}) {
  const id = useId()
  return (
    <div className="flex items-center justify-between gap-3">
      <div className="min-w-0 [overflow-wrap:anywhere]">
        <p id={`${id}-label`} className="font-medium">
          {label}
        </p>
        {hint && (
          <p id={`${id}-hint`} className="text-sm text-muted">
            {hint}
          </p>
        )}
      </div>
      {/* While saving it stays focusable (aria-disabled, clicks ignored), so focus isn't lost to the page top */}
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-labelledby={`${id}-label`}
        aria-describedby={hint ? `${id}-hint` : undefined}
        aria-busy={busy}
        aria-disabled={busy || undefined}
        disabled={disabled}
        onClick={() => {
          if (!busy) onChange(!on)
        }}
        className="-my-2 flex h-12 w-14 shrink-0 items-center disabled:opacity-50 aria-disabled:opacity-50"
      >
        <SwitchTrack on={on} />
      </button>
    </div>
  )
}

export function Chip({
  selected,
  children,
  onClick,
  disabled,
  compact = false,
  label,
}: {
  /** What a screen reader says for it, when that is more than its text (a day button: "Today, Full") */
  label?: string
  selected: boolean
  children: ReactNode
  onClick: () => void
  disabled?: boolean
  /** Less side padding, for a grid of chips on a narrow phone (the free times) */
  compact?: boolean
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className={`min-h-12 shrink-0 rounded-xl border ${compact ? 'px-1.5' : 'px-4'} text-sm transition disabled:opacity-40 ${selected ? 'border-brand bg-brand-deep text-brand-deep-ink font-semibold' : 'border-line bg-surface text-ink hover:bg-raised'}`}
    >
      {children}
    </button>
  )
}
