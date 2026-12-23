import type { LinkListItem } from '@/components/site/LinkList'
import type { SiteLocale } from '@/components/site/links'

interface ApiWords {
  title: string
  lead: string
  here: string
  text: string
  links: LinkListItem[]
}

export const API_WORDS: Record<SiteLocale, ApiWords> = {
  en: {
    title: 'API documentation',
    lead: 'This page is for developers. You don’t need it for a reading.',
    here: 'What is here',
    text: 'DestinyPal has no API for other sites or apps. All that is kept here is an early description of how our own pages talk to our server. It is out of date, and most of what it lists no longer exists.',
    links: [
      {
        href: '/openapi.json',
        label: 'The old description',
        note: 'An OpenAPI file, opens in a new tab',
        newTab: true,
      },
      {
        href: '/contact',
        label: 'Write to us',
        note: 'Ideas for working together, or something that doesn’t work',
      },
      { href: '/faq', label: 'Frequently asked questions' },
    ],
  },
  ko: {
    title: 'API 문서',
    lead: '개발자를 위한 페이지예요. 풀이를 보러 오셨다면 필요하지 않아요.',
    here: '여기 있는 것',
    text: 'DestinyPal은 다른 사이트나 앱에 API를 제공하지 않아요. 여기에는 우리 페이지가 서버와 주고받는 방식을 초기에 적어 둔 파일만 남아 있어요. 오래된 내용이라 지금은 없는 것이 대부분이에요.',
    links: [
      {
        href: '/openapi.json',
        label: '예전 설명 파일',
        note: 'OpenAPI 형식이고, 새 탭에서 열려요',
        newTab: true,
      },
      { href: '/contact', label: '문의하기', note: '함께할 일이 있거나 잘 안 되는 것이 있을 때' },
      { href: '/faq', label: '자주 묻는 질문' },
    ],
  },
}
