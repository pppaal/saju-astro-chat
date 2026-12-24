/**
 * "AI 팀" 화면의 모든 말 — 사장님이 읽는 아주 쉬운 한국어. 순수 함수라 화면과 테스트가 같이 쓴다.
 *
 * 지키는 것: 숫자는 나란히 두고 "몇 명이 떠났다"거나 비율(%)로 말하지 않는다. 읽지 못한 숫자를
 * 0 으로 쓰지 않는다. 확인하지 않은 것이 있으면 "잘 돌아간다"고 쓰지 않는다. 세는 방법이 바뀌면
 * HOW_WE_COUNT 도 같이 고친다 — 다섯 숫자에 다 맞는 말인지 하나씩 본다.
 */

import type { Counting, TeamCount, TeamNumber } from './numbers'
import type { StateReason, TeamCheck, TeamState } from './state'

export const ONLY_LOOKS = '지금은 보기만 해요. 아직 아무것도 바꾸지 않아요.'

export const NUMBER_LABEL: Record<TeamNumber, string> = {
  visitors: '온 사람',
  results: '무료 결과를 본 사람',
  signups: '가입한 사람',
  checkouts: '결제 창을 연 사람',
  buyers: '산 사람',
}

/** 날마다 바뀌는 방문 표시로 센다 — 한 사람이 두 번 들어갈 수 있다. 나머지 셋은 회원으로 센다. */
const CAN_COUNT_TWICE: readonly TeamNumber[] = ['visitors', 'results']

export const NOT_READ = '못 읽었어요'

export function peopleText(
  which: TeamNumber,
  count: TeamCount | null,
  period: keyof TeamCount
): string {
  if (!count) return NOT_READ
  const people = count[period]
  const about = people > 0 && CAN_COUNT_TWICE.includes(which) ? '약 ' : ''
  return `${about}${people.toLocaleString('ko-KR')}명`
}

export const PERIODS: { key: keyof TeamCount; label: string }[] = [
  { key: 'yesterday', label: '어제' },
  { key: 'last7', label: '7일' },
  { key: 'last28', label: '28일' },
]

function dateText(day: string): string {
  const [, month, date] = day.split('-').map(Number)
  return `${month}월 ${date}일`
}

/** `day` 는 어제 날짜 'YYYY-MM-DD'. */
export function periodText(period: keyof TeamCount, day: string): string {
  if (period === 'yesterday') return `어제 하루 (${dateText(day)})`
  return period === 'last7' ? '오늘까지 7일' : '오늘까지 28일'
}

export const SIDE_BY_SIDE = '다섯 숫자는 따로따로 센 거예요. 같은 사람을 이어서 센 게 아니에요.'

/** 언제부터 맞는 숫자인가. 온전한 28일이 쌓이면(시작한 날은 하루가 다 아니다) 더 할 말이 없다. */
export function countingWords(counting: Counting | null): string[] {
  // 가입한 사람과 산 사람은 세는 방법이 바뀌지 않았다.
  const before = '그 전 날은 온 사람, 무료 결과, 결제 창 숫자가 실제와 다를 수 있어요.'
  const wait = '어느 단계가 약한지는 아직 말할 수 없어요. 바르게 센 날이 28일은 쌓여야 해요.'
  if (!counting) return [`세는 방법이 얼마 전에 바뀌었어요. ${before}`, wait]
  if (counting.days > 28) return []
  return [
    `${dateText(counting.since)}부터 새로 세고 있어요. ${before}`,
    `${wait} 오늘이 ${counting.days}일째예요.`,
  ]
}

export const HOW_WE_COUNT: readonly string[] = [
  "'약'은 딱 맞는 수가 아니라는 뜻이에요. 한 사람이 두 번 들어갈 때도 있고, 두 사람이 한 명으로 세어질 때도 있어요.",
  '하루는 한국 시간이에요. 무료 퍼널의 결제창 표는 미국 날짜로 세서 조금 달라요.',
  '온 사람, 무료 결과, 결제 창에는 로봇, 로그인한 관리자, 방문 수에서 뺀 기기가 안 들어가요. 이 규칙이 생기기 전 날에는 로봇과 우리 기기가 조금 섞여 있어요.',
  '가입한 사람과 산 사람에는 관리자가 시험으로 한 것도 들어가요. 탈퇴한 사람은 가입한 사람에서 빠져요.',
  '무료 결과는 캘린더, 2027, 궁합, 통합 리포트, 인생 흐름, 띠 운세, 오늘의 타로예요. 회원이 저장한 생일로 연 인생 흐름은 아직 못 세요.',
  '결제 창과 궁합은 12월 10일부터, 캘린더와 2027은 12월 18일부터 셌어요. 통합 리포트, 인생 흐름, 오늘의 타로는 이 화면이 생긴 날부터 셌어요. 그 전 날은 실제보다 적게 나와요.',
  '산 사람은 크레딧을 받은 날에 들어가요. 나중에 환불한 사람도 들어가 있어요.',
]

export const NOTHING_YET = '아직 센 사람이 없어요.'
export const NOTHING_YET_MORE = '누가 사이트에 들어오면 여기에 보여요.'

const REASON: Record<StateReason, string> = {
  numbers_unread: '숫자를 다 읽지 못했어요.',
  storage_unknown: '저장이 되는지 알 수 없었어요.',
  storage_wrong: '사이트에 저장이 안 돼요.',
  pages_wrong: '안 열리는 화면이 있어요.',
  birthday_wrong: '생일을 넣어도 결과가 안 나와요.',
  credits_wrong: '돈을 냈는데 크레딧을 못 받은 사람이 있어요. 결제 점검·복구에서 봐 주세요.',
  no_result_all_day:
    '어제 사람은 왔는데, 무료 결과를 본 사람이 한 명도 없어요. 캘린더에 생일을 넣고 결과가 나오는지 봐 주세요.',
}

export const CHECK_LABEL: Record<TeamCheck, string> = {
  storage: '저장이 되는지',
  pages: '화면이 열리는지',
  birthday: '생일을 넣으면 결과가 나오는지',
  credits: '돈을 낸 사람이 크레딧을 받았는지',
}

const NOBODY_CAME = '어제는 온 사람이 없어요.'
const LOOK_YOURSELF = '사이트가 열리는지 직접 한번 봐 주세요.'

const QUIET: Record<NonNullable<TeamState['quiet']>, string> = {
  nobody_came: `${NOBODY_CAME} ${LOOK_YOURSELF}`,
  too_few: '어제 무료 결과를 본 사람이 없어요. 온 사람도 적어서 고장인지는 알 수 없어요.',
  new_counts:
    '어제 무료 결과를 본 사람이 없어요. 아직 다 세지 못한 날이라 고장인지는 알 수 없어요. 캘린더에 생일을 넣고 결과가 나오는지 봐 주세요.',
}

export interface StateWords {
  title: string
  lines: string[]
  /** 아직 확인하지 않는 것 — 제목 아래 따로 보여 준다. */
  notChecked: string[]
}

export function stateWords({ state, reasons, notChecked, unsure, quiet }: TeamState): StateWords {
  const why = reasons.map((reason) => REASON[reason])
  const unsureLines = unsure
    .filter((check) => !(check === 'storage' && reasons.includes('storage_unknown')))
    .map((check) => `${CHECK_LABEL[check]}는 이번에 알 수 없었어요.`)
  const open = notChecked.map((check) => CHECK_LABEL[check])

  if (state === 'broken') {
    return { title: '고장이 있어요.', lines: [...why, ...unsureLines], notChecked: open }
  }
  if (state === 'cannot_see') {
    return {
      title: '지금은 알 수 없어요.',
      lines: [
        ...why,
        ...unsureLines,
        '그래서 사이트가 괜찮은지 말할 수 없어요. 잠시 뒤 새로고침을 눌러 주세요.',
      ],
      notChecked: open,
    }
  }
  const quietLines = quiet ? [QUIET[quiet]] : []
  if (open.length === 0 && unsure.length === 0) {
    return { title: '잘 돌아가요.', lines: ['모두 확인했어요.', ...quietLines], notChecked: [] }
  }
  // 아무도 안 온 날은 사이트가 꺼졌을 때와 똑같아 보인다 — "고장 신호는 없어요"라고 하지 않는다.
  if (quiet === 'nobody_came') {
    return {
      title: NOBODY_CAME,
      lines: [
        LOOK_YOURSELF,
        ...unsureLines,
        '정말 손님이 없었는지 고장인지, 이 숫자로는 알 수 없어요.',
      ],
      notChecked: open,
    }
  }
  return {
    title: '고장 신호는 없어요.',
    lines: [
      ...quietLines,
      ...unsureLines,
      open.length > 0
        ? '숫자만 보고 하는 말이에요. 고장이 하나도 없다는 뜻은 아니에요.'
        : '다 확인하지는 못했어요. 고장이 하나도 없다는 뜻은 아니에요.',
    ],
    notChecked: open,
  }
}
