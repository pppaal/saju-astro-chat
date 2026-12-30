/**
 * Reading a must-tell list back (src/lib/destiny/mustTell): every fact of it is looked up in the printed
 * tables of the same request, with rules written here and not taken from the code that writes the list.
 * One set of rules for Korean and English: the words of a fact are the words of its table row.
 */
const GROUPS: Readonly<Record<string, readonly string[]>> = {
  비겁: ['비견', '겁재'],
  식상: ['식신', '상관'],
  재성: ['정재', '편재'],
  관성: ['정관', '편관'],
  인성: ['정인', '편인'],
  Companion: ['Companion', 'Rob Wealth'],
  Output: ['Eating God', 'Hurting Officer'],
  Wealth: ['Direct Wealth', 'Indirect Wealth'],
  Officer: ['Direct Officer', 'Seven Killings'],
  Resource: ['Direct Resource', 'Indirect Resource'],
}
/** The letters of Wood, Fire, Earth, Metal and Water. */
const ELEMENT_OF = ['甲乙寅卯', '丙丁巳午', '戊己辰戌丑未', '庚辛申酉', '壬癸亥子']
const MONTHS =
  'January February March April May June July August September October November December'.split(' ')
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
/** '2029년 8월' / 'August 2029' as '2029-08'; '2025년쯤' / 'around 2025' as '2025'. */
function stamp(text: string): string {
  const ko = /(\d{4})년(?: (\d+)월)?/.exec(text)
  if (ko) return ko[2] ? `${ko[1]}-${ko[2].padStart(2, '0')}` : ko[1]
  const en = /(?:([A-Z][a-z]+) )?(\d{4})/.exec(text)
  if (!en) return '?'
  const month = MONTHS.indexOf(en[1] ?? '') + 1
  return month ? `${en[2]}-${String(month).padStart(2, '0')}` : en[2]
}

export interface TellLine {
  topic: string
  text: string
}
export const linesOf = (list: string): TellLine[] =>
  list
    .split('\n')
    .slice(1)
    .map((row) => {
      const [, topic, text] = /^- (.+?): (.+)$/.exec(row) ?? []
      if (!topic) throw new Error(`not a line of the list: ${row}`)
      return { topic, text }
    })
export const isTime = ({ topic }: TellLine) =>
  /^(?:(?:또 다른 )?좋은 때|(?:또 )?조심할 때|(?:Another )?good time|(?:Another )?time to be)/i.test(
    topic
  )

/** '2028년 5월 4일' / 'May 4, 2028' as a day; a month without a day is its first or its last day. */
function dayOf(text: string, year: string, last: boolean): string {
  const ko = /(?:(\d{4})년 )?(\d+)월(?: (\d+)일)?/.exec(text)
  const en = /([A-Z][a-z]+)(?: (\d{1,2})(?!\d))?(?:,? (\d{4}))?/.exec(text)
  const [y, m, d] = ko
    ? [ko[1] ?? year, Number(ko[2]), ko[3]]
    : [en?.[3] ?? year, MONTHS.indexOf(en?.[1] ?? '') + 1, en?.[2]]
  const day = Number(d ?? (last ? new Date(Date.UTC(Number(y), m, 0)).getUTCDate() : 1))
  return `${y}-${String(m).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}
/** First and last day of the time a line names. */
export function seasonDays({ text }: TellLine, today: string): [string, string] {
  const said = text.split(' / ')[0]
  const inner = /\((.+)\)$/.exec(said)?.[1] ?? said
  const [from, to] = inner.split(/~| to /)
  // '2027년 봄(3월~5월)' has its year before the months, 'March to May 2027' after them.
  const year = (/[가-힣]/.test(said) ? /\d{4}/.exec(said) : /\d{4}/.exec(to ?? ''))?.[0] ?? '?'
  return /^now to |지금부터/.test(said)
    ? [today, dayOf(to ?? inner, year, true)]
    : [dayOf(from, year, false), dayOf(to, year, true)]
}
/** First and last month of it. */
export const seasonOf = (line: TellLine, today: string): [string, string] => {
  const [from, to] = seasonDays(line, today)
  return [from.slice(0, 7), to.slice(0, 7)]
}

type Owner = '' | '{A}' | '{B}'

/** The facts of a list that the tables do not hold. */
export function notInTables(list: string, tables: string, today: string): string[] {
  const blocks = tables.split(/\n\n+/)
  // '수 0(월·일지 안에 숨어 있음)': the count is the fact, the long list has the words beside it.
  const counted = (s: string) =>
    s.replace(/\([연월일시·]+지 안에 숨어 있음\)| \(hidden inside the [a-z·]+ branch(?:es)?\)/g, '')
  const ownText = (who: Owner) =>
    counted(who ? blocks.filter((b) => b.startsWith(`[${who}: `)).join('\n\n') : tables)
  const cache = new Map<Owner, string>()
  const own = (who: Owner) => cache.get(who) ?? (cache.set(who, ownText(who)), cache.get(who)!)
  const row = (who: Owner, pattern: string) => new RegExp(`^(?:${pattern})`, 'm').exec(own(who))
  const between = (pattern: string) => new RegExp(`^(?:${pattern})`, 'm').exec(tables)

  /** The birth pillars: letters, two ten gods, hidden stems, stars. */
  const pillars = (who: Owner) =>
    [
      ...own(who).matchAll(
        /^(연|월|일|시|year|month|day|hour)주?: (([一-鿿])[一-鿿])\S*(?: [^|]*)? \| (.+?) \/ (.+?) \| (.+?) \| .+? \| .+? \| (.+)$/gm
      ),
    ].map((m) => ({
      k: m[1],
      pair: m[2],
      gods: [m[4], m[5]],
      hidden: m[6].split(', ').map((x) => [x[0], x.slice(2)]),
      stars: m[7].split(', '),
    }))
  const isDay = (k: string) => k === '일' || k === 'day'

  /** Every rule: the words of the fact, then where the table has them. */
  const rules: ReadonlyArray<readonly [RegExp, (m: RegExpExecArray, who: Owner) => unknown]> = [
    [/^(?:일간|Day Master) (.+)$/, ([, x], w) => row(w, `(?:일간|Day Master): ${esc(x)} \\|`)],
    [
      /^(?:strength )?(극신약|신약|중화|신강|극신강|very weak|weak|balanced|strong|very strong)$/,
      ([, x], w) => row(w, `.*\\| (?:신강약|strength): ${x}(?: \\||$)`),
    ],
    [/^(?:(?=\S+격$)|structure )(.+)$/, ([, x], w) => row(w, `.*(?:격국|structure): ${esc(x)}$`)],
    [
      /^(?:일주|day pillar) (.+)$/,
      ([, x], w) => row(w, `(?:일주|day): ${esc(x)} \\| (?:일간|Day Master) /`),
    ],
    [
      /^(?:(연|월)주|(year|month) pillar) (\S\S\(\S+\)|\S\S [A-Z]\w+ [A-Z]\w+ [A-Z]\w+) (.+)\/(.+)$/,
      ([, ko, en, x, up, down], w) =>
        row(w, `${en ?? `${ko}주`}: ${esc(x)} \\| ${up} / ${down} \\|`),
    ],
    [
      /^(?:일지|day branch) (\S)(?: (?:Rat|Ox|Tiger|Rabbit|Dragon|Snake|Horse|Goat|Monkey|Rooster|Dog|Pig))? (.+)$/,
      ([, x, god], w) => pillars(w).some((p) => isDay(p.k) && p.pair[1] === x && p.gods[1] === god),
    ],
    [
      /^(?:세 기둥에 )?(..) (\d)개\((.+)\)$|^(\w+) stars? (\d) \((.+)\)(?: in the three known pillars)?$/,
      (m, w) => {
        const [name, n, each] = [m[1] ?? m[4], Number(m[2] ?? m[5]), m[3] ?? m[6]]
        const seen = pillars(w)
          .flatMap((p) => (isDay(p.k) ? [p.gods[1]] : p.gods))
          .filter((g) => GROUPS[name].includes(g))
        const split = GROUPS[name]
          .filter((g) => seen.includes(g))
          .map((g, _, all) => (all.length > 1 ? `${g} ${seen.filter((x) => x === g).length}` : g))
        return seen.length === n && split.sort().join('·') === each.split('·').sort().join('·')
      },
    ],
    [
      /^(?:세 기둥에 )?(..) 지장간에만 (.)주 (\S) (..)$|^(\w+) star only hidden: (\S) (.+) in the (\w+) pillar(?: in the three known pillars)?$/,
      (m, w) => {
        const [name, k, stem, god] = m[1] ? [m[1], m[2], m[3], m[4]] : [m[5], m[8], m[6], m[7]]
        const all = pillars(w)
        const open = all.flatMap((p) => (isDay(p.k) ? [p.gods[1]] : p.gods))
        return (
          !open.some((g) => GROUPS[name].includes(g)) &&
          GROUPS[name].includes(god) &&
          all.some((p) => p.k === k && p.hidden.some(([s, g]) => s === stem && g === god))
        )
      },
    ],
    [
      /^(?:세 기둥에 )?(..) 글자 없음$|^no (\w+) star(?: in the three known pillars)?$/,
      (m, w) =>
        !pillars(w).some((p) =>
          [...p.gods, ...p.hidden.map(([, g]) => g)].some((g) => GROUPS[m[1] ?? m[2]].includes(g))
        ),
    ],
    [
      /^(?:용신|helpful element) (\S+)$/,
      ([, x], w) => row(w, `(?:용신|Helpful element): ${x}(?: ?\\(.*?\\))?(?: \\||$)`),
    ],
    [
      /^(?:오행|elements) ((?:\S+ \d ?){5})$/,
      ([, x], w) =>
        row(
          w,
          `(?:오행|Elements counted) ?\\(.*?\\): ${x.trim().replace(/(\d) /g, '$1, ')}(?:$| )`
        ),
    ],
    [
      /^(지금 |다음 )?대운 (\d{4}년.*)~(\d{4}년.*?) (\S\S\(\S+\)) (.+)$|^(next )?ten-year cycle( now)? (.+ \d{4}) to (.+ \d{4}) (\S\S .+? .+? \S+) (.+)$/,
      (m, w) => {
        const [now, next] = [m[1] === '지금 ' || m[7], m[1] === '다음 ' || m[6]]
        const [from, to, x, gods] = m[2] ? m.slice(2, 6) : m.slice(8, 12)
        const hit = row(
          w,
          `\\d+~\\S+ \\| (${stamp(from)}\\S*)~(${stamp(to)}\\S*) \\| ${esc(x)} \\| ${gods} \\|`
        )
        return (
          hit &&
          (!now || (hit[1] <= today && today <= hit[2])) &&
          (!next ||
            (hit[1] > today && Number(hit[1].slice(0, 4)) - Number(today.slice(0, 4)) <= 11))
        )
      },
    ],
    [
      /^(?:대운 (\d+~\d+세)|ten-year cycle ages (\d+~\d+)) (\S\S(?:\(\S+?\))?) ([^(]+?)(?: ?\((.+)\))?$/,
      ([, ko, en, x, gods, why], w) => {
        const hit = row(w, `${ko ?? en} \\| \\S+ \\| ${esc(x)}[^|]* \\| ${gods} \\| .+`)
        return hit && reasons(why, hit[0], w)
      },
    ],
    [
      /^(?:세운|year) (\d{4}) (\S\S(?:\(\S+?\))?) ([^(]+?)(?: ?\((.+)\))?$/,
      ([, y, x, gods, why], w) => {
        const hit = row(w, `${y} (?:age )?\\d+세? \\| ${esc(x)} \\| ${gods}(?: \\|.+|$)`)
        return hit && reasons(why, hit[0], w)
      },
    ],
    // 짝을 뜻하는 글자가 오는 해 — 그 글자만.
    [
      /^(?:세운 )?(\d{4}) (\S\S(?:\(\S+?\))?) (.+)$/,
      ([, y, x, gods], w) => {
        const hit = row(w, `${y} (?:age )?\\d+세? \\| ${esc(x)} \\| ([^|/]+)/([^|]+) \\|`)
        return hit && gods.split('/').every((g) => [hit[1], hit[2].trim()].includes(g))
      },
    ],
    [
      /^(상승점|중천점|Ascendant|Midheaven)(?: in)? (\S+)$/,
      ([, x, sign], w) => row(w, `(?:.* \\| )?${x}: ${sign} `),
    ],
    [
      /^(\S+?)하우스 시작 (\S+?)(?:\(.+?에 (.+)\))?$|^house (\d+) starts in (\w+)(?: \((.+) in house \d+\))?$/,
      (m, w) => {
        const [n, sign, inside] = m[1] ? [m[1], m[2], m[3]] : [m[4], m[5], m[6]]
        return (
          row(w, `(?:하우스 시작|House cusps)[^:]*: (?:.*, )?${n} ${sign} `) &&
          (!inside || inside.split(/·| and /).every((x) => houseOf(x, w) === n))
        )
      },
    ],
    [
      /^(\d+)하우스에 (.+)$|^(.+) in house (\d+)$/,
      (m, w) => {
        const [n, inside] = m[1] ? [m[1], m[2]] : [m[4], m[3]]
        // 'Sun in Leo in house 12' 는 행성의 자리다.
        if (/ in /.test(inside)) return planetRow(inside, n, w)
        return inside.split(/·| and /).every((x) => houseOf(x, w) === n)
      },
    ],
    [
      /^(\S+성|태양|달) (\S+자리(?:나 \S+자리)?)(?: (\d+)하우스)?$|^(\w+) in ([A-Z]\w+(?: or [A-Z]\w+)?)$/,
      (m, w) => planetRow(m[1] ? `${m[1]} in ${m[2]}` : `${m[4]} in ${m[5]}`, m[3], w),
    ],
    [
      /^(\S+?) (?:in )?(\S+?) ?\((?:그날|from) (\d\d:\d\d)(?:부터| that day)\)$/,
      ([, x, sign, at], w) =>
        row(
          w,
          `${x}: ${sign} [^|]+\\| .*(?:그날 ${at}부터 ${sign}|in ${sign} from ${at} that day)`
        ),
    ],
    [
      /^(\S+)-(\S+) (합|육분|사각|삼각|대립|conjunction|sextile|square|trine|opposition)$/,
      ([, x, y, aspect], w) =>
        row(w, `(?:각도|Aspects)[^:]*: (?:.*, )?${x}-${y} ${aspect}(?:\\(\\d+°\\))? \\d`),
    ],
    // 목성이 그 하우스를 지나는 해 — 해마다 표의 마지막 칸.
    [
      /^(?:트랜짓 (목성) (\d+)하우스 (.+)년|transiting (Jupiter) in house (\d+) in (.+))$/,
      (m, w) => {
        const [body, n, years] = m[1] ? m.slice(1, 4) : m.slice(4, 7)
        return years
          .split(/·| and /)
          .every((y) =>
            row(w, `${y} (?:age )?\\d+세? \\|.* ${body} (?:\\d+→)*${n}(?:→\\d+)*(?:,|$)`)
          )
      },
    ],
    [
      /^(?:프로펙션 (\d+)세 (\S+) (\S+) (\S+)|yearly house \(profection\) at age (\d+) (house \d+) (\w+) ruled by (\w+))$/,
      (m, w) => {
        const [age, n, sign, ruler] = m[1] ? m.slice(1, 5) : m.slice(5, 9)
        return row(w, `${age}세? \\| ${n} \\| ${sign} \\| ${ruler}$`)
      },
    ],
    [
      /^(.+ (?:회귀|return)) (.+)$/,
      ([, x, when], w) =>
        row(w, `(?:\\[.*(?:일생의 회귀|RETURNS OF A LIFETIME)\\].*[:,] |.*, )${x} ${stamp(when)}-`),
    ],
    [
      /^(?:트랜짓|transiting) (\S+) (?:(\S+) (합|육분|사각|삼각|대립)|(conjunction|sextile|square|trine|opposition) (\S+))$/,
      ([, x, koTo, koAspect, enAspect, enTo], w) =>
        transit(w, x, koTo ?? enTo, koAspect ?? enAspect).length,
    ],
    [
      /^((?:[연월일시]·?)+ .+|(?:(?:year|month|day|hour)·?)+ .+)$/,
      ([, x], w) => row(w, `(?:원국 합충|Relations inside the chart): (?:.*, )?${esc(x)}(?:,|$)`),
    ],
    [
      /^(.+?) ?\(((?:(?:[연월일시]주|(?:year|month|day|hour) pillar)(?:·| and )?)+)\)$/,
      ([, star, where], w) => {
        const at = pillars(w).filter((p) => p.stars.includes(star))
        const said = where.split(/·| and /).map((x) => x.replace(/주$| pillar$/, ''))
        return at.map((p) => p.k).join() === said.join()
      },
    ],
    // ─── 두 사람 ───
    [
      /^(\{[AB]\})에게 (\{[AB]\})의 일 (\S) (\S+)$|^(\{[AB]\})'s day stem (\S) is (.+) for (\{[AB]\})$/,
      (m) =>
        m[1]
          ? between(`${esc(m[1])}의 일간 .에게 ${esc(m[2])}의 기둥: .*일 ${m[3]}. ${m[4]}/`)
          : between(
              `${esc(m[5])}'s pillars for ${esc(m[8])}'s Day Master .: .*day ${m[6]}. ${m[7]}/`
            ),
    ],
    [
      /^\{A\} (\S+ \S) - \{B\} (\S+ \S) (.+)$/,
      ([, x, y, kinds]) => {
        const met = between(
          `(?:\\{A\\}의 글자 - 만나는 \\{B\\}의 글자|\\{A\\}'s letters - \\{B\\}'s letters that meet): (?:.*, )?${x} - ${y} ([^,\\n]+)(?:,|$)`
        )
        return met && kinds.split('·').every((k) => met[1].split('·').includes(k))
      },
    ],
    [
      /^\{A\} (\S+) - \{B\} (\S+) (\w+|[가-힣]+)$/,
      ([, x, y, aspect]) =>
        between(`(?:.*, )?${x}-${y} ${aspect}(?:\\(\\d+°\\))? \\d`) &&
        tables.includes(`${x}-${y} ${aspect}`),
    ],
    [
      /^(\{[AB]\}) (?:용신|helpful element) (\S+?) ?\((\{[AB]\})(?: 오행에| has) (\S+) (\d)\)$/,
      ([, a, el, b, same, n]) =>
        el === same &&
        row(a as Owner, `(?:용신|Helpful element): ${el}`) &&
        row(b as Owner, `(?:오행|Elements counted) ?\\(.*?\\): (?:.*, )?${el} ${n}(?:,|$| )`),
    ],
    [
      /^(\{[AB]\})의 (.+)은 (\{[AB]\})의 (\d+)하우스$|^(\{[AB]\})'s (.+) in (\{[AB]\})'s house (\d+)$/,
      (m) => {
        const [guest, names, host, n] = m[1] ? m.slice(1, 5) : m.slice(5, 9)
        const line = between(
          `(?:${esc(guest)}의 행성이 드는 ${esc(host)}의 하우스|${esc(guest)}'s planets in ${esc(host)}'s houses): .+`
        )
        return (
          line &&
          names.split(/·| and /).every((x) => new RegExp(`[ ,]${x} ${n}(?:,|$)`).test(line[0]))
        )
      },
    ],
    [
      /^(\S{3} (?:삼합|trine).+)$/,
      ([, x]) => {
        const flat = (s: string) => s.replace(/, /g, '·')
        return flat(tables).includes(flat(x))
      },
    ],
  ]
  function houseOf(body: string, who: Owner) {
    return row(who, `${body}: [^|]+\\| (?:house )?(\\d+)(?:하우스)? \\|`)?.[1]
  }
  function planetRow(text: string, house: string | undefined, who: Owner) {
    const [body, sign] = text.split(' in ')
    const [first, second] = sign.split(/나 | or /)
    const hit = row(who, `${body}: ${first} .*`)
    return (
      hit &&
      (!second || hit[0].includes(second)) &&
      (house ? houseOf(body, who) === house : !houseOf(body, who))
    )
  }
  /** The exact days of one slow planet to one birth planet. */
  function transit(who: Owner, planet: string, to: string, aspect?: string): string[] {
    const block =
      own(who).match(/^\[.*(?:트랜짓|TRANSITS).*\n[\s\S]*?(?=\n\n|$(?![\s\S]))/m)?.[0] ?? ''
    const line = new RegExp(`^${planet}: (.+)$`, 'm').exec(block)?.[1] ?? ''
    return line
      .split(' / ')
      .filter((x) => x.startsWith(`${to} ${aspect ?? ''}`))
      .flatMap((x) => x.match(/\d{4}-\d\d-\d\d/g) ?? [])
  }
  /** '未 토 구신·일 戌 형' — the role of a letter, or a relation of that row. */
  function reasons(why: string | undefined, line: string, who: Owner): boolean {
    return (why?.split('·') ?? []).every((said) => {
      // '丁 화 용신 2026년에도' — 그 앞 해의 간지에도 같은 오행이 있다.
      const [, x, ko, en] = /^(.+?)(?: (\d{4})년에도| as in (\d{4}))?$/.exec(said)!
      if (ko ?? en) {
        const pair = row(who, `${ko ?? en} (?:age )?\\d+세? \\| (\\S)(\\S)`)
        const same = (c: string) => ELEMENT_OF.find((all) => all.includes(c))?.includes(x[0])
        if (!pair || !(same(pair[1]) || same(pair[2]))) return false
      }
      const role = /^\S (\S+) (.+)$/.exec(x)
      const name = role?.[2] === 'helpful element' ? 'Helpful element' : role?.[2]
      if (role && row(who, `.*${name}: ${role[1]}`)) return true
      // 표는 같은 글자인 기둥을 붙여 적는다('일·시 甲 충').
      const [, day, letter, kind] = /^(일|day) (\S) (.+)$/.exec(x) ?? []
      return !!day && new RegExp(`${day}(?:·\\S+)? ${letter} [^,|]*${esc(kind)}`).test(line)
    })
  }

  const lost: string[] = []
  for (const line of linesOf(list)) {
    const [season, ...rest] = isTime(line)
      ? line.text.split(' / ')
      : [null, ...line.text.split(' / ')]
    const span = season && seasonOf(line, today)
    for (const half of rest) {
      let who: Owner = ''
      for (const raw of half.replace(/^(?:사주|점성|Saju|Astrology) /, '').split(', ')) {
        const said = /^(\{[AB]\}) (?!용신|helpful element|\S+(?: \S)? - \{B\})(.+)$/.exec(raw)
        if (said) who = said[1] as Owner
        const text = said ? said[2] : raw
        if (/^(?:이 밖에도 있음|among others)$/.test(text)) {
          const named = half.split(', ').length - 1
          if (new Set(pillars(who).flatMap((p) => p.stars)).size <= named) lost.push(raw)
          continue
        }
        const day =
          /^(\d{4}-\d\d-\d\d) ?\((\S+)-(\S+)\)$/.exec(text) ??
          /^(\d{4}년 \d+월쯤|around \w+ \d{4}) ?\((\S+)-(\S+)\)$/.exec(text)
        if (day) {
          const when = /^\d{4}-/.test(day[1]) ? day[1] : stamp(day[1])
          const inSeason = span && when.slice(0, 7) >= span[0] && when.slice(0, 7) <= span[1]
          if (!inSeason || !transit(who, day[2], day[3]).some((d) => d.startsWith(when)))
            lost.push(raw)
          continue
        }
        const hit = rules.some(([words, find]) => {
          const m = words.exec(text)
          return m && find(m, who)
        })
        if (!hit) lost.push(`${line.topic}: ${raw}`)
      }
    }
  }
  return lost
}
