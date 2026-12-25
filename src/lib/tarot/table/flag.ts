// src/lib/tarot/table/flag.ts
//
// 새 타로 테이블(TAROT_TABLE) 스위치. 서버에서만 읽는다 — 읽는 곳은 이 파일 하나.
// 기본은 켜짐. 되돌리는 길: 정확히 'off' · '0' · 'false'(앞뒤 공백 · 대소문자 무시)일 때만 꺼지고,
// 그러면 화면 · 요청 · 프롬프트 · 응답 · 카드 그림이 예전 그대로다. 미리 만들어 두는 페이지
// (/tarot, 카드 페이지, 링크 미리보기 그림)도 읽으므로 값을 바꾸면 다시 배포해야 한다.

import type { CardLook } from '../cardPicture'

const OFF_VALUES = new Set(['off', '0', 'false'])

export function tarotTableEnabled(env: Record<string, string | undefined> = process.env): boolean {
  return !OFF_VALUES.has((env.TAROT_TABLE ?? '').trim().toLowerCase())
}

/** 테이블이 켜져 있으면 사이트의 모든 카드가 테이블과 같은 잉크 카드다. 서버 컴포넌트에서만 부른다. */
export function cardLookNow(): CardLook {
  return tarotTableEnabled() ? 'ink' : 'painted'
}
