import { render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { isFreshSalonLink, returningToSalon } from '../features/auth/flow'
import { openInApp } from '../lib/appEvents'
import { waitingFromSalon } from '../lib/fromSalon'
import { language, languageChosen, provideForTests, resetLanguageForTests, setLanguage } from '../i18n'
import { useSession } from '../store/session'
import { NativeBridge } from './NativeBridge'

const bridge = vi.hoisted(() => ({
  app: true,
  back: null as null | ((e: { canGoBack: boolean }) => void),
  minimize: vi.fn(async () => {}),
}))

vi.mock('../lib/platform', () => ({ isApp: () => bridge.app }))
vi.mock('@capacitor/app', () => ({
  App: {
    addListener: async (name: string, fn: (e: { canGoBack: boolean }) => void) => {
      if (name === 'backButton') bridge.back = fn
      return { remove: async () => void (bridge.back = null) }
    },
    minimizeApp: bridge.minimize,
  },
}))

function Where() {
  return <p data-testid="where">{useLocation().pathname}</p>
}

function show(start = '/bookings') {
  return render(
    <MemoryRouter initialEntries={[start]}>
      <NativeBridge />
      <Routes>
        <Route path="*" element={<Where />} />
      </Routes>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  bridge.app = true
  bridge.back = null
  bridge.minimize.mockClear()
})

describe('a salon link tapped while signed out', () => {
  it('is remembered for after sign-in, even after a session ended here', async () => {
    localStorage.clear()
    useSession.setState({ status: 'signedOut', endedHere: true } as never)
    openInApp('/salons/s1')
    show('/')
    expect(await screen.findByText('/salons/s1')).toBeInTheDocument()
    expect(returningToSalon()).toBe(true)
  })

  it('counts as fresh if the session that was open ends right after the tap', async () => {
    localStorage.clear()
    useSession.setState({ status: 'signedIn' } as never)
    openInApp('/salons/s3')
    show('/')
    expect(await screen.findByText('/salons/s3')).toBeInTheDocument()
    // The guard, once the session ended, keeps it for after sign-in
    expect(isFreshSalonLink('/salons/s3')).toBe(true)
    expect(isFreshSalonLink('/salons/other')).toBe(false)
  })

  it('is not remembered when someone is signed in (the page just opens)', async () => {
    localStorage.clear()
    useSession.setState({ status: 'signedIn' } as never)
    openInApp('/salons/s2')
    show('/')
    expect(await screen.findByText('/salons/s2')).toBeInTheDocument()
    expect(returningToSalon()).toBe(false)
  })
})

describe('a walk-in’s link (clozest.in/?from=<salon code>) opened in the app', () => {
  it('keeps the code and goes Home, without the code in the address (Home opens the salon once set up)', async () => {
    localStorage.clear()
    useSession.setState({ status: 'signedIn' } as never)
    function Full() {
      const l = useLocation()
      return <p data-testid="full">{l.pathname + l.search}</p>
    }
    render(
      <MemoryRouter initialEntries={['/bookings']}>
        <NativeBridge />
        <Routes>
          <Route path="*" element={<Full />} />
        </Routes>
      </MemoryRouter>,
    )
    openInApp('/?from=1042')
    expect(await screen.findByText(/^\/$/)).toBeInTheDocument()
    expect(waitingFromSalon()).toBe('1042')
  })

  it('signed out: kept through sign-in; junk keeps nothing', async () => {
    localStorage.clear()
    useSession.setState({ status: 'signedOut', endedHere: false } as never)
    openInApp('/?from=1042')
    show('/bookings')
    expect(await screen.findByText('/')).toBeInTheDocument()
    expect(waitingFromSalon()).toBe('1042')
    localStorage.clear()
    openInApp('/?from=12abc')
    expect(waitingFromSalon()).toBeNull()
  })
})

describe('a link naming a language (clozest.in/privacy?lang=te#walk-in) opened in the app', () => {
  beforeEach(() => {
    localStorage.clear()
    resetLanguageForTests()
    provideForTests('te', { language: { title: 'భాష' } })
    provideForTests('hi', { language: { title: 'भाषा' } })
    useSession.setState({ status: 'signedOut', endedHere: false } as never)
  })
  afterEach(() => resetLanguageForTests())

  it('nothing chosen yet: it is the starting language (the first screen still asks), and the page opens', async () => {
    openInApp('/privacy?lang=te#walk-in')
    show('/')
    expect(await screen.findByText('/privacy')).toBeInTheDocument()
    await waitFor(() => expect(language()).toBe('te'))
    expect(languageChosen()).toBe(false)
  })

  it('never replaces a language chosen before', async () => {
    await setLanguage('hi')
    openInApp('/privacy?lang=te#walk-in')
    show('/')
    expect(await screen.findByText('/privacy')).toBeInTheDocument()
    await new Promise((r) => setTimeout(r, 20))
    expect(language()).toBe('hi')
  })

  it('only the app’s six languages: anything else changes nothing', async () => {
    for (const junk of ['fr', 'TE', 'te-IN', '<x>', '']) {
      openInApp(`/privacy?lang=${encodeURIComponent(junk)}#walk-in`)
      show('/')
      await new Promise((r) => setTimeout(r, 10))
      expect(language()).toBe('en')
    }
  })
})

describe('the Play Store app’s bridge to the router', () => {
  it('opens the screen a tapped notification asked for, also one asked before it was drawn', async () => {
    openInApp('/bookings/b1')
    show()
    expect(await screen.findByText('/bookings/b1')).toBeInTheDocument()
    openInApp('/places')
    expect(await screen.findByText('/places')).toBeInTheDocument()
  })

  it('Back closes an open sheet first, else goes back, else puts the app in the background', async () => {
    show()
    await vi.waitFor(() => expect(bridge.back).not.toBeNull())
    const sheet = document.createElement('div')
    sheet.setAttribute('role', 'dialog')
    sheet.setAttribute('aria-modal', 'true')
    document.body.append(sheet)
    const escape = vi.fn()
    document.addEventListener('keydown', escape)
    const back = vi.spyOn(window.history, 'back').mockImplementation(() => {})
    bridge.back!({ canGoBack: true })
    expect(escape).toHaveBeenCalledWith(expect.objectContaining({ key: 'Escape' }))
    expect(back).not.toHaveBeenCalled()
    sheet.remove()
    bridge.back!({ canGoBack: true })
    expect(back).toHaveBeenCalledTimes(1)
    bridge.back!({ canGoBack: false })
    expect(bridge.minimize).toHaveBeenCalledTimes(1)
    document.removeEventListener('keydown', escape)
  })

  it('does nothing on the website', async () => {
    bridge.app = false
    openInApp('/bookings/b1')
    show()
    await new Promise((r) => setTimeout(r, 10))
    expect(screen.getByTestId('where')).toHaveTextContent('/bookings')
    expect(bridge.back).toBeNull()
  })
})

describe('a "free times" link opened in the app while signed out', () => {
  it('keeps the day for after sign-in', async () => {
    localStorage.clear()
    useSession.setState({ status: 'signedOut', endedHere: false } as never)
    openInApp('/salons/s1?day=2026-12-29')
    show('/')
    expect(await screen.findByText('/salons/s1')).toBeInTheDocument()
    expect(JSON.stringify({ ...localStorage })).toContain('/salons/s1?day=2026-12-29')
  })
})

it("the thank-you message's link (clozest.in/?from=<link code>) keeps the code and goes Home; junk only goes Home", async () => {
  localStorage.clear()
  useSession.setState({ status: 'signedIn' } as never)
  const first = render(
    <MemoryRouter initialEntries={['/bookings']}>
      <NativeBridge />
      <Routes>
        <Route path="*" element={<Where />} />
      </Routes>
    </MemoryRouter>,
  )
  openInApp('/?from=87v5vig')
  await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent(/^\/$/))
  expect(waitingFromSalon()).toBe('87v5vig')
  first.unmount()
  localStorage.clear()
  openInApp('/?from=not-a-code')
  show('/bookings')
  await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent(/^\/$/))
  expect(waitingFromSalon()).toBeNull()
})
