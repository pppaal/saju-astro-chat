import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import { getServerLocale } from '@/components/seo/SEO'

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: (await getServerLocale()) === 'ko' ? '내 프로필' : 'Your profile',
    robots: { index: false, follow: false, googleBot: { index: false, follow: false } },
  }
}

export default function ProfileLayout({ children }: { children: ReactNode }) {
  return <>{children}</>
}
