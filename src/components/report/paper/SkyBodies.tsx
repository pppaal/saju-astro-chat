import { TermList, type Term } from '@/components/personal/TermList'
import type { SiteLocale } from '@/components/site/links'
import { Prose } from '@/components/site/Prose'
import type { Body, SkyFacts } from '@/lib/report/facts/skyFacts'
import styles from './report.module.css'
import { planetShort, SkyWheel } from './SkyWheel'
import { REPORT_WORDS } from './words'

interface BodyProps {
  locale: SiteLocale
  sky: SkyFacts
}

/** The six that people know: how others see you, and the five you can feel from day to day. */
const NEAR = ['Sun', 'Moon', 'Mercury', 'Venus', 'Mars']

function bodyTerm(body: Body, locale: SiteLocale): Term {
  const w = REPORT_WORDS[locale].sky
  const { key, name, about, sign, degree, house, backwards, read, meaning } = body
  const short = planetShort(key, locale)
  const place = [
    [sign, degree].filter(Boolean).join(' '),
    house > 0 && w.house(house),
    backwards && w.backwards,
  ].filter(Boolean)
  return {
    key,
    term: (
      <>
        {short && (
          <span className={styles.badge} aria-hidden="true">
            {short}
          </span>
        )}
        {name}
      </>
    ),
    note: [about, ...place].filter(Boolean).join(' · '),
    text: (
      <>
        {read || w.noRising} {meaning}
      </>
    ),
  }
}

/** The wheel, how others see you and the planets you can feel from day to day. */
export function SkyBody({ locale, sky }: BodyProps) {
  const w = REPORT_WORDS[locale].sky
  const near = sky.bodies.filter(({ key }) => NEAR.includes(key))
  return (
    <>
      <p>{w.lead}</p>
      <SkyWheel locale={locale} wheel={sky.wheel} />
      {sky.wheel.rising !== null && (
        <p className={styles.legend}>
          <span data-mark="rising">{sky.first.name}</span>
          <span data-mark="top">{sky.top.name}</span>
        </p>
      )}
      <TermList items={[sky.first, sky.top, ...near].map((body) => bodyTerm(body, locale))} />
      {near.some(({ backwards }) => backwards) && <p>{w.backwardsNote}</p>}
    </>
  )
}

/** The planets that stay in one sign for a year or longer, and the points astrologers add. */
export function OthersBody({ locale, sky }: BodyProps) {
  const w = REPORT_WORDS[locale].sky
  const others = sky.bodies.filter(({ key }) => !NEAR.includes(key))
  return (
    <>
      <TermList items={others.map((body) => bodyTerm(body, locale))} />
      {others.some(({ backwards }) => backwards) && <p>{w.backwardsNote}</p>}
    </>
  )
}

/** The 12 houses with what stands in them. */
export function AreasBody({ locale, sky }: BodyProps) {
  const w = REPORT_WORDS[locale].sky
  return (
    <>
      <p>{w.areasLead}</p>
      {!sky.placesKnown && <p>{w.unknown}</p>}
      <TermList
        items={sky.houses.map(({ number, about, sign, planets }) => ({
          key: String(number),
          term: `${number}. ${about}`,
          note: sky.placesKnown
            ? [sign, planets.length ? planets.join(', ') : w.quiet].filter(Boolean).join(' · ')
            : undefined,
          // A list of words with no second line is no list: without a birth time the name stands there.
          text: sky.placesKnown ? undefined : w.house(number),
        }))}
      />
    </>
  )
}

/** Which planets help each other and which don't, then how much at home each of them is. */
export function AspectsBody({ locale, sky }: BodyProps) {
  const w = REPORT_WORDS[locale].aspects
  return (
    <>
      <p>{w.lead}</p>
      <TermList
        items={sky.aspects.map(({ key, meaning, pairs }) => ({
          key,
          term: w.groups[key],
          note: meaning,
          text: (
            <ul className={styles.pairs}>
              {pairs.map(({ a, b, orb }) => (
                <li key={`${a} ${b}`}>
                  {a} + {b} <span>{orb}</span>
                </li>
              ))}
            </ul>
          ),
        }))}
      />
      <Prose>
        <h4>{w.conditions}</h4>
        {!sky.conditions.length && <p>{w.neutral}</p>}
      </Prose>
      <TermList
        items={sky.conditions.map(({ planet, sign, tier, meaning }) => ({
          key: `${planet} ${tier}`,
          term: `${planet}, ${sign}`,
          note: w.tiers[tier] ?? tier,
          text: meaning,
        }))}
      />
    </>
  )
}
