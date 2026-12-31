import { act, fireEvent, render, screen } from '@testing-library/react'
import { useRef } from 'react'
import { ButtonFace } from './ButtonFace'
import { fakeAnimations } from './fakeAnimations'
import { HeartFill, useShift } from './HeartFill'
import { HoldButton } from './HoldButton'
import { move, useStill } from './move'
import { canvasSize, copyPhoto, cover, readyPhoto, seenBetween, type PhotoPlace } from './PhotoGrow'
import { partsOf, RollingAmount } from './RollingAmount'
import { ShapesSwap } from './ShapesSwap'
import { SwipePhotos } from './SwipePhotos'
import { TabMarker } from './TabMarker'

let fake: ReturnType<typeof fakeAnimations>
const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))
beforeEach(() => {
  vi.useFakeTimers()
  fake = fakeAnimations()
  // jsdom has no matrices
  vi.stubGlobal('DOMMatrixReadOnly', class { m41: number; constructor(t: string) { this.m41 = parseFloat(/translateX\((-?[\d.]+)px/.exec(t)?.[1] ?? '0') } })
})
afterEach(() => {
  fake.restore()
  vi.useRealTimers()
})

describe('move', () => {
  it('sets the final state first, and a new call ends the old movement and starts from the present', async () => {
    const el = document.body.appendChild(document.createElement('div'))
    const first = move(el, { opacity: '1' }, 200, { from: { opacity: '0' } })
    expect(el.style.opacity).toBe('1')
    const second = move(el, { opacity: '0' }, 100)
    expect(fake.ran[0].cancelled).toBe(true)
    expect(fake.ran[1].frames).toEqual([{ opacity: '1' }, { opacity: '0' }])
    await vi.advanceTimersByTimeAsync(100)
    expect(await first).toBe(false)
    expect(await second).toBe(true)
  })

  it('reads "Remove animations" at each call', () => {
    const el = document.createElement('div')
    fake.reduce(true)
    void move(el, { opacity: '0' }, 200)
    expect([el.style.opacity, fake.ran.length]).toEqual(['0', 0])
    fake.reduce(false)
    void move(el, { opacity: '1' }, 200)
    expect(fake.ran).toHaveLength(1)
  })

  it('useStill follows the setting while the app is open', () => {
    const Say = () => <p>{useStill() ? 'still' : 'moves'}</p>
    render(<Say />)
    expect(screen.getByText('moves')).toBeInTheDocument()
    act(() => fake.reduce(true))
    expect(screen.getByText('still')).toBeInTheDocument()
  })
})

describe('ShapesSwap', () => {
  const swap = (loading: boolean, more = {}) => <ShapesSwap loading={loading} shapes={<p data-words>Looking…</p>} {...more}>{!loading && <button>Salon</button>}</ShapesSwap>

  it('the content is there at once under the leaving shapes, which take no taps and are gone after 200 ms', async () => {
    const { rerender } = render(swap(true))
    expect(screen.getByText('Looking…')).toBeInTheDocument()
    rerender(swap(false))
    const old = screen.getByText('Looking…').parentElement!
    expect(old).toHaveAttribute('aria-hidden', 'true')
    expect(old).toHaveClass('pointer-events-none')
    expect(screen.getByRole('button', { name: 'Salon' })).toBeInTheDocument()
    // The words in the shapes go sooner than the shapes
    expect(fake.ran.map((r) => r.ms)).toEqual([50, 200, 200])
    await pass(200)
    expect(screen.queryByText('Looking…')).toBeNull()
    expect(screen.getByRole('button').parentElement!.style.opacity).toBe('')
  })

  it('kept data, a refresh and "Remove animations" play nothing; data that comes soon enough neither', () => {
    const kept = render(swap(false))
    kept.rerender(swap(false))
    kept.unmount()
    const soon = render(swap(true, { instantWithin: 150 }))
    soon.rerender(swap(false, { instantWithin: 150 }))
    soon.unmount()
    fake.reduce(true)
    render(swap(true)).rerender(swap(false))
    expect(fake.ran).toHaveLength(0)
    expect(screen.queryByText('Looking…')).toBeNull()
  })
})

describe('TabMarker', () => {
  const at: Record<string, [number, number]> = { a: [10, 40], b: [100, 80] }
  const bar = (tab: string | null, more = {}) => (
    <div>
      {['a', 'b'].map((k) => <i key={k} data-mark={k} />)}
      <TabMarker at={tab} ms={300} {...more} />
    </div>
  )
  beforeEach(() => {
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
      const place = at[this.getAttribute('data-mark') ?? this.getAttribute('data-marker') ?? '']
      return place ? new DOMRect(place[0], 5, place[1], 3) : new DOMRect(0, 0, 200, 50)
    })
  })
  afterEach(() => void vi.restoreAllMocks())
  const line = () => document.querySelector<HTMLElement>('[data-marker]')!

  it('the first drawing stands, a new tab slides and is exact at rest', () => {
    const { rerender } = render(bar('a'))
    expect([line().style.width, line().style.transform, fake.ran.length]).toEqual(['40px', 'translate(10px, 5px) scaleX(1)', 0])
    rerender(bar('a'))
    expect(fake.ran).toHaveLength(0)
    rerender(bar('b'))
    expect([line().style.width, line().style.transform]).toEqual(['80px', 'translate(100px, 5px) scaleX(1)'])
    expect(fake.ran.map((r) => r.ms)).toEqual([300])
  })

  it('one width, in the middle under the word; no tab, no line', () => {
    const { rerender } = render(bar('b', { stretch: false, width: 28 }))
    expect([line().style.width, line().style.transform]).toEqual(['28px', 'translate(126px, 5px) scaleX(1)'])
    rerender(bar(null))
    expect(line().hidden).toBe(true)
  })
})

describe('HeartFill', () => {
  const heart = (on: boolean, own: boolean) => <HeartFill on={on} own={own} outline={<i />} full={<b>full</b>} />

  it('fills and bounces once for the own tap, and fades when taken off', async () => {
    const { rerender } = render(heart(false, false))
    rerender(heart(true, true))
    expect(fake.ran.map((r) => r.ms)).toEqual([280, 420])
    rerender(heart(true, true))
    expect(fake.ran).toHaveLength(2)
    rerender(heart(false, true))
    expect(screen.getByText('full')).toBeInTheDocument()
    expect(fake.ran.at(-1)).toMatchObject({ ms: 150, frames: [{}, { opacity: '0' }] })
    await pass(150)
    expect(screen.queryByText('full')).toBeNull()
  })

  it('a refresh that brings another state moves nothing', () => {
    const { rerender } = render(heart(false, false))
    rerender(heart(true, false))
    expect(screen.getByText('full')).toBeInTheDocument()
    rerender(heart(false, false))
    expect(screen.queryByText('full')).toBeNull()
    expect(fake.ran).toHaveLength(0)
  })

  it('what stands beside it moves from its old place when the word changes', () => {
    const lefts = [[30, 50], [26, 46]]
    let turn = 0
    vi.spyOn(HTMLElement.prototype, 'offsetLeft', 'get').mockImplementation(function (this: HTMLElement) {
      return lefts[turn][Number(this.dataset.i)]
    })
    const Row = ({ on }: { on: boolean }) => {
      const row = useRef<HTMLDivElement>(null)
      useShift(row, on)
      return <div ref={row}><i data-i="0" /><i data-i="1" /></div>
    }
    const { rerender } = render(<Row on={false} />)
    rerender(<Row on={false} />)
    expect(fake.ran).toHaveLength(0)
    turn = 1
    rerender(<Row on />)
    expect(fake.ran.map((r) => r.frames[0].transform)).toEqual(['translateX(4px)', 'translateX(4px)'])
    vi.restoreAllMocks()
  })
})

describe('RollingAmount', () => {
  const amount = (value: string, turn: number) => <RollingAmount value={value} turn={turn} ms={260} />
  const drawn = () => Array.from(document.querySelectorAll<HTMLElement>('[data-roll] [data-ch]'), (g) => g.dataset.ch).join('')

  it('rolls only the changed digits after an own tick; the page has the whole price as one text all the while', async () => {
    const { rerender, container } = render(amount('₹1,240', 0))
    rerender(amount('₹1,290', 1))
    // One digit has its window, the new one up from below
    expect(document.querySelectorAll('.m-window')).toHaveLength(1)
    expect(fake.ran.map((r) => r.frames.map((f) => f.transform))).toEqual([['translateY(100%)', 'translateY(0%)'], ['translateY(0%)', 'translateY(-100%)']])
    expect(container.textContent).toBe('₹1,290')
    await pass(280)
    expect(drawn()).toBe('')
    expect(container.querySelector<HTMLElement>('[data-amount]')!.style.opacity).toBe('')
  })

  it('down when it fell; a digit and a comma that come only fade', () => {
    const { rerender } = render(amount('₹950', 0))
    rerender(amount('₹940', 1))
    expect(fake.ran[0].frames[0].transform).toBe('translateY(-100%)')
    fake.ran.length = 0
    rerender(amount('₹1,050', 2))
    // 1 and the comma fade, 9 to 0 and 4 to 5 roll
    expect(fake.ran.filter((r) => 'opacity' in r.frames[0])).toHaveLength(2)
    expect(document.querySelectorAll('.m-window')).toHaveLength(2)
  })

  it('a price read again without a tick is simply there; five quick ticks end at the real total', async () => {
    const { rerender, container } = render(amount('₹200', 0))
    rerender(amount('₹300', 0))
    expect(fake.ran).toHaveLength(0)
    ;['₹400', '₹500', '₹1,300', '₹1,250', '₹1,150'].forEach((v, i) => rerender(amount(v, i + 1)))
    expect(document.querySelectorAll('[data-roll]')).toHaveLength(1)
    // One roll only, from the last total to the newest
    expect(document.querySelectorAll('.m-window')).toHaveLength(1)
    await pass(280)
    expect([container.textContent, drawn()]).toEqual(['₹1,150', ''])
  })

  it('"from" comes or goes: only that word fades; the sign stays solid and slides with its number', async () => {
    // Every letter 10 px wide, one after the other
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
      let left = 0
      for (let e = this.previousElementSibling; e; e = e.previousElementSibling) left += 10 * (e.getAttribute('data-ch') ?? '').length
      return new DOMRect(left, 0, 10, 10)
    })
    const { rerender } = render(amount('₹200', 0))
    const faded = () => fake.ran.filter((r) => 'opacity' in r.frames[0]).map((r) => [(r.el as HTMLElement).dataset.ch, r.frames[1].opacity])
    rerender(amount('from ₹1,000', 1))
    const sign = document.querySelector<HTMLElement>('[data-ch="₹"]')!
    expect(faded()).toEqual([['from ', '1'], ['1', '1'], [',', '1']])
    // The number as one, from where it stood
    expect(fake.ran.filter((r) => r.el === sign.parentElement).map((r) => r.frames[0].transform)).toEqual(['translateX(-50px)'])
    expect(sign.parentElement!.textContent).toBe('')
    await pass(280)
    fake.ran.length = 0
    rerender(amount('₹200', 2))
    expect(faded().map(([ch, to]) => `${ch}${to}`).sort()).toEqual(['10', ',0', 'from 0'].sort())
    vi.restoreAllMocks()
  })

  it('knows the number whichever side the language says "from" on', () => {
    expect(partsOf('from ₹1,050')).toEqual(['from ₹', '1,050', ''])
    expect(partsOf('₹1,050 నుండి')).toEqual(['₹', '1,050', ' నుండి'])
    expect(partsOf('₹5')).toEqual(['₹', '5', ''])
    expect(partsOf('₹99.50')).toEqual(['₹', '99.50', ''])
  })
})

describe('PhotoGrow', () => {
  it('covers its place with one even scale, cut where it is asked to be', () => {
    expect(cover({ left: 0, top: 56, width: 360, height: 240 }, 720, 960, [0.5, 0.1])).toEqual({ x: 0, y: 56 - 24, scale: 0.5 })
    const wide = cover({ left: 16, top: 100, width: 328, height: 132 }, 800, 200, [0.5, 0.3])
    expect(wide.scale).toBeCloseTo(0.66)
    expect(wide.x).toBeCloseTo(16 - (528 - 328) / 2)
  })
  it('its canvas is never larger than a phone can draw: a very narrow, tall photo keeps its shape with fewer dots', () => {
    expect(canvasSize(945, 1260, 1)).toEqual({ width: 945, height: 1260 })
    expect(canvasSize(360, 480, 2)).toEqual({ width: 720, height: 960 })
    // 200 x 4000 on a screen of 428 px with two dots each: it was 856 x 17115
    expect(canvasSize(428, 8560, 2)).toEqual({ width: 205, height: 4096 })
    expect(canvasSize(20_000, 2, 3)).toEqual({ width: 4096, height: 1 })
    // And the copy is drawn with it
    vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(428)
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ drawImage: vi.fn() } as never)
    const img = document.createElement('img')
    Object.defineProperties(img, { naturalWidth: { value: 200 }, naturalHeight: { value: 4000 * 2 } })
    const copy = copyPhoto(img, { box: { left: 0, top: 0, width: 428, height: 240 }, crop: [0.5, 0.5], round: '0px' }, { z: 8 })
    const { width, height } = document.querySelector<HTMLCanvasElement>('[data-photo-copy] canvas')!
    expect([width, height]).toEqual([102, 4096])
    copy.drop()
    vi.restoreAllMocks()
  })
  it('its window and the picture only ever move, together, and the window stands exactly where it is asked', async () => {
    const [w, h] = [360, 640]
    vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(w)
    vi.spyOn(Element.prototype, 'clientHeight', 'get').mockReturnValue(h)
    const drawn = vi.fn()
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ drawImage: drawn } as never)
    const img = document.createElement('img')
    Object.defineProperties(img, { naturalWidth: { value: 800 }, naturalHeight: { value: 600 } })
    const [from, to]: PhotoPlace[] = [
      { box: { left: 16, top: 300, width: 328, height: 132 }, seen: { left: 16, top: 320, width: 328, height: 112 }, crop: [0.5, 0.3], round: '15px 15px 0px 0px' },
      { box: { left: 0, top: 56, width: 360, height: 240 }, crop: [0.5, 0.1], round: '0px' },
    ]
    const copy = copyPhoto(img, from, { z: 8, shade: true })
    const layer = document.querySelector<HTMLElement>('[data-photo-copy]')!
    // Its address isn't there at once (here never): taken from the element on the screen
    const picture = layer.querySelector('canvas')!
    expect(drawn).toHaveBeenCalledWith(img, 0, 0, picture.width, picture.height)
    expect(layer.querySelector('img')).toBeNull()
    const scale = parseFloat(picture.style.width) / 800
    expect(parseFloat(picture.style.height) / 600).toBeCloseTo(scale, 6)
    const frames = Array.from(layer.querySelectorAll<HTMLElement>('div'))
    /** What the four frames leave open, and where the picture is, from their movements alone. */
    const open = () => {
      let [x, y, left, top, right, bottom] = [0, 0, 0, 0, w, h]
      for (const f of frames) {
        const [dx, dy = 0] = (f.style.transform.match(/-?[\d.]+(?=px)/g) ?? []).map(Number)
        x += dx
        y += dy
        ;[left, top, right, bottom] = [Math.max(left, x), Math.max(top, y), Math.min(right, x + w), Math.min(bottom, y + h)]
      }
      const [px, py, s] = picture.style.transform.match(/-?[\d.]+/g)!.map(Number)
      return { window: { left, top, width: right - left, height: bottom - top }, picture: { x: x + px, y: y + py, scale: s * scale } }
    }
    const at = (p: PhotoPlace) => ({ window: p.seen ?? p.box, picture: cover(p.box, 800, 600, p.crop) })
    const close = (a: ReturnType<typeof open>, b: ReturnType<typeof open>) => {
      for (const part of ['window', 'picture'] as const) for (const [k, v] of Object.entries(b[part])) expect((a[part] as Record<string, number>)[k], `${part} ${k}`).toBeCloseTo(v, 3)
    }
    close(open(), at(from))
    expect(frames.map((f) => f.style.borderTopLeftRadius)).toEqual(['15px', '0px', '0px', '0px'])
    expect(frames[1].style.borderTopRightRadius).toBe('15px')
    const there = copy.to(to, 280)
    close(open(), at(to))
    // One clock: nothing that would wait for the page being built, but the corners' curve
    const moved = fake.ran.filter((r) => 'transform' in r.frames[0])
    expect(moved.map((r) => [r.el, r.ms])).toEqual([...frames, picture].map((el) => [el, 280]))
    expect(fake.ran.flatMap((r) => Object.keys(r.frames[0])).filter((k) => k === 'clipPath')).toEqual([])
    await vi.advanceTimersByTimeAsync(280)
    expect(await there).toBe(true)
    // Gone: nothing listens to the page any more
    const [on, off] = [vi.spyOn(window, 'addEventListener'), vi.spyOn(window, 'removeEventListener')]
    copy.follow()
    copy.drop()
    expect(on.mock.calls.map(([type, f]) => [type, f])).toEqual(off.mock.calls.map(([type, f]) => [type, f]))
    expect(on).toHaveBeenCalledTimes(1)
    expect(document.querySelector('[data-photo-copy]')).toBeNull()
    vi.restoreAllMocks()
  })

  it('is an ordinary second picture where the browser has it at once', () => {
    vi.spyOn(HTMLImageElement.prototype, 'complete', 'get').mockReturnValue(true)
    vi.spyOn(HTMLImageElement.prototype, 'naturalWidth', 'get').mockReturnValue(800)
    vi.spyOn(HTMLImageElement.prototype, 'naturalHeight', 'get').mockReturnValue(600)
    const img = document.createElement('img')
    img.src = 'http://x/photo.jpg'
    const copy = copyPhoto(img, { box: { left: 0, top: 0, width: 400, height: 300 }, crop: [0.5, 0.5], round: '0px' }, { z: 1 })
    expect(document.querySelector<HTMLImageElement>('[data-photo-copy] img')!.src).toBe('http://x/photo.jpg')
    expect(document.querySelector('[data-photo-copy] canvas')).toBeNull()
    copy.drop()
    vi.restoreAllMocks()
  })

  it('gets a photo ready that is there, and leaves one that isn’t', () => {
    const img = document.createElement('img')
    img.decode = vi.fn(() => Promise.reject(new Error('gone')))
    Object.defineProperties(img, { complete: { value: true, writable: true }, naturalWidth: { value: 0, writable: true } })
    readyPhoto(img)
    readyPhoto(null)
    expect(img.decode).not.toHaveBeenCalled()
    Object.assign(img, { naturalWidth: 800 })
    readyPhoto(img)
    expect(img.decode).toHaveBeenCalledTimes(1)
  })

  it('knows the part of a photo between the bars', () => {
    const box = { left: 0, top: 40, width: 100, height: 132 }
    expect(seenBetween(box, 56, 600)).toEqual({ left: 0, top: 56, width: 100, height: 116 })
    expect(seenBetween(box, 200, 600)).toBeNull()
  })
})

describe('SwipePhotos', () => {
  beforeEach(() => void vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(344))
  afterEach(() => void vi.restoreAllMocks())
  const onIndex = vi.fn()
  beforeEach(() => void onIndex.mockClear())
  const photos = (index: number) => <SwipePhotos count={3} index={index} onIndex={onIndex} render={(i, near) => <p>{`photo ${i}${near ? ' near' : ''}`}</p>} maxDeg={6} fullSpeed={1.2} far={40} />
  const frame = () => document.querySelector('[data-slide]')!.parentElement!
  const at = (x: number, y = 0) => ({ touches: [{ clientX: x, clientY: y }], changedTouches: [{ clientX: x, clientY: y }] })
  const shown = () => document.querySelector<HTMLElement>('[data-slide=shown]')!

  it('follows the finger from the 10 px on, leans at most 6 degrees, and far enough the next one comes', async () => {
    const { rerender } = render(photos(1))
    fireEvent.touchStart(frame(), at(200))
    // The two beside it are only drawings
    expect(document.querySelectorAll('[data-slide=near][aria-hidden]')).toHaveLength(2)
    fireEvent.touchMove(frame(), at(140))
    expect(shown().style.transform).toMatch(/^translateX\(-50px\) rotateY\(-?[\d.]+deg\)$/)
    expect(Math.abs(parseFloat(/rotateY\((.+)deg/.exec(shown().style.transform)![1]))).toBeLessThanOrEqual(6)
    fireEvent.touchEnd(frame(), { changedTouches: at(140).changedTouches, touches: [] })
    expect(onIndex.mock.calls).toEqual([[2]])
    rerender(photos(2))
    await pass(220)
    // At rest only the one photo, with nothing on it
    expect(document.querySelectorAll('[data-slide]')).toHaveLength(1)
    expect([shown().textContent, shown().style.transform]).toEqual(['photo 2', ''])
  })

  it('goes back when let go early, pulled up or down, or past the last one', async () => {
    render(photos(2))
    for (const [x, y, most] of [[170, 0, 10], [100, 0, 48], [60, 200, 0]] as const) {
      fireEvent.touchStart(frame(), at(200))
      fireEvent.touchMove(frame(), at(x, y))
      expect(Math.abs(parseFloat(/translateX\((.+?)px/.exec(shown().style.transform)?.[1] ?? '0'))).toBeLessThanOrEqual(most)
      fireEvent.touchEnd(frame(), { changedTouches: at(x, y).changedTouches, touches: [] })
      await pass(200)
      expect(document.querySelectorAll('[data-slide]')).toHaveLength(1)
    }
    expect(onIndex).not.toHaveBeenCalled()
  })

  it('a second finger puts it back, and what the two do then moves nothing', async () => {
    render(photos(1))
    fireEvent.touchStart(frame(), at(200))
    fireEvent.touchMove(frame(), at(120))
    expect(shown().style.transform).toMatch(/^translateX\(-70px\)/)
    const two = { touches: [{ clientX: 120, clientY: 0 }, { clientX: 250, clientY: 0 }], changedTouches: [{ clientX: 250, clientY: 0 }] }
    fake.ran.length = 0
    fireEvent.touchStart(frame(), two)
    // It glides back at once, not when a finger lifts
    expect(fake.ran.filter((r) => r.el === shown()).map((r) => [r.ms, r.frames[1].transform])).toEqual([[180, 'translateX(0px) rotateY(0deg)']])
    fireEvent.touchMove(frame(), { touches: [{ clientX: 60, clientY: 0 }, { clientX: 250, clientY: 0 }], changedTouches: [{ clientX: 60, clientY: 0 }] })
    await pass(180)
    expect(document.querySelectorAll('[data-slide]')).toHaveLength(1)
    expect(shown().style.transform).toBe('')
    fireEvent.touchEnd(frame(), { changedTouches: at(60).changedTouches, touches: two.touches.slice(1) })
    fireEvent.touchEnd(frame(), { changedTouches: at(250).changedTouches, touches: [] })
    expect(onIndex).not.toHaveBeenCalled()
  })

  it('a move sideways is taken from the browser, or it swallows the next tap; one up or down is left to it', () => {
    render(photos(1))
    // fireEvent answers false when it was taken
    for (const [less, x, y, left] of [[false, 150, 0, false], [false, 190, 80, true], [true, 150, 0, false], [true, 190, 80, true]] as const) {
      fake.reduce(less)
      fireEvent.touchStart(frame(), at(200))
      expect(fireEvent.touchMove(frame(), at(x, y))).toBe(left)
      fireEvent.touchCancel(frame())
    }
  })

  it('a system swipe puts it back; with less motion a swipe changes at once', async () => {
    render(photos(1))
    fireEvent.touchStart(frame(), at(200))
    fireEvent.touchMove(frame(), at(120))
    fireEvent.touchCancel(frame())
    await pass(180)
    expect(document.querySelectorAll('[data-slide]')).toHaveLength(1)
    fake.reduce(true)
    fireEvent.touchStart(frame(), at(200))
    fireEvent.touchMove(frame(), at(120))
    expect(shown().style.transform).toBe('')
    fireEvent.touchEnd(frame(), { changedTouches: at(120).changedTouches, touches: [] })
    expect(onIndex.mock.calls).toEqual([[2]])
  })
})

describe('HoldButton', () => {
  const calls = { onHeld: vi.fn(), onShort: vi.fn(), onKey: vi.fn() }
  let isReady = true
  const button = (more = {}) => <HoldButton ms={1000} slop={16} ready={() => isReady} words="free" {...calls} {...more}>Hold to cancel</HoldButton>
  const it_ = () => screen.getByRole('button', { name: 'Hold to cancel' })
  const finger = (more = {}) => ({ pointerId: 7, isPrimary: true, button: 0, clientX: 5, clientY: 5, ...more })
  const down = () => fireEvent.pointerDown(it_(), finger())
  beforeEach(() => {
    isReady = true
    Object.values(calls).forEach((f) => f.mockClear())
    // jsdom has no pointer events of its own: the fields the button reads
    vi.stubGlobal('PointerEvent', class extends MouseEvent { pointerId: number; isPrimary: boolean; constructor(t: string, o: any) { super(t, o); this.pointerId = o.pointerId; this.isPrimary = o.isPrimary } })
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 300, 48))
  })
  afterEach(() => void vi.restoreAllMocks())
  const counts = () => [calls.onHeld, calls.onShort, calls.onKey].map((f) => f.mock.calls.length)

  it('acts once after exactly a second, and the lift and its click do nothing, also elsewhere', async () => {
    render(button())
    down()
    await pass(999)
    expect(counts()).toEqual([0, 0, 0])
    await pass(1)
    expect(counts()).toEqual([1, 0, 0])
    const behind = document.body.appendChild(document.createElement('button'))
    const tapped = vi.fn()
    behind.addEventListener('click', tapped)
    fireEvent.pointerUp(window, finger())
    fireEvent.click(behind, { detail: 1 })
    expect(tapped).not.toHaveBeenCalled()
    // A new finger is a new tap, however soon
    fireEvent.pointerDown(behind, finger({ pointerId: 8 }))
    fireEvent.click(behind, { detail: 1 })
    expect(tapped).toHaveBeenCalledTimes(1)
    expect(counts()).toEqual([1, 0, 0])
    behind.remove()
  })

  it('let go at 0.9 s: only told how', async () => {
    render(button())
    down()
    await pass(900)
    fireEvent.pointerUp(window, finger())
    fireEvent.click(it_(), { detail: 1 })
    await pass(2000)
    expect(counts()).toEqual([0, 1, 0])
  })

  it.each([
    ['the finger slides off', () => fireEvent.pointerMove(window, finger({ clientY: 70 }))],
    ['the list scrolls', () => fireEvent.scroll(window)],
    ['the phone takes the touch', () => fireEvent.pointerCancel(window, finger())],
    ['a second finger comes', () => fireEvent.pointerDown(document.body, finger({ pointerId: 8, isPrimary: false }))],
    ['the app is left', () => fireEvent(document, new Event('visibilitychange'))],
    ['the window loses the focus (a call)', () => fireEvent.blur(window)],
  ])('stops without a word when %s', async (_why, happens) => {
    render(button())
    down()
    await pass(500)
    happens()
    await pass(2000)
    expect(counts()).toEqual([0, 0, 0])
  })

  it('stops when the words change, and when the panel goes', async () => {
    const { rerender, unmount } = render(button())
    down()
    await pass(500)
    rerender(button({ words: 'late' }))
    await pass(2000)
    down()
    await pass(500)
    unmount()
    await pass(2000)
    expect(counts()).toEqual([0, 0, 0])
  })

  it('a text field that loses the focus to it (a mouse) doesn’t stop it', async () => {
    render(<><input aria-label="Reason" />{button()}</>)
    const field = screen.getByRole('textbox')
    field.focus()
    down()
    act(() => field.blur())
    await pass(1000)
    expect(counts()).toEqual([1, 0, 0])
  })

  it('let go early, the click of that lift does nothing on what has come in its place; the next tap does', async () => {
    const after = vi.fn()
    calls.onShort.mockImplementation(() => rerender(<button onClick={after}>Yes, cancel</button>))
    const { rerender } = render(button())
    down()
    await pass(300)
    act(() => void fireEvent.pointerUp(window, finger()))
    const next = screen.getByRole('button', { name: 'Yes, cancel' })
    fireEvent.click(next, { detail: 1 })
    expect(after).not.toHaveBeenCalled()
    // A keyboard's or a screen reader's press counts at once, and a new finger's tap
    fireEvent.click(next, { detail: 0 })
    fireEvent.pointerDown(next, finger({ pointerId: 8 }))
    fireEvent.click(next, { detail: 1 })
    expect(after).toHaveBeenCalledTimes(2)
    calls.onShort.mockReset()
  })

  it('16 px of trembling is still a hold', async () => {
    render(button())
    down()
    fireEvent.pointerMove(window, finger({ clientY: 60 }))
    await pass(1000)
    expect(counts()).toEqual([1, 0, 0])
  })

  it('a finger put down too early never counts, however long it stays', async () => {
    isReady = false
    render(button())
    down()
    isReady = true
    await pass(5000)
    fireEvent.pointerUp(window, finger())
    expect(counts()).toEqual([0, 0, 0])
  })

  it('says that it is being sent, and how it works', () => {
    const { rerender } = render(<><p id="how">Keep holding</p>{button({ saying: <i role="status">Loading</i>, about: 'how' })}</>)
    expect(it_()).toHaveAccessibleDescription('Keep holding')
    expect(screen.queryByRole('status')).toBeNull()
    rerender(<><p id="how">Keep holding</p>{button({ saying: <i role="status">Loading</i>, about: 'how', busy: true })}</>)
    expect(screen.getByRole('status')).toHaveTextContent('Loading')
  })

  it('a click without a finger is an ordinary press; nothing while it is sent', async () => {
    const { rerender } = render(button())
    fireEvent.click(it_(), { detail: 0 })
    expect(counts()).toEqual([0, 0, 1])
    rerender(button({ busy: true }))
    fireEvent.click(it_(), { detail: 0 })
    down()
    await pass(1500)
    expect(counts()).toEqual([0, 0, 1])
  })
})

describe('ButtonFace', () => {
  const face = (more = {}) => <button><ButtonFace busy={false} {...more}>Save</ButtonFace></button>
  const look = () => {
    const [words, loader, tick] = document.querySelector('button > span')!.children as unknown as HTMLElement[]
    return { words: words.style.opacity || '1', loader: loader.style.display === 'none' ? '0' : loader.style.opacity, tick: tick.style.display === 'none' ? '0' : tick.style.opacity }
  }

  it('words, loader, the words again beside it when it takes long, tick, words; its name all the while', async () => {
    const { rerender } = render(face())
    rerender(face({ busy: true }))
    expect(look()).toEqual({ words: '0', loader: '1', tick: '0' })
    await pass(2499)
    expect(look().words).toBe('0')
    await pass(1)
    expect(look()).toEqual({ words: '1', loader: '1', tick: '0' })
    rerender(face({ done: true }))
    await pass(120)
    expect(look()).toEqual({ words: '0', loader: '0', tick: '1' })
    await pass(400)
    expect(look()).toEqual({ words: '1', loader: '0', tick: '0' })
    expect(screen.getByRole('button', { name: 'Save' })).toBeInTheDocument()
  })

  it('a quick answer: "Saved." waits until the words are gone; after a slow one it is there at once', async () => {
    const saved = (more = {}) => face({ savedWord: 'Saved.', tickMs: 1500, ...more })
    for (const [busyFor, wait] of [[50, 80], [400, 0]]) {
      const { rerender, unmount } = render(saved())
      rerender(saved({ busy: true }))
      await pass(busyFor)
      fake.ran.length = 0
      // As a browser tells it in the middle of their fade (here it knows only where they end)
      if (busyFor < 120) document.querySelector<HTMLElement>('button > span > span')!.style.opacity = '0.6'
      rerender(saved({ done: true }))
      const tick = document.querySelector('[data-tick]')
      // Its time, with the wait before it
      expect(fake.ran.filter((r) => r.el === tick).map((r) => r.ms)).toEqual([200 + wait, 200 + wait])
      unmount()
    }
  })

  it('failed: the words come back, never a tick', async () => {
    const { rerender } = render(face({ busy: true }))
    rerender(face())
    await pass(120)
    expect(look()).toEqual({ words: '1', loader: '0', tick: '0' })
    await pass(5000)
    expect(look()).toEqual({ words: '1', loader: '0', tick: '0' })
  })

  it('with a word beside the tick; taps do nothing for as long as is asked', async () => {
    const tapped = vi.fn()
    render(<button onClick={tapped}><ButtonFace busy={false} done savedWord="Saved." tickMs={1500} lockMs={600}>Save</ButtonFace></button>)
    // Drawn, not written: the page says the word once, where it is said
    expect(document.querySelector('[data-tick] [data-ch="Saved."]')).toBeInTheDocument()
    expect(screen.queryByText('Saved.')).toBeNull()
    fireEvent.click(screen.getByRole('button'))
    expect(tapped).not.toHaveBeenCalled()
    await pass(600)
    fireEvent.click(screen.getByRole('button'))
    expect(tapped).toHaveBeenCalledTimes(1)
  })
})
