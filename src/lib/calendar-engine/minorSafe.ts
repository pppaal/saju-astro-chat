/**
 * 미성년 안전 — cross-activation/shinsal 서술의 성인 도메인(결혼·공직·투자·
 * 삼각관계·승진 등) 절을 연령 적합 표현으로 치환한다(감사 C3).
 *
 * cross 텍스트는 saju-astro-mapping 의 고정 사전에서 오므로 알려진 advice 절을
 * phrase-level 로 교체하고, 변형 누수 대비 성인 어휘 토큰 fallback 도 둔다.
 * 게이트 나이는 만 19세 미만(결혼·투자·공직 콘텐츠 기준).
 */
const MINOR_GATE_AGE = 19

const PHRASE_KO: Array<[string, string]> = [
  ['윗선의 인정·승진·공식 무대에 우호', '선생님·어른의 인정, 발표 무대에 좋아요'],
  ['자격·면허·공직·법적 정당화에 우호', '자격·시험·규칙 익히기에 좋아요'],
  ['결혼·계약·구매에 우호', '약속·계획·용돈 관리에 좋아요'],
  ['신사업·투자 검토에 우호', '새 도전·계획 세우기에 좋아요'],
  ['공동 지출·보증·삼각관계는 한 박자 늦추기', '친구와의 돈거래·약속은 한 박자 늦추기'],
  [
    '출장·이주·도전엔 동력, 다만 서두른 운전·일정은 한 박자 늦추기',
    '이동·여행·도전엔 동력, 다만 서두른 일정은 한 박자 늦추기',
  ],
  // 실제 풀 문장 — 토큰 치환만으론 어색해지는 곳(calendar-fix 리뷰 3번).
  ['공동 지갑·계 모임·보증서', '공동 지갑·친구와의 돈거래'],
  ['보증·임대·자격 관련 서류', '신분증·자격 관련 서류'],
  ['판은 크게 보되 베팅은 작게', '판은 크게 보되 걸음은 작게'],
  ['욕심에 베팅 키우기·무리한 빚', '욕심에 판 키우기·무리하게 돈 빌리기'],
  ['새 투자나 빚은 벌이지 마세요', '새 큰 지출이나 돈 빌리기는 하지 마세요'],
  ['베풂이 곧 투자가 되어', '베풂이 곧 좋은 씨앗이 되어'],
  ['자격·면허·승인', '자격·시험·승인'],
  ['시험·고시·승진 시험', '시험·자격 시험'],
  ['인정·승진', '인정·성장'],
  ['승진·인정', '성장·인정'],
]
const PHRASE_EN: Array<[string, string]> = [
  [
    'Favors recognition from above, promotion, and the formal stage',
    'Good for recognition from teachers and grown-ups, and the stage',
  ],
  [
    'Favors licenses, public office, and legal legitimacy',
    'Good for earning qualifications and learning the rules',
  ],
  ['Favors marriage, contracts, and purchases', 'Good for promises, plans, and pocket-money care'],
  ['Favors new ventures and weighing investments', 'Good for new challenges and making plans'],
  [
    'Sleep on joint spending, guarantees, and love triangles',
    'Take it slow with money lent to friends and with promises',
  ],
  [
    'Drive for trips, relocation, and bold moves; just slow rushed driving and schedules by a beat',
    'Drive for trips and bold moves; just slow rushed schedules by a beat',
  ],
  // 실제 풀 문장 — 'guarantee' 가 명사 수식어이거나 'bet' 이 동사·관용구인 곳은 문구째로
  // 바꾼다. 토큰으로 바꾸면 'sort out a promise made for others, lease and credential papers',
  // 'place the risk small' 처럼 깨졌다(calendar-fix 리뷰 3번).
  ['sort out guarantee, lease and credential papers', 'sort out ID and credential papers'],
  ['place the bet small', 'keep each step small'],
  ['place bets carefully', 'pick your moves carefully'],
  ['one-shot bet', 'one-shot move'],
  ['sizing up the bet on greed', 'pushing your luck out of greed'],
  ['get-rich-quick bets', 'get-rich-quick schemes'],
  ['the urge to bet aggressively', 'the urge to take big risks'],
  ['keep gambles like crypto or betting at bay', 'keep get-rich-quick ideas at bay'],
  ['an investment that circles back', 'a seed that circles back'],
  ['today’s investment pitch', 'today’s money pitch'],
  ['recognition and promotion', 'recognition and growth'],
  ['licensing and promotion tests', 'licensing and level tests'],
]
// 토큰 fallback — phrase 가 살짝 달라도 남은 성인 어휘를 차단.
// 순서 주의 — 긴/구체 phrase 를 앞에 둬 부분치환 뒤 남은 토큰이 어색해지지 않게.
const TOKEN_KO: Array<[RegExp, string]> = [
  [/좋은 인연·배우자운/g, '좋은 친구운'],
  [/배우자운/g, '친구운'],
  [/배우자/g, '가까운 친구'],
  [/결혼/g, '약속'],
  [/공직/g, '진로'],
  [/면허/g, '자격'],
  [/투자/g, '계획'],
  [/투기/g, '조급함'],
  [/코인·도박 같은 한탕/g, '요행'],
  [/도박/g, '내기'],
  [/코인/g, '용돈 모으기'],
  [/한탕/g, '요행'],
  [/베팅/g, '내기'],
  [/삼각관계/g, '친구 사이 다툼'],
  [/승진/g, '인정받는 일'],
  [/썸/g, '친한 사이'],
  // 돈거래·계약·직장 어휘(감사 ai-text-14) — 미성년 화면에 대출·보증·계약·빚·연봉이 그대로 나갔다.
  [/보증서/g, '약속 문서'],
  [/보증/g, '남의 약속 떠안기'],
  [/대출/g, '돈 빌리기'],
  // 명사 '빚'만 — 동사 '빚다'(빚는·빚어)는 그대로('손으로 빚는 산출').
  [/빚(?=[을이은도과와만·,.)\s]|$)/g, '빌린 돈'],
  [/계약서/g, '약속 문서'],
  [/계약/g, '약속'],
  [/연봉/g, '용돈'],
  [/상사/g, '선생님'],
]
const TOKEN_EN: Array<[RegExp, string]> = [
  [/\bmarriage\b/gi, 'a promise'],
  [/\bspouse\b/gi, 'a close friend'],
  [/\bpublic office\b/gi, 'a path'],
  [/\blicen[cs]es?\b/gi, 'qualifications'],
  [/\ban investment\b/gi, 'a plan'],
  [/\binvestments?\b/gi, 'plans'],
  [/\bspeculation\b/gi, 'haste'],
  // 도박·내기는 '친구와 내기' 로 바꾸지 않는다(감사 ai-text-14) — 요행 어휘로.
  [/\bgambl(?:ing|es)\b/gi, 'risky shortcuts'],
  [/\bgamble\b/gi, 'risky shortcut'],
  [/\bbetting\b/gi, 'risky shortcuts'],
  [/\bbets\b/gi, 'risky moves'],
  [/\ba bet\b/gi, 'a risky move'],
  [/\bbet\b/gi, 'risk'],
  [/\bcrypto\b/gi, 'saving up'],
  [/\bcoins?\b/gi, 'saving up'],
  [/\blotter(?:y|ies)\b/gi, 'a raffle'],
  [/\blove triangles?\b/gi, 'friend squabbles'],
  [/\bpromotion\b/gi, 'recognition'],
  // 돈거래·계약·직장 어휘(감사 ai-text-14).
  [/\b(?:an )?unpaid loan or receivable\b/gi, 'something a friend still owes you'],
  [/\bloan papers\b/gi, 'paperwork'],
  [/\bco-?sign(?:ing|ed|s)?\b/gi, 'vouching for others'],
  [/\bguarantees\b/gi, 'promises made for others'],
  [/\bguarantee\b/gi, 'a promise made for others'],
  [/\bguarantor\b/gi, 'a stand-in'],
  [/\bpersonal loans\b/gi, 'borrowing'],
  [/\bloans?\b/gi, 'borrowing'],
  [/\bdebts?\b/gi, 'IOUs'],
  [/\blending\b/gi, 'handing money over'],
  [/\bcontracts\b/gi, 'agreements'],
  [/\bcontract\b/gi, 'agreement'],
  [/\bboss\b/gi, 'teacher'],
  [/\bsalary\b/gi, 'allowance'],
]

export function isMinorAge(age: number | undefined): boolean {
  return typeof age === 'number' && age < MINOR_GATE_AGE
}

// 받침 유무로 갈리는 조사 쌍 [받침 있음, 받침 없음]. 긴 것 먼저(이나 → 이, 으로 → 로).
const JOSA_PAIRS: Array<[string, string]> = [
  ['이나', '나'],
  ['으로', '로'],
  ['은', '는'],
  ['이', '가'],
  ['을', '를'],
  ['과', '와'],
]
const JOSA_ANY = JOSA_PAIRS.flat()
  .sort((a, b) => b.length - a.length)
  .join('|')

/** 마지막 음절의 받침 — 없음 0, ㄹ 8, 그 외 양수. 한글 음절이 아니면 -1. */
function finalConsonant(word: string): number {
  const code = word.charCodeAt(word.length - 1) - 0xac00
  return code >= 0 && code < 11172 ? code % 28 : -1
}

/** word 뒤에 붙을 조사 형태 — '투자나' 를 '계획' 으로 바꾸면 '계획이나'. */
function josaFor(word: string, josa: string): string {
  const jong = finalConsonant(word)
  if (jong < 0) return josa
  const pair = JOSA_PAIRS.find(([c, v]) => c === josa || v === josa)
  if (!pair) return josa
  // '(으)로' 는 받침 없음·ㄹ 받침 뒤에서 '로'.
  if (pair[0] === '으로') return jong === 0 || jong === 8 ? '로' : '으로'
  return jong === 0 ? pair[1] : pair[0]
}

/**
 * KO 토큰 치환 + 바로 뒤 조사 맞추기. 치환어와 원래 낱말의 받침이 달라 '계획나'·
 * '떠안기은'·'조급함는' 처럼 조사가 어긋났다(calendar-fix 리뷰 3번). 조사가 낱말 끝에
 * 붙은 경우(뒤가 한글이 아닐 때)만 고치고, 복합어 안('보증인' 등)은 치환만 한다.
 */
function replaceKoToken(text: string, re: RegExp, to: string): string {
  const withJosa = new RegExp(`(?:${re.source})(${JOSA_ANY})(?![가-힣])`, 'g')
  return text.replace(withJosa, (_m, josa: string) => to + josaFor(to, josa)).replace(re, to)
}

/** 성인 도메인 절을 연령 적합 표현으로 치환. 비-string/빈값은 그대로. */
export function minorSafeText<T extends string | undefined>(text: T, lang: 'ko' | 'en'): T {
  if (!text) return text
  let out: string = text
  for (const [a, b] of lang === 'ko' ? PHRASE_KO : PHRASE_EN) out = out.split(a).join(b)
  if (lang === 'ko') for (const [re, b] of TOKEN_KO) out = replaceKoToken(out, re, b)
  else for (const [re, b] of TOKEN_EN) out = out.replace(re, b)
  return out as T
}

/** 테스트용 — 치환어 목록(조사 일치·풀 전체 검사에 쓴다). */
export const MINOR_SAFE_REPLACEMENTS = {
  ko: [...PHRASE_KO.map(([, b]) => b), ...TOKEN_KO.map(([, b]) => b)],
  en: [...PHRASE_EN.map(([, b]) => b), ...TOKEN_EN.map(([, b]) => b)],
} as const

/**
 * 미성년 안전 — 파생 카피 객체의 모든 문자열을 재귀로 정화(감사 C3-hole). 키가
 * `...En` 이면 EN 어휘로, `...Ko` 면 KO 어휘로, 그 외 키는 상위에서 물려받은 언어
 * (최상위는 en 인자)로 minorSafeText 적용. minorSafeText 는 성인 도메인 토큰(결혼·투자·도박·배우자…)만
 * 치환하므로 라벨·아이콘·키에 걸어도 무해하다. 입력은 바꾸지 않고 새 객체를 돌려준다.
 */
export function deepMinorSafe<T>(v: T, en: boolean): T {
  if (typeof v === 'string') return minorSafeText(v, en ? 'en' : 'ko') as unknown as T
  if (Array.isArray(v)) return v.map((x) => deepMinorSafe(x, en)) as unknown as T
  if (v && typeof v === 'object') {
    const out: Record<string, unknown> = {}
    for (const [k, val] of Object.entries(v)) {
      const childEn = /En$/.test(k) ? true : /Ko$/.test(k) ? false : en
      out[k] = deepMinorSafe(val, childEn)
    }
    return out as unknown as T
  }
  return v
}

/** isMinor 면 deepMinorSafe(KO 기본, `...En` 키는 EN), 아니면 원본 그대로. */
export function minorSafeAll<T>(o: T, isMinor: boolean): T {
  return isMinor ? deepMinorSafe(o, false) : o
}

/** {ko,en} 두 필드를 한 번에 정화하는 헬퍼 — 객체 in-place 수정. */
export function sanitizeCrossEntry(
  e: Record<string, unknown>,
  koField: string,
  enField: string
): void {
  if (typeof e[koField] === 'string') e[koField] = minorSafeText(e[koField] as string, 'ko')
  if (typeof e[enField] === 'string') e[enField] = minorSafeText(e[enField] as string, 'en')
}
