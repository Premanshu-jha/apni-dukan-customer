import { Logo } from '../../components/Logo'

/** The brand's line under the logo: the brand's own words, the same in every language */
export const TAGLINE = 'Near You. For You.'

/**
 * The sign-in screens' header (also Language-first and About): the Clozest logo, the tagline under it as live text,
 * and a line about what the app is for.
 */
export function Brand({ subtitle }: { subtitle?: string }) {
  return (
    <div className="flex flex-col items-center gap-3 pt-8 pb-4 text-center">
      <div className="flex flex-col items-center gap-2">
        <p className="h-14 min-[390px]:h-16">
          <Logo name="Clozest" className="h-full" />
        </p>
        <p lang="en" className="font-display text-sm text-muted">
          {TAGLINE}
        </p>
      </div>
      {subtitle && <p className="max-w-xs text-muted">{subtitle}</p>}
    </div>
  )
}
