import { Link, useNavigate, useSearchParams } from 'react-router'
import { useChatState } from '../../api/chat'
import { LineIcon } from '../../components/LineIcon'
import { TEXT_LINK } from '../../components/look'
import { Page } from '../../components/ui'
import { useT, wholeTimes } from '../../i18n'
import { useSession } from '../../store/session'
import { SupportFace } from '../chat/ChatScreen'
import { chatLink } from './helpLink'
import { HowToList } from './HowToList'

/**
 * /help, where every Help button leads: the chat with Clozest support is the one big choice (with our new reply, when
 * there is one), then the short answers, and a small Contact (our number and email, as text). What the link knew of the screen it was
 * tapped on (`text`, `from`, a visit) goes along into the chat.
 */
export function Help() {
  const t = useT()
  const [params] = useSearchParams()
  const user = useSession((s) => s.user)!
  const state = useChatState(user.id).data
  const toChat = chatLink({ text: params.get('text'), topic: params.get('topic'), booking: params.get('booking'), from: params.get('from') })
  const reply = state && state.unread > 0 ? state.lastReply : null
  const started = Boolean(state?.request || state?.lastReply)
  return (
    <Page title={t('help.needHelpTitle')} back="/">
      <section className={`overflow-hidden rounded-3xl border bg-surface ${reply ? 'border-l-4 border-accent/45 border-l-accent' : 'border-brand/45'}`}>
        <div className="flex flex-col gap-4 bg-[radial-gradient(120%_110%_at_100%_0,rgb(61_155_255/0.26),transparent_62%)] p-5">
          {reply ? (
            <>
              <div className="flex items-center gap-3">
                <SupportFace />
                <span className="min-w-0 flex-1 font-semibold break-words">
                  {t('chat.title')}
                  {reply.supportName && ` · ${reply.supportName}`}
                </span>
                <span className="shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold text-accent ring-1 ring-accent/55">{t('chat.newReply')}</span>
              </div>
              <p className="line-clamp-3 text-base leading-relaxed [overflow-wrap:anywhere]">{reply.preview ? wholeTimes(reply.preview) : t('chat.fileOnly')}</p>
            </>
          ) : (
            <>
              <div className="flex items-center gap-4">
                <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-brand text-brand-ink">
                  <LineIcon name="chat" size={30} />
                </span>
                <div className="min-w-0">
                  <h2 className="font-display text-xl leading-snug font-semibold">{t('chat.cardTitle')}</h2>
                  <p className="mt-1 text-sm text-muted">{t('chat.cardBody')}</p>
                </div>
              </div>
              <p className="-mt-1 text-sm text-muted">
                {t('chat.person')} · {t('chat.hours')}
              </p>
            </>
          )}
          <Link to={toChat} className="inline-flex min-h-12 items-center justify-center rounded-xl bg-action px-5 font-semibold text-action-ink active:bg-action-deep">
            {t(started ? 'chat.open' : 'chat.start')}
          </Link>
        </div>
      </section>

      <Link to="/help/answers" className="flex min-h-16 items-center gap-4 rounded-2xl border border-line bg-surface px-4 py-3 hover:bg-raised">
        <span className="text-link">
          <LineIcon name="help" />
        </span>
        <span className="flex min-w-0 flex-1 flex-col break-words">
          <span className="font-semibold">{t('help.common')}</span>
          <span className="text-sm text-muted">{t('chat.quickSub')}</span>
        </span>
        <span aria-hidden className="text-xl text-muted">
          ›
        </span>
      </Link>
      <div className="flex justify-center">
        <Link to="/contact" className={`${TEXT_LINK} text-sm`}>
          {t('page.contact')}
        </Link>
      </div>
    </Page>
  )
}

/** /help/answers: "How do I…?", each with "Take me there"; what isn't answered goes into the chat. */
export function Answers() {
  const t = useT()
  const navigate = useNavigate()
  return (
    <Page title={t('help.common')} back="/help">
      <HowToList onWrite={(link) => navigate(link)} />
    </Page>
  )
}
