/**
 * Reading the raw tables back: the Korean rows word for word into English with a word list of its own (not
 * the one the tables are written with), and the degrees, letters and dates of a row. A word that is not in
 * the list throws, so a new word in the tables needs a pair here too.
 */
import { shinsalNameEn } from '@/lib/calendar-engine/derivers/signalI18n'
import { pairKinds, TRINES } from './relationRef'
import { BRANCHES, STEMS, voidPair } from './sajuRef'
import { SIGNS } from './sky'

const WORDS: Readonly<Record<string, string>> = Object.fromEntries(
  `비견=Companion 겁재=Rob Wealth 식신=Eating God 상관=Hurting Officer 편재=Indirect Wealth 정재=Direct Wealth
  편관=Seven Killings 정관=Direct Officer 편인=Indirect Resource 정인=Direct Resource 일간=Day Master
  장생=Fresh Start 목욕=Polishing 관대=Stepping Out 임관=Office Entry 왕지=Peak Momentum 쇠=Past the Peak
  병=Low Battery 사=Wrap-up 묘=Storage 절=Reset 태=Forming 양=Building
  장성=General Star 반안=Saddle Star 역마=Traveling Horse 육해=Six Harms Star 화개=Floral Canopy
  겁살=Robbery Star 재살=Disaster Star 천살=Heavenly Disaster Star 지살=Earth Star 년살=Year Star
  월살=Withering Star 망신=Disgrace Star
  연=year 월=month 일=day 시=hour 합=combine 충=clash 육합=union 형=punishment 파=break 해=harm
  원진=resentment 반합=half-trine 삼합=trine 방합=season trine 공망=void
  목=Wood 화=Fire 토=Earth 금=Metal 수=Water
  태양=Sun 달=Moon 수성=Mercury 금성=Venus 화성=Mars 목성=Jupiter 토성=Saturn 천왕성=Uranus
  해왕성=Neptune 명왕성=Pluto 북교점=North Node 상승점=Ascendant 중천점=Midheaven
  양자리=Aries 황소자리=Taurus 쌍둥이자리=Gemini 게자리=Cancer 사자자리=Leo 처녀자리=Virgo 천칭자리=Libra
  전갈자리=Scorpio 사수자리=Sagittarius 염소자리=Capricorn 물병자리=Aquarius 물고기자리=Pisces
  역행=retrograde 본궁=domicile 고양=exaltation 손상=detriment 추락=fall
  오행=Elements counted 각도=Aspects`
    .split(/\s+(?=[가-힣]+=)/)
    .map((x) => x.trim().split('='))
)
const LETTERS: Readonly<Record<string, string>> = Object.fromEntries(
  (
    '甲=Yang Wood,乙=Yin Wood,丙=Yang Fire,丁=Yin Fire,戊=Yang Earth,己=Yin Earth,庚=Yang Metal,辛=Yin Metal,' +
    '壬=Yang Water,癸=Yin Water,子=Rat,丑=Ox,寅=Tiger,卯=Rabbit,辰=Dragon,巳=Snake,午=Horse,未=Goat,' +
    '申=Monkey,酉=Rooster,戌=Dog,亥=Pig'
  )
    .split(',')
    .map((x) => x.split('='))
)
const ASPECTS: Readonly<Record<string, string>> = {
  합: 'conjunction',
  육분: 'sextile',
  사각: 'square',
  삼각: 'trine',
  대립: 'opposition',
}
const DAYS: Readonly<Record<string, string>> = {
  일: 'Sun',
  월: 'Mon',
  화: 'Tue',
  수: 'Wed',
  목: 'Thu',
  금: 'Fri',
  토: 'Sat',
}
const word = (ko: string): string => {
  const en = WORDS[ko] ?? shinsalNameEn(ko)
  if (!en) throw new Error(`no English word for ${ko}`)
  return en
}

/** One Korean row as the English table writes it. `full` for the rows that spell the letters out. */
export function rowInEnglish(ko: string, full = false): string {
  return ko
    .replace(/([一-鿿])([一-鿿])\([가-힣]{2}\)/g, (_, stem: string, branch: string) =>
      full ? `${stem}${branch} ${LETTERS[stem]} ${LETTERS[branch]}` : `${stem}${branch}`
    )
    .replace(/(\d{4}-\d\d-\d\d)\(([일월화수목금토])\)/g, (_, ymd, day) => `${ymd} ${DAYS[day]}`)
    .replace(/^(\d{4}) (\d+)세/, '$1 age $2')
    .replace(/(\d+)세/g, '$1')
    .replace(/^(\d{4})년/, '$1')
    .replace(/(\d+)하우스/g, 'house $1')
    .replace(/^([연월일시])주: /, '$1: ')
    .replace(
      /그날 (\d+:\d\d)부터 ([가-힣]+)/,
      (_, at, sign) => `in ${word(sign)} from ${at} that day`
    )
    .replace(
      /(합|육분|사각|삼각|대립)\((0|60|90|120|180)°\)/g,
      (_, aspect: string) => ASPECTS[aspect]
    )
    .replace(/[가-힣]+/g, word)
}

/** 'Leo 27°53′' as degrees of the whole circle. */
export function degreesOf(place: string): number {
  const m = /([A-Z][a-z]+) (\d+)°(\d\d)′/.exec(place)
  if (!m || !SIGNS.includes(m[1])) throw new Error(`no place in ${place}`)
  return SIGNS.indexOf(m[1]) * 30 + Number(m[2]) + Number(m[3]) / 60
}

/** The numbers, letters and dates of a line, in order: what no language changes. */
export const factsOf = (line: string): string[] =>
  line
    .replace(/\((0|60|90|120|180)°\)/g, '')
    .match(/\d{4}-\d\d-\d\d|\d+(?:[.:]\d+)?|[一-鿿]|\{[AB]\}/g) ?? []

// ─── The cells of one period, from the textbook ───────────────────────────────────────────

const MAIN_STEM = '癸己甲乙戊丙丁己庚辛戊壬'
/** Every other one is of the same polarity as the Day Master. */
const GODS = [
  ['Companion', 'Rob Wealth'],
  ['Eating God', 'Hurting Officer'],
  ['Indirect Wealth', 'Direct Wealth'],
  ['Seven Killings', 'Direct Officer'],
  ['Indirect Resource', 'Direct Resource'],
]
const STAGE_ORDER = '장생 목욕 관대 임관 왕지 쇠 병 사 묘 절 태 양'.split(' ')
/** Where the first stage of each stem is; yang stems count forward, yin stems backward. */
const FIRST_STAGE = '亥午寅酉寅酉巳子申卯'
/** From the first letter of the day branch's trine. */
const SPIRIT_ORDER = '지살 년살 월살 망신 장성 반안 역마 육해 화개 겁살 재살 천살'.split(' ')

export const tenGod = (day: string, stem: string): string => {
  const [d, s] = [STEMS.indexOf(day), STEMS.indexOf(stem)]
  return GODS[(Math.floor(s / 2) - Math.floor(d / 2) + 5) % 5][(d + s) % 2]
}
export const mainStemOf = (branch: string): string => MAIN_STEM[BRANCHES.indexOf(branch)]

/** What the English row says after the pair, the relations as a sorted list. */
export function periodCells(
  luck: string,
  natal: Readonly<Record<string, string>>,
  { young = false } = {}
): { gods: string; stage: string; spirit: string; relations: string[] } {
  const { day } = natal
  const branch = BRANCHES.indexOf(luck[1])
  const first = BRANCHES.indexOf(FIRST_STAGE[STEMS.indexOf(day[0])])
  const steps = STEMS.indexOf(day[0]) % 2 ? first - branch : branch - first
  const dayTrine = TRINES.find((t) => t.group.includes(day[1]))!.group
  const spirit = SPIRIT_ORDER[(branch - BRANCHES.indexOf(dayTrine[0]) + 12) % 12]
  const group = TRINES.find((t) => t.group.includes(luck[1]))!.group
  const branches = Object.values(natal).map((p) => p[1])
  const whole = [...group].every((b) => b === luck[1] || branches.includes(b))
  const relations = Object.entries(natal).flatMap(([place, gz]) => {
    const kinds = pairKinds(luck[1], gz[1], 'branch')
    if (gz[1] !== luck[1] && group.includes(gz[1])) {
      // Two letters make half a trine only with its middle letter.
      if (whole) kinds.push('trine')
      else if ([gz[1], luck[1]].includes(group[1])) kinds.push('half-trine')
    }
    return [
      ...pairKinds(luck[0], gz[0], 'stem').map((k) => `${place} ${gz[0]} ${k}`),
      ...kinds.map((k) => `${place} ${gz[1]} ${k}`),
    ]
  })
  if (voidPair(day).includes(luck[1])) relations.push('void')
  return {
    gods: `${tenGod(day[0], luck[0])}/${tenGod(day[0], mainStemOf(luck[1]))}`,
    stage: WORDS[STAGE_ORDER[(steps + 12) % 12]],
    spirit: young && spirit === '년살' ? '-' : WORDS[spirit],
    relations: relations.sort(),
  }
}
/** 'year·month 辰 harm·break, void' as one item for each pillar and kind. */
export const relationsOf = (cell: string): string[] =>
  cell === '-'
    ? []
    : cell
        .split(', ')
        .flatMap((x) => {
          if (x === 'void') return [x]
          const [, at, letter, kinds] = /^(\S+) (\S) (.+)$/.exec(x)!
          return at.split('·').flatMap((p) => kinds.split('·').map((k) => `${p} ${letter} ${k}`))
        })
        .sort()
