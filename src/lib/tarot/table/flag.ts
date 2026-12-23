// src/lib/tarot/table/flag.ts
//
// 새 타로 테이블(TAROT_TABLE) 스위치. 서버에서만 읽는다 — 읽는 곳은 이 파일 하나.
// 기본은 꺼짐: 정확히 'on' · '1' · 'true'(앞뒤 공백 · 대소문자 무시)일 때만 켜진다.
// 꺼져 있으면 화면 · 요청 · 프롬프트 · 응답이 예전 그대로다.

const ON_VALUES = new Set(['on', '1', 'true'])

export function tarotTableEnabled(env: Record<string, string | undefined> = process.env): boolean {
  return ON_VALUES.has((env.TAROT_TABLE ?? '').trim().toLowerCase())
}
