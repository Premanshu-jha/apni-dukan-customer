import { Component, lazy, Suspense, useRef, type ReactNode } from 'react'
import type { MessageCard } from '../../api/cards'
import type { CardInput } from '../../cards'
import { useLanguage } from '../../i18n'
import { cardInput } from './model'
import { useShown } from './seen'

// The drawing and the card letters are a separate download, fetched only when a card is shown
const load = () => lazy(() => import('../../cards/SalonCard').then((m) => ({ default: m.SalonCard })))
let Drawn = load()

/** The drawing couldn't be downloaded (no internet): say so instead, and let it be asked for again. */
class Catch extends Component<{ instead: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    Drawn = load()
    return { failed: true }
  }
  render() {
    return this.state.failed ? this.props.instead : this.props.children
  }
}

/**
 * A small picture of the salon's own photo (in a row, under the gallery): the same 4:5 box as the drawn cards, the
 * photo cut to fit, "Made with AI" in small letters across its foot.
 */
export const SMALL_OWN =
  '[&_[data-card=own]]:relative [&_[data-card=own]]:aspect-[4/5] [&_[data-card=own]>img]:h-full [&_[data-card=own]>img]:object-cover ' +
  '[&_[data-card=own]>*+span]:absolute [&_[data-card=own]>*+span]:inset-x-0 [&_[data-card=own]>*+span]:bottom-0 [&_[data-card=own]>*+span]:p-0 [&_[data-card=own]>*+span]:text-[8px] [&_[data-card=own]>*+span]:leading-[10px] [&_[data-card=own]>*+span]:break-words'

export function Art({ card, instead, quiet = true }: { card: CardInput; instead?: ReactNode; quiet?: boolean }) {
  const blank = <span className="block aspect-[4/5] bg-raised" />
  return (
    <Catch instead={instead ?? blank}>
      <Suspense fallback={blank}>
        <Drawn card={card} quiet={quiet} />
      </Suspense>
    </Catch>
  )
}

/** The small picture beside a message. Silent for screen readers: the row already says it. */
export function SmallCard({ card }: { card: MessageCard }) {
  const lang = useLanguage()
  const input = cardInput(card, lang)
  const ref = useRef<HTMLSpanElement>(null)
  useShown(ref, input ? card.id : null)
  if (!input) return null
  return (
    <span ref={ref} aria-hidden className={`relative block w-12 shrink-0 self-start overflow-hidden rounded-lg ring-1 ring-line ${SMALL_OWN}`}>
      <Art card={input} />
    </span>
  )
}
