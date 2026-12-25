import type { SiteLocale } from '@/components/site/links'
import { PLANET_KO } from '@/lib/calendar-engine/data/planetNames'
import type { SajuCompatPillarRel } from '@/lib/compatibility/sajuSynastryFacts'
import type { ElementKey } from '@/lib/report/facts/labels'
import { PILLAR_NAMES, type PillarKey } from '@/lib/report/facts/sajuFacts'
import { josa } from '@/lib/utils/josa'

/** 'True Node' is what the engine calls it, not what people say. */
export const pointName = (key: string, locale: SiteLocale): string =>
  key === 'True Node'
    ? { en: 'North Node', ko: '노스 노드' }[locale]
    : locale === 'ko'
      ? (PLANET_KO[key] ?? key)
      : key

export const PILLAR_KEY: Record<SajuCompatPillarRel['aPillar'], PillarKey> = {
  년: 'year',
  월: 'month',
  일: 'day',
  시: 'hour',
}

type Bilingual = Record<SiteLocale, string>

/** What a tie between two pillars means, by its kind. The first one in this order counts when there are several. */
const TIES: readonly [tag: string, text: Bilingual][] = [
  ['충', { en: 'A clash that shakes your footing.', ko: '삶의 기반이 흔들리는 충돌이에요.' }],
  ['형', { en: 'The closer you get, the more it grates.', ko: '가까울수록 거슬려요.' }],
  [
    '자형',
    { en: 'An inner friction that each carries alone.', ko: '각자 안고 가는 내적 마찰이에요.' },
  ],
  [
    '천간충',
    { en: 'Aims meet head-on, which also stirs you up.', ko: '뜻이 정면으로 부딪혀 자극이 돼요.' },
  ],
  ['천간합', { en: 'Your aims and ideals line up.', ko: '뜻과 명분이 통해요.' }],
  ['육합', { en: 'You fit together gently.', ko: '속궁합이 부드럽게 맞물려요.' }],
  ['삼합', { en: 'You rally toward a shared goal.', ko: '같은 목표로 뭉쳐요.' }],
  ['방합', { en: 'You gather one way, like a season.', ko: '계절처럼 한 방향으로 모여요.' }],
  ['파', { en: 'Something that breaks up and scatters.', ko: '깨고 흩어놓아요.' }],
  ['해', { en: 'A quiet wearing-away.', ko: '은근히 갉아먹어요.' }],
]

export function tieText(tags: readonly string[], locale: SiteLocale): string {
  const found = TIES.find(([tag]) => tags.includes(tag))
  if (found) return found[1][locale]
  return { en: 'A tie between the two pillars.', ko: '두 기둥이 엮여 있어요.' }[locale]
}

/** How somebody comes across to the other one, by the part they play in that person's chart. */
const COMES: Record<string, Bilingual> = {
  정관: { en: 'settles in as a steady presence', ko: '듬직하게 자리 잡아요' },
  편관: { en: 'pulls hard', ko: '강하게 끌어당겨요' },
  정재: { en: 'brings a settling calm', ko: '안정감으로 스며들어요' },
  편재: { en: 'comes lively and open', ko: '활달하게 다가와요' },
  정인: { en: 'wraps around you warmly', ko: '포근하게 감싸줘요' },
  편인: { en: 'draws you in, in a curious way', ko: '묘하게 끌려요' },
  식신: { en: 'is easy to be with', ko: '편안하게 어울려요' },
  상관: { en: 'sparks and stirs', ko: '톡톡 튀게 자극해요' },
  비견: { en: 'stands beside you like an ally', ko: '동지처럼 나란히 서요' },
  겁재: { en: 'meets you with a competitive edge', ko: '경쟁하듯 부딪혀요' },
}

/** Where a planet lands in the other person's chart. The first one in this order says the most about a couple. */
const AREAS: readonly [house: number, text: Bilingual][] = [
  [
    7,
    {
      en: 'area of partnership and marriage: it pulls toward commitment.',
      ko: '동반자·결혼 자리에 있어요. 관계를 진지하게 끌고 가요.',
    },
  ],
  [
    8,
    {
      en: 'area of depth and merging: an intense, entangling pull.',
      ko: '깊은 결합·변화 자리에 있어요. 강렬하게 얽혀요.',
    },
  ],
  [
    5,
    {
      en: 'area of romance and play: the spark comes alive here.',
      ko: '연애·즐거움 자리에 있어요. 설렘이 살아나요.',
    },
  ],
  [
    1,
    {
      en: 'area of self and image: a strong first impression.',
      ko: '자아·인상 자리에 있어요. 첫인상부터 강하게 남아요.',
    },
  ],
  [
    4,
    {
      en: 'area of home and roots: you build a refuge together.',
      ko: '가정·뿌리 자리에 있어요. 함께 쉴 곳을 만들어요.',
    },
  ],
  [
    10,
    {
      en: 'area of career and standing: it lifts you in the world.',
      ko: '일·지위 자리에 있어요. 사회에서 서로 끌어줘요.',
    },
  ],
]

/** The one planet that says the most, and the sentence for it. */
export function strongestArea<T extends { house: number }>(
  rows: readonly T[],
  locale: SiteLocale
): { row: T; text: string } | null {
  for (const [house, text] of AREAS) {
    const row = rows.find((candidate) => candidate.house === house)
    if (row) return { row, text: text[locale] }
  }
  return null
}

interface CoupleChartWords {
  title: string
  lead: string
  close: string
  loading: string
  failed: string
  barsNote: string
  /** The strongest saju sign: one stands in the other one's partner seat. */
  seatLead: (who: string, other: string, feeling: string) => string
  aspectLead: (a: string, b: string, label: string, strength: string) => string
  each: string
  ties: string
  bothPillars: (pillar: PillarKey) => string
  twoPillars: (nameA: string, a: PillarKey, nameB: string, b: PillarKey) => string
  saju: { title: string; lead: string }
  natures: string
  natureLine: (a: { name: string; element: string }, b: { name: string; element: string }) => string
  spouse: (who: string, other: string) => string
  seat: string
  comes: (other: string, sibsin: string, feeling: string) => string
  pillars: (name: string) => string
  places: Record<PillarKey, string>
  roles: string
  noPillars: string
  elements: {
    title: string
    none: string
    trait: Record<ElementKey, string>
    leans: (name: string, element: string, trait: string) => string
  }
  stars: { title: string; lead: string; contacts: string; areas: string }
  contact: (nameA: string, a: string, nameB: string, b: string) => string
  into: (from: string, to: string) => string
  lands: (planet: string, to: string, area: string) => string
  wheel: {
    title: (nameA: string, nameB: string) => string
    inside: (name: string) => string
    outside: (name: string) => string
    rising: string
    places: string
    none: string
  }
}

const pillarKo = (pillar: PillarKey) =>
  pillar === 'year' ? '연주' : `${PILLAR_NAMES[pillar].ko}주`
const pillarEn = (pillar: PillarKey) => PILLAR_NAMES[pillar].en.toLowerCase()

export const COUPLE_CHART_WORDS: Record<SiteLocale, CoupleChartWords> = {
  en: {
    title: 'Couple chart',
    lead: 'Both birth charts side by side: saju first, then the stars.',
    close: 'Close',
    loading: 'Comparing your two charts',
    failed:
      'The comparison didn’t come through. Each chart on its own is below. For the rest, close this window and open it again.',
    barsNote:
      'The bars weigh what pulls you together and what rubs, in your saju and in your stars. For more, ask the counselor.',
    seatLead: (who, other, feeling) =>
      `${other} stands right in ${who}’s partner seat. That means ${feeling}.`,
    aspectLead: (a, b, label, strength) => `${a} and ${b}: ${label}, ${strength}.`,
    each: 'Each of you',
    ties: 'Where saju ties you together',
    bothPillars: (pillar) => `Both ${pillarEn(pillar)} pillars`,
    twoPillars: (nameA, a, nameB, b) =>
      `${nameA}’s ${pillarEn(a)} pillar and ${nameB}’s ${pillarEn(b)} pillar`,
    saju: {
      title: 'Your saju together',
      lead: 'Where your eight characters pull together, where they clash, and whether one of you brings what the other is missing.',
    },
    natures: 'Your core natures',
    natureLine: (a, b) => `${a.name} is ${a.element} and ${b.name} is ${b.element}.`,
    spouse: (who, other) => `What ${other} is for ${who}`,
    seat: 'partner seat',
    comes: (other, sibsin, feeling) =>
      `${other} ${COMES[sibsin]?.en ?? 'reads as a partner'}: ${feeling}.`,
    pillars: (name) => `${name}’s four pillars`,
    places: { hour: 'later years', day: 'the person', month: 'work', year: 'early years' },
    roles: 'Role',
    noPillars: 'The saju chart isn’t ready yet.',
    elements: {
      title: 'Five elements: who fills whose gap',
      none: 'The elements aren’t counted yet.',
      trait: {
        wood: 'creativity',
        fire: 'drive',
        earth: 'stability',
        metal: 'decision',
        water: 'flexibility',
      },
      leans: (name, element, trait) => `${name} leans toward ${element}, which is ${trait}.`,
    },
    stars: {
      title: 'Your stars together',
      lead: 'Both birth charts on one wheel: where you are drawn together, where you rub, and whose planets enter the other’s life areas.',
      contacts: 'Pull and friction',
      areas: 'Whose planet enters whose area',
    },
    contact: (nameA, a, nameB, b) => `${nameA}’s ${a} and ${nameB}’s ${b}`,
    into: (from, to) => `${from} in ${to}’s life`,
    lands: (planet, to, area) => `${planet} lands in ${to}’s ${area}`,
    wheel: {
      title: (nameA, nameB) => `The birth charts of ${nameA} and ${nameB} on one wheel`,
      inside: (name) => `${name}, inside`,
      outside: (name) => `${name}, outside`,
      rising: 'The red rings on the edge mark the rising signs.',
      places: 'Which sign each planet stands in',
      none: 'The birth charts aren’t ready yet.',
    },
  },
  ko: {
    title: '궁합 차트',
    lead: '두 사람의 출생 차트를 나란히 놓았어요. 사주가 먼저, 별자리가 다음이에요.',
    close: '닫기',
    loading: '두 사람의 차트를 견주고 있어요',
    failed:
      '비교한 내용을 받지 못했어요. 각자의 차트는 아래에 있어요. 나머지는 창을 닫았다가 다시 열어 주세요.',
    barsNote:
      '이 막대는 두 사람의 사주와 별자리에서 끌어당기는 기운과 부딪히는 기운을 함께 본 거예요. 더 깊은 이야기는 상담사에게 물어보세요.',
    seatLead: (who, other, feeling) =>
      `${josa(other, '이/가')} ${who}의 배우자 자리에 있어요. ‘${feeling}’의 짝이에요.`,
    aspectLead: (a, b, label, strength) =>
      `${josa(a, '이/가')} ${josa(b, '과/와')} ${josa(label, '으로/로')} ${strength} 이어져 있어요.`,
    each: '각자를 한 줄로',
    ties: '사주가 어디서 이어지는지',
    bothPillars: (pillar) => `둘의 ${pillarKo(pillar)}`,
    twoPillars: (nameA, a, nameB, b) =>
      `${nameA}의 ${josa(pillarKo(a), '과/와')} ${nameB}의 ${pillarKo(b)}`,
    saju: {
      title: '사주를 겹쳐 보면',
      lead: '두 사람의 여덟 글자가 어디서 끌어당기고(합), 어디서 부딪히고(충·형), 한쪽에 부족한 기운을 상대가 채워주는지를 봐요.',
    },
    natures: '두 사람의 본질(일간)',
    natureLine: (a, b) =>
      `${josa(a.name, '은/는')} ${a.element}, ${josa(b.name, '은/는')} ${b.element}.`,
    spouse: (who, other) => `${who}에게 ${josa(other, '은/는')}`,
    seat: '배우자 자리',
    comes: (_other, sibsin, feeling) =>
      `‘${feeling}’의 짝이에요. ${COMES[sibsin]?.ko ?? '짝으로 다가와요'}.`,
    pillars: (name) => `${name}의 사주 여덟 글자`,
    places: { hour: '말년·자녀', day: '나', month: '청년·직업', year: '초년·조상' },
    roles: '십성',
    noPillars: '사주가 아직 계산되지 않았어요.',
    elements: {
      title: '오행, 서로 채워주는 기운',
      none: '오행이 아직 계산되지 않았어요.',
      trait: {
        wood: '창의력',
        fire: '추진력',
        earth: '안정성',
        metal: '결단력',
        water: '유연성',
      },
      leans: (name, element, trait) => `${josa(name, '은/는')} ${element}(${trait}) 기운이 커요.`,
    },
    stars: {
      title: '별자리를 겹쳐 보면',
      lead: '두 사람의 출생 차트를 한 바퀴에 놓고, 어디서 끌리고 어디서 부딪히는지, 누가 상대의 어느 삶의 영역에 들어오는지 봐요.',
      contacts: '끌림과 마찰',
      areas: '누가 상대의 어느 자리에',
    },
    contact: (nameA, a, nameB, b) => `${nameA}의 ${josa(a, '과/와')} ${nameB}의 ${b}`,
    into: (from, to) => `${to}의 삶 속 ${from}`,
    lands: (planet, to, area) => `${josa(planet, '이/가')} ${to}의 ${area}`,
    wheel: {
      title: (nameA, nameB) => `${josa(nameA, '과/와')} ${nameB}의 출생 차트를 겹친 그림`,
      inside: (name) => `안쪽은 ${name}`,
      outside: (name) => `바깥쪽은 ${name}`,
      rising: '테두리의 붉은 고리는 상승궁이에요.',
      places: '행성이 있는 별자리',
      none: '출생 차트가 아직 계산되지 않았어요.',
    },
  },
}
