/**
 * 출생 정보 문구 — v9 출생 시트(BirthInfoModal)와 공용 입력칸(BirthInfoFields)이 함께 쓴다
 * (S3, 브리프 §3.4 · 시안 Birth9).
 *
 * - 모든 문구는 ko/en 한 쌍(Bi). 영어 쪽에 한글을 넣지 않는다.
 * - FIELDS 는 BirthInfoFields 의 칸 문구다 — 프로필 · 지인 · 궁합 폼도 같은 칸을 쓰므로 예전 글자를
 *   그대로 옮겼다(시간 모름 라벨 · 도움말은 S0b 문구). 시트 모양(sheet)에서만 보이는 문구(성별 ·
 *   도시 도움말, 'Missing' · 'Optional' · 'Hour not read' 표지)도 여기 둔다.
 * - 시간 모름 = birthTime null + birthTimeUnknown true 로 저장하고 엔진은 연 · 월 · 일 세 기둥만 읽는다
 *   (결정 9, placeMask 가 상승궁 · MC · 하우스를 뺀다). 문구가 그 계산과 어긋나면 안 된다.
 *
 * 새 ko 문구는 구현자 초안이다(결정 6) — PR 본문에 원어민 검토용으로 적는다.
 */

import { pick, type Bi, type Lang } from '@/lib/i18n/bi'

export type { Bi, Lang }
export { pick }

/** 공용 입력칸(BirthInfoFields). */
export const FIELDS = {
  birthDate: { ko: '생년월일', en: 'Birth date' },
  /** 날짜 고르기 세 칸의 이름 · 첫 줄(콤보박스 이름 'Year/Month/Day' 를 지킨다 — e2e). */
  year: { ko: '년', en: 'Year' },
  month: { ko: '월', en: 'Month' },
  day: { ko: '일', en: 'Day' },
  birthTime: { ko: '출생 시간', en: 'Birth time' },
  timeUnknown: { ko: '출생 시간을 몰라요', en: "I don't know my birth time" },
  timeUnknownHelp: {
    ko: '연·월·일 세 기둥만 읽어요. 시주, 상승궁, 하우스는 읽지 않아요.',
    en: "We'll read your year, month and day pillars only. No hour pillar, rising sign or houses.",
  },
  /** 시간 모름일 때 출생 시간 라벨 옆 mono 표지(장식 — 도움말이 같은 말을 읽힌다). */
  hourNotRead: { ko: '시주 안 읽음', en: 'Hour not read' },
  gender: { ko: '성별', en: 'Gender' },
  genderSelect: { ko: '선택', en: 'Select' },
  male: { ko: '남성', en: 'Male' },
  female: { ko: '여성', en: 'Female' },
  /** 성별이 무엇을 바꾸는지 — 대운의 순행 · 역행(엔진 그대로). */
  genderHelp: {
    ko: '대운(10년 주기)이 흐르는 방향을 정해요.',
    en: 'Sets the direction of your 10-year cycles.',
  },
  birthCityOptional: { ko: '출생 도시 (선택)', en: 'Birth city (optional)' },
  birthCity: { ko: '출생 도시', en: 'Birth city' },
  optional: { ko: '선택', en: 'Optional' },
  cityPlaceholder: { ko: '예: 서울', en: 'e.g. Seoul' },
  cityHelp: {
    ko: '목록에서 도시를 골라야 시간대를 바르게 잡아요.',
    en: 'Pick your city from the list so we use the right time zone.',
  },
  cityUnknown: { ko: '출생 도시 모름', en: "I don't know the birth city" },
  cityUnknownNote: {
    ko: '출생 도시 없이 읽어요 — 상승궁과 하우스는 빼고 봐요.',
    en: 'We will read without a birth city — the Ascendant and houses are left out.',
  },
  cityPickWarning: {
    ko: '목록에서 도시를 선택해 주세요 — 시간대를 정확히 잡아야 사주가 정확해요.',
    en: 'Please pick a city from the list — accurate saju needs the right timezone.',
  },
  /** 빠진 칸 mono 표지 — 먹 테, 빨강 아님. */
  missing: { ko: '빠짐', en: 'Missing' },
} as const satisfies Record<string, Bi>

/** 빠진 칸 키 — 시트의 'Still needed' 단추와 칸 표지가 같은 키를 쓴다. */
export type BirthFieldKey = 'date' | 'time' | 'gender' | 'city'

/** v9 출생 시트(BirthInfoModal). */
export const SHEET = {
  /** 머리 줄 mono 눈썹 · 오른쪽 범위. */
  eyebrow: { ko: '출생 정보', en: 'Birth details' },
  eyebrowEnd: { ko: '모든 풀이에 써요', en: 'used for every reading' },
  /** '다른 사람으로 보기'(persist=false) — 내 프로필에 저장하지 않는다. */
  eyebrowEndTemp: { ko: '저장하지 않아요', en: 'not saved' },
  title: { ko: '내 출생 정보', en: 'Your birth details' },
  sub: {
    ko: '생년월일 · 시간 · 도시가 사주 기둥과 차트를 정해요. 같은 정보면 언제나 같은 풀이예요.',
    en: 'Date, time and city set your pillars and chart. Same details, same reading, every time.',
  },
  subTemp: {
    ko: '내 프로필에는 저장하지 않아요. 생년월일 · 시간 · 도시가 이 사람의 기둥과 차트를 정해요.',
    en: "We won't save these to your profile. Date, time and city set this person's pillars and chart.",
  },
  /** 기둥 자리 그림(계산 없음)의 이름 — 시간 모름이면 시주 칸이 점선으로 바뀐다. */
  slotsLabel: {
    ko: '기둥 자리: 연, 월, 일, 시.',
    en: 'Pillar slots: year, month, day and hour.',
  },
  slotsLabelNoHour: {
    ko: '기둥 자리: 연, 월, 일. 시주는 읽지 않아요.',
    en: 'Pillar slots: year, month and day. Hour not read.',
  },
  slotYear: { ko: '연', en: 'Year' },
  slotMonth: { ko: '월', en: 'Month' },
  slotDay: { ko: '일', en: 'Day' },
  slotHour: { ko: '시', en: 'Hour' },
  notRead: { ko: '안 읽음', en: 'not read' },
  /** 저장된 정보(내 정보 + 지인) 고르기 — 네이티브 select. */
  load: { ko: '저장된 정보 쓰기', en: 'Use saved details' },
  loadPlaceholder: { ko: '고르기', en: 'Choose' },
  me: { ko: '내 정보', en: 'My details' },
  name: { ko: '이름', en: 'Name' },
  namePlaceholder: { ko: '어떻게 불러 드릴까요?', en: 'What should we call you?' },
  /** 저장을 눌렀는데 빈 칸 — 알림 줄 'Still needed: …', 항목마다 그 칸으로 가는 단추. */
  stillNeeded: { ko: '아직 필요해요:', en: 'Still needed:' },
  cancel: { ko: '취소', en: 'Cancel' },
  save: { ko: '저장하고 시작', en: 'Save & start' },
  delete: { ko: '저장된 정보 삭제', en: 'Delete saved details' },
  deleteConfirm: {
    ko: '저장된 출생 정보를 삭제할까요? 다음 상담을 시작할 때 다시 입력해야 해요.',
    en: 'Delete your saved birth details? You will need to enter them again next time.',
  },
} as const satisfies Record<string, Bi>

/** 'Still needed' 항목 이름 — 문장 안에 들어가 소문자로 시작한다(en). */
export const MISSING_ITEMS = {
  date: { ko: '생년월일', en: 'birth date' },
  time: { ko: '출생 시간', en: 'birth time' },
  gender: { ko: '성별', en: 'gender' },
  city: { ko: '목록에서 고른 도시', en: 'a city from the list' },
} as const satisfies Record<BirthFieldKey, Bi>
