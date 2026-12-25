/* ============================================================
   달력 대신 서는 안내 — 읽을 생일이 없거나, 짧은 사이에 너무 많이 열었을 때.
   ───────────────────────────────────────────────────────────
     · login        비로그인: 로그인하면 저장해 둔 정보를 읽는다(예전 5-tier 화면에서만)
     · no-birth     로그인했지만 생일이 없다: 이 기기의 생일로 열고(DeviceBirthFirst), 없으면 /profile 로
     · rate-limited 한 네트워크에서 출생 주소를 너무 많이 열었다
   예시 달력(/calendar/preview)으로 가는 길을 늘 함께 둔다.
   ============================================================ */

import type { ReactNode } from 'react'
import { Loading } from '@/components/site/Loading'
import { Notice, type NoticeProps } from '@/components/site/Notice'
import { SitePage } from '@/components/site/SitePage'
import styles from './calendar.module.css'
import { COLD_CALENDAR_EXAMPLE_HREF } from './coldGateCopy'
import DeviceBirthFirst from './DeviceBirthFirst'
import { sampleBirthProseEn } from './preview/sample'

export type BirthRequiredReason = 'login' | 'no-birth' | 'rate-limited'

export interface BirthRequiredFallbackProps {
  reason: BirthRequiredReason
  /** 비로그인 시 signIn 후 돌아올 경로. 기본 /calendar */
  callbackUrl?: string
  /** 안내 문구 로케일. 기본 ko. */
  locale?: 'ko' | 'en'
  /** 이미 SitePage 안일 때 — 이 기기의 생일을 보는 동안 설 것. 안내는 머리와 꼬리 없이 나온다. */
  waiting?: ReactNode
}

const COPY = {
  ko: {
    tooMany: {
      title: '잠시만 기다려 주세요',
      text: '방금 같은 인터넷 연결에서 차트 요청이 많이 들어왔어요. 몇 분 뒤에 다시 시도해 주세요.',
    },
    login: {
      title: '생년월일 정보가 필요해요',
      text: '태어난 날과 시각, 태어난 곳으로 달력을 만들어요. 로그인하면 저장해 둔 정보를 불러와요.',
    },
    loginAction: '로그인하고 불러오기',
    loginSample: '예시 달력 보기',
    sampleNote:
      '예시는 가상의 인물(1995년 2월 9일 오전 6시 40분 서울 출생, 남)이에요. 먼저 둘러봐도 돼요.',
    noBirth: {
      title: '생년월일을 넣으면 시작돼요',
      text: '로그인은 됐어요. 태어난 날과 시각, 태어난 곳만 있으면 달력을 만들 수 있어요. 프로필에 한 번 저장하면 달력과 상담사가 함께 써요.',
    },
    noTime: '태어난 시각을 몰라도 괜찮아요. 비워 두면 정오를 기준으로 계산해요.',
    noBirthAction: '생년월일 넣기',
    noBirthSample: '예시 달력 먼저 보기',
  },
  en: {
    tooMany: {
      title: 'One moment, please',
      text: 'A lot of charts were asked for from your connection just now. Please try again in a few minutes.',
    },
    login: {
      title: 'Your birth details are needed',
      text: 'We make your calendar from your birth date, time, and place. Sign in to load the details you saved.',
    },
    loginAction: 'Sign in to load your chart',
    loginSample: 'See a sample chart',
    // 예시 화면(preview/sample.ts)과 같은 미국식 표기(리뷰 6번).
    sampleNote: `The sample belongs to a made-up person (born ${sampleBirthProseEn()}, Seoul, male), so you can look around first.`,
    noBirth: {
      title: 'Add your birth details to start',
      text: 'You’re signed in. We still need your birth date, birth time, and birthplace. Save them once in your profile, and the calendar and the counselor both use them.',
    },
    noTime:
      'Don’t know your birth time? Leave it blank. We count from noon and leave out what depends on the hour.',
    noBirthAction: 'Add your birth details',
    noBirthSample: 'See a sample chart first',
  },
} as const

export default function BirthRequiredFallback({
  reason,
  callbackUrl = '/calendar',
  locale = 'ko',
  waiting,
}: BirthRequiredFallbackProps) {
  const t = COPY[locale]
  // buildSignInUrl 은 브라우저에서만 돈다(window 의존). 서버에서는 직접 만든다.
  const signIn = `/auth/signin?callbackUrl=${encodeURIComponent(`${callbackUrl}?authRefresh=1`)}`
  const notices: Record<BirthRequiredReason, Omit<NoticeProps, 'locale'>> = {
    'rate-limited': { kind: 'offline', ...t.tooMany },
    login: {
      kind: 'noAccess',
      art: 'key',
      ...t.login,
      children: <p className={styles.more}>{t.sampleNote}</p>,
      actions: [
        { label: t.loginAction, href: signIn },
        { label: t.loginSample, href: COLD_CALENDAR_EXAMPLE_HREF },
      ],
    },
    'no-birth': {
      kind: 'empty',
      art: 'sunrise',
      ...t.noBirth,
      children: <p className={styles.more}>{t.noTime}</p>,
      actions: [
        { label: t.noBirthAction, href: '/profile' },
        { label: t.noBirthSample, href: COLD_CALENDAR_EXAMPLE_HREF },
      ],
    },
  }
  const notice = <Notice {...notices[reason]} locale={locale} as="h1" />
  const onPage = (content: ReactNode) => (
    <SitePage locale={locale} action={null}>
      {content}
    </SitePage>
  )
  const card = waiting ? notice : onPage(notice)
  if (reason !== 'no-birth') return card
  return (
    <DeviceBirthFirst
      locale={locale}
      waiting={
        waiting ??
        onPage(
          <div className={styles.wait}>
            <Loading locale={locale} />
          </div>
        )
      }
    >
      {card}
    </DeviceBirthFirst>
  )
}
