import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from '@/lib/auth/session'
import { cacheGet } from '@/lib/cache/redis-cache'
import { keptAnswer } from '@/lib/api/counselorReplayCache'
import { turnIdSchema } from '@/lib/api/zodValidation'
import { counselorTurnResultKey } from '../route'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

/**
 * 끊긴 턴 복원 — 모바일에서 다른 앱 갔다 와 스트림이 끊겼을 때, 클라가
 * 이 엔드포인트를 turnId 로 폴링한다. 서버는 연결이 끊겨도 끝까지 생성해
 * 완성 답안을 캐시에 넣어두므로(realtime route 의 onComplete), 여기서 그
 * 완성본을 돌려준다. 아직 생성 중이면 ready=false, 도중에 끊긴 답이면
 * incomplete=true — 화면은 거기까지의 글과 "다시 시도"를 함께 보여 준다.
 *
 * 보안: 로그인 사용자만 조회 가능. 자기 userId 의 캐시 키로만 lookup
 * 하므로 turnId 를 알아도 다른 사용자 결과 못 본다. 게스트는 끊김 복구
 * 미지원 (realtime route 가 게스트 결과는 캐시에 저장 안 함).
 */
export async function GET(req: NextRequest): Promise<NextResponse> {
  const session = await getServerSession()
  const userId = session?.user?.id
  if (!userId) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  }
  // 누락은 기존대로 400(클라 복구 경로 호환), 형식 위반(과도한 길이 등)은
  // zod 검증으로 422 — 캐시 키 abuse 용 임의 문자열을 명시적으로 거부.
  const turnIdRaw = req.nextUrl.searchParams.get('turnId')
  if (!turnIdRaw) {
    return NextResponse.json({ error: 'turnId_required' }, { status: 400 })
  }
  const parsed = turnIdSchema.safeParse(turnIdRaw)
  if (!parsed.success) {
    return NextResponse.json({ error: 'turnId_invalid' }, { status: 422 })
  }
  // 캐시 키는 기존과 동일하게 80자 캡 — POST 측 저장 키와 어긋나지 않게.
  const turnId = parsed.data.slice(0, 80)
  return NextResponse.json(
    keptAnswer(await cacheGet<unknown>(counselorTurnResultKey(userId, turnId)))
  )
}
