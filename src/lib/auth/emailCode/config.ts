// 이메일 6자리 코드 로그인 — 설정·상수의 단일 출처.
//
// 왜 있나: 인스타·스레드·틱톡 인앱 브라우저에서는 구글 로그인이 막힌다
// (disallowed_useragent). iOS 는 Safari 로 자동 점프도 안 돼서, 링크를 복사해
// Safari 로 옮기는 순간 인앱 브라우저 localStorage 에 있던 생년월일·보내려던
// 질문이 사라진다. 이메일 코드는 같은 화면 안에서 로그인을 끝내게 해 준다.
//
// 기본은 꺼짐. 아래 세 env 가 모두 있어야 켜진다(+ Auth.js 비밀키):
//   AUTH_EMAIL_CODE=on, RESEND_API_KEY, AUTH_EMAIL_FROM
// 꺼져 있으면: UI 없음, 코드 요청/확인 엔드포인트 404, Credentials provider 미등록.

export const EMAIL_CODE_PROVIDER_ID = 'email-code'

/** 코드 자릿수. */
export const CODE_LENGTH = 6
/** 코드 유효 시간 — 메일 본문 "10분 안에 만료" 와 같은 값. */
export const CODE_TTL_MINUTES = 10
export const CODE_TTL_MS = CODE_TTL_MINUTES * 60 * 1000
/** 코드당 최대 시도 횟수 — 넘으면 그 코드는 소각(새 코드 필요). */
export const MAX_ATTEMPTS = 5

/** 같은 이메일로 재요청 최소 간격(초) — UI 의 "30초 후 다시 보내기" 와 같은 값. */
export const RESEND_COOLDOWN_SECONDS = 30
/** 같은 이메일(정확히 같은 주소)로 시간당 요청 수. */
export const PER_EMAIL_PER_HOUR = 5
/** 같은 받은편지함(+태그·gmail 점 제거)으로 시간당 요청 수 — 별칭으로 한도 우회 방지. */
export const PER_MAILBOX_PER_HOUR = 8
/** 같은 IP 에서 시간당 요청 수. */
export const PER_IP_PER_HOUR = 20
/** 같은 IP 에서 15분당 코드 확인 시도 수. */
export const VERIFY_PER_IP_PER_15_MIN = 30
/** 같은 IP 에서 하루에 이메일 코드로 *새 계정* 을 만들 수 있는 수(가입 보너스 파밍 완화). */
export const NEW_ACCOUNTS_PER_IP_PER_DAY = 10

/** Resend 호출 타임아웃(ms) — 넘으면 로그만 남기고 일반 응답. */
export const SEND_TIMEOUT_MS = 5000

type Env = Record<string, string | undefined>

function isSet(value: string | undefined): value is string {
  if (!value) return false
  const trimmed = value.trim()
  return trimmed.length > 0 && trimmed.toLowerCase() !== 'replace_me'
}

/** 헤더에 그대로 들어가도 안전한 한 줄 값인가(CR/LF·제어문자 없음). */
export function isSafeHeaderValue(value: string): boolean {
  return !/[\u0000-\u001f\u007f]/.test(value)
}

/** HMAC 키의 원천 — Auth.js 와 같은 비밀키(AUTH_SECRET 우선, 없으면 NEXTAUTH_SECRET). */
export function getAuthSecret(env: Env = process.env): string | null {
  const secret = env.AUTH_SECRET ?? env.NEXTAUTH_SECRET
  return isSet(secret) ? secret : null
}

/** 보내는 사람 주소(AUTH_EMAIL_FROM). 헤더 주입 위험이 있는 값이면 null. */
export function getEmailFrom(env: Env = process.env): string | null {
  const from = env.AUTH_EMAIL_FROM
  if (!isSet(from)) return null
  const trimmed = from.trim()
  if (!isSafeHeaderValue(trimmed) || trimmed.length > 200 || !trimmed.includes('@')) return null
  return trimmed
}

/**
 * 이메일 코드 로그인이 켜져 있는가 — 단 하나의 판정 지점.
 * AUTH_EMAIL_CODE=on AND RESEND_API_KEY AND AUTH_EMAIL_FROM(+ Auth.js 비밀키).
 */
export function isEmailCodeLoginEnabled(env: Env = process.env): boolean {
  if ((env.AUTH_EMAIL_CODE ?? '').trim().toLowerCase() !== 'on') return false
  if (!isSet(env.RESEND_API_KEY)) return false
  if (!getEmailFrom(env)) return false
  return getAuthSecret(env) !== null
}

/** Auth.js Credentials 콜백 경로인가 — 꺼져 있을 때 이 경로를 404 로 닫는 데 쓴다. */
export function isEmailCodeCallbackPath(pathname: string): boolean {
  return pathname.replace(/\/+$/, '').endsWith(`/callback/${EMAIL_CODE_PROVIDER_ID}`)
}
