import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { LineIcon, type LineIconName } from './LineIcon'

/** Rows that each lead to a screen, one under the other in a card, with a thin line between them. */
export function LinkRows({ children }: { children: ReactNode }) {
  return <div className="-mb-2 flex flex-col divide-y divide-line">{children}</div>
}

/** One of them, as "Common questions" on Help: its line icon, its words, an arrow at the right edge; 56 px high, never underlined. */
export function LinkRow({ to, icon, children }: { to: string; icon: LineIconName; children: ReactNode }) {
  return (
    <Link to={to} className="flex min-h-14 items-center gap-4 py-2 active:bg-raised">
      <span className="shrink-0 text-link">
        <LineIcon name={icon} size={24} />
      </span>
      <span className="min-w-0 flex-1 font-medium break-words">{children}</span>
      <span aria-hidden className="text-xl text-muted">
        ›
      </span>
    </Link>
  )
}
