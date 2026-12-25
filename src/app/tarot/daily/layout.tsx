import type { ReactNode } from 'react'
import { DailyCardLoader } from '@/components/tarot/table/DailyCardLoader'
import { tarotTableEnabled } from '@/lib/tarot/table/flag'

export { generateMetadata } from './dailyMeta'

// 새 타로 테이블이 켜져 있으면 오늘의 카드도 같은 잉크 카드로. 꺼져 있으면 page.tsx 그대로다.
export default function DailyTarotLayout({ children }: { children: ReactNode }) {
  return tarotTableEnabled() ? <DailyCardLoader /> : children
}
