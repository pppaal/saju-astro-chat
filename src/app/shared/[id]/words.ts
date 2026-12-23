import type { ErrorWords } from '@/components/site/errorWords'
import type { SiteLocale } from '@/components/site/links'

/** Why the shared reading isn't there. Only "gone" is about the link; the others say so. */
export type SharedProblem = 'gone' | 'tooMany' | 'failed'

interface SharedWords {
  /** Under the title: that this is somebody else's. The report says what it is made from, too. */
  from: string
  fromReport: string
  /** The h1, by what was shared. Only "year-report" is still made today; the others are older links. */
  kinds: Record<string, string>
  other: string
  free: string
  problems: Record<SharedProblem, ErrorWords>
}

export const SHARED_WORDS: Record<SiteLocale, SharedWords> = {
  en: {
    from: 'Someone shared this with you from DestinyPal.',
    fromReport:
      'Someone shared their 2027 with you. It’s worked out from their birth date, so yours can look quite different.',
    kinds: {
      saju: 'Saju Analysis',
      tarot: 'Tarot Reading',
      astrology: 'Astrology Reading',
      compatibility: 'Compatibility Analysis',
      personality: 'Personality Analysis',
      persona: 'Personality Analysis',
      icp: 'ICP Analysis',
      'year-report': '2027 Year Report',
    },
    other: 'Fortune Result',
    free: 'See what’s free',
    problems: {
      gone: {
        title: 'We can’t open this shared link',
        text: 'It may have run out, or a piece of it is missing. Check that you have the whole link, or ask the person who sent it to share it again.',
      },
      tooMany: {
        title: 'Too many tries at once',
        text: 'We stop for a moment when the same network opens a lot of links. Wait a minute, then try again.',
      },
      failed: {
        title: 'We couldn’t load this reading',
        text: 'Either your connection dropped or something went wrong on our side. The link may still be good, so please try again in a minute.',
      },
    },
  },
  ko: {
    from: '누군가 DestinyPal에서 공유한 결과예요.',
    fromReport:
      '누군가 자신의 2027년을 공유했어요. 그 사람의 생년월일로 계산한 거라, 내 2027년은 많이 다를 수 있어요.',
    kinds: {
      saju: '사주 분석',
      tarot: '타로 리딩',
      astrology: '별자리 운세',
      compatibility: '궁합 분석',
      personality: '성격 분석',
      persona: '성격 분석',
      icp: 'ICP 분석',
      'year-report': '2027 신년 리포트',
    },
    other: '운세 결과',
    free: '무료로 볼 수 있는 것',
    problems: {
      gone: {
        title: '이 공유 링크는 열 수 없어요',
        text: '기간이 끝났거나 링크가 잘렸을 수 있어요. 링크가 끝까지 복사됐는지 확인하거나, 보낸 분에게 다시 공유해 달라고 해 주세요.',
      },
      tooMany: {
        title: '잠깐 동안 너무 많이 열었어요',
        text: '같은 네트워크에서 링크를 많이 열면 잠시 멈춰요. 1분쯤 뒤에 다시 시도해 주세요.',
      },
      failed: {
        title: '결과를 불러오지 못했어요',
        text: '인터넷이 끊겼거나 저희 쪽에 문제가 있어요. 링크는 괜찮을 수 있으니 1분쯤 뒤에 다시 시도해 주세요.',
      },
    },
  },
}
