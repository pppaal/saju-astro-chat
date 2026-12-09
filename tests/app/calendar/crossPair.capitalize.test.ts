/**
 * '이 날의 이유' — 페어 머리("Officer × Sun — ")를 뗀 EN 문장이 소문자로 시작했다
 * ("legitimate authority, office…"). 문장 첫 글자를 대문자로(캘린더 감사 ai-text-18).
 */
import { describe, it, expect } from 'vitest'
import { stripCrossPair } from '@/app/calendar/crossPair'

describe('stripCrossPair', () => {
  it('capitalizes the EN sentence after the pair head', () => {
    expect(
      stripCrossPair('Direct Officer × Sun — legitimate authority, office, and public standing.')
    ).toBe('Legitimate authority, office, and public standing.')
  })
  it('leaves KO text as is', () => {
    expect(stripCrossPair('정관 × 태양 — 정당한 권위가 한 방향으로 맞물려요.')).toBe(
      '정당한 권위가 한 방향으로 맞물려요.'
    )
  })
})
