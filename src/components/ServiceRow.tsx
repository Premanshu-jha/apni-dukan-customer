import type { ReactNode } from 'react'
import type { ServiceIconName } from '../lib/serviceIcons'
import { ServiceIcon } from './ServiceIcon'

/**
 * How a service looks wherever it stands as a row or a tile, the same as on the salon's web page (clozest.in/s/…): its
 * picture in navy on a round cream background, its name, its minutes under the name, and its price. The colours are the
 * theme's (src/index.css); screens don't pick their own.
 */

/** A service's picture on the round cream background (40 px, as on the web page). `quiet`: one that can't be picked now. */
export function ServiceCircle({
  icon,
  service,
  quiet = false,
}: {
  icon?: ServiceIconName
  service?: { name: string; icon?: string | null }
  quiet?: boolean
}) {
  return (
    <span aria-hidden className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${quiet ? 'bg-raised text-muted' : 'bg-service text-service-ink'}`}>
      <ServiceIcon icon={icon} service={service} size={22} />
    </span>
  )
}

/** A service's name, and under it (small, quiet) its minutes and whatever else the screen says there. */
export function ServiceText({ name, children }: { name: ReactNode; children?: ReactNode }) {
  return (
    <span className="block min-w-0 flex-1 leading-[1.35] break-words">
      <span className="block font-semibold text-ink">{name}</span>
      {children && <span className="mt-0.5 block text-[13px] text-muted">{children}</span>}
    </span>
  )
}

/** A service's price: bold, in the text colour. (An offer's price is the light orange, with the old one struck.) */
export function ServicePrice({ children }: { children: ReactNode }) {
  return <span className="font-bold text-ink">{children}</span>
}
