import type { SiteLocale } from '@/components/site/links'
import type { SkyFacts } from '@/lib/report/facts/skyFacts'
import styles from './skyWheel.module.css'
import { REPORT_WORDS } from './words'

/** Two letters for each planet, in the wheel and in front of its name in the list below it. */
const SHORT: Record<string, Record<SiteLocale, string>> = {
  Sun: { en: 'Su', ko: '태' },
  Moon: { en: 'Mo', ko: '달' },
  Mercury: { en: 'Me', ko: '수' },
  Venus: { en: 'Ve', ko: '금' },
  Mars: { en: 'Ma', ko: '화' },
  Jupiter: { en: 'Ju', ko: '목' },
  Saturn: { en: 'Sa', ko: '토' },
  Uranus: { en: 'Ur', ko: '천' },
  Neptune: { en: 'Ne', ko: '해' },
  Pluto: { en: 'Pl', ko: '명' },
  'True Node': { en: 'No', ko: '노' },
  'Mean Node': { en: 'No', ko: '노' },
}

const SIGNS: Record<SiteLocale, readonly string[]> = {
  en: ['Ari', 'Tau', 'Gem', 'Can', 'Leo', 'Vir', 'Lib', 'Sco', 'Sag', 'Cap', 'Aqu', 'Pis'],
  ko: [
    '양',
    '황소',
    '쌍둥이',
    '게',
    '사자',
    '처녀',
    '천칭',
    '전갈',
    '사수',
    '염소',
    '물병',
    '물고기',
  ],
}

export const planetShort = (key: string, locale: SiteLocale): string => SHORT[key]?.[locale] ?? ''

const SIZE = 400
const MIDDLE = SIZE / 2
const OUTER = 191
const RING = 149
const NAMES = 122
const INNER = 95
/** So many degrees keep two names apart. */
const APART = 14.5

const point = (r: number, degrees: number): [number, number] => {
  const rad = (degrees * Math.PI) / 180
  // Rounded, so that the server and the browser write the same number.
  return [
    Number((MIDDLE + r * Math.cos(rad)).toFixed(1)),
    Number((MIDDLE - r * Math.sin(rad)).toFixed(1)),
  ]
}

/** Moves names that would lie on top of each other apart, each as little as it needs. */
export function spread(places: readonly number[], apart: number): number[] {
  const order = places.map((at, i) => ({ at, i })).sort((a, b) => a.at - b.at)
  const now = order.map(({ at }) => at)
  for (let round = 0; round < 200; round++) {
    let moved = false
    for (let k = 0; k < now.length; k++) {
      const next = (k + 1) % now.length
      const gap = now[next] + (next === 0 ? 360 : 0) - now[k]
      if (now.length < 2 || gap >= apart - 0.01) continue
      const push = (apart - gap) / 2
      now[k] -= push
      now[next] += push
      moved = true
    }
    if (!moved) break
  }
  const result: number[] = []
  order.forEach(({ i }, k) => {
    result[i] = now[k]
  })
  return result
}

/** The sky at birth, drawn with a pen: the 12 signs outside, the planets, and lines between them. */
export function SkyWheel({ locale, wheel }: { locale: SiteLocale; wheel: SkyFacts['wheel'] }) {
  const { rising, top, planets, lines } = wheel
  // The rising sign stands at the left, as in every birth chart. Without it, Aries does.
  const angle = (at: number) => 180 + at - (rising ?? 0)
  const names = spread(
    planets.map(({ at }) => at),
    APART
  )
  const at = new Map(planets.map((planet) => [planet.key, planet.at]))
  return (
    <svg
      viewBox={`0 0 ${SIZE} ${SIZE}`}
      role="img"
      aria-label={REPORT_WORDS[locale].sky.wheel}
      className={styles.wheel}
    >
      <circle cx={MIDDLE} cy={MIDDLE} r={OUTER} className={styles.ring} />
      <circle cx={MIDDLE} cy={MIDDLE} r={RING} className={styles.ring} />
      <circle cx={MIDDLE} cy={MIDDLE} r={INNER} className={styles.hair} />
      {SIGNS[locale].map((sign, i) => {
        const [x1, y1] = point(RING, angle(i * 30))
        const [x2, y2] = point(OUTER, angle(i * 30))
        const [x, y] = point((RING + OUTER) / 2, angle(i * 30 + 15))
        return (
          <g key={sign}>
            <line x1={x1} y1={y1} x2={x2} y2={y2} className={styles.hair} />
            <text x={x} y={y} className={styles.sign}>
              {sign}
            </text>
          </g>
        )
      })}
      {lines.map(({ from, to, kind }) => {
        const [x1, y1] = point(INNER, angle(at.get(from) ?? 0))
        const [x2, y2] = point(INNER, angle(at.get(to) ?? 0))
        return (
          <line
            key={`${from} ${to} ${kind}`}
            x1={x1}
            y1={y1}
            x2={x2}
            y2={y2}
            className={styles[kind]}
          />
        )
      })}
      {planets.map(({ key, at: place }, i) => {
        const [x1, y1] = point(INNER, angle(place))
        const [x2, y2] = point(NAMES - 15, angle(names[i]))
        const [x, y] = point(NAMES, angle(names[i]))
        return (
          <g key={key}>
            <line x1={x1} y1={y1} x2={x2} y2={y2} className={styles.hair} />
            <circle cx={x1} cy={y1} r="3.5" className={styles.dot} />
            <circle cx={x} cy={y} r="15" className={styles.planet} />
            <text x={x} y={y} className={styles.name}>
              {planetShort(key, locale)}
            </text>
          </g>
        )
      })}
      {/* Where the first impression and the public face stand, on the outer line. */}
      {[top, rising].map((edge, i) => {
        if (edge === null) return null
        const [x, y] = point(OUTER, angle(edge))
        return <circle key={i} cx={x} cy={y} r="7.5" className={i ? styles.rising : styles.top} />
      })}
    </svg>
  )
}
