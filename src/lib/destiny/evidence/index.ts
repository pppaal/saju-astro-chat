/**
 * 근거 구성(COUNSELOR_VARIANT=e0 · e1 · e2)이 원본 표에 더하는 것 — 자료의 범위, 세 체계의 관계 줄, 시기 색인.
 *
 * 코드는 풀이하지 않는다. 줄마다 셋 가운데 무엇인지 표의 머리에서 갈린다: 계산한 사실, 이 서비스가 쓰는 규칙으로 정한
 * 판정, 전통의 뜻(적지 않는다 — 풀이는 상담사의 일이다). 좋고 나쁨도 점수도 없다. 표는 rawTables 의 표와 같은 길로
 * 저장되고 확인된다: 이름과 여는 글은 manifest 의 TITLES 에 있다.
 */
import type { EvidenceLevel } from '@/lib/config/counselorVariant'
import { scopeRows } from '@/lib/destiny/evidence/scope'
import { sajuBirthRelations, sajuTodayRelations } from '@/lib/destiny/evidence/saju'
import { timingRows } from '@/lib/destiny/evidence/timing'
import { westernBirthRelations } from '@/lib/destiny/evidence/western'
import { ziweiBirthRelations, ziweiTodayRelations } from '@/lib/destiny/evidence/ziwei'
import type { RawPerson } from '@/lib/destiny/rawTables/load'
import type { Rows } from '@/lib/destiny/rawTables/person'
import type { SheetLang } from '@/lib/destiny/sheetWords'

const from = (level: EvidenceLevel, raw: Pick<RawPerson, 'evidence'>) =>
  raw.evidence !== undefined && raw.evidence >= level

/** 태어난 순간에서 나오는 관계 — birth 부분의 표 뒤에. */
export const evidenceBirthTables = (raw: RawPerson, lang: SheetLang): Rows[] =>
  from(1, raw)
    ? [
        ...sajuBirthRelations(raw, lang),
        ...westernBirthRelations(raw, lang),
        ...ziweiBirthRelations(raw, lang),
      ]
    : []

/** 오늘에 기대는 것 — today 부분의 표 뒤에. 범위는 늘 맨 끝이다: 위의 표들이 무엇을 싣고 싣지 않는지 말한다. */
export const evidenceTodayTables = (raw: RawPerson, lang: SheetLang): Rows[] =>
  from(0, raw)
    ? [
        ...(from(1, raw)
          ? [...sajuTodayRelations(raw, lang), ...ziweiTodayRelations(raw, lang)]
          : []),
        ...(from(2, raw) ? timingRows(raw, lang) : []),
        ['scope', () => scopeRows(raw, lang)],
      ]
    : []
