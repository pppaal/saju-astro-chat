/**
 * 클라이언트 퍼널 비콘 — 무료 리포트 결과 화면/CTA 클릭처럼 서버 카운터를 직접
 * 못 부르는 클라 컴포넌트에서 호출한다. /api/track/funnel 이 화이트리스트된
 * 이벤트만 받아 `funnel.<event>` 카운터로 집계한다.
 *
 * best-effort: 실패해도 사용자 흐름에 영향 없음. keepalive 로 네비게이션 직전
 * (CTA 클릭→이동)에도 전송이 끊기지 않게 한다.
 */

// 서버 라우트의 allowlist 와 동일하게 유지(타입으로 오타 방지).
export type FunnelEvent =
  | 'integrated_report.viewed'
  | 'integrated_report.counselor_cta'
  | 'compat_free.report_viewed'
  | 'compat_free.counselor_cta'
  | 'referral.link_clicked'
  // 추천 루프 시작점 — 무료 결과 화면에서 "친구 초대" 버튼 클릭.
  // invite_clicked → (친구) link_clicked → 첫 결제 보상으로 루프를 계측.
  | 'referral.invite_clicked'
  // 바이럴 루프 계측 — 공유 의도(클릭)부터 초대 랜딩→프리필→결과 완주까지.
  // k(바이럴 계수) = share_clicked→(서버 share.created)→invite_landed→invite_converted 로 계산.
  | 'compat_free.share_clicked'
  // 공유 경로 분리 — 링크 공유(재유입 큰 경로) vs 이미지 저장/공유를 따로 잰다.
  | 'compat_free.share_link'
  | 'compat_free.share_image'
  | 'compat_free.invite_landed'
  | 'compat_free.invite_prefilled'
  | 'compat_free.invite_converted'
  | 'integrated_report.share_clicked'
  // 리포트 바이럴 루프 — 공유 링크(/r)로 온 친구가 리포트 랜딩→자기 리포트 완주.
  // k_report = share_clicked→invite_landed→invite_converted 로 계산(궁합과 대칭).
  | 'integrated_report.invite_landed'
  | 'integrated_report.invite_converted'
  // /destiny 인생유형 공유 — 링크(재유입 큰 경로) vs 이미지 카드(스토리용)를 분리 계측.
  | 'destiny.share_link'
  | 'destiny.share_image'
  // 무료 결과(/destiny·/calendar) → 상담사 — 기본 버튼(?q= 바로 전송) vs 엔진 결과에서 뽑은
  // 추천 첫 질문 칩(?draft= 입력창만 채움). 어느 쪽이 상담 시작으로 더 이어지는지 비교한다.
  | 'destiny.counselor_cta'
  | 'destiny.counselor_question'
  | 'calendar.counselor_cta'
  | 'calendar.counselor_question'
  // 쉬운 달력(CALENDAR_V2) — 날짜 시트 열기 · 내 캘린더에 넣기 · 그날 상담(입력창만 채움).
  | 'calendar.day_open'
  | 'calendar.add_to_calendar'
  | 'calendar.counselor_day'
  // 성장 계획 #3 — 무료 달력 · 무료 2027 미리보기 단계(이벤트 이름만 — 출생 정보 · 날짜 · 경로 없음).
  // 모으는 규칙은 위 이벤트와 같다(같은 비콘 · 같은 라우트 · 같은 저장).
  | 'calendar.form_view' // 처음 온 사람에게 생일 폼이 보임(/calendar BirthStart)
  | 'calendar.shown' // 내 달력이 그려짐(예시 달 제외, 한 화면에 한 번)
  | 'calendar.why_open' // 하루 시트의 'More about this day' 접힘을 엶
  | 'calendar.share' // 달력 공유 — Share my month · Share this day 가 링크를 공유 · 복사했을 때 한 번
  | 'calendar.month_switch' // 다른 달로 넘김
  | 'year.form_view' // /2027 생일 폼이 열림
  | 'year.preview_view' // /2027 무료 미리보기가 보임(한 화면에 한 번)
  | 'year.unlock_click' // 미리보기의 '열기'(구매) 버튼을 누름
  | 'year.card_saved' // 무료 My 2027 카드 — 공유 시트로 보냈거나 PNG 를 받았을 때 한 번
  // 두 무료 도구 사이 건너가기 — '/calendar 에서 온 2027 미리보기' 비율을 재려고(링크엔 꼬리표 없음).
  | 'calendar.year_click' // 내 달력 → 'When does your 2027 start? Free'
  | 'year.calendar_click' // 2027 미리보기 → "See this month's days, free"
  // 홈 — 처음 온 얼굴(home_new)과 생일을 아는 얼굴(home_back). 보임(탭에 한 번) · 다섯 칸 · 아래 목록 ·
  // 'Remove'. 이름만 남긴다.
  | 'home_new.view'
  | 'home_new.calendar'
  | 'home_new.door_ask'
  | 'home_new.door_tarot'
  | 'home_new.door_year'
  | 'home_new.door_pair'
  | 'home_new.more'
  | 'home_back.view'
  | 'home_back.calendar'
  | 'home_back.door_ask'
  | 'home_back.door_tarot'
  | 'home_back.door_year'
  | 'home_back.door_pair'
  | 'home_back.more'
  | 'home_back.not_you'

export function trackFunnel(event: FunnelEvent): void {
  try {
    void fetch('/api/track/funnel', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ event }),
      keepalive: true,
      cache: 'no-store',
    }).catch(() => {})
  } catch {
    /* noop — tracking is non-critical */
  }
}
