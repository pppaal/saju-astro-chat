/** Fixed ko/en/hanja labels for reasons, directions, kinds and notices. */
import { label } from './named'
import type { ZiweiLabel, ZiweiNotice } from '../types'

export const GENDERS = Object.freeze({
  male: label('male', '男', '남', 'Male'),
  female: label('female', '女', '여', 'Female'),
})
export const DIRECTIONS = Object.freeze({
  forward: label('forward', '順行', '순행', 'Forward'),
  backward: label('backward', '逆行', '역행', 'Backward'),
})
export const FLIGHT_KINDS = Object.freeze({
  self: label('self', '離心自化', '이심자화', 'Transforms in its own palace'),
  opposite: label('opposite', '向心自化', '향심자화', 'Sent from the opposite palace'),
  other: label('other', '飛入', '비입', 'Flies to another palace'),
})

export const GENDER_UNSPECIFIED = label(
  'gender-unspecified',
  '性別未詳',
  '성별을 입력하지 않아 순행인지 역행인지 정할 수 없습니다.',
  'No gender was given, so the direction cannot be settled.'
)
export const BIRTH_TIME_UNKNOWN = label(
  'birth-time-unknown',
  '時辰未詳',
  '태어난 시(時)가 명궁을 정합니다. 시를 모르면 명반을 세울 수 없습니다.',
  'The birth hour sets the life palace. Without it there is no chart.'
)

const NOTICES = {
  trueSolar: label(
    'true-solar-time-differs',
    '眞太陽時',
    '진태양시로 보면 태어난 시나 날이 달라집니다. 이 결과는 평균태양시 기준입니다.',
    'True solar time would change the birth hour or day. This result uses mean solar time.'
  ),
  zoneReplaced: label(
    'time-zone-replaced',
    '時區代替',
    '시간대를 읽을 수 없어 사주와 같이 서울 시간대로 계산했습니다.',
    'The time zone could not be read. Seoul time was used instead, as in saju.'
  ),
  longitudeReplaced: label(
    'longitude-replaced',
    '經度代替',
    '경도가 시간대와 맞지 않아 쓰지 않았습니다. 시간대의 기준 경도로 계산했습니다.',
    'The longitude does not fit the time zone. The reference longitude of the zone was used.'
  ),
  calendars: label(
    'lunar-calendars-differ',
    '韓中陰曆差',
    '한국 음력과 중국 음력이 서로 다른 날입니다. 다른 달력으로 보면 별의 자리가 달라질 수 있습니다.',
    'The Korean and Chinese lunar dates differ on this day. The other calendar can move the stars.'
  ),
  leapBirth: label(
    'leap-month-birth',
    '閏月生',
    '윤달에 태어났습니다. 어느 달로 셀지는 유파마다 다릅니다.',
    'Born in a leap month. Schools differ on which month it counts as.'
  ),
  dayMoved: label(
    'chart-day-moved',
    '換日',
    '달력 날짜와 다른 날로 셉니다. 하루는 해 기준 23시에 바뀝니다.',
    'Counted on a different day from the calendar date. The day turns at 23:00 by the sun.'
  ),
  dayMovedMidnight: label(
    'chart-day-moved-midnight',
    '換日',
    '달력 날짜와 다른 날로 셉니다. 고른 방식에서는 하루가 해 기준 자정에 바뀝니다.',
    'Counted on a different day from the calendar date. With this option the day turns at midnight by the sun.'
  ),
  dayMovedClock: label(
    'chart-day-moved-clock',
    '換日',
    '달력 날짜와 다른 날로 셉니다. 고른 방식에서는 하루가 시계로 23시에 바뀝니다.',
    'Counted on a different day from the calendar date. With this option the day turns at 23:00 on the clock.'
  ),
  sajuYear: label(
    'saju-year-differs',
    '年界',
    '음력 설과 입춘 사이에 태어나, 사주의 태어난 해와 다릅니다.',
    'Born between lunar new year and Ipchun, so the birth year differs from the saju one.'
  ),
  clockSkipped: label(
    'clock-time-skipped',
    '時刻缺',
    '시계를 앞당긴 때라 이 시각은 없었습니다. 바뀌기 전 시계로 읽었습니다.',
    'The clocks jumped over this time. It was read on the clock before the change.'
  ),
  clockRepeated: label(
    'clock-time-repeated',
    '時刻重',
    '시계를 되돌린 때라 이 시각이 두 번 있었습니다. 첫 번째로 읽었습니다.',
    'The clocks showed this time twice. The first one was used.'
  ),
  injuryEnvoy: label(
    'injury-envoy-withheld',
    '天傷天使',
    '고른 유파에서는 천상·천사 자리가 성별에 따라 달라, 성별이 없어 뺐습니다.',
    'In the chosen school two stars depend on gender. None was given, so they are left out.'
  ),
  leapTarget: label(
    'leap-month-target',
    '閏月流運',
    '윤달의 달·날·시 운은 자료마다 세는 법이 다릅니다. 신뢰도가 낮습니다.',
    'Sources count months, days and hours inside a leap month differently. Low confidence.'
  ),
} as const

export function notice(key: keyof typeof NOTICES, facts: ZiweiNotice['facts'] = {}): ZiweiNotice {
  const text: ZiweiLabel = NOTICES[key]
  return { ...text, facts }
}
