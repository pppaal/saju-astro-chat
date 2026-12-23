import { JsonLd } from '@/components/seo/JsonLd'
import { generateJsonLd, getServerLocale } from '@/components/seo/SEO'
import { ButtonLink } from '@/components/site/Button'
import { NextStep } from '@/components/site/NextStep'
import { Points } from '@/components/site/Points'
import { PriceList } from '@/components/site/PriceList'
import { Questions, questionsForSearch } from '@/components/site/Questions'
import { Section } from '@/components/site/Section'
import { SideTitles } from '@/components/site/SideTitles'
import { SitePage } from '@/components/site/SitePage'
import { TextLink } from '@/components/site/TextLink'
import { isYearReportEnabled } from '@/lib/destiny/yearReport/config'
import { aboutWords } from './words'
import styles from './about.module.css'

export default async function AboutPage() {
  const locale = await getServerLocale()
  const w = aboutWords(locale, isYearReportEnabled())
  const { future, languages, privacy } = w.before.questions

  return (
    <SitePage
      locale={locale}
      title={w.title}
      lead={w.lead}
      art="rings"
      intro={
        <div className={styles.start}>
          <ButtonLink href="/calendar">{w.start}</ButtonLink>
          <p>{w.startNote}</p>
        </div>
      }
    >
      <JsonLd
        data={generateJsonLd({
          type: 'FAQPage',
          faqs: [
            { question: w.title, answer: w.lead },
            ...questionsForSearch([future, languages, privacy]),
          ],
        })}
      />
      <SideTitles>
        <Section title={w.how.title} id="how">
          <Points items={w.how.steps} />
        </Section>
        <Section title={w.costs.title} lead={w.costs.lead} id="features">
          <PriceList items={w.costs.prices} />
          <p>{w.costs.credits}</p>
          <p>
            <TextLink href="/pricing">{w.costs.allPrices}</TextLink>
          </p>
        </Section>
        <Section title={w.before.title} lead={w.before.lead}>
          <Questions items={Object.values(w.before.questions)} />
          <p>
            <TextLink href="/faq">{w.before.more}</TextLink>
          </p>
        </Section>
      </SideTitles>
      <NextStep topic="calendar" locale={locale} wide />
    </SitePage>
  )
}
