/**
 * 출생시각 미상일 때 사인 하나로 말할 수 없는 행성의 표기 — 브라우저에서도 쓰는 leaf(천체력 없음).
 * 서버 쪽 정본 판정은 destiny/natalSignChange(그날 00:00·23:59 실제 위치)다.
 */
import { SIGN_KO } from './signLabels'

const SIGNS = Object.keys(SIGN_KO)

const signIndex = (lon: number): number => Math.floor((((lon % 360) + 360) % 360) / 30)

/**
 * 정오 차트의 황경·속도만 있을 때, 출생일 하루(±12시간)에 걸친 두 사인. 하루 안에 바뀌지 않으면
 * null. 속도 변화로 생기는 오차는 하루 끝 몇 분이라, 궁합 화면처럼 서버 판정이 없는 곳에서만 쓴다.
 */
export function signsAroundNoon(
  longitude: number | undefined,
  speed: number | undefined
): { from: string; to: string } | null {
  if (typeof longitude !== 'number' || !Number.isFinite(longitude)) return null
  const half = (Number.isFinite(speed) ? (speed as number) : 0) / 2
  const a = signIndex(longitude - half)
  const b = signIndex(longitude + half)
  return a === b ? null : { from: SIGNS[a], to: SIGNS[b] }
}

/** "Aries or Taurus" / "양자리 또는 황소자리" — 시각을 모르면 둘 다 가능하다는 말만 한다. */
export function eitherSign(from: string, to: string, lang: 'ko' | 'en'): string {
  return lang === 'ko' ? `${SIGN_KO[from] ?? from} 또는 ${SIGN_KO[to] ?? to}` : `${from} or ${to}`
}
