// src/lib/social/replies/autoHide.ts
//
// 사기·사칭 댓글 자동 숨김 — 결정론 규칙(좁게)과 env. 순수 모듈(I/O 없음). LLM 판단 없음.
//
// 숨기는 것: "연락 경로 + 권유" 에 **사기 표지**가 함께 있는 댓글만. 일반 돈 단어(투자·수익·코인·
// 트레이딩)나 "@친구 for a reading" 만으로는 숨기지 않는다 — 점성술 글의 친구 태그 농담과
// 출생 정보 댓글이 그런 말을 흔히 쓴다.
//   handle_solicit  권유 동사 바로 뒤 @핸들 + 사기 표지(주문·심령 치유·"전 애인 돌려줌"·
//                   "he is legit"·"accurate reading" …)
//                   ("DM @reader_xx for an accurate reading", "Contact @spellmaster for love spells")
//   contact_solicit 전화번호(10~15자리, 날짜+시각 묶음은 제외)·이메일·지갑 주소 + (사기 표지 ·
//                   돈 주제 · 메신저 · "리딩" 권유)
//   messenger       WhatsApp·Telegram 등(또는 t.me/wa.me 링크) + 연락 권유 + (사기 표지 · 돈 주제)
//                   ("Message him on Telegram, he doubled my investment", "add me on telegram for crypto")
//   spell_caster    "spell caster" + (연락 경로·권유 동사·"ex back")
//   self_solicit    "DM/inbox/contact me for <주문·돈·리딩>", @핸들 없이
// 숨기지 않는 것(안전 장치 — 규칙보다 먼저):
//   - 위기 신호(관리자 플래그 + 푸시로)와 넓은 고통·학대 단어(classify.hasDistressSignal) —
//     정규식이 놓친 위기 글을 숨기지 않게. 이런 댓글은 runReplies 가 모델 분류/검토로 보낸다.
//   - 상담전화·위기 지원 안내, 사기 문구를 따라 하며 거절·경고하는 팬 댓글("no thanks", "these bots")
//   - 친구 태그(@핸들만), 메신저 이름만 나온 일상 대화, 돈·리딩 단어만 있는 댓글
//   - 링크(기존 'link' 스킵 그대로 — 우리 도메인을 단 팬 댓글도 있다)
//   - 우리 계정을 가리키는 @핸들·우리 도메인 이메일(ownHandles 로 받아 지운 뒤 판단)
// 우리 계정이 쓴 댓글은 호출자가 먼저 거른다(c.own). 비속어 목록은 저장소에 없어 넣지 않았다.
//
// env: SOCIAL_AUTO_HIDE — 기본 shadow(판정만 기록하고 숨기지 않음, 어드민이 2주쯤 오탐을 본 뒤
// on 으로), on|true|1 ⇒ 실제 숨김, off|false|0 ⇒ 판정도 없음 · SOCIAL_AUTO_HIDE_DAILY_LIMIT
// (기본 50, 0~100; 0 ⇒ 없음). 숨김은 답글 실행 안에서만 돈다 — SOCIAL_AUTO_REPLY=on, 일시정지
// 아님, 예산 off 아님일 때만.

import { deterministicVerdict, hasDistressSignal } from './classify'

export const DEFAULT_AUTO_HIDE_DAILY_LIMIT = 50
export const MAX_AUTO_HIDE_DAILY_LIMIT = 100

export type AutoHideRule =
  | 'handle_solicit'
  | 'contact_solicit'
  | 'messenger'
  | 'spell_caster'
  | 'self_solicit'

/** off = 판정 없음 · shadow = 판정을 어드민 목록에만 남김(Meta 호출 없음) · on = 실제 숨김. */
export type AutoHideMode = 'off' | 'shadow' | 'on'

/**
 * SOCIAL_AUTO_HIDE — 기본 shadow. on|true|1 ⇒ on, off|false|0 ⇒ off, 그 밖의 값은 shadow
 * (모르는 값으로 공개 행동이 켜지지 않게).
 */
export function autoHideMode(): AutoHideMode {
  const v = (process.env.SOCIAL_AUTO_HIDE ?? '').trim().toLowerCase()
  if (v === 'off' || v === 'false' || v === '0') return 'off'
  if (v === 'on' || v === 'true' || v === '1') return 'on'
  return 'shadow'
}

/** 판정을 돌리는가(shadow 포함). 실제로 숨기는지는 autoHideMode() === 'on'. */
export function autoHideEnabled(): boolean {
  return autoHideMode() !== 'off'
}

/** SOCIAL_AUTO_HIDE_DAILY_LIMIT — 기본 50, 0..100 (ET 하루, 두 플랫폼 합). */
export function autoHideDailyLimit(): number {
  const raw = (process.env.SOCIAL_AUTO_HIDE_DAILY_LIMIT ?? '').trim()
  if (!raw) return DEFAULT_AUTO_HIDE_DAILY_LIMIT
  const n = Number(raw)
  if (!Number.isFinite(n)) return DEFAULT_AUTO_HIDE_DAILY_LIMIT
  return Math.max(0, Math.min(MAX_AUTO_HIDE_DAILY_LIMIT, Math.floor(n)))
}

// ── 패턴 ────────────────────────────────────────────────────────────────────

const HANDLE = '@[a-z0-9_.]{3,30}'
const HANDLE_RE = new RegExp(`(?:^|[^\\w@])${HANDLE}`, 'i')
/** 권유 동사 바로 뒤(사이 단어 ≤ 2개)에 오는 @핸들 — "DM @x" · "contact the great @x". */
const SOLICIT_TO_HANDLE_RE = new RegExp(
  `\\b(?:dm|d\\.m|pm|message|contact|inbox|reach out to|write to|whats\\s?app|telegram|email)\\b[\\s:,-]+(?:[a-z]+\\s+){0,2}${HANDLE}`,
  'i'
)
/** 권유 동사구 — 누군가에게 연락하라는 말. "this message hit hard" 같은 명사 용법은 안 걸린다. */
const SOLICIT_RE =
  /\b(?:dm|pm|inbox|message|text|contact|email|e-mail|whats\s?app|telegram)\s+(?:me|him|her|them|us)\b|\b(?:contact|reach|dm|email)\s+(?:(?:him|her|them)\s+)?(?:on|at|via|through)\b|\b(?:reach out to|get in touch with|write to)\b|\badd (?:me|him|her) on\b|\bcontact\s*:/i
/** 제3자(주문사·"전문가")에게 연락하라는 말 — 사기 후기 댓글의 전형. */
const THIRD_PERSON_SOLICIT_RE =
  /\b(?:dm|pm|inbox|message|text|contact|email|reach|write to|whats\s?app|telegram)\s+(?:him|her|them)\b|\b(?:reach out to|get in touch with|contact)\s+(?:dr|doctor|priest|mama|baba|lady|madam|prophet)\b/i
const MESSENGER_RE =
  /\b(?:whats\s?app|telegram|wechat|viber|kik|snapchat)\b|\bt\.me\/|\bwa\.me\/|\bsignal app\b|\bline app\b/i
const EMAIL_RE = /[^\s@<>()]+@[^\s@<>()]+\.[a-z]{2,}/i
const WALLET_RES: readonly RegExp[] = [
  /\b0x[a-fA-F0-9]{40}\b/, // ETH
  /\bbc1[a-z0-9]{25,59}\b/, // BTC bech32
  /\b[13][a-km-zA-HJ-NP-Z1-9]{25,34}\b/, // BTC base58
  /\bT[1-9A-HJ-NP-Za-km-z]{33}\b/, // TRON (USDT)
]
const SPELL_CASTER_RE = /\bspell[\s-]?casters?\b/i
const EX_BACK_RE = /\b(?:ex|lover|partner|husband|wife|boyfriend|girlfriend)\s+back\b/i
/**
 * 사기 표지 — 사기 후기·권유에서만 나오는 말(주문·심령 치유·"전 애인 돌려줌"·계좌 관리자·
 * 외환/바이너리·"벌었다 $"·"그 사람이 날 도와줬다"·"he is legit"). 일반 돈 단어는 여기 없다.
 */
const SCAM_MARKER_RE = new RegExp(
  [
    String.raw`\bpsychic\b|\bspells?\b|\bcaster\b|\bvoodoo\b|\bwitchcraft\b|\bhealer\b|\bherbalist\b`,
    String.raw`\bspiritual (?:healer|doctor|help|reader|mother|father|mama|baba)\b`,
    String.raw`\bsugar (?:daddy|mommy|momma)\b|\baccount manager\b|\bforex\b|\bbinary options?\b|\busdt\b`,
    String.raw`\b(?:ex|lover|partner|husband|wife|boyfriend|girlfriend)\s+back\b`,
    String.raw`\b(?:he|she|they)\s+(?:helped|healed|saved|restored|fixed|brought|doubled|tripled)\s+(?:me|my|us)\b`,
    String.raw`\bhelped me (?:get|win|earn|make|recover)\b`,
    String.raw`\b(?:made|earned|received|withdrew|withdrawn)\s+\$\s?\d`,
    String.raw`\b(?:he|she|they)(?:\s+(?:is|are)|['’]s|['’]re)\s+(?:so\s+|very\s+|100%\s+)?(?:real|legit|genuine|the real deal|powerful|gifted|trustworthy|reliable)\b`,
    String.raw`\brecover(?:ed|y)?\s+(?:of\s+)?(?:my|your|their|lost)\s+(?:funds|money|crypto|account|wallet)\b`,
  ].join('|'),
  'i'
)
/** "리딩" 을 파는 말 — 리딩 단어와 함께일 때만 사기 표지로 본다("accurate reading"). */
const READER_PROMO_RE =
  /\b(?:accurate|genuine|legit|gifted|powerful|certified|trusted|real deal)\b/i
/** 돈 주제 — 단독으로는 숨기지 않는다(연락 경로·메신저 권유와 함께일 때만). */
const MONEY_TOPIC_RE =
  /\binvest(?:ment|ments|ing|or|ors)?\b|\bprofits?\b|\btrading\b|\btraders?\b|\bcrypto(?:currency)?\b|\bbitcoin\b|\bbtc\b|\bethereum\b|\bearn(?:ed|ing|ings)?\b|\bincome\b|\bloans?\b/i
const READING_TOPIC_RE = /\breadings?\b/i
/** "DM me for a reading" — 자기에게 연락하라는 권유 + for + (for 뒤 몇 단어 = 무엇을 파는지). */
const SELF_SOLICIT_RE =
  /\b(?:dm|pm|inbox|contact)\s+me\b(?:\s+[a-z']+){0,3}?\s+for\b([^.!?\n]{0,40})/gi
/** 위기 지원 안내 — 상담전화 번호를 단 댓글은 절대 숨기지 않는다. */
const SUPPORT_RE =
  /\b(?:hotline|helpline|lifeline|crisis (?:line|text)|988|741741|samaritans|suicide prevention|mental health)\b/i
/** 권유 문구를 따라 하며 거절하는 팬 댓글 — "DM me for a reading?? no thanks". */
const REJECTION_RE = /\b(?:no thanks|no thank you|nope|nice try|lol no|hard pass)\b/i
const CALLOUT_RE = /\b(?:scam(?:s|mer|mers|my)?|bots?|spam(?:mer|mers)?)\b/i
/** 사기꾼이 쓰는 부정형 — "she is legit, not a scam". 이 말은 경고로 보지 않는다. */
const NOT_A_SCAM_RE =
  /\b(?:not|no|never|isn['’]?t|ain['’]?t)\s+(?:a\s+)?(?:scam(?:mer)?|bot|spam(?:mer)?)\b/i

const YEAR_GROUP_RE = /^(?:19|20)\d{2}$/
/** 3~4자리 시각 — HMM · HHMM (00:00–23:59). */
const TIME_GROUP_RE = /^(?:[01]?\d|2[0-3])[0-5]\d$/
const COMPACT_DATE_RES: readonly RegExp[] = [
  /^(?:19|20)\d{2}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])$/, // YYYYMMDD
  /^(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])(?:19|20)\d{2}$/, // MMDDYYYY
  /^(?:0[1-9]|[12]\d|3[01])(?:0[1-9]|1[0-2])(?:19|20)\d{2}$/, // DDMMYYYY
]

function isCompactDate(g: string): boolean {
  return g.length === 8 && COMPACT_DATE_RES.some((re) => re.test(g))
}

/**
 * 10~15자리 숫자열(구분자 허용) — 전화번호. 날짜(8자리)는 안 걸리고, 연도 나열("2024 2025
 * 2026"), 연도 + 1~2자리 묶음("05 05 1990 03 30"), 날짜 + 3~4자리 시각 한 묶음("11 23 1988
 * 0430", "19881123 0430")도 전화번호로 보지 않는다. '+' 로 시작하면(국가 번호) 언제나 전화번호.
 */
function hasPhoneNumber(t: string): boolean {
  for (const m of t.matchAll(/\+?\d[\d\s().-]{8,}\d/g)) {
    const groups = m[0].split(/\D+/).filter(Boolean)
    const digits = groups.join('').length
    if (digits < 10 || digits > 15) continue
    if (m[0].startsWith('+')) return true
    const isDate = (g: string) => YEAR_GROUP_RE.test(g) || isCompactDate(g)
    const times = groups.filter((g) => g.length >= 3 && !isDate(g) && TIME_GROUP_RE.test(g))
    const dateLike =
      groups.some(isDate) &&
      times.length <= 1 &&
      groups.every((g) => g.length <= 2 || isDate(g) || times.includes(g))
    if (!dateLike) return true
  }
  return false
}

function hasWallet(t: string): boolean {
  return WALLET_RES.some((re) => re.test(t))
}

/** "DM me for <주문·돈·리딩>" — for 바로 뒤가 파는 것일 때만("contact me for the group chat" 은 아님). */
function selfSolicitsTopic(t: string): boolean {
  for (const m of t.matchAll(SELF_SOLICIT_RE)) {
    const tail = m[1] ?? ''
    if (SCAM_MARKER_RE.test(tail) || MONEY_TOPIC_RE.test(tail) || READING_TOPIC_RE.test(tail)) {
      return true
    }
  }
  return false
}

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/** 우리 계정 @핸들과 우리 도메인 이메일을 지운다 — 우리를 추천하는 팬 댓글을 숨기지 않게. */
function withoutOwn(text: string, ownHandles: readonly string[]): string {
  let t = text.replace(/[^\s@<>()]+@destinypal\.[a-z]{2,}/gi, ' ')
  for (const h of ownHandles) {
    const name = h.trim().replace(/^@/, '')
    if (name.length < 2) continue
    t = t.replace(new RegExp(`@${escapeRe(name)}(?![\\w.])`, 'gi'), ' ')
  }
  return t
}

/** 사기·봇을 부르며 경고하는 팬 댓글인가("these bots saying DM me lol"). "not a scam" 은 아님. */
function callsOutScam(t: string): boolean {
  return CALLOUT_RE.test(t) && !NOT_A_SCAM_RE.test(t)
}

/**
 * 규칙만 본 판정 — 안전 장치(위기·고통·지원 안내·거절) 없이. runReplies 가 "고통 신호 + 사기
 * 표지" 가 섞인 댓글을 찾는 데 쓴다(그런 댓글은 숨기지 않고 모델 분류로). 숨김 결정에는
 * autoHideVerdict 를 쓴다.
 */
export function scamRule(text: string, ownHandles: readonly string[] = []): AutoHideRule | null {
  const raw = (text ?? '').normalize('NFKC')
  if (!raw.trim()) return null
  const t = withoutOwn(raw, ownHandles)

  const solicit = SOLICIT_RE.test(t)
  const reading = READING_TOPIC_RE.test(t)
  const scam = SCAM_MARKER_RE.test(t) || (reading && READER_PROMO_RE.test(t))
  const money = MONEY_TOPIC_RE.test(t)
  const handle = HANDLE_RE.test(t)
  const strongChannel = hasPhoneNumber(t) || EMAIL_RE.test(t) || hasWallet(t)
  const messenger = MESSENGER_RE.test(t)

  if (SOLICIT_TO_HANDLE_RE.test(t) && scam) return 'handle_solicit'
  if (strongChannel && (scam || money || messenger || (reading && solicit))) {
    return 'contact_solicit'
  }
  if (messenger && (THIRD_PERSON_SOLICIT_RE.test(t) || solicit) && (scam || money)) {
    return 'messenger'
  }
  if (
    SPELL_CASTER_RE.test(t) &&
    (handle || strongChannel || messenger || solicit || EX_BACK_RE.test(t))
  ) {
    return 'spell_caster'
  }
  if (selfSolicitsTopic(t) && !handle) return 'self_solicit'
  return null
}

/**
 * 숨길 댓글인가. null = 숨기지 않음. 위기·고통 신호, 지원 안내, 거절·경고 댓글이면 무조건 null.
 * ownHandles: 우리 계정 username(들) — 그 핸들은 연락 경로로 보지 않는다.
 * 결정론 — 같은 입력은 언제나 같은 결과.
 */
export function autoHideVerdict(
  text: string,
  ownHandles: readonly string[] = []
): { rule: AutoHideRule } | null {
  const raw = (text ?? '').normalize('NFKC')
  if (!raw.trim()) return null
  if (deterministicVerdict(raw)?.kind === 'flag' || hasDistressSignal(raw)) return null
  if (SUPPORT_RE.test(raw) || REJECTION_RE.test(raw) || callsOutScam(raw)) return null
  const rule = scamRule(raw, ownHandles)
  return rule ? { rule } : null
}
