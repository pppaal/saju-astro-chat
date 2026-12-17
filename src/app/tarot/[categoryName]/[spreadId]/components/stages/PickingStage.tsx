import React from 'react'
import type { Spread } from '@/lib/tarot/tarot.types'
import type { CardColor } from '../../constants'
import type { GameState } from '../../types'
import { CardPickingScreen } from '@/components/tarot/CardPickingScreen'

export interface PickingStageProps {
  language: string
  spreadInfo: Spread
  selectedColor: CardColor
  selectedIndices: number[]
  selectionOrderMap: Map<number, number>
  gameState: GameState
  isSpreading: boolean
  handleCardClick: (index: number) => void
  handleRedraw: () => void
  userTopic?: string
  /** 카드 화면 위에 겹쳐 띄울 것 — 비로그인 '고른 카드는 저장해 뒀어요' 패널(FX-01). */
  overlay?: React.ReactNode
}

export function PickingStage({
  language,
  spreadInfo,
  selectedColor,
  selectedIndices,
  selectionOrderMap,
  gameState,
  isSpreading,
  handleCardClick,
  handleRedraw,
  userTopic,
  overlay,
}: PickingStageProps) {
  return (
    <>
      <CardPickingScreen
        locale={language}
        spreadInfo={spreadInfo}
        selectedColor={selectedColor}
        selectedIndices={selectedIndices}
        selectionOrderMap={selectionOrderMap}
        gameState={gameState}
        isSpreading={isSpreading}
        onCardClick={handleCardClick}
        onRedraw={handleRedraw}
        userTopic={userTopic}
      />
      {overlay}
    </>
  )
}
