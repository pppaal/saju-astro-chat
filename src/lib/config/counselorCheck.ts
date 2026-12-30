// src/lib/config/counselorCheck.ts
//
// 두 상담사의 답을 계산과 맞춰 보는 일(counselor/answerCheck)을 어디까지 하나 — 서버에서만, 요청할 때 읽는다.
//  - 'count'(기본): 답은 그대로 나가고, 다 쓴 뒤 어긋난 말의 수와 종류만 로그에 남긴다.
//  - 'repair': 문장마다 맞춰 본 뒤에 내보낸다. 어긋난 대목은 한 번 고쳐 쓰고, 그래도 틀리면 그 문장을 뺀다.
//  - 'off': 맞춰 보지 않는다.
// COUNSELOR_CHECK 가 정확히 'repair'나 'off'(앞뒤 공백 · 대소문자 무시)일 때만 그 모양이고, 나머지는 모두 'count'.

export type CounselorCheck = 'off' | 'count' | 'repair'

export function counselorCheck(
  env: Record<string, string | undefined> = process.env
): CounselorCheck {
  const value = (env.COUNSELOR_CHECK ?? '').trim().toLowerCase()
  return value === 'off' || value === 'repair' ? value : 'count'
}
