'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { ChevronDown, Download } from 'lucide-react'
import styles from './BirthInfoModal.module.css'
import {
  saveBirthInfo,
  getStoredBirthInfo,
  clearBirthInfo,
  normGender,
  timeToState,
  type StoredBirthInfo,
} from '../birthInfoStorage'
import { BirthInfoFields, type BirthFieldsPatch } from '@/components/birth/BirthInfoFields'
import { useDialog } from '@/components/site/useDialog'
import { useFocusTrap } from '@/hooks/useFocusTrap'
import { josa } from '@/lib/utils/josa'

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
  // false = 서버가 이미 비로그인으로 판정(캘린더·운명 게이트). 로그인 전용
  // API(/api/me/profile·/api/me/circle)를 부르지 않는다 — 매번 401 콘솔 오류
  // 4~5개가 찍히던 문제(감사 ui-run-21). 생략하면 모름 → 기존처럼 부른다.
  signedIn?: boolean
  // 폼 위 안내 한 줄 — 예: 저장된 정보로 화면을 만들지 못해 자동 이동 대신 폼을 보여 줄 때(BirthStart).
  notice?: string
  // ── 아래는 모두 선택(opt-in) — 넘기지 않으면 예전 그대로. 처음 온 /calendar(성장 계획 #4)가 쓴다. ──
  // true = 화면을 덮는 대화창이 아니라 페이지 안의 카드(위에 예시 달력을 보여 줄 수 있게).
  // 포커스 가두기 · 바깥 클릭 닫기 · aria-modal 이 없다. 화면 아래 안내 카드(첫 방문 쿠키 배너 ·
  // 앱 설치 안내)는 대화창일 때처럼 이 카드가 떠 있는 동안 비켜 선다(data-bottom-cards-aside, globals.css).
  inline?: boolean
  // 제목 아래 한 줄을 바꾼다(기본: '한 번 입력하면 모든 서비스에서…').
  subtitle?: string
  // true = 이름 칸을 맨 아래로(생년월일이 먼저). 라벨에 '(선택)'을 단다.
  nameLast?: boolean
  // 출생 도시 예시 · 성별을 묻는 이유 한 줄 — BirthInfoFields 로 그대로 넘긴다.
  cityPlaceholder?: string
  genderNote?: string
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
 * 열려 있는 동안만 창을 만든다. 칸은 창이 만들어질 때 한 번 채워지는데, 페이지는 닫힌 창도 트리에 두고 있어
 * 미리 만들면 그 뒤에 도착하거나 고쳐진 생일 대신 빈 칸 · 옛 값이 열리고, 저장하면 그걸로 덮어썼다.
 */
export default function BirthInfoModal(props: BirthInfoModalProps) {
  const { open } = props
  if (!open) return null
  return <BirthInfoWindow {...props} />
}

function BirthInfoWindow({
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
  signedIn,
  notice,
  inline = false,
  subtitle,
  nameLast = false,
  cityPlaceholder,
  genderNote,
}: BirthInfoModalProps) {
  const isKo = locale === 'ko'
  const accountApis = signedIn !== false
  // 페이지 안 카드(inline)는 대화창이 아니라 포커스를 가두지 않는다.
  const trapRef = useFocusTrap(open && !inline)
  const { ask, dialog } = useDialog(locale)
  // initial 이 안 넘어와도(메인 '생년월일 입력하세요' CTA 처럼) 저장된 내
  // 생년월일이 있으면 그걸로 폼을 채운다 — "매번 비어 보임" 회귀 fix.
  // 단 startBlank("다른 사람으로 보기")면 내 정보로 채우지 않고 빈 폼으로 둔다.
  const [seed] = useState(() => initial ?? (startBlank ? null : getStoredBirthInfo()))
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
  // 비었는지 inline 안내. silent disabled 회귀 fix. 채우는 즉시 사라짐.
  const [missingNotice, setMissingNotice] = useState<string | null>(null)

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
    if (!missingNotice) return
    const stillMissing =
      !birthDate ||
      (gender !== 'male' && gender !== 'female') ||
      (!timeUnknown && !birthTime) ||
      (Boolean(city.trim()) && latitude == null)
    if (!stillMissing) setMissingNotice(null)
  }, [missingNotice, birthDate, gender, timeUnknown, birthTime, city, latitude])

  // 불러오기 — 내 정보 + 등록된 지인
  const [loadOpen, setLoadOpen] = useState(false)
  // 지인을 불러왔으면 칸의 값은 그 사람 것 — 이번에만 쓰고 내 정보(계정 · 이 기기)는 그대로 둔다.
  const [someoneElse, setSomeoneElse] = useState(false)
  const savesMine = persist && !someoneElse
  const [options, setOptions] = useState<LoadOption[]>([])
  // 칸을 하나라도 고치거나 불러왔나 — 그 뒤로는 늦게 온 계정의 생일로 바꾸지 않는다.
  const touchedRef = useRef(false)

  // 칸을 저장된 한 사람의 값으로 바꾼다 — '불러오기', 그리고 계정의 생일로 채울 때(collect).
  const fill = useCallback((o: Omit<LoadOption, 'key' | 'label'>) => {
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
  }, [])

  useEffect(() => {
    let cancelled = false

    // 즉시: 로컬 저장본이 있으면 '내 정보'를 먼저 노출해 "불러오기" 버튼이
    // 네트워크(프로필/지인)를 기다리지 않고 바로 뜨게 한다. 아래 collect 가
    // DB 프로필·지인으로 enrich/replace.
    const localSeed = getStoredBirthInfo()
    if (localSeed?.birthDate) {
      setOptions([
        {
          key: 'me',
          label: isKo ? '내 정보' : 'My info',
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
      if (accountApis) {
        try {
          const res = await fetch('/api/me/profile')
          if (res.ok) {
            const data = await res.json()
            const u = data?.user
            if (u && (u.birthDate || u.birthTime)) {
              const me: LoadOption = {
                key: 'me',
                label: isKo ? '내 정보' : 'My info',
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
              }
              opts.push(me)
              // 내 정보 창은 손대기 전까지 계정의 생일을 따른다 — 이 기기에 저장본이 없거나(새 폰) 계정보다
              // 오래됐으면, 빈 칸 · 옛 값이 저장되며 계정을 덮어쓴다.
              if (!cancelled && persist && !startBlank && !touchedRef.current && me.birthDate) {
                // 시각을 적은 적이 없으면 '모름' 체크 대신 빈 칸 — 위 처음 값과 같은 규칙.
                const timeUnknown =
                  u.birthTimeUnknown === true || (Boolean(u.birthTime) && me.timeUnknown)
                // 저장본이 있으면, 계정의 생일이 빠진 칸 없이 그대로 저장할 수 있을 때만 바꾼다.
                const complete =
                  me.gender && (me.birthTime || timeUnknown) && (!me.city || me.latitude != null)
                // 시각 칸만 빈 채로 열렸으면 시각을 넣으러 온 창 — 계정이 '모름'이어도 칸을 다시 잠그지 않는다.
                const addingTime =
                  Boolean(seed?.birthDate) && !seed?.birthTime && seed?.birthTimeUnknown !== true
                if (complete || !seed?.birthDate) {
                  fill({ ...me, timeUnknown: timeUnknown && !addingTime })
                }
              }
            }
          }
        } catch {
          /* guest or offline — fall back below */
        }
      }
      if (!opts.some((o) => o.key === 'me')) {
        const local = getStoredBirthInfo()
        if (local?.birthDate) {
          opts.push({
            key: 'me',
            label: isKo ? '내 정보' : 'My info',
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

      // 등록된 지인 (로그인 전용)
      if (accountApis) {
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
      }

      if (!cancelled) setOptions(opts)
    }

    void collect()
    return () => {
      cancelled = true
    }
  }, [isKo, accountApis, persist, startBlank, seed, fill])

  const applyPatch = (patch: BirthFieldsPatch) => {
    touchedRef.current = true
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
    touchedRef.current = true
    // 지인을 보다가 이름 없는 '내 정보'로 돌아와도 그 사람 이름이 남지 않게.
    if (someoneElse) setName('')
    fill(o)
    setSomeoneElse(o.key !== 'me')
    setLoadOpen(false)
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
  // 이제 버튼은 항상 누를 수 있고, missing 이 있으면 inline 안내.
  const missingFieldLabels: string[] = []
  if (!birthDate) missingFieldLabels.push(isKo ? '생년월일' : 'birth date')
  if (gender !== 'male' && gender !== 'female') missingFieldLabels.push(isKo ? '성별' : 'gender')
  if (!effectiveTime) missingFieldLabels.push(isKo ? '태어난 시간' : 'birth time')
  if (cityNeedsPick) missingFieldLabels.push(isKo ? '도시 목록에서 선택' : 'pick city from list')

  const handleSave = async () => {
    if (!isValid) {
      setMissingNotice(
        isKo
          ? `${josa(missingFieldLabels.join(' · '), '을/를')} 입력해주세요`
          : `Please fill in: ${missingFieldLabels.join(', ')}`
      )
      return
    }
    setMissingNotice(null)
    const trimmedName = name.trim()
    const trimmedCity = city.trim() || undefined
    // Only persist coords/tz when the city is still present. Clearing the
    // city must also clear them so a stale resolution doesn't outlive the
    // text it was tied to. The one place without a name is a birthday that
    // came with coordinates and time zone only: nobody touched the city
    // field then (typing in it empties all three), so it stays as it was.
    const hasPlace = Boolean(trimmedCity || (latitude != null && longitude != null && timeZone))
    const lat = hasPlace && typeof latitude === 'number' ? latitude : undefined
    const lon = hasPlace && typeof longitude === 'number' ? longitude : undefined
    const tz = hasPlace && timeZone ? timeZone : undefined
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
    // persist=false ("다른 사람으로 보기")거나 지인을 불러왔으면 내 프로필/localStorage 를
    // 건드리지 않고 입력값만 부모로 넘긴다 — 내 정체성을 덮어쓰면 안 되므로.
    if (savesMine) {
      saveBirthInfo(payload)
      // Sync to DB so /api/me/profile (the counselor route's fallback
      // source — useCounselorData reads it, localStorage is ignored)
      // sees the new value. Without this, logged-in users who change
      // their birth info here keep getting the old DB value in
      // counselor sessions. Guest users get 401; swallow — localStorage
      // is enough for them. Server only persists tzId + birthCity (no
      // lat/lon column yet) so coords stay client-side.
      if (accountApis) {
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
              latitude: lat ?? null,
              longitude: lon ?? null,
              tzId: tz ?? null,
            }),
          })
        } catch {
          // localStorage already saved; tolerate transient API failures.
        }
      }
    }
    onSaved({ ...payload, savedAt: new Date().toISOString() })
  }

  const handleDelete = async () => {
    const yes = await ask(
      isKo
        ? {
            title: '저장된 생년월일 정보를 삭제할까요?',
            text: '다음 상담을 시작할 때 다시 입력해야 해요.',
            yes: '삭제',
          }
        : {
            title: 'Delete your birth info?',
            text: 'You’ll need to enter it again next time.',
            yes: 'Delete',
          }
    )
    if (!yes) return
    clearBirthInfo()
    // 로그인 사용자는 서버 프로필도 비워야 다음 동기화 때 옛 값이 다시
    // 살아나지 않음. 게스트는 401 — 로컬 삭제로 충분하니 swallow.
    if (accountApis) {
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
    }
    onDeleted?.()
  }

  // 이름 칸 — 기본은 맨 위, nameLast 면 맨 아래(그때는 라벨에 '(선택)').
  const nameField = (
    <div className={styles.modalField}>
      <label htmlFor="birth-info-name" className={styles.modalLabel}>
        {nameLast ? (isKo ? '이름 (선택)' : 'Name (optional)') : isKo ? '이름' : 'Name'}
      </label>
      <input
        id="birth-info-name"
        type="text"
        className={styles.modalInput}
        value={name}
        onChange={(e) => {
          touchedRef.current = true
          setName(e.target.value)
        }}
        placeholder={nameLast ? undefined : isKo ? '이름 (선택)' : 'Name (optional)'}
        maxLength={64}
        autoComplete="name"
      />
    </div>
  )

  const card = (
    <div className={styles.modalCard}>
      {dialog}
      <h2 id="birth-info-title" className={styles.modalTitle}>
        {title ?? (isKo ? '생년월일 정보 입력' : 'Enter birth info')}
      </h2>
      <p className={styles.modalSubtitle}>
        {subtitle ??
          (savesMine
            ? isKo
              ? '한 번 입력하면 모든 서비스에서 자동으로 사용돼요. 시간을 모르면 정오(12시) 기준으로 계산해요.'
              : "Saved once, reused across every service. If you don't know the time, we read the chart at noon."
            : isKo
              ? '저장된 내 정보는 바뀌지 않아요. 시간을 모르면 정오(12시) 기준으로 계산해요.'
              : 'This won’t change your own saved info. If you don’t know the time, we read the chart at noon.')}
      </p>
      {notice && (
        <p role="status" className={styles.modalNotice}>
          {notice}
        </p>
      )}

      {options.length > 0 && (
        <div style={{ position: 'relative' }}>
          <button
            type="button"
            onClick={() => setLoadOpen((v) => !v)}
            className={styles.modalLoadButton}
          >
            <Download size={14} />
            {isKo ? '저장된 정보 불러오기' : 'Load saved info'}
            <ChevronDown size={14} style={{ marginLeft: 'auto' }} />
          </button>
          {loadOpen && (
            <ul role="listbox" className={styles.modalLoadList}>
              {options.map((o) => (
                <li key={o.key}>
                  <button
                    type="button"
                    className={styles.modalLoadItem}
                    onClick={() => applyOption(o)}
                  >
                    <span style={{ fontWeight: 600 }}>{o.label}</span>
                    {o.sub && (
                      <span style={{ marginLeft: 6, fontSize: '0.78rem', opacity: 0.6 }}>
                        · {o.sub}
                      </span>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {!nameLast && nameField}

      <BirthInfoFields
        locale={locale}
        birthDate={birthDate}
        birthTime={birthTime}
        timeUnknown={timeUnknown}
        gender={gender}
        city={city}
        latitude={latitude}
        onChange={applyPatch}
        classes={{
          field: styles.modalField,
          label: styles.modalLabel,
          input: styles.modalInput,
          row: styles.modalRow,
          // 체크박스 흰 박스 + 골드 체크. html 의 color-scheme:dark 가
          // 그대로 적용되면 native checkbox 가 검정으로 렌더됨 — light 모달
          // 카드 위에서 어색해서 [color-scheme:light] 로 강제.
          checkbox: 'h-3.5 w-3.5 cursor-pointer accent-[#a07a3c] [color-scheme:light]',
          // 기본값은 다크 카드용 rgba(245,247,251,0.78) — 흰 모달 카드 위에선
          // 1.05:1 로 안 보였다(감사 ui-run-12). 프로필·궁합 모달과 같은 먹색.
          checkboxLabel:
            'mt-1.5 flex cursor-pointer items-center gap-1.5 text-[12px] text-[#57534e]',
          // 고른 출생지 한 줄 — 흰 모달 카드 위 먹색(기본값은 다크 카드용 연한 글씨).
          hint: 'text-[#44403c]',
        }}
        cityPlaceholder={cityPlaceholder}
        genderNote={genderNote}
      />

      {nameLast && nameField}

      {/* 빠진 필드 안내 — 사용자가 [저장하고 시작] 눌렀는데 isValid=false 면
            여기 inline 으로 무엇이 빠졌는지 한 줄. 채우는 즉시 사라짐. */}
      {missingNotice && (
        <p
          role="alert"
          className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-[13px] font-medium text-amber-900"
        >
          {missingNotice}
        </p>
      )}

      <div className={styles.modalActions}>
        {seed?.birthDate && savesMine && (
          <button type="button" className={styles.modalDelete} onClick={handleDelete}>
            {isKo ? '삭제' : 'Delete'}
          </button>
        )}
        <button type="button" className={styles.modalCancel} onClick={onClose}>
          {isKo ? '취소' : 'Cancel'}
        </button>
        <button type="button" className={styles.modalSave} onClick={handleSave}>
          {submitLabel ?? (isKo ? '저장하고 시작' : 'Save & start')}
        </button>
      </div>
    </div>
  )

  if (inline) {
    // 대화창 자리에 선 카드 — 하단 안내 카드가 대화창일 때처럼 비켜 선다(globals.css). 배너가
    // 폼 아래쪽(시간 모름 · 도시 칸 · Cancel · 'See my calendar')을 덮지 않고, 배너가 뜨는 때도
    // 대화창 시절과 같다(폼을 보는 동안은 안 뜨고, 결과 화면이나 예시 달력으로 가면 뜬다).
    return (
      <section
        className={styles.modalInline}
        aria-labelledby="birth-info-title"
        data-bottom-cards-aside=""
      >
        {card}
      </section>
    )
  }

  return (
    <div
      ref={trapRef}
      className={styles.modalOverlay}
      role="dialog"
      aria-modal="true"
      aria-labelledby="birth-info-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      {card}
    </div>
  )
}
