/**
 * 관리 화면이 서버에 묻는 방법과, 실패했을 때 보여 줄 말.
 *
 * API 는 'user_not_found', 'partially_used (used=4/30)' 같은 영문 코드나 영어 문장을
 * 돌려준다. 화면에는 무엇이 안 됐고 이제 무엇을 하면 되는지만 쉬운 한국어로 보여 준다.
 * 영문 코드·주소·원문 오류는 화면에 내지 않는다. 처음 보는 코드는 로거에만 남긴다.
 */

import { logger } from '@/lib/logger'

type Rule = { match: RegExp; text: (m: RegExpMatchArray) => string }

const RULES: Rule[] = [
  // 크레딧 지급
  {
    match: /^userIdOrEmail is required$/,
    text: () => '유저의 이메일이나 ID를 넣어 주세요.',
  },
  {
    match: /^user_not_found$/,
    text: () => '이 이메일이나 ID로 가입한 유저가 없어요. 유저 검색에서 확인해 주세요.',
  },
  {
    match: /^amount must be integer/,
    text: () => '크레딧 수량은 1에서 10,000 사이의 숫자로 넣어 주세요.',
  },
  {
    match: /^daily_cap_exceeded$/,
    text: () => '오늘 줄 수 있는 크레딧을 다 줬어요. 내일 다시 해 주세요.',
  },
  {
    match: /^grant_failed$/,
    text: () =>
      '크레딧을 주다가 문제가 생겼어요. 유저 검색에서 들어갔는지 먼저 확인하고, 안 들어갔을 때만 다시 눌러 주세요.',
  },
  // 환불
  {
    match: /^stripePaymentId is required$/,
    text: () => '결제 ID를 넣어 주세요. pi_ 로 시작해요.',
  },
  {
    match: /^stripe_not_configured$/,
    text: () =>
      'Stripe 연결 설정이 빠져 있어서 지금은 할 수 없어요. 사이트 설정을 먼저 고쳐야 해요.',
  },
  {
    match: /^purchase_not_found$/,
    text: () =>
      '이 결제 ID로 산 크레딧팩 기록이 없어요. ID를 다시 확인해 주세요. 돈은 냈는데 기록이 없으면 결제 점검·복구에서 먼저 확인해 주세요.',
  },
  {
    match: /^already_refunded$/,
    text: () => '이미 환불한 결제예요. 돈이 나갔는지는 Stripe에서 볼 수 있어요.',
  },
  {
    match: /^user_credits_missing/,
    text: () =>
      '이 유저의 크레딧 기록이 없어요. 탈퇴한 유저일 수 있어요. Stripe에서 직접 환불해 주세요.',
  },
  {
    match: /^partially_used \(used=(\d+)\/(\d+)\)$/,
    text: (m) =>
      `이미 크레딧을 쓴 팩이에요(${m[1]}/${m[2]}). 원래는 하나도 안 쓴 팩만 환불해요. 그래도 하려면 '강제 환불'을 체크해 주세요.`,
  },
  {
    match: /^refund_window_expired$/,
    text: () =>
      "결제한 지 7일이 지나서 환불 기간이 끝났어요. 그래도 하려면 '강제 환불'을 체크해 주세요.",
  },
  {
    match: /^payment_amount_unavailable$/,
    text: () =>
      'Stripe에서 결제 금액을 읽지 못했어요. 환불하지 않았어요. Stripe에서 이 결제를 직접 확인해 주세요.',
  },
  {
    match: /^stripe_lookup_failed$/,
    text: () => 'Stripe에서 이 결제를 찾지 못했어요. ID를 확인하고 잠시 뒤 다시 해 주세요.',
  },
  {
    match: /^refund_amount_zero$/,
    text: () => '수수료를 빼면 돌려줄 돈이 없어요. 환불하지 않았어요.',
  },
  {
    match: /^refund_claim_failed$/,
    text: () => '환불을 준비하다가 문제가 생겼어요. 환불하지 않았어요. 잠시 뒤 다시 해 주세요.',
  },
  {
    match: /^partially_used_or_already_refunded$/,
    text: () =>
      '누르는 사이에 크레딧을 썼거나 다른 곳에서 이미 환불했어요. 유저 검색에서 확인해 주세요.',
  },
  {
    match: /^stripe_refund_failed$/,
    text: () =>
      'Stripe에서 환불하지 못했어요. 다시 누르기 전에 Stripe에서 이 결제가 이미 환불됐는지, 유저 검색에서 크레딧이 그대로 있는지 봐 주세요.',
  },
  // 결제 점검
  { match: /^query\(/, text: () => '결제 ID나 이메일을 넣어 주세요.' },
  // 소셜 글 — 화면이 "저장하지 못했어요." 처럼 무엇이 안 됐는지 먼저 말하고 그 뒤에 붙인다.
  {
    match: /^draft_not_found$/,
    text: () => '이 글을 찾지 못했어요. 지워졌거나 다른 날짜의 글일 수 있어요.',
  },
  {
    match: /^((draft_)?(save|write|store)|(drafts|insights)_load)_failed$/,
    text: () => '저장하는 곳이 잠깐 답하지 않았어요. 잠시 뒤 다시 눌러 주세요.',
  },
  {
    match: /^generation_in_progress$/,
    text: () => '지금 다른 곳에서 만드는 중이에요. 몇 분 뒤 다시 눌러 주세요.',
  },
  {
    match: /^generation_(unavailable|failed)$/,
    text: () => 'AI가 답하지 않았어요. 잠시 뒤 다시 눌러 주세요.',
  },
  {
    match: /^threads_not_configured$/,
    text: () => '쓰레드 연결 설정이 없어서 숫자를 가져올 수 없어요.',
  },
  {
    match: /^nothing_to_render$/,
    text: () => '이 글에는 영상으로 만들 내용이 없어요.',
  },
  {
    match: /^render_in_progress$/,
    text: () => '지금 다른 영상을 만드는 중이에요. 1~2분 뒤 다시 눌러 주세요.',
  },
  {
    match: /^render_failed$/,
    text: () => '잠시 뒤 다시 눌러 주세요.',
  },
  // 휴대폰 알림
  {
    match: /^vapid_not_configured$/,
    text: () => '알림을 보내는 설정이 빠져 있어요. 사이트 설정을 먼저 고쳐야 해요.',
  },
  {
    match: /^no_subscription$/,
    text: () => "알림을 받는 기기가 없어요. 먼저 '이 브라우저에서 알림 켜기'를 눌러 주세요.",
  },
]

/** 답을 아예 받지 못했을 때(연결 끊김). */
export const NO_ANSWER =
  '인터넷 연결이 끊겼거나 서버가 답하지 않았어요. 연결을 확인하고 다시 해 주세요.'

/** 답은 왔는데 알아볼 수 없을 때. */
export const UNREADABLE_ANSWER = '서버의 답을 읽지 못했어요. 잠시 뒤 다시 해 주세요.'

/** 서버가 `notReady` 라고 답했을 때 — 기록을 모으는 표가 아직 없다. */
export const STORE_NOT_READY =
  '기록을 모으는 자리가 아직 없어요. 잠시 뒤 다시 불러와 주세요. 계속 이러면 사이트를 고쳐야 해요.'

function byStatus(status?: number): string {
  // 새 탭에서 로그인하면 이 화면에 쓰던 글이 그대로 남는다.
  if (status === 401) return '로그인이 풀렸어요. 새 탭에서 로그인한 뒤 여기서 다시 눌러 주세요.'
  if (status === 403) return '권한을 확인하지 못했어요. 새 탭에서 관리자로 로그인했는지 봐 주세요.'
  if (status === 404) return '찾는 내용이 없어요. 지워졌을 수 있어요.'
  if (status === 408 || status === 504)
    return '시간이 너무 오래 걸려서 멈췄어요. 잠시 뒤 다시 해 주세요.'
  if (status === 429) return '너무 자주 눌렀어요. 잠시 뒤 다시 해 주세요.'
  if (status !== undefined && status >= 400 && status < 500)
    return '넣은 내용을 서버가 받지 않았어요. 내용을 확인하고 다시 해 주세요.'
  return '서버에 문제가 생겼어요. 잠시 뒤 다시 해 주세요.'
}

/** 서버가 한국어로 쓴 안내문인지 — 한글이 있고 코드나 원문 오류 조각이 없다. */
function isKoreanSentence(raw: string): boolean {
  return raw.length <= 200 && /[가-힣]/.test(raw) && !/[a-z]+[_.(:][A-Za-z_]|https?:|\n/.test(raw)
}

/** 오류 본문에서 읽은 말. explained: 서버가 왜 안 됐는지 말해 준 경우(상태 번호로 짐작한 말이 아니다). */
function explain(body: unknown, status?: number): { text: string; explained: boolean } {
  const err = (
    body && typeof body === 'object' && 'error' in body ? (body as { error: unknown }).error : body
  ) as { message?: unknown; code?: unknown } | string | null | undefined
  const raw =
    typeof err === 'string'
      ? err
      : typeof err?.message === 'string' && err.message
        ? err.message
        : typeof err?.code === 'string'
          ? err.code
          : ''
  for (const rule of RULES) {
    const m = raw.match(rule.match)
    if (m) return { text: rule.text(m), explained: true }
  }
  if (status !== 401 && status !== 403 && status !== 429 && isKoreanSentence(raw)) {
    return { text: raw, explained: true }
  }
  // 원문에는 주소·이메일이 섞일 수 있다 — 코드처럼 생긴 짧은 말만 남긴다.
  if (/^[a-z][a-z0-9_]{2,60}$/.test(raw)) logger.warn('[admin] unknown error code', { raw, status })
  return { text: byStatus(status), explained: false }
}

/** API 오류 본문(`{ error: { message, code } }` 또는 그 안쪽)과 HTTP 상태 → 화면에 보여 줄 말. */
export function describeAdminError(body: unknown, status?: number): string {
  return explain(body, status).text
}

export type AdminAnswer<T> =
  | { ok: true; data: T }
  | {
      ok: false
      /** 화면에 그대로 보여 줄 말. */
      message: string
      /**
       * 답이 없거나 서버가 까닭을 말하지 않고 멈춰서, 일을 마쳤는지 알 수 없다. 돈·크레딧을
       * 옮기거나 글을 올리는 단추는 이때 "다시 눌러 주세요"라고 말하면 안 된다 — 두 번 될 수 있다.
       */
      unknown: boolean
    }

/**
 * 관리 API 에 묻고 답을 읽는다. 던지지 않는다 — 부르는 쪽이 `ok` 를 보기 전에는 내용을 쓸 수
 * 없으므로, 실패를 "비어 있음"이나 "됐음"으로 지나칠 수 없다.
 */
export async function askAdmin<T>(url: string, init?: RequestInit): Promise<AdminAnswer<T>> {
  try {
    const res = await fetch(url, init)
    const body = (await res.json().catch(() => null)) as { data?: unknown } | null
    if (!res.ok) {
      const { text, explained } = explain(body, res.status)
      return {
        ok: false,
        message: text,
        unknown: !explained && (res.status >= 500 || res.status === 408),
      }
    }
    if (body === null) {
      return { ok: false, message: UNREADABLE_ANSWER, unknown: true }
    }
    return { ok: true, data: (body.data ?? body) as T }
  } catch {
    return { ok: false, message: NO_ANSWER, unknown: true }
  }
}
