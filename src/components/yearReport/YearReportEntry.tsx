/* 2027 신년 리포트 진입 링크 — 판매 플래그(YEAR_REPORT_2027, 기본 켜짐)를 off 로 끄면 아무것도 그리지
   않는다. 서버 컴포넌트라 플래그를 서버 env 로 읽는다(클라 번들에 플래그가 새지 않는다).
   문구는 미리보기가 무료라는 사실만 말한다 — 가격·긴급성 문구 없음. */

import Link from 'next/link'
import { isYearReportEnabled, YEAR_REPORT_TARGET_YEAR } from '@/lib/destiny/yearReport/config'

export default function YearReportEntry({ lang }: { lang: 'ko' | 'en' }) {
  if (!isYearReportEnabled()) return null
  const year = YEAR_REPORT_TARGET_YEAR
  return (
    <aside
      data-print-hide
      style={{
        maxWidth: 640,
        margin: '24px auto',
        padding: '0 16px',
        textAlign: 'center',
      }}
    >
      <Link
        href="/2027"
        style={{
          display: 'inline-block',
          padding: '12px 20px',
          borderRadius: 999,
          border: '1px solid #b03a22',
          color: '#b03a22',
          fontWeight: 700,
          textDecoration: 'none',
        }}
      >
        {lang === 'ko'
          ? `나의 ${year}은 언제 시작할까? 무료 미리보기 →`
          : `When does your ${year} start? Free preview →`}
      </Link>
    </aside>
  )
}
