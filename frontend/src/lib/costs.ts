/**
 * Cost colours derived from whatever cost tiers the set has.
 *
 * The first stops keep the familiar 1→5 reading (grey, green, blue, purple,
 * gold) and extra tiers continue into rose and red. A set with more tiers
 * than stops interpolates along the same ramp, so any count works.
 */
const STOPS: [number, number, number][] = [
  // [lightness %, chroma, hue] in OKLCH
  [62, 0.01, 260], // grey
  [62, 0.15, 150], // green
  [58, 0.16, 255], // blue
  [58, 0.19, 305], // purple
  [74, 0.15, 85], // gold
  [62, 0.2, 15], // rose
  [55, 0.21, 30], // red
]

function lerp(a: number, b: number, t: number) { return a + (b - a) * t }

export function costColor(cost: number, costs: number[]): string {
  const sorted = [...new Set(costs)].sort((a, b) => a - b)
  let i = sorted.indexOf(cost)
  if (i < 0) i = sorted.filter((c) => c < cost).length // unknown cost: slot by rank
  const n = Math.max(sorted.length, i + 1)
  if (n <= STOPS.length) {
    const [l, c, h] = STOPS[Math.min(i, STOPS.length - 1)]
    return `oklch(${l}% ${c} ${h})`
  }
  const pos = (i / (n - 1)) * (STOPS.length - 1)
  const lo = Math.floor(pos)
  const hi = Math.min(lo + 1, STOPS.length - 1)
  const t = pos - lo
  const [l1, c1, h1] = STOPS[lo]
  const [l2, c2, h2] = STOPS[hi]
  return `oklch(${lerp(l1, l2, t)}% ${lerp(c1, c2, t)} ${lerp(h1, h2, t)})`
}
