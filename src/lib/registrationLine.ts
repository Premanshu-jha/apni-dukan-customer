/** The one registration line a salon's page shows: never "registered" or "not registered". */
import { t } from '../i18n'

const KEYS: Record<string, string> = {
  GST: 'salon.regGst',
  UDYAM: 'salon.regUdyam',
  COMPANY: 'salon.regCompany',
  TRADE_LICENCE: 'salon.regTrade',
  SHOP_REGISTRATION: 'salon.regShop',
  NONE_GIVEN: 'salon.regNone',
}

/** NOT_TOLD, a paper this app doesn't know, or an older backend without the field: "hasn't told us yet". */
export function registrationLine(r: { paper: string; number?: string | null } | undefined): string {
  return t(KEYS[r?.paper ?? ''] ?? 'salon.regNotTold', { number: r?.number ?? '' })
}
