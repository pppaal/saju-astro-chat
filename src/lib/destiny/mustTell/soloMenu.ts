/**
 * 한 사람 상담의 재료(menu.ts) — 생활의 어느 부분에 어떤 이야기가 있나. 만 18세 미만이면 사랑과 결혼 대신 친구가 있다.
 */
import { loadTellPerson, sajuYearOf } from '@/lib/destiny/mustTell/facts'
import type { Named } from '@/lib/destiny/mustTell/kind'
import { laterCycles } from '@/lib/destiny/mustTell/longYears'
import { writeMenu, type Menu, type MenuPart } from '@/lib/destiny/mustTell/menu'
import { pointsOf, type Point, type SoloKind } from '@/lib/destiny/mustTell/points'
import type { TopicKey } from '@/lib/destiny/mustTell/text'
import type { SheetOptions, SheetPerson } from '@/lib/destiny/sheetRows'
import type { SheetLang } from '@/lib/destiny/sheetWords'

/** 부분마다 다시 적지 않는다 — 타고난 모습과 지금 10년은 저마다 제 부분이 있다. */
const ELSEWHERE: ReadonlySet<TopicKey> = new Set(['nature', 'inner', 'mind', 'cycle', 'cycles'])
const EVERY_NAME: readonly Named[] = ['siblings']
/** 앞으로의 10년은 이만큼까지 — 인생 전체를 물을 때 읽는다. */
const TEN_YEARS = 9
/** 올해와 내년, 그다음 해. */
const YEARS = [0, 1, 2]

export async function buildSoloMenu(
  person: SheetPerson,
  opts: Pick<SheetOptions, 'now' | 'viewerTimeZone' | 'sources'> & {
    lang: SheetLang
    /** 자미두수 표가 실렸나. */
    ziwei?: boolean
  }
): Promise<Menu> {
  const { lang, ...rest } = opts
  const p = await loadTellPerson(person, { ...rest, long: true })
  const young = !!p.view.who.young
  const first = sajuYearOf(p.view.today)
  const of = (kind: SoloKind, years: readonly number[] = []): Point[] =>
    pointsOf(kind, p, lang, { years, when: true, shop: true, named: EVERY_NAME })
  const only = (kind: SoloKind, ...drop: TopicKey[]): Point[] =>
    of(kind).filter(([key]) => !ELSEWHERE.has(key) && !drop.includes(key))
  const pick = (kind: SoloKind, ...keep: TopicKey[]): Point[] =>
    of(kind).filter(([key]) => keep.includes(key))

  const parts: MenuPart[] = [
    { part: 'self', points: pick('who', 'nature', 'inner', 'mind', 'pull', 'stars', 'changes') },
    ...(young
      ? []
      : ([
          { part: 'love', points: only('love', 'partnerYears'), topic: 'love' },
          { part: 'marriage', points: only('wedding'), topic: 'wedding' },
        ] satisfies MenuPart[])),
    { part: 'work', points: [...only('work'), ...pick('who', 'atWork')], topic: 'work' },
    { part: 'money', points: only('money', 'customers'), topic: 'money' },
    { part: 'study', points: only('study'), topic: 'study' },
    { part: 'health', points: only('health') },
    { part: 'home', points: only('moving'), topic: 'moving' },
    { part: 'family', points: only('family') },
    {
      part: 'friends',
      points: [...pick('who', 'people'), ...(young ? pick('whole', 'friends') : [])],
    },
    {
      part: 'life',
      points: [
        ...pick('whole', 'cycles'),
        laterCycles([p], { most: TEN_YEARS, after: true }, lang),
        ...of(
          'year',
          YEARS.map((n) => first + n)
        ).filter(([key]) => key !== 'nature'),
      ],
      topic: 'general',
    },
  ]
  return writeMenu([p], parts, lang)
}
