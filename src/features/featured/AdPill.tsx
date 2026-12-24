import { useT } from '../../i18n'

/** "Ad", in the same size wherever an ad is named. */
export function AdPill() {
  const t = useT()
  return <span className="mr-2 inline-block rounded-md bg-ink px-1.5 text-lg leading-[1.35] font-bold text-bg">{t('featured.ad')}</span>
}
