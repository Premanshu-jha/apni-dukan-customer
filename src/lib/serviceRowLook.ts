/**
 * A service's row that can be ticked: plain; picked (brand edge of 2 px and a light blue fill; the padding gives
 * up the second pixel, so nothing moves); or off, when no more can be picked (its picture and words are quiet too, ServiceRow's `quiet`).
 */
export function serviceRowLook(on: boolean, off = false): string {
  if (on) return 'cursor-pointer border-2 border-brand bg-brand/20 px-[11px] py-[9px]'
  return `border border-line px-3 py-2.5 ${off ? 'cursor-not-allowed bg-bg' : 'cursor-pointer bg-surface'}`
}
