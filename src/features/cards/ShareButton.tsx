import { useEffect, useState } from 'react'
import type { CardInput } from '../../cards'
import { LineIcon } from '../../components/LineIcon'
import { LOADER } from '../../components/movements'
import { Button } from '../../components/ui'
import { useT } from '../../i18n'
import { sharePngInApp } from '../../lib/appShare'
import { isApp } from '../../lib/platform'

const FILE = 'clozest-card.png'

/**
 * Share a card as a picture (a birthday card, or an ad with `text`: whose it is and the salon's own page). It is drawn as soon as the button is on the screen, because a browser opens its
 * share sheet only straight after a tap. Where files can't be shared, the picture is saved instead.
 */
export function ShareButton({ card, title: given, text, quiet = false, className = '' }: { card: CardInput; title?: string; text?: string; quiet?: boolean; className?: string }) {
  const t = useT()
  const [picture, setPicture] = useState<Blob | 'failed' | null>(null)
  const [note, setNote] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  const key = JSON.stringify([card, attempt])

  useEffect(() => {
    let live = true
    setPicture(null)
    import('../../cards/picture')
      .then((m) => m.cardPicture(card))
      .then((blob) => live && setPicture(blob))
      .catch(() => live && setPicture('failed'))
    return () => {
      live = false
    }
    // The card object is new on every drawing; what it says is in the key
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  async function share() {
    setNote(null)
    if (picture === 'failed') {
      setNote(t('cards.shareFailed'))
      return setAttempt((n) => n + 1)
    }
    if (!picture) return
    const title = given ?? t('cards.happyBirthday')
    if (isApp()) {
      if ((await sharePngInApp(picture, FILE, title, text)) === 'failed') setNote(t('cards.shareFailed'))
      return
    }
    const files = [new File([picture], FILE, { type: 'image/png' })]
    if (typeof navigator.share === 'function' && navigator.canShare?.({ files })) {
      // Closed without sending: nothing to say
      await navigator.share({ files, title, ...(text ? { text } : {}) }).catch(() => {})
      return
    }
    const url = URL.createObjectURL(picture)
    const a = document.createElement('a')
    a.href = url
    a.download = FILE
    a.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 10_000)
    setNote(t('cards.pictureSaved'))
  }

  return (
    <>
      {quiet ? (
        <button type="button" className={`min-h-12 px-3 text-sm text-link aria-disabled:opacity-50 ${className}`} aria-busy={picture === null} aria-disabled={picture === null} onClick={() => void share()}>
          {t('cards.share')}
        </button>
      ) : (
        <Button variant="secondary" className="w-full" progress={LOADER} busy={picture === null} onClick={() => void share()}>
          <LineIcon name="share" />
          {t('cards.share')}
        </Button>
      )}
      {note && (
        <p role="status" className="pt-1 text-center text-sm text-muted">
          {note}
        </p>
      )}
    </>
  )
}
