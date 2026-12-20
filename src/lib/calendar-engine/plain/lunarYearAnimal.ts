/**
 * 설(음력 1월 1일) 기준 띠 — 화면 풀이(plainGloss)의 띠 이름 가드.
 *
 * 사주의 해(年柱)는 입춘(2월 4일께)에 바뀌고, 사람들이 아는 '띠'는 설에 바뀐다. 두 날 사이에
 * 태어난 사람은 사주 해 동물과 설 기준 띠가 다르다(1996-02-10: 입춘 뒤 → 사주 쥐, 설 2월 19일 전 →
 * 띠 돼지). 그래서 화면이 사주 해 동물을 'your zodiac animal (X)' 라고 부르는 것은 둘이 같을 때만
 * — 다르면 'your birth-year animal (X)' (plainGloss).
 *
 * 서버 전용(korean-lunar-calendar 표). 판정에 쓰지 않는다 — 말 고르기만.
 */
import { lunarToSolar } from '@/lib/saju/lunarDate'

/** 子(Rat) 부터 — dayCrossWords ANIMAL 의 EN 이름과 같다. */
const ANIMALS_EN = [
  'Rat',
  'Ox',
  'Tiger',
  'Rabbit',
  'Dragon',
  'Snake',
  'Horse',
  'Goat',
  'Monkey',
  'Rooster',
  'Dog',
  'Pig',
] as const

/** 그 해 동물(EN) — 서기 4년이 쥐(子)해. */
export function animalOfYear(year: number): string {
  return ANIMALS_EN[(((year - 4) % 12) + 12) % 12]
}

/**
 * 양력 생일 'YYYY-MM-DD' → 설 기준 띠(EN). 설 날짜를 표에서 못 찾으면(범위 밖 · 잘못된 날짜) null —
 * 그러면 화면은 늘 'birth-year animal' 로 쓴다(안전한 쪽).
 */
export function lunarYearAnimal(birthDate: string): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(birthDate ?? '').trim())
  if (!m) return null
  const y = Number(m[1])
  const lny = lunarToSolar(y, 1, 1)
  if (!lny.ok) return null
  const s = lny.solar
  const lnyIso = `${s.year}-${String(s.month).padStart(2, '0')}-${String(s.day).padStart(2, '0')}`
  return animalOfYear(birthDate.trim() >= lnyIso ? y : y - 1)
}
