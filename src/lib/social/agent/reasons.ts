/**
 * 소셜 AI 나 확인 카드가 일을 하지 못한 까닭 — 코드 → 쉬운 말.
 *
 * 대화 화면(view.ts 가 서버에서 적는다)과 감사로그 화면(auditDetails)이 같은 말을 쓴다.
 * import 가 없어 브라우저에서도 그대로 쓴다. 새 코드를 만들면 여기에 말부터 적는다 —
 * tests/app/admin/AuditClient.test.tsx 가 말 없는 코드를 찾아 실패한다.
 */
export const REASON_KO: Record<string, string> = {
  // 어디서나
  invalid_input: '요청한 내용이 맞지 않았어요',
  internal: '일하다가 멈췄어요',
  redis_unavailable: '저장하는 곳이 답하지 않았어요',
  write_failed: '저장하지 못했어요',
  deadline: '시간이 모자라서 하지 못했어요',
  interrupted: '도중에 끊겨서 됐는지 알 수 없어요',
  not_executed: '새 메시지가 먼저 와서 하지 않았어요',
  too_many_calls: '한 번에 할 수 있는 일은 8가지라서 하지 않았어요',
  unknown_tool: '할 수 없는 일이에요',
  invalid_date: '날짜가 맞지 않았어요',
  invalid_until: '끝나는 때가 맞지 않았어요',

  // 글 고치기 · 건너뛰기 · 되살리기 · 만들기
  not_found: '글을 찾지 못했어요',
  published: '이미 올라간 글이라 바꾸지 않았어요',
  publish_in_progress: '올리는 중인 글이라 바꾸지 않았어요',
  nothing_to_change: '바꿀 내용이 없었어요',
  not_skipped: '건너뛴 글이 아니에요',
  admin_skipped: '사람이 건너뛴 글은 소셜 화면에서만 되살릴 수 있어요',
  hook_locked_by_visual: '첫 문장이 그림에 이미 들어가 있어서 바꾸지 않았어요',
  validation_failed: '규칙에 맞지 않는 말이 있었어요',
  safety_veto: '안전 검사에 걸렸어요',
  safety_unavailable: '안전 검사를 하지 못해서 바꾸지 않았어요',
  drafts_paused: '글 만들기를 멈춰 둔 때라 만들지 않았어요',
  budget_off: 'AI가 쉬는 때라 만들지 않았어요',
  extra_cap: '오늘 더 만들 수 있는 글을 다 만들었어요',
  busy: '다른 곳에서 글을 만드는 중이었어요',
  invalid_note: '글에 넣을 메모가 규칙에 맞지 않았어요',
  generation_failed: '글을 만들지 못했어요',
  budget: '이번 달 AI 예산이 모자랐어요',
  judge_veto: '심사에서 0점을 받았어요',
  safety_failed: '안전 검사를 하지 못했어요',
  save_failed: '저장하지 못했어요',

  // 멈춤 · 방향
  state_unreadable: '멈춰 있는지 읽지 못했어요',
  invalid_scope: '무엇을 멈출지 맞지 않았어요',
  button_pause: '버튼으로 멈춘 것은 화면의 [재개]로만 다시 켤 수 있어요',
  untrusted_text_copy: '댓글에 있는 말을 그대로 옮기려 해서 막았어요',
  untrusted_check_unavailable: '댓글 목록을 읽지 못해서 막았어요',
  untrusted_context: '남의 댓글을 읽은 대화라서 막았어요. 새 대화에서 다시 시켜 주세요',

  // 확인 카드
  card_limit: '기다리는 확인 카드가 너무 많아요',
  expired: '확인 카드의 시간이 지났어요',
  already_handled: '이미 누른 확인 카드예요',
  not_configured: '이 플랫폼은 연결돼 있지 않아요',
  already_published: '이미 올라가 있었어요',
  publish_uncertain: '전에 올린 결과를 알 수 없어요. 앱에서 먼저 확인해 주세요',
  no_caption: '올릴 글이 비어 있어요',
  draft_skipped: '건너뛴 글이에요',
  draft_changed: '그사이 글이 바뀌었어요',
  draft_not_found: '글을 찾지 못했어요',

  // 댓글 · 크리에이터에게 보낼 글
  helpers_off: '이 기능은 사이트 설정에서 꺼져 있어요',
  helper_cap: '오늘 쓸 수 있는 횟수를 다 썼어요',
  sensitive_post: '위기나 자해를 말하는 글이라 댓글을 만들지 않았어요',
  post_too_short: '붙여 넣은 글이 너무 짧았어요',
  no_options: '규칙에 맞는 댓글이 나오지 않았어요',
  invalid_dm: '만든 글이 규칙에 맞지 않았어요',
  llm_unavailable: '지금은 AI를 쓸 수 없어요',
  llm_failed: 'AI가 답하지 않았어요',
}
