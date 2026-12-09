/**
 * 공유 헤드라인 길이 제한 — 단어·문장 중간에서 자르지 않는다.
 *
 * 월 공유 카드는 총평(약 450~520자)을 .slice(0, 260) 으로 잘라 "…one ac" 처럼 단어
 * 중간에서 끊긴 문장이 클립보드·/r/[token] 에 그대로 나갔다(캘린더 감사 ai-text-11).
 * max 안의 마지막 문장 끝(. ! ? 。 또는 요./다.)에서 자르고 '…' 를 붙인다. 문장 끝이
 * 너무 앞(max 의 25% 미만)이면 마지막 공백에서 자른다. 순수 함수.
 */
export function trimHeadline(text: string, max: number): string {
  const t = text.trim()
  if (t.length <= max) return t
  const head = t.slice(0, max)
  let cut = -1
  const re = /[.!?。](?=\s|$)/g
  for (let m = re.exec(head); m; m = re.exec(head)) cut = m.index + 1
  if (cut >= max * 0.25) return `${head.slice(0, cut).trimEnd()} …`
  const sp = head.lastIndexOf(' ')
  const body = (sp > 0 ? head.slice(0, sp) : head).replace(/[\s,;:—–-]+$/, '')
  return `${body}…`
}
