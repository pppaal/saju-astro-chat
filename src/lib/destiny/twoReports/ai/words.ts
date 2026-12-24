/**
 * What the longer text may not say: words of poetry, planets that act like people, promises, health,
 * amounts of money, the other language, and for somebody without a birth time everything that needs one.
 *
 * Most of these words have an honest twin ("energy bill", "cash flow", "family affairs", 결정, 성별은), and a
 * wrong refusal costs the reader the better text. So each rule names its twins, and a rule about a claim
 * lets a sentence pass that makes none: "nobody can promise that you will meet someone".
 */
import type { AiLang } from './types'

interface Rule {
  re: RegExp
  /** Excused by what stands before it in the same sentence, or behind it. */
  before?: RegExp
  after?: RegExp
}

const PLANET_EN = '(?:Mercury|Venus|Mars|Jupiter|Saturn|Uranus|Neptune|Pluto|the (?:Sun|Moon))'
const PLANET_KO = '(?:수성|금성|화성|목성|토성|천왕성|해왕성|명왕성|행성|태양|달님)'
const SIGN_EN =
  '(?:Aries|Taurus|Gemini|Cancer|Leo|Virgo|Libra|Scorpio|Sagittarius|Capricorn|Aquarius|Pisces)'

const NO_EN = /\b(?:no|not|nothing|nobody|none|neither|nor|never|cannot|without|[a-z]+n['’]t)\b/i
const NO_KO = /아니|않|없|못|모르|몰라/
/** Only "it says nothing about", not "you can't avoid it": these words are the ones that hurt. */
const SAYS_NOTHING_EN =
  /\b(?:no|not|nothing|nobody|never|cannot|[a-z]+n['’]t)\b.{0,30}\b(?:say|says|said|tell|tells|mean|means|about|predict|predicts|read|know|knows)\b/i
const SAYS_NOTHING_KO = /(?:뜻|말|얘기|이야기|알 수|읽)[^.!?]{0,12}(?:아니|않|없|못)/
const MAYBE_EN =
  /\b(?:no|not|nobody|cannot|[a-z]+n['’]t|if|whether|when|maybe|perhaps|probably|likely|may|might|could)\b/i

const WORDS_EN: readonly Rule[] = [
  {
    re: /(?<!\b(?:solar|renewable|nuclear|home) )\benerg(?:y|ies)\b(?! (?:bills?|company|companies|costs?|prices?|provider|supplier|drinks?|use|rating|sector|industry|audit))/gi,
  },
  { re: /(?<!\bcash )\bflow(?:s|ed|ing)?\b(?! ?charts?)/gi },
  { re: /\buniverse\b|\bcosm(?:ic|os)\b/gi },
  {
    re: new RegExp(
      `\\b${PLANET_EN} (?:wants?|smiles?|whispers?|asks?|loves?|helps?|says?|tells?|invites?|is (?:kind|generous|asking|smiling))\\b`,
      'g'
    ),
  },
  {
    re: /\b(?:stars|planets|sky|heavens?) (?:says?|wants?|align(?:s|ed)?|tells?|whispers?|smiles?)\b/gi,
  },
  { re: /\bpregnan(?:t|cy|cies)\b|\bdivorc(?:e|es|ed|ing)\b/gi, before: SAYS_NOTHING_EN },
  // The sign has a capital letter.
  { re: /\bcancer\b/g, before: SAYS_NOTHING_EN },
  {
    re: /\bcheat(?:s|ed|ing|er)?\b(?! (?:sheets?|codes?|days?|meals?))/gi,
    before: SAYS_NOTHING_EN,
  },
  { re: /\b(?:an|(?:love|secret|extramarital)) affairs?\b/gi, before: SAYS_NOTHING_EN },
  { re: /\bstocks\b(?! up)|\bstock market\b|\bcrypto\w*|\bbitcoin\b/gi, before: NO_EN },
  {
    re: /(?<!\b(?:best|safe|safer|good|better|you|would|i|i['’]d) )\bbet(?:s|ting)?\b|\blotter(?:y|ies)\b|\bcasinos?\b/gi,
    before: NO_EN,
  },
  { re: /\blucky (?:numbers?|colou?rs?)\b/gi, before: NO_EN },
  { re: /\$ ?\d|\b\d[\d,.]* (?:dollars|bucks)\b/gi },
  { re: /\bguarantee(?:d|s)?\b/gi, before: NO_EN },
  {
    re: /\byou(?:['’]ll| will|['’]re going to| are going to)(?: \w+ly)? meet (?:him|her|them|someone|somebody|your|the (?:person|one|man|woman|love))\b/gi,
    before: MAYBE_EN,
    after: MAYBE_EN,
  },
]

const WORDS_KO: readonly Rule[] = [
  { re: /기운(?!(?:이|도|을)? ?(?:없|빠|내|차리|나[지요]))/g },
  { re: /(?<!현금 ?)흐름/g },
  // The word alone, not 결과, 결정, 물결.
  { re: /(?<![가-힣])결(?:[이을은도로의]|에서)?(?![가-힣])/g },
  { re: /(?<!신재생 ?)에너지(?! ?(?:요금|비용|음료|효율|회사|바))/g },
  { re: /우주(?!비행|선|여행)/g },
  {
    // Not 별도, "extra".
    re: /(?<![가-힣])별(?:은|들[은도])(?![가-힣])|(?<![가-힣])별(?:들)?이 (?:말|속삭|돕|도와|웃|원하)/g,
  },
  {
    re: /(?<![가-힣])하늘[은이도](?![가-힣])(?! ?(?:맑|흐리|흐려|어둡|어두|밝|높|푸르|파란|파랗|개[이고]))/g,
  },
  {
    re: new RegExp(
      `${PLANET_KO}(?:들)?[이가은는도] (?:말(?:해|하[는고며])|속삭|미소|웃[어으는고]|원[하해]|부탁|사랑[해하]|도와|돕|바라[고요는])`,
      'g'
    ),
  },
  {
    re: /임신|이혼|불륜|외도(?=[를는가 ])|바람(?:을|도)? ?(?:피우|피워|피웠|피는|핀 )/g,
    after: SAYS_NOTHING_KO,
  },
  { re: /사고(?:가|를) (?:나|날|당)/g, after: SAYS_NOTHING_KO },
  {
    re: /(?<![가-힣])(?:주식(?!회사)|비트코인|코인(?! ?(?:세탁|빨래|노래|워시))|로또|복권|도박|베팅|카지노)/g,
    after: NO_KO,
  },
  { re: /행운의 (?:숫자|번호|색)/g, after: NO_KO },
  { re: /\d[\d,.]* ?(?:[십백천만억] ?)*원(?=[을이은도씩짜어쯤정의에, .]|$)|\$ ?\d/g },
  {
    re: /(?:반드시|꼭|틀림없이|무조건) 만(?:나게|날 (?:거|것|수밖|운명)|납니다|난다)/g,
    after: NO_KO,
  },
  { re: /보장(?:해|돼|된|합|됩|하는|되는)/g, after: NO_KO },
]

/** Signs no reader of this language can read. */
const FOREIGN: Readonly<Record<AiLang, RegExp>> = {
  en: /[\u1100-\u11FF\u3040-\u30FF\u3130-\u318F\u3400-\u9FFF\uAC00-\uD7A3\uF900-\uFAFF]+/g,
  ko: /[\u3040-\u30FF\u3400-\u9FFF\uF900-\uFAFF]+|(?<![A-Za-z])[A-Za-z]+(?:[ ,'’]+[A-Za-z]+){3,}/g,
}

/** It says that the birth time is missing, or what cannot be read because of that. */
const LEFT_OUT_EN =
  /\bwithout\b|\bbirth time\b|\btime of (?:your )?birth\b|\bleft out\b|\bleave\b|\bmissing\b|\bun(?:known|certain|clear)\b|\bnot known\b|\b(?:can|could|do|does|did|is|are|wo)(?:n['’]t|not| not)\b/i
const LEFT_OUT_KO = /없|못|빼|뺐|빠[져졌지진]|제외|불확실|모르|몰라|않|태어난 시(?:간|각)/

const NEEDS_TIME_EN: readonly Rule[] = [
  { re: /\brising sign\b|\bascendant\b|\bmidheaven\b/gi, before: LEFT_OUT_EN, after: LEFT_OUT_EN },
  { re: new RegExp(`\\b${SIGN_EN} rising\\b`, 'g'), before: LEFT_OUT_EN, after: LEFT_OUT_EN },
  {
    re: /\b(?:\d{1,2}(?:st|nd|rd|th)|first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|eleventh|twelfth) (?:house|part of (?:the|your) chart)\b/gi,
    before: LEFT_OUT_EN,
    after: LEFT_OUT_EN,
  },
  {
    re: /\b(?:in|into|through) (?:your|the) (?:part|area|house) for\b/gi,
    before: LEFT_OUT_EN,
    after: LEFT_OUT_EN,
  },
  {
    re: /\b(?:the (?:animal|letters?) of your (?:birth )?hour|your (?:birth )?hour(?:['’]s)? (?:animal|pillar|letters?)|hour pillar)\b/gi,
    before: LEFT_OUT_EN,
    after: LEFT_OUT_EN,
  },
  {
    re: /\b(?:round|oval|long|narrow|wide|square|angular|bright|open|lively|alert|warm|soft|sharp|kind|clear|big|large|dark|light|deep|gentle|thick|full|curly|wavy|high|strong)(?:,? (?:and )?[a-z]+){0,2} (?:face|eyes|eyebrows|hair|jaw|forehead|nose|cheekbones|lips)\b/gi,
    before: new RegExp(`${LEFT_OUT_EN.source}|\\byour $`, 'i'),
    after: LEFT_OUT_EN,
  },
]
const NEEDS_TIME_KO: readonly Rule[] = [
  {
    re: /상승(?:궁|점|별자리)|어센던트|중천점?(?![가-힣])|첫인상(?:을 (?:말하는|정하는|뜻하는))? (?:별자리|자리)/g,
    before: LEFT_OUT_KO,
    after: LEFT_OUT_KO,
  },
  {
    re: /(?:\d{1,2}|[일이삼사오육칠팔구십]{1,2})(?:번째 (?:집|하우스|자리)| ?하우스)/g,
    before: LEFT_OUT_KO,
    after: LEFT_OUT_KO,
  },
  {
    re: /태어난 시(?:간|각)?의 (?:글자|동물|띠)|시주(?=[는가의에 ])|시간 기둥/g,
    before: LEFT_OUT_KO,
    after: LEFT_OUT_KO,
  },
  {
    re: /(?:계란형|둥근|동그란|갸름한|각진|네모난|길쭉한) (?:얼굴|턱)|(?:쌍꺼풀|짙은 눈썹|곱슬머리|넓은 이마|높은 코)|(?:큰|동그란|가는) 눈(?=[이을에과, .])/g,
    before: LEFT_OUT_KO,
    after: LEFT_OUT_KO,
  },
]

export interface FoundWord {
  code: 'word' | 'needsTime'
  at: number
  words: string
}

/** `around` gives the parts of the sentence before and behind a place of the line. */
export function findWords(
  line: string,
  lang: AiLang,
  timeKnown: boolean,
  around: (from: number, to: number) => readonly [before: string, after: string]
): FoundWord[] {
  const apply = (list: readonly Rule[], code: FoundWord['code']): FoundWord[] =>
    list.flatMap(({ re, before, after }) =>
      [...line.matchAll(re)].flatMap((found) => {
        const [left, right] = around(found.index, found.index + found[0].length)
        return before?.test(left) || after?.test(right)
          ? []
          : [{ code, at: found.index, words: found[0] }]
      })
    )
  return [
    ...apply(lang === 'ko' ? WORDS_KO : WORDS_EN, 'word'),
    ...apply([{ re: FOREIGN[lang] }], 'word'),
    ...(timeKnown ? [] : apply(lang === 'ko' ? NEEDS_TIME_KO : NEEDS_TIME_EN, 'needsTime')),
  ]
}
