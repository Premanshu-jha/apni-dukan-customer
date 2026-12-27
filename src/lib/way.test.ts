import { encodeLine } from '../../e2e/fakeMap'
import { bearing, metresFromLine, movedBy, pointsOf, sideOf } from './way'

describe('the way, worked out on the phone', () => {
  it("reads Google's own example of an encoded line, and a line of ours back", () => {
    expect(pointsOf('_p~iF~ps|U_ulLnnqC_mqNvxq`@')).toEqual([{ lat: 38.5, lng: -120.2 }, { lat: 40.7, lng: -120.95 }, { lat: 43.252, lng: -126.453 }])
    const way = [{ lat: 17.50112, lng: 78.54321 }, { lat: 17.5009, lng: 78.5441 }]
    expect(pointsOf(encodeLine(way))).toEqual(way)
    expect(pointsOf('')).toEqual([])
  })

  it('says which side it is on, all eight, north at both ends of the circle', () => {
    const here = { lat: 17.5, lng: 78.5 }
    const to = (lat: number, lng: number) => sideOf(bearing(here, { lat: 17.5 + lat, lng: 78.5 + lng }))
    expect([to(1, 0), to(1, 1), to(0, 1), to(-1, 1), to(-1, 0), to(-1, -1), to(0, -1), to(1, -1)]).toEqual(
      ['way.north', 'way.northEast', 'way.east', 'way.southEast', 'way.south', 'way.southWest', 'way.west', 'way.northWest'],
    )
    expect(sideOf(359)).toBe('way.north')
  })

  it('measures from the line, not from its corners', () => {
    const line = [{ lat: 17.5, lng: 78.5 }, { lat: 17.5, lng: 78.52 }]
    // Beside its middle: about 111 m a thousandth of a degree
    expect(metresFromLine({ lat: 17.501, lng: 78.51 }, line)).toBeGreaterThan(105)
    expect(metresFromLine({ lat: 17.501, lng: 78.51 }, line)).toBeLessThan(115)
    expect(metresFromLine({ lat: 17.5, lng: 78.515 }, line)).toBe(0)
    // Past its end
    expect(metresFromLine({ lat: 17.5, lng: 78.53 }, line)).toBeGreaterThan(1000)
    expect(metresFromLine({ lat: 17.5, lng: 78.5 }, [])).toBe(Infinity)
  })

  it('moves a pin less far on a closer map', () => {
    const from = { lat: 17.5, lng: 78.5 }
    const near = movedBy(from, 8, 0, 18)
    const wide = movedBy(from, 8, 0, 15)
    expect(near.lng - from.lng).toBeGreaterThan(0)
    expect(wide.lng - from.lng).toBeCloseTo((near.lng - from.lng) * 8, 8)
    expect(movedBy(from, 0, 8, 18).lat).toBeLessThan(from.lat)
  })
})
