/**
 * 엔진이 붙이던 좋다·나쁘다 라벨을 찾는 패턴 — 상담사 두 곳(운명·궁합)의 '라벨이 모델에 닿지 않는다'
 * 테스트가 함께 쓴다.
 *
 * 왜: 예전 판정(supportive/mixed/pressing/steady, love+ work- …)은 합과 충을 더하고 뺀 것이라 그 시기가
 * 차트에 필요한 기운을 가져오는지를 보지 않았고, 그 라벨 위에 쓴 답은 어둡게 기울었다. 이제 상담사는
 * 계산된 사실만 받고 저울질을 직접 한다.
 */
export type LabelLang = 'en' | 'ko'

/** 톤, 이유 말, 영역 표시(+ - ±), 다시 묶은 구간의 이름. */
export const ENGINE_LABELS: Record<LabelLang, RegExp> = {
  en: /\b(?:supportive|pressing|steady|mixed|verdicts?|jolt|strain(?:ed)?|friction|warmth|no help|heavy runs?|hard stretch(?:es)?|weak start|weak for new starts)\b|\bpressure (?:in|and warmth)\b|\bact \d{4}-|\b(?:love|work|home|ideas|you)[+±-](?=[\s,·]|$)/im,
  ko: /순함|섞임|버거움|버거운|잔잔함|잔잔한 마찰|흔들림|삐걱임|마찰|온기|도움 없음|움직일 때 \d{4}-|무거운 구간|힘든 구간|판정|새 시작 약함|새로 시작하기엔 약함|에 (?:압박|도움)|(?:연애|일|집|나 자신|계획)[+±-](?=[\s,·]|$)/m,
}

/** 커플 표에만 있던 라벨 — 두 사람을 묶은 판정과 코드가 쓴 요약 줄. */
export const COUPLE_LABELS: Record<LabelLang, RegExp> = {
  en: /decided in code|\bsummary\b|\bpressed\b|\bhardest\b|\bopen run\b|\bcommit\b|\btie shaken\b|\bboth[+±-]|\b[AB][+±-](?=[\s,·|]|$)/im,
  ko: /코드가 (?:내림|판정)|요약|눌림|눌린|무난|둘다|예민|자리 잡기|묶인 자리|(?:^|[\s|·])[AB][+±-](?=[\s,·|]|$)/m,
}

/** 라벨이 있으면 그 자리의 글(어디서 샜는지 바로 보이게), 없으면 null. */
export function labelHit(text: string, ...patterns: RegExp[]): string | null {
  for (const re of patterns) {
    const m = text.match(re)
    if (m) return text.slice(Math.max(0, m.index! - 70), m.index! + 70)
  }
  return null
}
