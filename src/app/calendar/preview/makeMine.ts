/* /calendar/preview — 내 달력으로 가는 길(성장 계획 #4, 감사 F10).
   예전의 떠 있는 'Make mine, free' 막대는 격자를 가린다는 평이 두 번 나와 걷었다(K1r2r3).
   이제 머리글의 'Make yours >' 링크(data-testid="make-mine")와 'How this calendar works' 접힘 안의
   한 줄이 같은 곳(/calendar)으로 간다 — 처음 온 사람은 예시 달 + 폼, 이 기기에 저장된 생일이 있으면
   바로 내 달력. */

import type { AppLocale } from '@/i18n/localeSwitch'
import { ui } from '@/lib/calendar-engine/plain/plainWords'

export const MAKE_MINE_HREF = '/calendar'

/** 접힘 안 링크 글 — 'Make yours, free' / '내 것 만들기, 무료'. */
export function makeMineLabel(locale: AppLocale): string {
  return ui('makeYoursFree', locale)
}
