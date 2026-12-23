/* Colours, a path and fixed scatterings the drawings share */
export const ORANGE: [string, string, string] = ['#e36a00', '#f58a07', '#ffb14a']
export const YELLOW: [string, string, string] = ['#e8a300', '#fbbf24', '#ffe08a']
export const CONFETTI = Array.from({ length: 46 }, (_, i) => {
  const a = Math.sin(i * 12.9898) * 43758.5453, b = Math.sin(i * 78.233) * 12543.123
  return { x: (a - Math.floor(a)) * 400, y: (b - Math.floor(b)) * 500, r: (i * 47) % 180, c: ['#ffbe7b', '#6fb2ff', '#3ddc97', '#ff9ab8', '#fbbf24'][i % 5], k: i % 3 }
})
export const ARCH = 'M62 372V178C62 158 74 146 90 142 90 118 108 102 130 101 134 76 158 60 178 62 186 48 194 41 200 34 206 41 214 48 222 62 242 60 266 76 270 101 292 102 310 118 310 142 326 146 338 158 338 178V372Z'
