'use client'

// 오늘의 카드를 따로 떼어 부르는 문(TarotTableLoader 와 같은 이유). 스위치가 꺼져 있으면 받지 않는다.

import dynamic from 'next/dynamic'

const DailyCard = dynamic(() => import('./DailyCard'))

export function DailyCardLoader() {
  return <DailyCard />
}
