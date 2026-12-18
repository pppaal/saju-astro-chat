/* /calendar/preview — 화면 아래에 늘 떠 있는 'Make mine, free'(성장 계획 #4, 감사 F10).
   예전엔 내 달력으로 가는 길이 예시 달력 맨 아래(아이폰에서 4.6 화면 아래) 한 줄뿐이었다.

   - 서버 컴포넌트(상태 없음) — 링크 하나. 갈 곳은 /calendar(처음 온 사람은 예시 달 + 폼, 이 기기에
     저장된 생일이 있으면 바로 내 달력).
   - 층: 하루 시트(scrim 60 · sheet 61) · 시계 고르기(65) · 알림(70)보다 아래(50) — 시트가 열리면 덮인다.
   - 쿠키 배너 · 앱 설치 안내가 떠 있으면 그 위에 선다(--bottom-overlay-h, useBottomOverlay).
   - 달력 끝 글을 가리지 않게 같은 바탕색의 빈 칸(spacer)을 달력 뒤에 둔다. */

import type { AppLocale } from '@/i18n/localeSwitch'
import styles from './makeMine.module.css'

export const MAKE_MINE_HREF = '/calendar'

export function makeMineLabel(locale: AppLocale): string {
  return locale === 'ko' ? '내 달력 만들기, 무료' : 'Make mine, free'
}

export default function MakeMineBar({ locale }: { locale: AppLocale }) {
  return (
    <>
      <div className={styles.spacer} aria-hidden="true" />
      <div className={styles.bar}>
        <a className={styles.btn} href={MAKE_MINE_HREF} data-testid="make-mine">
          {makeMineLabel(locale)}
          <svg className={styles.arrow} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
            <path
              d="M5 12h13M13 6l6 6-6 6"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </a>
      </div>
    </>
  )
}
