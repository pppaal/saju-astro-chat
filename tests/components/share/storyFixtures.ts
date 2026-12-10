// 스토리 공유 테스트 공용 픽스처 — 일부러 이름·생년월일·생년을 넣어 두고 빠지는지 본다.
import type { ShareCardData } from '@/components/tarot/TarotShareCard'
import type { CompatShareCardData } from '@/components/compatibility/CompatShareCard'
import type { LifeShareData } from '@/components/calendar/ShareLifeButton'
import type { ReportShareData } from '@/components/report/integrated/viral/ReportShareCard'
import type { ViralSummary } from '@/components/report/integrated/viral/viralArchetype'

export const tarot: ShareCardData = {
  question: 'Will Jessica call me back?',
  spreadTitle: 'Three Card',
  cards: [{ image: '/images/tarot/fool.webp', name: 'The Fool', isReversed: false }],
  keyMessage: 'A new start is near',
  isKo: false,
  qrDataUrl: 'data:image/png;base64,AAAA',
}

export const compat: CompatShareCardData = {
  isKo: false,
  nameA: 'Jessica',
  nameB: 'Michael',
  verdict: 'A balanced mix of pull and friction.',
  verdictTone: 'neutral',
  headline: 'Jessica pulls Michael like a tide',
  score: 82,
  punch: 'Dangerously\ngood together',
  qrDataUrl: 'data:image/png;base64,AAAA',
}

export const life: LifeShareData = {
  isKo: false,
  typeName: 'Late bloomer',
  rangeLabel: '1991–2071',
  headline: 'The real game starts at 42.',
  subline: 'Right now at 34, you are climbing.',
  curve: [40, 55, 70, 62],
  axisLabels: ['1991', '2018', '2044', '2071'],
  markerIndex: 1,
  peakIndex: 2,
}

export const summary: ViralSummary = {
  emoji: '🔥',
  name: 'The Spark',
  subtype: 'Driver',
  oneLiner: 'You light rooms up.',
  edgeLine: null,
  outer: null,
  hashtags: ['#bold'],
  resonant: [],
  partner: null,
  iljuLine: null,
  clash: null,
}

export const report: ReportShareData = {
  summary,
  name: 'Jessica Kim',
  dateLabel: '1991-03-14',
  isKo: false,
}
