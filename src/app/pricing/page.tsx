import { Accordion } from '@/components/site/Accordion'
import { Points } from '@/components/site/Points'
import { Section } from '@/components/site/Section'
import { SitePage } from '@/components/site/SitePage'
import { getServerI18n, getServerTranslation } from '@/i18n/server'
import { twoReportsEnabled } from '@/lib/destiny/twoReports/config'
import { isYearReportEnabled } from '@/lib/destiny/yearReport/config'
import PricingPageClient from './PricingPageClient'
import { SSR_PRICING_KEYS } from './pricingCopyKeys'
import { PRICING_WORDS } from './words'

/** pricing.faqs.q1 to q8, each with its answer a1 to a8. */
const QUESTIONS = [1, 2, 3, 4, 5, 6, 7, 8]

export default async function PricingPage() {
  const { locale, messages } = await getServerI18n()
  const say = (key: string) => getServerTranslation(messages, `pricing.${key}`)
  const { credits, why } = PRICING_WORDS[locale]
  // What a credit buys is said twice. Both places name /2027, and only while it is on sale.
  const year = twoReportsEnabled() ? credits.yearReport : credits.year
  const uses = (key: string) => (isYearReportEnabled() ? `${say(key)} ${year}` : say(key))

  return (
    <SitePage
      locale={locale}
      title={say('heroTitle')}
      lead={say('heroSub')}
      art="coin"
      action={null}
    >
      <PricingPageClient initialLocale={locale} initialCopy={SSR_PRICING_KEYS.map(say)}>
        <Section title={credits.title}>
          <Points
            items={[
              { art: 'lantern', title: credits.uses, text: uses('oneReadingDesc') },
              { art: 'book', title: credits.free, text: say('freeFeatureDesc') },
              { art: 'moon', title: credits.lasting, text: say('validityDesc') },
            ]}
          />
        </Section>
        <Section title={why.title} lead={why.lead}>
          <Points items={why.points} />
        </Section>
        <Section title={say('faq')}>
          <Accordion
            items={QUESTIONS.map((n) => ({
              title: say(`faqs.q${n}`),
              body: <p>{n === 1 ? uses('faqs.a1') : say(`faqs.a${n}`)}</p>,
            }))}
          />
        </Section>
      </PricingPageClient>
    </SitePage>
  )
}
