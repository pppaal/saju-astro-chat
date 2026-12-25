'use client'

// 클래리파이어 카드 한 장을 창으로 보여주고, 사용자가 확인하면 본 채팅에 해석 요청 메시지로
// 흘려보낸다. 운명/궁합/타로 followup 셋 다 같은 창을 쓴다 — 카드는 창이 열리는 순간 뽑힌다.

import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/site/Button'
import { Dialog } from '@/components/site/Dialog'
import tarotDeck from '@/lib/tarot/data'
import { drawClarifierCard, type ClarifierCard } from '@/lib/tarot/drawClarifierCard'
import { CardFace } from './cards/CardFace'
import styles from './clarifier.module.css'

interface ClarifierCardModalProps {
  isOpen: boolean
  onClose: () => void
  onConfirm: (card: ClarifierCard) => void
  lang: 'ko' | 'en'
  /** 이미 깔린 카드 이름들 — 보충 카드가 이 중 하나와 겹치지 않게 제외. */
  excludeCardNames?: string[]
}

const WORDS = {
  en: { title: 'One more card', reversed: 'Reversed', read: 'Read this card', leave: 'Close' },
  ko: { title: '한 장 더', reversed: '역방향', read: '이 카드로 해석 받기', leave: '닫기' },
}

export default function ClarifierCardModal({
  isOpen,
  onClose,
  onConfirm,
  lang,
  excludeCardNames,
}: ClarifierCardModalProps) {
  const [card, setCard] = useState<ClarifierCard | null>(null)

  // 제외 목록은 ref 로 최신값 보관 — 아래 draw effect 는 isOpen 전환에만 반응해야
  // 하고(열 때 1회 draw), 부모가 매 렌더 새 배열을 넘겨도 재추첨되면 안 된다.
  // ref 갱신은 렌더 중이 아니라 effect 에서(렌더 중 ref 변경 금지). draw effect
  // 보다 먼저 선언해, isOpen 이 true 로 바뀌는 렌더에서 draw 전에 ref 가 최신화됨.
  const excludeRef = useRef<string[]>(excludeCardNames ?? [])
  useEffect(() => {
    excludeRef.current = excludeCardNames ?? []
  })

  // 열릴 때마다 새 카드를 뽑는다. 닫히면 다음에 열 때를 위해 비운다.
  useEffect(() => {
    setCard(isOpen ? drawClarifierCard(excludeRef.current) : null)
  }, [isOpen])

  if (!isOpen || !card) return null

  const words = WORDS[lang]
  return (
    <Dialog
      title={words.title}
      onClose={onClose}
      actions={
        <>
          <Button
            onClick={() => {
              onConfirm(card)
              onClose()
            }}
          >
            {words.read}
          </Button>
          <Button kind="second" onClick={onClose}>
            {words.leave}
          </Button>
        </>
      }
    >
      <div className={styles.card}>
        <CardFace
          cardId={tarotDeck.find(({ name }) => name === card.name)?.id ?? -1}
          alt=""
          size="large"
          reversed={card.isReversed}
          first
        />
        <p>
          {(lang === 'ko' && card.nameKo) || card.name}
          {card.isReversed && <small>{words.reversed}</small>}
        </p>
      </div>
    </Dialog>
  )
}
