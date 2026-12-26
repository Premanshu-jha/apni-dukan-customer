import '@fontsource/poppins/600.css'
import '@fontsource/poppins/700.css'
import './app.css'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter, Route, Routes } from 'react-router'
import { Bare, Shell } from '../../../src/app/Shell'
import { restoreLanguage } from '../../../src/i18n'
import { useSession } from '../../../src/store/session'
import { useSalonSearch } from '../../../src/store/salonSearch'
import { listScenes } from './screens/list'
import { salonScenes } from './screens/salon'
import { lostScenes } from './screens/lost'
import { wayScenes } from './screens/way'
import { restScenes } from './screens/rest'

/** A drawing: `at` is the address the screen has (the tab bar and the Help button follow it). */
export interface Scene { id: string; at: string | { pathname: string; state?: unknown }; out?: boolean; tab?: boolean; el: ReactNode; langs?: string[]; tall?: boolean }
const scenes: Scene[] = [...listScenes, ...salonScenes, ...lostScenes, ...wayScenes, ...restScenes]

const q = new URLSearchParams(location.search)
localStorage.setItem('language', q.get('lang') ?? 'en')
// Nothing here talks to a server
window.fetch = (input, init) => (String(input).startsWith(location.origin) || String(input).startsWith('/') ? Promise.reject(new Error('design')) : new Promise(() => void init))
useSession.setState({ status: 'signedIn', user: { id: 'u1', phone: '+919800000000', name: 'Kiran', email: 'kiran@example.com', emailVerified: true, language: 'en' } as never })
void useSalonSearch
void restoreLanguage().then(() => {
  const root = createRoot(document.getElementById('root')!)
  const s = scenes.find((x) => x.id === q.get('s'))
  Object.assign(window, { SCENES: scenes.map(({ id, langs, tall }) => ({ id, langs, tall })) })
  if (!s) return root.render(<ul className="p-4">{scenes.map((x) => <li key={x.id}><a className="text-link underline" href={`?s=${x.id}`}>{x.id}</a> <a className="text-link" href={`?s=${x.id}&lang=te`}>te</a> <a className="text-link" href={`?s=${x.id}&lang=hi`}>hi</a></li>)}</ul>)
  if (s.out) useSession.setState({ status: 'signedOut', user: null })
  root.render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={[s.at]}>
        <Routes><Route element={s.tab ? <Shell /> : <Bare />}><Route path="*" element={s.el} /></Route></Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
})
