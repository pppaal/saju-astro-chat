/**
 * 어드민 돈 관련 화면(지급·환불·결제 복구)의 API 오류 코드 → 한국어 안내.
 *
 * API 는 'user_not_found', 'partially_used (used=4/30)' 같은 영문 코드를 그대로
 * 돌려준다. 화면은 무엇이 문제인지와 다음에 할 일을 한국어로 보여주고, 원래
 * 코드는 작은 글씨로 남겨 로그·문의 때 대조할 수 있게 한다. 모르는 코드는
 * 원문을 그대로 보여준다.
 */

export interface AdminErrorView {
  /** 화면에 크게 보여줄 한국어 안내(모르는 코드면 원문). */
  message: string
  /** 원래 코드/메시지 — 안내와 다를 때만. */
  code?: string
}

type Rule = { match: RegExp; text: (m: RegExpMatchArray) => string }

const RULES: Rule[] = [
  // 지급
  { match: /^userIdOrEmail is required$/, text: () => '유저 이메일 또는 User ID를 입력하세요.' },
  {
    match: /^user_not_found$/,
    text: () =>
      '해당 이메일·ID의 유저를 찾지 못했습니다. 유저 검색에서 정확한 이메일이나 User ID를 확인하세요.',
  },
  {
    match: /^amount must be integer/,
    text: () => '지급량은 1~10,000 사이의 정수여야 합니다.',
  },
  {
    match: /^daily_cap_exceeded$/,
    text: () =>
      '오늘 이 관리자 계정의 지급 한도를 넘었습니다. 내일 다시 하거나 한도(ADMIN_GRANT_DAILY_CAP)를 확인하세요.',
  },
  {
    match: /^grant_failed$/,
    text: () =>
      '지급 중 서버 오류가 났습니다. 유저 상세에서 지급 여부를 먼저 확인한 뒤 다시 시도하세요.',
  },
  // 환불
  { match: /^stripePaymentId is required$/, text: () => '결제 ID(pi_…)를 입력하세요.' },
  {
    match: /^stripe_not_configured$/,
    text: () => 'Stripe 키가 설정되지 않아 처리할 수 없습니다. 배포 환경변수를 확인하세요.',
  },
  {
    match: /^purchase_not_found$/,
    text: () =>
      '이 결제 ID의 크레딧팩 구매 기록이 없습니다. ID를 확인하고, 웹훅 누락이면 결제 복구에서 먼저 점검하세요.',
  },
  {
    match: /^already_refunded$/,
    text: () => '이미 환불(회수)된 결제입니다. Stripe 대시보드에서 환불 상태를 확인하세요.',
  },
  {
    match: /^user_credits_missing/,
    text: () =>
      '이 유저의 크레딧 기록이 없습니다(탈퇴 유저일 수 있음). Stripe 대시보드에서 직접 환불하세요.',
  },
  {
    match: /^partially_used \(used=(\d+)\/(\d+)\)$/,
    text: (m) =>
      `이미 ${m[1]}/${m[2]} 크레딧을 쓴 팩입니다. 정책상 미사용 팩만 환불됩니다 — 예외로 처리하려면 '강제 환불'을 체크하세요.`,
  },
  {
    match: /^referral_bonus_used$/,
    text: () =>
      "이 결제로 받은 추천 보너스를 이미 썼습니다. 정책상 팩도 사용한 것으로 봅니다 — 예외로 처리하려면 '강제 환불'을 체크하세요.",
  },
  {
    match: /^refund_window_expired$/,
    text: () =>
      "결제 후 7일이 지나 정책상 환불 기간이 끝났습니다. 예외로 처리하려면 '강제 환불'을 체크하세요.",
  },
  {
    match: /^refund_unconfirmed$/,
    text: () =>
      '환불이 됐는지 Stripe에서 확인하지 못했습니다. 크레딧은 거둔 상태로 두었습니다. 다시 누르면 이어서 끝냅니다. 돈은 한 번만 나갑니다. 계속 이 문장이 나오면 Stripe 대시보드에서 이 결제에 환불이나 분쟁이 있는지 확인하세요.',
  },
  {
    match: /^refund_in_progress$/,
    text: () =>
      '같은 순간에 다른 요청이 이 환불을 처리하고 있습니다. 잠시 후 유저 상세에서 상태를 확인하세요.',
  },
  {
    match: /^stripe_lookup_failed$/,
    text: () =>
      'Stripe 조회에 실패했습니다(일시 장애 또는 잘못된 ID). ID를 확인하고 잠시 후 다시 시도하세요.',
  },
  {
    match: /^refund_claim_failed$/,
    text: () =>
      '환불 준비(크레딧 회수) 중 서버 오류가 났습니다. 환불은 실행되지 않았습니다. 잠시 후 다시 시도하세요.',
  },
  {
    match: /^partially_used_or_already_refunded$/,
    text: () =>
      '처리 직전에 크레딧이 사용됐거나 다른 곳에서 이미 환불됐습니다. 유저 상세에서 상태를 확인하세요.',
  },
  {
    match: /^stripe_refund_failed$/,
    text: () =>
      'Stripe 환불이 실패해 회수했던 크레딧을 되돌렸습니다. 고객에게 돈은 환불되지 않았습니다. Stripe 대시보드에서 결제 상태를 확인하세요.',
  },
  // 공통
  {
    match: /^Internal server error$/i,
    text: () => '서버 오류가 났습니다. 잠시 후 다시 시도하세요.',
  },
]

/** API 오류 본문(`{ error: { message, code } }` 또는 그 안쪽)과 HTTP 상태 → 화면용 안내. */
export function describeAdminError(body: unknown, status?: number): AdminErrorView {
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
  if (!raw) {
    if (status === 401) return { message: '로그인이 만료됐습니다. 새로고침 후 다시 로그인하세요.' }
    if (status === 403)
      return { message: '권한이 없거나 보안 토큰이 만료됐습니다. 새로고침하세요.' }
    if (status === 429) return { message: '요청이 너무 잦습니다. 잠시 후 다시 시도하세요.' }
    return { message: `요청 실패 (HTTP ${status ?? '?'})` }
  }
  for (const rule of RULES) {
    const m = raw.match(rule.match)
    if (m) return { message: rule.text(m), code: raw }
  }
  return { message: raw }
}
