import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { SIGNUP_BONUS_CREDITS, SIGNUP_BONUS_VALID_DAYS } from '@/lib/config/signupBonus'

// 노출 카피용 거울(signupBonus.ts)이 실제 지급 SSOT(creditService.ts)와 같은지 대조.
// creditService 는 prisma 를 import 해 클라에서 못 읽으므로 소스를 읽어 숫자를 비교한다.
describe('signup bonus mirror', () => {
  const src = readFileSync(
    path.resolve(__dirname, '../../../src/lib/credits/creditService.ts'),
    'utf8'
  )

  it('matches SIGNUP_BONUS in creditService', () => {
    const m = src.match(/const SIGNUP_BONUS = (\d+)/)
    expect(m).not.toBeNull()
    expect(SIGNUP_BONUS_CREDITS).toBe(Number(m![1]))
  })

  it('matches the signup bonus expiry (days) in creditService', () => {
    // initializeUserCredits 의 가입 보너스 행: expiresAt = now + N * 86_400_000
    const block = src.slice(src.indexOf("source: 'signup'") - 400, src.indexOf("source: 'signup'"))
    const m = block.match(/now\.getTime\(\) \+ (\d+) \* 86_400_000/)
    expect(m).not.toBeNull()
    expect(SIGNUP_BONUS_VALID_DAYS).toBe(Number(m![1]))
  })
})
