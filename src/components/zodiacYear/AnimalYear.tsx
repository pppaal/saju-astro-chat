import { Article, Facts } from '@/components/site/Article'
import type { SiteLocale } from '@/components/site/links'
import { NameList } from '@/components/site/NameList'
import { NextStep } from '@/components/site/NextStep'
import { Prose } from '@/components/site/Prose'
import { Section } from '@/components/site/Section'
import { SitePage } from '@/components/site/SitePage'
import { TextLink } from '@/components/site/TextLink'
import { dayText, listText, monthText } from '@/lib/zodiacYear/format'
import { hubName } from '@/lib/zodiacYear/page'
import { HUB_PATH } from '@/lib/zodiacYear/paths'
import type { AnimalYearPage } from '@/lib/zodiacYear/types'
import { SHARED, SOURCES } from '@/lib/zodiacYear/words/shared'
import type { ShownYear } from '@/lib/zodiacYear/yearFor'
import { BirthYears } from './BirthYears'
import { Glance } from './Glance'
import { Leaves } from './Leaves'
import { marksOf } from './marks'
import { Months } from './Months'

/** The page of one animal in one year. Everything stands in the first answer of the server, nothing needs a script. */
export function AnimalYear({
  page: { meta, facts, words, links, checked },
  shown: { year, over },
  locale,
}: {
  page: AnimalYearPage
  shown: ShownYear
  locale: SiteLocale
}) {
  const w = SHARED[locale]
  const { animal, months, daysToUse, dayToGoEasy, birthYears, samjae, border } = facts
  const { animal: yearAnimal, endsSaju } = facts.year
  const marks = marksOf(facts)
  const monthName = (place: number) => monthText(months[place].starts.newYork.day, locale, year)
  const checkedOn = dayText(checked, locale, { year: true })
  const table = (
    <TextLink key="table" href={links.table}>
      {w.table}
    </TextLink>
  )

  return (
    <SitePage
      locale={locale}
      title={meta.h1[locale]}
      lead={words.answer[locale]}
      art={animal}
      intro={
        <>
          <Glance
            months={months}
            marks={marks}
            locale={locale}
            best={listText(marks.best.map(monthName), locale)}
            easy={monthName(marks.easy)}
          />
          <Facts
            items={[
              <TextLink key="hub" href={HUB_PATH}>
                {hubName(year)[locale]}
              </TextLink>,
              w.checked(dayText(checked, locale, { short: true, year: true })),
            ]}
          />
        </>
      }
    >
      <Article
        next={
          <NextStep
            topic="calendar"
            locale={locale}
            text={w.calendar}
            also={{ href: links.table, label: w.table }}
          />
        }
        more={
          <>
            <Section title={w.parts.more(animal)}>
              <NameList
                items={[
                  { href: links.today, label: w.today(animal) },
                  ...links.pairs.map(({ href, animal: other, tone }) => ({
                    href,
                    label: w.pair(animal, other),
                    note: w.tones[tone],
                  })),
                ]}
              />
            </Section>
            <Section id="sources" title={w.parts.sources}>
              <p>{w.sources(checkedOn)}</p>
              <Facts
                items={[SOURCES.lunarNewYear, SOURCES.samjae].map(({ href, label }) => (
                  <TextLink key={href} href={href}>
                    {label[locale]}
                  </TextLink>
                ))}
              />
            </Section>
          </>
        }
      >
        <Prose>
          {over && (
            <p>
              <strong>
                {w.ended(year, yearAnimal, dayText(endsSaju.newYork.day, locale, { year: true }))}
              </strong>
            </p>
          )}
          <p>
            {w.sameAnimals} <TextLink href={`${HUB_PATH}#starts`}>{w.whenItStarts}</TextLink>
          </p>
        </Prose>

        <Section id="the-year" title={w.parts.theYear(animal, year, animal === yearAnimal)}>
          <p>{words.meeting[0][locale]}</p>
          <p>{words.meeting[1][locale]}</p>
          <Facts items={[table]} />
        </Section>

        <Section id="months" title={w.parts.months(animal)}>
          <p>{words.months[locale]}</p>
          <Months
            months={months}
            marks={marks}
            notes={words.monthNotes}
            locale={locale}
            year={year}
          />
          <Facts items={[w.monthNote]} />
          {months.some(({ kind }) => kind === 'feeds-you') && <Facts items={[w.feeds]} />}
        </Section>

        <Section id="days" title={w.parts.days}>
          <Leaves
            locale={locale}
            leaves={[
              ...daysToUse.map(({ day, dayAnimal }) => ({ day, note: w.dayOf(dayAnimal) })),
              { day: dayToGoEasy.day, note: w.easy, easy: true },
            ]}
          />
          <p>{words.days[locale]}</p>
          <Facts
            items={[
              <TextLink key="how" href={`${HUB_PATH}#how`}>
                {w.howWePick}
              </TextLink>,
            ]}
          />
        </Section>

        <Section id="birthdays" title={w.parts.birthdays(animal)}>
          <p>{w.twoCalendars(animal, birthYears[0].before)}</p>
          <BirthYears birthYears={birthYears} locale={locale} />
          <p>
            <strong>{w.bornOn(dayText(border.day, locale, { year: true }))}</strong>{' '}
            {words.border[locale]}
          </p>
          {/* Here people look for their family. */}
          <Facts items={[table]} />
        </Section>

        <Section id="story" title={words.story.title[locale]}>
          <p>{words.story.text[locale]}</p>
          {words.story.source && (
            <Facts
              items={[
                <TextLink key="source" href={words.story.source.href}>
                  {words.story.source.label[locale]}
                </TextLink>,
              ]}
            />
          )}
        </Section>

        <Section id="samjae" title={w.parts.samjae(samjae)}>
          <p>{w.samjae(samjae, year)}</p>
        </Section>

        <Section id="limits" title={w.parts.limits}>
          <p>{w.limits(animal)}</p>
        </Section>
      </Article>
    </SitePage>
  )
}
