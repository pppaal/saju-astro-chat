import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { DataSourceToggles } from '@/components/destiny-map/chat-panels/DataSourceToggles'

// 운명상담사(개인)·궁합상담사(시너스트리)·메인이 공유하는 데이터 소스 선택(사주+점성/사주만/점성만).
// 무엇을 위한 건지 라벨/팝업으로 알리고, 고를 수 있는 건 세 갈래뿐이라 빈 선택이 없다.
describe('DataSourceToggles', () => {
  it('synastry variant: shows the visible label + compatibility-tailored info popup', () => {
    render(
      <DataSourceToggles
        sources={{ saju: true, astro: true }}
        onChange={vi.fn()}
        lang="ko"
        showGroupLabel
        showInfo
        variant="synastry"
      />
    )
    // 칩 위 보이는 안내 라벨
    expect(screen.getByText('이 상담에 쓸 자료를 골라요 (둘 다 추천)')).toBeTruthy()
    // 궁합 전용 트리거 + 팝업 문구 (개인용과 달라야 함)
    const trigger = screen.getByText('사주·점성 궁합이란?')
    fireEvent.click(trigger)
    expect(screen.getByText('사주 궁합 vs 점성 궁합')).toBeTruthy()
    expect(screen.getByText('사주 궁합 (동양 명리)')).toBeTruthy()
    expect(screen.getByText('점성 궁합 (서양 시너스트리)')).toBeTruthy()
  })

  it('self variant: uses the individual (natal) info copy, not the synastry one', () => {
    render(
      <DataSourceToggles
        sources={{ saju: true, astro: true }}
        onChange={vi.fn()}
        lang="ko"
        showInfo
        variant="self"
      />
    )
    const trigger = screen.getByText('사주·점성이란?')
    fireEvent.click(trigger)
    expect(screen.getByText('사주와 점성, 무엇이 다를까요?')).toBeTruthy()
    // 궁합 전용 섹션 제목은 나오면 안 됨
    expect(screen.queryByText('사주 궁합 (동양 명리)')).toBeNull()
  })

  it('no group label / info button unless opted in (default = bare choices)', () => {
    render(<DataSourceToggles sources={{ saju: true, astro: true }} onChange={vi.fn()} lang="ko" />)
    expect(screen.queryByText('이 상담에 쓸 자료를 골라요 (둘 다 추천)')).toBeNull()
    expect(screen.queryByText('사주·점성이란?')).toBeNull()
    expect(screen.queryByText('사주·점성 궁합이란?')).toBeNull()
  })

  it('choice labels are self-describing (no separate caption needed)', () => {
    render(<DataSourceToggles sources={{ saju: true, astro: true }} onChange={vi.fn()} lang="ko" />)
    expect(screen.getByText('사주+점성')).toBeTruthy()
    expect(screen.getByText('사주만')).toBeTruthy()
    expect(screen.getByText('점성만')).toBeTruthy()
  })

  // 예전 체크박스 함정: 둘 다 켜진 상태에서 '점성'을 누르면 점성이 *꺼져* 사주만 답이 나왔다.
  // 이제 세 갈래 라디오라 누른 칩이 곧 범위다.
  it('picking "Astrology only" from both gives astro-only (no checkbox trap)', () => {
    const onChange = vi.fn()
    render(
      <DataSourceToggles sources={{ saju: true, astro: true }} onChange={onChange} lang="en" />
    )
    expect(screen.queryAllByRole('checkbox')).toHaveLength(0)
    const radios = screen.getAllByRole('radio') as HTMLInputElement[]
    expect(radios).toHaveLength(3)
    expect(radios.map((r) => r.checked)).toEqual([true, false, false])
    fireEvent.click(screen.getByLabelText('Astrology only'))
    expect(onChange).toHaveBeenCalledWith({ saju: false, astro: true })
  })

  it('picking "Saju only" and back to both', () => {
    const onChange = vi.fn()
    const { rerender } = render(
      <DataSourceToggles sources={{ saju: true, astro: true }} onChange={onChange} lang="en" />
    )
    fireEvent.click(screen.getByLabelText('Saju only'))
    expect(onChange).toHaveBeenLastCalledWith({ saju: true, astro: false })
    rerender(
      <DataSourceToggles sources={{ saju: true, astro: false }} onChange={onChange} lang="en" />
    )
    expect((screen.getByLabelText('Saju only') as HTMLInputElement).checked).toBe(true)
    fireEvent.click(screen.getByLabelText('Saju + Astrology'))
    expect(onChange).toHaveBeenLastCalledWith({ saju: true, astro: true })
  })

  it('reflects the current scope and never emits an empty selection', () => {
    const onChange = vi.fn()
    render(
      <DataSourceToggles sources={{ saju: false, astro: true }} onChange={onChange} lang="ko" />
    )
    expect((screen.getByLabelText('점성만') as HTMLInputElement).checked).toBe(true)
    fireEvent.click(screen.getByLabelText('점성만')) // 이미 고른 칩 — 바뀌는 것 없음
    expect(onChange).not.toHaveBeenCalled()
    fireEvent.click(screen.getByLabelText('사주만'))
    for (const [next] of onChange.mock.calls) expect(next.saju || next.astro).toBe(true)
  })

  it('two groups on one page do not share a radio name', () => {
    render(
      <>
        <DataSourceToggles sources={{ saju: true, astro: true }} onChange={vi.fn()} lang="en" />
        <DataSourceToggles sources={{ saju: false, astro: true }} onChange={vi.fn()} lang="en" />
      </>
    )
    const names = new Set((screen.getAllByRole('radio') as HTMLInputElement[]).map((r) => r.name))
    expect(names.size).toBe(2)
  })

  it('EN info tip names the three choices, not checkboxes', () => {
    render(
      <DataSourceToggles
        sources={{ saju: true, astro: true }}
        onChange={vi.fn()}
        lang="en"
        showInfo
      />
    )
    fireEvent.click(screen.getByText('What’s this?'))
    expect(
      screen.getByText(
        'Choose Saju + Astrology, Saju only, or Astrology only for this reading. For the fullest reading, we recommend Saju + Astrology.'
      )
    ).toBeTruthy()
    expect(document.body.textContent).not.toMatch(/checkbox/i)
  })
})
