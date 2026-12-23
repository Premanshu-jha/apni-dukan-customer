/* Made-up pictures for the test page and the tests: flat shapes, no people, nobody's photo. */
export const SAMPLES = ['landscape', 'portrait', 'dark', 'tiny', 'blank'] as const
export type Sample = (typeof SAMPLES)[number]

export function samplePhoto(kind: Sample): string {
  const [w, h] = kind === 'portrait' ? [720, 1280] : kind === 'tiny' ? [96, 72] : [1200, 800]
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const pen = canvas.getContext('2d')!
  const box = (colour: string, x: number, y: number, bw: number, bh: number) => {
    pen.fillStyle = colour
    pen.fillRect(x * w, y * h, bw * w, bh * h)
  }
  box('#d9c7a3', 0, 0, 1, 1)
  if (kind !== 'blank') {
    box('#2f7a6d', 0, 0, 1, 0.16)
    box('#8a5a3c', 0, 0.72, 1, 0.28)
    box('#cfe6ef', 0.08, 0.24, 0.24, 0.4)
    box('#cfe6ef', 0.68, 0.24, 0.24, 0.4)
    box('#a8323c', 0.4, 0.5, 0.2, 0.3)
    // A round mark where a face would be, to see that no word lies on it
    pen.fillStyle = '#f2a65a'
    pen.beginPath()
    pen.arc(w / 2, h * 0.3, Math.min(w, h) * 0.12, 0, Math.PI * 2)
    pen.fill()
  }
  if (kind === 'dark') {
    pen.fillStyle = 'rgba(0, 8, 24, 0.6)'
    pen.fillRect(0, 0, w, h)
  }
  return canvas.toDataURL('image/png')
}
