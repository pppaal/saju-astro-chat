'use client'

import { Button } from '@/components/site/Button'
import { TextLink } from '@/components/site/TextLink'
import { useCardLook } from '@/components/tarot/cards/CardLook'
import { ChoiceList } from '@/components/tarot/ChoiceWindow'
import { START_WORDS } from '@/components/tarot/startWords'
import type { Spread } from '@/lib/tarot/tarot.types'
import { CARD_COLORS, type CardColor } from '../constants'
import styles from '../reading.module.css'
import { READING_WORDS } from '../words'
import { StageTop } from './StageTop'

interface DeckSelectorProps {
  spreadInfo: Spread
  selectedColor: CardColor
  userTopic: string
  language: string
  isGuestUser: boolean
  signInUrl: string
  onColorSelect: (color: CardColor) => void
  onStartReading: () => void
}

/** The first step for somebody who came by a link: which card backs lie on the table. */
export default function DeckSelector({
  spreadInfo,
  selectedColor,
  userTopic,
  language,
  isGuestUser,
  signInUrl,
  onColorSelect,
  onStartReading,
}: DeckSelectorProps) {
  const locale = language === 'ko' ? 'ko' : 'en'
  const words = READING_WORDS[locale]
  const cards = spreadInfo.cardCount || 3
  // The ink deck has one back only.
  const hasBacks = useCardLook() === 'painted'
  return (
    <>
      <StageTop
        title={hasBacks ? words.backs.title : words.pick.title(cards)}
        lead={hasBacks ? words.backs.lead(cards) : undefined}
        asked={{ label: words.asked, question: userTopic }}
      />
      <div className={styles.backs}>
        {hasBacks && (
          <ChoiceList
            title={words.backs.title}
            choices={CARD_COLORS.map((deck) => ({
              id: deck.id,
              label: locale === 'ko' ? deck.nameKo : deck.name,
              picture: deck.backImage,
            }))}
            value={selectedColor.id}
            onPick={(id) => {
              const deck = CARD_COLORS.find((color) => color.id === id)
              if (deck) onColorSelect(deck)
            }}
          />
        )}
        <Button onClick={onStartReading} data-testid="tarot-start-reading">
          {words.backs.go(cards)}
        </Button>
        {isGuestUser && (
          <p className={styles.note}>
            {START_WORDS[locale].guest} <TextLink href={signInUrl}>{words.signIn}</TextLink>
          </p>
        )}
      </div>
    </>
  )
}
