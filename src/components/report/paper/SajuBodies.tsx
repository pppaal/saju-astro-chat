import type { ReactNode } from 'react'
import { FactList, type Fact } from '@/components/personal/FactList'
import { TermList } from '@/components/personal/TermList'
import type { SiteLocale } from '@/components/site/links'
import { Prose } from '@/components/site/Prose'
import { Meter } from '@/components/site/Article'
import { elementName, type Character, type Role } from '@/lib/report/facts/labels'
import { PILLAR_NAMES, type SajuFacts } from '@/lib/report/facts/sajuFacts'
import styles from './report.module.css'
import { REPORT_WORDS } from './words'

interface BodyProps {
  locale: SiteLocale
  saju: SajuFacts
}

/** The same thing twice says nothing new: every character, role and stage is explained once. */
const once = <T,>(items: readonly T[], keyOf: (item: T) => string): T[] => [
  ...new Map(items.map((item) => [keyOf(item), item])).values(),
]
const roles = (items: readonly (Role | null)[]) =>
  once(
    items.filter((item): item is Role => !!item && !!item.meaning),
    ({ name }) => name
  ).map(({ name, meaning }) => ({ key: name, term: name, text: meaning }))

const Sign = ({ children }: { children: ReactNode }) => (
  <span className={styles.sign} lang="zh-Hant">
    {children}
  </span>
)

const named = ({ sound, animal, elementKey }: Character, locale: SiteLocale) =>
  [sound, animal, elementKey && elementName(elementKey, locale)].filter(Boolean).join(', ')

/** The eight characters, two for each part of the birth time, and what each of them means. */
export function PillarsBody({ locale, saju }: BodyProps) {
  const w = REPORT_WORDS[locale].pillars
  const k = REPORT_WORDS[locale].kind
  const { pillars, you } = saju
  const characters = once(
    pillars.flatMap(({ top, bottom, hidden }): Character[] => [top, bottom, ...hidden]),
    ({ char }) => char
  )
  return (
    <>
      <p>{w.lead}</p>
      <ul className={styles.pillars}>
        {pillars.map(({ key, you: isYou, top, bottom, hidden, stage }) => (
          <li key={key} data-you={isYou || undefined}>
            <h4>
              {PILLAR_NAMES[key][locale]}
              {isYou && <span> {w.you}</span>}
            </h4>
            <div className={styles.pair}>
              <Sign>{top.char}</Sign>
              <Sign>{bottom.char}</Sign>
            </div>
            <div>
              <p className={styles.names}>
                {named(top, locale)}. {named(bottom, locale)}.
              </p>
              <p>
                {w.roles}:{' '}
                {[isYou ? w.you : top.role?.name, bottom.role?.name].filter(Boolean).join(', ')}
              </p>
              {hidden.length > 0 && (
                <p>
                  {w.hidden}:{' '}
                  {hidden
                    .map(({ char, sound, weight }) => `${char} ${sound} (${w.weights[weight]})`)
                    .join(', ')}
                </p>
              )}
              {stage && (
                <p>
                  {w.stage}: {stage.name}
                </p>
              )}
            </div>
          </li>
        ))}
      </ul>
      {!saju.hourKnown && <p>{w.noHour}</p>}
      <Prose>
        <h4>
          {w.you}: <Sign>{you.char}</Sign> {you.sound}
        </h4>
        <p>{you.text}</p>
        {you.careers.length > 0 && (
          <p>
            <strong>{k.careers}:</strong> {you.careers.join(', ')}
          </p>
        )}
        <h4>{w.characters}</h4>
      </Prose>
      <TermList
        items={characters.map((c) => ({
          key: c.char,
          term: (
            <>
              <Sign>{c.char}</Sign> {named(c, locale)}
            </>
          ),
          text: c.nature,
        }))}
      />
      <Prose>
        <h4>{w.rolesMean}</h4>
      </Prose>
      <TermList items={roles(pillars.flatMap(({ top, bottom }) => [top.role, bottom.role]))} />
      <Prose>
        <h4>{w.stagesMean}</h4>
      </Prose>
      <TermList items={roles(pillars.map(({ stage }) => stage))} />
    </>
  )
}

/** Old names for patterns between the characters. */
export function StarsBody({ locale, saju }: BodyProps) {
  const w = REPORT_WORDS[locale].stars
  return (
    <>
      <p>{w.lead}</p>
      {saju.stars.length ? (
        <TermList
          items={saju.stars.map(({ name, on, meaning }) => ({
            key: name,
            term: name,
            note: on,
            text: meaning,
          }))}
        />
      ) : (
        <p>{w.none}</p>
      )}
      <Prose>
        <h4>{w.ties}</h4>
        <p>{saju.interactions.length ? w.tiesLead : w.none}</p>
      </Prose>
      <TermList
        items={saju.interactions.map(({ name, pair, meaning }) => ({
          key: `${name} ${pair}`,
          term: name,
          note: pair && <Sign>{pair}</Sign>,
          text: meaning,
        }))}
      />
    </>
  )
}

/** How many of each element, and how much the person can carry. */
export function ElementsBody({ locale, saju }: BodyProps) {
  const w = REPORT_WORDS[locale].elements
  const { elements, strength, rooted, empty, climate, needs } = saju
  const most = Math.max(...elements.map(({ count }) => count), 4)
  const level = { strong: w.strong, weak: w.weak, balanced: w.balanced }[strength]
  const facts: Fact[] = [{ label: w.strength, value: level }]
  if (rooted !== null) facts.push({ label: w.roots, value: rooted ? w.rooted : w.unrooted })
  if (empty.length) {
    facts.push({
      label: w.empty,
      value: (
        <>
          <Sign>{empty.join(' ')}</Sign> {w.emptyNote}
        </>
      ),
    })
  }
  if (climate) {
    facts.push({
      label: w.season,
      value: `${climate.element} ${w.seasonNote(climate.rating)}${
        climate.rating >= 4 ? ` ${w.urgent}` : ''
      }`,
    })
  }
  if (needs.first) facts.push({ label: w.first, value: elementName(needs.first, locale) })
  if (needs.second) facts.push({ label: w.second, value: elementName(needs.second, locale) })
  if (needs.avoid.length) {
    facts.push({
      label: w.avoid,
      value: needs.avoid.map((key) => elementName(key, locale)).join(', '),
    })
  }
  return (
    <>
      <p>{w.lead}</p>
      <ul className={styles.elements}>
        {elements.map(({ key, name, count, nature, missing, needed, heavy }) => (
          <li key={key}>
            <p className={styles.count}>
              <b>
                {name} {count}
              </b>
              <Meter value={count} of={most} />
            </p>
            {(needed || heavy) && <p className={styles.names}>{needed ? w.needed : w.heavy}</p>}
            <p>{nature}</p>
            {missing && (
              <p>
                {w.missing}: {missing}
              </p>
            )}
          </li>
        ))}
      </ul>
      <FactList items={facts} />
    </>
  )
}

/** Three short portraits: by the day, by the whole chart, and up close with other people. */
export function KindBody({ locale, saju, isMinor }: BodyProps & { isMinor: boolean }) {
  const w = REPORT_WORDS[locale].kind
  const { dayType, structure, close } = saju
  const line = (label: string, value: string) =>
    value && (
      <p>
        <strong>{label}:</strong> {value}
      </p>
    )
  return (
    <Prose>
      {structure && (
        <>
          <h4>{w.chart}</h4>
          <p>
            <strong>{structure.tagline}</strong>
          </p>
          {structure.tentative && <p>{w.tentative}</p>}
          {line(w.personality, structure.personality)}
          {line(w.careers, structure.careers.join(', '))}
          {line(w.love, structure.love)}
          {line(w.advice, structure.advice)}
        </>
      )}
      {dayType && (
        <>
          <h4>{w.day}</h4>
          <p>{dayType.text}</p>
          {line(w.strength, dayType.strength)}
          {line(w.weakness, dayType.weakness)}
          {line(w.careers, dayType.career)}
          {line(w.love, dayType.love)}
        </>
      )}
      {isMinor && (
        <>
          <h4>{w.minor.talent.title}</h4>
          <p>{w.minor.talent.text}</p>
          <h4>{w.minor.connect.title}</h4>
          <p>{w.minor.connect.text}</p>
        </>
      )}
      {close && (
        <>
          <h4>{w.close}</h4>
          <p>
            <strong>{close.title}</strong> ({close.role})
          </p>
          <p>{close.meaning}</p>
          {line(w.advice, close.advice)}
        </>
      )}
    </Prose>
  )
}
