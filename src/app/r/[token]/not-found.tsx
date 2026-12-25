import type { Metadata } from 'next'
import { getServerLocale } from '@/components/seo/SEO'
import { NoticePage } from '@/components/site/NoticePage'
import { SHARE_TTL_SECONDS } from '@/lib/tarot/shareLink'

const DAYS = SHARE_TTL_SECONDS / 86_400

// Without it the page is sent out under the title of the main screen.
export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getServerLocale()) === 'ko' ? '공유된 결과' : 'Shared reading' }
}

/** A shared reading, chart or day that ran out, or an address that was cut short. */
export default async function SharedLinkNotFound() {
  const locale = await getServerLocale()
  const ko = locale === 'ko'
  return (
    <NoticePage
      kind="expired"
      locale={locale}
      title={ko ? '이 공유 링크는 열 수 없어요' : 'We can’t open this shared link'}
      text={
        ko
          ? `공유 링크는 ${DAYS}일 동안만 열려요. 링크가 끝까지 복사됐는지 확인하거나, 보낸 분에게 다시 공유해 달라고 해 주세요.`
          : `Shared links work for ${DAYS} days. Check that you have the whole link, or ask the person who sent it to share it again.`
      }
      actions={[
        { label: ko ? '무료로 볼 수 있는 것' : 'See what’s free', href: '/free' },
        { label: ko ? '홈으로' : 'Home page', href: '/' },
      ]}
    />
  )
}
