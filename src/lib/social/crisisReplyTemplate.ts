// src/lib/social/crisisReplyTemplate.ts
//
// 위기(자해·자살 신호) 댓글에 *사람이* 직접 붙여 넣는 답장 문구 — 관리자 화면 플래그 목록의
// [복사] 버튼이 쓴다. 봇은 이 댓글에 절대 답하지 않는다(runReplies 가 플래그만 하고, 이 문구를
// 자동으로 게시하는 코드는 없다). 순수 모듈 — 클라이언트에서도 import 한다.
//
// 공개 계정은 영어·미국 대상이라 문구는 영어 하나. 미국 988 Suicide & Crisis Lifeline
// (전화·문자 988, 24시간 무료·비밀 보장)과 급한 위험이면 911 을 안내한다. 리딩·예측·조언은
// 넣지 않는다 — 사람이 상황을 보고 고쳐 쓰는 출발점이다.

/** 사람이 복사해 붙여 넣는 답장(영어). Threads 500자·IG 2,200자 안. */
export const CRISIS_REPLY_TEMPLATE_EN =
  "I'm really sorry you're carrying this right now, and I'm glad you said something. " +
  "You don't have to go through it alone: in the US you can call or text 988 to reach the " +
  'Suicide & Crisis Lifeline, free and confidential, any time. ' +
  "If you're in danger right now, please call 911."

/** 관리자 화면 안내(한국어 UI). */
export const CRISIS_REPLY_NOTE_KO =
  '봇은 이 댓글에 답하지 않아요. 댓글을 직접 확인하고, 필요하면 아래 문구를 고쳐서 붙여 넣으세요 (미국 988 상담전화 안내).'
