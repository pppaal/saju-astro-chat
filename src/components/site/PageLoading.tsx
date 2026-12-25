'use client'

import { useI18n } from '@/i18n/I18nProvider'
import { Loading } from './Loading'
import { SitePage, type SitePageProps } from './SitePage'
import styles from './site.module.css'

/** The whole content of a loading.tsx. Give it the title of the page, so nothing moves when it arrives. */
export function PageLoading({
  title,
  ...page
}: Pick<SitePageProps, 'width' | 'action'> & { title?: { en: string; ko: string } }) {
  const { locale } = useI18n()
  return (
    <SitePage {...page} locale={locale} title={title?.[locale]}>
      <div className={styles.loadingPage}>
        <Loading locale={locale} />
      </div>
    </SitePage>
  )
}
