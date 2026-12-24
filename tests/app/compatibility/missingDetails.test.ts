/**
 * missingDetailLines — 비운 칸이 결과를 어떻게 바꿨는지 적는 줄(무료 궁합).
 * 문장이 실제 계산 규칙과 같은 조건에서만 나오는지(시각 = birthTimeAnchor, 장소 = placeMask), 한 · 영 짝.
 */
import { describe, it, expect } from 'vitest'
import { missingDetailLines, type FreeCompatDetails } from '@/app/compatibility/free/missingDetails'

const full: FreeCompatDetails = {
  name: '',
  birthTime: '09:30',
  timeUnknown: false,
  gender: 'female',
  city: 'Denver, United States',
  latitude: 39.74,
  longitude: -104.99,
  timeZone: 'America/Denver',
}
const noCity = { city: '', latitude: null, longitude: null, timeZone: null }

describe('missingDetailLines', () => {
  it('다 있으면 줄이 없다 — 자정(00:00)은 실제 시각이다', () => {
    expect(missingDetailLines(full, { ...full, birthTime: '00:00' }, 'en')).toEqual([])
    expect(missingDetailLines(full, full, 'ko')).toEqual([])
  })

  it('두 생일만 넣은 가장 흔한 경우 — 같은 말을 두 번 하지 않는다', () => {
    const bare = { ...full, ...noCity, birthTime: '', gender: '' }
    expect(missingDetailLines(bare, bare, 'en')).toEqual([
      'Both birth times and cities: we used noon in your time zone and left out what needs the exact hour and place, like the rising sign.',
      'Gender, for both people: Saju looks for a partner sign in different places for men and women, so we checked both.',
    ])
    expect(missingDetailLines(bare, bare, 'ko')).toEqual([
      '두 사람의 태어난 시간과 도시: 지금 기기의 시간대에서 정오로 놓고 보고, 상승궁처럼 정확한 시간과 장소가 있어야 하는 부분은 뺐어요.',
      '두 사람의 성별: 사주는 남녀에 따라 짝의 자리를 다르게 봐서, 두 자리를 모두 봤어요.',
    ])
  })

  it('서로 다른 것이 비면 사람마다 한 줄 — 이름이 있으면 이름으로', () => {
    const mia = { ...full, name: 'Mia', birthTime: '', timeUnknown: true }
    const other = { ...full, ...noCity, gender: '' }
    expect(missingDetailLines(mia, other, 'en')).toEqual([
      'Mia’s birth time: we used noon and left out what needs the exact hour, like the rising sign.',
      'Person B’s birth city: we used your time zone and left out what needs the place, like the rising sign.',
      'Person B’s gender: Saju looks for a partner sign in different places for men and women, so we checked both.',
    ])
    expect(missingDetailLines(mia, other, 'ko')[1]).toBe(
      '두 번째 사람의 태어난 도시: 지금 기기의 시간대로 읽고, 상승궁처럼 장소가 있어야 하는 부분은 뺐어요.'
    )
  })

  it('저장된 시간대가 있으면 시간대를 짐작했다고 하지 않는다', () => {
    const saved = { ...full, ...noCity, city: 'Seoul', timeZone: 'Asia/Seoul' }
    const [line] = missingDetailLines(saved, full, 'en')
    expect(line).toBe(
      'Person A’s birth city (not picked from the list): we left out what needs the place, like the rising sign.'
    )
  })

  it('"시간 모름"에 체크했으면 남아 있는 시각이 있어도 빈 것으로 본다', () => {
    const [line] = missingDetailLines({ ...full, timeUnknown: true }, full, 'en')
    expect(line).toContain('Person A’s birth time')
  })
})
