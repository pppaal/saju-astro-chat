import { FounderLine } from '@/components/seo/FounderLine'
import { JsonLd } from '@/components/seo/JsonLd'
import { generateJsonLd, getServerLocale } from '@/components/seo/SEO'
import { ButtonLink } from '@/components/site/Button'
import { NextStep } from '@/components/site/NextStep'
import { Points } from '@/components/site/Points'
import { PriceList } from '@/components/site/PriceList'
import { Prose } from '@/components/site/Prose'
import { Questions, questionsForSearch } from '@/components/site/Questions'
import { Section } from '@/components/site/Section'
import { SideTitles } from '@/components/site/SideTitles'
import { SitePage } from '@/components/site/SitePage'
import { StartHere } from '@/components/site/StartHere'
import { founder } from '@/lib/config/founder'
import { isYearReportEnabled } from '@/lib/destiny/yearReport/config'
import { aboutWords } from './words'

export default async function AboutPage() {
  const locale = await getServerLocale()
  const w = aboutWords(locale, isYearReportEnabled())
  const { future, languages, privacy, who } = w.before.questions

  return (
    <SitePage
      locale={locale}
      title={w.title}
      lead={w.lead}
      art="rings"
      intro={
        <StartHere href="/calendar" note={w.startNote}>
          {w.start}
        </StartHere>
      }
    >
      <JsonLd
        data={generateJsonLd({
          type: 'FAQPage',
          faqs: [
            { question: w.title, answer: w.lead },
            ...questionsForSearch([future, languages, privacy, who]),
          ],
        })}
      />
      <SideTitles>
        <Section title={w.how.title} id="how">
          <Points items={w.how.steps} />
        </Section>
        {founder && (
          <Section title={w.founderTitle} id="founder">
            <Prose>
              <FounderLine locale={locale} full />
            </Prose>
          </Section>
        )}
        <Section title={w.costs.title} lead={w.costs.lead} id="features">
          <PriceList items={w.costs.prices} />
          <p>{w.costs.credits}</p>
          <ButtonLink href="/pricing" kind="quiet">
            {w.costs.allPrices}
          </ButtonLink>
        </Section>
        <Section title={w.before.title} lead={w.before.lead}>
          <Questions items={Object.values(w.before.questions)} />
          <ButtonLink href="/faq" kind="quiet">
            {w.before.more}
          </ButtonLink>
        </Section>
      </SideTitles>
      <NextStep topic="calendar" locale={locale} wide />
    </SitePage>
  )
}
