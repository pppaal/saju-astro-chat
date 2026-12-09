// 지장간(地藏干) 접촉 표 — 시기 지지 하나의 지장간이 본명과 닿는 자리를 *판정 없이* 나열한다.
//
// 캘린더 saju-jijanggan 추출기와 상담사 raw 컨텍스트가 이 한 함수를 쓴다. 추출기는 여기에
// 극성·가중치(용신 비교, 화기 게이트, 충 ladder)를 얹고, 상담사는 접촉 사실만 싣는다.
// 순수 표 조회다(새 수학 없음, 시계 없음):
//  - 통근(tonggeun): 지장간 오행 = 본명 일간 오행
//  - 암합(amhap):    지장간 ↔ 본명 천간 천간합(relationTables STEM_COMBINE)
//  - 충(chung):      지장간 ↔ 본명 일지 지장간 천간충(relationTables STEM_CLASH, 엔진 공통 4쌍)
//
// 순서(추출기 출력 순서와 같다): 지장간 층은 JIJANGGAN 표 순(여기 → 중기 → 정기), 층 안에선
// 통근 → 암합(본명 천간 순: 년·월·일·시) → 충(본명 일지 지장간 표 순).
// 출생시각 미상이면 호출자가 시간(時干)을 natal.stems 에서 뺀다(CONVENTIONS §5).

import { JIJANGGAN, STEMS } from './constants'
import { STEM_CLASH, STEM_COMBINE, toPairKeySet } from './relationTables'
import type { FiveElement, PillarKind } from './types'

/** 지장간 층 — constants.JIJANGGAN 의 키. */
export type HiddenStemLayer = '여기' | '중기' | '정기'

/** hiddenStemRelations 가 읽는 본명 — 간지 글자만. */
export interface HiddenStemNatal {
  /** 본명 일간(일주 천간). */
  dayMaster: string
  /** 본명 천간(있는 기둥만, 년 → 월 → 일 → 시). 시간 미상이면 시간을 빼고 넘긴다. */
  stems: ReadonlyArray<{ pos: PillarKind; stem: string }>
  /** 본명 일지 — 충은 일지 지장간과 본다. */
  dayBranch: string
}

interface HiddenStemBase {
  /** 시기 지지. */
  branch: string
  /** 시기 지지의 지장간 층. */
  layer: HiddenStemLayer
  /** 그 층의 천간. */
  stem: string
}

/** 지장간 하나가 본명과 닿는 자리 하나 — 판정 없는 사실. */
export type HiddenStemRelation =
  | (HiddenStemBase & { mode: 'tonggeun' })
  | (HiddenStemBase & {
      mode: 'amhap'
      natalStem: string
      natalPos: PillarKind
      /** 천간합의 合 오행(표 값 — 化 성립 판정은 하지 않는다). */
      transform: FiveElement
    })
  | (HiddenStemBase & {
      mode: 'chung'
      natalDayLayer: HiddenStemLayer
      natalDayStem: string
    })

const STEM_ELEMENT: Record<string, FiveElement> = Object.fromEntries(
  STEMS.map((s) => [s.name, s.element as FiveElement])
)
const COMBINE_OF: Record<string, { pair: string; element: FiveElement }> = Object.fromEntries(
  STEM_COMBINE.flatMap(({ pair: [a, b], element }) => [
    [a, { pair: b, element }],
    [b, { pair: a, element }],
  ])
)
const CLASH_KEYS = toPairKeySet(STEM_CLASH)

/**
 * 시기 지지 branch 의 지장간이 본명과 닿는 자리 전부. 지장간 표에 없는 지지·일간이면 [].
 */
export function hiddenStemRelations(branch: string, natal: HiddenStemNatal): HiddenStemRelation[] {
  const hidden = JIJANGGAN[branch]
  const dayElement = STEM_ELEMENT[natal.dayMaster]
  if (!hidden || !dayElement) return []
  const natalDayHidden = Object.entries(JIJANGGAN[natal.dayBranch] ?? {}) as Array<
    [HiddenStemLayer, string]
  >
  const out: HiddenStemRelation[] = []
  for (const [layer, stem] of Object.entries(hidden) as Array<[HiddenStemLayer, string]>) {
    const element = STEM_ELEMENT[stem]
    if (!element) continue
    if (element === dayElement) out.push({ mode: 'tonggeun', branch, layer, stem })
    const combine = COMBINE_OF[stem]
    if (combine)
      for (const ns of natal.stems)
        if (ns.stem === combine.pair)
          out.push({
            mode: 'amhap',
            branch,
            layer,
            stem,
            natalStem: ns.stem,
            natalPos: ns.pos,
            transform: combine.element,
          })
    for (const [natalDayLayer, natalDayStem] of natalDayHidden)
      if (CLASH_KEYS.has(`${stem}-${natalDayStem}`))
        out.push({ mode: 'chung', branch, layer, stem, natalDayLayer, natalDayStem })
  }
  return out
}
