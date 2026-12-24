let zoom: number | undefined

/**
 * How much bigger than asked this phone draws the letters inside a drawing: the Android app's web view enlarges them
 * with the phone's text size, which would push a card's words out of their places. The card asks for letters that much
 * smaller, so they come out at the designed size. Words outside the drawing (the AI band) still grow.
 */
export function textZoom(): number {
  if (zoom !== undefined) return zoom
  if (typeof document === 'undefined' || !document.body) return 1
  const ns = 'http://www.w3.org/2000/svg'
  const svg = document.createElementNS(ns, 'svg')
  svg.setAttribute('aria-hidden', 'true')
  svg.style.cssText = 'position:absolute;visibility:hidden;width:400px;height:40px'
  const text = document.createElementNS(ns, 'text')
  text.style.cssText = 'font:400 16px sans-serif;letter-spacing:0'
  text.textContent = 'Clozest 0123456789'
  svg.append(text)
  document.body.append(svg)
  const drawn = (text as SVGTextElement).getComputedTextLength?.() ?? 0
  svg.remove()
  const pen = navigator.userAgent.includes('jsdom') ? null : document.createElement('canvas').getContext('2d')
  if (!pen || drawn <= 0) return 1
  pen.font = '400 16px sans-serif'
  const ratio = drawn / pen.measureText(text.textContent).width
  zoom = ratio > 1.08 && ratio < 4 ? ratio : 1
  return zoom
}
