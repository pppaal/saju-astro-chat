// src/lib/config/counselorMemory.ts
//
// 새 상담의 첫 물음에, 같은 사람의 일로 전에 쓴 말을 함께 싣나(counselor/talkMemory) — 서버에서만, 요청할 때 읽는다.
// COUNSELOR_MEMORY 가 정확히 'on'(앞뒤 공백 · 대소문자 무시)일 때만 켜진다. 개인정보 안내가 먼저 이 사실을 말해야 한다.

export const counselorMemory = (env: Record<string, string | undefined> = process.env): boolean =>
  (env.COUNSELOR_MEMORY ?? '').trim().toLowerCase() === 'on'
