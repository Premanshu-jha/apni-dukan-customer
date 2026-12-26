import { Share } from '@capacitor/share'
import { isApp } from './platform'

/** The salon's own page on the website: what is shared, and what opens in the app on a phone that has it. */
export const salonLink = (salonId: string) => `https://clozest.in/salons/${salonId}`

/**
 * A text through the phone's own share menu (WhatsApp is in it, and the person chooses). 'copied' where a browser has no such
 * menu: the text is on the clipboard instead. Closing the menu is no failure.
 */
export async function shareText(title: string, text: string): Promise<'done' | 'copied' | 'failed'> {
  try {
    if (isApp()) {
      await Share.share({ title, text, dialogTitle: title })
      return 'done'
    }
    if (typeof navigator.share === 'function') {
      await navigator.share({ title, text })
      return 'done'
    }
    await navigator.clipboard.writeText(text)
    return 'copied'
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') return 'done'
    return /cancel/i.test(e instanceof Error ? e.message : String(e)) ? 'done' : 'failed'
  }
}
