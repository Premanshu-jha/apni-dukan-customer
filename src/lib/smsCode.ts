import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core'
import { useEffect, useRef } from 'react'
import { isApp } from './platform'

/**
 * Filling an SMS code from the SMS itself, in the Play Store app on Android (android/.../SmsCodePlugin.java). A screen
 * calls listenForSmsCode() just before it asks the backend to send a code; the code then goes into the box
 * (useSmsCode) in one of two ways, both started together, neither needing an SMS permission:
 * - Google's SMS Retriever, with no prompt, once the SMS carries this app's hash (a DLT template with the hash, sent
 *   by the backend: not yet);
 * - Google's SMS User Consent, for any SMS with a code (today's approved template): Google shows its own prompt with
 *   the message, and only if the person taps Allow does the app get it.
 * One SMS never brings both: the prompt waits 2 s for the Retriever, and one message per start. The app never sees
 * any other message. Denied, 5 minutes gone, no Google Play services, the website or an app without the plugin:
 * nothing happens, and typing works as always.
 */
interface SmsCodePlugin {
  start(): Promise<void>
  stop(): Promise<void>
  addListener(event: 'sms', listener: (event: { message: string }) => void): Promise<PluginListenerHandle>
}

const SmsCode = registerPlugin<SmsCodePlugin>('SmsCode')

/** Google's prompt waits at most this long after start (and a code older than that is never filled). */
const LISTEN_MS = 5 * 60 * 1000
/** Asking the backend for the code never waits longer than this for the listening to start (slow, old phones). */
const START_WAIT_MS = 1000

// The digits of the app's languages, in case an SMS ever has them (ours doesn't): Devanagari (hi, mr), Tamil,
// Telugu, Kannada
const DIGIT_ZEROS = [0x0966, 0x0be6, 0x0c66, 0x0ce6]

function asciiDigits(text: string): string {
  return text.replace(/[०-९௦-௯౦-౯೦-೯]/g, (ch) => {
    const cp = ch.codePointAt(0)!
    const zero = DIGIT_ZEROS.find((z) => cp >= z && cp <= z + 9)!
    return String(cp - zero)
  })
}

/**
 * The code in an SMS: its first number of 4 to 8 digits standing on its own (not part of a longer number like a phone
 * number, nor of a word like the app hash "App code Ab12345CdEf"), or null.
 */
export function codeFromSms(message: string): string | null {
  const match = /(?<![0-9A-Za-z])\d{4,8}(?![0-9A-Za-z])/.exec(asciiDigits(message))
  return match ? match[0] : null
}

/** Whether this phone can fill codes from the SMS: the Android app, with the plugin (an older app has none). */
export function canFillFromSms(): boolean {
  return isApp() && Capacitor.getPlatform() === 'android' && Capacitor.isPluginAvailable('SmsCode')
}

let listening: Promise<PluginListenerHandle> | null = null
/** The screen showing the code box now. */
let taker: ((code: string) => void) | null = null
/** A code that came while no code box was on screen (the code screen still opening), with when it came. */
let waiting: { code: string; at: number } | null = null
let stopTimer: ReturnType<typeof setTimeout> | null = null

function received(message: string) {
  const code = codeFromSms(message)
  if (!code) return
  if (taker) taker(code)
  else waiting = { code, at: Date.now() }
}

/**
 * Starts listening for the next SMS with a code (5 minutes), just before the code is asked for. Never fails and
 * never holds up sending for more than a second.
 */
export async function listenForSmsCode(): Promise<void> {
  if (!canFillFromSms()) return
  waiting = null
  const started = (async () => {
    listening ??= SmsCode.addListener('sms', ({ message }) => received(message))
    await listening
    await SmsCode.start()
  })().catch(() => {
    // No Google Play services, or it refused: typing works as always
  })
  await Promise.race([started, new Promise((resolve) => setTimeout(resolve, START_WAIT_MS))])
}

/** Stops listening (the code was sent somewhere else after all, or the code screen closed). */
export function stopListeningForSmsCode(): void {
  waiting = null
  if (canFillFromSms()) SmsCode.stop().catch(() => {})
}

/**
 * While the screen is open, a code the person allowed from an SMS is handed to onCode, if it has the box's length
 * (the screen decides whether to fill it). Leaving the screen stops listening, so Google's prompt never shows on
 * another screen.
 */
export function useSmsCode(length: number, onCode: (code: string) => void): void {
  const latest = useRef(onCode)
  useEffect(() => {
    latest.current = onCode
  })
  useEffect(() => {
    if (!canFillFromSms()) return
    if (stopTimer) clearTimeout(stopTimer)
    stopTimer = null
    const take = (code: string) => {
      if (code.length === length) latest.current(code)
    }
    taker = take
    if (waiting) {
      const fresh = Date.now() - waiting.at < LISTEN_MS
      const code = waiting.code
      waiting = null
      if (fresh) take(code)
    }
    return () => {
      if (taker !== take) return
      taker = null
      // Later, so that a screen drawn again at once (React's development double run) keeps listening
      stopTimer = setTimeout(() => {
        stopTimer = null
        if (!taker) stopListeningForSmsCode()
      }, 0)
    }
  }, [length])
}

/** For tests: forget everything. */
export function resetSmsCode(): void {
  listening = null
  taker = null
  waiting = null
  if (stopTimer) clearTimeout(stopTimer)
  stopTimer = null
}
