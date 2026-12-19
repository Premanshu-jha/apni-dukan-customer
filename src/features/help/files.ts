import { t } from '../../i18n'

/** A file's size as people read it. */
export function sizeText(bytes: number): string {
  if (bytes >= 1024 * 1024) return t('help.sizeMb', { size: (bytes / (1024 * 1024)).toFixed(bytes >= 10 * 1024 * 1024 ? 0 : 1) })
  return t('help.sizeKb', { size: String(Math.max(1, Math.round(bytes / 1024))) })
}
