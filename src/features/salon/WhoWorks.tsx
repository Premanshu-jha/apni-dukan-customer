import { useState } from 'react'
import type { BarberCard } from '../../api/types'
import { LineIcon } from '../../components/LineIcon'
import { STEP_BACK } from '../../components/movements'
import { Button, Sheet } from '../../components/ui'
import { useT } from '../../i18n'
import { BarberPhoto, BestAtLine, SEE_ALL_FROM, WomanLine } from './BarberPicker'

/** A person: the whole face, the name, "Woman" when the salon told us, and what they are best at. */
function PersonCard({ p, on, wall = false, onOpen }: { p: BarberCard; /** Chosen for the visit already */ on: boolean; wall?: boolean; onOpen: () => void }) {
  return (
    <button type="button" aria-haspopup="dialog" aria-current={on || undefined} onClick={onOpen} className={`relative flex shrink-0 flex-col overflow-hidden rounded-2xl bg-surface text-left ${wall ? 'w-full' : 'w-[7.375rem]'} ${on ? 'ring-[3px] ring-brand' : 'ring-1 ring-edge'}`}>
      <BarberPhoto name={p.name} url={p.photoUrl} className={`w-full ${wall ? 'h-[124px]' : 'h-[104px]'}`} />
      {on && (
        <span className="absolute top-1.5 right-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-brand text-brand-ink">
          <LineIcon name="check" size={16} />
        </span>
      )}
      <span className="flex w-full min-w-0 flex-1 flex-col gap-0.5 px-2.5 py-2">
        <span className="text-sm leading-snug font-semibold break-words">{p.name}</span>
        {p.woman && <WomanLine />}
        <BestAtLine bestAt={p.bestAt} />
      </span>
    </button>
  )
}

/**
 * "Who works here": the people who can be booked, in a row to slide, from seven on also all on one sheet. A tap on somebody shows
 * them, with "Book with Ravi": chosen for the visit, and on to the services.
 * @param onBook null while the salon takes no bookings: then there is only Close
 */
export function WhoWorks({ people, chosen, onBook }: { people: BarberCard[]; chosen: string | null; onBook: ((p: BarberCard) => void) | null }) {
  const t = useT()
  // One sheet at a time: somebody opened from "See all" takes its place
  const [open, setOpen] = useState<'all' | BarberCard | null>(null)
  if (people.length === 0) return null
  const one = open !== null && open !== 'all' ? open : null
  return (
    <section aria-labelledby="people-title" className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-3">
        <h2 id="people-title" className="min-w-0 font-display text-lg leading-snug font-semibold">
          {t('page.whoWorks')}
        </h2>
        {people.length >= SEE_ALL_FROM && (
          <button type="button" aria-haspopup="dialog" onClick={() => setOpen('all')} className="-my-3 inline-flex min-h-12 shrink-0 items-center text-sm font-semibold whitespace-nowrap text-link underline underline-offset-4">
            {t('barber.seeAll', { count: people.length })}
          </button>
        )}
      </div>
      <div role="group" aria-labelledby="people-title" className="-mx-4 flex gap-2.5 overflow-x-auto px-4 py-1 [scrollbar-width:none]">
        {people.map((p) => (
          <PersonCard key={p.id} p={p} on={p.id === chosen} onOpen={() => setOpen(p)} />
        ))}
      </div>
      <Sheet stepBack={STEP_BACK} open={open === 'all'} title={t('page.whoWorks')} onClose={() => setOpen(null)}>
        <div className="flex flex-col gap-4">
          <div className="-mx-1 grid max-h-[65dvh] grid-cols-2 gap-3 overflow-y-auto p-1">
            {people.map((p) => (
              <PersonCard key={p.id} p={p} wall on={p.id === chosen} onOpen={() => setOpen(p)} />
            ))}
          </div>
          <Button variant="secondary" onClick={() => setOpen(null)}>
            {t('common.close')}
          </Button>
        </div>
      </Sheet>
      <Sheet stepBack={STEP_BACK} open={one !== null} title={one?.name ?? ''} onClose={() => setOpen(null)}>
        {one && (
          <div className="flex flex-col gap-4">
            <div className="flex items-center gap-4">
              <BarberPhoto name={one.name} url={one.photoUrl} className="h-28 w-28 shrink-0 rounded-2xl" />
              <div className="flex min-w-0 flex-col gap-1.5">
                {one.woman && <WomanLine large />}
                <BestAtLine bestAt={one.bestAt} />
              </div>
            </div>
            {onBook ? (
              <Button
                onClick={() => {
                  setOpen(null)
                  onBook(one)
                }}
              >
                {t('page.bookWith', { name: one.name })}
              </Button>
            ) : (
              <Button variant="secondary" onClick={() => setOpen(null)}>
                {t('common.close')}
              </Button>
            )}
          </div>
        )}
      </Sheet>
    </section>
  )
}
