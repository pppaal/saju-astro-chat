import { getServerLocale } from '@/components/seo/SEO'
import { NoticePage } from '@/components/site/NoticePage'

/** A wrong number, or a report of another account: the same words for both, so nothing leaks. */
export default async function YearReportNotFound() {
  const locale = await getServerLocale()
  const ko = locale === 'ko'
  return (
    <NoticePage
      kind="noAccess"
      locale={locale}
      title={ko ? '이 리포트는 열 수 없어요' : 'We can’t open that report'}
      text={
        ko
          ? '주소가 잘못됐거나, 다른 계정으로 산 리포트예요. 이 계정으로 산 리포트는 모두 내 리포트에 있어요.'
          : 'The address may be wrong, or the report belongs to another account. Every report you bought with this account is under My reports.'
      }
      actions={[
        { label: ko ? '내 리포트' : 'My reports', href: '/year-report' },
        { label: ko ? '홈으로' : 'Home page', href: '/' },
      ]}
    />
  )
}
