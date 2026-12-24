/**
 * @file Compatibility page helper functions
 * Extracted from page.tsx for modularity
 */

import { getUserTimezone } from '@/lib/saju/timezone'
import type { PersonForm } from './types'

/**
 * Create an empty person form with optional defaults
 */
export const makeEmptyPerson = (defaults?: Partial<PersonForm>): PersonForm => ({
  name: '',
  date: '',
  time: '',
  cityQuery: '',
  lat: null,
  lon: null,
  // 빈 카드 — 보는 사람 기기 tz(실패 시 'UTC'). 도시를 고르면 그 도시 tz 로 바뀐다(G13: 서울 하드코딩 없음).
  timeZone: getUserTimezone(),
  suggestions: [],
  showDropdown: false,
  ...(defaults || {}),
})
