// src/lib/i18n/types.ts
// 새로운 기능 추가 시 여기에 타입 정의

// 확장 번역 타입
export type LocaleExtension = {
  [locale in 'en' | 'ko']: {
    [namespace: string]: Record<string, unknown>
  }
}
