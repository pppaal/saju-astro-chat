import { describe, it, expect } from 'vitest'
import { FREE_RESULT_HREF, FREE_TOOLS } from '@/app/free/words'
import { FREE_TOOL_DETAIL_PATHS, FREE_TOOL_PATHS } from '@/lib/free/freeToolPaths'

describe('FREE_TOOL_PATHS', () => {
  it('matches the tools the /free hub lists, in order', () => {
    expect(FREE_TOOLS.map(({ href }) => href)).toEqual([...FREE_TOOL_PATHS])
  })

  // /free 의 큰 버튼('Free, no sign-up, about 30 seconds')은 로그인 없이 결과가 나오는
  // 무료 도구로 가야 하고, 그래야 어드민 무료 퍼널 2단계(무료 도구 사용)에 잡힌다.
  // 예전엔 '/'(로그인이 필요한 상담 채팅)로 가서 약속도 어기고 퍼널에서도 빠졌다.
  // 버튼이 실제로 이 주소를 쓰는지는 tests/app/free/freeHub2027.test.tsx 가 본다.
  it('sends the /free hero button to a free tool the admin funnel counts', () => {
    expect(FREE_RESULT_HREF).toBe('/integrated-report')
    expect(FREE_TOOL_PATHS as readonly string[]).toContain(FREE_RESULT_HREF)
  })

  // 성장 계획 #2 — 무료 2027 미리보기는 달력 바로 뒤의 무료 도구(어드민 '무료 도구 사용'에 잡힌다).
  it('counts the free 2027 preview as a free tool, right after the calendar', () => {
    const paths = [...FREE_TOOL_PATHS] as string[]
    expect(paths).toContain('/2027')
    expect(paths.indexOf('/2027')).toBe(paths.indexOf('/calendar') + 1)
  })

  // 성장 계획 #3 — 예시 달과 출생 쿼리 결과(가상 경로)는 도구 랜딩과 따로 보이되, 도구 안의 하위 경로다.
  it('detail paths sit under a free tool and are not tools themselves', () => {
    expect([...FREE_TOOL_DETAIL_PATHS]).toEqual([
      '/calendar/preview',
      '/calendar/result',
      '/2027/result',
    ])
    for (const d of FREE_TOOL_DETAIL_PATHS) {
      expect(FREE_TOOL_PATHS as readonly string[]).not.toContain(d)
      expect(FREE_TOOL_PATHS.some((p) => d.startsWith(`${p}/`))).toBe(true)
    }
  })
})
