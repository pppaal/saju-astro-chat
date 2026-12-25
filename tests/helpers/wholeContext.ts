/**
 * 상담 자료를 나뉘기 전의 한 덩어리로 — 하루하루의 표(dayTables)와 행성만의 줄(skyDetail)은 질문이 부를 때만
 * 가지만, 사실이 맞는지 보는 테스트는 코드가 보낼 수 있는 줄 전부를 한자리에서 읽는다. 값은 바꾸지 않고
 * 제자리(## TIMING 안, 고른 때 앞)에 되돌려 놓을 뿐이다.
 */
import { buildDestinyContext as build } from '@/lib/destiny/counselorContext'

const TRANSITS = /^(?:transits|트랜짓) \(.*\):$/m
const TIMING = /^## (?:TIMING|타이밍)/m
const PICKED = /\n\n(?=## (?:PICKED|계산이 고른))/

/** 첫 줄(머리말)을 뗀다. */
const body = (block: string) => block.slice(block.indexOf('\n') + 1)

export function wholeDaily(parts: {
  daily: string
  dayTables?: string
  skyDetail?: string
}): string {
  const { daily, dayTables = '', skyDetail = '' } = parts
  const at = dayTables.search(/^## (?:DAILY|일진)/m)
  const days = at < 0 ? '' : dayTables.slice(at)
  const planets = (at < 0 ? dayTables : dayTables.slice(0, at)).trim()
  const lines = planets ? body(planets).split('\n') : []
  // 빠른 천체의 트랜짓 줄은 느린 천체의 줄과 같은 머리말 아래로.
  const head = lines.findIndex((l) => TRANSITS.test(l))
  let end = head + 1
  while (head >= 0 && end < lines.length && lines[end].startsWith('  ')) end++
  const rows = head < 0 ? [] : lines.splice(head, end - head)
  let text = daily
  if (rows.length) {
    const m = TRANSITS.exec(text)
    if (m) {
      const into = m.index + m[0].length
      text = `${text.slice(0, into)}\n${rows.slice(1).join('\n')}${text.slice(into)}`
    } else lines.push(...rows)
  }
  const extra = [...lines, ...(skyDetail ? [body(skyDetail)] : [])].join('\n')
  const timing = TIMING.exec(text)
  if (extra && timing) {
    const stop = text.indexOf('\n\n## ', timing.index + 1)
    const into = stop < 0 ? text.trimEnd().length : stop
    text = `${text.slice(0, into)}\n${extra}${text.slice(into)}`
  }
  if (days) {
    const picked = PICKED.exec(text)
    const into = picked ? picked.index : text.trimEnd().length
    text = `${text.slice(0, into)}\n\n${days}${text.slice(into)}`
  }
  return text
}

/** buildDestinyContext 와 같되 daily 가 전부를 담는다. */
export async function buildWholeContext(...args: Parameters<typeof build>) {
  const split = await build(...args)
  return { ...split, daily: wholeDaily(split) }
}

/** 궁합: 행성만의 줄을 == Timing == 의 커플 달마다 앞에 되돌려 놓은 첫 블록. */
export function wholeCoupleContext(parts: {
  cachedUserContext: string
  skyDetail?: string
}): string {
  if (!parts.skyDetail) return parts.cachedUserContext
  const lines = body(parts.skyDetail).split('\n')
  let text = parts.cachedUserContext
  for (const who of ['A', 'B']) {
    // '나머지 느린 트랜짓' 줄은 늘 싣는 줄의 바로 뒤로.
    const at = lines.findIndex((l) =>
      new RegExp(`^${who} (?:other slow transits|나머지 느린 트랜짓) \\(`).test(l)
    )
    if (at < 0) continue
    let end = at + 1
    while (end < lines.length && lines[end].startsWith('  ')) end++
    const rows = lines.splice(at, end - at).slice(1)
    text = text.replace(
      new RegExp(`(^${who} (?:slow transits|느린 트랜짓) \\(.*\\):\\n(?:  .*\\n)+)`, 'm'),
      (m) => `${m}${rows.join('\n')}\n`
    )
  }
  const months = text.search(/^== (?:COUPLE MONTHS|커플 달마다)/m)
  return months < 0
    ? `${text}\n${lines.join('\n')}`
    : `${text.slice(0, months)}${lines.join('\n')}\n${text.slice(months)}`
}
