// 뽑은 클래리파이어 카드를 채팅에 보낼 문장으로 만든다. 카드 데이터(78장)와 따로 둔다 —
// 채팅 화면은 문장만 필요하고, 카드 데이터는 뽑는 창(ClarifierCardModal)이 열 때 들어온다.

export interface ClarifierCard {
  name: string
  nameKo?: string
  image: string
  isReversed: boolean
}

// 채팅 사용자 메시지로 보낼 텍스트 — 카드 이름·방향 + 카드 그림(markdown
// 이미지). MarkdownMessage 의 img 컴포넌트가 채팅 버블 안에 카드를 그려
// 사용자가 어떤 카드가 떴는지 한눈에 본다. AI 지시문은 realtime route
// 시스템 프롬프트가 "🃏 보충 카드 패턴 감지 시 같은 톤으로 한 단락
// 보충 해석" 으로 처리하므로 사용자 버블엔 따로 안 넣는다.
export function buildClarifierUserMessage(card: ClarifierCard, language: 'ko' | 'en'): string {
  const isKo = language === 'ko'
  const displayName = isKo && card.nameKo ? card.nameKo : card.name
  const reversedTag = card.isReversed ? (isKo ? ' (역방향)' : ' (reversed)') : ''
  const header = isKo
    ? `🃏 보충 카드 한 장을 더 뽑았어요: **${displayName}${reversedTag}**`
    : `🃏 One more clarifier card drawn: **${displayName}${reversedTag}**`

  return `${header}\n\n![${displayName}](${card.image})`
}

/** 위 문장 앞머리와 카드. 그림은 예전에 저장된 문장엔 없다. */
const NOTE =
  /^🃏 (?:One more clarifier card drawn|보충 카드 한 장을 더 뽑았어요): \*\*([^*]+)\*\*(?:\s*!\[([^\]]*)\]\((\/[^)\s]+)\))?/u

/** 위 문장을 다시 카드로 읽는다 — 채팅 화면은 이름과 그림만 보여 준다. 다른 글이면 null. */
export function readClarifierUserMessage(
  text: string
): { title: string; name: string; image?: string; isReversed: boolean } | null {
  const [, title, alt, image] = text.trim().match(NOTE) ?? []
  if (!title) return null
  return { title, name: alt || title, image, isReversed: /\((?:reversed|역방향)\)$/.test(title) }
}
