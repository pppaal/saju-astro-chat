import { Facts } from '@/components/site/Article'
import type { SiteLocale } from '@/components/site/links'
import { NameList } from '@/components/site/NameList'
import { NextStep } from '@/components/site/NextStep'
import { ReadList } from '@/components/site/ReadList'
import { Section } from '@/components/site/Section'
import { SitePage } from '@/components/site/SitePage'
import { TextLink } from '@/components/site/TextLink'
import { ANIMAL_NAMES } from '@/lib/zodiacYear/animals'
import { dayText, listText, timeText } from '@/lib/zodiacYear/format'
import { SHEET_PATH, TABLE_PATH, animalPath } from '@/lib/zodiacYear/paths'
import {
  YEAR_ANIMALS,
  type Localized,
  type SourceLink,
  type YearAnimal,
  type ZodiacYearHubFacts,
  type ZodiacYearHubPage,
} from '@/lib/zodiacYear/types'
import { HUB, type HubShared } from '@/lib/zodiacYear/words/hubShared'
import { SHARED, SOURCES } from '@/lib/zodiacYear/words/shared'
import { SHEET } from '@/lib/zodiacYear/words/sheet'
import type { ShownYear } from '@/lib/zodiacYear/yearFor'
import { BirthdayCheck } from './BirthdayCheck'
import { Leaves } from './Leaves'
import styles from './zodiacYear.module.css'

const CITIES = [
  'newYork',
  'chicago',
  'denver',
  'losAngeles',
  'honolulu',
  'beijing',
  'seoul',
] as const satisfies readonly (keyof HubShared['cities'])[]

/** /korean-zodiac: when the year starts, which animal you are, and the way to the twelve pages. */
export function ZodiacYearHub({
  page: { meta, facts, words, lines, checked },
  shown: { year, over },
  locale,
}: {
  page: ZodiacYearHubPage
  shown: ShownYear
  locale: SiteLocale
}) {
  const w = HUB[locale]
  const shared = SHARED[locale]
  const { startsSaju, endsSaju, china, korea, animal: yearAnimal } = facts.year
  const say = (texts: readonly Localized[]) =>
    texts.map((one) => <p key={one.en.slice(0, 40)}>{one[locale]}</p>)

  return (
    <SitePage
      locale={locale}
      title={meta.h1[locale]}
      lead={words.lead[locale]}
      art={yearAnimal}
      intro={
        <>
          <Leaves
            locale={locale}
            leaves={[
              { day: startsSaju.newYork.day, note: w.leaves.saju },
              { day: china.first, note: w.leaves.china },
              { day: korea.first, note: w.leaves.korea },
            ]}
          />
          {over && (
            <p>
              <strong>
                {shared.ended(
                  year,
                  yearAnimal,
                  dayText(endsSaju.newYork.day, locale, { year: true })
                )}
              </strong>
            </p>
          )}
          <p>{shared.sameAnimals}</p>
          <Facts items={[shared.checked(dayText(checked, locale, { short: true, year: true }))]} />
        </>
      }
    >
      <BirthdayCheck
        borders={facts.borders}
        lines={
          Object.fromEntries(YEAR_ANIMALS.map((one) => [one, lines[one][locale]])) as Record<
            YearAnimal,
            string
          >
        }
        pageYear={year}
        locale={locale}
      />

      <Section id="animals" title={w.animals} lead={words.animals[locale]}>
        <ReadList
          items={facts.animals.map(({ animal, birthYears }) => ({
            href: animalPath(animal),
            title: ANIMAL_NAMES[animal][locale],
            facts: birthYears.join(', '),
            text: lines[animal][locale],
            art: animal,
          }))}
        />
        <Facts
          items={[
            <TextLink key="table" href={TABLE_PATH}>
              {shared.table}
            </TextLink>,
          ]}
        />
      </Section>

      <Section id="starts" title={w.starts.title} lead={words.starts[locale]}>
        <SmallTable
          columns={w.starts.columns}
          rows={CITIES.map((city) => [
            w.cities[city],
            dayText(startsSaju[city].day, locale, { short: true, weekday: true }),
            timeText(startsSaju[city], locale),
          ])}
        />
        <Facts items={[w.starts.note]} />
      </Section>

      <Section id="january" title={w.january}>
        {say(words.january)}
      </Section>

      <Section id="korea" title={w.korea(year)}>
        {say(words.korea)}
        <SmallTable
          columns={w.split}
          rows={facts.splitYears.map((split) => [
            String(split.year),
            dayText(split.china, locale),
            dayText(split.korea, locale),
          ])}
        />
        <Facts
          items={[
            <TextLink key="sheet" href={SHEET_PATH}>
              {SHEET[locale].link}
            </TextLink>,
          ]}
        />
      </Section>

      <Section id="digits" title={w.digits.title} lead={words.digits.lead[locale]}>
        <ul className={styles.digits}>
          {words.digits.lines.map((line, digit) => (
            <li key={line.en}>
              <b>{digit}</b>
              <p>{line[locale]}</p>
            </li>
          ))}
        </ul>
        <Facts items={[w.digits.note]} />
      </Section>

      <Section id="samjae" title={w.samjae.title} lead={w.samjae.text}>
        <SmallTable
          columns={w.samjae.columns}
          rows={samjaeGroups(facts).map(({ animals, years }) => [
            listText(
              animals.map((one) => ANIMAL_NAMES[one][locale]),
              locale
            ),
            w.samjae.years(years[0], years[2]),
          ])}
        />
        <Facts items={[w.samjae.note]} />
      </Section>

      <Section id="seollal" title={w.seollal}>
        {say(words.seollal)}
      </Section>

      <Section id="goat-sheep" title={w.goatSheep.title}>
        <p>{w.goatSheep.text}</p>
      </Section>

      <Section id="how" title={w.how.title}>
        <p>{w.how.months}</p>
        <p>{w.how.days}</p>
        <p>{w.how.limits}</p>
      </Section>

      <Section id="sources" title={w.sources.title}>
        <p>{w.sources.text(dayText(checked, locale, { year: true }))}</p>
        <Facts
          items={Object.values<SourceLink>(SOURCES).map(({ href, label }) => (
            <TextLink key={href} href={href}>
              {label[locale]}
            </TextLink>
          ))}
        />
      </Section>

      <NextStep topic="year" locale={locale} wide />

      <Section title={w.more.title}>
        <NameList
          items={[
            { href: '/fortune', label: w.more.today, note: w.more.todayNote },
            { href: '/compatibility/zodiac', label: w.more.pairs, note: w.more.pairsNote },
            {
              href: '/blog/what-is-saju-four-pillars-destiny',
              label: w.more.saju,
              note: w.more.sajuNote,
            },
            { href: '/calendar', label: w.more.calendar, note: w.more.calendarNote },
          ]}
        />
      </Section>
    </SitePage>
  )
}

/** The first column names the row. */
function SmallTable({
  columns,
  rows,
}: {
  columns: readonly string[]
  rows: readonly (readonly string[])[]
}) {
  return (
    <table className={styles.table}>
      <thead>
        <tr>
          {columns.map((title) => (
            <th key={title} scope="col">
              {title}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map(([name, ...cells]) => (
          <tr key={name}>
            <th scope="row">{name}</th>
            {cells.map((cell, i) => (
              <td key={columns[i + 1]}>{cell}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  )
}

/** Three animals share their samjae: four groups, the next one first. */
function samjaeGroups({ animals }: ZodiacYearHubFacts) {
  const groups = new Map<number, { years: number[]; animals: YearAnimal[] }>()
  for (const { animal, samjae } of animals) {
    const group = groups.get(samjae.years[0]) ?? { years: samjae.years, animals: [] }
    group.animals.push(animal)
    groups.set(samjae.years[0], group)
  }
  return [...groups.values()].sort((a, b) => a.years[0] - b.years[0])
}
