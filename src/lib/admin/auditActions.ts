/**
 * 관리자 기록(AdminAuditLog)의 action 코드 → 짧은 한국어 이름.
 *
 * 서버(기록할 때 코드가 맞는지 타입으로 확인)와 감사로그 화면(이름 표시)이 같은 목록을 쓴다.
 * import 가 없어 브라우저에서도 그대로 쓴다. 새 버튼을 기록하려면 여기에 이름부터 적는다 —
 * tests/lib/admin/auditActions.test.ts 가 이름 없는 코드를 찾아 실패한다.
 */

const LABELS = {
  // 돈
  grant_credits: '크레딧 지급',
  refund_credit_pack: '팩 환불',
  reconcile_purchase: '결제 복구',

  // 소셜 글 — 화면 버튼
  'social.draft.edit': '글 고치기',
  'social.draft.approve': '글 승인',
  'social.draft.reject': '글 반려',
  'social.draft.reopen': '글을 검토 전으로 되돌리기',
  'social.draft.mark_published': '올린 글로 표시',
  'social.draft.publish_now': '글 지금 올리기',
  'social.draft.generate': '글 만들기',
  'social.draft.regenerate': '글 다시 만들기',
  'social.insights.refresh': '글 성과 새로 가져오기',

  // 멈춤 · 방향 · 확인 카드 · 댓글 — 화면 버튼
  'social.pause.set': '소셜 멈추기',
  'social.pause.clear': '소셜 다시 시작',
  'social.direction.set': '이번 주 방향 정하기',
  'social.direction.clear': '이번 주 방향 지우기',
  'social.publish_card.confirm': '확인 카드로 글 올리기',
  'social.publish_card.cancel': '확인 카드 취소',
  'social.comment.unhide': '숨긴 댓글 다시 보이기',

  // 소셜 AI 가 대화 중에 한 일
  'social.agent.edit_draft': 'AI: 글 고치기',
  'social.agent.skip_draft': 'AI: 글 건너뛰기',
  'social.agent.restore_draft': 'AI: 건너뛴 글 되살리기',
  'social.agent.generate_drafts': 'AI: 글 더 만들기',
  'social.agent.set_direction': 'AI: 이번 주 방향 정하기',
  'social.agent.clear_direction': 'AI: 이번 주 방향 지우기',
  'social.agent.pause': 'AI: 소셜 멈추기',
  'social.agent.resume': 'AI: 소셜 다시 시작',
  'social.agent.publish_request': 'AI: 글 올리기 확인 요청',
  'social.agent.draft_human_comments': 'AI: 댓글 초안 쓰기',
  'social.agent.draft_creator_outreach': 'AI: 크리에이터에게 보낼 글 초안',

  // 알림
  'push.test': '테스트 알림 보내기',
} as const satisfies Record<string, string>

/** 기록에 쓸 수 있는 코드 — 이름 없는 코드는 타입 오류가 된다. */
export type AuditActionCode = keyof typeof LABELS

export const AUDIT_ACTION_LABELS: Record<string, string> = LABELS

/** 목록에 없는 코드(아주 오래된 기록 등)는 코드를 보여 주지 않고 이 이름으로. */
export const AUDIT_ACTION_FALLBACK = '기타 작업'

export function auditActionLabel(code: string | null | undefined): string {
  if (!code || !Object.prototype.hasOwnProperty.call(AUDIT_ACTION_LABELS, code)) {
    return AUDIT_ACTION_FALLBACK
  }
  return AUDIT_ACTION_LABELS[code]
}
