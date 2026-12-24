/**
 * 사이트가 지금 어떤가 — 셋 중 하나. 순수 함수(시계·DB·네트워크 없음).
 *
 *   cannot_see  볼 수 없다. 숫자나 저장소를 읽지 못해서 좋다고도 나쁘다고도 말할 수 없다.
 *   broken      고장이다. 기계로 확인한 것만 — 방문 비율이 이상하다는 이유로는 절대 고장이라 하지 않는다.
 *   working     고장을 찾지 못했다. 확인하지 않은 것이 있으면 notChecked 에 남아서, 화면이
 *               "잘 돌아간다"고 장담하지 못하게 한다.
 *
 * 고장이 확인됐으면 다른 것을 못 봤어도 고장이다. 손님이 적다, 며칠째 안 팔렸다 같은 것은 상태가
 * 아니라 한 문장이다.
 */

import type { TeamNumbers } from './numbers'

/** 기계가 하는 확인. 아직 만들지 않은 것은 'not_checked' 로 넣는다. */
export const TEAM_CHECKS = ['storage', 'pages', 'birthday', 'credits'] as const
export type TeamCheck = (typeof TEAM_CHECKS)[number]

/**
 * not_checked  아직 확인하지 않는다(만들기 전이거나 이번에 안 돌았다)
 * unknown      해 봤는데 알 수 없다(예: 문지기가 막아서 403)
 * wrong_once   한 번 틀렸다 — 다시 봐야 안다. 아직 고장이 아니다
 * wrong        틀렸다(화면은 두 번 이어서 틀렸을 때만)
 */
export type CheckResult = 'not_checked' | 'unknown' | 'ok' | 'wrong_once' | 'wrong'

/** 결과를 본 사람이 0 이어도, 온 사람이 이보다 적으면 우연일 수 있어 고장이라 하지 않는다. */
export const MIN_VISITORS_FOR_NO_RESULT = 20

export interface StateInput {
  /** 다섯 숫자 — 끝난 하루(어제)로 판단한다. null 이 하나라도 있으면 다 읽지 못한 것이다. */
  numbers: TeamNumbers
  checks: Record<TeamCheck, CheckResult>
}

export type StateReason =
  /** 숫자를 다 읽지 못했다. */
  | 'numbers_unread'
  /** 저장되는지 알 수 없었다. */
  | 'storage_unknown'
  /** 시험 저장이 안 됐다. */
  | 'storage_wrong'
  /** 화면이 두 번 이어서 이상했다. */
  | 'pages_wrong'
  /** 지어낸 생일로 결과가 안 열렸다. */
  | 'birthday_wrong'
  /** 돈을 냈는데 크레딧을 못 받은 사람이 있다. */
  | 'credits_wrong'
  /** 하루 종일 사람은 왔는데 결과를 본 사람이 없다. */
  | 'no_result_all_day'

export interface TeamState {
  state: 'cannot_see' | 'broken' | 'working'
  /** 왜 — working 이면 비어 있다. */
  reasons: StateReason[]
  /** 아직 확인하지 않은 것. 하나라도 있으면 "잘 돌아간다"고 말하면 안 된다. */
  notChecked: TeamCheck[]
  /** 확인했지만 모르거나 한 번만 틀린 것. */
  unsure: TeamCheck[]
  /**
   * 어제가 조용해서 숫자로는 알 수 없는 것 — nobody_came: 아무도 안 왔다, too_few: 결과를 본 사람이
   * 없지만 온 사람도 적었다. 상태를 바꾸지 않는다.
   */
  quiet: 'nobody_came' | 'too_few' | null
}

/** /api/admin/team 의 답. */
export interface TeamData {
  /** 어제 날짜(한국시간) 'YYYY-MM-DD'. */
  day: string
  numbers: TeamNumbers
  state: TeamState
}

export function teamState({ numbers, checks }: StateInput): TeamState {
  const which = (...results: CheckResult[]) =>
    TEAM_CHECKS.filter((check) => results.includes(checks[check]))

  const came = numbers.visitors?.yesterday ?? null
  const nobodySawResult = came !== null && came > 0 && numbers.results?.yesterday === 0

  const broken: StateReason[] = which('wrong').map((check) => `${check}_wrong` as const)
  if (nobodySawResult && came >= MIN_VISITORS_FOR_NO_RESULT) broken.push('no_result_all_day')

  const blind: StateReason[] = []
  if (Object.values(numbers).includes(null)) blind.push('numbers_unread')
  if (checks.storage === 'unknown') blind.push('storage_unknown')

  return {
    state: broken.length > 0 ? 'broken' : blind.length > 0 ? 'cannot_see' : 'working',
    reasons: [...broken, ...blind],
    notChecked: which('not_checked'),
    unsure: which('unknown', 'wrong_once'),
    quiet:
      came === 0
        ? 'nobody_came'
        : nobodySawResult && came < MIN_VISITORS_FOR_NO_RESULT
          ? 'too_few'
          : null,
  }
}
