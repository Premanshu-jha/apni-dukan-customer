/** Photographs the drawings: node shoot.mjs [id prefix…]. DESIGN_OUT: the built page; SHOTS: where the pictures go. One browser, one page. */
import { createServer } from 'node:http'
import { mkdirSync, readFileSync, existsSync, writeFileSync } from 'node:fs'
import { extname, join } from 'node:path'
import { chromium } from '@playwright/test'
const dir = process.env.DESIGN_OUT ?? '/tmp/clozest-design', out = process.env.SHOTS ?? '/tmp/clozest-shots'
const want = process.argv.slice(2)
const type = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.woff': 'font/woff' }
const server = createServer((q, r) => { const p = join(dir, new URL(q.url, 'http://x').pathname.replace(/\/$/, '/index.html')); if (!existsSync(p)) { r.writeHead(404); return r.end() } r.writeHead(200, { 'content-type': type[extname(p)] ?? 'application/octet-stream' }); r.end(readFileSync(p)) }).listen(0)
await new Promise((ok) => server.once('listening', ok))
const base = `http://localhost:${server.address().port}/`
const b = await chromium.launch({ executablePath: process.env.CHROMIUM })
mkdirSync(out, { recursive: true })
const problems = []
for (const width of (process.env.WIDTHS ?? '360,390').split(',').map(Number)) {
  const height = width === 360 ? 720 : 844
  const cx = await b.newContext({ viewport: { width, height }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'en-IN', timezoneId: 'Asia/Kolkata' })
  await cx.clock.setFixedTime(new Date('2026-12-26T16:48:00+05:30'))
  const p = await cx.newPage()
  p.on('pageerror', (e) => problems.push(`${p.url()} ${e.message}`))
  await p.goto(base)
  await p.waitForFunction(() => window.SCENES)
  const scenes = (await p.evaluate(() => window.SCENES)).filter((s) => !want.length || want.some((x) => s.id.startsWith(x)))
  for (const s of scenes) for (const lang of ['en', ...(width === 360 ? (s.langs ?? []) : [])]) {
    if (process.env.LANGS && !process.env.LANGS.split(',').includes(lang)) continue
    await p.setViewportSize({ width, height })
    await p.goto(`${base}?s=${s.id}&lang=${lang}`)
    await p.waitForSelector('#root button, #root a')
    await p.evaluate(() => document.fonts.ready)
    if (process.env.BIG) await p.addStyleTag({ content: 'html{font-size:130%}' })
    await p.waitForTimeout(120)
    const name = `${s.id}.${lang}.${width}${process.env.BIG ? '.large' : ''}`
    // Checks on the real page: nothing wider than the phone, touch areas, one orange
    const bad = await p.evaluate(() => {
      const r = [], W = innerWidth
      if (document.documentElement.scrollWidth > W + 1) r.push(`page ${document.documentElement.scrollWidth}px wide`)
      for (const e of document.querySelectorAll('button, a, [role=button], input:not([type=checkbox])')) {
        const q = e.getBoundingClientRect(); if (!q.width || e.closest('.sr-only') || e.closest('p, dd, li > span, nav, label')) continue
        if (q.height < 43.5 || q.width < 43.5) r.push(`small ${Math.round(q.width)}x${Math.round(q.height)} "${(e.textContent || e.getAttribute('aria-label') || '').trim().slice(0, 30)}"`)
        if (e.scrollWidth > e.clientWidth + 2) r.push(`words cut in "${(e.textContent || '').trim().slice(0, 30)}"`)
      }
      const o = [...document.querySelectorAll('body *')].filter((e) => { const q = e.getBoundingClientRect(); return getComputedStyle(e).backgroundColor === 'rgb(245, 138, 7)' && q.width > 2 && !(document.querySelector('[role=dialog]') && !e.closest('[role=dialog]')) })
      if (o.length > 1) r.push(`${o.length} orange: ${o.map((e) => e.textContent.trim().slice(0, 20)).join(' | ')}`)
      return r
    })
    if (bad.length) problems.push(`${name}: ${[...new Set(bad)].join('; ')}`)
    await p.screenshot({ path: `${out}/${name}.png`, animations: 'disabled' })
    if (s.tall) { const h = await p.evaluate(() => document.documentElement.scrollHeight); await p.setViewportSize({ width, height: Math.min(4600, h) }); await p.waitForTimeout(60); await p.screenshot({ path: `${out}/${name}.tall.png`, animations: 'disabled' }) }
    if (width === 390 && lang === 'en' && process.env.HTML) { const css = [...await p.evaluate(() => [...document.querySelectorAll('link[rel=stylesheet]')].map((l) => new URL(l.href).pathname))]; mkdirSync(process.env.HTML, { recursive: true }); writeFileSync(`${process.env.HTML}/${s.id}.html`, `<!doctype html>${(await p.evaluate(() => document.documentElement.outerHTML)).replace(/<script[^>]*><\/script>/g, '').replace(/href="\/assets\/[^"]*\.css"/g, 'href="app.css"').replaceAll('/brand/', '../../../public/brand/')}`); void css }
  }
  await cx.close()
}
await b.close(); server.close()
console.log(problems.length ? problems.join('\n') : 'no problems found')
