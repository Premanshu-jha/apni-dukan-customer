import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router'
import { useAddToRequest, useMyRequest, useMyRequests } from '../../api/help'
import { isApiError, messageOf } from '../../api/errors'
import type { MyRequest, MyRequestMessage } from '../../api/types'
import { Banner, Button, EmptyState, ErrorState, Loading, Page } from '../../components/ui'
import { SUPPORT_EMAIL } from '../../lib/config'
import { dateOfIst, dateTimeIst, fullDate } from '../../lib/ist'
import { storage } from '../../lib/storage'
import { useSession } from '../../store/session'
import { AttachmentPicker, MessageFiles, useAttachments } from './Attach'
import { markReplySeen } from './replied'
import { cleanedLength, sendError } from './text'
import { useT } from '../../i18n'
import { NeedOlder } from './NeedOlder'
import { aboutClosed } from './openRequests'
import { nextKey } from './drafts'

/** The backend's limits for adding to a request (TicketService.addToMine). */
const ADD_MIN = 2
const ADD_MAX = 5000
/** What this person typed on one request, kept until it's sent (never shown to another person on this phone). */
const draftKey = (userId: string, ticketId: string) => `ad.requestDraft.${userId}.${ticketId}`

const statusKey: Record<MyRequest['status'], string> = {
  OPEN: 'help.statusOpen',
  WAITING: 'help.statusWaiting',
  RESOLVED: 'help.statusResolved',
}

export function StatusPill({ status }: { status: MyRequest['status'] }) {
  const t = useT()
  const tone = status === 'WAITING' ? 'bg-brand/15 text-link' : status === 'OPEN' ? 'bg-raised text-ink' : 'bg-raised text-muted'
  return <span className={`shrink-0 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold ${tone}`}>{t(statusKey[status])}</span>
}

/** /help/requests: what I've asked support, newest activity first. Opened from Profile and after sending. */
export function MyRequests() {
  const t = useT()
  const list = useMyRequests()
  // ← goes back where they came from (Profile, More, Need help); opened from a link or after sending, to Profile
  const cameFrom = (useLocation().state as { from?: unknown } | null)?.from === true
  return (
    <Page title={t('help.myRequestsTitle')} back={cameFrom ? true : '/profile'}>
      {list.isError && list.data && (
        <Banner tone="warn">{t('help.couldntRefresh', { reason: messageOf(list.error) })}</Banner>
      )}
      {list.isPending ? (
        <Loading />
      ) : list.isError && !list.data ? (
        <ErrorState message={messageOf(list.error)} onRetry={() => list.refetch()} />
      ) : list.data!.length === 0 ? (
        <EmptyState
          title={t('help.noRequests')}
          body={t('help.noRequestsBody')}
          action={
            <Link to="/help" className="text-link underline">
              {t('help.writeToSupport')}
            </Link>
          }
        />
      ) : (
        <>
          <ul className="flex flex-col gap-3">
            {list.data!.map((r) => (
              <li key={r.id}>
                <Link
                  to={`/help/requests/${r.id}`}
                  state={{ fromList: true }}
                  className="flex flex-col gap-1 rounded-2xl border border-line bg-surface p-4 hover:bg-raised"
                >
                  <span className="flex items-center justify-between gap-2">
                    <span className="text-sm text-muted">{r.number}</span>
                    <StatusPill status={r.status} />
                  </span>
                  <span className="font-medium [overflow-wrap:anywhere]">{r.subject || t('help.yourQuestion')}</span>
                  <span className="text-sm text-muted">{t('help.lastMessage', { when: dateTimeIst(r.lastMessageAt) })}</span>
                </Link>
              </li>
            ))}
          </ul>
          {list.data!.length >= 30 && <NeedOlder note={t('help.latest30')} about={t('help.myRequestsTitle')} />}
          <Link to="/help" className="text-center text-link underline">
            {t('help.askNew')}
          </Link>
        </>
      )}
    </Page>
  )
}

function Message({ m }: { m: MyRequestMessage }) {
  const t = useT()
  return (
    <li className={`flex flex-col gap-1 rounded-2xl p-3 ${m.fromSupport ? 'mr-6 bg-raised' : 'ml-6 border border-line bg-surface'}`}>
      <span className="text-xs font-semibold text-muted">
        {m.fromSupport ? (m.supportName ? t('help.supportNamed', { name: m.supportName }) : t('help.support')) : t('help.you')} · {dateTimeIst(m.at)}
      </span>
      {m.body && <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{m.body}</p>}
      <MessageFiles files={m.files ?? []} />
      {m.attachments > 0 && (
        <p className="text-xs text-muted">
          📎 {t((m.files ?? []).length > 0 ? 'help.emailedMoreFiles' : 'help.emailedFiles', { count: m.attachments })}
        </p>
      )}
    </li>
  )
}

/** /help/requests/:id: the conversation with support, and a box to add to it (reopens a resolved request). */
export function RequestDetail() {
  const t = useT()
  const { id = '' } = useParams()
  // ← back to the list it was opened from; opened another way, to the list (never round in a loop)
  const fromList = (useLocation().state as { fromList?: unknown } | null)?.fromList === true
  const backTo = fromList ? true : '/help/requests'
  const box = useRef<HTMLTextAreaElement | null>(null)
  const files = useAttachments()
  const user = useSession((s) => s.user)!
  const detail = useMyRequest(id)
  const add = useAddToRequest(id)
  const key = draftKey(user.id, id)
  const [text, setText] = useState(() => storage.getJson<string>(key) ?? '')
  const [error, setError] = useState<string | null>(null)
  const [sent, setSent] = useState(false)
  /** The backend's reason when an add was refused because the request can't take more (shown instead of the box). */
  const [closedNow, setClosedNow] = useState<string | null>(null)
  const navigate = useNavigate()
  const sending = useRef(false)
  useEffect(() => {
    if (closedNow) document.getElementById('help-start-new')?.focus()   // refused: the way on, read out with its reason
  }, [closedNow])

  useEffect(() => {
    if (text.trim()) storage.setJson(key, text)
    else storage.remove(key)
  }, [text, key])

  // Our reply is on screen now: the Help button's dot for it goes (see ./replied)
  const seenAt = detail.data?.ticket.lastMessageAt
  useEffect(() => {
    if (seenAt) markReplySeen(user.id, id, seenAt)
  }, [seenAt, user.id, id])

  if (detail.isPending) {
    return (
      <Page title={t('help.myRequestTitle')} back={backTo}>
        <Loading />
      </Page>
    )
  }
  if (detail.isError && !detail.data) {
    const missing = isApiError(detail.error, 'NOT_FOUND') || (isApiError(detail.error) && detail.error.status === 400)
    return (
      <Page title={t('help.myRequestTitle')} back={backTo}>
        {missing ? (
          <EmptyState
            title={t('help.notFound')}
            body={t('help.notFoundBody')}
            action={
              <Link to="/help/requests" className="text-link underline">
                {t('help.seeMyRequests')}
              </Link>
            }
          />
        ) : (
          <ErrorState message={messageOf(detail.error)} onRetry={() => detail.refetch()} />
        )}
      </Page>
    )
  }

  const { ticket, messages } = detail.data!
  const length = cleanedLength(text)
  const tooLong = length > ADD_MAX
  const resolved = ticket.status === 'RESOLVED'
  // Resolved more than 7 days ago (canAdd false), or the add just said so (409 TICKET_CLOSED, 429 TOO_MANY_REOPENS):
  // no "Write again" box, but a new request carrying "About CLZ-…" and what was typed
  const closed = ticket.canAdd === false || closedNow
  // With a file the words may be left out; a file still going up (or failed) holds Send
  const withFiles = files.fileIds.length > 0
  const ready = !files.sending && !files.failed && !tooLong && (withFiles || length >= ADD_MIN)

  /** A new request about this one: its subject "About CLZ-1001: …" and what they typed, as Need help's draft. */
  function startNew() {
    // Handed to Need help, which never replaces a draft of theirs with it (it asks)
    storage.setJson(nextKey(user.id), {
      subject: aboutClosed(ticket.number, ticket.subject, t('help.aboutClosedPrefix')),
      message: text,
      from: key,   // their words stay here too, until the new request is sent
    })
    navigate('/help?write=1')
  }

  async function send(e: React.FormEvent) {
    e.preventDefault()
    if (sending.current || !ready) return
    sending.current = true
    setError(null)
    setSent(false)
    try {
      await add.mutateAsync({ message: text.trim(), fileIds: files.fileIds })
      setText('')
      storage.remove(key)
      files.clear()
      setSent(true)
      box.current?.focus()   // Send is off again (empty box): keyboard and screen-reader users stay in the box
    } catch (err) {
      if (isApiError(err, 'TICKET_CLOSED') || isApiError(err, 'TOO_MANY_REOPENS')) {
        setClosedNow(messageOf(err))
        return
      }
      setError(
        isApiError(err, 'VALIDATION_FAILED')
          ? sendError(err.details, messageOf(err))
          : isApiError(err, 'FILE_NOT_FOUND') || isApiError(err, 'FILE_ALREADY_SENT')
            ? messageOf(err)   // says which file, and to remove it and add it again
            : t('help.errorKept', { reason: messageOf(err) }),
      )
    } finally {
      sending.current = false
    }
  }

  return (
    <Page title={ticket.number} back={backTo}>
      <div className="flex flex-col gap-1">
        <StatusPill status={ticket.status} />
        <h2 className="text-lg font-semibold [overflow-wrap:anywhere]">{ticket.subject || t('help.yourQuestion')}</h2>
        <p className="text-sm text-muted">{t('help.asked', { when: dateTimeIst(ticket.createdAt) })}</p>
      </div>
      {detail.isError && <Banner tone="warn">{t('help.couldntRefresh', { reason: messageOf(detail.error) })}</Banner>}
      <ul className="flex flex-col gap-3" aria-label={t('help.conversation')}>
        {messages.map((m) => (
          <Message key={m.seq} m={m} />
        ))}
      </ul>
      {(detail.data?.movedTo ?? []).map((m) => (
        <p key={m.ticketId} className="rounded-xl border border-line bg-raised px-3 py-2 text-sm">
          {t('help.movedTo', { number: m.number })} · {dateTimeIst(m.at)}{' '}
          <Link to={`/help/requests/${m.ticketId}`} className="inline-flex min-h-11 items-center text-link underline">
            {t('help.openIt')}
          </Link>
        </p>
      ))}
      {closed ? (
        <section className="flex flex-col gap-3 rounded-2xl border border-line bg-surface p-4" aria-live="polite">
          <p>
            {closedNow ?? (ticket.resolvedAt ? t('help.resolvedOn', { date: fullDate(dateOfIst(ticket.resolvedAt)) }) : t('help.closedNow'))}{' '}
            {t('help.needMoreHelp')}
          </p>
          {text.trim() && (
            // What they typed here, never sent: still theirs, and "Start a new request" carries it
            <div className="flex flex-col gap-1">
              <p className="text-sm text-muted">{t('help.notSentYet')}</p>
              <blockquote className="whitespace-pre-wrap rounded-xl border border-line bg-raised p-3 text-sm [overflow-wrap:anywhere]">{text}</blockquote>
            </div>
          )}
          <Button id="help-start-new" onClick={startNew}>
            {t('help.startNewRequest')}
          </Button>
        </section>
      ) : (
      <form onSubmit={send} className="flex flex-col gap-2" noValidate>
        <label htmlFor="request-add" className="text-sm font-medium text-muted">
          {resolved ? t('help.writeAgain') : t('help.addToRequest')}
        </label>
        <textarea
          id="request-add"
          ref={box}
          rows={4}
          value={text}
          onChange={(e) => {
            setText(e.target.value)
            setSent(false)
          }}
          aria-invalid={tooLong ? true : undefined}
          aria-describedby="request-add-hint"
          className={`rounded-xl border bg-surface px-4 py-3 text-base text-ink focus:border-brand focus:outline-none ${tooLong ? 'border-bad' : 'border-edge'}`}
        />
        <p id="request-add-hint" className={`text-sm ${tooLong ? 'text-bad' : 'text-muted'}`}>
          {tooLong
            ? t('help.tooLong', { max: String(ADD_MAX), length: String(length) })
            : length === 1 && !withFiles
              ? t('help.atLeastOrFile', { min: String(ADD_MIN) })
              : length > 0
                ? t('help.counter', { length: String(length), max: String(ADD_MAX) })
                : withFiles
                  ? t('help.wordsOptional')
                  : t('help.atLeastOrFile', { min: String(ADD_MIN) })}
        </p>
        <AttachmentPicker a={files} id="request-files" disabled={add.isPending} />
        {files.sending && <p className="text-sm text-muted">{t('help.filesUploading')}</p>}
        {files.failed && <p className="text-sm text-bad">{t('help.fileFailed')}</p>}
        {error && <Banner tone="bad">{error}</Banner>}
        {sent && <Banner tone="good">{t('help.addSent')}</Banner>}
        <Button type="submit" busy={add.isPending} disabled={!ready}>
          {t('common.send')}
        </Button>
      </form>
      )}
      <p className="text-center text-sm text-muted">
        {t('help.orEmail')}{' '}
        <a href={`mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(ticket.number)}`} className="text-link underline [overflow-wrap:anywhere]">
          {SUPPORT_EMAIL}
        </a>{' '}
        {t('help.withNumberInSubject', { number: ticket.number })}
      </p>
    </Page>
  )
}
