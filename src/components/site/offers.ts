// What is free and what costs credits, with its words. One list for About and the FAQ, so the two pages
// can never say different things. The numbers are the constants the code charges with.
import { CREDIT_COSTS } from '@/lib/config/creditCosts'
import { twoReportsEnabled } from '@/lib/destiny/twoReports/config'
import type { SiteLocale } from './links'

/** `yearOpen`: /2027 is on sale. When it is not, that page is a 404 and no list may name it. */
type Year = { yearOpen: boolean }

const FREE = [
  { href: '/calendar', en: 'Your good days this month', ko: '이번 달 좋은 날' },
  { href: '/integrated-report', en: 'Who you are, from both charts', ko: '두 차트로 보는 나' },
  { href: '/destiny', en: 'Your life on one curve', ko: '곡선 하나로 보는 인생' },
  { href: '/compatibility/free', en: 'How two people match', ko: '두 사람의 궁합' },
  { href: '/tarot/daily', en: 'One tarot card for today', ko: '오늘의 타로 카드 한 장' },
  { href: '/2027', en: 'A first look at your 2027', ko: '나의 2027 미리보기' },
] as const

/** Free too, but not about one person: they need no birth date. */
const FREE_FOR_EVERYONE = [
  { href: '/fortune', en: 'Your animal sign today', ko: '내 띠의 오늘' },
  { href: '/compatibility/zodiac', en: 'How two animal signs match', ko: '두 띠의 궁합' },
  { href: '/tarot/cards', en: 'What all 78 tarot cards mean', ko: '타로 카드 78장의 뜻' },
] as const

const listed = (
  things: readonly { href: string; en: string; ko: string }[],
  locale: SiteLocale,
  { yearOpen }: Year
) =>
  things
    .filter(({ href }) => yearOpen || href !== '/2027')
    .map((thing) => ({ href: thing.href, label: thing[locale] }))

export const freeThings = (locale: SiteLocale, year: Year) => listed(FREE, locale, year)

export const allFreeThings = (locale: SiteLocale, year: Year) =>
  listed([...FREE, ...FREE_FOR_EVERYONE], locale, year)

const { counselorTurn, tarotReading, tarotFollowup, yearReport } = CREDIT_COSTS
const credits = (locale: SiteLocale, n: number) =>
  locale === 'ko' ? `${n}크레딧` : `${n} ${n === 1 ? 'credit' : 'credits'}`

export function paidThings(locale: SiteLocale, { yearOpen }: Year) {
  const ko = locale === 'ko'
  const { small, large } = tarotReading
  const [enYear, koYear] = twoReportsEnabled() ? ['report', '리포트'] : ['calendar', '달력']
  return [
    {
      href: '/destiny-counselor',
      label: ko ? '상담사에게 질문 하나' : 'A question to a counselor',
      price: credits(locale, counselorTurn),
    },
    {
      href: '/tarot',
      label: ko ? '타로 리딩' : 'A tarot reading',
      price: ko ? `${small}~${large}크레딧` : `${small} or ${large} credits`,
    },
    {
      label: ko ? '그 리딩에 이어서 묻기' : 'A question about that reading',
      price: credits(locale, tarotFollowup),
    },
    ...(yearOpen
      ? [
          {
            href: '/2027',
            label: ko ? `나의 2027 ${koYear} 전체` : `Your whole 2027 ${enYear}`,
            price: credits(locale, yearReport),
          },
        ]
      : []),
  ]
}
