// src/lib/config/counselorForm.ts
//
// 두 상담사(한 사람 · 두 사람)에게 보내는 글의 모양 — 서버에서만, 요청할 때 읽는다.
//  - 'long'(기본): 긴 답을 부탁하는 글(prompts/counselorLong) + 계산 원본 표(destiny/rawTables ·
//    compatibility/coupleRawTables). 사주와 점성술이 다 켜져 있으면 자미두수 표도 함께 싣는다.
//  - 'sheet': 되돌리는 길 하나. 짧은 부탁(prompts/counselorFree)과 자미두수 없는 같은 표, 짧은 답.
//  - 'rules': 더 옛 모양. 긴 규칙(prompts/counselorRules)과 긴 자료 표(destiny/counselorContext).
// COUNSELOR_FORM 이 정확히 'sheet'나 'rules'(앞뒤 공백 · 대소문자 무시)일 때만 그 모양이고, 나머지는 모두 'long'.
// 값(크레딧)은 이 스위치를 따라가지 않는다(config/creditCosts).

export type CounselorForm = 'long' | 'sheet' | 'rules'

export function counselorForm(
  env: Record<string, string | undefined> = process.env
): CounselorForm {
  const value = (env.COUNSELOR_FORM ?? '').trim().toLowerCase()
  return value === 'sheet' || value === 'rules' ? value : 'long'
}

/** 계산 원본 표를 싣는 모양인가 — 긴 답과 짧은 답이 같은 표를 쓴다. */
export const usesSheet = (form: CounselorForm = counselorForm()): boolean => form !== 'rules'
/** 긴 답인가 — 긴 부탁, 자미두수, 때마다 그 안의 날과 달을 다 적은 메모가 함께 간다. */
export const isLong = (form: CounselorForm = counselorForm()): boolean => form === 'long'
