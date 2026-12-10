// 이메일 코드 로그인 — 순수 함수(정규화·코드 생성·키 해시·상수 시간 비교).
// DB·네트워크 없음. 원문 이메일·코드는 어디에도 저장/로그하지 않고 이 해시만 쓴다.

import { createHmac, randomInt } from 'crypto'
import { timingSafeCompare } from '@/lib/security/timingSafe'
import { CODE_LENGTH } from './config'

const MAX_EMAIL_LENGTH = 254
const MAX_LOCAL_LENGTH = 64

// 허용 문자만 — 따옴표·공백·쉼표·꺾쇠·세미콜론·CR/LF 는 애초에 통과 못 한다
// (수신자 헤더 주입·다중 수신자 차단). 도메인은 라벨 1~63자, TLD 2자 이상.
const LOCAL_RE = /^[a-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[a-z0-9!#$%&'*+/=?^_`{|}~-]+)*$/
const DOMAIN_RE = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/

/**
 * 이메일 정규화: 앞뒤 공백 제거 + 소문자. 형식이 틀리면 null.
 * (Auth.js 도 구글 프로필 이메일을 소문자로 저장한다 — 같은 규칙이라 기존 구글
 * 사용자와 정확히 같은 문자열로 만난다.)
 */
export function normalizeEmail(raw: unknown): string | null {
  if (typeof raw !== 'string') return null
  const email = raw.trim().toLowerCase()
  if (!email || email.length > MAX_EMAIL_LENGTH) return null
  const at = email.lastIndexOf('@')
  if (at <= 0 || at !== email.indexOf('@')) return null
  const local = email.slice(0, at)
  const domain = email.slice(at + 1)
  if (local.length > MAX_LOCAL_LENGTH) return null
  if (!LOCAL_RE.test(local) || !DOMAIN_RE.test(domain)) return null
  return email
}

/**
 * "받은편지함" 키 — `a+tag@x` 와 `a@x` 는 같은 받은편지함, gmail 은 점도 무시한다.
 * 요청 한도 키, 그리고 'email-code' Account 의 providerAccountId(해시)로 쓴다 — 같은
 * 받은편지함으로는 이메일 코드 계정이 하나만 생긴다(변형 주소로 가입 보너스 파밍 차단).
 * 로그인할 계정을 *찾는* 데는 쓰지 않는다(찾기는 normalizeEmail 결과 그대로).
 */
export function canonicalMailbox(email: string): string {
  const at = email.lastIndexOf('@')
  let local = email.slice(0, at)
  let domain = email.slice(at + 1)
  const plus = local.indexOf('+')
  if (plus > 0) local = local.slice(0, plus)
  if (domain === 'googlemail.com') domain = 'gmail.com'
  if (domain === 'gmail.com') local = local.replace(/\./g, '')
  return `${local}@${domain}`
}

/**
 * 6자리 숫자 코드(앞자리 0 포함). crypto.randomInt — 균등 분포.
 * `rand` 는 테스트에서 값을 고정하려고 주입한다(운영은 기본값).
 */
export function generateCode(rand: (min: number, max: number) => number = randomInt): string {
  return String(rand(0, 10 ** CODE_LENGTH)).padStart(CODE_LENGTH, '0')
}

/** 사용자가 입력한 코드 정리: 공백·하이픈 제거 후 정확히 6자리 숫자만 통과. */
export function normalizeCodeInput(raw: unknown): string | null {
  if (typeof raw !== 'string') return null
  const digits = raw.replace(/[\s-]/g, '')
  return new RegExp(`^\\d{${CODE_LENGTH}}$`).test(digits) ? digits : null
}

// 비밀키에서 이 기능 전용 키를 파생 — 같은 비밀키를 쓰는 다른 용도(JWT 등)와 분리.
function deriveKey(secret: string): Buffer {
  return createHmac('sha256', secret).update('destinypal:email-login-code:v1').digest()
}

/** 이메일의 키 해시(hex). DB 조회 키·한도 키·로그 태그에 쓴다 — 원문 이메일 대신. */
export function hashEmail(email: string, secret: string): string {
  return createHmac('sha256', deriveKey(secret)).update(`email\u0000${email}`).digest('hex')
}

/** 코드의 키 해시(hex) — 이메일에 묶여 있어 다른 이메일의 코드와 섞이지 않는다. */
export function hashCode(email: string, code: string, secret: string): string {
  return createHmac('sha256', deriveKey(secret))
    .update(`code\u0000${email}\u0000${code}`)
    .digest('hex')
}

/** 입력 코드가 저장된 해시와 같은가 — 상수 시간 비교. */
export function codeMatches(
  email: string,
  code: string,
  storedHash: string,
  secret: string
): boolean {
  return timingSafeCompare(hashCode(email, code, secret), storedHash)
}

/** 로그용 짧은 태그 — 이메일 해시 앞 12자. 원문 이메일은 로그에 남기지 않는다. */
export function emailLogTag(emailHash: string): string {
  return emailHash.slice(0, 12)
}
