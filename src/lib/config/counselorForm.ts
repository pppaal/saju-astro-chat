// src/lib/config/counselorForm.ts
//
// 두 상담사(한 사람 · 두 사람)에게 보내는 글의 모양 — 서버에서만, 요청할 때 읽는다.
//  - 'sheet'(기본): 짧은 부탁(prompts/counselorFree) + 짧은 사실표(destiny/counselorSheet ·
//    compatibility/coupleSheet). 자리 · 날짜 · 돕는 것과 부담 · 고른 때는 코드가, 그 사람에게 무슨 뜻인지는 AI 가 읽는다.
//  - 'rules': 되돌리는 길. 긴 규칙(prompts/counselorRules)과 긴 자료 표(destiny/counselorContext).
// COUNSELOR_FORM 이 정확히 'rules'(앞뒤 공백 · 대소문자 무시)일 때만 옛 모양이고, 나머지는 모두 'sheet'.

export type CounselorForm = 'sheet' | 'rules'

export function counselorForm(
  env: Record<string, string | undefined> = process.env
): CounselorForm {
  return (env.COUNSELOR_FORM ?? '').trim().toLowerCase() === 'rules' ? 'rules' : 'sheet'
}
