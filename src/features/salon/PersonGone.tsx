import { Banner } from '../../components/ui'
import { useT } from '../../i18n'

/** Somebody they chose isn't on that profile any more: `now` is. Nobody is chosen for them in that person's place without a word. */
export interface PersonChanged {
  name: string
  now: string
  /** The profile, to find who is there now in the salon's list */
  id: string
  /** Which person they had chosen there, to leave that one out of an older list */
  person?: number
  /** A woman was chosen: said when the salon hasn't told us that the new one is one */
  askedWoman?: boolean
}

export function PersonGone({ gone, told, instead }: { gone: PersonChanged; /** The salon says of the new one that she is a woman; undefined: not read yet */ told: boolean | undefined; /** Another woman, chosen by the app where a woman was asked for */ instead?: string }) {
  const t = useT()
  return (
    <Banner tone="info">
      {[
        t('barber.personChanged', { name: gone.name, now: gone.now }),
        gone.askedWoman && told === false ? t('barber.notToldWoman', { name: gone.now }) : null,
        instead ? t('barber.choseInstead', { name: instead }) : null,
      ].filter(Boolean).join(' ')}
    </Banner>
  )
}
