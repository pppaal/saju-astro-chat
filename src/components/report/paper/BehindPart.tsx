import { BIRTH_WORDS } from '@/components/birth/paper/words'
import { birthDay, clock } from '@/components/personal/birthWords'
import { FactList, type Fact } from '@/components/personal/FactList'
import { TermList } from '@/components/personal/TermList'
import { Accordion } from '@/components/site/Accordion'
import type { SiteLocale } from '@/components/site/links'
import { Section } from '@/components/site/Section'
import type { SajuFacts } from '@/lib/report/facts/sajuFacts'
import type { SkyFacts } from '@/lib/report/facts/skyFacts'
import type { FullReportData } from '@/lib/report/facts/typeFacts'
import type { WordFact } from '@/lib/report/facts/wordFacts'
import { ElementsBody, KindBody, PillarsBody, StarsBody } from './SajuBodies'
import { AreasBody, AspectsBody, OthersBody, SkyBody } from './SkyBodies'
import { REPORT_WORDS } from './words'

interface BehindPartProps {
  locale: SiteLocale
  data: FullReportData
  saju: SajuFacts
  sky: SkyFacts
  words: readonly WordFact[]
}

const coordinate = (value: number, [plus, minus]: string) =>
  `${Math.abs(value).toFixed(2)}° ${value < 0 ? minus : plus}`

function BirthBody({ locale, data, sky }: Pick<BehindPartProps, 'locale' | 'data' | 'sky'>) {
  const w = REPORT_WORDS[locale].birth
  const { gender, male, female } = BIRTH_WORDS[locale]
  const { date, time, place, lat, lng, timeZone, birthTimeUnknown, birthCityUnknown } = data.input
  const facts: Fact[] = [
    { label: w.date, value: birthDay(date, locale) },
    { label: w.time, value: birthTimeUnknown ? w.unknown : clock(time, locale) },
  ]
  if (place) facts.push({ label: w.place, value: place })
  if (!birthCityUnknown) {
    facts.push({ label: w.spot, value: `${coordinate(lat, 'NS')}, ${coordinate(lng, 'EW')}` })
  }
  facts.push({ label: w.zone, value: timeZone.replace(/_/g, ' ') })
  facts.push({ label: gender, value: data.input.gender === 'male' ? male : female })
  if (sky.placesKnown) facts.push({ label: w.houses, value: sky.houseSystem })
  if (sky.byDay !== null) facts.push({ label: w.chart, value: sky.byDay ? w.byDay : w.byNight })
  return (
    <>
      <FactList items={facts} />
      {!birthCityUnknown && <p>{w.spotNote}</p>}
    </>
  )
}

/** Everything the report is worked out from, each part folded. Nobody has to open any of it. */
export function BehindPart({ locale, data, saju, sky, words }: BehindPartProps) {
  const w = REPORT_WORDS[locale]
  const own = { locale, saju }
  return (
    <Section title={w.behind.title} lead={w.behind.lead}>
      <Accordion
        items={[
          { title: w.birth.title, body: <BirthBody locale={locale} data={data} sky={sky} /> },
          { title: w.pillars.title, body: <PillarsBody {...own} /> },
          { title: w.kind.title, body: <KindBody {...own} isMinor={!!data.isMinor} /> },
          { title: w.elements.title, body: <ElementsBody {...own} /> },
          { title: w.stars.title, body: <StarsBody {...own} /> },
          { title: w.sky.title, body: <SkyBody locale={locale} sky={sky} /> },
          { title: w.sky.others, body: <OthersBody locale={locale} sky={sky} /> },
          { title: w.sky.areas, body: <AreasBody locale={locale} sky={sky} /> },
          { title: w.aspects.title, body: <AspectsBody locale={locale} sky={sky} /> },
          {
            title: w.words.title,
            body: <TermList items={words.map(({ term, meaning }) => ({ term, text: meaning }))} />,
          },
        ]}
      />
    </Section>
  )
}
