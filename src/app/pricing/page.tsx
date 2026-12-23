import { Points } from '@/components/site/Points'
import { Section } from '@/components/site/Section'
import { SitePage } from '@/components/site/SitePage'
import { getServerI18n, getServerTranslation } from '@/i18n/server'
import PricingPageClient from './PricingPageClient'
import { SSR_PRICING_KEYS } from './pricingCopyKeys'
import { WHY_DIFFERENT } from './words'

export default async function PricingPage() {
  const { locale, messages } = await getServerI18n()
  const say = (key: string) => getServerTranslation(messages, `pricing.${key}`)
  const ssrCopy = SSR_PRICING_KEYS.map(say)
  const why = WHY_DIFFERENT[locale]

  return (
    <SitePage
      locale={locale}
      title={say('heroTitle')}
      lead={say('heroSub')}
      art="coin"
      action={null}
    >
      <PricingPageClient initialLocale={locale} initialCopy={ssrCopy}>
        <Section title={say('howItWorks')}>
          <Points
            items={[
              { art: 'lantern', title: say('oneReading'), text: say('oneReadingDesc') },
              { art: 'book', title: say('freeFeature'), text: say('freeFeatureDesc') },
              { art: 'moon', title: say('validity'), text: say('validityDesc') },
            ]}
          />
        </Section>
        <Section title={why.title} lead={why.lead}>
          <Points items={why.points} />
        </Section>
      </PricingPageClient>
    </SitePage>
  )
}
