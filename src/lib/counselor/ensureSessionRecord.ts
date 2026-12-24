/**
 * ensureCounselorSessionRecord — 차감-기록 불일치 방지용 서버측 안전망.
 *
 * 배경(회귀): destiny 상담사는 "메시지당 1 credit 차감"은 서버(`counselor/
 * realtime`)에서 원자적으로 일어나지만, 대화 *기록*(CounselorChatSession)은
 * 클라이언트 자동 저장(useChatAutoSave → `session/save`)에만 의존했다. 자동
 * 저장은 best-effort(debounce 2s · beforeunload beacon · 언마운트 flush)라
 * 모바일 OS 의 백그라운드 탭 종료 / 네트워크 drop / 디바운스 만료 전 이탈이면
 * POST 가 영영 안 나가고 실패해도 조용히 무시된다. 그 결과 "크레딧은 빠졌는데
 * 활동(저장된 세션) 0" 인 어드민 화면이 만들어졌다.
 *
 * 이 헬퍼는 그 안전망이다. 답변이 실제로 생성되어 *과금이 확정된* 순간
 * (claudeSSE 의 onComplete — fullText 가 비어있지 않을 때만 호출됨, 환불 케이스
 * 와 정확히 상호배타)에 서버가 같은 세션 id 로 행을 **없으면 생성**한다.
 *
 * 충돌이 안 나는 이유: 클라가 자동 저장에 쓰는 세션 id(`chat_…`)가 그대로
 * realtime 에 `x-session-id` 로 전달된다. 서버 생성과 클라 저장이 동일 id 를
 * 공유하므로 행이 갈라지지 않는다. 이미 행이 있으면(클라 저장이 먼저 도착했거나
 * 다른 사용자 소유면) ensureCounselorSessionRecord 는 건드리지 않는다.
 *
 * 끝까지 쓴 답은 saveFinishedTurn 이 남긴다 — 화면이 이미 닫혔어도 값을 치른 답은 대화에
 * 있어야 한다. 같은 턴을 화면이 또 저장해도 한 번만 남는다(savedExchange.ts).
 */

import type { Prisma } from '@prisma/client'
import { prisma } from '@/lib/db/prisma'
import { enabledLocale } from '@/i18n/localeSwitch'
import { logger } from '@/lib/logger'
import { isCounselorSessionDeleted } from '@/lib/counselor/sessionTombstone'
import { saveExchange, type SavedMessage } from '@/lib/counselor/savedExchange'
import { streamProcessor } from '@/lib/streaming/StreamProcessor'

// sidebar 제목과 동일 규칙(=chat-history 라우트의 truncateChatTitle)을 맞춰,
// 안전망이 만든 행도 사용자가 보는 제목과 어긋나지 않게 한다.
const CHAT_TITLE_MAX = 30

// 세션 id 는 클라 생성 `chat_<ts>_<rand>` (≈25자). 비정상적으로 긴 값은
// 헤더 변조 가능성이 있으니 안전한 상한에서 거른다.
const MAX_SESSION_ID_LEN = 128

interface PersistMessage {
  role: 'user' | 'assistant'
  content: string
  /** 이 턴을 만들 때 켜져 있던 데이터 소스(destiny) — 재개 시 범위 판정에 쓴다. */
  sources?: { saju: boolean; astro: boolean }
  /** 답이 끝까지 오지 못했다 — 화면이 끊겼다는 말과 "다시 시도"를 보인다. */
  incomplete?: boolean
  /** 끊긴 그 답에 크레딧이 들지 않았다. */
  noCreditUsed?: boolean
  /** 서버가 답을 남긴 질문의 턴 id. */
  turn?: string
}

export interface EnsureCounselorSessionArgs {
  /** 클라가 자동 저장에 쓰는 정본 세션 id(=realtime 의 x-session-id). */
  sessionId: string
  userId: string
  /** 이 턴까지의 대화(마지막 user 질문 + 그에 대한 assistant 답변 포함). */
  messages: PersistMessage[]
  locale?: string
  /** "destiny" | "compat". destiny 상담사 기본값. */
  type?: string
  /**
   * 존재 보장 전용 모드(궁합 상담사). 클라가 chat-history 에 *append* 방식으로
   * 저장하는 경로에서는, 서버가 같은 턴 메시지를 미리 써두면 클라 append 와
   * 합쳐져 메시지가 중복된다(destiny 의 session/save 는 overwrite 라 안전했음).
   * 그래서 compat 에서는 메시지를 비운 채(messages:[]) 행만 만들어 "차감된 턴은
   * 세션 행이 반드시 존재"라는 불변식(어드민 활동 = 행 수)만 보장하고, 실제
   * 내용은 클라 append 가 채우게 둔다. 제목은 메시지가 아니라 중복되지 않으므로
   * 첫 질문에서 뽑아 둔다.
   */
  existenceOnly?: boolean
  /** existenceOnly 모드에서 행 제목으로 쓸 사용자 질문(앞부분만 잘라 저장). */
  title?: string
  /** 새로 만드는 행의 meta — 화면이 저장하면 화면의 것이 대신한다. */
  meta?: Prisma.InputJsonValue
}

export type EnsureCounselorSessionResult = 'created' | 'exists' | 'skipped'

function isUniqueConstraintError(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code?: string }).code === 'P2002'
  )
}

function deriveTitleFromText(text: string): string | null {
  const cleaned = (text ?? '').replace(/\s+/g, ' ').trim()
  if (!cleaned) return null
  if (cleaned.length <= CHAT_TITLE_MAX) return cleaned
  return `${cleaned.slice(0, CHAT_TITLE_MAX - 1).trim()}…`
}

function deriveTitle(messages: PersistMessage[]): string | null {
  return deriveTitleFromText(messages.find((m) => m.role === 'user')?.content ?? '')
}

/**
 * 세션 행이 없으면 생성한다(create-if-missing). 이미 있거나 입력이 부실하면
 * 아무것도 하지 않는다. 절대 throw 하지 않는다 — 스트림/과금 경로를 깨면 안 됨.
 */
export async function ensureCounselorSessionRecord(
  args: EnsureCounselorSessionArgs
): Promise<EnsureCounselorSessionResult> {
  const { sessionId, userId, existenceOnly } = args
  if (!sessionId || !userId) return 'skipped'
  if (sessionId.length > MAX_SESSION_ID_LEN) return 'skipped'

  // existenceOnly(궁합): 메시지는 클라 append 가 채우므로 서버는 비워 둔다.
  const normalized = existenceOnly
    ? []
    : (args.messages ?? [])
        .filter(
          (m): m is PersistMessage =>
            !!m &&
            (m.role === 'user' || m.role === 'assistant') &&
            typeof m.content === 'string' &&
            m.content.trim() !== ''
        )
        // chat-history 라우트가 저장하는 shape 와 동일하게 맞춘다({role, content,
        // timestamp} + 있으면 sources). 클라 저장이 나중에 같은 id 로 덮어쓸 때도 형식이 일관.
        .map((m) => ({
          role: m.role,
          content: m.content,
          timestamp: new Date().toISOString(),
          ...(m.sources ? { sources: { saju: m.sources.saju, astro: m.sources.astro } } : {}),
          ...(m.incomplete ? { incomplete: true } : {}),
          ...(m.noCreditUsed ? { noCreditUsed: true } : {}),
          ...(m.turn ? { turn: m.turn } : {}),
        }))

  // seed 모드(destiny)는 실제 메시지가 있어야 의미가 있다. existenceOnly 는
  // 메시지가 비어도(행만 만들면 되므로) 진행한다 — 단 제목/질문 단서는 필요.
  const title = existenceOnly ? deriveTitleFromText(args.title ?? '') : deriveTitle(normalized)
  // seed 모드는 빈 대화면 만들 의미가 없다. existenceOnly 는 제목이 없어도
  // (행 존재 자체가 목적이라) 진행한다.
  if (!existenceOnly && normalized.length === 0) return 'skipped'

  // 스트리밍 도중 사용자가 이 채팅을 삭제했다면(묘비 존재), 안전망이 방금 지운
  // 세션을 되살리면 안 된다 — 생성 스킵.
  if (await isCounselorSessionDeleted(sessionId)) return 'skipped'

  try {
    // PK 단건 조회(인덱스) — 행이 있으면(클라 저장 성공 or 타 사용자 소유) 건드리지
    // 않는다. 갱신은 클라 자동 저장의 책임이라 여기서 덮으면 lost-update 위험.
    const existing = await prisma.counselorChatSession.findUnique({
      where: { id: sessionId },
      select: { id: true },
    })
    if (existing) return 'exists'

    await prisma.counselorChatSession.create({
      data: {
        id: sessionId,
        userId,
        // 로케일 스위치 — 영어 전용 중엔 'en' 저장(컬럼 기본값 'ko' 는 레거시).
        locale: enabledLocale(args.locale, 'ko'),
        type: args.type ?? 'destiny',
        ...(title ? { title } : {}),
        ...(args.meta ? { meta: args.meta } : {}),
        messages: normalized,
        messageCount: normalized.length,
        lastMessageAt: new Date(),
      },
    })
    logger.info('[ensureCounselorSessionRecord] safety-net record created', {
      sessionId,
      userId,
      messageCount: normalized.length,
    })
    return 'created'
  } catch (err) {
    // find 와 create 사이에 클라 자동 저장이 같은 id 로 먼저 만든 race — 충돌은
    // 곧 "이미 존재"이므로 안전망 목적상 성공으로 본다.
    if (isUniqueConstraintError(err)) return 'exists'
    // 그 외 오류(DB 일시 장애 등)는 삼키고 스트림을 깨지 않는다. 활동 기록이
    // 잠깐 비더라도 과금/응답 경로는 정상 동작해야 한다.
    logger.warn('[ensureCounselorSessionRecord] failed', { err, sessionId, userId })
    return 'skipped'
  }
}

export interface FinishedTurnArgs extends Omit<
  EnsureCounselorSessionArgs,
  'messages' | 'existenceOnly' | 'title'
> {
  /** 이 질문 앞의 대화 — 행을 새로 만들 때만 쓴다. */
  earlier: PersistMessage[]
  question: string
  /** 스트림으로 나간 답 전체. 다음 질문 목록은 떼고 저장한다. */
  answer: string
  sources?: { saju: boolean; astro: boolean }
  /** 턴 id(result 라우트의 turnId). */
  turn?: string
}

/**
 * 끝까지 쓴 답을 저장된 대화에 남긴다 — 화면이 닫혀 있어도. 끝에 열린 채 남은 같은 질문이 있으면
 * 그 자리에, 없으면 이어 붙이고, 행이 없으면 만든다. 절대 throw 하지 않는다.
 */
export async function saveFinishedTurn(args: FinishedTurnArgs): Promise<boolean> {
  const { sessionId, userId, question, sources, turn } = args
  const answer = streamProcessor.extractFollowUpQuestions(args.answer).cleanContent
  if (!sessionId || !userId || sessionId.length > MAX_SESSION_ID_LEN) return false
  if (!question.trim() || !answer.trim()) return false
  const now = new Date()
  const pair: SavedMessage[] = [
    { role: 'user', content: question, ...(turn ? { turn } : {}) },
    { role: 'assistant', content: answer },
  ].map((m) => ({
    ...(m as SavedMessage),
    timestamp: now.toISOString(),
    ...(sources ? { sources } : {}),
  }))
  const append = () =>
    saveExchange({ sessionId, userId, messages: pair, now, title: deriveTitleFromText(question) })
  try {
    if ((await append()) > 0) return true
    const made = await ensureCounselorSessionRecord({
      sessionId,
      userId,
      messages: [...args.earlier, ...pair],
      locale: args.locale,
      type: args.type,
      meta: args.meta,
    })
    if (made === 'created') return true
    // 'exists': 그 사이 화면이 행을 만들었다.
    return made === 'exists' && (await append()) > 0
  } catch (err) {
    logger.warn('[saveFinishedTurn] failed', { err, sessionId, userId })
    return false
  }
}
