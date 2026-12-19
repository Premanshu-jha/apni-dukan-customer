import { useState, type ReactNode } from 'react'
import { LineIcon } from '../../components/LineIcon'
import { Button, Sheet } from '../../components/ui'
import { useT } from '../../i18n'
import { CALL_LINK } from '../../lib/business'
import { canRecord } from './recorder'
import { teamIsIn } from './timeline'

/** Calls us from 10 AM to 7 PM; outside that, instead of a phone nobody answers, a voice message now. */
export function CallButton({ children, className, onSpeak }: { children: ReactNode; className: string; onSpeak: () => void }) {
  const t = useT()
  const [closed, setClosed] = useState(false)
  return (
    <>
      <a
        href={CALL_LINK}
        className={className}
        onClick={(e) => {
          if (teamIsIn()) return
          e.preventDefault()
          setClosed(true)
        }}
      >
        {children}
      </a>
      <Sheet open={closed} title={t('chat.callsClosed')} onClose={() => setClosed(false)}>
        {canRecord() && <p className="mb-4 text-muted">{t('chat.callsClosedBody')}</p>}
        <div className="flex flex-col gap-2">
          {canRecord() && (
            <Button
              onClick={() => {
                setClosed(false)
                onSpeak()
              }}
            >
              <LineIcon name="mic" />
              {t('chat.speak')}
            </Button>
          )}
          <Button variant="secondary" onClick={() => setClosed(false)}>
            {t('common.close')}
          </Button>
        </div>
      </Sheet>
    </>
  )
}
