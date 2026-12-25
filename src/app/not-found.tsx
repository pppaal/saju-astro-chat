import { getServerLocale } from '@/components/seo/SEO'
import { NoticePage } from '@/components/site/NoticePage'

// This output travels along with every page of the site: keep it to these two words.
export default async function NotFound() {
  return <NoticePage kind="notFound" locale={await getServerLocale()} />
}
