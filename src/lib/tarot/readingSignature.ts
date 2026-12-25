// 리딩 한 건의 이름표 — 이 탭의 해석 캐시 · 끊긴 스트림 이어받기 · 저장 시도 횟수의 키.
//
// 질문까지 넣는다. 스프레드와 카드만으로 만들면, 같은 탭에서 새로 물었는데 같은 카드가 나왔을 때
// 옛 질문의 리딩이 그대로 뜨고 저장된다.

/** 32-bit FNV-1a. 질문은 해시로만 넣는다 — 이 값은 요청 헤더로도 나가 한글이 들어가면 안 된다. */
function questionHash(question: string): string {
  let h = 0x811c9dc5
  for (let i = 0; i < question.length; i++) {
    h = Math.imul(h ^ question.charCodeAt(i), 0x01000193)
  }
  return (h >>> 0).toString(36)
}

export function buildReadingSignature(
  spreadId: string,
  drawnCards: ReadonlyArray<{ card: { id: number }; isReversed: boolean }>,
  question: string
): string {
  const cards = drawnCards.map((dc) => `${dc.card.id}:${dc.isReversed ? 'r' : 'u'}`).join('|')
  return `${spreadId}:${cards}:${questionHash(question.trim())}`
}
