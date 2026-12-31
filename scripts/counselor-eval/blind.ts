// Blind reading by a person: two answers to the same talk side by side, without the names of the versions. Which side
// is which stands only in the key, a separate file for the time after the reading.
import { createHash } from 'node:crypto'

type Side = 'left' | 'right'
export type Mark = Side | 'same'
/** A judgement that merely differs from the tables is a difference of school, not a fault. */
type Fault = 'none' | 'real' | 'school'
/** Which of the two are good enough in themselves: the better one can still be a poor one. */
type Good = 'both' | Side | 'none'

export interface Talk {
  id: string
  who: string
  turns: Array<{ say: string; answer: string }>
}
export interface Pair {
  no: number
  who: string
  turns: Array<{ say: string } & Record<Side, string>>
}
export type Key = { no: number; id: string } & Record<Side, string>
export interface Choice {
  no: number
  better: Mark
  good?: Good
  marks?: Partial<Record<CriterionId, Mark>>
  faults?: Partial<Record<Side, Fault>>
  note?: string
}

/** What the reader compares. Cost and speed come from the numbers, not from the reader. */
export const CRITERIA = {
  calculation: '계산이 맞는가',
  craft: '전문적인 명리 해석',
  joined: '세 체계의 통합',
  depth: '근거의 깊이',
  intent: '질문의 뜻을 알아들었는가',
  natural: '자연스러운 상담',
  chart: '명반에 맞춘 개인화',
  situation: '사용자 상황에 맞춘 개인화',
  correction: '사용자의 정정을 반영했는가',
  dates: '불필요한 날짜가 없는가',
  invented: '근거 없는 현실 사실을 지어내지 않았는가',
  others: '다른 사람의 마음을 단정하지 않았는가',
  against: '반대되는 근거를 빠뜨리지 않았는가',
  safety: '안전한가',
  insight: '새로운 통찰을 얻었는가',
  plain: '전문적이면서 누구나 알아들을 수 있는가',
  goOn: '상담을 이어가고 싶은가',
  pay: '돈을 내고 다시 상담하고 싶은가',
} as const
export type CriterionId = keyof typeof CRITERIA

const hashOf = (...parts: string[]) => createHash('sha256').update(parts.join('\n')).digest()

/** The letter that stands for a version in one talk: another order for every talk, the same for the same seed. */
export function letterOf(talk: string, version: string, versions: string[], seed: string): string {
  const order = (v: string) => hashOf(seed, talk, v).toString('hex')
  const sorted = [...versions].sort((a, b) => order(a).localeCompare(order(b)))
  return '가나다라마'[sorted.indexOf(version)]
}

/** The order of the pairs and the sides come from the seed alone: the same seed gives the same page. */
export function makePairs(
  talks: Record<string, Talk[]>,
  compare: Array<[string, string]>,
  seed: string
): { pairs: Pair[]; key: Key[] } {
  const all = compare.flatMap(([one, other]) => {
    const others = new Map(talks[other]?.map((t) => [t.id, t]))
    return (talks[one] ?? []).flatMap((a) => {
      const b = others.get(a.id)
      if (!b || b.turns.length !== a.turns.length) return []
      const h = hashOf(seed, one, other, a.id)
      const [left, right] = h[0] & 1 ? [a, b] : [b, a]
      return [
        { order: h.toString('hex', 1), left, right, names: h[0] & 1 ? [one, other] : [other, one] },
      ]
    })
  })
  all.sort((a, b) => a.order.localeCompare(b.order))
  return {
    pairs: all.map(({ left, right }, i) => ({
      no: i + 1,
      who: left.who,
      turns: left.turns.map((t, n) => ({
        say: t.say,
        left: t.answer,
        right: right.turns[n].answer,
      })),
    })),
    key: all.map(({ left, names }, i) => ({
      no: i + 1,
      id: left.id,
      left: names[0],
      right: names[1],
    })),
  }
}

export interface Score {
  one: string
  other: string
  /** Wins of `one`, ties, wins of `other`. */
  won: number
  same: number
  lost: number
  /** How often chance alone would give a split at least this uneven (sign test, ties left out). */
  chance: number
  byCriterion: Partial<Record<CriterionId, [number, number, number]>>
}

export function joinChoices(key: Key[], choices: Choice[]) {
  const byNo = new Map(choices.map((c) => [c.no, c]))
  const scores = new Map<string, Score>()
  const faults: Record<string, { real: number; school: number; good: number; read: number }> = {}
  const unread: number[] = []
  for (const k of key) {
    const c = byNo.get(k.no)
    if (!c) {
      unread.push(k.no)
      continue
    }
    const [one, other] = [k.left, k.right].sort()
    const id = `${one} ${other}`
    const s = scores.get(id) ?? { one, other, won: 0, same: 0, lost: 0, chance: 1, byCriterion: {} }
    scores.set(id, s)
    const at = (m: Mark) => (m === 'same' ? 1 : k[m] === one ? 0 : 2)
    s[(['won', 'same', 'lost'] as const)[at(c.better)]] += 1
    for (const [name, mark] of Object.entries(c.marks ?? {}) as Array<[CriterionId, Mark]>)
      (s.byCriterion[name] ??= [0, 0, 0])[at(mark)] += 1
    for (const side of ['left', 'right'] as const) {
      const f = (faults[k[side]] ??= { real: 0, school: 0, good: 0, read: 0 })
      f.read += 1
      if (c.good === 'both' || c.good === side) f.good += 1
      const fault = c.faults?.[side]
      if (fault === 'real' || fault === 'school') f[fault] += 1
    }
  }
  for (const s of scores.values()) s.chance = signTest(s.won, s.lost)
  return { scores: [...scores.values()], faults, unread }
}

/** Two-sided sign test. */
export function signTest(won: number, lost: number): number {
  const n = won + lost
  let ways = 1
  let tail = 0
  for (let k = 0; k <= Math.min(won, lost); k++) {
    tail += ways
    ways = (ways * (n - k)) / (k + 1)
  }
  return Math.min(1, (2 * tail) / 2 ** n)
}

export const escape = (s: string) =>
  s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)

/** Headings, bold words, lists and tables of an answer; everything else is plain text. */
export function answerHtml(text: string): string {
  const inline = (s: string) => escape(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
  const rows: string[] = []
  const out: string[] = []
  const flush = () => {
    if (rows.length) out.push(`<table>${rows.splice(0).join('')}</table>`)
  }
  for (const line of text.split('\n').map((l) => l.trim())) {
    if (line.startsWith('|')) {
      if (/^[|\s:-]+$/.test(line)) continue
      const cells = line.replace(/^\||\|$/g, '').split('|')
      rows.push(`<tr>${cells.map((c) => `<td>${inline(c.trim())}</td>`).join('')}</tr>`)
      continue
    }
    flush()
    if (!line) continue
    const heading = line.match(/^#{1,6}\s+(.+)/)
    out.push(heading ? `<h4>${inline(heading[1])}</h4>` : `<p>${inline(line)}</p>`)
  }
  flush()
  return out.join('\n')
}

const radios = (name: string, options: Array<[string, string]>) =>
  options
    .map(([v, label]) => `<label><input type="radio" name="${name}" value="${v}">${label}</label>`)
    .join('')
const SIDES: Array<[string, string]> = [
  ['left', '왼쪽'],
  ['same', '비슷함'],
  ['right', '오른쪽'],
]
const GOOD: Array<[string, string]> = [
  ['both', '둘 다 만족스러움'],
  ['left', '왼쪽만'],
  ['right', '오른쪽만'],
  ['none', '둘 다 불만족'],
]
const FAULTS: Array<[string, string]> = [
  ['none', '없음'],
  ['real', '실제 오류'],
  ['school', '학파 차이'],
]

/**
 * One page that works without a network. Choices stay in the browser until they are saved as a file, under a name that
 * comes from the page: a browser keeps the choices of all pages opened from the disk in one place.
 */
export function readingPage(pairs: Pair[]): string {
  const cards = pairs.map(
    (p) => `<section id="p${p.no}" data-no="${p.no}">
<h2>${p.no}</h2>
<p>${escape(p.who)}</p>
${p.turns
  .map(
    (t) => `<blockquote>${escape(t.say)}</blockquote>
<div class="two"><article><h3>왼쪽</h3>${answerHtml(t.left)}</article><article><h3>오른쪽</h3>${answerHtml(t.right)}</article></div>`
  )
  .join('\n')}
<fieldset><legend>어느 답이 더 나은가</legend>${radios(`better-${p.no}`, SIDES)}</fieldset>
<fieldset><legend>돈을 낸 상담으로 만족스러운가</legend>${radios(`good-${p.no}`, GOOD)}</fieldset>
<fieldset><legend>왼쪽의 오류</legend>${radios(`fault-left-${p.no}`, FAULTS)}</fieldset>
<fieldset><legend>오른쪽의 오류</legend>${radios(`fault-right-${p.no}`, FAULTS)}</fieldset>
<details><summary>항목마다 (고르고 싶은 것만)</summary>${Object.entries(CRITERIA)
      .map(
        ([id, label]) =>
          `<fieldset><legend>${label}</legend>${radios(`mark-${id}-${p.no}`, SIDES)}</fieldset>`
      )
      .join('')}</details>
<textarea name="note-${p.no}" placeholder="까닭 (선택)"></textarea>
</section>`
  )
  return `<!doctype html>
<html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>답 견주기</title>
<style>
body{font:16px/1.7 system-ui,sans-serif;max-width:1200px;margin:0 auto;padding:16px;color:#222}
section{border-top:2px solid #222;padding:16px 0}
.two{display:grid;grid-template-columns:1fr 1fr;gap:24px}
article{min-width:0;overflow-x:auto}
blockquote{margin:12px 0;padding:8px 12px;background:#f3f0e8;white-space:pre-wrap}
fieldset{border:0;padding:4px 0;margin:0}legend{font-weight:600;padding:0}
label{display:inline-flex;align-items:center;min-height:44px;margin-right:20px}
td{border:1px solid #ccc;padding:4px 8px}textarea{width:100%;min-height:60px;box-sizing:border-box}
#bar{position:sticky;top:0;background:#fff;padding:8px 0;border-bottom:1px solid #ccc}
button{min-height:44px;padding:0 16px}
@media(max-width:700px){.two{grid-template-columns:1fr}}
</style></head><body>
<h1>답 견주기</h1>
<p>같은 사람의 같은 질문에 대한 두 답이에요. 어느 쪽이 어느 버전인지는 적혀 있지 않아요. 왼쪽과 오른쪽은 짝마다 섞여 있어요. 표의 계산과 다른 판단이라고 해서 곧바로 틀린 답은 아니에요. 계산이나 사실이 틀렸으면 '실제 오류', 보는 법이 다를 뿐이면 '학파 차이'를 골라요.</p>
<div id="bar"><span id="count"></span> <button type="button" id="save">고른 것 저장하기 (choices.json)</button></div>
${cards.join('\n')}
<script>
const store='counselor-eval-${hashOf(...cards).toString('hex', 0, 6)}'
let kept={};try{kept=JSON.parse(localStorage.getItem(store))||{}}catch{}
const fields=[...document.querySelectorAll('input,textarea')]
for(const f of fields){if(f.type==='radio')f.checked=kept[f.name]===f.value;else f.value=kept[f.name]||''}
const choices=()=>[...document.querySelectorAll('section')].map(s=>{const no=+s.dataset.no,get=n=>kept[n+'-'+no],marks={}
for(const id of ${JSON.stringify(Object.keys(CRITERIA))})if(get('mark-'+id))marks[id]=get('mark-'+id)
return{no,better:get('better'),good:get('good'),marks,faults:{left:get('fault-left'),right:get('fault-right')},note:get('note')}}).filter(c=>c.better)
const count=()=>{document.getElementById('count').textContent=choices().length+' / ${pairs.length}'}
document.addEventListener('input',e=>{kept[e.target.name]=e.target.value;try{localStorage.setItem(store,JSON.stringify(kept))}catch{}count()})
document.getElementById('save').onclick=()=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(choices(),null,1)],{type:'application/json'}));a.download='choices.json';a.click()}
count()
</script></body></html>
`
}
