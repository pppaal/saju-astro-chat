import { NoticeSheet } from '@/components/site/NoticePage'
import { enabledLocale } from '@/i18n/localeSwitch'

const WORDS = {
  en: {
    title: 'We can’t find that spread',
    text: 'The link may be old, or the address may have a typo. Nothing was charged.',
    all: 'See all spreads',
  },
  ko: {
    title: '없는 스프레드예요',
    text: '오래된 링크이거나 주소가 잘못 입력됐을 수 있어요. 차감된 크레딧은 없어요.',
    all: '스프레드 모두 보기',
  },
}

/** The address names no spread. */
export function NoSpread({ language }: { language: string }) {
  const locale = enabledLocale(language)
  const { title, text, all } = WORDS[locale]
  return (
    // The old header lies over the top of this page.
    <div className="pt-14">
      <NoticeSheet
        kind="notFound"
        as="h1"
        locale={locale}
        title={title}
        text={text}
        actions={[{ label: all, href: '/tarot' }]}
      />
    </div>
  )
}
