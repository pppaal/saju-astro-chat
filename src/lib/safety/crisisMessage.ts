// The help text, apart from the word list in crisis.ts: the browser shows the same words as the
// server without loading that list.

/**
 * Plain-text crisis reply with suicide-prevention hotlines. Both languages list both lines
 * (US 988 · KR 109): the site is EN-only and serves US users, while the chat answers a Korean
 * message in Korean (chatReplyLang), so a Korean speaker in the US must still see 988.
 * KR 109 is the unified suicide-prevention line since 2024-01-01 (it replaced 1393).
 * 두 언어 모두 미국 988 · 한국 109 를 함께 적는다 — 한국어로 묻는 미국 사용자가 걸 수 있는 번호를 잃지 않게.
 * 한국 자살예방상담전화는 2024-01-01 부터 109 하나로 통합됐다(옛 1393).
 */
export function crisisMessage(locale: string): string {
  const ko = String(locale || 'en')
    .toLowerCase()
    .startsWith('ko')
  return ko
    ? '많이 힘드신 것 같아요. 지금 마음이 무겁다면 운세 풀이보다 먼저 연락해 주세요 — 미국은 988(전화·문자), 한국은 109(자살예방상담전화), 둘 다 24시간 무료예요. 혼자 견디지 않으셔도 돼요 — 지금 한 통의 전화가 큰 도움이 됩니다.'
    : "It sounds like you're carrying a lot right now. If things feel heavy, please reach out before anything else — call or text 988 (US) or 109 (KR), free and available 24/7. You don't have to go through this alone; one call right now can really help."
}

const HELP_TEXTS = [crisisMessage('en'), crisisMessage('ko')]

/**
 * What a browser may keep of a conversation: everything except the help answers and the messages
 * they answered. A chat loaded from the account has no `help` mark, so the text counts as well.
 */
export function withoutHelpTurns<T extends { role: string; content: string; help?: string }>(
  messages: readonly T[]
): T[] {
  const isAnswer = (m?: T) => m?.role === 'assistant' && HELP_TEXTS.includes(m.content)
  return messages.filter(
    (m, i) => !m.help && !isAnswer(m) && !(m.role === 'user' && isAnswer(messages[i + 1]))
  )
}
