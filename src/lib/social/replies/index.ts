// src/lib/social/replies/index.ts
//
// 댓글 자동 답글(Threads · Instagram) — 공개 진입점. 서버 전용.
// 기본 off: SOCIAL_AUTO_REPLY=on 일 때만 동작, 일 상한 SOCIAL_REPLY_DAILY_LIMIT(기본 40),
// Claude 비용은 소셜 예산 가드(llm.ts)를 지난다. 파이프라인 설명은 runReplies.ts.

export {
  autoReplyEnabled,
  replyDailyLimit,
  runReplies,
  type ReplyRunReport,
  type ReplyRunSkip,
  type ReplyStopReason,
} from './runReplies'
export {
  getReplyStats,
  listFlaggedComments,
  type FlaggedComment,
  type ReplyStats,
} from './replyStore'
export {
  autoHideDailyLimit,
  autoHideEnabled,
  autoHideMode,
  autoHideVerdict,
  type AutoHideMode,
  type AutoHideRule,
} from './autoHide'
export { listHiddenComments, readHideCount, type HiddenComment } from './hiddenStore'
