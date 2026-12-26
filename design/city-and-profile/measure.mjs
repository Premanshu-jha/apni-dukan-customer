/** Measures the first view of the drawings at 360 x 720 (top and bottom of each part, in px; the space ends at the bar below). */
import { createServer } from 'node:http'
import { readFileSync, existsSync } from 'node:fs'
import { extname, join } from 'node:path'
import { chromium } from '@playwright/test'
const dir = process.env.DESIGN_OUT ?? '/tmp/clozest-design', type = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' }
const server = createServer((q, r) => { const p = join(dir, new URL(q.url, 'http://x').pathname.replace(/\/$/, '/index.html')); if (!existsSync(p)) { r.writeHead(404); return r.end() } r.writeHead(200, { 'content-type': type[extname(p)] ?? 'application/octet-stream' }); r.end(readFileSync(p)) }).listen(0)
await new Promise((ok) => server.once('listening', ok))
const b = await chromium.launch({ executablePath: process.env.CHROMIUM })
const cx = await b.newContext({ viewport: { width: 360, height: 720 }, isMobile: true, hasTouch: true }); await cx.clock.setFixedTime(new Date('2026-12-26T16:48:00+05:30'))
const p = await cx.newPage()
const at = async (id, lang, parts) => {
  await p.goto(`http://localhost:${server.address().port}/?s=${id}&lang=${lang}`); await p.waitForSelector('#root button'); await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(150)
  const r = await p.evaluate((ps) => ps.map(([name, sel, n]) => { const e = document.querySelectorAll(sel)[n ?? 0]; if (!e) return `${name}: none`; const q = e.getBoundingClientRect(); return `${name} ${Math.round(q.top)}-${Math.round(q.bottom)}` }), parts)
  console.log(`${id} ${lang}: ${r.join(', ')}`)
}
for (const l of ['en', 'te', 'hi']) await at('c1-01-all', l, [['card 1', 'main li', 0], ['card 2', 'main li', 1], ['bottom bar', 'nav']])
for (const l of ['en', 'te', 'hi']) await at('c3-01-full', l, [['Services', '#services-title'], ['price 1', 'label .font-bold', 0], ['price 2', 'label .font-bold', 1], ['row 2', 'main ul label', 1], ['footer', '.sticky.bottom-0']])
await at('c3-18-offer', 'en', [['Services', '#services-title'], ['price 1', 'label .font-bold', 0], ['price 2', 'label .font-bold', 1], ['footer', '.sticky.bottom-0']])
await at('c3-04-long-names', 'en', [['Services', '#services-title'], ['price 1', 'label .font-bold', 0], ['footer', '.sticky.bottom-0']])
for (const [id, ls] of Object.entries({ 'c9-01-ready': ['en', 'te', 'hi'], 'c9-02-sent': ['en', 'te', 'hi'], 'c9-03-seen': ['en', 'te', 'hi'], 'c9-04-coming-out': ['en', 'te', 'hi'], 'c9-05-will-call': ['en', 'te', 'hi'], 'c9-15-nobody-came-yet': ['en', 'te', 'hi'], 'c9-06-no-answer': ['en', 'te', 'hi'], 'c9-08-not-sent': ['en', 'te', 'hi'] })) for (const l of ls) await at(id, l, [['ticket', 'main > section', 0], ['block', 'main > section', 1]])
for (const id of ['c8-04-last-30-minutes', 'c8-15-coming-out', 'c8-16-no-answer', 'c8-11-you-are-here']) await at(id, 'en', [['block', 'main > section', 0]])
for (const id of ['c7-06-home-on-the-day', 'c9-11-home-no-answer']) await at(id, 'en', [['ticket', 'main section > a', 0], ['block', 'main section > section', 0], ['bottom bar', 'nav']])
await b.close(); server.close()
