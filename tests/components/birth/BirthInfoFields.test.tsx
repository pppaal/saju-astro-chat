import React from 'react'
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import { vi, describe, it, expect, beforeEach } from 'vitest'

// useCitySearch reaches out to searchCities (16MB JSON via fetch) + tz-lookup;
// stub it so the form renders deterministically and we can drive suggestions.
const cityState = vi.hoisted(() => ({
  suggestions: [] as any[],
  openSug: false,
}))
const setOpenSug = vi.fn((v: boolean) => {
  cityState.openSug = v
})
const handleCityInputChange = vi.fn()
const handleCitySelect = vi.fn((hit: any) => ({
  ...hit,
  timezone: hit.timezone ?? 'Asia/Seoul',
}))

vi.mock('@/hooks/calendar/useCitySearch', () => ({
  useCitySearch: () => ({
    suggestions: cityState.suggestions,
    selectedCity: null,
    openSug: cityState.openSug,
    isUserTyping: false,
    cityErr: null,
    setOpenSug,
    setSelectedCity: vi.fn(),
    handleCityInputChange,
    handleCitySelect,
  }),
}))

vi.mock('@/lib/cities/formatter', () => ({
  formatCityForDropdown: (name: string, country: string) => `${name}, ${country}`,
}))

import { BirthInfoFields } from '@/components/birth/BirthInfoFields'

function renderFields(overrides: Partial<React.ComponentProps<typeof BirthInfoFields>> = {}) {
  const onChange = vi.fn()
  const props: React.ComponentProps<typeof BirthInfoFields> = {
    locale: 'ko',
    birthDate: '',
    birthTime: '',
    timeUnknown: false,
    gender: '',
    city: '',
    onChange,
    ...overrides,
  }
  const utils = render(<BirthInfoFields {...props} />)
  return { onChange, ...utils }
}

describe('BirthInfoFields', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    cityState.suggestions = []
    cityState.openSug = false
  })

  it('renders Korean labels by default', () => {
    renderFields()
    expect(screen.getByText('생년월일')).toBeInTheDocument()
    expect(screen.getByText('출생 시간')).toBeInTheDocument()
    expect(screen.getByText('성별')).toBeInTheDocument()
    expect(screen.getByText('출생 도시 (선택)')).toBeInTheDocument()
  })

  it('renders English labels when locale=en', () => {
    renderFields({ locale: 'en' })
    expect(screen.getByText('Birth date')).toBeInTheDocument()
    expect(screen.getByText('Birth time')).toBeInTheDocument()
    expect(screen.getByText('Gender')).toBeInTheDocument()
  })

  it('renders the three date selects with year/month/day options', () => {
    renderFields()
    expect(screen.getByLabelText('년')).toBeInTheDocument()
    expect(screen.getByLabelText('월')).toBeInTheDocument()
    expect(screen.getByLabelText('일')).toBeInTheDocument()
  })

  it('emits an ISO birthDate only once year, month and day are all selected', () => {
    const { onChange } = renderFields()
    fireEvent.change(screen.getByLabelText('년'), { target: { value: '1990' } })
    // Year alone → emits '' (partial)
    expect(onChange).toHaveBeenCalledWith({ birthDate: '' })

    onChange.mockClear()
    fireEvent.change(screen.getByLabelText('월'), { target: { value: '5' } })
    expect(onChange).toHaveBeenCalledWith({ birthDate: '' })
  })

  it('emits a full ISO date once all three parts are picked', () => {
    // Drive parent value so the controlled selects keep prior parts.
    let value = ''
    const onChange = vi.fn((patch: any) => {
      if (patch.birthDate !== undefined) value = patch.birthDate
    })
    const { rerender } = render(
      <BirthInfoFields
        locale="ko"
        birthDate={value}
        birthTime=""
        timeUnknown={false}
        gender=""
        city=""
        onChange={onChange}
      />
    )
    fireEvent.change(screen.getByLabelText('년'), { target: { value: '1990' } })
    fireEvent.change(screen.getByLabelText('월'), { target: { value: '5' } })
    fireEvent.change(screen.getByLabelText('일'), { target: { value: '15' } })
    rerender(
      <BirthInfoFields
        locale="ko"
        birthDate={value}
        birthTime=""
        timeUnknown={false}
        gender=""
        city=""
        onChange={onChange}
      />
    )
    expect(onChange).toHaveBeenCalledWith({ birthDate: '1990-05-15' })
  })

  it('hydrates the date selects from an incoming ISO birthDate value', () => {
    renderFields({ birthDate: '1988-12-03' })
    expect((screen.getByLabelText('년') as HTMLSelectElement).value).toBe('1988')
    expect((screen.getByLabelText('월') as HTMLSelectElement).value).toBe('12')
    expect((screen.getByLabelText('일') as HTMLSelectElement).value).toBe('3')
  })

  it('emits birthTime and clears timeUnknown when a time is typed', () => {
    const { onChange } = renderFields()
    const time = document.getElementById('birth-time') as HTMLInputElement
    fireEvent.change(time, { target: { value: '09:30' } })
    expect(onChange).toHaveBeenCalledWith({ birthTime: '09:30', timeUnknown: false })
  })

  it('disables the time input when timeUnknown is true', () => {
    renderFields({ timeUnknown: true })
    const time = document.getElementById('birth-time') as HTMLInputElement
    expect(time).toBeDisabled()
  })

  it('toggles time-unknown checkbox on and clears birthTime', () => {
    const { onChange } = renderFields({ birthTime: '08:00' })
    const checkbox = screen.getByRole('checkbox')
    fireEvent.click(checkbox)
    expect(onChange).toHaveBeenCalledWith({ timeUnknown: true, birthTime: '' })
  })

  it('toggles time-unknown checkbox off', () => {
    const { onChange } = renderFields({ timeUnknown: true })
    fireEvent.click(screen.getByRole('checkbox'))
    expect(onChange).toHaveBeenCalledWith({ timeUnknown: false })
  })

  // 시간 모름 — 라벨 · 늘 보이는 도움말(aria-describedby) · 잠기고 비워지는 시각 칸.
  // 예전 '(use 00:00)' / '(00:00 처리)' 문구는 엔진과 어긋났다: 시간 모름은 정오 앵커 +
  // 세 기둥이고 00:00 으로 읽지 않는다(birthTimeAnchor, 결정 9).
  describe('time unknown choice', () => {
    const EN_HELP =
      "We'll read your year, month and day pillars only. No hour pillar, rising sign or houses."
    const KO_HELP = '연·월·일 세 기둥만 읽어요. 시주, 상승궁, 하우스는 읽지 않아요.'

    it('labels the checkbox in English', () => {
      renderFields({ locale: 'en' })
      expect(screen.getByLabelText("I don't know my birth time")).toHaveAttribute(
        'type',
        'checkbox'
      )
    })

    it('labels the checkbox in Korean', () => {
      renderFields({ locale: 'ko' })
      expect(screen.getByLabelText('출생 시간을 몰라요')).toHaveAttribute('type', 'checkbox')
    })

    it('never shows the old "use 00:00" wording in either locale', () => {
      for (const locale of ['en', 'ko'] as const) {
        const { container, unmount } = renderFields({ locale })
        expect(container.textContent).not.toMatch(/00:00/)
        expect(container.textContent).not.toMatch(/Unknown time|시간 모름/)
        unmount()
      }
    })

    it('shows the helper before the box is ticked and links it with aria-describedby (en)', () => {
      renderFields({ locale: 'en', idPrefix: 'home' })
      const helper = screen.getByText(EN_HELP)
      expect(helper.id).toBe('home-time-unknown-help')
      expect(screen.getByLabelText("I don't know my birth time")).toHaveAttribute(
        'aria-describedby',
        'home-time-unknown-help'
      )
      expect(screen.getByRole('checkbox', { description: EN_HELP })).not.toBeChecked()
    })

    it('keeps the helper visible once ticked (ko)', () => {
      renderFields({ locale: 'ko', timeUnknown: true })
      expect(screen.getByText(KO_HELP)).toBeInTheDocument()
      expect(screen.getByRole('checkbox', { description: KO_HELP })).toBeChecked()
    })

    it('disables and clears the time input while ticked, even if the parent still holds a time', () => {
      // 궁합 폼은 저장 규약상 시간 모름에도 '00:00' 표기를 들고 있을 수 있다.
      renderFields({ locale: 'en', timeUnknown: true, birthTime: '00:00' })
      const time = document.getElementById('birth-time') as HTMLInputElement
      expect(time).toBeDisabled()
      expect(time.value).toBe('')
    })

    it('shows the typed time again when unticked', () => {
      renderFields({ locale: 'en', timeUnknown: false, birthTime: '07:45' })
      const time = document.getElementById('birth-time') as HTMLInputElement
      expect(time).not.toBeDisabled()
      expect(time.value).toBe('07:45')
    })

    it('ticking it clears the time in the patch (saved as no time + unknown flag upstream)', () => {
      const { onChange } = renderFields({ locale: 'en', birthTime: '09:30' })
      fireEvent.click(screen.getByLabelText("I don't know my birth time"))
      expect(onChange).toHaveBeenCalledWith({ timeUnknown: true, birthTime: '' })
    })

    it('applies the checkboxLabel and helper classes the form passes', () => {
      renderFields({
        locale: 'en',
        classes: { checkboxLabel: 'cb-label-x', helper: 'helper-x' },
      })
      expect(screen.getByText(EN_HELP)).toHaveClass('helper-x')
      expect(screen.getByLabelText("I don't know my birth time").closest('label')).toHaveClass(
        'cb-label-x'
      )
    })
  })

  it('emits gender selection', () => {
    const { onChange } = renderFields()
    fireEvent.change(screen.getByLabelText('성별'), { target: { value: 'female' } })
    expect(onChange).toHaveBeenCalledWith({ gender: 'female' })
  })

  it('calls onChange with cleared coords and delegates to hook on city typing', () => {
    const { onChange } = renderFields()
    const city = document.getElementById('birth-city') as HTMLInputElement
    fireEvent.change(city, { target: { value: 'Seo' } })
    expect(onChange).toHaveBeenCalledWith({
      city: 'Seo',
      latitude: null,
      longitude: null,
      timeZone: null,
    })
    expect(handleCityInputChange).toHaveBeenCalledWith('Seo')
  })

  it('does not render the city field when showCity is false', () => {
    renderFields({ showCity: false })
    expect(document.getElementById('birth-city')).toBeNull()
  })

  it('shows the timezone warning when city is filled but latitude is null', () => {
    renderFields({ city: 'Seoul', latitude: null })
    expect(screen.getByText(/목록에서 도시를 선택해 주세요/)).toBeInTheDocument()
  })

  it('does not show the warning when latitude is undefined (untracked)', () => {
    renderFields({ city: 'Seoul', latitude: undefined })
    expect(screen.queryByText(/목록에서 도시를 선택/)).not.toBeInTheDocument()
  })

  it('renders city suggestions and fires selection', async () => {
    cityState.suggestions = [
      { name: 'Seoul', country: 'KR', lat: 37.5, lon: 127, displayKr: '서울, 대한민국' },
    ]
    cityState.openSug = true
    const { onChange } = renderFields({ city: 'Seo', latitude: null })

    const option = await screen.findByRole('button', { name: '서울, 대한민국' })
    fireEvent.click(option)
    expect(handleCitySelect).toHaveBeenCalled()
    await waitFor(() => {
      expect(onChange).toHaveBeenCalledWith(
        expect.objectContaining({ latitude: 37.5, longitude: 127 })
      )
    })
    expect(setOpenSug).toHaveBeenCalledWith(false)
  })

  // A16 — 출생 도시 '모름' 체크박스는 cityUnknown 을 넘긴 폼(궁합 picker)에만 있다.
  describe('city unknown choice (opt-in)', () => {
    it('is absent unless the form passes cityUnknown (main form, profile, circle unchanged)', () => {
      renderFields({ locale: 'en' })
      expect(screen.queryByLabelText("I don't know the birth city")).toBeNull()
      expect(screen.getAllByRole('checkbox')).toHaveLength(1) // time unknown only
    })

    it('renders the EN label when offered', () => {
      renderFields({ locale: 'en', cityUnknown: false })
      expect(screen.getByLabelText("I don't know the birth city")).not.toBeChecked()
      expect(screen.getByText('Birth city (optional)')).toBeInTheDocument()
    })

    it('renders the KO label when offered', () => {
      renderFields({ locale: 'ko', cityUnknown: false })
      expect(screen.getByLabelText('출생 도시 모름')).toBeInTheDocument()
    })

    it('ticking it clears city, coordinates and timezone and closes suggestions', () => {
      const { onChange } = renderFields({ locale: 'en', cityUnknown: false, city: 'Seo' })
      fireEvent.click(screen.getByLabelText("I don't know the birth city"))
      expect(onChange).toHaveBeenCalledWith({
        cityUnknown: true,
        city: '',
        latitude: null,
        longitude: null,
        timeZone: null,
      })
      expect(setOpenSug).toHaveBeenCalledWith(false)
    })

    it('unticking it only clears the flag', () => {
      const { onChange } = renderFields({ locale: 'en', cityUnknown: true })
      fireEvent.click(screen.getByLabelText("I don't know the birth city"))
      expect(onChange).toHaveBeenCalledWith({ cityUnknown: false })
    })

    it('while ticked: city input locked, honest note shown, no pick-a-city warning', () => {
      renderFields({ locale: 'en', cityUnknown: true, city: '', latitude: null })
      expect(document.getElementById('birth-city')).toBeDisabled()
      expect(screen.getByText(/the Ascendant and houses are left out/)).toBeInTheDocument()
      expect(screen.queryByText(/Please pick a city from the list/)).toBeNull()
    })

    it('typed but not picked still shows the pick-a-city warning when not ticked', () => {
      renderFields({ locale: 'en', cityUnknown: false, city: 'Seo', latitude: null })
      expect(screen.getByText(/Please pick a city from the list/)).toBeInTheDocument()
      expect(document.getElementById('birth-city')).not.toBeDisabled()
    })
  })

  // v9 출생 시트 모양(S3) — 넘긴 폼만 바뀐다. 값 · 패치는 예전 모양과 똑같다.
  describe('sheet layout (v9 birth sheet)', () => {
    const sheetClasses = {
      fieldset: 'fs-x',
      legend: 'lg-x',
      labelRow: 'row-x',
      tag: 'tag-x',
      quietTag: 'quiet-x',
      segment: 'seg-x',
      segmentOption: 'opt-x',
      srOnly: 'sr-x',
      helper: 'help-x',
      warning: 'warn-x',
    }

    it('groups the date in a fieldset + legend; the three comboboxes keep Year/Month/Day and are required', () => {
      renderFields({ locale: 'en', sheet: {}, classes: sheetClasses })
      const group = screen.getByRole('group', { name: 'Birth date' })
      expect(group.tagName).toBe('FIELDSET')
      expect(group).toHaveClass('fs-x')
      for (const name of ['Year', 'Month', 'Day']) {
        const box = within(group).getByRole('combobox', { name })
        expect(box).toHaveAttribute('aria-required', 'true')
        expect(box).not.toHaveAttribute('aria-invalid')
      }
    })

    it('gender is a radiogroup (Female, Male) with its helper; picking emits the same patch', () => {
      const { onChange } = renderFields({ locale: 'en', sheet: {}, classes: sheetClasses })
      const group = screen.getByRole('radiogroup', { name: 'Gender' })
      expect(group).toHaveAttribute('aria-required', 'true')
      expect(group).toHaveAccessibleDescription('Sets the direction of your 10-year cycles.')
      const radios = within(group).getAllByRole('radio')
      expect(radios.map((r) => r.getAttribute('value'))).toEqual(['female', 'male'])
      expect(screen.queryByRole('combobox', { name: 'Gender' })).toBeNull()
      fireEvent.click(screen.getByRole('radio', { name: 'Male' }))
      expect(onChange).toHaveBeenCalledWith({ gender: 'male' })
    })

    it('shows the picked gender as checked', () => {
      renderFields({ locale: 'ko', sheet: {}, gender: 'female' })
      expect(screen.getByRole('radio', { name: '여성' })).toBeChecked()
      expect(screen.getByRole('radio', { name: '남성' })).not.toBeChecked()
    })

    it('puts the unknown-time helper right under the checkbox, inside the birth-time field', () => {
      renderFields({ locale: 'en', sheet: {}, classes: sheetClasses })
      const box = screen.getByLabelText("I don't know my birth time")
      const helper = screen.getByText(
        "We'll read your year, month and day pillars only. No hour pillar, rising sign or houses."
      )
      expect(box.closest('label')?.nextElementSibling).toBe(helper)
      expect(helper.parentElement).toBe(document.getElementById('birth-time')?.parentElement)
      expect(box).toHaveAttribute('aria-describedby', helper.id)
    })

    it('time is required unless unknown; unknown shows a quiet "Hour not read" tag', () => {
      const { unmount } = renderFields({ locale: 'en', sheet: {}, classes: sheetClasses })
      expect(document.getElementById('birth-time')).toHaveAttribute('aria-required', 'true')
      expect(screen.queryByText('Hour not read')).toBeNull()
      unmount()
      renderFields({ locale: 'en', sheet: {}, classes: sheetClasses, timeUnknown: true })
      expect(document.getElementById('birth-time')).not.toHaveAttribute('aria-required')
      const tag = screen.getByText('Hour not read')
      expect(tag).toHaveClass('quiet-x')
      expect(tag).toHaveAttribute('aria-hidden', 'true')
    })

    it('invalid fields get aria-invalid and an ink "Missing" tag (empty date parts only)', () => {
      renderFields({
        locale: 'en',
        classes: sheetClasses,
        city: 'Seo',
        latitude: null,
        sheet: { invalid: { date: true, time: true, gender: true, city: true } },
      })
      fireEvent.change(screen.getByRole('combobox', { name: 'Year' }), {
        target: { value: '1990' },
      })
      expect(screen.getByRole('combobox', { name: 'Year' })).not.toHaveAttribute('aria-invalid')
      expect(screen.getByRole('combobox', { name: 'Month' })).toHaveAttribute(
        'aria-invalid',
        'true'
      )
      const time = document.getElementById('birth-time')!
      expect(time).toHaveAttribute('aria-invalid', 'true')
      expect(time).toHaveAccessibleDescription('Missing')
      expect(screen.getByRole('radiogroup', { name: 'Gender' })).toHaveAttribute(
        'aria-invalid',
        'true'
      )
      const city = document.getElementById('birth-city')!
      expect(city).toHaveAttribute('aria-invalid', 'true')
      expect(city).toHaveAccessibleDescription(
        'Missing Pick your city from the list so we use the right time zone.'
      )
      const tags = screen.getAllByText('Missing')
      expect(tags).toHaveLength(4)
      for (const t of tags) expect(t).toHaveClass('tag-x')
    })

    it('city: Optional tag + always-visible helper instead of the amber pick-a-city warning', () => {
      renderFields({ locale: 'en', sheet: {}, classes: sheetClasses, city: 'Seo', latitude: null })
      expect(screen.getByLabelText('Birth city')).toBe(document.getElementById('birth-city'))
      expect(screen.getByText('Optional')).toHaveClass('quiet-x')
      expect(
        screen.getByText('Pick your city from the list so we use the right time zone.')
      ).toHaveClass('help-x')
      expect(screen.queryByText(/Please pick a city from the list/)).toBeNull()
    })

    it('without `sheet` the layout is unchanged (label + select gender, no fieldset)', () => {
      renderFields({ locale: 'en' })
      expect(screen.queryByRole('group', { name: 'Birth date' })).toBeNull()
      expect(screen.queryByRole('radiogroup')).toBeNull()
      expect(screen.getByLabelText('Gender').tagName).toBe('SELECT')
      expect(screen.getByRole('combobox', { name: 'Year' })).not.toHaveAttribute('aria-required')
    })

    it('the pick-a-city warning and the city-unknown note take the note/warning classes', () => {
      const { unmount } = renderFields({
        locale: 'en',
        classes: { warning: 'warn-x' },
        city: 'Seo',
        latitude: null,
      })
      expect(screen.getByText(/Please pick a city from the list/)).toHaveClass('warn-x')
      unmount()
      renderFields({ locale: 'en', classes: { note: 'note-x' }, cityUnknown: true })
      expect(screen.getByText(/the Ascendant and houses are left out/)).toHaveClass('note-x')
    })
  })

  it('respects a custom idPrefix', () => {
    renderFields({ idPrefix: 'profile' })
    expect(document.getElementById('profile-time')).toBeInTheDocument()
    expect(document.getElementById('profile-gender')).toBeInTheDocument()
  })
})
