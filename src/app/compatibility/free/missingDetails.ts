/**
 * 무료 궁합 — 비운 칸(시각 · 도시 · 성별)이 결과를 어떻게 바꿨는지 사람 말 한 줄씩.
 *
 * 생일 둘이면 결과가 나온다. 나머지가 비면 계산은 이렇게 하고, 아래 문장은 그 규칙을 그대로 옮긴 것이다:
 *  - 시각: 정오로 놓고 시주 · 상승궁 · 하우스를 뺀다(birthTimeAnchor · placeMask).
 *  - 도시: 저장된 시간대가 없으면 보는 사람 기기의 시간대로 시각을 읽고, 상승궁 · 하우스를 뺀다(placeMask).
 *  - 성별: 배우자성은 남녀가 서로 다른 십성을 본다. 모르면 둘 다 센다(spouseStarsFor).
 */
import { isBirthTimeUnknown } from '@/lib/saju/birthTimeAnchor'

type Lang = 'ko' | 'en'

export interface FreeCompatDetails {
  name: string
  birthTime: string
  timeUnknown: boolean
  gender: string
  city: string
  latitude: number | null
  longitude: number | null
  timeZone: string | null
}

/** 도시를 목록에서 골라 좌표가 있는가 — 글자만 적고 고르지 않았으면 없는 것으로 본다. */
export function hasBirthPlace(p: Pick<FreeCompatDetails, 'latitude' | 'longitude'>): boolean {
  return p.latitude != null && p.longitude != null
}

/** 시각 · 장소에서 빈 것. */
interface Gap {
  what: 'time' | 'place' | 'both'
  /** 도시도 저장된 시간대도 없어, 보는 사람 기기의 시간대로 읽었다. */
  deviceZone: boolean
  /** 도시를 적기만 하고 목록에서 고르지 않았다. */
  typedOnly: boolean
}

function gapOf(p: FreeCompatDetails): Gap | null {
  const time = isBirthTimeUnknown(p.birthTime, p.timeUnknown)
  const place = !hasBirthPlace(p)
  if (!time && !place) return null
  return {
    what: time && place ? 'both' : time ? 'time' : 'place',
    deviceZone: place && !p.timeZone,
    typedOnly: place && p.city.trim() !== '',
  }
}

const EN = {
  time: { one: 'birth time', two: 'Both birth times', needs: 'the exact hour' },
  place: { one: 'birth city', two: 'Both birth cities', needs: 'the place' },
  both: {
    one: 'birth time and city',
    two: 'Both birth times and cities',
    needs: 'the exact hour and place',
  },
}
const KO = {
  time: { what: '태어난 시간', needs: '정확한 시간이' },
  place: { what: '태어난 도시', needs: '장소가' },
  both: { what: '태어난 시간과 도시', needs: '정확한 시간과 장소가' },
}

/** who 가 null 이면 두 사람이 똑같이 비었다 — 한 줄로 합친다. */
function gapLine(gap: Gap, who: string | null, lang: Lang): string {
  const noon = gap.what !== 'place'
  if (lang === 'ko') {
    const used = noon
      ? `${gap.deviceZone ? '지금 기기의 시간대에서 ' : ''}정오로 놓고 보고, `
      : gap.deviceZone
        ? '지금 기기의 시간대로 읽고, '
        : ''
    const typed = gap.typedOnly ? '(목록에서 고르지 않음)' : ''
    const { what, needs } = KO[gap.what]
    return `${who ?? '두 사람'}의 ${what}${typed}: ${used}상승궁처럼 ${needs} 있어야 하는 부분은 뺐어요.`
  }
  const used = [noon && 'noon', gap.deviceZone && 'your time zone'].filter(Boolean).join(' in ')
  const typed = gap.typedOnly ? ' (not picked from the list)' : ''
  const { one, two, needs } = EN[gap.what]
  return `${who ? `${who}’s ${one}` : two}${typed}: we ${used ? `used ${used} and ` : ''}left out what needs ${needs}, like the rising sign.`
}

function genderLine(who: string | null, lang: Lang): string {
  return lang === 'ko'
    ? `${who ?? '두 사람'}의 성별: 사주는 남녀에 따라 짝의 자리를 다르게 봐서, 두 자리를 모두 봤어요.`
    : `${who ? `${who}’s gender` : 'Gender, for both people'}: Saju looks for a partner sign in different places for men and women, so we checked both.`
}

/** 결과 위에 적을 줄들. 빈 칸이 없으면 빈 배열. */
export function missingDetailLines(
  a: FreeCompatDetails,
  b: FreeCompatDetails,
  lang: Lang
): string[] {
  const whoA = a.name.trim() || (lang === 'ko' ? '첫 번째 사람' : 'Person A')
  const whoB = b.name.trim() || (lang === 'ko' ? '두 번째 사람' : 'Person B')
  const gapA = gapOf(a)
  const gapB = gapOf(b)
  const lines: string[] = []

  if (gapA && JSON.stringify(gapA) === JSON.stringify(gapB)) lines.push(gapLine(gapA, null, lang))
  else {
    if (gapA) lines.push(gapLine(gapA, whoA, lang))
    if (gapB) lines.push(gapLine(gapB, whoB, lang))
  }

  if (!a.gender && !b.gender) lines.push(genderLine(null, lang))
  else if (!a.gender) lines.push(genderLine(whoA, lang))
  else if (!b.gender) lines.push(genderLine(whoB, lang))
  return lines
}
