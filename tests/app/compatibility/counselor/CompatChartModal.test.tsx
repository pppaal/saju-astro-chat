import React from 'react'
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import { vi, describe, it, expect, beforeEach, afterEach } from 'vitest'
import { CompatChartModal } from '@/app/compatibility/counselor/CompatChartModal'
import { REPORT_WORDS } from '@/components/report/paper/words'
import type { CompatReport } from '@/lib/compatibility/compatReport'

/**
 * 궁합 차트 모달 — open 시 /api/compatibility/report 로 POST 해 서버 리포트를
 * 받아 밴드·사주관계·시너스트리를 그린다. fetch 를 mock 해 리포트 분기를 검증한다.
 * 안쪽 그림과 표(막대·기둥·오행·황도)는 실제 컴포넌트로 렌더된다.
 */

// 라이트 모달 안에서 unwrap → sajuToPillars 가 일주(index 2) 필요. pillars shape 제공.
const sajuRaw = (dayStem: string, dayBranch: string) => ({
  data: {
    yearPillar: { heavenlyStem: { name: '甲' }, earthlyBranch: { name: '子' } },
    monthPillar: { heavenlyStem: { name: '乙' }, earthlyBranch: { name: '丑' } },
    dayPillar: { heavenlyStem: { name: dayStem }, earthlyBranch: { name: dayBranch } },
    timePillar: { heavenlyStem: { name: '丁' }, earthlyBranch: { name: '卯' } },
    fiveElements: { wood: 3, fire: 1, earth: 2, metal: 1, water: 1 },
  },
})

const astroRaw = (sunLon: number) => ({
  data: {
    chartData: {
      ascendant: { longitude: 100 },
      planets: [
        { name: 'Sun', longitude: sunLon },
        { name: 'Venus', longitude: 200 },
      ],
    },
  },
})

const fullReport: CompatReport = {
  synView: {
    aspects: [
      {
        a: '태양',
        b: '금성',
        label: '삼각',
        tone: 'harmony',
        orb: 2.1,
        strength: '강함',
        meaning: '서로 받쳐주는 결',
      },
    ],
    overlaysAtoB: [{ planet: '금성', house: 7, meaning: '동반자 자리' }],
    overlaysBtoA: [{ planet: '화성', house: 5, meaning: '연애 자리' }],
    harmony: 5,
    tension: 1,
  },
  dayMaster: {
    aStem: '丙',
    aEl: '화',
    bStem: '壬',
    bEl: '수',
    relation: 'bControlsA',
    relationLabel: '서로 끌리는 관계',
    bToA: '정관',
    aToB: '정재',
  },
  spouseStars: [
    {
      from: 'A',
      sibsin: '정관',
      role: '배우자(듬직함)',
      pillar: '일',
      isDayPillar: true,
      source: 'branch',
      char: '자',
    },
  ],
  pillarRelations: [
    {
      aPillar: '일',
      bPillar: '일',
      aChar: '자',
      bChar: '오',
      layer: 'branch',
      tags: ['충'],
      tone: 'clash',
      isDayInvolved: true,
    },
    {
      aPillar: '년',
      bPillar: '월',
      aChar: '갑',
      bChar: '기',
      layer: 'stem',
      tags: ['천간합'],
      tone: 'bond',
      isDayInvolved: false,
    },
  ],
  band: { saju: 70, element: 60, synastry: 80 } as CompatReport['band'],
  crossVerdict: { tone: 'aligned', text: '동서가 한 방향으로 끌립니다' },
}

const mockFetchResolving = (report: CompatReport | null) => {
  global.fetch = vi.fn().mockResolvedValue({
    ok: true,
    json: async () => ({ data: report }),
  }) as unknown as typeof fetch
}

const baseProps = {
  onClose: vi.fn(),
  person1Saju: sajuRaw('丙', '子'),
  person2Saju: sajuRaw('壬', '午'),
  person1Astro: astroRaw(45),
  person2Astro: astroRaw(300),
  nameA: '준영',
  nameB: '민지',
}

describe('CompatChartModal', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    process.env.NEXT_PUBLIC_API_TOKEN = 'test-token'
  })
  afterEach(() => {
    vi.restoreAllMocks()
  })

  describe('open / closed', () => {
    it('renders nothing when open is false', () => {
      mockFetchResolving(fullReport)
      const { container } = render(<CompatChartModal open={false} {...baseProps} />)
      expect(container.firstChild).toBeNull()
    })

    it('renders the dialog when open is true', async () => {
      mockFetchResolving(fullReport)
      render(<CompatChartModal open {...baseProps} />)
      expect(screen.getByRole('dialog', { name: '궁합 차트' })).toBeInTheDocument()
    })

    it('renders en title and aria-label when lang=en', async () => {
      mockFetchResolving(fullReport)
      render(<CompatChartModal open {...baseProps} lang="en" />)
      expect(screen.getByRole('dialog', { name: 'Couple chart' })).toBeInTheDocument()
      expect(screen.getByRole('heading', { name: 'Couple chart' })).toBeInTheDocument()
    })
  })

  describe('loading + fetch', () => {
    it('says that it is comparing before the report resolves', () => {
      // never-resolving fetch keeps loading state visible
      global.fetch = vi.fn(() => new Promise(() => {})) as unknown as typeof fetch
      render(<CompatChartModal open {...baseProps} />)
      expect(screen.getByRole('status')).toHaveTextContent('두 사람의 차트를 견주고 있어요')
    })

    it('POSTs to /api/compatibility/report on open', async () => {
      mockFetchResolving(fullReport)
      render(<CompatChartModal open {...baseProps} />)
      await waitFor(() => expect(global.fetch).toHaveBeenCalled())
      const [url, init] = (global.fetch as ReturnType<typeof vi.fn>).mock.calls[0]
      expect(url).toBe('/api/compatibility/report')
      expect(init.method).toBe('POST')
    })

    it('sends the city-unknown flags with the time flags (G8, CS-2)', async () => {
      mockFetchResolving(fullReport)
      render(<CompatChartModal open {...baseProps} timeUnknownB cityUnknownA />)
      await waitFor(() => expect(global.fetch).toHaveBeenCalled())
      const [, init] = (global.fetch as ReturnType<typeof vi.fn>).mock.calls[0]
      const body = JSON.parse(init.body as string)
      expect(body).toMatchObject({
        timeUnknownA: false,
        timeUnknownB: true,
        cityUnknownA: true,
        cityUnknownB: false,
      })
    })

    it('handles a null report (fetch returns no data) without crashing', async () => {
      mockFetchResolving(null)
      render(<CompatChartModal open {...baseProps} />)
      await waitFor(() =>
        expect(screen.getByRole('status')).toHaveTextContent('비교한 내용을 받지 못했어요')
      )
      // each chart on its own is still there
      expect(screen.getByRole('dialog', { name: '궁합 차트' })).toBeInTheDocument()
      expect(screen.getByRole('heading', { name: '준영의 사주 여덟 글자' })).toBeInTheDocument()
    })

    it('says nothing about a person whose saju chart did not come through', async () => {
      mockFetchResolving(null)
      const { rerender } = render(<CompatChartModal open {...baseProps} lang="en" />)
      expect(await screen.findByRole('heading', { name: 'Each of you' })).toBeInTheDocument()
      rerender(
        <CompatChartModal open {...baseProps} lang="en" person1Saju={null} person2Saju={null} />
      )
      expect(screen.queryByRole('heading', { name: 'Each of you' })).toBeNull()
      expect(screen.getByRole('dialog')).not.toHaveTextContent('unknown')
    })

    it('handles a rejected fetch gracefully', async () => {
      global.fetch = vi.fn().mockRejectedValue(new Error('network')) as unknown as typeof fetch
      render(<CompatChartModal open {...baseProps} />)
      await waitFor(() =>
        expect(screen.getByRole('status')).toHaveTextContent('비교한 내용을 받지 못했어요')
      )
    })
  })

  describe('report-driven sections', () => {
    it('labels the verdict from headlineScore (the free page number), not the bar mean', async () => {
      // 막대 평균 = 52('쉽지 않음')지만 헤드라인 점수 77 — 팝업은 무료 궁합 페이지와 같은 77 판정.
      mockFetchResolving({
        ...fullReport,
        band: {
          eastern_hap: 40,
          eastern_chung: 40,
          elements_match: 40,
          synastry_harmonic: 100,
          synastry_tension: 40,
        },
        headlineScore: 77,
      })
      render(<CompatChartModal open {...baseProps} lang="en" />)
      expect(
        await screen.findByText('Complementary differences — deep harmony with gentle spark')
      ).toBeInTheDocument()
      expect(screen.queryByText('Challenging — mind the friction zones')).toBeNull()
    })

    it('falls back to the bar mean when the report has no headline score', async () => {
      mockFetchResolving({
        ...fullReport,
        band: {
          eastern_hap: 40,
          eastern_chung: 40,
          elements_match: 40,
          synastry_harmonic: 100,
          synastry_tension: 40,
        },
        headlineScore: null,
      })
      render(<CompatChartModal open {...baseProps} lang="en" />)
      expect(await screen.findByText('Challenging — mind the friction zones')).toBeInTheDocument()
    })

    it('renders the cross verdict text', async () => {
      mockFetchResolving(fullReport)
      render(<CompatChartModal open {...baseProps} />)
      expect(await screen.findByText('동서가 한 방향으로 끌립니다')).toBeInTheDocument()
    })

    it('renders the saju ties section header and tags', async () => {
      mockFetchResolving(fullReport)
      render(<CompatChartModal open {...baseProps} />)
      const ties = (await screen.findByRole('heading', { name: '사주가 어디서 이어지는지' }))
        .parentElement as HTMLElement
      const terms = within(ties).getAllByRole('term')
      // 일주가 얽힌 관계가 먼저
      expect(terms.map((term) => term.textContent)).toEqual([
        '둘의 일주',
        '준영의 연주와 민지의 월주',
      ])
      expect(ties).toHaveTextContent('충삶의 기반이 흔들리는 충돌이에요.')
      expect(ties).toHaveTextContent('천간합뜻과 명분이 통해요.')
    })

    it('renders the day-master core-natures block', async () => {
      mockFetchResolving(fullReport)
      render(<CompatChartModal open {...baseProps} />)
      expect(await screen.findByText('두 사람의 본질(일간)')).toBeInTheDocument()
      const dialog = screen.getByRole('dialog', { name: '궁합 차트' })
      // 일간 관계 라벨은 facts.relationLabel(KO prose) 대신 relation enum + 오행에서
      // dayMasterRelationText 로 합성한다(compatChartLabels). bControlsA·화/수 → "수극화".
      expect(dialog.textContent).toContain('수극화, 다듬어주는 흐름')
    })

    it('says which partner star stands in the partner seat', async () => {
      mockFetchResolving(fullReport)
      render(<CompatChartModal open {...baseProps} />)
      const star = (await screen.findByText('준영에게 민지는')).parentElement
      expect(star).toHaveTextContent('배우자 자리, 정관')
      expect(star).toHaveTextContent('듬직하게 자리 잡아요')
    })

    it('says once what one is for the other, also when several characters say it', async () => {
      const [star] = fullReport.spouseStars
      mockFetchResolving({
        ...fullReport,
        spouseStars: [
          star,
          { ...star, source: 'stem', char: '계' },
          { ...star, pillar: '년', isDayPillar: false },
          { ...star, sibsin: '편관' },
          { ...star, from: 'B' },
        ],
      })
      render(<CompatChartModal open {...baseProps} lang="en" nameA="Mia" nameB="Noah" />)
      expect(await screen.findAllByText('What Noah is for Mia')).toHaveLength(2)
      expect(screen.getAllByText('What Mia is for Noah')).toHaveLength(1)
      expect(screen.getAllByText(/^partner seat, /)).toHaveLength(3)
    })

    it('renders the synastry aspect list', async () => {
      mockFetchResolving(fullReport)
      render(<CompatChartModal open {...baseProps} />)
      expect(await screen.findByRole('heading', { name: '끌림과 마찰' })).toBeInTheDocument()
      expect(screen.getByText('준영의 태양과 민지의 금성').parentElement).toHaveTextContent(
        '삼각, 강함서로 받쳐주는 결'
      )
    })

    it('renders the house-overlay section', async () => {
      mockFetchResolving(fullReport)
      render(<CompatChartModal open {...baseProps} />)
      expect(
        await screen.findByRole('heading', { name: '누가 상대의 어느 자리에' })
      ).toBeInTheDocument()
      expect(screen.getByText('민지의 삶 속 준영').parentElement).toHaveTextContent(
        '금성이 민지의 동반자·결혼 자리에 있어요.'
      )
    })

    it('renders both Eastern and Western section titles', async () => {
      mockFetchResolving(fullReport)
      render(<CompatChartModal open {...baseProps} />)
      expect(screen.getByRole('heading', { name: '사주를 겹쳐 보면' })).toBeInTheDocument()
      expect(screen.getByRole('heading', { name: '별자리를 겹쳐 보면' })).toBeInTheDocument()
    })

    it('folds away the eight characters of each person, also when both have one name', async () => {
      mockFetchResolving(fullReport)
      render(<CompatChartModal open {...baseProps} nameB="준영" />)
      const [first, second] = screen
        .getAllByRole('heading', { name: '준영의 사주 여덟 글자' })
        .map((heading) => heading.closest('details') as HTMLDetailsElement)
      expect([first.open, second.open]).toEqual([false, false])
      expect(first).toHaveTextContent('甲子')
      expect(second.id).not.toBe(first.id)
    })
  })

  describe('the English window', () => {
    /** What the server sends for English visitors: names of planets in English, pillars still as Korean keys. */
    const english: CompatReport = {
      ...fullReport,
      synView: {
        aspects: [
          {
            a: 'Sun',
            b: 'Venus',
            label: 'trine',
            tone: 'harmony',
            orb: 2.1,
            strength: 'strong',
            meaning: 'You back each other up',
          },
        ],
        overlaysAtoB: [{ planet: 'Venus', house: 7, meaning: 'partner seat' }],
        overlaysBtoA: [{ planet: 'Mars', house: 5, meaning: 'romance' }],
        harmony: 5,
        tension: 1,
      },
      crossVerdict: { tone: 'aligned', text: 'Both sides point one way' },
    }

    it('has no Korean word, no arrow and no picture letter anywhere', async () => {
      mockFetchResolving(english)
      render(<CompatChartModal open {...baseProps} nameA="Mia" nameB="Theo" lang="en" />)
      await screen.findByText('Both day pillars')
      const words = screen.getByRole('dialog').textContent ?? ''
      expect(words).not.toMatch(/[가-힣]/)
      expect(words).not.toMatch(/[←-⇿✓✕✗]|\p{Extended_Pictographic}/u)
    })

    it('says whose planet stands in which part of the other life', async () => {
      mockFetchResolving(english)
      render(<CompatChartModal open {...baseProps} nameA="Mia" nameB="Theo" lang="en" />)
      expect(
        await screen.findByText(
          'Venus lands in Theo’s area of partnership and marriage: it pulls toward commitment.'
        )
      ).toBeInTheDocument()
      expect(
        screen.getByText('Mia’s year pillar and Theo’s month pillar').parentElement
      ).toHaveTextContent('Your aims and ideals line up.')
    })
  })

  describe('birth time', () => {
    it('says why the fourth pillar is missing, only when it is', async () => {
      const noHour = sajuRaw('壬', '午')
      mockFetchResolving(fullReport)
      const { rerender } = render(<CompatChartModal open {...baseProps} lang="en" />)
      await screen.findByText('Both day pillars')
      const why = REPORT_WORDS.en.pillars.noHour
      expect(screen.queryByText(why)).toBeNull()
      rerender(
        <CompatChartModal
          open
          {...baseProps}
          person2Saju={{ data: { ...noHour.data, timePillar: null } }}
          timeUnknownB
          lang="en"
        />
      )
      expect(await screen.findByText(why)).toBeInTheDocument()
    })
  })

  describe('empty report', () => {
    it('omits saju-ties + day-master sections when report is empty', async () => {
      mockFetchResolving({
        synView: null,
        dayMaster: null,
        spouseStars: [],
        pillarRelations: [],
      } as CompatReport)
      render(<CompatChartModal open {...baseProps} />)
      await waitFor(() =>
        expect(screen.queryByText('두 사람의 차트를 견주고 있어요')).not.toBeInTheDocument()
      )
      expect(screen.queryByText('사주가 어디서 이어지는지')).not.toBeInTheDocument()
      expect(screen.queryByText('두 사람의 본질(일간)')).not.toBeInTheDocument()
      // section frames still render
      expect(screen.getByRole('heading', { name: '사주를 겹쳐 보면' })).toBeInTheDocument()
    })
  })

  describe('close interactions', () => {
    it('calls onClose when the close button is clicked', async () => {
      mockFetchResolving(fullReport)
      const onClose = vi.fn()
      render(<CompatChartModal open {...baseProps} onClose={onClose} />)
      const [cross, below] = screen.getAllByRole('button', { name: '닫기' })
      fireEvent.click(cross)
      fireEvent.click(below)
      expect(onClose).toHaveBeenCalledTimes(2)
    })

    it('calls onClose when the backdrop is clicked', async () => {
      mockFetchResolving(fullReport)
      const onClose = vi.fn()
      render(<CompatChartModal open {...baseProps} onClose={onClose} />)
      fireEvent.click(screen.getByRole('dialog', { name: '궁합 차트' }))
      expect(onClose).toHaveBeenCalled()
    })

    it('does not call onClose when the sheet itself is clicked', async () => {
      mockFetchResolving(fullReport)
      const onClose = vi.fn()
      render(<CompatChartModal open {...baseProps} onClose={onClose} />)
      fireEvent.click(screen.getByRole('heading', { name: '궁합 차트' }))
      expect(onClose).not.toHaveBeenCalled()
    })

    it('calls onClose on Escape key', async () => {
      mockFetchResolving(fullReport)
      const onClose = vi.fn()
      render(<CompatChartModal open {...baseProps} onClose={onClose} />)
      fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' })
      expect(onClose).toHaveBeenCalled()
    })
  })

  describe('name fallbacks', () => {
    it('uses A / B placeholders when names are blank', async () => {
      mockFetchResolving(fullReport)
      render(<CompatChartModal open {...baseProps} nameA="" nameB="" />)
      expect(await screen.findByText('A의 연주와 B의 월주')).toBeInTheDocument()
    })
  })
})
