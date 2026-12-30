/** 자미두수의 어긋남 — 궁의 주성, 10년과 한 해가 놓이는 궁. 순수. */
import type { Hit } from './calendar'
import type { ZiweiFacts } from './facts'
import type { Sentence } from './text'
import type { AnswerLang } from './types'
import type { Who } from './who'
import {
  animalLexicon,
  BRANCH,
  BRANCH_READING,
  pairWord,
  palaceLexicon,
  palaceWord,
  starLexicon,
  starWord,
  STEM,
  STEM_READING,
  stemOfEn,
} from './words'

/** 맞은편에서 빌려 오는 별과 견주는 말은 보지 않는다. */
const BORROWED: Readonly<Record<AnswerLang, RegExp>> = {
  ko: /맞은편|빌려|건너편|마주/,
  en: /\bopposite|borrow|across from\b/i,
}
interface Patterns {
  /** 궁 … 별들 — 두 번째 묶음에서 별을 찾는다. */
  palaceStars: RegExp
  /** 별 … 궁. */
  starPalace: RegExp
  /** 궁 바로 뒤의 별 — '재백궁 천동' · '관록궁의 태양'. */
  beside: RegExp
  star: RegExp
  palace: RegExp
  /** 궁의 간지 — '명궁은 癸丑(계축)' · 'Spouse Palace stands on Yang Wood Dog'. */
  pair: RegExp
  /** 해가 놓이는 궁. */
  year: RegExp
  /** 10년이 놓이는 궁 — 앞에서 말한 기간과 짝짓는다. */
  decade: RegExp
}
const AT_EN = "(?:your|his|her|the|its|[A-Z][a-z]+'s)"
function patterns(lang: AnswerLang): Patterns {
  const palace = palaceLexicon(lang).source
  const star = starLexicon(lang).source
  if (lang === 'ko')
    return {
      palaceStars: new RegExp(
        `(${palace})\\)?(?:\\([^)]{1,40}\\))?(?:에|에는|에도|엔)\\s((?:(?!${palace}|없|있|놓|앉|모여|밝|흐리|어둡)[^.!?;|]){1,70})(?=있|놓|앉|모여|밝|흐리|어둡)`,
        'g'
      ),
      starPalace: new RegExp(
        `(?<![가-힣])(${star})(?:\\([^)]{1,30}\\))?(?:이|가|은|는|도)\\s(?:[가-힣]{1,6}\\s)?(${palace})에\\s?(?:있|놓|앉)`,
        'g'
      ),
      beside: new RegExp(
        `(${palace})\\)?(?:\\([^)]{1,40}\\))?의?\\s(${star})(?=[^가-힣]|이|가|과|와|은|도|에)`,
        'g'
      ),
      star: new RegExp(`(?<![가-힣])(${star})(?=[^가-힣]|이|가|과|와|은|도|까지)`, 'g'),
      palace: new RegExp(palace, 'g'),
      pair: new RegExp(
        `(${palace})\\)?(?:\\([^)]{1,40}\\))?(?:은|는|이|가|의)?\\s(?:(${STEM}${BRANCH})|${STEM_READING}${BRANCH_READING}\\((${STEM}${BRANCH})\\))`,
        'g'
      ),
      year: new RegExp(
        `(?<![~∼–-]\\s?|부터\\s)((?:19|20)\\d\\d)년(?:\\s한\\s해)?(?:은|는|이|가|에는|엔|의)\\s(?:자미두수(?:에서|로)(?:는)?\\s)?(?:[가-힣]{1,5}\\s)?(${palace})(?=에\\s놓|의 해|에 있|,|\\(|이에|이고)`,
        'g'
      ),
      decade: new RegExp(
        `(${palace})(?=\\)?(?:\\([^)]{1,40}\\))?(?:에\\s(?:놓|있|들)|이에|이고|,\\s[^.]{1,30}10년|의\\s10년|$|\\s\\|))`,
        'g'
      ),
    }
  return {
    palaceStars: new RegExp(
      `\\b(${palace})\\)?(?:\\s\\([^)]{1,40}\\)|(?:,|\\sin\\sZi)(?:(?!${palace})[^.!?;|]){1,80}?,?)?\\s(?:also\\s|now\\s)?(?:has|holds|contains|carries)\\s((?:(?!${palace}|\\b(?:but|while|which|because|no)\\b)[^.!?;|]){1,70})`,
      'g'
    ),
    starPalace: new RegExp(
      `\\b(${star})(?:\\sstar)?(?:\\s\\([^)]{1,40}\\)|,(?:(?!${palace}|${star})[^.!?;|]){1,60},)?,?\\s(?:(?:is|sits|stands)\\s(?:[a-z]+\\s)?)?in\\s${AT_EN}\\s(${palace})`,
      'g'
    ),
    beside: new RegExp(`\\b(${palace}):?\\s(${star})\\b`, 'g'),
    star: new RegExp(`\\b(${star})\\b`, 'g'),
    palace: new RegExp(`\\b${palace}`, 'g'),
    pair: new RegExp(
      `\\b(${palace})\\s(?:is|stands\\son|sits\\son)\\s(?:an?\\s|the\\s)?(Yin|Yang)\\s(Wood|Fire|Earth|Metal|Water)\\s(${animalLexicon('en').source})`,
      'g'
    ),
    year: new RegExp(
      `(?<!(?:to|through|–|—|-)\\s?)\\b((?:19|20)\\d\\d)\\s(?:sits|falls|stands|lands|is)\\sin\\s${AT_EN}\\s(${palace})`,
      'g'
    ),
    decade: new RegExp(`\\b(?:in|on|to)\\s${AT_EN}\\s(${palace})`, 'g'),
  }
}
const PATTERNS: Readonly<Record<AnswerLang, Patterns>> = { ko: patterns('ko'), en: patterns('en') }

/** 때 · 사화 · 다른 사람의 말 — 이런 문장의 별은 타고난 궁에 있지 않을 수 있다. */
const MOVING: Readonly<Record<AnswerLang, RegExp>> = {
  ko: /\d|올해|내년|그해|이해|한 해|이달|10년|표시|화록|화권|화과|화기|옮|지나|들어오|별과|다른/,
  en: /\d|\b(?:year|month|week|decade|now|this|next|until|from|Ji|Lu|Quan|Ke|gain|snag|control|moves?|passes|transit|unlike|instead)\b/i,
}
/** 점성에도 있는 이름. */
const SKY_STARS: Readonly<Record<AnswerLang, ReadonlySet<string>>> = {
  ko: new Set(['taiyang']),
  en: new Set(['taiyang', 'taiyin']),
}

const TEN_YEARS: Readonly<Record<AnswerLang, RegExp>> = {
  ko: /10년|십\s?년|대한/,
  en: /\bten[- ]years?\b|\bdecade\b|\bperiod\b/i,
}
const YEARS: Readonly<Record<AnswerLang, RegExp>> = {
  ko: /(?<!\d)((?:19|20)\d\d)년?\s?(?:부터|에서|[~∼–-])\s?((?:19|20)\d\d)(?!\d)/g,
  en: /(?<!\d)((?:19|20)\d\d)\s?(?:to|through|–|—|-)\s?((?:19|20)\d\d)(?!\d)/g,
}
const AGES: Readonly<Record<AnswerLang, RegExp>> = {
  ko: /(?<!\d)(\d{1,2})(?:세)?\s?(?:부터|에서|[~∼–-])\s?(\d{1,2})세/g,
  en: /(?:\bages?\s|\bfrom\s|\bturn\s)(\d{1,2})\s?(?:to|through|–|—|-)\s?(\d{1,2})(?!\d)/g,
}
/** 궁을 말하기 바로 앞에서 말한 10년 — 이 글자 수를 넘으면 딴 이야기다. */
const FAR = 110

export function ziweiHits(s: Sentence, who: Who, lang: AnswerLang): Hit[] {
  const out: Hit[] = []
  const { text } = s
  const P = PATTERNS[lang]
  const palaceId = (w: string) => palaceLexicon(lang).idOf(w)
  const starId = (w: string) => starLexicon(lang).idOf(w)
  const seen = new Set<string>()
  const judgeStar = (star: string, palace: string, at: number, end: number) => {
    const known = who(at).map((p) => p.ziwei)
    if (!known.length || known.some((z) => !z)) return
    const fits = (z: ZiweiFacts) =>
      [palace, z.opposite[palace]].some((id) => z.stars[id]?.includes(star))
    if (known.some((z) => fits(z as ZiweiFacts)) || seen.has(`${star}${palace}`)) return
    seen.add(`${star}${palace}`)
    const homes = known.map(
      (z) => Object.entries((z as ZiweiFacts).stars).find(([, stars]) => stars.includes(star))?.[0]
    )
    out.push({
      kind: 'palace_star',
      data: `${starWord(star, lang)}: ${[...new Set(homes)].map((id) => palaceWord(id ?? '', lang)).join(' / ')}`,
      at,
      end,
    })
  }
  if (!BORROWED[lang].test(text)) {
    for (const m of text.matchAll(P.palaceStars))
      for (const x of m[2].matchAll(P.star))
        judgeStar(starId(x[1]), palaceId(m[1]), m.index, m.index + m[0].length)
    for (const m of text.matchAll(P.starPalace))
      judgeStar(starId(m[1]), palaceId(m[2]), m.index, m.index + m[0].length)
    for (const m of text.matchAll(P.beside))
      judgeStar(starId(m[2]), palaceId(m[1]), m.index, m.index + m[0].length)
    // 궁을 말한 문장의 다른 별 — 말한 궁과 그 맞은편 어디에도 없을 때. 때를 말하는 문장은 궁이 옮겨 다닌다.
    if (!MOVING[lang].test(text)) {
      const palaces = [...text.matchAll(P.palace)].map((x) => ({ id: palaceId(x[0]), at: x.index }))
      for (const x of text.matchAll(P.star)) {
        const before = palaces.filter((p) => p.at < x.index)
        const star = starId(x[1])
        const known = who(x.index).map((p) => p.ziwei)
        const lives = (z: ZiweiFacts | null) =>
          !z ||
          palaces.some((p) => [p.id, z.opposite[p.id]].some((id) => z.stars[id]?.includes(star)))
        if (!before.length || SKY_STARS[lang].has(star) || !known.length || known.some(lives))
          continue
        const p = before.at(-1)!
        judgeStar(star, p.id, p.at, x.index + x[0].length)
      }
    }
    // 표의 줄 — 궁 하나를 적은 칸의 바로 옆 칸이 별의 이름으로 시작할 때.
    s.cells?.forEach((cell, i) => {
      const palaces = [...cell.matchAll(new RegExp(palaceLexicon(lang).source, 'g'))]
      const next = s.cells?.[i + 1]
      if (palaces.length !== 1 || !next || cell.search(P.star) >= 0) return
      if (!new RegExp(`^${starLexicon(lang).source}`).test(next)) return
      const at = text.indexOf(next)
      for (const x of next.split(/[(:]/)[0].matchAll(P.star))
        judgeStar(starId(x[1]), palaceId(palaces[0][0]), at, at + next.length)
    })
  }

  for (const m of text.matchAll(P.pair)) {
    const said =
      lang === 'ko' ? (m[2] ?? m[3]) : `${stemOfEn(m[2], m[3])}${animalLexicon('en').idOf(m[4])}`
    const known = who(m.index).map((p) => p.ziwei?.pairs[palaceId(m[1])])
    if (known.length && known.every((x) => x !== undefined && x !== said))
      out.push({
        kind: 'palace_pair',
        data: [...new Set(known)].map((x) => pairWord(x as string, lang)).join(' / '),
        at: m.index,
        end: m.index + m[0].length,
      })
  }

  const judgeTime = (
    of: (z: ZiweiFacts) => string | undefined,
    palace: string,
    at: number,
    end: number
  ) => {
    const known = who(at).map((p) => (p.ziwei ? of(p.ziwei) : undefined))
    if (!known.length || known.some((x) => x === undefined || x === palace)) return
    out.push({
      kind: 'palace_time',
      data: [...new Set(known)].map((x) => palaceWord(x as string, lang)).join(' / '),
      at,
      end,
    })
  }
  for (const m of text.matchAll(P.year))
    judgeTime(
      (z) => z.years.find((y) => y.year === Number(m[1]))?.palace,
      palaceId(m[2]),
      m.index,
      m.index + m[0].length
    )
  const places = [...text.matchAll(P.decade)]
  if (places.length === 1 && TEN_YEARS[lang].test(text)) {
    const m = places[0]
    const before = s.paragraph.slice(0, s.start + m.index)
    const last = (re: RegExp) => {
      const x = [...before.matchAll(re)].at(-1)
      return x && before.length - x.index <= FAR ? ([Number(x[1]), Number(x[2])] as const) : null
    }
    const [years, ages] = [last(YEARS[lang]), last(AGES[lang])]
    if (years || ages)
      judgeTime(
        (z) =>
          z.decades.find(
            (d) =>
              (!years || (d.fromYear === years[0] && d.toYear === years[1])) &&
              (!ages || (d.fromAge === ages[0] && d.toAge === ages[1]))
          )?.palace,
        palaceId(m[1]),
        m.index,
        m.index + m[0].length
      )
  }
  return out
}
