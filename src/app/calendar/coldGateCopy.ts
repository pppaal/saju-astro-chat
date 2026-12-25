/* ============================================================
   처음 온 /calendar(출생 정보 없음) 문구 — 성장 계획 #4 "달력을 먼저 보여 주고 묻는다".
   ───────────────────────────────────────────────────────────
   ko/en 짝(영어 전용 출시 중에도 KO 를 지운다고 짝을 버리지 않는다 — enabledLocale 이 고른다).
   주장은 코드로 확인한 것만:
    - 'Free, no sign-in' — 손님 경로(resolveBirthGuard 'guest' → 출생 쿼리)는 로그인 · 크레딧이 없다.
    - 'Kept on this device, not in an account' — 이 폼은 signedIn={false} 로만 뜬다(BirthGate):
      저장은 이 기기(localStorage)에만, 계정 프로필 PATCH 를 부르지 않는다(BirthInfoModal accountApis).
    - 성별 — 사주에서 10년 대운이 앞으로 · 뒤로 흐르는 방향을 정한다(남 · 여 × 연간 음양).
   돈 · 건강 약속 없음, 낚는 말 없음.
   ============================================================ */

import type { BirthGateFormCopy } from '@/components/birth/BirthGate'

type Lang = 'ko' | 'en'

export interface ColdCalendarCopy {
  /** 약속 한 줄(페이지 제목). */
  title: string
  /** 제목 아래: 이 달력이 무엇이고 무엇으로 보는지, 그리고 무료 · 로그인 없음. */
  subtitle: string
  /** 폼 카드 문구 · 칸 손질. */
  form: Required<BirthGateFormCopy>
}

export function coldCalendarCopy(lang: Lang): ColdCalendarCopy {
  if (lang === 'ko') {
    return {
      title: '이번 달 좋은 날과 쉬어 갈 날, 날마다 그 이유까지.',
      subtitle:
        '생년월일로 보는 운세 달력이에요. 한국 사주와 서양 점성술로 봐요. 무료, 로그인 없이.',
      form: {
        title: '내 출생 정보',
        subtitle: '계정이 아니라 이 기기에 저장돼요.',
        submitLabel: '내 달력 보기',
        jumpLabel: '내 달력 보기',
        nameLast: true,
        cityPlaceholder: '예: 서울',
        genderNote: '사주에서 10년 대운이 흐르는 방향을 정하는 데 써요.',
      },
    }
  }
  return {
    title: 'Your good and take-it-easy days this month, with the reason for each.',
    subtitle:
      'A destiny calendar from your birth date, by Korean saju and Western astrology. Free, no sign-in.',
    form: {
      title: 'Your birth details',
      subtitle: 'Kept on this device, not in an account.',
      submitLabel: 'See my calendar',
      jumpLabel: 'See my calendar',
      nameLast: true,
      cityPlaceholder: 'e.g. Austin, Texas',
      genderNote: 'Why we ask: saju uses it to set the direction of your 10-year cycles.',
    },
  }
}

/** 처음 온 /calendar 의 취소 · 'See an example first' 가 가는 곳 — 예시 달력 전체. */
export const COLD_CALENDAR_EXAMPLE_HREF = '/calendar/preview'

/** 예시 달(폼 위 카드) 문구. forWho — 이유 한 줄('Your saju brings up…') 앞에 붙여, 제목 'Your good
 *  … days' 바로 아래에서 '내 이야기인가?'로 읽히지 않게 한다. */
export function samplePeekCopy(lang: Lang) {
  return lang === 'ko'
    ? { badge: '예시', seeExample: '예시부터 보기', forWho: '이 사람의 경우:' }
    : { badge: 'Example', seeExample: 'See an example first', forWho: 'For this person:' }
}

/** 예시 달 격자의 읽기 라벨(화면 낭독기) — 'December 2026: 11 good days, 8 take-it-easy days'. */
export function samplePeekGridLabel(
  name: string,
  year: number,
  good: number,
  easy: number,
  lang: Lang
): string {
  return lang === 'ko'
    ? `${year}년 ${name}: 좋은 날 ${good}일, 쉬어 갈 날 ${easy}일`
    : `${name} ${year}: ${good} good day${good === 1 ? '' : 's'}, ${easy} take-it-easy day${easy === 1 ? '' : 's'}`
}
