/**
 * 크레딧 원장(CreditTransaction.reason) 코드 → 어드민 화면 한국어 라벨.
 * 유저 상세 타임라인이 쓴다. 모르는 코드는 화면에 원문(영문 코드) 그대로 나온다.
 *
 * 서비스 실패 환급 사유는 각 라우트가 환불 함수(refundCredits·refundCreditsOnce·
 * 그 래퍼)에 넘기는 문자열이다. 가드 테스트(tests/lib/admin/ledgerLabels.test.ts)가
 * 소스에서 그 문자열을 모두 찾아 여기 라벨이 있는지 확인한다 — 새 사유를 추가하면
 * 라벨도 같이 추가할 것.
 */

import { PACK_REFUND_REASON_LABEL } from '@/lib/admin/packRefunds'

export const TX_REASON_LABEL: Record<string, string> = {
  grant_purchase: '크레딧팩 구매',
  grant_gift: '운영자 선물',
  grant_promotion: '프로모션 지급',
  grant_referral: '추천 보상',
  signup_bonus: '가입 보너스',
  consume_reading: '이용 차감',
  consume_bonus_once: '이용 차감',
  expire_bonus: '유효기간 만료',
  // 서비스 실패 → 환급(REFUND)
  api_error: '서비스 오류 → 환급',
  counselor_stream_empty: '상담 응답 없음 → 환급',
  counselor_prestream_error: '상담 시작 전 오류 → 환급',
  // 끝까지 오지 못한 상담 답변(TURN_REFUND_REASON — src/lib/credits/turnCharges.ts)
  counselor_cut_off: '상담 답변 끊김 → 환급',
  counselor_stopped: '상담 답변을 AI 가 중단 → 환급',
  counselor_time_up: '상담 답변 시간 초과 → 환급',
  counselor_no_answer: '상담 답변 없음 → 환급',
  tarot_claude_error: '타로 AI 오류 → 환급',
  tarot_llm_unavailable: '타로 AI 사용 불가 → 환급',
  tarot_empty_reading: '타로 빈 응답 → 환급',
  tarot_claude_stream_no_content: '타로 응답 없음 → 환급',
  tarot_claude_stream_partial: '타로 응답 중단 → 환급',
  tarot_handler_error: '타로 처리 오류 → 환급',
  tarot_followup_error: '타로 후속 질문 오류 → 환급',
  // 신년 리포트(year_report_<실패 사유> — src/lib/destiny/yearReport/service.ts)
  year_report_incomplete: '신년 리포트 미완성 → 환급',
  year_report_facts_check_failed: '신년 리포트 사실 검증 실패 → 환급',
  year_report_persist_failed: '신년 리포트 저장 실패 → 환급',
  year_report_empty_or_error: '신년 리포트 응답 없음·오류 → 환급',
  year_report_prestream_error: '신년 리포트 시작 전 오류 → 환급',
  year_report_stale_generating: '신년 리포트 생성 중단(정리) → 환급',
  year_report_stale_pending: '신년 리포트 시작 전 중단(정리) → 환급',
  year_report_charge_error: '신년 리포트 차감 응답 오류 → 환급',
  year_report_refund_retry: '신년 리포트 환급 재시도',
  // 크레딧팩 환불(REVOKE)과 되돌림
  stripe_refund: PACK_REFUND_REASON_LABEL.stripe_refund,
  admin_refund: PACK_REFUND_REASON_LABEL.admin_refund,
  self_refund: PACK_REFUND_REASON_LABEL.self_refund,
  referral_reversed_on_refund: '환불로 추천 보상 회수',
  admin_refund_rollback: '관리자 환불 실패 → 되돌림',
  self_refund_rollback: '셀프 환불 실패 → 되돌림',
}
