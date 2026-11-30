/**
 * BirthInfoFields 의 v9 `classes` 묶음 — v9Fields.module.css 의 클래스를 BirthFieldsClasses 키에
 * 맞춰 둔다(S1b). v9 출생 시트(S3) · 궁합 폼(S8a)은 `classes={V9_BIRTH_FIELD_CLASSES}` 하나만 넘긴다 —
 * 특히 checkboxLabel 을 빠뜨리면 '출생 시간을 몰라요' 가 어두운 기본 톤(흰 카드 위 거의 흰 글자)으로
 * 돌아간다(브리프 §3.4).
 *
 * 입력칸 바깥 표지(잘못된 칸 'MISSING')는 BirthInfoFields 키에 없어서 V9_FIELD_EXTRA 로 따로 준다.
 * 토큰을 쓰므로 V9Root · V9Scope 안에서 그린다.
 */

import type { BirthFieldsClasses } from '@/components/birth/BirthInfoFields'
import f from './v9Fields.module.css'

export const V9_BIRTH_FIELD_CLASSES: Required<BirthFieldsClasses> = {
  field: f.field,
  label: f.label,
  input: f.input,
  row: f.row,
  checkboxLabel: f.checkboxLabel,
  checkbox: f.checkbox,
  helper: f.helper,
  suggestionList: f.cityList,
  suggestionItem: f.cityItem,
}

/** BirthInfoFields 키 밖의 v9 입력 표지 — 명시적 select · 'MISSING' 표지. */
export const V9_FIELD_EXTRA = {
  select: f.select,
  error: f.error,
} as const
