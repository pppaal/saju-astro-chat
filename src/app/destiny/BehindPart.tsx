import { FactList, type Fact } from '@/components/personal/FactList'
import { TermList, type Term } from '@/components/personal/TermList'
import { Accordion, type AccordionItem } from '@/components/site/Accordion'
import type { SiteLocale } from '@/components/site/links'
import { Section } from '@/components/site/Section'
import type { Chapter, LifeFacts } from '@/lib/report/facts/lifeFacts'
import styles from './life.module.css'
import { Timeline } from './Timeline'
import { LIFE_WORDS } from './words'

type Of<Part extends keyof LifeFacts> = { locale: SiteLocale } & Record<
  Part,
  NonNullable<LifeFacts[Part]>
>

function DayBody({ locale, day }: Of<'day'>) {
  const w = LIFE_WORDS[locale].day
  const terms: Term[] = [
    { term: w.strength, text: day.strength },
    { term: w.weakness, text: day.weakness },
  ]
  if (!day.young) {
    terms.push({ term: w.career, text: day.career }, { term: w.love, text: day.love })
  }
  return (
    <>
      <p className={styles.lead}>{day.character}</p>
      <TermList items={terms} />
      {day.young && <p>{w.young}</p>}
    </>
  )
}

function StructureBody({ locale, structure }: Of<'structure'>) {
  const w = LIFE_WORDS[locale].structure
  const { tagline, personality, advice, holds } = structure
  const terms: Term[] = [
    { term: w.personality, text: personality },
    { term: w.advice, text: advice },
    { term: w.holds, text: holds },
  ]
  return (
    <>
      {tagline && <p className={styles.lead}>{tagline}</p>}
      <TermList items={terms.filter(({ text }) => text)} />
    </>
  )
}

function ForceBody({ force }: Pick<Of<'force'>, 'force'>) {
  return (
    <>
      <p className={styles.lead}>{force.title}</p>
      {force.meaning && <p>{force.meaning}</p>}
      {force.warning && <p>{force.warning}</p>}
    </>
  )
}

function ChartBody({
  locale,
  chart,
  structure,
}: Of<'chart'> & { structure: LifeFacts['structure'] }) {
  const w = LIFE_WORDS[locale].chart
  const facts: Fact[] = [
    { label: w.you, value: `${chart.sign} ${chart.reading}` },
    { label: w.structure, value: structure?.name },
    { label: w.strength, value: w.strengths[chart.strength] },
    { label: w.needs, value: chart.needs },
    {
      label: w.most,
      value: chart.most.map(({ name, text }) => (
        <span key={name} className={styles.most}>
          {name} <span>({text})</span>
        </span>
      )),
    },
  ]
  return (
    <>
      <p>{w.lead}</p>
      <FactList
        items={facts.filter(({ value }) => (Array.isArray(value) ? value.length : value))}
      />
    </>
  )
}

function ChaptersBody({ locale, chapters }: Of<'chapters'>) {
  const w = LIFE_WORDS[locale].chapters
  const rows: [string, readonly Chapter[]][] = [
    [w.path, chapters.path],
    [w.body, chapters.body],
  ]
  return (
    <>
      <p>{w.lead}</p>
      {rows.map(
        ([title, some]) =>
          some.length > 0 && (
            <div key={title} className={styles.row}>
              <h4>{title}</h4>
              <Timeline
                steps={some.map(({ years: [from, to], sign, ruler, text, now }) => ({
                  key: sign + from,
                  when: String(from),
                  under: w.until(to),
                  here: now ? w.now : undefined,
                  title: text,
                  children: <p className={styles.note}>{w.ruled(sign, ruler)}</p>,
                }))}
              />
            </div>
          )
      )}
    </>
  )
}

function LotsBody({ locale, lots }: Of<'lots'>) {
  const w = LIFE_WORDS[locale].lots
  return (
    <>
      <p>{w.lead}</p>
      <TermList
        items={lots.map(({ key, name, place, house, area }) => ({
          key,
          term: name,
          note: w.place(place, house, area),
          text: w.about[key],
        }))}
      />
    </>
  )
}

/** What the page is worked out from. Folded: nobody has to open any of it. */
export function BehindPart({ locale, facts }: { locale: SiteLocale; facts: LifeFacts }) {
  const w = LIFE_WORDS[locale]
  const { day, structure, force, chart, chapters, lots } = facts
  const hasChapters = chapters.path.length + chapters.body.length > 0
  const items: AccordionItem[] = []
  if (day) items.push({ title: w.day.title, body: <DayBody locale={locale} day={day} /> })
  if (structure) {
    items.push({
      title: w.structure.title,
      body: <StructureBody locale={locale} structure={structure} />,
    })
  }
  if (force) items.push({ title: w.force.title, body: <ForceBody force={force} /> })
  items.push({
    title: w.chart.title,
    body: <ChartBody locale={locale} chart={chart} structure={structure} />,
  })
  if (hasChapters) {
    items.push({
      title: w.chapters.title,
      body: <ChaptersBody locale={locale} chapters={chapters} />,
    })
  }
  if (lots.length) {
    items.push({ title: w.lots.title, body: <LotsBody locale={locale} lots={lots} /> })
  }
  return (
    <Section title={w.behind.title} lead={w.behind.lead}>
      <Accordion items={items} />
      {!hasChapters && !lots.length && (
        <div className={styles.after}>
          <p className={styles.note}>{w.chapters.noTime}</p>
        </div>
      )}
    </Section>
  )
}
