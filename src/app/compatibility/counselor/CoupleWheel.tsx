import { planetShort, spread } from '@/components/report/paper/SkyWheel'
import wheel from '@/components/report/paper/skyWheel.module.css'
import type { SiteLocale } from '@/components/site/links'
import { eitherSign, signsAroundNoon } from '@/lib/astrology/unknownTimeSign'
import type { SynAspectView } from '@/lib/compatibility/synastryView'
import { signName } from '@/lib/report/facts/labels'
import styles from './coupleChart.module.css'
import { COUPLE_CHART_WORDS, pointName } from './coupleChartWords'

interface Planet {
  name: string
  longitude: number
  /** Degrees in a day. Without a birth time it tells which two signs are possible. */
  speed?: number
}

export interface Sky {
  planets?: Planet[]
  ascendant?: { longitude?: number }
}

interface CoupleWheelProps {
  astroA?: Sky
  astroB?: Sky
  nameA: string
  nameB: string
  timeUnknownA?: boolean
  timeUnknownB?: boolean
  /** Without the city the rising sign would be made up, as it would be without the time. */
  cityUnknownA?: boolean
  cityUnknownB?: boolean
  aspects?: readonly Pick<SynAspectView, 'aKey' | 'bKey' | 'tone'>[]
  locale: SiteLocale
}

const SIGNS = [
  'Aries',
  'Taurus',
  'Gemini',
  'Cancer',
  'Leo',
  'Virgo',
  'Libra',
  'Scorpio',
  'Sagittarius',
  'Capricorn',
  'Aquarius',
  'Pisces',
]
const NODE = 'True Node'
/** The engine has several names for the same point. */
const keyOf = (name: string) => (/^(Mean |North |True )?Node$/.test(name) ? NODE : name)
const ORDER = [
  'Sun',
  'Moon',
  'Mercury',
  'Venus',
  'Mars',
  'Jupiter',
  'Saturn',
  'Uranus',
  'Neptune',
  'Pluto',
  NODE,
]

const MIDDLE = 200
const OUTER = 191
const RING = 155
/** Between the two people: the second one stands outside this line, the first one inside. */
const BETWEEN = 112
const INNER = 69
const MARK = 14

const turn = (degrees: number) => ((degrees % 360) + 360) % 360

const point = (r: number, degrees: number): [number, number] => {
  const rad = (degrees * Math.PI) / 180
  // Rounded, so that the server and the browser write the same number.
  return [
    Number((MIDDLE + r * Math.cos(rad)).toFixed(1)),
    Number((MIDDLE - r * Math.sin(rad)).toFixed(1)),
  ]
}

function planetsOf(sky: Sky | undefined): Map<string, Planet> {
  const planets = new Map<string, Planet>()
  for (const planet of Array.isArray(sky?.planets) ? sky.planets : []) {
    const key = keyOf(planet.name)
    if (!ORDER.includes(key) || !Number.isFinite(planet.longitude) || planets.has(key)) continue
    planets.set(key, planet)
  }
  return planets
}

/** Two birth skies on one wheel, one person inside and one outside, and below it the same in words. */
export function CoupleWheel({
  astroA,
  astroB,
  nameA,
  nameB,
  timeUnknownA = false,
  timeUnknownB = false,
  cityUnknownA = false,
  cityUnknownB = false,
  aspects = [],
  locale,
}: CoupleWheelProps) {
  const words = COUPLE_CHART_WORDS[locale].wheel
  const risingOf = (sky: Sky | undefined, unknown: boolean) => {
    const at = sky?.ascendant?.longitude
    return !unknown && typeof at === 'number' && Number.isFinite(at) ? at : null
  }
  const people = [
    {
      who: 'a' as const,
      name: nameA,
      planets: planetsOf(astroA),
      noTime: timeUnknownA,
      rising: risingOf(astroA, timeUnknownA || cityUnknownA),
      dots: BETWEEN,
      names: (BETWEEN + INNER) / 2 - 2,
    },
    {
      who: 'b' as const,
      name: nameB,
      planets: planetsOf(astroB),
      noTime: timeUnknownB,
      rising: risingOf(astroB, timeUnknownB || cityUnknownB),
      dots: RING,
      names: (RING + BETWEEN) / 2 - 2,
    },
  ]
  const [a, b] = people
  if (a.planets.size === 0 && b.planets.size === 0) return <p>{words.none}</p>

  // The first person's rising sign stands at the left, as in every birth chart. Without it, Aries does.
  const angle = (at: number) => 180 + at - (a.rising ?? 0)
  const signOf = ({ longitude, speed }: Planet, noTime: boolean) => {
    const both = noTime ? signsAroundNoon(longitude, speed) : null
    if (both) return eitherSign(both.from, both.to, locale)
    const at = turn(longitude)
    return `${signName(SIGNS[Math.floor(at / 30)], locale)} ${Math.floor(at % 30)}°`
  }

  return (
    <>
      <svg
        viewBox="0 0 400 400"
        role="img"
        aria-label={words.title(nameA, nameB)}
        className={`${wheel.wheel} ${styles.wheel}`}
      >
        {[OUTER, RING].map((r) => (
          <circle key={r} cx={MIDDLE} cy={MIDDLE} r={r} className={wheel.ring} />
        ))}
        {[BETWEEN, INNER].map((r) => (
          <circle key={r} cx={MIDDLE} cy={MIDDLE} r={r} className={wheel.hair} />
        ))}
        {SIGNS.map((sign, i) => {
          const [x1, y1] = point(RING, angle(i * 30))
          const [x2, y2] = point(OUTER, angle(i * 30))
          const [x, y] = point((RING + OUTER) / 2, angle(i * 30 + 15))
          return (
            <g key={sign}>
              <line x1={x1} y1={y1} x2={x2} y2={y2} className={wheel.hair} />
              <text x={x} y={y} className={wheel.sign}>
                {locale === 'ko' ? signName(sign, locale).replace('자리', '') : sign.slice(0, 3)}
              </text>
            </g>
          )
        })}
        {/* Who touches whom: across the middle, from the first person's planet to the second one's. */}
        {aspects.map(({ aKey, bKey, tone }) => {
          const from = a.planets.get(keyOf(aKey ?? ''))
          const to = b.planets.get(keyOf(bKey ?? ''))
          if (!from || !to || tone === 'neutral') return null
          const [x1, y1] = point(INNER, angle(from.longitude))
          const [x2, y2] = point(INNER, angle(to.longitude))
          return (
            <line
              key={`${aKey} ${bKey}`}
              x1={x1}
              y1={y1}
              x2={x2}
              y2={y2}
              className={tone === 'tension' ? wheel.hard : wheel.soft}
            />
          )
        })}
        {people.map(({ who, planets, dots, names }) => {
          const list = [...planets]
          // The closer to the middle, the more degrees two names need to keep apart.
          const apart = (((MARK * 2 + 1) / names) * 180) / Math.PI
          const places = spread(
            list.map(([, { longitude }]) => turn(longitude)),
            Math.min(apart, 360 / Math.max(list.length, 1))
          )
          return (
            <g key={who} data-who={who}>
              {list.map(([key, { longitude }], i) => {
                const [x1, y1] = point(dots, angle(longitude))
                const [x, y] = point(names, angle(places[i]))
                return (
                  <g key={key}>
                    <line x1={x1} y1={y1} x2={x} y2={y} className={wheel.hair} />
                    <circle cx={x1} cy={y1} r="3.5" className={wheel.dot} />
                    <circle cx={x} cy={y} r={MARK} className={wheel.planet} />
                    <text x={x} y={y} className={wheel.name}>
                      {planetShort(key, locale)}
                    </text>
                  </g>
                )
              })}
            </g>
          )
        })}
        {people.map(({ who, rising }) => {
          if (rising === null) return null
          const [x, y] = point(OUTER, angle(rising))
          return <circle key={who} data-who={who} cx={x} cy={y} r="7.5" className={styles.rising} />
        })}
      </svg>
      <ul className={styles.legend}>
        <li data-who="a">{words.inside(nameA)}</li>
        <li data-who="b">{words.outside(nameB)}</li>
      </ul>
      {people.some(({ rising }) => rising !== null) && (
        <p className={styles.note}>{words.rising}</p>
      )}
      <table className={styles.places}>
        <caption>{words.places}</caption>
        <thead>
          <tr>
            <td />
            {people.map(({ who, name }) => (
              <th key={who} scope="col" data-who={who}>
                {name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {ORDER.filter((key) => a.planets.has(key) || b.planets.has(key)).map((key) => (
            <tr key={key}>
              <th scope="row">
                <span aria-hidden="true">{planetShort(key, locale)}</span> {pointName(key, locale)}
              </th>
              {people.map(({ who, planets, noTime }) => {
                const planet = planets.get(key)
                return <td key={who}>{planet ? signOf(planet, noTime) : ''}</td>
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </>
  )
}
