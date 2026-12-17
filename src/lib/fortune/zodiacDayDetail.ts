// 띠별 오늘의 운세 — 상세 페이지의 쉬운 설명 몇 줄(결정론, LLM 0).
//
// 예전 상세 페이지는 두 문장(운세 + 조언)뿐이고 'Day pillar 乙丑' · 'six-harmony (yukhap)' 같은
// 용어가 풀이 없이 나왔다(사이트 점검 FX-09). 여기서는 엔진이 이미 아는 사실만 쉬운 말로 편다:
//   - 오늘의 동물 · 오행(일진 간지)              → "Today is a Yin Wood Ox day"
//   - 왜 이런 판정인가(오늘 동물 × 내 띠의 관계) → relationForDay 와 같은 표
//   - 관계가 없으면 오행 생극으로(엔진 폴백과 같은 규칙)
//   - 이번 주 7일 흐름 · 다음 좋은 날             → 같은 엔진을 날짜만 바꿔 돌린다
//   - 오늘 기운이 맞는 띠(5등급)
// 순수 함수 — 날짜는 호출부가 넘긴다(결정론 컨벤션).

import { computeDayPillarIndices } from '@/lib/saju/dayPillar'
import {
  BRANCH_NAMES,
  BRANCH_TO_ELEMENT_EN,
  SAMHAP,
  STEMS,
  STEM_NAMES,
  STEM_TO_ELEMENT_EN,
} from '@/lib/saju/constants'
import {
  addCalendarDays,
  computeZodiacDailyForDate,
  ZODIAC_ANIMALS,
  type DailyRelation,
  type ZodiacAnimal,
} from './zodiacDaily'

interface LocalizedText {
  ko: string
  en: string
}

type Ymd = { y: number; m: number; d: number }

type Element = 'wood' | 'fire' | 'earth' | 'metal' | 'water'

const ELEMENT_NAME: Record<Element, LocalizedText> = {
  wood: { ko: '나무', en: 'Wood' },
  fire: { ko: '불', en: 'Fire' },
  earth: { ko: '흙', en: 'Earth' },
  metal: { ko: '쇠', en: 'Metal' },
  water: { ko: '물', en: 'Water' },
}

/** 한글 마지막 글자에 받침이 있는가 — 조사(은/는 · 이/가 · 을/를 · 와/과) 고르기. */
function hasBatchim(word: string): boolean {
  const ch = word.charCodeAt(word.length - 1)
  if (ch < 0xac00 || ch > 0xd7a3) return false
  return (ch - 0xac00) % 28 !== 0
}
const eunNeun = (w: string) => `${w}${hasBatchim(w) ? '은' : '는'}`
const iGa = (w: string) => `${w}${hasBatchim(w) ? '이' : '가'}`
const eulReul = (w: string) => `${w}${hasBatchim(w) ? '을' : '를'}`
const waGwa = (w: string) => `${w}${hasBatchim(w) ? '과' : '와'}`
/** 영어 관사 — 'an Ox day', 'an Earth sign'. */
const aAn = (w: string) => (/^[aeiou]/i.test(w) ? `an ${w}` : `a ${w}`)
/** '쥐띠' → '쥐'. */
const bare = (a: ZodiacAnimal) => a.ko.replace(/띠$/, '')

/** 생(生) — A 가 B 를 먹여 살린다. 비유는 쉬운 말 한 토막. */
const FEEDS: Record<Element, { to: Element; image: LocalizedText }> = {
  wood: { to: 'fire', image: { ko: '나무가 불을 지피듯', en: 'the way wood fuels a fire' } },
  fire: { to: 'earth', image: { ko: '재가 흙이 되듯', en: 'the way ash turns into soil' } },
  earth: {
    to: 'metal',
    image: { ko: '땅속에서 광석이 자라듯', en: 'the way ore forms in the ground' },
  },
  metal: {
    to: 'water',
    image: { ko: '차가운 쇠에 이슬이 맺히듯', en: 'the way dew gathers on cold metal' },
  },
  water: { to: 'wood', image: { ko: '물이 나무를 키우듯', en: 'the way water feeds a tree' } },
}

/** 극(剋) — A 가 B 를 누른다. */
const CHECKS: Record<Element, { to: Element; image: LocalizedText }> = {
  wood: { to: 'earth', image: { ko: '뿌리가 흙을 움켜쥐듯', en: 'the way roots grip the soil' } },
  earth: {
    to: 'water',
    image: { ko: '둑이 물길을 막듯', en: 'the way a bank holds back a river' },
  },
  water: { to: 'fire', image: { ko: '물이 불을 끄듯', en: 'the way water puts out a fire' } },
  fire: { to: 'metal', image: { ko: '불이 쇠를 녹이듯', en: 'the way fire melts metal' } },
  metal: { to: 'wood', image: { ko: '도끼가 나무를 베듯', en: 'the way an axe cuts wood' } },
}

const WEEKDAY_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const WEEKDAY_KO = ['일', '월', '화', '수', '목', '금', '토']
const MONTH_SHORT_EN = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
]

function animalOfBranch(branch: string): ZodiacAnimal {
  return ZODIAC_ANIMALS.find((a) => a.branch === branch) as ZodiacAnimal
}

function elementOfBranch(branch: string): Element {
  return BRANCH_TO_ELEMENT_EN[branch] as Element
}

/** 달력일 → 짧은 날짜 이름표 ('Sat, Dec 19' / '12월 19일(토)'). 요일은 달력 산술(존 무관). */
export function shortDayLabel(ymd: Ymd): LocalizedText {
  const wd = new Date(Date.UTC(ymd.y, ymd.m - 1, ymd.d)).getUTCDay()
  return {
    en: `${WEEKDAY_EN[wd]}, ${MONTH_SHORT_EN[ymd.m - 1]} ${ymd.d}`,
    ko: `${ymd.m}월 ${ymd.d}일(${WEEKDAY_KO[wd]})`,
  }
}

/** 오늘의 일진을 쉬운 말로 — 'Yin Wood Ox' / '음(陰) 나무(목)의 소'. */
export function plainDayName(ymd: Ymd): {
  dayAnimal: ZodiacAnimal
  name: LocalizedText
  hanja: string
} {
  const { stemIndex, branchIndex } = computeDayPillarIndices(ymd.y, ymd.m, ymd.d)
  const stem = STEM_NAMES[stemIndex]
  const branch = BRANCH_NAMES[branchIndex]
  const el = STEM_TO_ELEMENT_EN[stem] as Element
  const yin = STEMS[stemIndex].yin_yang === '음'
  const dayAnimal = animalOfBranch(branch)
  return {
    dayAnimal,
    hanja: `${stem}${branch}`,
    name: {
      en: `${yin ? 'Yin' : 'Yang'} ${ELEMENT_NAME[el].en} ${dayAnimal.en}`,
      ko: `${yin ? '음' : '양'}의 ${ELEMENT_NAME[el].ko} ${bare(dayAnimal)}`,
    },
  }
}

/** 삼합의 세 번째 띠 — 오늘 동물 · 내 띠와 같은 셋 묶음의 나머지 하나. */
function samhapThird(dayBranch: string, animalBranch: string): ZodiacAnimal | null {
  for (const members of Object.values(SAMHAP)) {
    if (members.includes(dayBranch) && members.includes(animalBranch)) {
      const third = members.find((b) => b !== dayBranch && b !== animalBranch)
      return third ? animalOfBranch(third) : null
    }
  }
  return null
}

/** 오행 한 줄 — 오늘 동물의 오행과 내 띠의 오행(엔진 폴백과 같은 지지 오행). */
function elementLine(dayAnimal: ZodiacAnimal, animal: ZodiacAnimal): LocalizedText {
  const d = elementOfBranch(dayAnimal.branch)
  const a = elementOfBranch(animal.branch)
  const dn = ELEMENT_NAME[d]
  const an = ELEMENT_NAME[a]
  const head = {
    en: `The ${dayAnimal.en} is ${aAn(dn.en)} sign and the ${animal.en} is ${aAn(an.en)} sign.`,
    ko: `${eunNeun(bare(dayAnimal))} ${dn.ko}, ${eunNeun(bare(animal))} ${an.ko}의 동물이에요.`,
  }
  if (d === a) {
    return {
      en: `${head.en} Same element, so today’s energy stands level with yours — no push, no block.`,
      ko: `${head.ko} 같은 기운이라 오늘은 밀어주지도 막지도 않고 나란히 섭니다.`,
    }
  }
  if (FEEDS[d].to === a) {
    return {
      en: `${head.en} ${dn.en} feeds ${an.en}, ${FEEDS[d].image.en}, so today’s energy flows toward you.`,
      ko: `${head.ko} ${FEEDS[d].image.ko} ${iGa(dn.ko)} ${eulReul(an.ko)} 살려 주니, 오늘은 기운이 나에게로 흘러듭니다.`,
    }
  }
  if (FEEDS[a].to === d) {
    return {
      en: `${head.en} ${an.en} feeds ${dn.en}, ${FEEDS[a].image.en}, so today you’re the one giving energy out.`,
      ko: `${head.ko} ${FEEDS[a].image.ko} ${iGa(an.ko)} ${eulReul(dn.ko)} 살려 주니, 오늘은 내가 기운을 내어 주는 쪽입니다.`,
    }
  }
  if (CHECKS[d].to === a) {
    return {
      en: `${head.en} ${dn.en} keeps ${an.en} in check, ${CHECKS[d].image.en}, so today leans on you a little.`,
      ko: `${head.ko} ${CHECKS[d].image.ko} ${iGa(dn.ko)} ${eulReul(an.ko)} 누르니, 오늘은 나에게 압박이 조금 실립니다.`,
    }
  }
  return {
    en: `${head.en} ${an.en} keeps ${dn.en} in check, ${CHECKS[a].image.en}, so today you hold the upper hand.`,
    ko: `${head.ko} ${CHECKS[a].image.ko} ${iGa(an.ko)} ${eulReul(dn.ko)} 누르니, 오늘은 주도권이 내 쪽에 있습니다.`,
  }
}

/** 왜 이런 판정인가 — 오늘 동물 × 내 띠의 관계를 쉬운 말로(용어 없이). */
export function relationWhy(
  relation: DailyRelation,
  dayAnimal: ZodiacAnimal,
  animal: ZodiacAnimal
): LocalizedText {
  const D = dayAnimal.en
  const A = animal.en
  const Dk = bare(dayAnimal)
  const Ak = bare(animal)
  switch (relation) {
    case 'chung':
      return {
        en: `Today is ${aAn(D)} day. The ${D} sits directly opposite the ${A} on the zodiac wheel, so the two pull in opposite directions.`,
        ko: `오늘은 ${Dk}의 날이에요. ${eunNeun(Dk)} 띠 바퀴에서 ${waGwa(Ak)} 정반대 자리라, 둘은 서로 반대로 당깁니다(충).`,
      }
    case 'xing':
      return {
        en: `Today is ${aAn(D)} day. In Korean astrology the ${D} and the ${A} rub each other the wrong way — a “friction” pair.`,
        ko: `오늘은 ${Dk}의 날이에요. ${waGwa(Dk)} ${eunNeun(Ak)} 서로 신경을 긁는 마찰의 짝입니다(형).`,
      }
    case 'hai':
      return {
        en: `Today is ${aAn(D)} day. In Korean astrology the ${D} quietly works against the ${A} — not a fight, more a slow leak.`,
        ko: `오늘은 ${Dk}의 날이에요. ${eunNeun(Dk)} ${eulReul(Ak)} 드러나지 않게 방해하는 짝입니다 — 싸움이라기보다 조금씩 새는 쪽(해).`,
      }
    case 'pa':
      return {
        en: `Today is ${aAn(D)} day. In Korean astrology the ${D} and the ${A} are a “breaking” pair — plans between them crack easily.`,
        ko: `오늘은 ${Dk}의 날이에요. ${waGwa(Dk)} ${eunNeun(Ak)} 일이 잘 깨지는 짝입니다(파).`,
      }
    case 'yukhap':
      return {
        en: `Today is ${aAn(D)} day. The ${D} is the ${A}’s natural partner — one of the six classic harmony pairs in Korean astrology.`,
        ko: `오늘은 ${Dk}의 날이에요. ${eunNeun(Dk)} ${Ak}의 타고난 짝 — 여섯 쌍의 조화로운 짝(육합) 중 하나입니다.`,
      }
    case 'samhap': {
      const third = samhapThird(dayAnimal.branch, animal.branch)
      return {
        en: third
          ? `Today is ${aAn(D)} day. The ${D}, the ${A} and the ${third.en} form one of the four “teams of three” in Korean astrology, so today pushes the same way you do.`
          : `Today is ${aAn(D)} day. The ${D} and the ${A} belong to the same “team of three” in Korean astrology, so today pushes the same way you do.`,
        ko: third
          ? `오늘은 ${Dk}의 날이에요. ${Dk} · ${Ak} · ${eunNeun(bare(third))} 한 팀(삼합)이라, 오늘은 나와 같은 방향으로 힘을 씁니다.`
          : `오늘은 ${Dk}의 날이에요. ${waGwa(Dk)} ${eunNeun(Ak)} 한 팀(삼합)이라, 오늘은 나와 같은 방향으로 힘을 씁니다.`,
      }
    }
    case 'same':
      return {
        en: `Today is ${aAn(A)} day — your own animal — so your own energy is doubled.`,
        ko: `오늘은 내 띠와 같은 ${Ak}의 날이라, 내 기운이 두 배로 겹칩니다(복음).`,
      }
    default:
      // 지지끼리 특별한 짝이 없으면 엔진은 오행 생극으로 판정한다 — 그 사실을 그대로 말한다.
      return {
        en: `Today is ${aAn(D)} day. The ${D} has no special bond or clash with the ${A}, so the day comes down to elements.`,
        ko: `오늘은 ${Dk}의 날이에요. ${waGwa(Dk)} ${Ak} 사이엔 특별한 짝도 충돌도 없어서, 오늘은 오행으로 봅니다.`,
      }
  }
}

export interface WeekDayGrade {
  date: string
  label: LocalizedText
  grade: number
  gradeLabel: LocalizedText
}

export interface ZodiacDayDetail {
  /** 오늘의 동물(일진 지지). */
  dayAnimal: ZodiacAnimal
  /** 오늘을 쉬운 말로 — 'Yin Wood Ox'. */
  dayName: LocalizedText
  /** 일진 간지 한자(작은 주석용). */
  dayHanja: string
  /** 왜 이런 판정인가. */
  why: LocalizedText
  /** 오행 한 줄 — 내 띠와 오늘 동물의 오행. */
  elements: LocalizedText
  /** 오늘부터 7일(오늘 포함). */
  week: WeekDayGrade[]
  /** 내일~6일 뒤 중 처음으로 좋은(4등급 이상) 날. 없으면 null. */
  nextStrong: WeekDayGrade | null
  /** 오늘 기운과 가장 잘 맞는(5등급) 다른 띠들. */
  inSync: ZodiacAnimal[]
}

/** 달력일 × 띠 → 상세 설명. 날짜는 호출부가 보는 사람의 존으로 정해 넘긴다. */
export function computeZodiacDayDetail(animal: ZodiacAnimal, today: Ymd): ZodiacDayDetail {
  const { dayAnimal, name, hanja } = plainDayName(today)
  const todayFortune = computeZodiacDailyForDate(animal, today)
  const week: WeekDayGrade[] = []
  for (let i = 0; i < 7; i++) {
    const ymd = addCalendarDays(today, i)
    const f = computeZodiacDailyForDate(animal, ymd)
    week.push({ date: f.date, label: shortDayLabel(ymd), grade: f.grade, gradeLabel: f.gradeLabel })
  }
  const nextStrong = week.slice(1).find((w) => w.grade >= 4) ?? null
  const inSync = ZODIAC_ANIMALS.filter(
    (a) => a.slug !== animal.slug && computeZodiacDailyForDate(a, today).grade === 5
  )
  return {
    dayAnimal,
    dayName: name,
    dayHanja: hanja,
    why: relationWhy(todayFortune.relation, dayAnimal, animal),
    elements: elementLine(dayAnimal, animal),
    week,
    nextStrong,
    inSync,
  }
}
