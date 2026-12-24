/* ============================================================
   /calendar — BirthRequiredFallback
   ───────────────────────────────────────────────────────────
   본명(생년월일·시·좌표) 정보가 부족할 때 보여주는 안내 카드.

   세 가지 케이스:
     · reason="login"        → 비로그인 — 로그인 안내 + signIn CTA
     · reason="no-birth"     → 로그인 OK, 본명 미입력 — 이 기기의 생일로 열고(DeviceBirthFirst),
                               없으면 /profile 안내
     · reason="rate-limited" → 익명 override 빌드 IP 한도 초과

   모두 destinypal-ink 톤 (라이트 베이지 + 주사 + 쪽빛) 으로
   동일 카드 레이아웃을 공유. 샘플(/calendar/preview) 링크는 항상 노출
   (실데이터가 없어도 디자인을 미리 보고 싶은 사용자 배려).

   문구는 ko/en 쌍 — 예전엔 login·no-birth 가 한국어뿐이라 EN 사용자(신규 Google
   로그인 직후 /calendar)가 전부 한국어 카드를 봤다(캘린더 감사 ui-run-02).
   ============================================================ */

import Link from 'next/link'
import styles from './birth-required.module.css'
import DeviceBirthFirst from './DeviceBirthFirst'
import { sampleBirthProseEn } from './preview/sample'

export type BirthRequiredReason = 'login' | 'no-birth' | 'rate-limited'

export interface BirthRequiredFallbackProps {
  reason: BirthRequiredReason
  /** 비로그인 시 signIn 후 돌아올 경로. 기본 /calendar */
  callbackUrl?: string
  /** 안내 문구 로케일. 기본 ko. */
  locale?: 'ko' | 'en'
}

const COPY = {
  ko: {
    seal: '命 · 본명',
    tooManyTitle: '요청이 많아요',
    tooManyBody: '잠시 사이에 너무 많은 차트 요청이 들어왔어요. 잠깐 기다렸다 다시 시도해 주세요.',
    loginTitle: '본명 정보가 필요합니다',
    loginBody:
      'destinypal 은 사주 본명(생년월일·시·출생지)을 기반으로 월·일 흐름을 짜드립니다. 먼저 로그인하여 저장된 본명을 불러오세요.',
    loginCta: '로그인하고 본명 불러오기',
    sampleCta: '샘플 차트 미리보기',
    sampleNote:
      '샘플은 가상의 인물(1995-02-09 06:40 서울 출생, 남) 기준이에요 — 화면 구성을 그대로 둘러볼 수 있습니다.',
    noBirthTitle: '본명을 입력하면 시작됩니다',
    noBirthLead: '계정은 확인했어요. 다만 사주를 세우려면 ',
    noBirthDate: '생년월일',
    noBirthTime: '출생 시각',
    noBirthPlace: '출생지',
    noBirthTail:
      '이 필요합니다. 프로필에서 한 번만 저장해두면 캘린더·상담사가 자동으로 같은 정보를 씁니다.',
    needed: '필요한 정보',
    neededDate: '생년월일 (YYYY-MM-DD)',
    neededTime: '출생 시각 (HH:mm) — 모르면 비워 두세요. 정오(12:00) 기준으로 시주 없이 계산해요',
    neededPlace: '출생지 — 도시 자동완성에서 선택 (좌표·시간대 자동 채움)',
    profileCta: '프로필에서 본명 입력하기',
    sampleFirst: '샘플 차트 먼저 보기',
    noBirthNote:
      '본명은 진태양시(진경도) 보정에 사용되며, 캘린더·상담사 전체에서 동일하게 재사용됩니다.',
  },
  en: {
    // EN 은 한자 없이(EN 운세 페이지가 일진 한자를 숨기는 것과 같은 규칙).
    seal: 'Birth chart',
    tooManyTitle: 'Too many requests',
    tooManyBody:
      'This chart view is being requested too quickly. Please wait a moment and try again.',
    loginTitle: 'Your birth details are needed',
    loginBody:
      'destinypal builds your month and day timing from your birth date, time and place. Sign in to load the details you saved.',
    loginCta: 'Sign in to load your chart',
    sampleCta: 'Preview a sample chart',
    // 예시 화면(preview/sample.ts)과 같은 미국식 표기(리뷰 6번) — 예전엔 '1995-02-09, 06:40'.
    sampleNote: `The sample belongs to a fictional person (born ${sampleBirthProseEn()}, Seoul, male), so you can look around before adding your own.`,
    noBirthTitle: 'Add your birth details to start',
    noBirthLead: "You're signed in. To build your chart we still need your ",
    noBirthDate: 'birth date',
    noBirthTime: 'birth time',
    noBirthPlace: 'birthplace',
    noBirthTail:
      '. Save them once in your profile and the calendar and the counselor will both use them.',
    needed: 'What we need',
    neededDate: 'Birth date (YYYY-MM-DD)',
    neededTime:
      "Birth time (HH:mm) — leave it blank if you don't know it; we use noon and skip the hour pillar",
    neededPlace: 'Birthplace — pick a city from the list (fills in coordinates and time zone)',
    profileCta: 'Add your birth details',
    sampleFirst: 'See a sample chart first',
    noBirthNote:
      'Your birth details set the local solar-time correction and are reused everywhere — calendar and counselor alike.',
  },
} as const

export default function BirthRequiredFallback({
  reason,
  callbackUrl = '/calendar',
  locale = 'ko',
}: BirthRequiredFallbackProps) {
  const t = COPY[locale === 'en' ? 'en' : 'ko']
  // signIn 진입 URL — buildSignInUrl 은 client only(window 의존) 라
  // 서버에서 직접 만들지 못한다. 수동 구성.
  const signinHref = `/auth/signin?callbackUrl=${encodeURIComponent(
    `${callbackUrl}?authRefresh=1`
  )}`

  if (reason === 'rate-limited') {
    return (
      <div className={styles.page}>
        <article className={styles.card}>
          <span className={styles.seal}>{t.seal}</span>
          <h1 className={styles.title}>{t.tooManyTitle}</h1>
          <p className={styles.subtitle}>{t.tooManyBody}</p>
        </article>
      </div>
    )
  }

  if (reason === 'login') {
    return (
      <div className={styles.page}>
        <article className={styles.card}>
          <span className={styles.seal}>{t.seal}</span>
          <h1 className={styles.title}>{t.loginTitle}</h1>
          <p className={styles.subtitle}>{t.loginBody}</p>

          <div className={styles.actions}>
            <Link href={signinHref} className={styles.btnPrimary}>
              {t.loginCta}
            </Link>
            <Link href="/calendar/preview" className={styles.btnSecondary}>
              {t.sampleCta}
            </Link>
          </div>

          <p className={styles.note}>{t.sampleNote}</p>
        </article>
      </div>
    )
  }

  // reason === 'no-birth'
  const card = (
    <div className={styles.page}>
      <article className={styles.card}>
        <span className={styles.seal}>{t.seal}</span>
        <h1 className={styles.title}>{t.noBirthTitle}</h1>
        <p className={styles.subtitle}>
          {t.noBirthLead}
          <strong>{t.noBirthDate}</strong>, <strong>{t.noBirthTime}</strong>,{' '}
          <strong>{t.noBirthPlace}</strong>
          {t.noBirthTail}
        </p>

        <hr className={styles.hr} />
        <p className={styles.helper}>{t.needed}</p>
        <ul
          style={{
            margin: 0,
            paddingLeft: 18,
            fontSize: 14,
            lineHeight: 1.75,
            color: '#4d4334',
          }}
        >
          <li>{t.neededDate}</li>
          <li>{t.neededTime}</li>
          <li>{t.neededPlace}</li>
        </ul>

        <div className={styles.actions} style={{ marginTop: 22 }}>
          <Link href="/profile" className={styles.btnPrimary}>
            {t.profileCta}
          </Link>
          <Link href="/calendar/preview" className={styles.btnSecondary}>
            {t.sampleFirst}
          </Link>
        </div>

        <p className={styles.note}>{t.noBirthNote}</p>
      </article>
    </div>
  )
  return <DeviceBirthFirst locale={locale}>{card}</DeviceBirthFirst>
}
