import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { SIGNUP_BONUS_CREDITS, SIGNUP_BONUS_VALID_DAYS } from '@/lib/config/signupBonus'
import { FREE_CREDIT_VALIDITY_DAYS } from '@/lib/config/creditValidity'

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

  it('takes the length of the sign-up credits from the one table', () => {
    expect(SIGNUP_BONUS_VALID_DAYS).toBe(FREE_CREDIT_VALIDITY_DAYS)
    expect(FREE_CREDIT_VALIDITY_DAYS).toBe(90)
  })

  // Granting code: no length of its own, only creditExpiresAt.
  it('creditService has no length of its own', () => {
    expect(src).toContain("creditExpiresAt('signup'")
    expect(src).not.toMatch(/setMonth\(|\* 86_400_000/)
  })
})
