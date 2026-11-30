'use client'

import { Fragment, useEffect, useId, useState } from 'react'
import styles from './BirthInfoModal.module.css'
import {
  saveBirthInfo,
  getStoredBirthInfo,
  clearBirthInfo,
  normGender,
  timeToState,
  type StoredBirthInfo,
} from '@/lib/birth/storage'
import {
  BirthInfoFields,
  birthFieldIds,
  type BirthFieldKey,
  type BirthFieldsPatch,
} from '@/components/birth/BirthInfoFields'
import ElementTile from '@/components/v9/ElementTile'
import Notice from '@/components/v9/Notice'
import V9Button from '@/components/v9/V9Button'
import V9Sheet from '@/components/v9/V9Sheet'
import { V9_BIRTH_FIELD_CLASSES, V9_BIRTH_SHEET_CLASSES } from '@/components/v9/v9Fields'
import { FIELDS, MISSING_ITEMS, SHEET, pick, type Lang } from './birthCopy'

/** 시트 입력칸 = v9 칸 모양 + 시트 모양 키(fieldset · 라디오 알약 · 표지 · 도시 안내 줄). */
const FIELD_CLASSES = { ...V9_BIRTH_FIELD_CLASSES, ...V9_BIRTH_SHEET_CLASSES }
/** BirthInfoFields 의 칸 id 접두(기본값) — 'Still needed' 단추가 이 id 로 칸에 포커스를 옮긴다. */
const FIELD_ID_PREFIX = 'birth'

interface BirthInfoModalProps {
  open: boolean
  initial: StoredBirthInfo | null
  onClose: () => void
  onSaved: (info: StoredBirthInfo) => void
  // 저장된 생년월일을 삭제했을 때 — 부모가 상태를 비우고 모달을 닫는다.
  onDeleted?: () => void
  locale?: 'ko' | 'en'
  // false 면 내 프로필/localStorage 에 저장하지 않고 입력값만 onSaved 로 넘긴다.
  // "다른 사람으로 보기"(임시 조회)처럼 내 정체성을 덮어쓰면 안 되는 경우용.
  // 기본 true — 기존 "내 정보 저장" 동작.
  persist?: boolean
  // 헤더/버튼 카피 커스터마이즈 (예: '이 사람으로 보기').
  title?: string
  submitLabel?: string
  // true 면 initial 이 없을 때 내 저장 정보(getStoredBirthInfo)로 prefill 하지
  // 않고 빈 폼으로 연다. "다른 사람으로 보기"(임시 조회)에서 내 생년월일이 미리
  // 채워져 있으면 안 되므로 — 빈 폼 + '저장된 정보 불러오기'로 지인을 고른다.
  startBlank?: boolean
}

interface LoadOption {
  key: string
  label: string
  sub?: string
  name: string
  birthDate: string
  birthTime: string
  timeUnknown: boolean
  gender: 'male' | 'female' | ''
  city: string
  // 출생지 좌표/타임존 — 있으면 불러오기 시 같이 복원해 "도시 다시 선택"
  // 요구 없이 바로 유효해진다. 없으면(구버전 데이터) null → 도시 재선택 안내.
  latitude?: number | null
  longitude?: number | null
  timeZone?: string | null
}

/**
 * 출생 정보 시트(S3, 브리프 §3.4 · 시안 Birth9) — 홈(/?openBirth=1 · 카드 CTA · 수정), BirthGate(손님
 * /calendar · /destiny · /integrated-report), 운명 상담사(내 정보 수정 · 다른 사람으로 보기 · 정보 없이
 * 보내기)가 같은 시트를 연다. 390 은 거의 전체 높이 바닥 시트, 데스크톱은 480px 가운데 카드(V9Sheet —
 * 막기 아님: 닫기 · Esc · 막 누르기로 닫힌다, 막엔 backdrop-filter 가 없다).
 *
 * 바뀐 것은 껍데기 · 클래스 · 문구뿐이다. 저장 규약은 그대로: saveBirthInfo(localStorage, 내부 표기
 * effectiveTime '00:00'), timeToState 세 갈래 시드, 프로필 PATCH(시간 모름 = birthTime null +
 * birthTimeUnknown true, '00:00' + false = 실제 자정 출생), 저장 검사(생년월일 · 성별 · 시간 또는 모름 ·
 * 친 도시는 목록에서 고름). 빈 칸이 있으면 저장을 막고 'Still needed: …' 알림 줄(항목마다 그 칸으로 가는
 * 단추) + 칸마다 mono 'Missing' 표지를 보이고 첫 빈 칸에 포커스를 옮긴다.
 */
export default function BirthInfoModal({
  open,
  initial,
  onClose,
  onSaved,
  onDeleted,
  locale = 'ko',
  persist = true,
  title,
  submitLabel,
  startBlank = false,
}: BirthInfoModalProps) {
  const lang: Lang = locale
  const subId = useId()
  const loadId = useId()
  // initial 이 안 넘어와도(메인 '생년월일 입력하세요' CTA 처럼) 저장된 내
  // 생년월일이 있으면 그걸로 폼을 채운다 — "매번 비어 보임" 회귀 fix.
  // 단 startBlank("다른 사람으로 보기")면 내 정보로 채우지 않고 빈 폼으로 둔다.
  const seed = initial ?? (startBlank ? null : getStoredBirthInfo())
  const [name, setName] = useState(seed?.name || '')
  const [birthDate, setBirthDate] = useState(seed?.birthDate || '')
  // tri-state SSOT(timeToState) — 명시 플래그가 있으면 신뢰(false + '00:00' =
  // 실제 자정 출생으로 시각 유지), 레거시(플래그 없음)의 '00:00' 은 미상.
  const seededTime = timeToState(seed?.birthTime, seed?.birthTimeUnknown)
  const [birthTime, setBirthTime] = useState(seededTime.birthTime)
  // Default to "time known" for new users so the time input is enabled —
  // 시드가 없거나 시각이 빈 값이면 미상 체크 대신 빈 입력으로 시작.
  const [timeUnknown, setTimeUnknown] = useState(
    seed?.birthTimeUnknown === true || (!!seed?.birthTime && seededTime.timeUnknown)
  )
  const [gender, setGender] = useState<'male' | 'female' | ''>(seed?.gender || '')
  const [city, setCity] = useState(seed?.city || '')
  // 사용자가 [저장하고 시작] 눌렀는데 isValid=false 일 때 어느 필드가
  // 비었는지 inline 안내(알림 줄 + 칸 표지). silent disabled 회귀 fix. 다 채우는 즉시 사라짐.
  const [triedSave, setTriedSave] = useState(false)

  // Coordinates + timezone resolved from the city picker. Persisted so the
  // counselor / calendar / fortune chain can compute the hour pillar and
  // houses against the actual birth place instead of silently falling back
  // to Seoul. Reset every time the user retypes the city (see applyPatch).
  const [latitude, setLatitude] = useState<number | null>(
    typeof seed?.latitude === 'number' ? seed.latitude : null
  )
  const [longitude, setLongitude] = useState<number | null>(
    typeof seed?.longitude === 'number' ? seed.longitude : null
  )
  const [timeZone, setTimeZone] = useState<string | null>(seed?.timeZone || null)

  // 빠진 필드를 채우는 순간 안내가 사라지게. city + latitude 도 같이 — 사용자가
  // 자동완성에서 도시를 고르면 lat 가 채워지면서 안내 자동 사라짐.
  useEffect(() => {
    if (!triedSave) return
    const stillMissing =
      !birthDate ||
      (gender !== 'male' && gender !== 'female') ||
      (!timeUnknown && !birthTime) ||
      (Boolean(city.trim()) && latitude == null)
    if (!stillMissing) setTriedSave(false)
  }, [triedSave, birthDate, gender, timeUnknown, birthTime, city, latitude])

  // 불러오기 — 내 정보 + 등록된 지인(네이티브 select). 고른 항목을 select 에 남긴다.
  const [loadedKey, setLoadedKey] = useState('')
  const [options, setOptions] = useState<LoadOption[]>([])

  useEffect(() => {
    if (!open) return
    let cancelled = false

    // 즉시: 로컬 저장본이 있으면 '내 정보'를 먼저 노출해 "불러오기" 버튼이
    // 네트워크(프로필/지인)를 기다리지 않고 바로 뜨게 한다. 아래 collect 가
    // DB 프로필·지인으로 enrich/replace.
    const localSeed = getStoredBirthInfo()
    if (localSeed?.birthDate) {
      setOptions([
        {
          key: 'me',
          label: pick(SHEET.me, lang),
          name: localSeed.name || '',
          birthDate: localSeed.birthDate,
          ...timeToState(localSeed.birthTime, localSeed.birthTimeUnknown),
          gender: localSeed.gender || '',
          city: localSeed.city || '',
          latitude: localSeed.latitude ?? null,
          longitude: localSeed.longitude ?? null,
          timeZone: localSeed.timeZone ?? null,
        },
      ])
    }

    const collect = async () => {
      const opts: LoadOption[] = []

      // 내 정보 — DB 프로필 우선, 없으면 로컬 저장본
      try {
        const res = await fetch('/api/me/profile')
        if (res.ok) {
          const data = await res.json()
          const u = data?.user
          if (u && (u.birthDate || u.birthTime)) {
            opts.push({
              key: 'me',
              label: pick(SHEET.me, lang),
              sub: u.name || undefined,
              name: u.name || '',
              birthDate: u.birthDate || '',
              // DB 명시 플래그(tri-state) — 실제 자정 출생('00:00' + false) 보존.
              ...timeToState(u.birthTime, u.birthTimeUnknown),
              gender: normGender(u.gender),
              city: u.birthCity || '',
              latitude: u.latitude ?? null,
              longitude: u.longitude ?? null,
              timeZone: u.tzId ?? null,
            })
          }
        }
      } catch {
        /* guest or offline — fall back below */
      }
      if (!opts.some((o) => o.key === 'me')) {
        const local = getStoredBirthInfo()
        if (local?.birthDate) {
          opts.push({
            key: 'me',
            label: pick(SHEET.me, lang),
            name: local.name || '',
            birthDate: local.birthDate,
            ...timeToState(local.birthTime, local.birthTimeUnknown),
            gender: local.gender || '',
            city: local.city || '',
            latitude: local.latitude ?? null,
            longitude: local.longitude ?? null,
            timeZone: local.timeZone ?? null,
          })
        }
      }

      // 등록된 지인
      try {
        const res = await fetch('/api/me/circle?limit=50')
        if (res.ok) {
          const data = await res.json()
          const people = data?.data?.people
          if (Array.isArray(people)) {
            for (const p of people) {
              if (!p?.name) continue
              opts.push({
                key: `circle-${p.id}`,
                label: p.name,
                sub: p.relation || undefined,
                name: p.name || '',
                birthDate: p.birthDate || '',
                ...timeToState(p.birthTime, p.birthTimeUnknown),
                gender: normGender(p.gender),
                city: p.birthCity || '',
                latitude: p.latitude ?? null,
                longitude: p.longitude ?? null,
                timeZone: p.tzId ?? p.timezone ?? null,
              })
            }
          }
        }
      } catch {
        /* ignore */
      }

      if (!cancelled) setOptions(opts)
    }

    void collect()
    return () => {
      cancelled = true
    }
  }, [open, lang])

  const applyPatch = (patch: BirthFieldsPatch) => {
    if (patch.birthDate !== undefined) setBirthDate(patch.birthDate)
    if (patch.birthTime !== undefined) setBirthTime(patch.birthTime)
    if (patch.timeUnknown !== undefined) setTimeUnknown(patch.timeUnknown)
    if (patch.gender !== undefined) setGender(patch.gender)
    if (patch.city !== undefined) setCity(patch.city)
    // BirthInfoFields nulls these out when the user retypes (city = string,
    // coords = null) and fills them in when the user picks a suggestion.
    // Mirror exactly so a stale "Seoul" tz never sticks to a re-typed city.
    if (patch.latitude !== undefined) setLatitude(patch.latitude)
    if (patch.longitude !== undefined) setLongitude(patch.longitude)
    if (patch.timeZone !== undefined) setTimeZone(patch.timeZone)
  }

  const applyOption = (o: LoadOption) => {
    if (o.name) setName(o.name)
    setBirthDate(o.birthDate)
    setBirthTime(o.birthTime)
    setTimeUnknown(o.timeUnknown)
    setGender(o.gender)
    setCity(o.city)
    // 저장된 좌표/타임존이 있으면 복원 → 도시가 바로 "설정됨"으로 인정되어
    // "도시 목록에서 선택" 안내가 안 뜬다. 좌표가 없는(구버전) 옵션이면 null 로
    // 두어 사용자가 dropdown 에서 다시 골라 좌표를 채우도록 유도한다.
    setLatitude(o.latitude ?? null)
    setLongitude(o.longitude ?? null)
    setTimeZone(o.timeZone ?? null)
    setLoadedKey(o.key)
  }

  const effectiveTime = timeUnknown ? '00:00' : birthTime
  // 도시 입력은 됐는데 좌표가 비어 있음 = 사용자가 자동완성 dropdown 에서 안
  // 고르고 텍스트만 친 상태. 이대로 저장하면 사주 엔진이 server-default tz 로
  // 잘못 계산. 도시 자체는 선택 사항이라 비어도 OK 지만, 비어 있지 않으면
  // 좌표까지 짝지어야 한다.
  const cityNeedsPick = Boolean(city.trim() && latitude == null)
  const isValid = Boolean(
    birthDate && (gender === 'male' || gender === 'female') && effectiveTime && !cityNeedsPick
  )

  // 어느 필드가 비었는지 — 버튼 클릭 시 안내용. 이전엔 isValid=false 면 버튼
  // 자체가 silently disabled 라 사용자가 "왜 저장 안 됨" 모르고 이탈했다.
  // 이제 버튼은 항상 누를 수 있고, missing 이 있으면 inline 안내. 순서 = 화면 순서
  // (첫 빈 칸에 포커스). 검사 자체는 위 isValid 와 같은 네 조건이다.
  const missingKeys: BirthFieldKey[] = []
  if (!birthDate) missingKeys.push('date')
  if (!effectiveTime) missingKeys.push('time')
  if (gender !== 'male' && gender !== 'female') missingKeys.push('gender')
  if (cityNeedsPick) missingKeys.push('city')
  const showMissing = triedSave && !isValid
  const invalid = showMissing
    ? Object.fromEntries(missingKeys.map((k) => [k, true] as const))
    : undefined

  // 빈 칸으로 포커스 — 날짜는 아직 안 고른 첫 칸(년 · 월 · 일), 성별은 첫 라디오.
  const focusField = (key: BirthFieldKey) => {
    const ids = birthFieldIds(FIELD_ID_PREFIX)
    let target: HTMLElement | null = null
    if (key === 'date') {
      const parts = [ids.year, ids.month, ids.day].map(
        (i) => document.getElementById(i) as HTMLSelectElement | null
      )
      target = parts.find((el) => el && !el.value) ?? parts[0]
    } else {
      target = document.getElementById(key === 'gender' ? ids.genderFemale : ids[key])
    }
    target?.focus()
  }

  const handleSave = async () => {
    if (!isValid) {
      setTriedSave(true)
      if (missingKeys[0]) focusField(missingKeys[0])
      return
    }
    setTriedSave(false)
    const trimmedName = name.trim()
    const trimmedCity = city.trim() || undefined
    // Only persist coords/tz when the city is still present. Clearing the
    // city must also clear them so a stale resolution doesn't outlive the
    // text it was tied to.
    const lat = trimmedCity && typeof latitude === 'number' ? latitude : undefined
    const lon = trimmedCity && typeof longitude === 'number' ? longitude : undefined
    const tz = trimmedCity && timeZone ? timeZone : undefined
    const payload = {
      name: trimmedName || undefined,
      birthDate,
      birthTime: effectiveTime,
      birthTimeUnknown: timeUnknown,
      gender: gender as 'male' | 'female',
      city: trimmedCity,
      latitude: lat,
      longitude: lon,
      timeZone: tz,
    }
    // persist=false ("다른 사람으로 보기") 면 내 프로필/localStorage 를 건드리지
    // 않고 입력값만 부모로 넘긴다 — 내 정체성을 덮어쓰면 안 되므로.
    if (persist) {
      saveBirthInfo(payload)
      // Sync to DB so /api/me/profile (the counselor route's fallback
      // source — useCounselorData reads it, localStorage is ignored)
      // sees the new value. Without this, logged-in users who change
      // their birth info here keep getting the old DB value in
      // counselor sessions. Guest users get 401; swallow — localStorage
      // is enough for them. Server only persists tzId + birthCity (no
      // lat/lon column yet) so coords stay client-side.
      try {
        await fetch('/api/me/profile', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ...(trimmedName ? { name: trimmedName } : {}),
            birthDate,
            birthTime: timeUnknown ? null : effectiveTime,
            // 명시 플래그 — '00:00'(실제 자정 출생)과 "시간 모름"을 DB 에서 구분.
            birthTimeUnknown: timeUnknown,
            gender: gender as 'male' | 'female',
            birthCity: trimmedCity ?? null,
            // 출생지 좌표 — 사주 진태양시 보정이 운세 차트·캘린더·궁합·
            // 운명매치에서 동일하게 적용되도록 함께 저장.
            latitude,
            longitude,
            tzId: tz ?? null,
          }),
        })
      } catch {
        // localStorage already saved; tolerate transient API failures.
      }
    }
    onSaved({ ...payload, savedAt: new Date().toISOString() })
  }

  const handleDelete = async () => {
    const ok = typeof window === 'undefined' || window.confirm(pick(SHEET.deleteConfirm, lang))
    if (!ok) return
    clearBirthInfo()
    // 로그인 사용자는 서버 프로필도 비워야 다음 동기화 때 옛 값이 다시
    // 살아나지 않음. 게스트는 401 — 로컬 삭제로 충분하니 swallow.
    try {
      await fetch('/api/me/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          birthDate: null,
          birthTime: null,
          birthTimeUnknown: null,
          birthCity: null,
          tzId: null,
        }),
      })
    } catch {
      // localStorage already cleared; tolerate transient API failures.
    }
    onDeleted?.()
  }

  const footer = (
    <div className={styles.foot}>
      {showMissing ? (
        <Notice
          locale={lang}
          label={pick(FIELDS.missing, lang)}
          className={styles.notice}
          testId="birth-missing"
        >
          {pick(SHEET.stillNeeded, lang)}{' '}
          {missingKeys.map((k, i) => (
            <Fragment key={k}>
              <button type="button" onClick={() => focusField(k)}>
                {pick(MISSING_ITEMS[k], lang)}
              </button>
              {i === missingKeys.length - 1 ? '.' : ', '}
            </Fragment>
          ))}
        </Notice>
      ) : null}
      <div className={styles.actions}>
        <V9Button variant="line" className={styles.cancel} onClick={onClose}>
          {pick(SHEET.cancel, lang)}
        </V9Button>
        <V9Button variant="dark" arrow className={styles.save} onClick={handleSave}>
          {submitLabel ?? pick(SHEET.save, lang)}
        </V9Button>
      </div>
      {seed?.birthDate ? (
        <V9Button variant="link" className={styles.delete} onClick={handleDelete}>
          {pick(SHEET.delete, lang)}
        </V9Button>
      ) : null}
    </div>
  )

  return (
    <V9Sheet
      open={open}
      onClose={onClose}
      locale={lang}
      eyebrow={pick(SHEET.eyebrow, lang)}
      eyebrowEnd={pick(persist ? SHEET.eyebrowEnd : SHEET.eyebrowEndTemp, lang)}
      title={title ?? pick(SHEET.title, lang)}
      titleSize="lg"
      height="tall"
      width={480}
      describedBy={subId}
      footer={footer}
      testId="birth-sheet"
    >
      {/* 시간 모름은 00:00 으로 계산하지 않는다 — birthTime null + birthTimeUnknown 으로 저장하고
          엔진은 연 · 월 · 일 세 기둥만 읽는다(결정 9, QA COPY-9). 도움말은 체크 바로 아래. */}
      <p id={subId} className={styles.sub}>
        {pick(persist ? SHEET.sub : SHEET.subTemp, lang)}
      </p>

      <div className={styles.body}>
        <PillarSlots locale={lang} hourHidden={timeUnknown} />

        {options.length > 0 && (
          <div className={FIELD_CLASSES.field}>
            <label htmlFor={loadId} className={FIELD_CLASSES.label}>
              {pick(SHEET.load, lang)}
            </label>
            <select
              id={loadId}
              className={FIELD_CLASSES.input}
              value={loadedKey}
              onChange={(e) => {
                const o = options.find((x) => x.key === e.target.value)
                if (o) applyOption(o)
              }}
            >
              <option value="">{pick(SHEET.loadPlaceholder, lang)}</option>
              {options.map((o) => (
                <option key={o.key} value={o.key}>
                  {o.sub ? `${o.label} · ${o.sub}` : o.label}
                </option>
              ))}
            </select>
          </div>
        )}

        <div className={FIELD_CLASSES.field}>
          <div className={FIELD_CLASSES.labelRow}>
            <label htmlFor="birth-info-name" className={FIELD_CLASSES.label}>
              {pick(SHEET.name, lang)}
            </label>
            <span className={FIELD_CLASSES.quietTag}>{pick(FIELDS.optional, lang)}</span>
          </div>
          <input
            id="birth-info-name"
            type="text"
            className={FIELD_CLASSES.input}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={pick(SHEET.namePlaceholder, lang)}
            maxLength={64}
            autoComplete="name"
          />
        </div>

        <BirthInfoFields
          locale={lang}
          idPrefix={FIELD_ID_PREFIX}
          birthDate={birthDate}
          birthTime={birthTime}
          timeUnknown={timeUnknown}
          gender={gender}
          city={city}
          latitude={latitude}
          onChange={applyPatch}
          // v9 칸 모양 — checkboxLabel · helper · 도시 목록까지 넘긴다(빠뜨리면 '출생 시간을 몰라요' 가
          // 어두운 기본 톤으로 돌아간다). 시트 모양: fieldset · 라디오 알약 · 'Missing' 표지.
          classes={FIELD_CLASSES}
          sheet={{ invalid }}
        />
      </div>
    </V9Sheet>
  )
}

/**
 * 기둥 자리(그림, 계산 없음) — 연 · 월 · 일 · 시 네 빈 칸. 시간 모름이면 시주 칸이 점선(ElementTile
 * hidden)으로 바뀌고 'not read' 가 붙는다. 이름은 role="img" 의 aria-label 하나로 읽힌다.
 */
function PillarSlots({ locale, hourHidden }: { locale: Lang; hourHidden: boolean }) {
  const slots = [SHEET.slotYear, SHEET.slotMonth, SHEET.slotDay, SHEET.slotHour]
  return (
    <div
      role="img"
      aria-label={pick(hourHidden ? SHEET.slotsLabelNoHour : SHEET.slotsLabel, locale)}
      className={[styles.slots, locale === 'ko' ? styles.ko : ''].filter(Boolean).join(' ')}
      data-birth-slots={hourHidden ? 'no-hour' : 'four'}
    >
      {slots.map((label, i) => {
        const hidden = hourHidden && i === slots.length - 1
        return (
          <div key={label.en} className={styles.slot}>
            <span className={styles.slotLabel}>{pick(label, locale)}</span>
            {hidden ? (
              <ElementTile hidden size="md" />
            ) : (
              <span className={styles.slotBox} data-slot="empty" />
            )}
            <span className={styles.slotNote}>{hidden ? pick(SHEET.notRead, locale) : null}</span>
          </div>
        )
      })}
    </div>
  )
}
