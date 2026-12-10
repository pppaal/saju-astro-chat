// 스토리(9:16) 공유 이미지에 박는 브랜드 — 도메인 + (선택) 인스타 @핸들.
//
// - 도메인: 카드들과 같은 규칙(NEXT_PUBLIC_BASE_URL, 없으면 destinypal.com).
// - @핸들: env SOCIAL_IG_HANDLE. 비어 있거나 형식이 이상하면 아예 안 그린다.
//   클라이언트 번들에서 읽히도록 next.config.ts 의 `env` 로 빌드 때 인라인한다.
//   (값이 바뀌면 재배포해야 반영된다.)

export const STORY_WIDTH = 1080
export const STORY_HEIGHT = 1920

const IG_HANDLE_PATTERN = /^[A-Za-z0-9._]{1,30}$/

/** '@destinypal' / 'destinypal' / 공백 → 'destinypal'. 인스타 핸들 규칙에 안 맞으면 null. */
export function normalizeIgHandle(raw: string | null | undefined): string | null {
  if (typeof raw !== 'string') return null
  const trimmed = raw.trim().replace(/^@+/, '')
  if (!trimmed) return null
  return IG_HANDLE_PATTERN.test(trimmed) ? trimmed : null
}

/** 스토리 이미지 하단에 쓸 핸들(앞에 @ 없이). 설정 안 됐으면 null → 줄 자체를 생략. */
export function storyBrandHandle(): string | null {
  return normalizeIgHandle(process.env.SOCIAL_IG_HANDLE)
}

/** 'https://destinypal.com/' → 'destinypal.com' (카드들과 같은 폴백). */
export function shareBrandDomain(): string {
  return (process.env.NEXT_PUBLIC_BASE_URL || 'https://destinypal.com')
    .replace(/^https?:\/\//, '')
    .replace(/\/$/, '')
}
