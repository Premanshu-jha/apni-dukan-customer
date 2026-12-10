// Makes the Play Store app's icons and start screens from the brand artwork (as scripts/icons.mjs does the website's):
// the launcher icon in every density (public/icon.svg as it is, and scripts/brand/icon-square.svg cut round), the
// adaptive icon's foreground (scripts/brand/icon-foreground.svg: the mark inside the middle 66% that every launcher
// shape keeps, on the background colour in res/values/ic_launcher_background.xml), and the start screen (splash) for
// older phones (scripts/brand/mark-on-dark.svg). Run `npm run android-icons` after changing the artwork, and commit
// the PNGs.
import { readFile } from 'node:fs/promises'
import sharp from 'sharp'

const brand = (name) => readFile(new URL(`brand/${name}`, import.meta.url), 'utf8')
const res = new URL('../android/app/src/main/res/', import.meta.url)
const icon = await readFile(new URL('../public/icon.svg', import.meta.url))
const square = Buffer.from(await brand('icon-square.svg'))
const foreground = Buffer.from(await brand('icon-foreground.svg'))
// The mark alone, its viewBox cropped to the drawing
const markSvg = await brand('mark-on-dark.svg')
if (!markSvg.includes('viewBox="0 0 1440 1440"')) throw new Error('mark-on-dark.svg: its viewBox was not found')
const mark = Buffer.from(markSvg.replace('viewBox="0 0 1440 1440"', 'viewBox="40 60 1336 1340"'))
// The app's background colour (the manifest's background_color)
const BG = '#0a1f44'

/**
 * 48 px and smaller: the globe (the mark's second path) lighter and a little thicker, so it doesn't vanish on a small
 * launcher icon.
 */
function small(svg) {
  const text = svg.toString()
  const tags = [...text.matchAll(/<path [^>]*?\/>/g)]
  const globe = tags[1]
  const lighter = globe[0].replace(/ fill="url\(#[^)]*\)"/, ' fill="#6db8ff" stroke="#6db8ff" stroke-width="24" stroke-linejoin="round"')
  if (lighter === globe[0]) throw new Error('the globe path was not found')
  return Buffer.from(text.slice(0, globe.index) + lighter + text.slice(globe.index + globe[0].length))
}

const DENSITIES = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 }
const draw = (input, w, h = w) => sharp(input, { density: 288 }).resize(w, h).png().toBuffer()
const out = (dir, name) => new URL(`${dir}/${name}`, res).pathname

for (const [d, x] of Object.entries(DENSITIES)) {
  const dir = `mipmap-${d}`
  const size = 48 * x
  // Launchers before Android 8: the icon as drawn (its own rounded square), and a round one
  await sharp(await draw(size <= 48 ? small(icon) : icon, size)).toFile(out(dir, 'ic_launcher.png'))
  const circle = Buffer.from(`<svg width="${size}" height="${size}"><circle cx="${size / 2}" cy="${size / 2}" r="${size / 2}"/></svg>`)
  await sharp(await draw(size <= 48 ? small(square) : square, size)).composite([{ input: circle, blend: 'dest-in' }]).png().toFile(out(dir, 'ic_launcher_round.png'))
  // Android 8+: the foreground on a 108 dp square
  await sharp(await draw(foreground, 108 * x)).toFile(out(dir, 'ic_launcher_foreground.png'))
  console.log(dir)
}

// The start screen on phones before Android 12 (Android 12+ draws the icon on windowSplashScreenBackground itself):
// the same sizes Capacitor's template has, the mark a quarter of the screen's width (of the short side when lying down)
const SPLASH = {
  drawable: [480, 320],
  'drawable-port-mdpi': [320, 480], 'drawable-port-hdpi': [480, 800], 'drawable-port-xhdpi': [720, 1280],
  'drawable-port-xxhdpi': [960, 1600], 'drawable-port-xxxhdpi': [1280, 1920],
  'drawable-land-mdpi': [480, 320], 'drawable-land-hdpi': [800, 480], 'drawable-land-xhdpi': [1280, 720],
  'drawable-land-xxhdpi': [1600, 960], 'drawable-land-xxxhdpi': [1920, 1280],
}
for (const [dir, [w, h]] of Object.entries(SPLASH)) {
  const mw = Math.round(Math.min(w, h) * 0.25)
  const logo = await draw(mark, mw, Math.round((mw * 1340) / 1336))
  await sharp({ create: { width: w, height: h, channels: 4, background: BG } })
    .composite([{ input: logo, gravity: 'centre' }])
    .flatten({ background: BG })
    .png()
    .toFile(out(dir, 'splash.png'))
}
console.log('splash')
