/**
 * sajuSynastryFormatter — 두 사람의 4기둥 cross(일간·천간합/충·지지 합/충/형/해/파·
 * 배우자성·오행 균형) 포매터 + 구조화 팩트.
 *
 * Pure (deps: hyeong/pillarLookup/shinsal/ganjiKo, all pure). The file sat at
 * ~22% line coverage; these tests pin computeSajuSynastryFacts' structured
 * output against doctrine and exercise formatSajuSynastry's guards + sections.
 *
 * 오행 매핑(검증 기준): 甲乙=목 丙丁=화 戊己=토 庚辛=금 壬癸=수.
 * 극(EL_CONTROLS): 목→토 토→수 수→화 화→금 금→목.
 */
import {
  formatSajuSynastry,
  computeSajuSynastryFacts,
  stripAux,
  type SajuPillarInput,
} from '@/lib/compatibility/sajuSynastryFormatter'
import type { YongsinResult } from '@/lib/saju/yongsin'
import { DOHWA_BY_DAY_BRANCH } from '@/lib/saju/shinsal'

const P = (stem: string, branch: string): SajuPillarInput => ({ stem, branch })

// [년, 월, 일, 시] — index 2 = 일주(day pillar)
function pillars(
  y: [string, string],
  m: [string, string],
  d: [string, string],
  h: [string, string]
): SajuPillarInput[] {
  return [P(...y), P(...m), P(...d), P(...h)]
}

describe('computeSajuSynastryFacts — dayMaster relation', () => {
  it('flags same element (비화)', () => {
    const facts = computeSajuSynastryFacts({
      pillarsA: pillars(['甲', '子'], ['乙', '丑'], ['甲', '寅'], ['乙', '卯']),
      pillarsB: pillars(['乙', '亥'], ['甲', '戌'], ['乙', '巳'], ['甲', '午']),
    })
    expect(facts.dayMaster?.relation).toBe('same')
    expect(facts.dayMaster?.aEl).toBe('목')
    expect(facts.dayMaster?.bEl).toBe('목')
    expect(facts.dayMaster?.relationLabel).toContain('비화')
  })

  it('flags A-controls-B (목극토)', () => {
    const facts = computeSajuSynastryFacts({
      pillarsA: pillars(['甲', '子'], ['乙', '丑'], ['甲', '寅'], ['乙', '卯']),
      pillarsB: pillars(['戊', '辰'], ['己', '丑'], ['戊', '辰'], ['己', '未']),
    })
    expect(facts.dayMaster?.relation).toBe('aControlsB')
    expect(facts.dayMaster?.relationLabel).toContain('목극토')
  })

  it('flags B-controls-A (토 일간 A, 목 일간 B)', () => {
    const facts = computeSajuSynastryFacts({
      pillarsA: pillars(['戊', '辰'], ['己', '丑'], ['戊', '辰'], ['己', '未']),
      pillarsB: pillars(['甲', '子'], ['乙', '丑'], ['甲', '寅'], ['乙', '卯']),
    })
    expect(facts.dayMaster?.relation).toBe('bControlsA')
  })

  it('flags generate/상생 (목 → 화)', () => {
    const facts = computeSajuSynastryFacts({
      pillarsA: pillars(['甲', '子'], ['乙', '丑'], ['甲', '寅'], ['乙', '卯']),
      pillarsB: pillars(['丙', '寅'], ['丁', '卯'], ['丙', '午'], ['丁', '巳']),
    })
    expect(facts.dayMaster?.relation).toBe('generate')
    expect(facts.dayMaster?.relationLabel).toContain('상생')
  })

  it('returns null dayMaster when a day stem is missing', () => {
    const facts = computeSajuSynastryFacts({
      pillarsA: pillars(['甲', '子'], ['乙', '丑'], ['', '寅'], ['乙', '卯']),
      pillarsB: pillars(['丙', '寅'], ['丁', '卯'], ['丙', '午'], ['丁', '巳']),
    })
    expect(facts.dayMaster).toBeNull()
  })
})

describe('computeSajuSynastryFacts — pillar relations & balance', () => {
  // A: 甲子 丙寅 庚午 壬辰  /  B: 己丑 甲申 乙未 丁亥
  const richInput = {
    pillarsA: pillars(['甲', '子'], ['丙', '寅'], ['庚', '午'], ['壬', '辰']),
    pillarsB: pillars(['己', '丑'], ['甲', '申'], ['乙', '未'], ['丁', '亥']),
  }

  it('detects a 천간합 stem bond with its 합화 element', () => {
    const facts = computeSajuSynastryFacts(richInput)
    const hap = facts.pillarRelations.find(
      (r) => r.layer === 'stem' && r.tags.includes('천간합') && r.aChar === '甲' && r.bChar === '己'
    )
    expect(hap).toBeDefined()
    expect(hap?.tone).toBe('bond')
    expect(hap?.element).toBe('토') // 甲己合化土
  })

  it('detects a 천간충 stem clash involving the day pillar', () => {
    const facts = computeSajuSynastryFacts(richInput)
    // A 일간 庚 ↔ B 월간 甲 = 천간충
    const chung = facts.pillarRelations.find(
      (r) => r.layer === 'stem' && r.tags.includes('천간충') && r.aChar === '庚' && r.bChar === '甲'
    )
    expect(chung).toBeDefined()
    expect(chung?.tone).toBe('clash')
    expect(chung?.isDayInvolved).toBe(true)
  })

  it('detects branch 육합 (bond) and 충 (clash)', () => {
    const facts = computeSajuSynastryFacts(richInput)
    const branch = facts.pillarRelations.filter((r) => r.layer === 'branch')
    expect(branch.some((r) => r.tags.includes('육합') && r.tone === 'bond')).toBe(true) // 子-丑
    expect(branch.some((r) => r.tags.includes('충') && r.tone === 'clash')).toBe(true) // 寅-申
  })

  it('collects spouse stars (재성/관성) for both sides', () => {
    const facts = computeSajuSynastryFacts(richInput)
    expect(facts.spouseStars.length).toBeGreaterThan(0)
    const SPOUSE = new Set(['정재', '편재', '정관', '편관'])
    expect(facts.spouseStars.every((s) => SPOUSE.has(s.sibsin))).toBe(true)
    expect(facts.spouseStars.some((s) => s.from === 'A')).toBe(true)
  })

  it('시각 미상이면 facts(차트/리포트)도 시주를 cross/배우자성/오행균형에서 제외', () => {
    // 회귀: 예전엔 포매터만 시주를 잘라 차트(facts)와 상담사(텍스트)가 갈렸다.
    // richInput 시주: A=壬辰, B=丁亥 → 壬丁合化木 (시천간 천간합, (시,시) 위치).
    const base = computeSajuSynastryFacts(richInput)
    expect(base.pillarRelations.some((r) => r.aPillar === '시' && r.bPillar === '시')).toBe(true)
    expect(Object.values(base.elementBalance!.merged).reduce((a, b) => a + b, 0)).toBe(16)

    const aUnknown = computeSajuSynastryFacts({ ...richInput, timeUnknownA: true })
    // A 시주가 빠지면 A 위치(시) 관계 전무. (spouseStars from:'B' 는 A 를 스캔하므로
    // A 시주 배우자성도 사라진다.)
    expect(aUnknown.pillarRelations.some((r) => r.aPillar === '시')).toBe(false)
    expect(aUnknown.spouseStars.some((s) => s.from === 'B' && s.pillar === '시')).toBe(false)
    // 오행 슬롯: A 4→3 기둥 → 16 - 2 = 14.
    expect(Object.values(aUnknown.elementBalance!.merged).reduce((a, b) => a + b, 0)).toBe(14)

    const bUnknown = computeSajuSynastryFacts({ ...richInput, timeUnknownB: true })
    expect(bUnknown.pillarRelations.some((r) => r.bPillar === '시')).toBe(false)
    expect(Object.values(bUnknown.elementBalance!.merged).reduce((a, b) => a + b, 0)).toBe(14)
  })

  it('computes a merged element balance over all 16 element slots', () => {
    const facts = computeSajuSynastryFacts(richInput)
    const bal = facts.elementBalance
    expect(bal).not.toBeNull()
    const total = Object.values(bal!.merged).reduce((a, b) => a + b, 0)
    expect(total).toBe(16) // 4 pillars × (stem+branch) × 2 people
    expect(['목', '화', '토', '금', '수']).toContain(bal!.strongest)
    expect(['목', '화', '토', '금', '수']).toContain(bal!.weakest)
    expect(bal!.range).toBe(bal!.merged[bal!.strongest] - bal!.merged[bal!.weakest])
    expect(typeof bal!.balanced).toBe('boolean')
  })
})

describe('formatSajuSynastry', () => {
  const valid = {
    pillarsA: pillars(['甲', '子'], ['丙', '寅'], ['庚', '午'], ['壬', '辰']),
    pillarsB: pillars(['己', '丑'], ['甲', '申'], ['乙', '未'], ['丁', '亥']),
  }

  it('returns empty string when fewer than 3 pillars (year/month/day are the minimum)', () => {
    expect(formatSajuSynastry({ pillarsA: [P('甲', '子')], pillarsB: valid.pillarsB })).toBe('')
    expect(
      formatSajuSynastry({ pillarsA: valid.pillarsA.slice(0, 2), pillarsB: valid.pillarsB })
    ).toBe('')
  })

  it('returns empty string when a day stem is missing', () => {
    const noDayStem = pillars(['甲', '子'], ['丙', '寅'], ['', '午'], ['壬', '辰'])
    expect(formatSajuSynastry({ pillarsA: noDayStem, pillarsB: valid.pillarsB })).toBe('')
  })

  it('renders a synastry block with header and tier sections', () => {
    const out = formatSajuSynastry(valid)
    expect(out).toContain('시너스트리')
    expect(out).toContain('천간충') // A 일간 庚 ↔ B 월간 甲
    expect(out).toContain('[IMPORTANT]')
    expect(out.length).toBeGreaterThan(50)
  })

  it('runs the named-label path and still returns a valid block', () => {
    // names feed the A(nm)/B(nm) label branch; the block renders regardless.
    const out = formatSajuSynastry({ ...valid, nameA: '민수', nameB: '지영' })
    expect(out).toContain('시너스트리')
    expect(out.length).toBeGreaterThan(50)
  })

  // 회귀: flip 방지 앵커(이름·일간 오행)가 최종 stripAux(괄호 제거)를 통과해야
  // 한다. 예전엔 `A(민수)` / EN `庚(Metal)` 처럼 괄호로 박아 stripParens 가 지워,
  // KO 는 이름이 사라지고 EN 은 일간 오행이 통째로 사라졌다("never reverse the
  // element" 지시가 참조할 오행이 없어짐). `·`/`=` 로 박아 살아남게 했다.
  describe('flip 방지 앵커가 stripAux 를 통과한다', () => {
    it('KO: 실명(민수/지영)이 출력에 남는다', () => {
      const out = formatSajuSynastry({ ...valid, nameA: '민수', nameB: '지영', lang: 'ko' })
      expect(out).toContain('민수')
      expect(out).toContain('지영')
    })

    it('EN: 두 사람 일간 오행(Metal/Wood)이 출력에 남는다', () => {
      // valid: A 일간 庚=Metal, B 일간 乙=Wood.
      const out = formatSajuSynastry({ ...valid, nameA: 'Minsu', nameB: 'Jiyoung', lang: 'en' })
      expect(out).toContain('day-master')
      expect(out).toContain('Metal')
      expect(out).toContain('Wood')
      // 이름도 남아야 한다.
      expect(out).toContain('Minsu')
      expect(out).toContain('Jiyoung')
    })
  })

  describe('시각 미상 — 시주(index 3) cross 제외', () => {
    // valid 의 시주: A=壬辰, B=丁亥 → 壬丁合化木 (시천간 천간합). 시각 미상이면 이
    // 날조 cross 가 빠져야 한다. 반대로 일/월주 cross(천간충 庚↔甲)는 유지.
    it('둘 다 시각 알면 시주 천간합이 보인다(baseline)', () => {
      const out = formatSajuSynastry(valid)
      expect(out).toContain('시천간 임 + B 시천간 정')
      expect(out).toContain('천간충')
    })

    it('A 시각 미상이면 A 시주 cross 가 사라지고 일/월주 cross 는 남는다', () => {
      const out = formatSajuSynastry({ ...valid, timeUnknownA: true })
      expect(out).not.toContain('시천간 임 + B 시천간 정')
      expect(out).toContain('천간충') // A 일간 庚 ↔ B 월간 甲 (시주 무관)
    })

    it('B 시각 미상이면 B 시주가 빠져 시주 천간합이 사라진다', () => {
      const out = formatSajuSynastry({ ...valid, timeUnknownB: true })
      expect(out).not.toContain('시천간 임 + B 시천간 정')
    })

    // LEAN+ C3: 세운·대운 cross 는 == Timing == 블록(compatTiming)으로 옮겼다. 포매터는
    // 넘긴 seun/currentDaeun 을 무시하고 시계도 읽지 않는다 — 입력 유무와 무관하게 같은 출력.
    it('세운·대운 입력은 무시한다 — 시기 줄은 Timing 블록 몫(시계를 읽지 않는다)', () => {
      const withSeun = formatSajuSynastry({
        ...valid,
        lang: 'en',
        seun: { stem: '丙', branch: '午', year: 2026 },
        currentDaeunA: { stem: '壬', branch: '午', age: 28 },
        currentDaeunB: { stem: '庚', branch: '戌', age: 25 },
      })
      const without = formatSajuSynastry({ ...valid, lang: 'en' })
      expect(withSeun).toBe(without)
      expect(withSeun).not.toMatch(/this year's annual|\(this year:|current daeun/)
    })

    // 재감사 CS-1: compatSajuFacts 는 시간 미상이면 시주를 아예 빼고 3기둥을 넘긴다.
    // 예전 4기둥 가드가 그 입력을 '' 로 돌려 유료 상담사에 사주 블록이 통째로 빠졌다.
    // 3기둥 입력은 "4기둥 + 미상 플래그" 와 바이트 단위로 같은 삼주 블록이어야 한다.
    it('3기둥(시주 없음) 입력도 4기둥+미상 플래그와 같은 삼주 블록을 만든다 (CS-1)', () => {
      const seun = { stem: '丙', branch: '午', year: 2026 }
      for (const lang of ['ko', 'en'] as const) {
        const fourB = formatSajuSynastry({ ...valid, timeUnknownB: true, seun, lang })
        const threeB = formatSajuSynastry({
          ...valid,
          pillarsB: valid.pillarsB.slice(0, 3),
          timeUnknownB: true,
          seun,
          lang,
        })
        expect(threeB.length).toBeGreaterThan(200)
        expect(threeB).toBe(fourB)
        const both = formatSajuSynastry({
          pillarsA: valid.pillarsA.slice(0, 3),
          pillarsB: valid.pillarsB.slice(0, 3),
          timeUnknownA: true,
          timeUnknownB: true,
          seun,
          lang,
        })
        expect(both.length).toBeGreaterThan(200)
        expect(both).not.toMatch(lang === 'en' ? /\bH-(stem|branch|pillar)\b/ : /시(지|천간|주) /)
      }
    })
  })

  describe('용신 보완 cross (오행 궁합)', () => {
    // valid 오행: A 수2(子·壬) / B 토3(己·丑·未)·목2(甲·乙)·수1(亥).
    const yongA: YongsinResult = {
      primaryYongsin: '토',
      yongsinType: '억부용신',
      daymasterStrength: '신약',
      reasoning: '',
      kibsin: '목',
    }
    const yongB: YongsinResult = {
      primaryYongsin: '수',
      yongsinType: '조후용신',
      daymasterStrength: '신강',
      reasoning: '',
    }

    // critic gap 16: 판정어('잘 채워줌'/'가중주의') 없이 용신·기신과 상대 오행 개수만 싣는다.
    it('용신·기신 줄은 상대 오행 개수 원자료만 싣는다 (판정어 없음)', () => {
      const out = formatSajuSynastry({ ...valid, yongsinA: yongA, yongsinB: yongB, lang: 'ko' })
      expect(out).toContain('[CRITICAL · 용신 × 상대 오행 수]')
      expect(out).toContain('A 용신 토 / 기신 목 · 상대 토3 목2')
      expect(out).toContain('B 용신 수 · 상대 수2')
      expect(out).not.toMatch(/잘 채워줌|가중주의|용신 보완/)
    })

    it('EN: yongsin/gisin with partner element counts, no verdict words', () => {
      const out = formatSajuSynastry({ ...valid, yongsinA: yongA, lang: 'en' })
      expect(out).toContain('[CRITICAL · yongsin vs partner element counts]')
      expect(out).toContain('A yongsin Earth / gisin Wood · partner counts Earth 3 Wood 2')
      expect(out).not.toMatch(/fills|heavy caution|complement/i)
    })

    it('yongsin 미제공이면 블록이 없다 (하위호환)', () => {
      expect(formatSajuSynastry(valid)).not.toContain('용신 × 상대')
    })

    it('EN 은 용신 라인에 한글이 없다', () => {
      const out = formatSajuSynastry({ ...valid, yongsinA: yongA, yongsinB: yongB, lang: 'en' })
      const yongLines = out.split('\n').filter((l) => l.toLowerCase().includes('yongsin'))
      expect(yongLines.length).toBeGreaterThan(0)
      for (const l of yongLines) expect(l).not.toMatch(/[가-힣]/)
    })
  })

  describe('지지 원진 cross', () => {
    // valid 지지: A 子(년)·寅(월)·午(일)·辰(시) / B 丑(년)·申(월)·未(일)·亥(시).
    // 원진 쌍: 辰亥(순수) · 子未(해+원진) · 丑午(해+원진).
    it('원진 쌍이 지지 cross 에 태그된다', () => {
      const out = formatSajuSynastry(valid)
      expect(out).toContain('원진')
      expect(out).toContain('진해 원진') // A 辰 ↔ B 亥 순수 원진
    })

    it('子未·丑午 는 해와 원진이 함께 태그된다(복합)', () => {
      const out = formatSajuSynastry(valid)
      // A 子 ↔ B 未 → 자미 해+원진
      expect(out).toMatch(/자미 [^\n]*해[^\n]*원진|자미 [^\n]*원진[^\n]*해/)
    })

    it('EN 은 resentment 로 렌더하며 한글이 없다', () => {
      const out = formatSajuSynastry({ ...valid, lang: 'en' })
      const lines = out.split('\n').filter((l) => l.includes('resentment'))
      expect(lines.length).toBeGreaterThan(0)
      for (const l of lines) expect(l).not.toMatch(/[가-힣]/)
    })
  })
})

// F2: 궁합 도화 cross 는 정본 DOHWA_BY_DAY_BRANCH(삼합국 年殺 자리)를 쓴다 — 로컬 복제 금지.
// (출력 본문은 한자 괄호를 걷어 내므로 줄 머리 'A 일지 기준 도화 자리' 로 판정.)
describe('formatSajuSynastry — 도화 cross follows DOHWA_BY_DAY_BRANCH', () => {
  const BRANCHES = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥']
  const READINGS = ['자', '축', '인', '묘', '진', '사', '오', '미', '신', '유', '술', '해']
  const HANGUL: Record<string, string> = Object.fromEntries(
    BRANCHES.map((b, i) => [b, READINGS[i]])
  )
  it.each(BRANCHES)('A day branch %s: fires only on the canon 도화 seat', (db) => {
    const seat = DOHWA_BY_DAY_BRANCH[db]
    expect(seat).toBeDefined()
    for (const target of BRANCHES) {
      const out = formatSajuSynastry({
        pillarsA: pillars(['甲', db], ['甲', db], ['甲', db], ['甲', db]),
        pillarsB: pillars(['乙', target], ['乙', target], ['乙', target], ['乙', target]),
      })
      // KO 출력은 지지를 한글 음으로 싣는다(子→자). 일지·도화 자리·적중 지지가 모두 사실로 남는다.
      expect(
        out.includes(
          `A 일지 ${HANGUL[db]} 기준 도화 자리 ${HANGUL[seat]} → B 일지 ${HANGUL[seat]} 적중`
        ),
        `${db}→${target}`
      ).toBe(target === seat)
    }
  })

  // 도화·홍염·천을 사실(일지·기준 자리·적중 지지)은 괄호 밖에 있어 stripAux 를 통과하고,
  // EN 에 "magnetic pull / charm trigger / romance intensity / benefic protection" 같은
  // 판정 꼬리가 없다(doctrine-F5). 픽스처 P1: A 庚辰 일 / B 辛酉 일.
  it('P1 EN: peach-blossom / Red Charm / Benefactor facts survive stripAux, no verdict tails', () => {
    const out = stripAux(
      formatSajuSynastry({
        pillarsA: pillars(['庚', '午'], ['辛', '巳'], ['庚', '辰'], ['癸', '未']),
        pillarsB: pillars(['戊', '辰'], ['壬', '戌'], ['辛', '酉'], ['壬', '辰']),
        lang: 'en',
      })
    )
    // A 일지 辰 → 申子辰 三合 의 도화 자리 酉 → B 일지 酉
    expect(out).toContain('A day-branch 辰 → peach-blossom seat 酉 hits B day-branch 酉')
    // B 일간 辛 → 천을귀인 寅·午 → A 년지 午
    expect(out).toMatch(/B day-master 辛 → .+ 寅·午 hits A year-branch 午/)
    expect(out).not.toMatch(
      /magnetic pull|charm trigger|romance intensity|benefic protection|sensuality/i
    )
    // 한 글자 기둥 약자(Y-/M-/D-/H-) 대신 year/month/day/hour 를 쓴다.
    expect(out).not.toMatch(/\b[YMDH]-(stem|branch)\b/)
  })
})

// B6: 오행 사람별 카운트와 두 사람 공망 쌍은 사실이다 — 예전엔 괄호 안에 있어 최종
// stripAux(stripParens)가 통째로 지웠고, 남은 줄엔 강/약·공허 같은 판정 꼬리만 있었다.
// 이제 사실은 ` · ` 로 이어 괄호 밖에 두고, 판정 꼬리(balNote·공허 해석·일지·강 태그·
// 공허 신호 약함)는 싣지 않는다. 픽스처: 상담 덤프 P1/P2 와 같은 사주.
describe('formatSajuSynastry — 오행 카운트·공망 쌍이 stripAux 를 통과한다 (B6)', () => {
  // P1: A 1990-05-15 14:30 서울 女 / B 1988-11-02 08:10 부산 男 (둘 다 시각 앎)
  const P1 = {
    pillarsA: pillars(['庚', '午'], ['辛', '巳'], ['庚', '辰'], ['癸', '未']),
    pillarsB: pillars(['戊', '辰'], ['壬', '戌'], ['辛', '酉'], ['壬', '辰']),
  }
  // P2: A 1995-03-10 시각 미상(삼주) / B 1992-07-21 19:45 런던 男
  const P2 = {
    pillarsA: [P('乙', '亥'), P('己', '卯'), P('庚', '子')],
    pillarsB: pillars(['壬', '申'], ['丁', '未'], ['戊', '戌'], ['辛', '酉']),
    timeUnknownA: true,
  }
  const lineOf = (out: string, head: string) => out.split('\n').find((l) => l.startsWith(head))

  it('P1 EN: 합산 + A/B 사람별 카운트, 판정 꼬리 없음', () => {
    const out = formatSajuSynastry({ ...P1, lang: 'en' })
    expect(lineOf(out, 'element totals')).toBe(
      'element totals Wood 0 / Fire 2 / Earth 6 / Metal 5 / Water 3 · A: Wood 0 Fire 2 Earth 2 Metal 3 Water 1 · B: Wood 0 Fire 0 Earth 4 Metal 2 Water 2'
    )
  })

  it('P1 EN: 공망 쌍 + 적중, 해석 꼬리·강도 태그 없음', () => {
    // A 庚辰 → 甲戌旬 공망 申酉 (B 일지 酉 적중) · B 辛酉 → 甲寅旬 공망 子丑 (A 지지 적중 없음)
    const out = formatSajuSynastry({ ...P1, lang: 'en' })
    expect(lineOf(out, 'void cross')).toBe(
      'void cross: A void 申酉 · B void 子丑 · A void → B day-branch 酉'
    )
    // 판정 꼬리는 이 두 줄에서 사라진다 (블록의 다른 줄 글로스는 이 항목 범위 밖).
    for (const head of ['element totals', 'void cross']) {
      expect(lineOf(out, head)).not.toMatch(/strong|weak|balanc|detached|attachment|empty/i)
    }
  })

  it('P2 EN: 시각 미상 A 는 삼주 카운트, 적중 없으면 사실만', () => {
    const out = formatSajuSynastry({ ...P2, lang: 'en' })
    expect(lineOf(out, 'element totals')).toBe(
      'element totals Wood 2 / Fire 1 / Earth 4 / Metal 4 / Water 3 · A: Wood 2 Fire 0 Earth 1 Metal 1 Water 2 · B: Wood 0 Fire 1 Earth 3 Metal 3 Water 1'
    )
    expect(lineOf(out, 'void cross')).toBe('void cross: A void 辰巳 · B void 辰巳 · no mutual hit')
    expect(out).not.toMatch(/weak void signal|narrow spread|fairly balanced|needs balancing/)
  })

  it('P1/P2 KO: 같은 사실이 한글 음으로 남고 판정 꼬리는 없다', () => {
    const k1 = formatSajuSynastry({ ...P1, lang: 'ko' })
    expect(lineOf(k1, '오행 합산')).toBe(
      '오행 합산 목0 화2 토6 금5 수3 · A 목0화2토2금3수1 · B 목0화0토4금2수2'
    )
    expect(lineOf(k1, '공망 cross')).toBe('공망 cross: A공망 신유 · B공망 자축 · A공망 → B 일지 유')
    expect(k1).not.toMatch(/공허|초연|보완 필요|비교적 균형|일지·강|토 강|목 약/)
    const k2 = formatSajuSynastry({ ...P2, lang: 'ko' })
    expect(lineOf(k2, '오행 합산')).toBe(
      '오행 합산 목2 화1 토4 금4 수3 · A 목2화0토1금1수2 · B 목0화1토3금3수1'
    )
    expect(lineOf(k2, '공망 cross')).toBe('공망 cross: A공망 진사 · B공망 진사 · 서로 적중 없음')
  })

  it('실명 라벨이면 공망 쌍·적중에 이름이 붙는다', () => {
    const out = formatSajuSynastry({ ...P1, nameA: 'Mina', nameB: 'Joon', lang: 'en' })
    expect(lineOf(out, 'void cross')).toBe(
      'void cross: A·Mina void 申酉 · B·Joon void 子丑 · A·Mina void → B·Joon day-branch 酉'
    )
  })

  it('stripAux 는 ` · ` 로 이은 사실 줄을 그대로 두고 괄호 글로스만 지운다', () => {
    const facts = [
      'element totals Wood 0 / Fire 2 / Earth 6 / Metal 5 / Water 3 · A: Wood 0 Fire 2 Earth 2 Metal 3 Water 1 · B: Wood 0 Fire 0 Earth 4 Metal 2 Water 2',
      'void cross: A void 申酉 · B void 子丑 · A void → B day-branch 酉',
      '오행 합산 목0 화2 토6 금5 수3 · A 목0화2토2금3수1 · B 목0화0토4금2수2',
      '공망 cross: A공망 申酉 · B공망 子丑 · A공망 → B 일지 酉',
    ].join('\n')
    expect(stripAux(facts)).toBe(facts)
    // 괄호 안에 둔 카운트는 지워진다 — 사실을 괄호에 넣으면 안 되는 이유(회귀 앵커).
    expect(stripAux('element totals Wood 0 (A: Wood 0 / B: Wood 0)')).toBe('element totals Wood 0')
  })
})

// 십성 이름만 주면 답이 방향을 뒤집었다(재성인 쪽을 '그 사람이 쥐려는 상'이라 부름) — 줄이 누가 누구에게인지 말한다.
describe('formatSajuSynastry — the ten-gods cross line says who does what to whom', () => {
  const line = (a: [string, string], b: [string, string], lang: 'en' | 'ko') =>
    formatSajuSynastry({
      pillarsA: pillars(['辛', '未'], ['丙', '申'], a, ['丙', '申']),
      pillarsB: pillars(['壬', '申'], ['癸', '丑'], b, ['己', '卯']),
      nameA: 'Nora',
      nameB: 'Sam',
      lang,
    })
      .split('\n')
      .find((l) => /^(?:ten-gods cross|십성 (?:cross|교차))/.test(l))

  it.each([
    // 丙(불)이 庚(금)을 극한다 — 이끄는 쪽은 Nora, 부담을 느끼는 쪽은 Sam.
    [
      ['丙', '辰'],
      ['庚', '戌'],
      'Indirect Wealth: Nora tends to take the lead with Sam',
      'Seven Killings: Sam tends to feel under pressure from Nora',
    ],
    // 甲(나무)이 丙(불)을 생한다 — 챙기는 쪽은 Nora.
    [
      ['甲', '辰'],
      ['丙', '戌'],
      'Eating God: Nora tends to look after Sam',
      'Indirect Resource: Sam tends to be looked after by Nora',
    ],
    [
      ['庚', '辰'],
      ['辛', '丑'],
      'Rob Wealth: Nora tends to treat Sam as an equal',
      'Rob Wealth: Sam tends to treat Nora as an equal',
    ],
  ] as Array<[[string, string], [string, string], string, string]>)(
    '%j / %j',
    (a, b, fromA, fromB) => {
      expect(line(a, b, 'en')).toContain(`from A·Nora's view B·Sam is ${fromA}`)
      expect(line(a, b, 'en')).toContain(`from B·Sam's view A·Nora is ${fromB}`)
    }
  )

  it('KO says the same direction, with the particles the names need', () => {
    const ko = line(['丙', '辰'], ['庚', '戌'], 'ko')
    expect(ko).toContain('편재: Nora')
    expect(ko).toContain('이끌고 정해 주려 하기 쉬움')
    expect(ko).toMatch(/편관: Sam\S* Nora의 기대를 부담으로 느끼기 쉬움/)
  })
})
