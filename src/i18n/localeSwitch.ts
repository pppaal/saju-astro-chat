/**
 * 로케일 스위치 — 제품이 어떤 언어를 서빙하는지 정하는 **단 하나의 지점**.
 *
 * Owner decision 20 (2026-11-29): 해외 타깃으로 당분간 영어 전용(EN-only)으로 서빙한다.
 * KO_ENABLED=false 인 동안 모든 방문자는 Accept-Language · locale 쿠키 · ?lang/?locale ·
 * /ko URL 과 무관하게 영어를 받는다. 한국어 문자열·컴포넌트(ko/en 쌍)는 지우지 않고
 * 그대로 둔다 — 이 상수 하나를 true 로 바꾸면 예전 동작(/ko 리라이트 · EN/KO 토글 ·
 * hreflang ko · sitemap /ko)이 그대로 돌아온다.
 * 그래서 영어 전용 중엔 locale 쿠키(·localStorage)를 쓰지도 덮어쓰지도 않는다(proxy · I18nProvider).
 * 여기서 locale=en 을 심어 두면 스위치를 켠 뒤에도 그 방문자는 쿠키 때문에 영어에 묶인다.
 * (public/manifest.json 의 "lang" 은 스위치 대상이 아니다 — 매니페스트 name/description 이
 * 영어라 'en' 으로 고정한 정적 값이다.)
 *
 * 로케일을 정하거나 클라이언트 입력을 믿는 곳(proxy · detectServerLocale · I18nProvider ·
 * API 의 locale/lang 입력 · 푸시 수신 로케일 · 공유 링크 isKo)은 전부 이 모듈을 거친다.
 * 단 하나의 예외: 채팅 답 언어(chatReplyLang, 파일 끝) — 사용자가 타이핑한 마지막 메시지가 한글이면
 * 그 답만 한국어로 한다. 화면·페이지·푸시·통화·저장 로케일은 여전히 enabledLocale 이다.
 * 결제(Stripe Price·청구 통화)는 로케일과 무관하다 — 팩당 Price 하나(lib/payments/prices.ts).
 * 화면의 가격 표기(₩/$)만 클라이언트 로케일을 따른다.
 * 순수 모듈 — server-only 임포트가 없어 edge(proxy) · 서버 · 클라이언트 어디서나 쓴다.
 *
 * 테스트에서 한국어 경로를 켜려면(재활성화 회귀 방지):
 *   vi.mock('@/i18n/localeSwitch', async (importOriginal) => {
 *     const m = await importOriginal<typeof import('@/i18n/localeSwitch')>()
 *     return { ...m, ...m.createLocalePolicy(true) }
 *   })
 */

export type AppLocale = 'en' | 'ko'

/** 기본 로케일 — 영어 시장 우선. */
export const DEFAULT_LOCALE: AppLocale = 'en'

/**
 * 한국어 서빙 스위치. false = 영어 전용(현재), true = 한국어 재활성화.
 * (리터럴 false 로 좁혀지지 않게 boolean 으로 둔다 — KO 경로가 타입상 죽은 코드가 되지 않도록.)
 */
const KO_SWITCH: boolean = false

export interface LocalePolicy {
  /** 한국어를 서빙하는가. */
  readonly KO_ENABLED: boolean
  /** 지금 서빙하는 로케일 목록. */
  readonly ENABLED_LOCALES: readonly AppLocale[]
  /** l 이 지금 서빙하는 로케일인가(정확히 'en' | 'ko' 만 — 접두사 파싱은 호출부 몫). */
  isLocaleEnabled(l: unknown): l is AppLocale
  /**
   * 임의 입력(쿠키 · 쿼리 · body · DB 컬럼)을 서빙 가능한 로케일로 정규화한다.
   * KO 비활성이면 무엇이 오든 'en'. 활성이면 'en'/'ko' 는 그대로, 그 외(빈 값 포함)는
   * fallback — 호출부의 기존 기본값(예: 예전 `x === 'en' ? 'en' : 'ko'` 는 fallback 'ko')을 넘긴다.
   */
  enabledLocale(raw: unknown, fallback?: AppLocale): AppLocale
}

/** 스위치 값에 대한 정책을 만든다 — 모듈 기본값과 테스트의 KO-on 목이 같은 구현을 쓴다. */
export function createLocalePolicy(koEnabled: boolean): LocalePolicy {
  const ENABLED_LOCALES: readonly AppLocale[] = koEnabled ? ['en', 'ko'] : ['en']
  const isLocaleEnabled = (l: unknown): l is AppLocale =>
    typeof l === 'string' && (ENABLED_LOCALES as readonly string[]).includes(l)
  const enabledLocale = (raw: unknown, fallback: AppLocale = DEFAULT_LOCALE): AppLocale => {
    if (!koEnabled) return 'en'
    return raw === 'en' || raw === 'ko' ? raw : fallback
  }
  return { KO_ENABLED: koEnabled, ENABLED_LOCALES, isLocaleEnabled, enabledLocale }
}

const policy = createLocalePolicy(KO_SWITCH)

export const KO_ENABLED: boolean = policy.KO_ENABLED
export const ENABLED_LOCALES: readonly AppLocale[] = policy.ENABLED_LOCALES
export const isLocaleEnabled: LocalePolicy['isLocaleEnabled'] = policy.isLocaleEnabled
export const enabledLocale: LocalePolicy['enabledLocale'] = policy.enabledLocale

// ─── 채팅 답 언어 — enabledLocale 의 유일한 예외 ───────────────────────────────
//
// Owner (2026-12-17): "채팅에서 한국말로 물어보면 한국말로 대답하게는 해줘 제한은 두지마".
// 사이트는 그대로 영어 전용이다 — 화면·페이지·푸시·통화·저장 로케일은 계속 enabledLocale 이 정한다.
// 사용자가 *직접 타이핑하는 채팅*(운명 상담 · 궁합 상담 · 타로 첫 리딩 질문 · 타로 후속 질문)의 답
// 언어만 이 함수가 정한다: 사용자의 *마지막 메시지* 언어를 따른다. 횟수·경고·크레딧 차이 없음.
//  - 한국어 질문          → lang 'ko' (KO 시스템 프롬프트 · KO 컨텍스트 · KO 캐시 키)
//  - 영어·한국어 외 언어   → lang 'en' + mirrorUserLanguage (EN 프롬프트·컨텍스트 + "그 언어로 답하라")
//  - 영어                  → lang = fallback(호출부가 enabledLocale 로 정한 값 — 예전과 바이트 동일)
// 영어 화면의 용어를 그대로 섞은 한국어 문장("Saturn return 언제야?", "Moon sign 뭐야?")도 한국어다 —
// 문장의 *틀*(조사·어미·의문사 vs 영어 대명사·조동사·의문사)로 본다. 영어 문장에 한글 낱말 몇 개
// ("What does 사주 mean?", "Is 민준 the one for me?")나 따옴표로 인용한 한국어는 영어다.
// 판단은 마지막 메시지가 정한다 — 대화 중 언어를 바꾸면 다음 답부터 바뀐다. 마지막 메시지로 판단할 수
// 없으면(ㅠㅠ · ?? · 1 · 이모지 · "ok" 같은 짧은 맞장구) 그 앞 사용자 메시지를 최근 것부터 본다 —
// 한국어로 오가던 대화가 "ㅠㅠ" 한 줄에 영어로 바뀌지 않게. 한글이 섞였는데도 영어로 판정된 메시지도
// 마찬가지로 앞 메시지가 정한다(한국어 대화 중 "Is 이직 good this year?" → 한국어). 끝까지 없으면 fallback.

/** 채팅 답 언어 결정 — lang 은 프롬프트·컨텍스트·캐시 키 언어, mirror 는 "사용자 언어로 답하라" 지시 여부. */
export interface ChatReplyLanguage {
  /** 시스템 프롬프트 · 차트 컨텍스트 · 캐시 키를 고르는 언어. */
  readonly lang: AppLocale
  /**
   * true = 영어도 한국어도 아닌 언어(일본어·스페인어 등). lang 은 'en' 이고, 프롬프트의 "영어로만"
   * 줄을 "사용자가 쓴 언어로" 로 바꾸고 현재 턴에 한 줄을 더한다.
   */
  readonly mirrorUserLanguage: boolean
}

const HANGUL_SYLLABLE_MIN = 0xac00
const HANGUL_SYLLABLE_MAX = 0xd7a3
const LETTER_RE = /\p{L}/u
const HANGUL_SCRIPT_RE = /\p{Script=Hangul}/u
const HANGUL_SYLLABLE_RE = /[\uac00-\ud7a3]/u
const LATIN_SCRIPT_RE = /\p{Script=Latin}/u
const ASCII_LETTER_RE = /[A-Za-z]/
const WORD_SPLIT_RE = /[^\p{L}]+/u

// 라틴 문자 언어 판별용 흔한 영어 낱말. 영어와 철자가 같은 낱말(a · in · do · die · come · me · van …)은
// FOREIGN 에서 뺐다 — 영어 질문이 잘못 넘어가지 않게.
const EN_WORDS = new Set(
  (
    'the an is are am was were be been i you he she it we they my your his her its our their me him us them ' +
    'this that these those what when where why how which who will would should could can do does did have has ' +
    'had to of in on at for with about from by and or but not if so get year years job jobs love good bad next ' +
    'month life there any more much tell read chart career relationship marriage partner money health'
  ).split(' ')
)
// 한글이 섞인 문장이 *영어 문장*인지 가르는 낱말 — 대명사 · be/조동사 · 의문사 · 절 접속사 · 부탁·설명
// 동사. 전치사·관사(in · of · the · and)와 주제 명사(love · career · money …)는 뺐다 — 영어 화면 용어
// 안에 들어 있어서("Venus in Scorpio", "Part of Fortune", "The Tower", "Career house") 한국어 문장에도
// 그대로 따라온다.
const EN_FRAME_WORDS = new Set(
  (
    'i you he she it we they me him us them my your his her its our their mine yours ' +
    'is are am was were be been being do does did have has had will would should could can may might must ' +
    'what when where why how which who whom whose this that these those there ' +
    'but if because not ' +
    'please explain tell describe compare translate define mean means meaning thank thanks help'
  ).split(' ')
)
// 영어 문장을 *여는* 낱말 — 의문사 · be/조동사 · 부탁·설명 동사. 한국어 문장이 끝(어미)에서 틀이 드러나듯
// 영어 문장은 첫 낱말에서 드러난다("Explain 대운 and 세운"). 대명사("My Saturn return 언제야?")는 뺐다.
const EN_LEAD_WORDS = new Set(
  (
    'what when where why how which who is are am was were do does did have has will would should could can ' +
    'may please explain tell describe compare translate define thank thanks help'
  ).split(' ')
)
const FOREIGN_WORDS = new Set(
  // es
  (
    'el la los las de del que qué y en un una es por para con mi mis se lo como cómo cuando cuándo cuál ' +
    'debo puedo este esta año trabajo amor pero más muy sí yo tú tengo hola gracias mucho voy quiero mejor ' +
    'pareja dinero salud ' +
    // pt
    'os um uma é não da dos das meu minha com eu você isso esse essa vou ano trabalho também olá obrigado ' +
    'ele ela sim onde porque mais namoro ' +
    // fr
    'le les des du une est et je tu mon ma mes pour avec dans ce cette qui quand comment pourquoi dois peux ' +
    'année travail pas ne vais bonjour merci oui sur au aux suis nous vous mais être avoir ' +
    // de
    'der das und ich du ist nicht mein meine mit für ein eine wann wie warum soll sollte kann jahr arbeit ' +
    'ob dieses diesem den dem sich auch hallo danke ja nein wird werde bin liebe ' +
    // it
    'il gli di che è mio mia perché devo posso anno lavoro sono ciao grazie questo questa della nel ' +
    // id / ms
    'saya aku apa apakah yang dan di ke ini itu tahun kerja untuk dengan tidak bisa akan kapan bagaimana ' +
    'kamu ada ' +
    // tr
    'ben ve bir bu için ile değil yıl iş nasıl'
  ).split(' ')
)
// 한국어 문장 끝 — 의문사 · 묻거나 부탁하는 어미로 끝나는 마지막 낱말("언제야", "뭐", "끝나요", "알려줘").
// 이름·명사로 흔히 끝나는 음절(아 · 어 · 나 · 지 · 다 · 해)은 뺐다 — "I love 지아" 가 한국어가 되지 않게.
const KO_QUESTION_END_RE =
  /(?:요|까|니|냐|줘|죠|야|돼|래|언제|뭐|왜|어디|누구|얼마|몇|무슨|어때|어떻게|어떤)$/u
// 따옴표로 인용한 한국어(한글이 든 따옴표 구간). 단어 안의 아포스트로피(What's · I'm)는 따옴표로 보지 않는다.
const QUOTED_HANGUL_RE =
  /(?<![A-Za-z])["'“‘「『][^"'“”‘’「」『』\n]*[\u3131-\u318e\uac00-\ud7a3][^"'“”‘’「」『』\n]*["'”’」』](?![A-Za-z])/gu

function isHangulSyllable(ch: string): boolean {
  const cp = ch.codePointAt(0) ?? 0
  return cp >= HANGUL_SYLLABLE_MIN && cp <= HANGUL_SYLLABLE_MAX
}

/**
 * 한글이 섞인 메시지가 한국어 문장인가 — 문장의 틀로 본다. 한국어 쪽 점수는 한글 음절이 든 낱말 수
 * (+ 마지막 낱말이 의문사·묻는 어미면 1), 영어 쪽 점수는 영어 문장 틀 낱말(EN_FRAME_WORDS) · 다른 라틴
 * 언어 낱말(FOREIGN_WORDS) · 악센트 낱말 수(+ 첫 낱말이 EN_LEAD_WORDS 면 1). 한국어 쪽이 크면 한국어.
 *  - "Saturn return 언제야?" · "Moon sign 뭐야?" · "Google 이직?" → 영어 틀 낱말 0 → 한국어
 *  - "Venus in Scorpio 연애 스타일?" → in 은 틀 낱말이 아님 → 한국어
 *  - "What does 사주 mean?" (what · does · mean) · "I love 김치" (i) · "Thank you 선생님" → 영어
 */
function isKoreanFramed(text: string): boolean {
  let koTokens = 0
  let firstLetters = ''
  let lastLetters = ''
  for (const tok of text.split(/\s+/u)) {
    let letters = ''
    for (const ch of tok) {
      if (LETTER_RE.test(ch) && (isHangulSyllable(ch) || !HANGUL_SCRIPT_RE.test(ch))) letters += ch
    }
    if (!letters) continue
    if (!firstLetters) firstLetters = letters
    lastLetters = letters
    if (HANGUL_SYLLABLE_RE.test(letters)) koTokens++
  }
  if (koTokens === 0) return false
  const koScore =
    koTokens +
    (HANGUL_SYLLABLE_RE.test(lastLetters) && KO_QUESTION_END_RE.test(lastLetters) ? 1 : 0)
  let frameHits = 0
  for (const word of text.toLowerCase().split(WORD_SPLIT_RE)) {
    if (!word || HANGUL_SCRIPT_RE.test(word)) continue
    if (![...word].every((c) => LATIN_SCRIPT_RE.test(c))) continue
    if (
      EN_FRAME_WORDS.has(word) ||
      FOREIGN_WORDS.has(word) ||
      [...word].some((c) => !ASCII_LETTER_RE.test(c))
    ) {
      frameHits++
    }
  }
  const enScore = frameHits + (EN_LEAD_WORDS.has(firstLetters.toLowerCase()) ? 1 : 0)
  return koScore > enScore
}

/**
 * 한 메시지의 언어 — 'ko' | 'other'(영어·한국어 외) | 'en' | null(판단 불가: 글자 없음 · 자모만 ·
 * 라틴 한 낱말 4자 이하 맞장구). 순수 함수.
 */
function classifyMessage(text: string): 'ko' | 'other' | 'en' | null {
  let letters = 0
  let hangul = 0
  let otherScript = 0
  for (const ch of text) {
    if (!LETTER_RE.test(ch)) continue
    if (isHangulSyllable(ch)) {
      hangul++
      letters++
    } else if (HANGUL_SCRIPT_RE.test(ch)) {
      // 자모(ㅋㅋ · ㅠㅠ)는 셈에서 뺀다 — 글자 비율을 흐리지도, 한국어 판정을 만들지도 않는다.
      continue
    } else {
      letters++
      if (!LATIN_SCRIPT_RE.test(ch)) otherScript++
    }
  }
  if (letters === 0) return null
  // 한글 음절이 글자의 30% 이상이고 2음절 이상 — 또는 한 음절이라도 글자의 절반 이상("네", "응").
  if ((hangul >= 2 && hangul / letters >= 0.3) || (hangul >= 1 && hangul / letters >= 0.5)) {
    return 'ko'
  }
  // 영어 용어를 섞은 한국어 문장 — 라틴 글자가 많아 글자 비율은 30% 밑이다.
  if (hangul >= 1) {
    // 낱말(띄어쓰기 단위)로 보면 한글 음절이 든 낱말이 절반을 넘는다(조사가 붙은 "sign이" 도 한국어
    // 낱말) — "내 sun sign이 Taurus고 moon이 Scorpio인데 연애는?".
    let wordTokens = 0
    let koTokens = 0
    for (const tok of text.split(/\s+/u)) {
      let hasLetter = false
      let hasSyllable = false
      for (const ch of tok) {
        if (isHangulSyllable(ch)) hasSyllable = true
        else if (LETTER_RE.test(ch) && !HANGUL_SCRIPT_RE.test(ch)) hasLetter = true
      }
      if (hasSyllable) koTokens++
      if (hasSyllable || hasLetter) wordTokens++
    }
    if (hangul >= 2 && koTokens * 2 > wordTokens) return 'ko'
    // 영어 화면 용어 + 한국어 틀 — "Saturn return 언제야?", "Mercury retrograde 언제 끝나?".
    if (isKoreanFramed(text)) return 'ko'
  }
  // 한자·가나·키릴·아랍·태국 문자 등 라틴 밖 문자가 글자의 30% 이상(2자 이상).
  if (otherScript >= 2 && otherScript / letters >= 0.3) return 'other'
  // 라틴 문자 언어(스페인어·프랑스어·독일어…) — 흔한 낱말 · 영어에 없는 악센트 글자 · ¿¡ 로 점수.
  let enHits = 0
  let latinWords = 0
  let foreignScore = /[¿¡]/u.test(text) ? 2 : 0
  for (const raw of text.toLowerCase().split(WORD_SPLIT_RE)) {
    if (!raw) continue
    latinWords++
    if (EN_WORDS.has(raw)) enHits++
    else if (FOREIGN_WORDS.has(raw)) foreignScore++
    if ([...raw].some((c) => LATIN_SCRIPT_RE.test(c) && !ASCII_LETTER_RE.test(c))) foreignScore++
  }
  if (foreignScore >= 2 && foreignScore > enHits) return 'other'
  // 라틴 한 낱말 4자 이하(ok · yes · lol · yeah · sure)는 어느 언어 사용자든 쓰는 맞장구 — 판단 불가로
  // 두고 앞 메시지를 보게 한다. 한글·다른 문자가 섞였으면(위에서 못 걸렀어도) 여기 오지 않는다.
  if (hangul === 0 && otherScript === 0 && latinWords <= 1 && letters <= 4) return null
  return 'en'
}

/**
 * classifyMessage + 인용 처리: 따옴표로 인용한 한국어("My bf texted me '오늘 바빠서 연락 못해' …")는
 * 빼고 본다 — 인용 밖이 판단 가능하면 그 결과, 아니면(인용뿐 · 맞장구뿐) 원문 그대로.
 */
function classifyChatText(text: string): 'ko' | 'other' | 'en' | null {
  const unquoted = text.replace(QUOTED_HANGUL_RE, ' ')
  if (unquoted !== text) {
    const kind = classifyMessage(unquoted)
    if (kind !== null) return kind
  }
  return classifyMessage(text)
}

/** 앞 메시지 되짚기 상한 — 대화 전체를 훑지 않는다(라우트가 이미 턴 수를 자르지만 한 번 더). */
const CHAT_LOOKBACK_MAX = 12

/**
 * 채팅 답 언어 — 사용자의 마지막 메시지(latestUserText)로 정한다. earlierUserTexts 는 그 앞 사용자
 * 메시지들(오래된 것 → 최근 순)이다. 마지막 메시지로 판단할 수 없거나, 한글이 섞였는데 영어로 판정되면
 * 앞 메시지를 최근 것부터 본다 — 그중 판단 가능한 가장 최근 메시지가 한국어면 'ko'. 영어거나 끝까지
 * 판단할 수 없으면 fallback(호출부의 enabledLocale 결과)을 그대로 쓴다. 사이트 로케일 결정에는 쓰지 않는다.
 */
export function chatReplyLang(
  latestUserText: unknown,
  fallback: AppLocale = DEFAULT_LOCALE,
  earlierUserTexts: readonly unknown[] = []
): ChatReplyLanguage {
  const candidates = [latestUserText, ...earlierUserTexts.slice(-CHAT_LOOKBACK_MAX).reverse()]
  // true = 한글이 섞였는데 영어로 판정된 메시지를 지나왔다 — 앞의 한국어 메시지만 이걸 뒤집는다.
  let mixedEnglish = false
  for (const raw of candidates) {
    const text = typeof raw === 'string' ? raw : ''
    const kind = text ? classifyChatText(text) : null
    if (kind === null) continue
    if (kind === 'ko') return { lang: 'ko', mirrorUserLanguage: false }
    if (kind === 'other') {
      if (mixedEnglish) break
      return { lang: 'en', mirrorUserLanguage: true }
    }
    // 'en'
    if (HANGUL_SYLLABLE_RE.test(text)) {
      mixedEnglish = true
      continue
    }
    break
  }
  return { lang: fallback, mirrorUserLanguage: false }
}
