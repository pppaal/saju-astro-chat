/**
 * 이어쓰기 이음매 보정 — prefill 을 못 쓰는 모델(Sonnet 4.6)용.
 *
 * prefill 이어쓰기에선 모델이 잘린 글자 바로 다음 토큰(보통 앞 공백 포함, 예 " will")
 * 부터 쓰므로 그냥 이어 붙이면 됐다. prefill 을 거부하는 모델은 "잘린 답 + 이어 쓰라는
 * user 턴" 으로 보내는데, 새 답은 어디서 잘렸는지(단어 경계인지 단어 중간인지)를 글자
 * 단위로 맞추기 어렵다. 그래서 지시문(CONTINUATION_USER_INSTRUCTION)이 "직전 답의
 * 마지막 몇 단어를 글자 그대로 다시 쓰고 이어서 써라" 를 요구하고, 앱은 새 회차의 앞부분
 * (SEAM_HOLD_CHARS 자)을 잠깐 모았다가 이 함수로 겹친 부분을 잘라 낸다. 겹침이 정확하면
 * 단어 중간 절단("transf" → "your transformation")도, 단어 경계("career" →
 * "your career will")도 글자 단위로 정확히 이어진다.
 *
 * 규칙 (순서대로, 순수 함수):
 *  1. 겹침 제거: 새 텍스트 앞부분이 앞 텍스트 끝(또는 끝 공백을 뗀 끝)과 MIN_OVERLAP 자
 *     이상 같으면 가장 긴 겹침만큼 버린다.
 *  2. 잘린 단어 재작성: 겹침이 없고 앞 텍스트가 단어 글자로 끝나며, 새 텍스트가 그 끝
 *     단어로 시작하면 그 부분을 버린다 ("transf" + "transformation" → "ormation").
 *  3. 공백: 앞 텍스트가 공백으로 끝나면 새 텍스트의 앞 공백을 버린다(중복 방지).
 *  4. 겹침도 재작성도 없고, 앞 텍스트가 문장부호/닫는 기호로 끝나고 새 텍스트가 글자·숫자로
 *     시작하면 공백 하나를 넣는다 ("spring." + "Next" → "spring. Next"). 글자로 끝난
 *     경우엔 넣지 않는다 — 단어 중간 절단과 구분할 수 없어서다(지시문이 겹침을 요구하므로
 *     정상 경로는 1·2 에서 끝난다). 한글 끝에도 넣지 않는다.
 */

/** 이음매 판단을 위해 새 회차 앞부분을 모으는 길이(자). 이만큼은 잠깐 늦게 흘러간다. */
export const SEAM_HOLD_CHARS = 160

const MIN_OVERLAP = 6
const MAX_OVERLAP = 400

function longestOverlap(prevEnd: string, next: string): number {
  const maxK = Math.min(MAX_OVERLAP, prevEnd.length, next.length)
  for (let k = maxK; k >= MIN_OVERLAP; k--) {
    if (prevEnd.endsWith(next.slice(0, k))) return k
  }
  return 0
}

export function joinContinuationSeam(prev: string, next: string): string {
  if (!next || !prev) return next
  const prevEndsWithSpace = /\s$/.test(prev)

  // 1. 겹침 제거 — 원문 끝, 그리고 끝 공백을 뗀 끝 둘 다 본다.
  let k = longestOverlap(prev, next)
  if (k > 0) return next.slice(k)
  if (prevEndsWithSpace) {
    k = longestOverlap(prev.replace(/\s+$/, ''), next)
    if (k > 0) return next.slice(k).replace(/^\s+/, '')
  }

  // 2. 잘린 단어 재작성 (앞 텍스트가 단어 글자로 끝날 때만)
  if (!prevEndsWithSpace) {
    const tail = prev.match(/[\p{L}\p{N}]+$/u)?.[0]
    if (tail && next.length > tail.length && next.startsWith(tail)) {
      return next.slice(tail.length)
    }
  }

  // 3. 공백 중복 방지
  if (prevEndsWithSpace) return next.replace(/^\s+/, '')

  // 4. 문장부호/닫는 기호 뒤에 빠진 공백 보충
  if (/[.!?,;:…)\]”’]$/.test(prev) && /^[\p{L}\p{N}"“‘(]/u.test(next)) {
    return ' ' + next
  }
  return next
}
