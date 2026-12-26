/**
 * The words of the thirteen kinds of days: names, titles, three things to do, and the reason lines, in English
 * and Korean side by side. What counts as a reason is decided in dayKindRules.ts, never here.
 *
 * Rules for a sentence:
 *  - Korean astrology and Western astrology get one line each. Neither ever backs the other: no "agrees", no
 *    "both say". On what both speak about, they say the same about half the time.
 *  - a line says there is a reason only when the picker used it, with that planet and that minute;
 *  - what is our own rule says so;
 *  - an angle is good or hard, a planet does nothing: no sky and no star that acts like a person;
 *  - "that day", never "today": the same line is read on other days;
 *  - nothing about health, money, safety or the law. "Travel" stands here only as the name of a kind.
 *
 * Pure: no clock, no locale switch.
 */
import type { AppLocale } from '@/i18n/localeSwitch'
import type { FiveElement } from '@/lib/saju/types'
import type { SkyAngle } from '../daySky'
import { an, dateTie, helperClause, type Side, type TieFact } from './dayActBecause'
import { ANIMAL, ELEMENT_WORD, clock, josa } from './dayCrossWords'
import { BODY } from './dayEvidenceWords'
import type { DayKind, KindId, SkyWord } from './plainTypes'

type Two = readonly [en: string, ko: string]
const pick = (t: Two, L: AppLocale): string => t[L === 'ko' ? 1 : 0]
const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

// ── Names and titles ────────────────────────────────────────────────

interface KindWords {
  name: Two
  /** 'Good day for a date' · 'Best day …' · 'Okay day …'. Korean: the part before '좋은 날'. */
  day: Two
  /** On a day to take it easy. */
  leave: Two
  /** 'By Western astrology it is also a good day for …'. */
  also: Two
  /** '… is better another day, too'. Missing: Western astrology never speaks against it. */
  alsoLeave?: Two
}
const KINDS: Readonly<Record<KindId | 'mate' | 'school', KindWords>> = {
  date: {
    name: ['Date', '데이트'],
    day: ['for a date', '데이트하기'],
    leave: ['Dates: another day', '데이트는 다른 날에'],
    also: ['a date', '데이트하기에'],
    alsoLeave: ['a date', '데이트'],
  },
  mate: {
    name: ['Close friend', '친한 친구'],
    day: ['for a close friend', '친한 친구 만나기'],
    leave: ['Close-friend plans: another day', '친한 친구와의 약속은 다른 날에'],
    also: ['seeing a close friend', '친한 친구 만나기에'],
    alsoLeave: ['seeing a close friend', '친한 친구와의 약속'],
  },
  family: {
    name: ['Family', '가족'],
    day: ['for family', '가족과 보내기'],
    leave: ['Family plans: another day', '가족 모임은 다른 날에'],
    also: ['family time', '가족과 보내기에'],
    alsoLeave: ['a family get-together', '가족 모임'],
  },
  friends: {
    name: ['Friends', '친구'],
    day: ['for friends', '친구 만나기'],
    leave: ['Friend plans: another day', '친구 약속은 다른 날에'],
    also: ['seeing friends', '친구 만나기에'],
    alsoLeave: ['seeing friends', '친구 약속'],
  },
  work: {
    name: ['Work', '회사 일'],
    day: ['for work', '회사 일 하기'],
    leave: ['Big work stuff: another day', '중요한 회사 일은 다른 날에'],
    also: ['work', '회사 일 하기에'],
    alsoLeave: ['big work stuff', '중요한 회사 일'],
  },
  school: {
    name: ['School', '학교'],
    day: ['for school', '학교 일 하기'],
    leave: ['Hard school stuff: another day', '어려운 학교 일은 다른 날에'],
    also: ['school', '학교 일 하기에'],
    alsoLeave: ['hard school stuff', '어려운 학교 일'],
  },
  project: {
    name: ['Making things', '만들기'],
    day: ['to make something', '뭔가 만들기'],
    leave: ['Making things: another day', '만들기는 다른 날에'],
    also: ['making something', '뭔가 만들기에'],
    alsoLeave: ['making something', '만들기'],
  },
  favor: {
    name: ['Favors', '부탁'],
    day: ['to ask a favor', '부탁하기'],
    leave: ['Favors: another day', '부탁은 다른 날에'],
    also: ['asking a favor', '부탁하기에'],
  },
  talk: {
    name: ['Talk', '대화'],
    day: ['for a talk', '대화하기'],
    leave: ['Hard talks: another day', '어려운 대화는 다른 날에'],
    also: ['a talk', '대화하기에'],
    alsoLeave: ['a hard talk', '어려운 대화'],
  },
  chores: {
    name: ['Chores', '집안일'],
    day: ['for chores', '집안일 하기'],
    leave: ['Chores: another day', '집안일은 다른 날에'],
    also: ['chores', '집안일 하기에'],
    alsoLeave: ['housework', '집안일'],
  },
  paper: {
    name: ['Paperwork', '서류'],
    day: ['for paperwork', '서류 처리하기'],
    leave: ['Paperwork: another day', '서류는 다른 날에'],
    also: ['paperwork', '서류 처리하기에'],
  },
  study: {
    name: ['Study', '공부'],
    day: ['for studying', '공부하기'],
    leave: ['Hard studying: another day', '어려운 공부는 다른 날에'],
    also: ['studying', '공부하기에'],
    alsoLeave: ['hard studying', '어려운 공부'],
  },
  sport: {
    name: ['Exercise', '운동'],
    day: ['for exercise', '운동하기'],
    leave: ['Exercise: another day', '운동은 다른 날에'],
    also: ['exercise', '운동하기에'],
  },
  travel: {
    name: ['Travel', '여행'],
    day: ['for a trip', '여행하기'],
    // Never shown: nothing crosses a trip out.
    leave: ['Trips: another day', '여행은 다른 날에'],
    also: ['a trip', '여행하기에'],
  },
  rest: {
    name: ['Rest', '쉬기'],
    day: ['for rest', '쉬기'],
    // Never on the picture: the line under 'Good day for rest' on a day to take it easy.
    leave: ['Big plans: another day', '중요한 일은 다른 날에'],
    also: ['rest', '쉬기에'],
  },
}
const wordsOf = (kind: KindId, young: boolean): KindWords =>
  KINDS[young && kind === 'date' ? 'mate' : young && kind === 'work' ? 'school' : kind]

/** 'Date' · '데이트'. */
export const kindName = (kind: KindId, young: boolean, L: AppLocale): string =>
  pick(wordsOf(kind, young).name, L)

/** What a day is called: 'Good day for a date' · 'Dates: another day'. */
export function kindTitle(
  kind: KindId | 'any',
  k: DayKind,
  side: Side,
  young: boolean,
  L: AppLocale
): string {
  const [en, ko] =
    k === 'best'
      ? (['Best day', '가장 좋은 날'] as const)
      : k === 'good' || k === 'easy'
        ? (['Good day', '좋은 날'] as const)
        : (['Okay day', '괜찮은 날'] as const)
  if (kind === 'any')
    return L === 'ko'
      ? k === 'best'
        ? '이달에 가장 좋은 날'
        : '좋은 날'
      : k === 'best'
        ? 'Best day of the month'
        : 'A good day'
  const w = wordsOf(kind, young)
  if (side === 'leave') return pick(w.leave, L)
  return L === 'ko' ? `${w.day[1]} ${ko}` : `${en} ${w.day[0]}`
}

/** Under 'Good day for rest' on a day to take it easy: 'Big plans: another day'. */
export const restNote = (L: AppLocale): string => pick(KINDS.rest.leave, L)

// ── Three things of a kind ──────────────────────────────────────────

/**
 * What a thing needs. `grown`: not under 19. `young`: only under 19. `free`: only on a day off. `week`: only on
 * a working day (an office has to be open, or the thing needs no day off). `good`: not on a day that leaves the
 * kind for another one (nobody puts off a birthday, and "catching up" is no hard talk). `hard`: a talk somebody
 * may not like. Only where the line of the day asks for one, or crossed out: the list under the month ("A hard
 * talk with someone close") would turn down any other day (dayPurpose.ts).
 */
type Need = 'grown' | 'young' | 'free' | 'week' | 'good' | 'hard'
type Thing = readonly [en: string, ko: string, ...needs: Need[]]

/** A thing stands under one kind only. */
export const KIND_THINGS: Readonly<Record<KindId, readonly Thing[]>> = {
  date: [
    ['a first date', '첫 데이트', 'grown'],
    ['coffee for two', '커피 한 잔', 'grown'],
    ['dinner for two', '둘이 저녁 먹기', 'grown'],
    ['a movie', '영화 보기', 'grown'],
    ['a walk for two', '둘이 산책', 'grown'],
    ['a museum', '전시회', 'grown'],
    ['telling someone you like them', '좋아한다고 말하기', 'grown'],
    ['walking home together', '집에 같이 걸어가기', 'young'],
    ['a sleepover', '친구 집에서 자기', 'young', 'good'],
    ['a game for two', '둘이 게임하기', 'young'],
    ['sharing a snack', '간식 나눠 먹기', 'young'],
    ['swapping playlists', '좋아하는 노래 바꿔 듣기', 'young'],
  ],
  family: [
    ['visiting your parents', '부모님 댁 가기', 'grown'],
    ['family dinner', '가족 저녁'],
    ['a video call home', '집에 영상 통화', 'grown'],
    ['seeing your brother or sister', '형제자매 만나기', 'grown'],
    ['a family photo', '가족사진 찍기'],
    ['seeing grandparents', '조부모님 뵙기'],
    ['visiting an aunt or uncle', '이모나 삼촌 찾아가기'],
    ['cooking together', '같이 요리하기', 'young'],
  ],
  friends: [
    ['lunch with a friend', '친구랑 밥'],
    ['a café with friends', '친구들과 카페'],
    ['a birthday party', '생일 파티', 'good'],
    ['game night', '보드게임'],
    ['a concert', '콘서트'],
    ['karaoke', '노래방'],
    ['texting an old friend', '오랜만에 연락하기', 'good'],
    ['having people over', '집에 부르기', 'grown'],
  ],
  work: [
    ['a job interview', '면접', 'grown'],
    ['a presentation', '회사 발표', 'grown'],
    ['asking for a raise', '연봉 얘기', 'grown'],
    ['sending a resume', '이력서 보내기', 'grown'],
    ['a big meeting', '중요한 회의', 'grown'],
    ['showing what you finished', '끝낸 일 보여 주기', 'grown', 'good'],
    ['taking on a new task', '새 일 맡기', 'grown'],
    ['a talk in front of the class', '반 앞에서 발표', 'young'],
    ['a group project', '조별 과제', 'young'],
    ['asking your teacher', '선생님께 질문하기', 'young', 'good'],
    ['joining a club', '동아리 들기', 'young'],
    ['raising your hand', '손 들고 말하기', 'young', 'good'],
  ],
  project: [
    ['starting something new', '새로 시작하기'],
    ['drawing', '그림 그리기'],
    ['writing', '글쓰기'],
    ['making a video', '영상 만들기'],
    ['making music', '노래 만들기'],
    ['building something', '뭔가 조립하기'],
    ['trying a new recipe', '새 요리 해 보기'],
  ],
  favor: [
    ['help moving', '이사 도와 달라기', 'grown'],
    ['a ride', '차 태워 달라기'],
    ['borrowing something', '물건 빌리기'],
    ['meeting somebody through a friend', '사람 소개받기', 'grown'],
    ['a recommendation letter', '추천서 부탁'],
    ['advice', '조언 구하기'],
    ['asking for a babysitter', '아이 봐 달라기', 'grown'],
    ['a question for somebody who knows', '잘 아는 사람에게 묻기'],
  ],
  talk: [
    ['saying sorry', '사과하기', 'hard'],
    ['telling somebody what bothered you', '섭섭했던 얘기', 'hard'],
    ['saying no', '거절하기', 'hard'],
    ['a speech', '사람들 앞에서 말하기'],
    ['a call you put off', '미룬 전화', 'hard'],
    ['sharing your opinion', '내 의견 말하기'],
    ['catching up', '안부 묻기', 'good'],
    ['explaining something', '설명해 주기', 'good'],
    ['introducing yourself', '처음 만난 사람과 인사하기', 'good'],
  ],
  chores: [
    ['cleaning', '청소'],
    ['laundry', '빨래'],
    ['groceries', '장보기', 'grown'],
    ['a messy drawer', '서랍 정리'],
    ['fixing a lamp', '고장 난 것 고치기', 'grown'],
    ['returning a package', '택배 반품', 'grown'],
    ['washing the car', '세차', 'grown'],
    ['taking out the trash', '쓰레기 버리기', 'good'],
    ['watering the plants', '화분에 물 주기', 'good'],
  ],
  paper: [
    ['filling out a form', '신청서 쓰기'],
    ['renewing a passport', '여권 갱신', 'grown', 'week'],
    ['booking something', '예약하기', 'grown'],
    ['setting a date', '날짜 정하기'],
    ['making a schedule', '계획표 짜기'],
    ['sorting files', '파일 정리'],
    ['canceling a subscription', '구독 해지', 'grown'],
    ['answering that email', '미룬 메일 답하기'],
  ],
  study: [
    ['reading', '책 읽기'],
    ['test prep', '시험 준비'],
    ['a language', '외국어'],
    ['an online class', '온라인 강의'],
    ['a certificate', '자격증', 'grown'],
    ['learning an instrument', '악기 배우기'],
    ['driving lessons', '운전 배우기', 'grown'],
    ['looking things up', '자료 찾아보기', 'good'],
  ],
  // Golf goes first everywhere: whoever looks for a golf day finds the word.
  sport: [
    ['golf', '골프'],
    ['the gym', '헬스', 'grown'],
    ['a hike', '등산'],
    ['a run', '달리기', 'young'],
  ],
  travel: [
    ['picking dates for a trip', '여행 날짜 잡기'],
    ['a part of town you don’t know', '안 가 본 동네'],
    ['going to see the sunset', '노을 보러 가기'],
    ['a drive', '드라이브', 'grown', 'week'],
    ['a day trip', '당일치기', 'free'],
    ['a train ride', '기차 여행', 'free'],
    ['a trip to the beach', '바다 보러 가기', 'free'],
    ['a small town nearby', '근교 나들이', 'free'],
    ['a night away', '1박 2일', 'free', 'grown'],
    ['a friend in another city', '친구 있는 도시', 'free', 'grown'],
  ],
  rest: [
    ['sleeping in', '늦잠', 'free'],
    ['a nap', '낮잠'],
    ['a movie at home', '집에서 영화'],
    ['music', '음악 듣기'],
    ['an easy dinner', '집밥'],
    ['a cup of tea', '차 한 잔'],
    ['phone off', '휴대폰 꺼 두기'],
    ['an early night', '일찍 자기'],
  ],
}

/**
 * Three things of a kind that fit the day. `turn`: which ones come first, so that two days of a kind do not
 * read alike. On a day off trips that need one go first. `light`: no hard talk; without it only hard ones.
 */
export function kindThings(
  kind: KindId,
  o: { young: boolean; free: boolean; side: Side; turn: number; light?: boolean },
  L: AppLocale
): string[] {
  const not: Need[] = [
    o.young ? 'grown' : 'young',
    o.free ? 'week' : 'free',
    ...(o.side === 'leave' ? (['good'] as const) : []),
    ...(o.light ? (['hard'] as const) : []),
  ]
  const fit = KIND_THINGS[kind].filter(([, , ...needs]) => !needs.some((n) => not.includes(n)))
  if (kind === 'sport') return fit.slice(0, 3).map(([en, ko]) => pick([en, ko], L))
  const first = fit.filter(
    ([, , ...n]) => (o.free && n.includes('free')) || (o.side === 'do' && n.includes('hard'))
  )
  const pool = first.length >= 3 ? first : fit
  return [0, 1, 2]
    .map((i) => pool[(o.turn * 3 + i) % pool.length])
    .filter((t, i, all) => all.indexOf(t) === i)
    .map(([en, ko]) => pick([en, ko], L))
}

// ── Korean astrology ────────────────────────────────────────────────

const SAJU = { en: 'Korean astrology (saju): ', ko: '사주: ' } as const
/** A reason as the page has it to say. The facts come from dayActs.ts. */
export type SajuFact =
  | { by: 'tie'; fact: TieFact; twins: readonly TieFact[] }
  /** `means`: what the element makes easier, or harder (THEME_WHY). `standIn`: the birth hour is missing. */
  | { by: 'element'; day: FiveElement; own: FiveElement; means: Two; standIn: boolean }
  | { by: 'helper' }
  | { by: 'strong' | 'weak'; own: FiveElement }
  | { by: 'resting' }
  /** `from`: the animal of the birth day. */
  | { by: 'charm' | 'travel'; from: string }
  | { by: 'learning'; stem: string; own: FiveElement }
  /** Nothing on this kind, or on any (`none`: no kind was picked). */
  | { by: 'nothing' }
  | { by: 'none'; side: Side }

const isDay = (x: string) => ({
  en: `it’s ${an(ANIMAL[x].en)} day`,
  ko: `${ANIMAL[x].ko}의 날이에요.`,
})
const small = (s: string) => (/^It’s|^The /.test(s) ? s.charAt(0).toLowerCase() + s.slice(1) : s)

type StageFact = Extract<
  SajuFact,
  { by: 'strong' | 'weak' | 'resting' | 'charm' | 'travel' | 'learning' }
>
/** The same reasons without the name of the system. `named`: a sentence above has named the day already. */
export function sajuRow(x: string, r: StageFact, named: boolean, L: AppLocale): string {
  const X = ANIMAL[x]
  const say = (day: string, en: string, k: string) =>
    L === 'ko'
      ? named
        ? k
        : `${isDay(x).ko} ${k}`
      : named
        ? capital(en)
        : `${capital(isDay(x).en)}${day}`
  switch (r.by) {
    case 'strong':
    case 'weak': {
      const O = ELEMENT_WORD[r.own]
      const [en, k] = r.by === 'strong' ? ['strongest', '센'] : ['weakest', '약한']
      const one = `one of the two animals where your own element (${O.en}) is ${en}.`
      return say(
        `, ${one}`,
        `the ${X.en} is ${one}`,
        `${named ? `${josa(X.ko, '은', '는')} ` : ''}내 오행(${O.ko})이 가장 ${k} 두 동물 중 하나예요.`
      )
    }
    case 'resting':
      return say(
        `. For you, the ${X.en} stands for rest.`,
        `for you, the ${X.en} stands for rest.`,
        `나에게 ${josa(X.ko, '은', '는')} 휴식을 뜻해요.`
      )
    case 'charm':
    case 'travel': {
      const F = ANIMAL[r.from]
      const love = r.by === 'charm'
      const why = `for someone born on ${an(F.en)} day, the ${X.en} stands for ${love ? 'charm' : 'being on the move'}.`
      return say(
        `. ${capital(why)}`,
        why,
        `${F.ko}의 날에 태어난 사람에게 ${josa(X.ko, '은', '는')} ${love ? '매력을 뜻해요 (도화)' : '움직임을 뜻해요 (역마)'}.`
      )
    }
    default: {
      const O = ELEMENT_WORD[r.own]
      const why = `for someone born on this kind of ${O.en} day, the ${X.en} stands for reading and writing.`
      return say(
        `. ${capital(why)}`,
        why,
        `${O.ko}(${r.stem}) 날에 태어난 사람에게 ${josa(X.ko, '은', '는')} 읽기와 쓰기를 뜻해요 (문창).`
      )
    }
  }
}

/** Why the day is of this kind, from Korean astrology. `x`: the animal of the day. */
export function sajuLine(x: string, r: SajuFact, L: AppLocale): string {
  const ko = L === 'ko'
  const say = (en: string, k: string) => (ko ? SAJU.ko + k : SAJU.en + en)
  const day = isDay(x)
  const X = ANIMAL[x]
  switch (r.by) {
    case 'tie':
      return (ko ? SAJU.ko : SAJU.en) + small(dateTie(r.fact, L, r.twins))
    case 'element': {
      const [E, O] = [ELEMENT_WORD[r.day], ELEMENT_WORD[r.own]]
      const same = r.day === r.own
      return say(
        `it’s ${an(E.en)} day, and you’re ${O.en}${same ? ' too' : ''}. ${r.means[0]}.` +
          (r.standIn ? ' Without your birth time, we used the day’s element.' : ''),
        (same
          ? `내가 태어난 날도 이날도 ${O.ko}의 날이에요. `
          : `나는 ${O.ko}의 날에 태어났고, 이날은 ${E.ko}의 날이에요. `) +
          `${r.means[1]}.` +
          (r.standIn ? ' 태어난 시간을 몰라서 이날의 오행으로 봤어요.' : '')
      )
    }
    case 'helper':
      return say(`${day.en}, one of your two helper animals.`, `이날의 ${helperClause(x).ko.end}.`)
    case 'strong':
    case 'weak':
    case 'resting':
    case 'charm':
    case 'travel':
    case 'learning':
      return (ko ? SAJU.ko : SAJU.en) + small(sajuRow(x, r, false, L))
    case 'nothing':
      return say('nothing on it that day.', '이 일에 대해 나온 것이 없어요.')
    default:
      return r.side === 'do'
        ? say('no good thing to do stands out that day.', '이날 특별히 하기 좋은 일은 안 나왔어요.')
        : say('no one thing to put off stands out that day.', '이날 꼭 집어 미룰 일은 안 나왔어요.')
  }
}

// ── Western astrology ───────────────────────────────────────────────

/** A reason line without the name of its system, for a place that has named it. */
export const lineOnly = (line: string): string =>
  capital(line.replace(/^(?:Korean astrology \(saju\)|Western astrology|사주|서양 점성술): /, ''))

const WEST = { en: 'Western astrology: ', ko: '서양 점성술: ' } as const
/** What a birth planet stands for, one word. It is the word of the kind it speaks for (dayKindRules.ts). */
const PLANET_FOR: Readonly<Record<string, Two>> = {
  Venus: ['love', '사랑'],
  Moon: ['family', '가족'],
  Jupiter: ['help', '도움'],
  Mercury: ['talking', '말'],
  Saturn: ['duty', '책임'],
  Mars: ['being active', '몸 쓰는 일'],
}
const LIKED: Two = ['people you like', '좋아하는 사람']
/** What a house stands for, as the thing a planet is in charge of and as the name of the house. */
const HOUSE: Readonly<Partial<Record<KindId, { thing: Two; ko: string }>>> = {
  project: { thing: ['making things', '만들기'], ko: '만들기' },
  chores: { thing: ['chores', '집안일'], ko: '집안일' },
  study: { thing: ['learning', '공부'], ko: '공부' },
  work: { thing: ['work', '일'], ko: '일' },
  friends: { thing: ['friends', '친구'], ko: '친구' },
  rest: { thing: ['rest', '쉬는 시간'], ko: '쉬는' },
  travel: { thing: ['short trips', '짧은 여행'], ko: '짧은 여행' },
}
const SCHOOL_HOUSE = { thing: ['school', '학교'] as Two, ko: '학교' }

export interface SkyFact {
  word: SkyWord
  angle?: SkyAngle
  source?: 'planet' | 'moon' | 'ruler'
  /** Angles in the night (word `night`). */
  count?: number
  /** Birth time known: only then a minute is told. */
  timed: boolean
  missing: 'time' | 'place' | null
  young: boolean
  /** It says the opposite of the reason the day was picked for, and saju was followed. */
  over?: boolean
  /** The sentence of the mark names this very angle as a bad spot. */
  marked?: boolean
}
const isLight = (body: string) => body === 'Sun' || body === 'Moon'
const the = (body: string) => `${isLight(body) ? 'the ' : ''}${BODY[body].en}`
const isGood = (a: SkyAngle) =>
  a.aspect === 'trine' || a.aspect === 'sextile' || (a.aspect === 'conjunction' && a.polarity > 0)

/** The line for a kind from Western astrology: its reason, or honestly why there is none. */
export function skyLine(kind: KindId, f: SkyFact, L: AppLocale): string {
  const say = (en: string, ko: string) => (L === 'ko' ? WEST.ko + ko : WEST.en + en)
  const house = kind === 'work' && f.young ? SCHOOL_HOUSE : HOUSE[kind]
  const w = wordsOf(kind, f.young)
  // An angle that does not count is told with its thing: the next line may speak for another one.
  const about = josa(w.name[1], '과', '와')
  const [houseEn, houseKo] = house ? [`house of ${house.thing[0]}`, `${house.ko} 칸`] : ['', '']
  const a = f.angle
  switch (f.word) {
    case 'unknown':
      return f.missing === 'place'
        ? say(
            'we couldn’t check this one without your birth place.',
            '태어난 곳을 몰라서 이 일은 보지 못했어요.'
          )
        : say(
            'we couldn’t check this one without your birth time.',
            '태어난 시간을 몰라서 이 일은 보지 못했어요.'
          )
    case 'mixed':
      return say(
        `good and hard angles for ${w.also[0]} on the same day, so we don’t count them.`,
        `${about} 이어지는 좋은 각도와 나쁜 각도가 같이 있어서 세지 않았어요.`
      )
    case 'short':
      return say(
        `the Moon is in your ${houseEn} for only part of the day, so we don’t count it.`,
        `달이 내 ${houseKo}에 잠깐만 있어서 세지 않았어요.`
      )
    case 'place':
      return say(
        `the Moon is in your ${houseEn}. That alone is not a reason.`,
        `달이 내 ${houseKo}에 있어요. 이것만으로는 이유로 세지 않아요.`
      )
    case 'night': {
      const one = (f.count ?? 1) === 1
      const time = one && f.timed && a ? clock(a.time, L) : null
      return say(
        `the only ${one ? 'angle' : 'angles'} for ${w.also[0]} ${one ? 'was' : 'were'} ${time ? `at ${time}` : 'before 6 am'}, too early for us to count.`,
        `${about} 이어지는 각도는 ${time ?? '새벽 6시 전'}에 지나가서 세지 않았어요.`
      )
    }
  }
  if (f.word === 'none' || !a)
    return say('nothing for or against it that day.', '이날은 이 일에 좋다 나쁘다 할 게 없어요.')

  const [T, B] = [BODY[a.target], BODY[a.body]]
  const wa = josa(T.ko, '과', '와').slice(T.ko.length)
  const meets = a.aspect === 'conjunction'
  /** Venus square or opposite Venus or Jupiter: neither good nor hard. */
  const flat = !meets && !isGood(a) && a.polarity === 0
  const [how, howKo] = meets
    ? ['meets', '만나요']
    : flat
      ? ['makes an angle to', '각도가 있어요']
      : isGood(a)
        ? ['makes a good angle to', '좋은 각도예요']
        : ['makes a hard angle to', '나쁜 각도예요']
  // The planet in charge of a house stands for that house only, not for what it means by itself.
  const own = f.source === 'planet' ? PLANET_FOR[a.target] : undefined
  const role: Two | undefined =
    f.source === 'ruler' && house
      ? [`in charge of ${house.thing[0]}`, `${house.thing[1]} 담당`]
      : undefined
  const means = role ?? (own && a.target === 'Venus' && f.young ? LIKED : own)
  const target = `your birth ${T.en}${means ? ` (${means[0]})` : ''}`
  const targetKo = `태어난 때의 ${T.ko}${means ? `(${means[1]})` : ''}${wa}`
  const time = f.timed ? clock(a.time, L) : null
  const inside = f.source === 'moon' && !!house

  const fact = inside
    ? `the Moon is in your ${houseEn} and ${how} ${the(a.target)} in your birth chart${time ? ` (${time})` : ''}.`
    : `${the(a.body)} ${how} ${target}${time ? ` at ${time}` : ''}.`
  const factKo = inside
    ? `달이 내 ${houseKo}을 지나고, 거기서 ${targetKo} ${howKo}${time ? ` (${time})` : ''}.`
    : `${time ? `${time}에 ` : ''}${josa(B.ko, '이', '가')} ${targetKo} ${howKo}.`
  const tail: Two | null =
    f.word === 'touch'
      ? meets || flat
        ? f.marked
          ? [
              `It lowers the day a little, but we don’t count it for or against ${w.also[0]}.`,
              '이날을 조금 낮추지만, 이 일에 좋다 나쁘다로는 세지 않아요.',
            ]
          : ['We don’t count that either way.', '좋다 나쁘다로는 세지 않아요.']
        : f.marked
          ? [
              `It lowers the day a little, but we don’t count it against ${w.also[0]}.`,
              '이날을 조금 낮추지만, 이 일을 말리는 이유로는 세지 않아요.',
            ]
          : ['We don’t count that against it.', '이 일을 말리는 이유로는 세지 않아요.']
      : f.over
        ? ['We went with Korean astrology here.', '여기서는 사주를 따랐어요.']
        : null
  // A meeting that speaks against something is one with moving Mars: no angle of 90 or 180 degrees.
  const hard: Two | null =
    meets && f.word === 'against'
      ? ['We count that as a hard one.', '이건 나쁜 쪽으로 세요.']
      : null
  const rest = [hard, tail].filter((x): x is Two => !!x)
  return say(
    [fact, ...rest.map((x) => x[0])].join(' '),
    [factKo, ...rest.map((x) => x[1])].join(' ')
  )
}

/** Western astrology speaks about another kind that day: '(Moon and Mercury, 2:10 pm)'. */
export function extraLine(
  kind: KindId,
  f: { angle: SkyAngle; timed: boolean; young: boolean; side: Side },
  L: AppLocale
): string {
  const w = wordsOf(kind, f.young)
  const { body, target, time } = f.angle
  const [B, T] = [BODY[body], BODY[target]]
  const at = f.timed ? clock(time, L) : null
  if (L === 'ko') {
    const why = `${at ? `${at}, ` : ''}${josa(B.ko, '과', '와')} ${body === target ? '태어난 때의 ' : ''}${T.ko}`
    return f.side === 'do'
      ? `서양 점성술로는 ${w.also[1]}도 좋은 날이에요 (${why}).`
      : `서양 점성술로는 ${josa((w.alsoLeave ?? w.also)[1], '은', '는')} 다른 날이 나아요 (${why}).`
  }
  const why = `${B.en} and ${body === target ? 'your birth ' : ''}${T.en}${at ? `, ${at}` : ''}`
  return f.side === 'do'
    ? `By Western astrology it is also a good day for ${w.also[0]} (${why}).`
    : `By Western astrology ${(w.alsoLeave ?? w.also)[0]} ${w.alsoLeave?.[0] === 'chores' ? 'are' : 'is'} better another day, too (${why}).`
}

/** The Western line of a day without a kind. */
export const skyNothing = (side: Side, missing: 'time' | 'place' | null, L: AppLocale): string => {
  const say = (en: string, ko: string) => (L === 'ko' ? WEST.ko + ko : WEST.en + en)
  if (missing)
    return missing === 'time'
      ? say(
          'without your birth time we could check only a few things, and none stands out.',
          '태어난 시간을 몰라서 몇 가지만 봤는데, 따로 나온 일은 없어요.'
        )
      : say(
          'without your birth place we could check only a few things, and none stands out.',
          '태어난 곳을 몰라서 몇 가지만 봤는데, 따로 나온 일은 없어요.'
        )
  return side === 'do'
    ? say('no good thing to do stands out that day.', '이날 특별히 하기 좋은 일은 안 나왔어요.')
    : say('no one thing to put off stands out that day.', '이날 꼭 집어 미룰 일은 안 나왔어요.')
}

// ── Notes ───────────────────────────────────────────────────────────

const NOTES = {
  both: [
    'One reason in Korean astrology, one in Western astrology.',
    '사주와 서양 점성술에 이유가 하나씩 있어요.',
  ],
  trip: [
    'Korean astrology has long read this animal as movement. Calling it a good day for a trip is our own rule.',
    '사주에서는 옛날부터 이 동물을 움직임으로 읽어요. 여행하기 좋은 날로 읽은 건 우리 방식이에요.',
  ],
  resting: [
    'Korean astrology has twelve stages, and this one is quiet. Calling it a day to rest is our own rule.',
    '사주의 열두 단계 중 조용한 단계예요. 쉬는 날로 읽은 건 우리 방식이에요.',
  ],
  strong: [
    'Picking days like this for exercise is our own rule.',
    '이런 날을 운동하는 날로 고른 건 우리 방식이에요.',
  ],
  any: [
    'A good day, with no one thing that stands out.',
    '좋은 날이에요. 딱 한 가지로 정해지지는 않았어요.',
  ],
  nothingGood: [
    'Neither one names a good thing to do that day. Take it easy if you like.',
    '이날 특별히 하기 좋은 일은 두 쪽 모두에서 안 나왔어요. 쉬어 가도 좋아요.',
  ],
  nothingToLeave: [
    'We found no one thing to put off that day. Take it easy if you like.',
    '이날 꼭 집어 미룰 일은 찾지 못했어요. 쉬어 가도 좋아요.',
  ],
} as const satisfies Record<string, Two>
export type NoteId = keyof typeof NOTES
export const noteLine = (id: NoteId, L: AppLocale): string => pick(NOTES[id], L)

/** No kind was picked, but Western astrology is for one that saju holds something against. */
export const heldNote = (kind: KindId, young: boolean, L: AppLocale): string => {
  const w = wordsOf(kind, young)
  return L === 'ko'
    ? `눈에 띄는 일이 없어서 쉬는 날로 골랐어요. 서양 점성술로는 ${w.day[1]} 좋은 날인데, 사주에 걸리는 점이 있어요.`
    : `Nothing stands out, so we picked rest. Western astrology is for ${w.also[0]}, but Korean astrology has something against it.`
}
