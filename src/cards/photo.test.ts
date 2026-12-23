import { fill, levelsOf, needsTone, tonePixels, usable, type Levels } from './photo'

const flat = (lo: number, hi: number): Levels => [[lo, hi], [lo, hi], [lo, hi], [lo, hi]]
const pixels = (...rgb: [number, number, number][]) => new Uint8ClampedArray(rgb.flatMap((p) => [...p, 255]))

describe('any real photo', () => {
  it('leaves a good one alone and tones an ordinary or dark one', () => {
    expect(needsTone(flat(0.03, 0.96))).toBe(false)
    expect(needsTone(flat(0.07, 0.5))).toBe(true)
  })

  it('gives up on a photo too small or with nothing in it', () => {
    expect(usable({ width: 1200, height: 800, levels: flat(0.05, 0.9) })).toBe(true)
    expect(usable({ width: 96, height: 72, levels: flat(0.05, 0.9) })).toBe(false)
    expect(usable({ width: 1200, height: 800, levels: flat(0.02, 0.06) })).toBe(false)
    // Dim, but there: shown, toned
    expect(usable({ width: 1200, height: 800, levels: flat(0.07, 0.3) })).toBe(true)
    // Not readable: taken as it is
    expect(usable({ width: 1200, height: 800, levels: null })).toBe(true)
  })

  it('lifts a dark photo', () => {
    const data = pixels([20, 20, 20], [70, 60, 50], [120, 110, 100])
    tonePixels(data, levelsOf(pixels([20, 20, 20], [70, 60, 50], [120, 110, 100])), ['#0a1f44', '#fff3dc', 0.12])
    expect(data[8]).toBeGreaterThan(190)
    expect(data[11]).toBe(255)
  })

  it('fills its place whatever its shape, keeping more of the top', () => {
    const spot = { x: 34, y: 0, w: 366, h: 352 }
    for (const [w, h] of [[1600, 900], [900, 1600], [500, 500], [210, 4000]]) {
      const at = fill(spot, w, h)
      expect(at.x).toBeLessThanOrEqual(spot.x)
      expect(at.y).toBeLessThanOrEqual(spot.y)
      expect(at.x + at.width).toBeGreaterThanOrEqual(spot.x + spot.w - 0.001)
      expect(at.y + at.height).toBeGreaterThanOrEqual(spot.y + spot.h - 0.001)
      expect(at.width / at.height).toBeCloseTo(w / h)
    }
    const tall = fill(spot, 900, 1600)
    expect(spot.y - tall.y).toBeCloseTo((tall.height - spot.h) * 0.2)
  })
})
