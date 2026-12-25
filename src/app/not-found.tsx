import type { Metadata } from 'next'
import { getServerLocale } from '@/components/seo/SEO'
import { NoticePage } from '@/components/site/NoticePage'

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getServerLocale()) === 'ko' ? '없는 페이지' : 'Page not found' }
}

// This output travels along with every page of the site: keep it to these two words.
export default async function NotFound() {
  return <NoticePage kind="notFound" locale={await getServerLocale()} />
}
