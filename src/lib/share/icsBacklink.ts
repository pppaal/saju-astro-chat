/**
 * 달력 파일(.ics) · Google 캘린더 메모의 되돌아오는 링크 — 성장 계획 #2.
 *
 * 저장한 날짜가 막다른 길이 되지 않게, 일정마다 URL: 속성과 설명 끝 한 줄을 단다.
 * - 설명 줄: "Your full month: destinypal.com/calendar?utm_source=ics" (ko 짝 포함).
 * - URL: https://destinypal.com/calendar?utm_source=ics&utm_medium=<파일 종류>
 *   (달력 파일 cal_file · 무료 2027 미리보기 파일 y27_file — 어느 파일에서 왔는지만 구분).
 *
 * 출생 정보는 어떤 경우에도 싣지 않는다 — 링크는 맨 /calendar(생일 입력은 그 페이지에서).
 * 파일은 오래 남으므로 배포 주소(NEXT_PUBLIC_BASE_URL)가 아니라 정식 도메인을 고정해 쓴다.
 * 순수 함수(서버 · 클라이언트 공용).
 */

export const ICS_SITE = 'https://destinypal.com'

/** 사람이 읽는 짧은 주소 — 설명 줄에 그대로 보인다. */
export const ICS_BACKLINK_SHORT = 'destinypal.com/calendar?utm_source=ics'

/** 어느 파일에서 왔나 — utm_medium. */
export type IcsBacklinkFile = 'cal_file' | 'y27_file'

/** URL: 속성 값(절대 주소, 출생 정보 없음). */
export function icsBacklinkUrl(file: IcsBacklinkFile): string {
  return `${ICS_SITE}/calendar?utm_source=ics&utm_medium=${file}`
}

/** 설명 끝 한 줄(ko/en 짝). */
export function icsBacklinkLine(lang: 'ko' | 'en'): string {
  return lang === 'ko'
    ? `이달 전체 보기: ${ICS_BACKLINK_SHORT}`
    : `Your full month: ${ICS_BACKLINK_SHORT}`
}
