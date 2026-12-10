import { SUPPORT_EMAIL } from './config'

/**
 * Who runs Clozest, as shown on the customer app's public pages (About, Contact, Terms, Privacy). Customers pay Clozest
 * nothing, so nothing here is about prices: the salons' subscription and its policies are on the partner app
 * (partner.clozest.in), which has its own copy of these details. Change these in one place when they change.
 */
export const BUSINESS = {
  brand: 'Clozest',
  /** The company that runs Clozest: named in the policies as the party to the terms and the data fiduciary */
  operator: 'Clozest Network Private Limited',
  /**
   * The grievance officer named on the Contact page: the IT Rules ask for a named person, not a company. He is a
   * Director of the company; the role is in the contactGrievanceMiddle text, in the reader's language.
   */
  grievanceOfficer: 'Premanshu Jha',
  /**
   * Who ran Clozest before the company, as a sole proprietor: the privacy policy says the data collected then is now
   * held by the company, under the same policy.
   */
  earlierOperator: 'Premanshu Jha',
  /** The company's Corporate Identity Number and incorporation date, from its Certificate of Incorporation */
  cin: 'U62099TS2026PTC226997',
  incorporated: '2026-12-02',
  /**
   * The registered office, as printed on the Certificate of Incorporation (shown on Contact and in the policies). The
   * contact address below is where to reach us; this is the company's legal address. Fix it here only.
   */
  registeredOffice:
    '10-3-1 3 13, Flat No 303, Nirmal Towers, East Maredpally, Nehrunagar, Secunderabad, Hyderabad 500026, Telangana',
  email: SUPPORT_EMAIL,
  phone: '+91 63016 47629',
  /** The contact address (not the registered office), shown on the Contact page */
  address: 'G-10, A Block, G.K. Habitat Royale, Yapral, Secunderabad, Hyderabad, Telangana 500087, India',
  website: 'https://clozest.in',
  /** The partner app, for salon owners (their sign-up, the subscription and its policies) */
  partnerSite: 'https://partner.clozest.in',
  /**
   * When the policies last changed (shown as a date in the reader's language; English: "10 December 2026"). The
   * backend's app.policy.customer-version is the same date: changing the privacy policy changes both, and everyone is
   * asked to agree again.
   */
  policiesUpdated: '2026-12-10',
} as const

/** "Clozest is operated by Clozest Network Private Limited." — the line every public page carries. */
export const OPERATED_BY = `${BUSINESS.brand} is operated by ${BUSINESS.operator}.`

/** The support number as a phone link ("tel:+916301647629"): works on any screen, inside the router or not. */
export const CALL_LINK = `tel:${BUSINESS.phone.replace(/[^\d+]/g, '')}`

/**
 * A WhatsApp chat with support, with the first words already typed ("Hi Clozest, I need help with: My booking"), so
 * someone who can't find the words only has to tap Send. Opens WhatsApp on a phone (the app, or WhatsApp Web).
 */
export function whatsAppLink(text: string): string {
  return `https://wa.me/${BUSINESS.phone.replace(/\D/g, '')}?text=${encodeURIComponent(text)}`
}
