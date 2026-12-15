import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router'
import { authApi } from '../../api/auth'
import { needsEmail, useSession } from '../../store/session'
import { HowToList } from './HowToList'
import { hasUnreadReply, repliedCount } from './replied'
import { AttachmentPicker, useAttachments } from './Attach'
import { cleanedLength, sendError } from './text'
import { helpApi, helpKeys, useMyRequestsGlance, useOpenRequests } from '../../api/help'
import { useQueryClient } from '@tanstack/react-query'
import { isApiError, messageOf } from '../../api/errors'
import type { HelpTicket, MyRequest } from '../../api/types'
import { Banner, Button, Field, Page } from '../../components/ui'
import { SUPPORT_EMAIL } from '../../lib/config'
import { storage } from '../../lib/storage'
import { rememberAfterEmail } from '../auth/flow'
import { CallUs } from './CallUs'
import { OpenRequestPicker } from './OpenRequestPicker'
import { aboutClosed, CHECKING_MS, modeOf, openRequests, targetFrom, validKey, type Target, type Why } from './openRequests'
import { addToOpen } from './addToOpen'
import { nextKey } from './drafts'
import { useT } from '../../i18n'

/** The backend's limits (TicketService): a message of 10 to 5,000 characters, a subject of at most 100. */
const MESSAGE_MIN = 10
const MESSAGE_MAX = 5000
const SUBJECT_MAX = 100
/** Adding to an open request (TicketService.addToMine): 2 to 5,000 characters, or none with a file. */
const ADD_MIN = 2
/** What this person typed, kept until it's sent, so leaving or a failed send never loses it (never shown to another). */
const draftKey = (userId: string) => `ad.helpDraft.${userId}`

/**
 * /help: "Need help" — first "Write to us" (the customer writes to support; it becomes a ticket (CLZ-1042) and our
 * reply comes by email), then My requests with what is new there, then short answers to look up ("How do I…?").
 * Opened from every screen's Help button, from Profile and from "Let us know" when no salon is near (`?about=` fills
 * the subject, `?text=` the message). `keep=1` (the Help buttons, an error's "Write to us"): they only fill what is
 * still empty, so a draft typed earlier is never replaced. The answers are open to everyone signed in; writing needs
 * a verified email (the reply goes there): with it pending, Write to us (or a link that opens the form) says so on
 * this page, with one tap to verify and come back with the form open (`write=1`); it never sends anyone to the email
 * screen on its own, so someone stuck on that screen is not sent back to it. "Call us" and "WhatsApp us" are always
 * under Write to us, for everyone, email or not.
 */
/** Set when leaving for the email check with files picked (they can't come along). */
const FILES_DROPPED = 'ad.helpFilesDropped'

export function NeedHelp() {
  const t = useT()
  const navigate = useNavigate()
  const qc = useQueryClient()
  const location = useLocation()
  const [params] = useSearchParams()
  const user = useSession((s) => s.user)!
  const setUser = useSession((s) => s.setUser)
  const DRAFT_KEY = draftKey(user.id)
  const files = useAttachments()
  // A link that says what it's about ("Let us know", a booking) wins over an older, different draft (the same one,
  // back from a detour, stays)
  // `to`: the open request it goes into, or 'new' ("It's about something else"), as they last chose
  // `from`: the closed request's own draft these words came from (removed once they're sent, never before)
  const draft = storage.getJson<{ subject: string; message: string; to?: unknown; from?: string }>(DRAFT_KEY)
  // keep=1 (a Help button): a draft with a message always stays, the link only fills what it left empty (a subject
  // alone, with nothing written under it, is most likely the last Help button's and gives way to this one's)
  const keep = params.get('keep') === '1'
  // "Start a new request" on a closed request handed over its subject and words: a draft with their own words stays
  // (they're asked whether to start the new one instead), else the form starts with it as a new request
  const [next] = useState(() => storage.getJson<{ subject: string; message: string; from?: string }>(nextKey(user.id)))
  const keepTheirs = Boolean(next && draft?.message.trim())
  const startWith = next && !keepTheirs ? next : null
  const saved = next
    ? keepTheirs ? draft : null
    : keep
      ? draft?.message.trim() ? draft : null
      : !params.has('about') || draft?.subject === params.get('about') ? draft : null
  const [subject, setSubject] = useState(startWith ? startWith.subject.slice(0, SUBJECT_MAX) : saved?.subject || params.get('about') || '')
  const [message, setMessage] = useState(startWith ? startWith.message : saved?.message || params.get('text') || '')
  /** Their own draft was kept over the closed request's: "Start a new one about …" or "Keep mine". */
  const [askNext, setAskNext] = useState(keepTheirs)
  /** The closed request's draft whose words are now in this one: removed only once this is sent. */
  const [adoptedFrom, setAdoptedFrom] = useState<string | null>(() =>
    startWith ? (startWith.from ?? null) : (saved?.from ?? null),
  )
  /** The words are safe in this draft now: the hand-over is done (until then it stays, through reloads). */
  function tookOver(subjectNow: string, messageNow: string) {
    storage.setJson(DRAFT_KEY, { subject: subjectNow, message: messageNow, to: 'new', from: next?.from })
    storage.remove(nextKey(user.id))
  }
  useEffect(() => {
    // Nothing of theirs to keep: the form started with the closed request's words, kept as this draft
    if (startWith) tookOver(startWith.subject.slice(0, SUBJECT_MAX), startWith.message)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, on arrival
  }, [])
  /** Sent: the closed request's draft that these words came from goes too. */
  function forgetAdopted() {
    if (adoptedFrom?.startsWith('ad.requestDraft.')) storage.remove(adoptedFrom)
  }
  const hasDraft = Boolean(saved && (saved.subject.trim() || saved.message.trim()))
  // The form shows at once for a link that asks to write (a message to send, "Let us know") or a draft to finish;
  // a Help button's subject alone waits for Write to us, so the answers below are seen first
  const asksToWrite = params.get('write') === '1' || params.has('text') || (params.has('about') && !keep)
  const emailPending = needsEmail(user)
  const [writing, setWriting] = useState(!emailPending && (asksToWrite || hasDraft))
  /** Write to us tapped (or a link asked for the form) with the email pending: what writing needs, said here. */
  const [emailAsk, setEmailAsk] = useState(emailPending && asksToWrite)
  const requests = useMyRequestsGlance(!emailPending)
  const heading = useRef<HTMLHeadingElement | null>(null)
  const [busy, setBusy] = useState(false)
  // Back from verifying the email: the words were kept, the files couldn't be (they go with the page)
  const [error, setError] = useState<string | null>(() => {
    try {
      if (sessionStorage.getItem(FILES_DROPPED) !== null) {
        sessionStorage.removeItem(FILES_DROPPED)
        return t('help.filesDropped')
      }
    } catch {
      /* storage blocked: nothing to say */
    }
    return null
  })
  const [done, setDone] = useState<HelpTicket | null>(null)
  /** Added to an open request: which one (the confirmation names it). */
  const [added, setAdded] = useState<{ id: string; number: string } | null>(null)
  const [to, setTo] = useState<Target | undefined>(() => (startWith ? 'new' : targetFrom(saved?.to)))
  // The link filled something in (a screen's subject, a booking, an error's words): never chosen for them, and the
  // link's words never go into someone's open request untouched. With words for the message: a new request first.
  const linkAbout = params.get('about')
  const linkText = params.has('text')
  /** The screen Help was opened from (a key, `from`): sent as `about`, never as words in the message. */
  const screen = validKey(params.get('from'))   // the backend's pattern only; anything else isn't sent
  /** "About: …" taken off (the link's subject): then neither it nor the screen goes with an added message. */
  const [aboutRemoved, setAboutRemoved] = useState(false)
  // Read only once the form is open (the answers below need no list)
  const open = useOpenRequests(writing && !emailPending)
  /** The list took longer than a moment: the new-request form meanwhile, and nothing chosen for them if it comes. */
  const [slow, setSlow] = useState(false)
  /** Why requests they chose dropped out (closed, or not theirs): the form says so. */
  const [why, setWhy] = useState<Record<string, Why>>({})
  const [now] = useState(() => Date.now())
  // Offline the first read waits (paused) rather than fails: the normal form then too, never stuck on "Checking"
  const mode = modeOf(to, open.data, open.isError || open.fetchStatus === 'paused' || slow, {
    app: 'CUSTOMER',
    linkFilled: linkAbout !== null || linkText,
    linkText,
    late: slow,
    why,
    now,
  })
  // The list came after the form had offered a new request and they already typed: it stays a new request ("It's
  // about something else" chosen), so the subject stays and Send stays ready; the open ones are there to tap
  if (slow && to === undefined && open.data && openRequests(open.data).length > 0 && (message.trim() || subject.trim())) {
    setTo('new')
  }
  const adding = mode.kind === 'add' ? mode.request : null
  // The one open request, chosen for them, is kept as their choice: if our team closes it while they write, the form
  // says so (and becomes a new request) instead of quietly changing under them
  if (to === undefined && adding) setTo({ id: adding.id, number: adding.number, subject: adding.subject })
  // It closed (or isn't theirs) while they wrote: once, the new request's subject says which it was about
  const fellBack = mode.kind === 'new' ? mode.fellBack : undefined
  const [fallbackSeen, setFallbackSeen] = useState<string | null>(null)
  if (fellBack && fallbackSeen !== fellBack.number) {
    setFallbackSeen(fellBack.number)
    if (!subject.trim()) setSubject(aboutClosed(fellBack.number, fellBack.subject, t('help.aboutClosedPrefix')))
  }
  useEffect(() => {
    if (!fallbackSeen) return
    // The warning may be above the screen: brought into view and read out
    const warning = document.getElementById('help-fellback')
    warning?.scrollIntoView({ block: 'center' })
    warning?.focus()
  }, [fallbackSeen])
  useEffect(() => {
    if (mode.kind !== 'checking') return
    const timer = setTimeout(() => setSlow(true), CHECKING_MS)
    return () => clearTimeout(timer)
  }, [mode.kind])
  /** "You're offline. What you wrote is kept." (nothing was sent). */
  const [offline, setOffline] = useState(false)
  const sending = useRef(false)
  // From "Start a new request" on a closed request: the message box (their words, the subject set) once it's ready
  const focusNext = useRef(Boolean(next))
  useEffect(() => {
    if (!focusNext.current || mode.kind === 'checking') return
    focusNext.current = false
    const box = document.getElementById('help-message')
    box?.focus()
    box?.scrollIntoView?.({ block: 'center' })
  }, [mode.kind])
  // Opened by tapping Write to us (not on arrival): the form's first box gets the focus
  const focusForm = useRef(false)
  useEffect(() => {
    // Once the form knows what it is (the list read, or given up on): the subject box shows only for a new request
    if (writing && focusForm.current && mode.kind !== 'checking') {
      focusForm.current = false
      // Several open and none chosen: the first request card (the choice comes first); else the subject box (a new
      // request) or the message
      const box =
        mode.kind === 'choose'
          ? document.querySelector<HTMLInputElement>('input[name="help-to"]')
          : (document.getElementById('help-subject') ?? document.getElementById('help-message'))
      box?.focus()
      box?.scrollIntoView({ block: 'center' })
    }
  }, [writing, mode.kind])

  /** Write to us (or an answer's "Tell us"): the form, starting with this subject if none was typed yet. */
  function startWriting(about?: string) {
    if (emailPending) {
      // The reply needs a verified email: said here first (the person chooses to verify, or calls us instead)
      if (about && !subject.trim()) setSubject(about)
      setEmailAsk(true)
      requestAnimationFrame(() => document.getElementById('help-email-needed')?.focus())
      return
    }
    if (about && !subject.trim()) setSubject(about)
    focusForm.current = true
    setWriting(true)
  }

  useEffect(() => {
    if (done || added) return
    if (subject.trim() || message.trim()) storage.setJson(DRAFT_KEY, { subject, message, to, ...(adoptedFrom ? { from: adoptedFrom } : {}) })
    else storage.remove(DRAFT_KEY)
  }, [subject, message, to, done, added, DRAFT_KEY, adoptedFrom])

  useEffect(() => {
    if (done || added) heading.current?.focus()   // the form is gone: screen readers hear the ticket number
  }, [done, added])

  const length = cleanedLength(message)
  const withFiles = files.fileIds.length > 0
  // Into an open request only the message goes (2 to 5,000 characters, or none with a file); the link's subject goes
  // as the screen (`about`), shown as "About: …"
  const showAbout = adding !== null && !aboutRemoved && !!linkAbout?.trim()
  const problem = adding
    ? length > MESSAGE_MAX
      ? t('help.tooLong', { max: String(MESSAGE_MAX), length: String(length) })
      : null
    : length > 0 && length < MESSAGE_MIN
      ? t('help.tooShort', { min: String(MESSAGE_MIN) })
      : length > MESSAGE_MAX
        ? t('help.tooLong', { max: String(MESSAGE_MAX), length: String(length) })
        : null
  const ready =
    !files.sending &&
    !files.failed &&
    (adding
      ? length <= MESSAGE_MAX && (withFiles || length >= ADD_MIN)
      : mode.kind === 'new' && length >= MESSAGE_MIN && length <= MESSAGE_MAX)

  /** Into the open request (see addToOpen: offline, the quick re-check, closed or not theirs, a lost answer). */
  async function sendToOpen(request: MyRequest) {
    const outcome = await addToOpen(helpApi, request, message.trim(), files.fileIds, aboutRemoved ? null : screen)
    if (outcome.kind === 'added') {
      storage.remove(DRAFT_KEY)
      forgetAdopted()
      files.clear()
      qc.setQueryData(helpKeys.one(request.id), outcome.detail)
      void qc.invalidateQueries({ queryKey: helpKeys.mine })
      void qc.invalidateQueries({ queryKey: helpKeys.open })
      setAdded({ id: request.id, number: request.number })
    } else if (outcome.kind === 'fellBack') {
      if (outcome.fresh) qc.setQueryData(helpKeys.open, outcome.fresh)
      setWhy((w) => ({ ...w, [request.id]: outcome.why }))
    } else if (outcome.kind === 'offline') {
      setOffline(true)
    } else {
      const err = outcome.error
      // The banner adds "What you wrote is kept"; a file's answer says which file, and to add it again
      setError(isApiError(err, 'VALIDATION_FAILED') ? sendError(err.details, messageOf(err)) : messageOf(err))
    }
  }

  /** "Not needed? Discard" (after one confirm): this unsent draft only, never anything already sent. */
  function discardDraft() {
    setSubject('')
    setMessage('')
    files.clear()
    storage.remove(DRAFT_KEY)
    document.getElementById('help-message')?.focus()
  }

  async function send(e: React.FormEvent) {
    e.preventDefault()
    if (sending.current || !ready) return
    sending.current = true
    setBusy(true)
    setError(null)
    setOffline(false)
    if (adding) {
      try {
        await sendToOpen(adding)
      } finally {
        sending.current = false
        setBusy(false)
      }
      return
    }
    try {
      const ticket = await helpApi.ask(message.trim(), subject, files.fileIds, screen)
      storage.remove(DRAFT_KEY)
      forgetAdopted()
      files.clear()
      void qc.invalidateQueries({ queryKey: helpKeys.mine })   // My requests shows it at once
      void qc.invalidateQueries({ queryKey: helpKeys.open })
      setDone(ticket)
    } catch (err) {
      if (isApiError(err, 'PROFILE_INCOMPLETE')) {
        // The email stopped being verified meanwhile (changed on another device): read the profile again, verify,
        // then back here (what was typed is kept)
        void authApi.me().then(setUser).catch(() => {})
        const missing = (err.details.missing as string[] | undefined) ?? []
        if (missing.includes('email')) {
          // Said here, as for Write to us (what was typed stays in the draft; Verify my email goes and comes back)
          setWriting(false)
          setEmailAsk(true)
          requestAnimationFrame(() => document.getElementById('help-email-needed')?.focus())
          return
        }
      }
      setError(isApiError(err, 'VALIDATION_FAILED') ? sendError(err.details, messageOf(err)) : messageOf(err))
    } finally {
      sending.current = false
      setBusy(false)
    }
  }

  /**
   * Verify the email to write: there and back, with the form open. What is typed comes back from the draft kept on
   * this phone (never put in the address, where the history would keep it).
   */
  function verifyToWrite() {
    const next = new URLSearchParams(params)
    next.set('write', '1')
    next.delete('keep')
    // As typed (the draft keeps it untrimmed, and comes back only for the same subject)
    if (subject.trim()) next.set('about', subject)
    else next.delete('about')
    rememberAfterEmail(`${location.pathname}?${next}`, user.id)
    if (files.items.length > 0) {
      try {
        sessionStorage.setItem(FILES_DROPPED, '1')
      } catch {
        /* storage blocked */
      }
    }
    navigate('/verify-email')
  }

  if (added) {
    return (
      <Page title={t('help.needHelpTitle')} back="/">
        <h2 ref={heading} tabIndex={-1} className="text-lg font-semibold outline-none">
          {t('help.addedTitle', { number: added.number })}
        </h2>
        <Banner tone="good">{t('help.addedBody', { number: added.number })}</Banner>
        <Button
          onClick={() => {
            navigate('/help/requests', { replace: true })
            navigate(`/help/requests/${added.id}`, { state: { fromList: true } })
          }}
        >
          {t('help.seeInMyRequests')}
        </Button>
        <Button variant="secondary" onClick={() => navigate('/', { replace: true })}>
          {t('help.backToHome')}
        </Button>
      </Page>
    )
  }

  if (done) {
    return (
      <Page title={t('help.needHelpTitle')} back="/">
        <h2 ref={heading} tabIndex={-1} className="text-lg font-semibold outline-none">
          {t('help.sentTicket', { number: done.number })}
        </h2>
        <Banner tone="good">
          {t('help.gotItBefore')} <strong>{done.number}</strong>{t('help.gotItMiddle')}{' '}
          <span className="[overflow-wrap:anywhere]">{done.sentTo}</span> {t('help.gotItAfter')}
        </Banner>
        <p className="text-sm text-muted">
          {t('help.emailedCopy', { number: done.number })}
        </p>
        <p className="text-sm text-muted">{t('help.replyShowsHere')}</p>
        <Button
          onClick={() => {
            // Need help → My requests → the request: ← goes to the list, and its ← home (Need help is done)
            navigate('/help/requests', { replace: true })
            navigate(`/help/requests/${done.id}`, { state: { fromList: true } })
          }}
        >
          {t('help.seeInMyRequests')}
        </Button>
        <Button variant="secondary" onClick={() => navigate('/', { replace: true })}>
          {t('help.backToHome')}
        </Button>
      </Page>
    )
  }

  return (
    <Page title={t('help.needHelpTitle')} back>
      {!writing && !emailAsk && (
        <Button className="min-h-14 w-full text-lg" onClick={() => startWriting()}>
          <WriteIcon />
          {t('help.writeToUs')}
        </Button>
      )}
      {emailAsk && (
        <section aria-labelledby="help-email-needed" className="flex flex-col gap-3 rounded-2xl border border-brand/40 bg-brand/10 p-4">
          <h2 id="help-email-needed" tabIndex={-1} className="font-display text-lg font-semibold outline-none">
            {t('help.emailNeededTitle')}
          </h2>
          <p className="text-sm">{t('help.emailNeededBody')}</p>
          <Button onClick={verifyToWrite}>{t('help.verifyToWrite')}</Button>
          <p className="text-sm text-muted">{t('help.emailNeededOr')}</p>
        </section>
      )}
      {/* A person, one tap away, for everyone: no email, no typing */}
      {!writing && <CallUs about={subject.trim() || undefined} />}
      {writing && (
      <>
      <h2 className="font-display text-lg font-semibold">{t('help.writeToUs')}</h2>
      <p className="text-muted">
        {t('help.intro')}
      </p>
      {askNext && next && (
        <Banner tone="info">
          <p>{t('help.draftKept')}</p>
          <div className="mt-2 flex flex-wrap gap-x-4">
            <button
              type="button"
              className="min-h-11 text-left text-link underline"
              onClick={() => {
                setSubject(next.subject.slice(0, SUBJECT_MAX))
                setMessage(next.message)
                setTo('new')
                setAdoptedFrom(next.from ?? null)
                tookOver(next.subject.slice(0, SUBJECT_MAX), next.message)
                setAskNext(false)
                document.getElementById('help-message')?.focus()
              }}
            >
              {t('help.draftReplace', { about: next.subject })}
            </button>
            <button
              type="button"
              className="min-h-11 text-link underline"
              onClick={() => {
                // Theirs stays; the closed request's words stay on its own page (its draft is never removed here)
                storage.remove(nextKey(user.id))
                setAskNext(false)
                document.getElementById('help-message')?.focus()
              }}
            >
              {t('help.draftKeep')}
            </button>
          </div>
        </Banner>
      )}
      {open.data && mode.kind !== 'checking' && <OpenRequestPicker
          list={open.data}
          mode={mode}
          app="CUSTOMER"
          onChoose={setTo}
          onDiscard={message.trim() || files.fileIds.length > 0 || files.sending || files.failed ? discardDraft : undefined}
        />}
      <form onSubmit={send} className="flex flex-col gap-4" noValidate>
        {/* The subject box only for a new request (what is hidden is never sent); adding, the link's subject is a line */}
        {mode.kind === 'new' && (
          <Field
            id="help-subject"
            label={t('help.subjectLabel')}
            maxLength={SUBJECT_MAX}
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            placeholder={t('help.subjectPlaceholder')}
          />
        )}
        {showAbout && (
          <p className="flex flex-wrap items-center gap-x-3 text-sm">
            <span className="[overflow-wrap:anywhere]">{t('help.aboutLine', { about: linkAbout!.trim() })}</span>
            <button
              type="button"
              className="min-h-11 text-link underline"
              aria-label={t('help.aboutRemoveAria', { about: linkAbout!.trim() })}
              onClick={() => setAboutRemoved(true)}
            >
              {t('help.aboutRemove')}
            </button>
          </p>
        )}
        <div className="flex flex-col gap-2">
          <label htmlFor="help-message" className="text-sm font-medium text-muted">
            {t('help.messageLabel')}
          </label>
          <textarea
            id="help-message"
            rows={6}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            aria-invalid={problem ? true : undefined}
            aria-describedby="help-message-hint"
            className={`rounded-xl border bg-surface px-4 py-3 text-base text-ink placeholder:text-muted/75 focus:border-brand focus:outline-none ${problem ? 'border-bad' : 'border-edge'}`}
          />
          <p id="help-message-hint" className={`text-sm ${problem ? 'text-bad' : 'text-muted'}`}>
            {problem ??
              (adding
                ? length > 1
                  ? t('help.counter', { length: String(length), max: String(MESSAGE_MAX) })
                  : withFiles
                    ? t('help.wordsOptional')
                    : t('help.atLeastOrFile', { min: String(ADD_MIN) })
                : length === 0
                  ? t(files.items.length > 0 ? 'help.atLeastWithFile' : 'help.atLeast', { min: String(MESSAGE_MIN) })
                  : t('help.counter', { length: String(length), max: String(MESSAGE_MAX) }))}
          </p>
        </div>
        <AttachmentPicker a={files} id="help-files" disabled={busy} />
        {files.sending && <p className="text-sm text-muted">{t('help.filesUploading')}</p>}
        {files.failed && <p className="text-sm text-bad">{t('help.fileFailed')}</p>}
        {offline && <Banner tone="warn">{t('help.openOffline')}</Banner>}
        {error && <Banner tone="bad">{t('help.errorKept', { reason: error })}</Banner>}
        {(mode.kind === 'choose' || mode.kind === 'checking') && (
          <p id="help-send-hint" className="text-sm text-muted" role={mode.kind === 'checking' ? 'status' : undefined}>
            {t(mode.kind === 'checking' ? 'help.openChecking' : 'help.pickFirst')}
          </p>
        )}
        <Button
          type="submit"
          busy={busy}
          disabled={!ready}
          aria-describedby={mode.kind === 'choose' || mode.kind === 'checking' ? 'help-send-hint' : undefined}
        >
          {adding ? t('help.addToNumber', { number: adding.number }) : t('help.sendToSupport')}
        </Button>
      </form>
      <p className="text-sm text-muted">{t('help.ratherTalk')}</p>
      <CallUs about={subject.trim() || undefined} />
      </>
      )}
      {!emailPending && <RequestsCard userId={user.id} list={requests.data} />}
      <HowToList onWrite={startWriting} />
      <p className="text-center text-sm text-muted">
        {t('help.orEmailUsAt')}{' '}
        <a href={`mailto:${SUPPORT_EMAIL}`} className="inline-flex min-h-11 items-center text-link underline [overflow-wrap:anywhere]">
          {SUPPORT_EMAIL}
        </a>
      </p>
    </Page>
  )
}

function WriteIcon() {
  return (
    <svg aria-hidden viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 6.5A1.5 1.5 0 0 1 5.5 5h13A1.5 1.5 0 0 1 20 6.5v9a1.5 1.5 0 0 1-1.5 1.5H10l-4 3v-3H5.5A1.5 1.5 0 0 1 4 15.5z" />
    </svg>
  )
}

/** My requests, with what is new there: our replies not opened yet, and those still with our support team. */
function RequestsCard({ userId, list }: { userId: string; list: MyRequest[] | undefined }) {
  const t = useT()
  const replied = repliedCount(userId, list)
  const open = (list ?? []).filter((r) => r.status === 'OPEN').length
  const unread = hasUnreadReply(userId, list)
  const parts = [
    replied > 0 ? t('help.requestsReplied', { count: replied }) : null,
    open > 0 ? t('help.requestsOpen', { count: open }) : null,
  ].filter(Boolean)
  return (
    <Link
      to="/help/requests"
      state={{ from: true }}
      className="flex min-h-14 items-center justify-between gap-3 rounded-2xl border border-line bg-surface px-4 py-3 hover:bg-raised"
    >
      <span className="min-w-0">
        <span className="flex items-center gap-2 font-semibold">
          {t('help.myRequestsTitle')}
          {unread && <span aria-hidden className="h-2.5 w-2.5 rounded-full bg-accent" />}
        </span>
        <span className="block text-sm text-muted">{parts.length ? parts.join(' · ') : t('help.requestsNone')}</span>
      </span>
      <span aria-hidden className="text-link">→</span>
    </Link>
  )
}
