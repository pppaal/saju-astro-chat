import { getServerLocale } from '@/components/seo/SEO'
import { SitePage } from '@/components/site/SitePage'
import TarotHistoryClient from './TarotHistoryClient'
import { HISTORY_WORDS } from './words'

export default async function TarotHistoryPage() {
  const locale = await getServerLocale()
  const words = HISTORY_WORDS[locale]
  return (
    <SitePage
      locale={locale}
      title={words.title}
      lead={words.lead}
      action={{ label: words.start, href: '/tarot' }}
    >
      <TarotHistoryClient locale={locale} />
    </SitePage>
  )
}
