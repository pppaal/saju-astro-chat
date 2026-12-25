// 스토리(9:16) 공유용 "안전한" 카드 데이터 — 이름·생년월일·생년이 드러나는 값을 뺀다.
//
// 정사각 카드는 기존 그대로(본인이 고른 공유). 스토리는 팔로워 전체에게 24시간
// 노출되는 면이라 더 보수적으로:
//  - 타로: 질문(사람 이름·사정이 들어가기 쉬움) 제거, QR 제거(폰 화면 QR 은 못 찍음)
//  - 궁합: 두 사람 이름 → '나 / 너'(Me / You), 이름이 섞이는 한 줄(headline) 제거
//  - 인생 곡선: 생년~수명 구간 라벨·연도 축 제거, 숫자(현재 나이 등)가 든 보조문 제거
//  - 리포트: 이름·생년월일 제거
// "공유하면 크레딧" 같은 문구는 어떤 카드에도 넣지 않는다.

import type { ShareCardData } from '@/components/tarot/TarotShareCard'
import type { CompatShareCardData } from '@/components/compatibility/CompatShareCard'
import type { LifeShareData } from '@/components/calendar/ShareLifeButton'
import type { ReportShareData } from '@/components/report/integrated/viral/ReportShareCard'

export function storySafeTarot(data: ShareCardData): ShareCardData {
  return { ...data, question: '', privateQuestion: undefined, qrDataUrl: undefined }
}

export function storySafeCompat(data: CompatShareCardData): CompatShareCardData {
  return {
    ...data,
    nameA: data.isKo ? '나' : 'Me',
    nameB: data.isKo ? '너' : 'You',
    headline: undefined,
    qrDataUrl: undefined,
  }
}

export function storySafeLife(data: LifeShareData): LifeShareData {
  return {
    ...data,
    rangeLabel: undefined,
    axisLabels: undefined,
    subline: data.subline && !/\d/.test(data.subline) ? data.subline : undefined,
  }
}

export function storySafeReport(data: ReportShareData): ReportShareData {
  return { ...data, name: '', dateLabel: '' }
}
