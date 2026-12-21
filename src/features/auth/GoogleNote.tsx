import { messageOf } from '../../api/errors'
import { Banner, Button } from '../../components/ui'
import { useT } from '../../i18n'
import { useGetThatAccountBack } from './getAccountBack'
import type { GoogleProblem } from './GoogleChoice'

/** What happened with Google, above the two ways (google.json): a calm line for a closed window, a warning for the rest. */
export function GoogleNote({ problem }: { problem: GoogleProblem }) {
  const t = useT()
  const getBack = useGetThatAccountBack()
  if (problem.kind === 'closed') return <Banner tone="info">{t('google.closed')}</Banner>
  if (problem.kind === 'failed') return <Banner tone="warn">{t('google.failed')}</Banner>
  if (problem.kind === 'notProven') return <Banner tone="info">{t('google.notProven')}</Banner>
  if (problem.kind === 'taken') {
    return (
      <div className="flex flex-col gap-2">
        <Banner tone="warn">
          <p className="font-semibold [overflow-wrap:anywhere]">{t('google.taken', { email: problem.email })}</p>
          <p className="text-muted">{t('google.takenDo')}</p>
        </Banner>
        <Button variant="ghost" onClick={() => void getBack()}>
          <span className="underline">{t('google.getBack')}</span>
        </Button>
      </div>
    )
  }
  // 'phone' is for Change email to act on (back to the SMS code step), not to show here
  if (problem.kind === 'phone') return null
  return <Banner tone="bad">{messageOf((problem as { error: unknown }).error)}</Banner>
}
