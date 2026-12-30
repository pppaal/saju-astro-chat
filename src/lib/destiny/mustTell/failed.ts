/** 메모를 못 만들었을 때 기록에 남기는 말 — 오류의 글에는 생일이 들 수 있어 종류와 자리만. */
export const failedAt = (err: unknown): string =>
  err instanceof Error ? `${err.name} ${err.stack?.match(/\bat\s.+/)?.[0] ?? ''}`.trim() : 'unknown'
