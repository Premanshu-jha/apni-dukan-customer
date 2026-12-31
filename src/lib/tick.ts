import { Capacitor, registerPlugin } from '@capacitor/core'
import { isApp } from './platform'

/** The app's own plugin (android/.../TickPlugin.java, native level 9): Android's touch feedback. */
const Native = registerPlugin<{ tick(): Promise<void> }>('Tick')

/**
 * One light tick under the finger, in the Play Store app. The phone's own touch vibration setting decides whether it is
 * felt. Nothing on the website, in an app without the plugin, or with "Remove animations" on (read at every tick, so a
 * changed setting counts at once). Never fails and is never waited for: the screen must say the same without it.
 */
export function tick(): void {
  try {
    if (!isApp() || !Capacitor.isPluginAvailable('Tick')) return
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
    void Native.tick().catch(() => {})
  } catch {
    /* no tick here */
  }
}
