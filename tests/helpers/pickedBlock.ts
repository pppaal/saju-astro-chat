/**
 * 상담 데이터의 '계산이 고른 때' 블록 — 떼어 내고, 줄로 읽고, 표에 적힌 글만으로 다시 센다.
 *
 * 다시 세는 쪽은 엔진 코드를 쓰지 않는다: 평생 표 · 해마다 표 · 앞으로 몇 달의 영어 줄('Fire burdening/Earth
 * helper · home: lightly joined, work: joined …')을 읽어 규칙대로 더한다. 그래서 고른 줄이 표와 어긋나면 걸린다.
 */
import type { LabelLang } from './engineLabels'

export const PICKED_HEAD: Record<LabelLang, string> = {
  en: '## PICKED BY THE CALCULATION',
  ko: '## 계산이 고른 때',
}
/** 고른 줄에만 있어도 되는 말 — 표는 사실만 적는다. */
export const JUDGED_WORDS: Record<LabelLang, RegExp> = {
  en: /\b(?:hardest|the best (?:ten|year|of)|best time|on the (?:good|harder) side|equal times|(?:good|hard) (?:year|time)|to take with care|more goes their way|a little (?:easier|more care)|leaning neither way|go easy|best day)\b/i,
  ko: /가장 (?:좋은|힘든|조심할) (?:10년|해|때|날)|(?:좋은|힘이 드는) 편|잘 풀리기 쉬운|조금 더 (?:수월한|챙길)|조심(?:할|해서 갈)|치우치지 않|견주어 볼 해/,
}

/** 블록(없으면 '')과 그것을 뺀 나머지 글. 블록은 제목 줄부터 다음 '## ' 앞까지다. */
export function cutPicked(text: string, lang: LabelLang): { block: string; rest: string } {
  const at = text.indexOf(`${PICKED_HEAD[lang]} (`)
  if (at < 0) return { block: '', rest: text }
  const next = text.indexOf('\n## ', at)
  const end = next < 0 ? text.length : next
  return { block: text.slice(at, end).trimEnd(), rest: text.slice(0, at) + text.slice(end) }
}

// ─── 표의 영어 줄 다시 세기 ─────────────────────────────────────────────────────────────

export interface Counted {
  pillar: string
  all: number
  money: number
  isVoid: boolean
  /** 자리 하나에 맞부딪침이 둘(천간과 지지) 든 곳 — 시주(plans)는 세지 않는다. */
  big: string[]
  /** 충 없이 약한 부딪힘만 있는 곳. */
  light: string[]
  love: string[]
  /** 천간과 지지 — 십성과 그 오행이 이 사람에게 하는 일(+1 · 0 · −1). */
  gods: Array<{ god: string; role: number }>
}
const ROLE: Record<string, number> = {
  balancing: 1,
  helper: 1,
  neither: 0,
  burdening: -1,
  rival: -1,
}
const GOD: Record<string, number> = {
  Companion: -1,
  'Rob Wealth': -1,
  'Eating God': 1,
  'Hurting Officer': 1,
  'Indirect Wealth': 1,
  'Direct Wealth': 1,
}
const LOVE_SIGNS = ['partner star', 'seat union', 'seat clash', 'peach blossom']

/** 표의 한 줄('… 丁未 40 (Rob Wealth/Hurting Officer): Fire burdening/Earth helper · …') → 점수. */
export function recount(row: string): Counted {
  const pillar = /[甲乙丙丁戊己庚辛壬癸][子丑寅卯辰巳午未申酉戌亥]/.exec(row)![0]
  const gods = /\(([A-Z][A-Za-z ]+)\/([A-Z][A-Za-z ]+)/.exec(row)!.slice(1)
  const facts = row.slice(row.indexOf(': ') + 2).split(' · ')
  const roles = [...facts[0].matchAll(/(?:Wood|Fire|Earth|Metal|Water) ([a-z]+)( x2)?/g)].flatMap(
    ([, role, twice]) => (twice ? [ROLE[role], ROLE[role]] : [ROLE[role]])
  )
  if (roles.length !== 2 || roles.some((r) => r === undefined)) throw new Error(`roles: ${row}`)
  const favor = roles[0] + roles[1]
  const areas = new Map<string, string[]>()
  for (const [, area, said] of row.matchAll(
    /(?:· |, )(home|work|close ties|self|plans): ([^,·]+)/g
  ))
    areas.set(area, said.trim().split(' + '))
  const touch = (area: string) =>
    (areas.get(area) ?? []).reduce((sum, w) => {
      if (/^(?:lightly )?joined/.test(w)) return sum + 1
      if (w === 'opposed x2') return sum - 2
      if (w === 'opposed') return sum - 1
      if (w === 'lightly opposed') return sum - 0.5
      throw new Error(`area word '${w}' in: ${row}`)
    }, 0)
  const god = (g: string) => GOD[g.trim()] ?? 0
  return {
    pillar,
    all: favor + touch('home') + touch('work') + touch('close ties') + touch('self'),
    money: favor + god(gods[0]) + god(gods[1]) + touch('work'),
    isVoid: /· void /.test(row),
    big: [...areas]
      .filter(([area, said]) => area !== 'plans' && said.includes('opposed x2'))
      .map(([area]) => area),
    light: [...areas]
      .filter(
        ([, said]) => said.includes('lightly opposed') && !said.some((w) => /^opposed/.test(w))
      )
      .map(([area]) => area),
    love: LOVE_SIGNS.filter((s) => row.includes(s)),
    gods: gods.map((g, i) => ({ god: g.trim(), role: roles[i] })),
  }
}

/** 제목으로 시작하는 표의 줄들(제목 줄은 뺀다). */
export const tableRows = (text: string, head: string): string[] => {
  const at = text.indexOf(`${head} (`)
  if (at < 0) return []
  const body = text.slice(text.indexOf('\n', at) + 1)
  return body.split(/\n(?=## )|\n\n/)[0].split('\n')
}

// ─── 고른 줄 읽기 ───────────────────────────────────────────────────────────────────────

/** 블록의 부분 — 부분의 제목 첫 말 → 그 아래 '- ' 줄들. */
export function pickedParts(block: string): Map<string, string[]> {
  const parts = new Map<string, string[]>()
  let now: string[] = []
  for (const line of block.split('\n').slice(1)) {
    if (line.startsWith('- ')) now.push(line)
    else parts.set(line.split(' (')[0], (now = []))
  }
  return parts
}
