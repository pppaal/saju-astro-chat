/**
 * 채팅 답 언어 — 현재 턴(user prompt)에 붙는 한 줄(ko/en 짝).
 *
 * 답 언어는 chatReplyLang(@/i18n/localeSwitch)이 사용자의 마지막 메시지로 정한다. 한글이면 KO
 * 프롬프트·컨텍스트를 통째로 쓰므로 이 줄이 필요 없다. 영어·한국어가 아닌 언어(mirrorUserLanguage)면
 * 시스템 프롬프트의 언어 줄을 바꾸는 것에 더해, 가장 가중치 높은 현재 턴에서 한 번 더 짚는다 —
 * 앞선 턴이 영어로 오갔어도 이번 답은 그 언어로 쓰게. 영어 질문이면 '' (예전과 바이트 동일).
 */
import type { ChatReplyLanguage } from '@/i18n/localeSwitch'

const MIRROR_TURN_LINE = {
  ko: `[답 언어] 이번 답은 아래 질문을 쓴 언어 그대로 써요.\n\n`,
  en: `[Reply language] Write this answer in the same language as the question below.\n\n`,
} as const

/** mirrorUserLanguage 일 때만 한 줄(끝에 빈 줄 포함), 아니면 ''. */
export function replyLanguageTurnLine(reply: ChatReplyLanguage): string {
  return reply.mirrorUserLanguage ? MIRROR_TURN_LINE[reply.lang] : ''
}
