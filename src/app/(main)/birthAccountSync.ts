/**
 * 홈의 생일 맞추기 — 로그인한 사람의 계정과 이 기기에 남은 생일 중 무엇을 어디로 옮길지 정한다.
 * 읽고 쓰는 일은 useBirthSync(src/components/home) 가 하고, 여기는 판단만 한다(순수 함수).
 *
 *  - 계정에 생일이 없다 → 손님으로 쓰던 이 기기의 생일을 빠짐없이 옮긴다. 예전엔 좌표와 '시간 모름'을
 *    빠뜨려, 로그인하자마자 달력이 생일을 다시 물었다.
 *  - 계정에 생일이 있다 → 계정이 이긴다. 기기의 생일은(함께 쓰는 폰의 다른 사람일 수 있다) 계정에 쓰지
 *    않는다. 같은 생일일 때만, 계정에 비어 있는 좌표 · 시간대 · 시간 표시를 채운다.
 */
import { resolveBirthTimezoneOnDevice } from '@/lib/datetime/resolveTimezone'
import { getUserTimezone } from '@/lib/saju/timezone'
import { normalizeGender } from '@/lib/utils/gender'
import type { StoredBirthInfo } from './birthInfoStorage'

/** 계정의 생일 — GET · PATCH /api/me/profile 과 같은 이름. */
export interface AccountBirth {
  name?: string | null
  birthDate?: string | null
  birthTime?: string | null
  birthTimeUnknown?: boolean | null
  gender?: string | null
  birthCity?: string | null
  latitude?: number | null
  longitude?: number | null
  tzId?: string | null
}

/** 기기의 생일 → 계정. 달력 주소(buildReportBirthQuery)와 같은 사람이 되게 옮긴다. */
function toAccount(info: StoredBirthInfo): AccountBirth {
  const { latitude, longitude } = info
  const hasCoords = typeof latitude === 'number' && typeof longitude === 'number'
  return {
    birthDate: info.birthDate,
    birthTime: info.birthTime,
    birthTimeUnknown: info.birthTimeUnknown ?? null,
    gender: info.gender,
    birthCity: info.city || null,
    // 도시를 모르면 null 을 보낸다 — 프로필에서 지운 옛 생일의 좌표가 계정에 남아 있을 수 있다.
    latitude: hasCoords ? latitude : null,
    longitude: hasCoords ? longitude : null,
    tzId: info.timeZone || (hasCoords ? null : resolveBirthTimezoneOnDevice({}, getUserTimezone())),
  }
}

/** 같은 생일인가 — 날짜 · 시각(계정의 빈 시각은 '모름') · 성별. 계정에 성별이 비었으면 성별은 보지 않는다. */
export function sameBirth(account: AccountBirth, device: StoredBirthInfo): boolean {
  const gender = normalizeGender(account.gender)
  return (
    account.birthDate === device.birthDate &&
    (account.birthTime || '00:00') === device.birthTime &&
    (!gender || gender === device.gender)
  )
}

/** 기기에 저장할 생일과 계정에 보낼 값. 할 일이 없는 쪽은 null. */
export function planBirthSync(
  account: AccountBirth | null | undefined,
  device: StoredBirthInfo | null
): { device: StoredBirthInfo | null; account: AccountBirth | null } {
  if (!account?.birthDate) return { device: null, account: device && toAccount(device) }

  const gender = normalizeGender(account.gender)
  if (gender !== 'male' && gender !== 'female') return { device: null, account: null }
  const same =
    device && sameBirth(account, device) && (device.city || '') === (account.birthCity || '')
      ? device
      : null

  const gaps: AccountBirth = {}
  if (same && typeof account.latitude !== 'number' && typeof same.latitude === 'number') {
    gaps.latitude = same.latitude
    gaps.longitude = same.longitude
  }
  // 로그인한 채 도시 없이 저장한 생일은 시간대도 비어 있다 — 그대로 두면 다른 폰이 다시 묻는다.
  if (same && !account.tzId && typeof account.latitude !== 'number') {
    const { tzId } = toAccount(same)
    if (tzId) gaps.tzId = tzId
  }
  if (same && account.birthTime && account.birthTimeUnknown == null) {
    if (typeof same.birthTimeUnknown === 'boolean') gaps.birthTimeUnknown = same.birthTimeUnknown
  }
  return {
    device: {
      name: account.name || undefined,
      birthDate: account.birthDate,
      birthTime: account.birthTime || '00:00',
      birthTimeUnknown: account.birthTime
        ? (account.birthTimeUnknown ?? same?.birthTimeUnknown)
        : true,
      gender,
      city: account.birthCity || undefined,
      timeZone: account.tzId || same?.timeZone,
      latitude: account.latitude ?? same?.latitude,
      longitude: account.longitude ?? same?.longitude,
      savedAt: new Date().toISOString(),
    },
    account: Object.keys(gaps).length > 0 ? gaps : null,
  }
}
