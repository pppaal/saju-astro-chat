/**
 * src/i18n/localeSwitch.ts — 영어 전용 스위치(owner decision 20)의 순수 정책.
 *
 * - 기본값: KO_ENABLED=false → 서빙 로케일은 'en' 하나, enabledLocale 은 무엇이 와도 'en'.
 * - createLocalePolicy(true) 는 예전 동작(ko/en 통과, 그 외는 호출부 fallback)을 그대로 돌려준다 —
 *   스위치 하나로 한국어가 돌아오는지(가역성)를 여기서 잠근다.
 */

import { describe, it, expect } from 'vitest'
import {
  KO_ENABLED,
  ENABLED_LOCALES,
  DEFAULT_LOCALE,
  isLocaleEnabled,
  enabledLocale,
  createLocalePolicy,
} from '@/i18n/localeSwitch'

describe('localeSwitch — shipped default (EN-only)', () => {
  it('KO_ENABLED is false and only en is served', () => {
    expect(KO_ENABLED).toBe(false)
    expect(ENABLED_LOCALES).toEqual(['en'])
    expect(DEFAULT_LOCALE).toBe('en')
  })

  it('isLocaleEnabled accepts exactly en', () => {
    expect(isLocaleEnabled('en')).toBe(true)
    for (const raw of ['ko', 'ko-KR', 'en-US', 'EN', '', null, undefined, 1, {}]) {
      expect(isLocaleEnabled(raw)).toBe(false)
    }
  })

  it('enabledLocale maps every input — including the legacy ko fallback — to en', () => {
    for (const raw of ['ko', 'en', 'ko-KR', 'ja', '', null, undefined, 42, { lang: 'ko' }]) {
      expect(enabledLocale(raw)).toBe('en')
      expect(enabledLocale(raw, 'ko')).toBe('en')
      expect(enabledLocale(raw, 'en')).toBe('en')
    }
  })
})

describe('localeSwitch — KO re-enabled policy (reversibility)', () => {
  const on = createLocalePolicy(true)

  it('serves en and ko', () => {
    expect(on.KO_ENABLED).toBe(true)
    expect(on.ENABLED_LOCALES).toEqual(['en', 'ko'])
    expect(on.isLocaleEnabled('ko')).toBe(true)
    expect(on.isLocaleEnabled('en')).toBe(true)
    expect(on.isLocaleEnabled('ko-KR')).toBe(false)
  })

  it('passes en/ko through and uses the caller fallback for anything else', () => {
    expect(on.enabledLocale('ko')).toBe('ko')
    expect(on.enabledLocale('en', 'ko')).toBe('en')
    expect(on.enabledLocale(undefined)).toBe('en')
    expect(on.enabledLocale(undefined, 'ko')).toBe('ko')
    expect(on.enabledLocale('ja', 'ko')).toBe('ko')
  })

  it('the off policy equals the module default', () => {
    const off = createLocalePolicy(false)
    expect(off.KO_ENABLED).toBe(KO_ENABLED)
    expect(off.ENABLED_LOCALES).toEqual(ENABLED_LOCALES)
    expect(off.enabledLocale('ko', 'ko')).toBe('en')
  })
})
