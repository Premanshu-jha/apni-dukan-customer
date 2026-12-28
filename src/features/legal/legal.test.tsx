import { act, cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { MemoryRouter } from 'react-router'
import { type Lang, resetLanguageForTests, setLanguage } from '../../i18n'
import { BUSINESS, OPERATED_BY } from '../../lib/business'
import { useSession } from '../../store/session'
import { About } from './About'
import { Contact } from './Contact'
import { Privacy } from './Privacy'
import { Terms } from './Terms'

function at(path: string, page: React.ReactNode) {
  render(<MemoryRouter initialEntries={[path]}>{page}</MemoryRouter>)
}

const words = (lang: string, area: string) =>
  JSON.parse(readFileSync(join(process.cwd(), `src/i18n/${lang}/${area}.json`), 'utf8')) as Record<string, string>

describe('public pages', () => {
  beforeEach(() => useSession.setState({ status: 'signedOut', user: null }))
  afterEach(() => {
    resetLanguageForTests()
    window.localStorage.clear()
  })

  it.each([
    ['/about', <About key="a" />, 'About Clozest'],
    ['/contact', <Contact key="c" />, 'Contact us'],
    ['/terms', <Terms key="t" />, 'Terms of service'],
    ['/privacy', <Privacy key="p" />, 'Privacy policy'],
  ])('%s says who runs Clozest and links to the other pages, itself not as a link', (path, page, title) => {
    at(path, page)
    expect(screen.getByRole('heading', { level: 1, name: title })).toBeInTheDocument()
    expect(screen.getByText(OPERATED_BY)).toBeInTheDocument()
    const nav = screen.getByRole('navigation', { name: 'About Clozest' })
    const links = Array.from(nav.querySelectorAll('a')).map((a) => a.getAttribute('href'))
    expect(links).toHaveLength(3)
    expect(links).not.toContain(path)
    expect(nav.querySelector('[aria-current="page"]')).not.toBeNull()
  })

  it('About, the customers\' front page, says booking is free and never shows the salons\' price', () => {
    at('/about', <About />)
    expect(screen.getByText(/Booking is free for customers/)).toBeInTheDocument()
    expect(document.body.textContent).not.toMatch(/₹|a month|subscription/i)
    expect(screen.getByRole('link', { name: 'Clozest for salons' })).toHaveAttribute('href', 'https://partner.clozest.in')
    // The logo heads the front page
    expect(screen.getByText('Clozest', { selector: '.sr-only' })).toBeInTheDocument()
  })

  it('Terms say what the app says about late arrival (may be marked a no-show)', () => {
    at('/terms', <Terms />)
    expect(screen.getByText(/the booking may be marked a no-show/)).toBeInTheDocument()
    // Who we are: the company, its CIN and registered office (as on the Certificate of Incorporation)
    const intro = screen.getByText(/^These terms are an agreement/).textContent
    expect(intro).toContain(
      `an agreement between you and Clozest Network Private Limited (CIN U62099TS2026PTC226997, registered office: ${BUSINESS.registeredOffice}), which runs Clozest (`,
    )
    expect(intro).toContain('which runs Clozest (https://clozest.in). By using Clozest to find')
    expect(screen.getByText(/Too many late cancels or missed bookings can stop you booking for a while/)).toBeInTheDocument()
  })

  it('Terms: the age rule is 18 or over, with no booking with a parent or guardian (the privacy policy says 18+)', () => {
    at('/terms', <Terms />)
    expect(document.body.textContent).toContain('You must be 18 or over.')
    expect(document.body.textContent).not.toMatch(/parent or guardian/)
  })

  it('Terms: how salons are listed, price groups, Google Maps with its two links, "I can\'t find the salon"; no ads', () => {
    at('/terms', <Terms />)
    const text = document.body.textContent ?? ''
    expect(text).toContain('How salons are listed. Only distance decides the order: nearest first, from the place you choose.')
    expect(text).toContain('Price groups. "Pocket-friendly", "Mid-range" and "Higher-priced" come from')
    expect(text).toContain("When you use the map, Google's terms for Maps and Google's privacy policy apply too, as they stand at the time.")
    // Beside the app, so the tick on the agree screen isn't lost
    for (const [name, href] of [["Google's terms for Maps", 'https://maps.google.com/help/terms_maps/'], ["Google's privacy policy", 'https://policies.google.com/privacy']]) {
      expect(screen.getByRole('link', { name })).toHaveAttribute('href', href)
      expect(screen.getByRole('link', { name })).toHaveAttribute('target', '_blank')
    }
    expect(text).toContain('from 30 minutes before your time until 10 minutes after it')
    expect(text).toContain('Cancelling is free until 1 hour before the start, and in the first 10 minutes after you book.')
    expect(text).toContain('If online booking is paused for you, the pause stays on your number until it ends, also with a new account. If you own a salon on Clozest, close it or hand it over first.')
    expect(text).not.toMatch(/any time|Featured nearby|\bads?\b/i)
  })

  it('Contact: signed out, how to reach us without an account; signed in, the chat; no email replies, no My requests', () => {
    at('/contact', <Contact />)
    expect(screen.getByText("Can't sign in? Write or call us with your mobile number, and we'll help.")).toBeInTheDocument()
    expect(document.body.textContent).not.toMatch(/My requests|We reply by email|Signed in\?/)
    cleanup()
    useSession.setState({ status: 'signedIn' })
    at('/contact', <Contact />)
    expect(screen.getByRole('link', { name: 'Tell us in a chat' })).toHaveAttribute('href', '/help/chat')
    expect(document.body.textContent).not.toMatch(/Can't sign in/)
    useSession.setState({ status: 'signedOut' })
  })

  it('Contact gives the email, the phone with its hours and the address as plain text with Copy: nothing calls or opens another app', () => {
    at('/contact', <Contact />)
    expect(document.querySelector('a[href^="tel:"], a[href^="mailto:"], a[href*="wa.me"]')).toBeNull()
    // Twice: the line with Copy and the grievance officer's line
    expect(screen.getAllByText(BUSINESS.phone)).toHaveLength(2)
    expect(screen.getAllByText(BUSINESS.email)).toHaveLength(2)
    expect(screen.getByText('10 AM to 7 PM')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Copy: Customer care' })).toBeInTheDocument()
    expect(screen.getByText(BUSINESS.address)).toBeInTheDocument()
    // The full contact address, with its PIN code: Razorpay's website check wants a full address
    expect(BUSINESS.address).toMatch(/G-10, A Block, G\.K\. Habitat Royale, Yapral, Secunderabad, Hyderabad, Telangana 500087/)
    // The company runs Clozest; the grievance officer is a named person (IT Rules), with his role
    expect(screen.getByText(BUSINESS.operator)).toBeInTheDocument()
    expect(document.body.textContent).toContain('write to Premanshu Jha, Director, at')
    expect(document.body.textContent).toContain('We acknowledge a complaint within 24 hours, with its number and a copy of what you told us, and resolve it within 7 days.')
    // The company's CIN and registered office, besides the contact address
    expect(screen.getByText('Contact address')).toBeInTheDocument()
    expect(screen.getByText('U62099TS2026PTC226997')).toBeInTheDocument()
    expect(screen.getByText(BUSINESS.registeredOffice)).toBeInTheDocument()
    expect(BUSINESS.registeredOffice).toMatch(/Nirmal Towers, East Maredpally, Nehrunagar, Secunderabad, Hyderabad 500026/)
  })

  it('About: signed out "Sign in or sign up"; signed in "Find a salon"; while the session is starting, no button', () => {
    const { unmount } = render(<MemoryRouter initialEntries={['/about']}><About /></MemoryRouter>)
    expect(screen.getByRole('link', { name: 'Sign in or sign up' })).toHaveAttribute('href', '/signin')
    unmount()
    useSession.setState({ status: 'signedIn' })
    const second = render(<MemoryRouter initialEntries={['/about']}><About /></MemoryRouter>)
    expect(screen.getByRole('link', { name: 'Find a salon' })).toHaveAttribute('href', '/')
    second.unmount()
    useSession.setState({ status: 'starting' })
    at('/about', <About />)
    expect(screen.queryByRole('link', { name: /Sign in or sign up|Find a salon/ })).toBeNull()
  })

  it('About says what the list really shows: the city, nearest first', () => {
    at('/about', <About />)
    expect(screen.getByText(/Find the salons of your city, nearest first/)).toBeInTheDocument()
  })

  it('no customer page talks about paying Clozest: no price, no subscription, no refunds', () => {
    for (const [path, page] of [
      ['/about', <About key="a" />],
      ['/contact', <Contact key="c" />],
      ['/terms', <Terms key="t" />],
      ['/privacy', <Privacy key="p" />],
    ] as const) {
      const { unmount } = render(<MemoryRouter initialEntries={[path]}>{page}</MemoryRouter>)
      expect(document.body.textContent).not.toMatch(/₹|subscription|refund|Razorpay|a month|(credit|debit) card|card (number|details)|UPI|bank/i)
      unmount()
    }
  })

  it('the grievance officer can be written to or called: our email and number, as text', () => {
    at('/contact', <Contact />)
    const officer = screen.getByText((_, el) => el?.tagName === 'P' && (el.textContent ?? '').includes(`write to ${BUSINESS.grievanceOfficer}, Director`))
    expect(officer).toHaveTextContent(`at ${BUSINESS.email} or call ${BUSINESS.phone}.`)
  })

  it('the policies show when they were last changed', () => {
    at('/privacy', <Privacy />)
    expect(screen.getByText('Last updated: 28 December 2026')).toBeInTheDocument()
    expect(screen.getByText(/process data outside India/)).toBeInTheDocument()
  })

  it('About in Hindi: picked on the page (under the logo, kept as the phone\'s choice), every text in Hindi, the figures unchanged', async () => {
    const hi = words('hi', 'legal')
    at('/about', <About />)
    const picker = screen.getByRole('group', { name: 'Choose your language' })
    // Under the logo and the tagline, before everything else
    expect(screen.getByText('Near You. For You.').compareDocumentPosition(picker) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    await userEvent.click(screen.getByRole('button', { name: 'हिन्दी' }))
    expect(await screen.findByRole('heading', { level: 1, name: hi.aboutTitle })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'हिन्दी' })).toHaveAttribute('aria-pressed', 'true')
    expect(window.localStorage.getItem('language')).toBe('hi')
    // The search radius: the same figure, in the Hindi sentence
    expect(screen.getByText(hi.aboutFind.replace('{km}', '2'))).toBeInTheDocument()
    expect(screen.getByText(hi.aboutFreeBold)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: hi.signInOrUp })).toHaveAttribute('href', '/signin')
    expect(screen.getByRole('link', { name: hi.aboutOwnSalonLink })).toHaveAttribute('href', 'https://partner.clozest.in')
    // Nothing of the English page is left, but the tagline and who runs Clozest stay in English; still no price
    expect(document.body.textContent).not.toMatch(/For customers|Booking is free|Questions\?|Own a salon\?|Sign in or sign up|₹/)
    expect(screen.getByText('Near You. For You.')).toBeInTheDocument()
    expect(screen.getByText(OPERATED_BY)).toBeInTheDocument()
    expect(screen.getByRole('navigation', { name: hi.linksLabel })).toBeInTheDocument()
  })

  it('About offers the languages only to someone signed out (signed in, it is under Profile)', () => {
    useSession.setState({ status: 'signedIn' })
    at('/about', <About />)
    expect(screen.queryByRole('group', { name: 'Choose your language' })).toBeNull()
  })

  it('Contact in Telugu: the words translated, the email, phone and address as they are', async () => {
    const te = words('te', 'legal')
    await act(async () => {
      await setLanguage('te')
    })
    at('/contact', <Contact />)
    expect(screen.getByRole('heading', { level: 1, name: te.contactTitle })).toBeInTheDocument()
    expect(screen.getByText(te.contactCare)).toBeInTheDocument()
    expect(screen.getByText(te.contactNoSignIn)).toBeInTheDocument()
    expect(screen.getAllByText(BUSINESS.phone)).toHaveLength(2)
    expect(screen.getAllByText(BUSINESS.email)).toHaveLength(2)
    expect(screen.getByText(BUSINESS.address)).toBeInTheDocument()
    expect(document.body.textContent).toContain('డైరెక్టర్ Premanshu Jha గారికి')
    expect(document.body.textContent).not.toMatch(/Write or call|Grievance officer|Signed in\?/)
  })

  it.each([
    ['/terms', <Terms key="t" />, 'termsTitle', 'Bookings (customers)'],
  ])('%s: the policy stays in English; in another language its title and links are translated and a line says the English applies', async (path, page, title, english) => {
    const en = words('en', 'legal')
    const { unmount } = render(<MemoryRouter initialEntries={[path]}>{page}</MemoryRouter>)
    expect(screen.queryByText(en.englishApplies)).toBeNull()
    expect(screen.queryByRole('note')).toBeNull()
    unmount()

    const ta = words('ta', 'legal')
    await act(async () => {
      await setLanguage('ta')
    })
    at(path, page)
    expect(screen.getByRole('heading', { level: 1, name: ta[title] })).toBeInTheDocument()
    expect(screen.getByRole('note')).toHaveTextContent(ta.englishApplies)
    const policy = screen.getByRole('heading', { level: 2, name: english })
    expect(policy.closest('[lang="en"]')).not.toBeNull()
    expect(screen.getByText(OPERATED_BY)).toHaveAttribute('lang', 'en')
    const nav = screen.getByRole('navigation', { name: ta.linksLabel })
    expect(nav).toHaveTextContent(ta.contact)
  })

  it('the privacy policy is in the reader\'s language (DPDP notice), and says the English version applies', async () => {
    const te = words('te', 'privacy')
    const app = words('te', 'app')
    const profile = words('te', 'profile')
    await act(async () => {
      await setLanguage('te')
    })
    at('/privacy', <Privacy />)
    expect(screen.getByRole('heading', { level: 1, name: words('te', 'legal').privacyTitle })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 2, name: te.collectTitle })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 2, name: te.breachTitle })).toBeInTheDocument()
    // Where to delete the account: the very words the app shows
    expect(screen.getByText(te.keepDelete.replace('{tab}', app.tabProfile).replace('{delete}', profile.deleteAccount)))
      .toBeInTheDocument()
    expect(screen.getByRole('note')).toHaveTextContent(te.languageNote)
    expect(document.body.textContent).not.toMatch(/What we collect|Who we share it with/)
    expect(screen.getByText(OPERATED_BY)).toHaveAttribute('lang', 'en')
  })

  it('the privacy policy names every service that gets personal data, the one-year locked copy, 18+ and breaches', () => {
    at('/privacy', <Privacy />)
    const text = document.body.textContent ?? ''
    // Google draws the maps, finds addresses and shows the way; no other map, and no ads, are left
    expect(text).toContain('Google Maps, for maps and the way to a salon.')
    expect(text).toContain('You can take back your yes in You: Directions then shows only the address.')
    expect(text).not.toMatch(/OpenStreetMap|\bads?\b/i)
    for (const name of ['MSG91', 'Resend', 'Railway', 'Neon', 'Redis Cloud', 'Cloudflare R2', 'Google', 'Firebase']) {
      expect(text).toContain(name)
    }
    expect(text).toContain("After a visit, only the salon's owner sees your number, while you have a Clozest account.")
    expect(text).not.toMatch(/until the booking is over/)
    expect(text).toMatch(/your name, number, email, birthday and saved addresses are removed/)
    expect(text).toMatch(/locked, encrypted copy is kept for one year/)
    expect(text).toMatch(/only for people aged 18 or over/)
    expect(text).toMatch(/Data Protection Board of India as soon as we can/)
    expect(text).toMatch(/You → Delete my account/)
    expect(text).toContain('While your account is open, unless this page names a shorter time.')
    expect(text).toContain('If a booking starts within the hour or is going on, you can do it after that.')
    expect(text).toContain('We keep that as a code, not as the number, and then delete it.')
    expect(text).toContain("If a booking hasn't reached the salon shortly before your visit, our team may call you.")
    expect(text).toContain('If a reward you earned there gets a last day, we tell you.')
    expect(text).toContain('We erase the place once we have told you, at most 12 months after you asked, or when you delete your account.')
    // A pause no longer stops the deletion, here or in the Terms
    expect(text).not.toMatch(/have to wait|or online booking is paused/)
    expect(text).not.toMatch(/at any time/)
    expect(text).toContain('Clozest Network Private Limited is the data fiduciary')
  })

  it.each(['en', 'hi', 'mr', 'te', 'ta', 'kn'] as Lang[])(
    'in %s, Contact and Privacy name the company and the grievance officer (names in Latin script), with the times',
    async (lang) => {
      const contact = words(lang, 'legal')
      const privacy = words(lang, 'privacy')
      await act(async () => {
        await setLanguage(lang)
      })
      const who = {
        brand: BUSINESS.brand,
        operator: BUSINESS.operator,
        earlierOperator: BUSINESS.earlierOperator,
        cin: BUSINESS.cin,
        office: BUSINESS.registeredOffice,
      }
      const fill = (s: string, values: Record<string, string>) =>
        Object.entries(values).reduce((text, [k, v]) => text.replaceAll(`{${k}}`, v), s)
      at('/contact', <Contact />)
      let text = document.body.textContent ?? ''
      expect(text).toContain(fill(contact.contactGrievanceMiddle, { officer: BUSINESS.grievanceOfficer }))
      expect(text).toContain(contact.contactGrievanceTimes)
      expect(text).toContain(BUSINESS.address)
      expect(text).toContain(OPERATED_BY)
      expect(screen.getByText(contact.contactRegisteredOffice)).toBeInTheDocument()
      expect(text).toContain(BUSINESS.cin)
      expect(text).toContain(BUSINESS.registeredOffice)
      cleanup()
      at('/privacy', <Privacy />)
      text = document.body.textContent ?? ''
      expect(text).toContain(fill(privacy.intro, who))
      expect(text).toContain(fill(privacy.earlierData, who))
      expect(text).toContain(fill(privacy.whoWeAre, who))
      expect(fill(privacy.whoWeAre, who)).toContain(`CIN ${BUSINESS.cin}`)
      expect(text).toContain(fill(privacy.rightsWriteBefore, who))
      for (const s of [privacy.intro, privacy.whoWeAre, privacy.earlierData, privacy.rightsWriteBefore]) {
        // The company's name never takes a case ending glued to it: a space (or punctuation) follows it
        expect(fill(s, who)).not.toMatch(/Clozest Network Private Limited[^\s.,)]/)
      }
      expect(fill(contact.contactGrievanceMiddle, { officer: BUSINESS.grievanceOfficer })).not.toMatch(/Premanshu Jha[^\s.,)]/)
    },
  )

  it.each(['en', 'hi', 'mr', 'te', 'ta', 'kn'] as Lang[])(
    'in %s, the policy names WhatsApp: who gets the chats (Meta, MSG91), messages collected, kept without details after deleting',
    async (lang) => {
      const privacy = words(lang, 'privacy')
      expect(privacy.shareWhatsApp).toBeTruthy()
      for (const name of ['Meta (WhatsApp)', 'MSG91', 'WhatsApp Business']) expect(privacy.shareWhatsApp).toContain(name)
      // 360dialog is not our provider any more: no text of the policy names it
      expect(JSON.stringify(privacy)).not.toContain('360dialog')
      expect(privacy.collectBookings).toContain('WhatsApp')
      // Latin brand names never take a case ending glued to them
      for (const s of [privacy.shareWhatsApp, privacy.collectBookings]) expect(s).not.toMatch(/(Meta|WhatsApp|MSG91|Business)[^\s.,:;)]/)
      await act(async () => {
        await setLanguage(lang)
      })
      at('/privacy', <Privacy />)
      // In the list of who gets data, after Google Maps and the AI check
      const item = screen.getByText(privacy.shareWhatsApp)
      expect(item.tagName).toBe('LI')
      expect(item.previousElementSibling).toHaveTextContent(privacy.shareAi)
      expect(item.previousElementSibling?.previousElementSibling).toHaveTextContent(privacy.shareGoogleMaps.replace('{tab}', words(lang, 'app').tabProfile))
      // What is collected, in Pooja's order (27 Dec): the four new lines, none of them on ads
      const collected = Array.from(screen.getByText(privacy.collectBookings).parentElement!.children).map((li) => li.textContent)
      expect(collected).toEqual(['collectAccount', 'collectLocation', 'collectBookings', 'collectLost', 'collectPaidMore', 'collectPhotoReports',
        'collectBirthday', 'collectCards', 'collectDays', 'collectTechnical'].map((k) => privacy[k]))
      for (const [k, days] of [['collectLost', 90], ['collectPaidMore', 90], ['collectPhotoReports', 180], ['collectDays', 35]] as const)
        expect(privacy[k]).toContain(String(days))
      for (const gone of ['collectAds', 'adsLine', 'shareOsm']) expect(privacy).not.toHaveProperty(gone)
      const keep = screen.getByText((_, el) => el?.tagName === 'P' && (el.textContent ?? '').startsWith(privacy.keepDelete.split('{tab}')[0]))
      // The chat's files go 6 months after the request, and emails and WhatsApp chats with us have their own 12 months
      // (round 2026-12, Pooja 1.7-1.9): the two paragraphs follow the deletion one
      expect(keep.nextElementSibling).toHaveTextContent(privacy.keepChat)
      expect(keep.nextElementSibling?.nextElementSibling).toHaveTextContent(privacy.keepDirect)
      expect(privacy.keepChat).toMatch(/6/)
      expect(privacy.keepDirect).toMatch(/12/)
      expect(privacy.salonLine).toBeTruthy()
      expect(screen.getByText(privacy.salonLine).tagName).toBe('LI')
      // Birthdays (owner only) and the walk-in section, which the first WhatsApp links to (#walk-in)
      expect(screen.getByText(privacy.collectBirthday).tagName).toBe('LI')
      const walkIn = screen.getByRole('heading', { level: 2, name: privacy.walkInTitle }).closest('section')!
      expect(walkIn.id).toBe('walk-in')
      expect(Array.from(walkIn.querySelectorAll('li')).map((li) => li.textContent)).toEqual([privacy.walkIn1, privacy.walkIn2, privacy.walkIn3, privacy.walkInAccount.replaceAll('{tab}', words(lang, 'app').tabProfile), privacy.walkInBirthday, privacy.walkIn4])
      for (const s of [privacy.walkIn1, privacy.collectBirthday]) expect(s).toMatch(/12/)
      // The stars and praise count on the salon's page too, where anyone sees them
      expect(privacy.why2).toContain('clozest.in')
      expect(privacy.walkIn2).toMatch(/18/)
      expect(privacy.walkIn2).toContain('MSG91')
      // One thank-you only: no reminders or birthday wishes on WhatsApp any more
      expect(privacy.walkIn2).not.toMatch(/360dialog/)
      expect(privacy.walkIn3).toMatch(/STOP.*START/)
      expect(privacy.walkIn3.match(/\+91 63016 47629/g)).toHaveLength(2)
      // Pooja's L6 (18 Dec): how a salon's record of the number is removed
      expect(privacy.walkIn4).toContain('+91 63016 47629')
    },
  )
})
