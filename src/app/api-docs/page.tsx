import { getServerLocale } from '@/components/seo/SEO'
import { LinkList } from '@/components/site/LinkList'
import { Section } from '@/components/site/Section'
import { SitePage } from '@/components/site/SitePage'
import { API_WORDS } from './words'

/** Nothing links here and no visitor needs it. The page says so, and where the old file is. */
export default async function ApiDocsPage() {
  const locale = await getServerLocale()
  const { title, lead, here, text, links } = API_WORDS[locale]
  return (
    <SitePage locale={locale} title={title} lead={lead} width="text">
      <Section title={here}>
        <p>{text}</p>
        <LinkList items={links} />
      </Section>
    </SitePage>
  )
}
