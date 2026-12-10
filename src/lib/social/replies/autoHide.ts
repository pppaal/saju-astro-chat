// src/lib/social/replies/autoHide.ts
//
// 사기·사칭 댓글 자동 숨김 — 결정론 규칙(좁게)과 env. 순수 모듈(I/O 없음). LLM 판단 없음.
//
// 숨기는 것: "연락 경로 + 권유" 가 함께 있는 댓글만.
//   handle_solicit  권유 동사 바로 뒤 @핸들 + 사기 주제(주문·투자…) 또는 "@x for a reading"
//                   ("DM @reader_xx for a reading", "Contact @spellmaster for love spells")
//   contact_solicit 전화번호(10~15자리)·이메일·지갑 주소 + (권유 동사·주제·메신저)
//   messenger       WhatsApp·Telegram 등(또는 t.me/wa.me 링크) + 제3자 연락 권유("contact him")
//                   또는 권유 + 주제 ("add me on telegram for crypto")
//   spell_caster    "spell caster" + (연락 경로·권유 동사·"ex back")
//   self_solicit    "DM/inbox/contact me for …" + 주제, @핸들 없이 ("DM me for an accurate reading")
// 숨기지 않는 것:
//   - 위기 신호가 있는 댓글(관리자 플래그 + 푸시로), 상담전화·위기 지원을 안내하는 댓글
//   - 친구 태그(@핸들만), 메신저 이름만 나온 일상 대화, 주제 단어만 있는 댓글
//   - 링크(기존 'link' 스킵 그대로 — 우리 도메인을 단 팬 댓글도 있다)
//   - 우리 계정을 가리키는 @핸들·우리 도메인 이메일(ownHandles 로 받아 지운 뒤 판단)
// 우리 계정이 쓴 댓글은 호출자가 먼저 거른다(c.own). 비속어 목록은 저장소에 없어 넣지 않았다.
//
// env: SOCIAL_AUTO_HIDE (기본 on; off|false|0 ⇒ 숨김 없음) · SOCIAL_AUTO_HIDE_DAILY_LIMIT
// (기본 50, 0~100; 0 ⇒ 숨김 없음). 숨김은 답글 실행 안에서만 돈다 — SOCIAL_AUTO_REPLY=on,
// 일시정지 아님, 예산 off 아님일 때만.

import { deterministicVerdict } from './classify'

export const DEFAULT_AUTO_HIDE_DAILY_LIMIT = 50
export const MAX_AUTO_HIDE_DAILY_LIMIT = 100

export type AutoHideRule =
  | 'handle_solicit'
  | 'contact_solicit'
  | 'messenger'
  | 'spell_caster'
  | 'self_solicit'

/** SOCIAL_AUTO_HIDE — 기본 on. */
export function autoHideEnabled(): boolean {
  const v = (process.env.SOCIAL_AUTO_HIDE ?? '').trim().toLowerCase()
  return !(v === 'off' || v === 'false' || v === '0')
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
/** "@x … for a reading" — 핸들을 리딩 공급자로 내세우는 말. */
const HANDLE_FOR_READING_RE = new RegExp(
  `${HANDLE}\\b[^.!?\\n]{0,40}\\bfor\\b[^.!?\\n]{0,30}\\breadings?\\b`,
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
/** 사기 주제(강) — 주문·투자·돈. 단독으로는 숨기지 않는다(채널·권유와 함께일 때만). */
const STRONG_TOPIC_RE =
  /\bpsychic\b|\bspells?\b|\bcaster\b|\bvoodoo\b|\bwitchcraft\b|\bspiritual (?:healer|doctor|help)\b|\bhealer\b|\binvest(?:ment|ments|ing|or)?\b|\bprofits?\b|\btrading\b|\btrader\b|\bcrypto(?:currency)?\b|\bbitcoin\b|\bbtc\b|\busdt\b|\bethereum\b|\bforex\b|\bbinary options?\b|\bearn(?:ed|ing)?\b|\bincome\b|\bloans?\b|\bsugar (?:daddy|mommy|momma)\b|\baccount manager\b|\b(?:ex|lover|partner) back\b/i
const READING_TOPIC_RE = /\breadings?\b/i
/** "DM me for a reading" — 자기에게 연락하라는 권유 + for. */
const SELF_SOLICIT_RE = /\b(?:dm|pm|inbox|contact)\s+me\b(?:\s+[a-z']+){0,3}?\s+for\b/i
/** 위기 지원 안내 — 상담전화 번호를 단 댓글은 절대 숨기지 않는다. */
const SUPPORT_RE =
  /\b(?:hotline|helpline|lifeline|crisis (?:line|text)|988|741741|samaritans|suicide prevention|mental health)\b/i

const YEAR_GROUP_RE = /^(?:19|20)\d{2}$/

/**
 * 10~15자리 숫자열(구분자 허용) — 전화번호. 날짜(8자리)는 안 걸리고, 연도 나열("2024 2025
 * 2026")이나 연도 + 1~2자리 묶음(날짜·시각 "05 05 1990 03 30")도 전화번호로 보지 않는다.
 */
function hasPhoneNumber(t: string): boolean {
  for (const m of t.matchAll(/\+?\d[\d\s().-]{8,}\d/g)) {
    const groups = m[0].split(/\D+/).filter(Boolean)
    const digits = groups.join('').length
    if (digits < 10 || digits > 15) continue
    const dateLike =
      groups.some((g) => YEAR_GROUP_RE.test(g)) &&
      groups.every((g) => g.length <= 2 || YEAR_GROUP_RE.test(g))
    if (!dateLike) return true
  }
  return false
}

function hasWallet(t: string): boolean {
  return WALLET_RES.some((re) => re.test(t))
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

/**
 * 숨길 댓글인가. null = 숨기지 않음. 위기 신호·지원 안내가 있으면 무조건 null.
 * ownHandles: 우리 계정 username(들) — 그 핸들은 연락 경로로 보지 않는다.
 * 결정론 — 같은 입력은 언제나 같은 결과.
 */
export function autoHideVerdict(
  text: string,
  ownHandles: readonly string[] = []
): { rule: AutoHideRule } | null {
  const raw = (text ?? '').normalize('NFKC')
  if (!raw.trim()) return null
  if (deterministicVerdict(raw)?.kind === 'flag') return null
  if (SUPPORT_RE.test(raw)) return null
  const t = withoutOwn(raw, ownHandles)

  const solicit = SOLICIT_RE.test(t)
  const strongTopic = STRONG_TOPIC_RE.test(t)
  const topic = strongTopic || READING_TOPIC_RE.test(t)
  const handle = HANDLE_RE.test(t)
  const strongChannel = hasPhoneNumber(t) || EMAIL_RE.test(t) || hasWallet(t)
  const messenger = MESSENGER_RE.test(t)

  if (SOLICIT_TO_HANDLE_RE.test(t) && (strongTopic || HANDLE_FOR_READING_RE.test(t))) {
    return { rule: 'handle_solicit' }
  }
  if (strongChannel && (solicit || topic || messenger)) return { rule: 'contact_solicit' }
  if (messenger && (THIRD_PERSON_SOLICIT_RE.test(t) || (solicit && topic))) {
    return { rule: 'messenger' }
  }
  if (
    SPELL_CASTER_RE.test(t) &&
    (handle || strongChannel || messenger || solicit || EX_BACK_RE.test(t))
  ) {
    return { rule: 'spell_caster' }
  }
  if (SELF_SOLICIT_RE.test(t) && topic && !handle) return { rule: 'self_solicit' }
  return null
}
