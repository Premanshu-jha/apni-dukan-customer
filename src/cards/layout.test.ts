import { design, type Words } from './designs'
import { layout, scriptOf, type Laid, type Measure, type TextBox } from './layout'
import type { DrawnName } from './types'

/* Every letter 0.6 of the size wide: enough to check the working-out without a browser */
const measure: Measure = (text, font) => ({ width: Array.from(text).length * font.size * 0.6, ascent: font.size * 0.8, descent: font.size * 0.2 })

const box = (text: string, more: Partial<TextBox> = {}): TextBox => ({ text, x: 20, y: 100, w: 300, h: 80, size: 40, ...more })

function inside(laid: Laid, b: TextBox) {
  for (const line of laid.lines) {
    expect(line.width).toBeLessThanOrEqual(b.w + 0.5)
    expect(line.top).toBeGreaterThanOrEqual(b.y - 2)
    expect(line.top + line.height).toBeLessThanOrEqual(b.y + b.h + 2)
  }
}
const all = (laid: Laid) => laid.lines.map((l) => l.text).join(' ')

describe('setting the words', () => {
  it('keeps the design’s size when the words fit', () => {
    expect(layout(box('Hello'), measure)!.font.size).toBe(40)
  })

  it('never cuts a long name: more lines, then smaller letters', () => {
    const b = box('Sri Venkateswara Royal Gents and Ladies Beauty Saloon and Family Spa Centre')
    const laid = layout(b, measure)!
    expect(all(laid)).toBe(b.text)
    expect(laid.font.size).toBeLessThan(40)
    inside(laid, b)
  })

  it('splits a very long word rather than cutting it', () => {
    const b = box('Srivenkateswaraswamyhairstylesandbeautyzonekukatpallyhyderabadtelangana')
    const laid = layout(b, measure)!
    expect(laid.lines.map((l) => l.text).join('')).toBe(b.text)
    inside(laid, b)
  })

  it('gives the Indian scripts taller lines, without capitals or spacing', () => {
    const laid = layout(box('పుట్టినరోజు శుభాకాంక్షలు', { caps: true, track: 0.2 }), measure)!
    expect(laid.lines[0].height).toBeCloseTo(laid.font.size * 1.32)
    expect(laid.spacing).toBe(0)
    expect(layout(box('happy', { caps: true }), measure)!.lines[0].text).toBe('HAPPY')
    expect([scriptOf('నీల'), scriptOf('ஸ்ரீ'), scriptOf('श्री'), scriptOf('ಶ್ರೀ'), scriptOf('Nila ₹')]).toEqual(['telugu', 'other', 'other', 'other', 'latin'])
  })

  it('keeps words joined by a no-break space on one line', () => {
    const laid = layout(box('Facial, haircut, hair\u00a0spa. Book your time.', { size: 30, w: 220, h: 200 }), measure)!
    expect(laid.lines.some((l) => l.text.includes('hair\u00a0spa.'))).toBe(true)
  })

  it('sets nothing for no words', () => {
    expect(layout(box('   '), measure)).toBeNull()
  })
})

const DRAWN: DrawnName[] = ['poster', 'chair', 'arch', 'quiet', 'mirror', 'marigold', 'vanity', 'poles', 'gold']
const WORDS: Record<string, Words> = {
  usual: { salon: 'New Look Hair Studio', area: 'Kondapur, Hyderabad', words: 'Your chair is waiting.', happy: 'Happy birthday' },
  long: {
    salon: 'Sri Venkateswara Royal Gents and Ladies Beauty Saloon and Family Spa Centre',
    area: 'Sai Baba Temple Road, Nizampet X Roads, Kukatpally Housing Board Colony',
    words: 'Bridal and function bookings open. Facial, haircut, hair spa and many more, every single day of the week.',
    happy: 'Happy birthday',
  },
  telugu: { salon: 'శ్రీ వెంకటేశ్వర జెంట్స్ అండ్ లేడీస్ బ్యూటీ సెలూన్', area: 'కొండాపూర్, హైదరాబాద్', words: 'మీ కోసమే చూస్తున్నాం. రండి!', happy: 'పుట్టినరోజు శుభాకాంక్షలు' },
}

describe.each(DRAWN)('the %s card', (name) => {
  it.each(Object.keys(WORDS))('holds %s words in their places, off the face and off each other', (which) => {
    const d = design(name, WORDS[which], 't', measure)
    const lines = d.boxes.flatMap((b, box) => {
      const laid = layout(b, measure)
      if (laid) inside(laid, b)
      return (laid?.lines ?? []).map((l) => {
        const left = laid!.anchor === 'start' ? l.x : laid!.anchor === 'end' ? l.x - l.width : l.x - l.width / 2
        return { box, left, right: left + l.width, top: l.top, bottom: l.top + l.height }
      })
    })
    for (const line of lines) {
      expect(line.left).toBeGreaterThanOrEqual(0)
      expect(line.right).toBeLessThanOrEqual(400)
      expect(line.bottom).toBeLessThanOrEqual(500)
      const face = d.face
      if (face) {
        const over = line.left < face.x + face.w && line.right > face.x && line.top < face.y + face.h && line.bottom > face.y
        expect(over, `${name}: words on the face area`).toBe(false)
      }
      for (const other of lines.filter((o) => o.box > line.box)) {
        // Line boxes may touch by a unit or two: the letters don't reach the edges
        const meet = Math.min(line.bottom, other.bottom) - Math.max(line.top, other.top)
        const across = Math.min(line.right, other.right) - Math.max(line.left, other.left)
        expect(meet > 3 && across > 0, `${name}: boxes ${line.box} and ${other.box} overlap by ${meet}`).toBe(false)
      }
    }
  })
})
