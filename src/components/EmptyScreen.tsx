import type { ReactNode } from 'react'
import { Link } from 'react-router'

/** A list with nothing in it yet, in the middle of the screen: a picture in a circle, what it is, and the one way on. */
export function EmptyScreen({ picture, title, body, to, action }: { picture: ReactNode; title: string; body?: string; to: string; action: string }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
      <span aria-hidden className="flex h-24 w-24 items-center justify-center rounded-full bg-raised text-link">
        {picture}
      </span>
      <h2 className="font-display text-xl font-semibold text-balance">{title}</h2>
      {body && <p className="text-balance text-muted">{body}</p>}
      <Link to={to} className="flex min-h-12 w-full items-center justify-center rounded-xl bg-action px-5 font-semibold text-action-ink active:bg-action-deep">
        {action}
      </Link>
    </div>
  )
}
