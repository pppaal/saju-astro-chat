'use client'

// 테이블을 따로 떼어 부르는 문. 페이지(서버 컴포넌트)가 TarotTable 을 바로 부르면, 스위치가 꺼져
// 있어도 테이블의 JS · CSS 가 오늘의 /tarot 에 딸려 간다. 여기서 부르면 화면에 그릴 때만 받는다.

import dynamic from 'next/dynamic'

const TarotTable = dynamic(() => import('./TarotTable'))

export function TarotTableLoader({ nonce }: { readonly nonce?: string }) {
  return <TarotTable nonce={nonce} />
}
