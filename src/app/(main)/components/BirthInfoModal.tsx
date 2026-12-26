'use client'

import { useCallback, useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { BirthFields, type BirthDraft } from '@/components/birth/paper/BirthFields'
import { storedCity } from '@/components/birth/paper/cityName'
import { BIRTH_WORDS, START_WORDS } from '@/components/birth/paper/words'
import { Button } from '@/components/site/Button'
import { Dialog } from '@/components/site/Dialog'
import { SelectField, TextField } from '@/components/site/Field'
import type { SiteLocale } from '@/components/site/links'
import { useDialog } from '@/components/site/useDialog'
import {
  clearBirthInfo,
  getStoredBirthInfo,
  normGender,
  saveBirthInfo,
  timeToState,
  type StoredBirthInfo,
} from '../birthInfoStorage'
import styles from './BirthInfoModal.module.css'

const WORDS = {
  en: {
    mine: 'Saved once, used on every page.',
    notMine: 'This won’t change your own saved info.',
    load: 'Load saved info',
    pick: 'Choose a person',
    me: 'My info',
    saving: 'Saving',
    cancel: 'Cancel',
    remove: 'Delete',
    ask: {
      title: 'Delete your birth info?',
      text: 'You’ll need to enter it again next time.',
      yes: 'Delete',
    },
  },
  ko: {
    mine: '한 번 입력하면 모든 화면에서 써요.',
    notMine: '저장된 내 정보는 바뀌지 않아요.',
    load: '저장된 정보 불러오기',
    pick: '사람 고르기',
    me: '내 정보',
    saving: '저장하는 중',
    cancel: '취소',
    remove: '삭제',
    ask: {
      title: '저장된 생년월일 정보를 삭제할까요?',
      text: '다음에는 다시 입력해야 해요.',
      yes: '삭제',
    },
  },
} as const

interface BirthInfoModalProps {
  open: boolean
  /** 칸에 처음 들어갈 값. 없으면 이 기기에 저장된 내 정보. */
  initial: StoredBirthInfo | null
  onClose: () => void
  onSaved: (info: StoredBirthInfo) => void
  // 저장된 생년월일을 삭제했을 때 — 부모가 상태를 비우고 모달을 닫는다.
  onDeleted?: () => void
  locale: SiteLocale
  // false 면 내 프로필/localStorage 에 저장하지 않고 입력값만 onSaved 로 넘긴다.
  // 링크로 받은 다른 사람의 생일처럼 내 정체성을 덮어쓰면 안 되는 경우용.
  persist?: boolean
  title: string
  /** 제목 아래 한 줄. 기본은 내 정보로 저장되는지 아닌지. */
  subtitle?: string
  submitLabel: string
  // false = 서버가 이미 비로그인으로 판정. 로그인 전용 API(/api/me/profile·/api/me/circle)를
  // 부르지 않는다 — 매번 401 콘솔 오류가 찍히던 문제(감사 ui-run-21). 생략하면 모름 → 부른다.
  signedIn?: boolean
  /** 도시 칸의 예시. 좌표로만 아는 출생지를 연한 글씨로 보여 줄 때. */
  cityExample?: string
  /**
   * 빠진 것 하나를 넣으러 온 창('태어난 시간 넣기') — 그 칸에 커서를 둔다. 부모가 initial 의 '시간 모름' 표시도
   * 풀어서 넘긴다.
   */
  goTo?: 'time'
}

/** 저장된 한 사람. */
interface Saved {
  /** 'me' 는 나. */
  key: string
  name: string
  birth: BirthDraft
}

const ME = 'me'

/** 계정(/api/me/profile · /api/me/circle)이 부르는 이름. */
interface AccountRow {
  name?: string | null
  birthDate?: string | null
  birthTime?: string | null
  birthTimeUnknown?: boolean | null
  gender?: string | null
  birthCity?: string | null
  latitude?: number | null
  longitude?: number | null
  tzId?: string | null
}
type CircleRow = AccountRow & { id: string; timezone?: string | null }

/** 도시는 좌표가 함께 있을 때만 바로 유효하다. 없으면(구버전 데이터) 칸이 다시 골라 달라고 한다. */
const savedRow = (key: string, row: AccountRow): Saved => ({
  key,
  name: row.name || '',
  birth: {
    birthDate: row.birthDate || '',
    // 명시 플래그(tri-state) — 실제 자정 출생('00:00' + false) 보존.
    ...timeToState(row.birthTime, row.birthTimeUnknown),
    gender: normGender(row.gender),
    city: storedCity(row.birthCity, typeof row.latitude === 'number'),
    latitude: row.latitude ?? null,
    longitude: row.longitude ?? null,
    timeZone: row.tzId ?? null,
  },
})

const savedHere = (info: StoredBirthInfo) =>
  savedRow(ME, { ...info, birthCity: info.city, tzId: info.timeZone })

/**
 * 생년월일을 고치는 창 — 달력, 2027, 오류 화면이 같이 쓴다.
 *
 * 열려 있는 동안만 창을 만든다. 칸은 창이 만들어질 때 한 번 채워지는데, 페이지는 닫힌 창도 트리에 두고 있어
 * 미리 만들면 그 뒤에 도착하거나 고쳐진 생일 대신 빈 칸 · 옛 값이 열리고, 저장하면 그걸로 덮어썼다.
 */
export default function BirthInfoModal(props: BirthInfoModalProps) {
  const { open } = props
  if (!open) return null
  return <BirthInfoWindow {...props} />
}

function BirthInfoWindow({
  initial,
  onClose,
  onSaved,
  onDeleted,
  locale,
  persist = true,
  title,
  subtitle,
  submitLabel,
  signedIn,
  cityExample,
  goTo,
}: BirthInfoModalProps) {
  const w = WORDS[locale]
  const start = START_WORDS[locale]
  const formId = useId()
  const accountApis = signedIn !== false
  const { ask, dialog } = useDialog(locale)
  // initial 이 안 넘어와도 저장된 내 생년월일이 있으면 그걸로 폼을 채운다 — "매번 비어 보임" 회귀 fix.
  const [seed] = useState(() => initial ?? getStoredBirthInfo())
  const [name, setName] = useState(seed?.name || '')
  const [birth, setBirth] = useState<BirthDraft>(() => {
    const { birth } = savedRow('', { ...seed, birthCity: seed?.city, tzId: seed?.timeZone })
    // tri-state SSOT(timeToState) — 명시 플래그가 있으면 신뢰(false + '00:00' = 실제 자정 출생으로 시각
    // 유지), 레거시(플래그 없음)의 '00:00' 은 미상. 시각을 적은 적이 없으면 '모름' 체크 대신 빈 칸.
    const timeUnknown = seed?.birthTimeUnknown === true || (!!seed?.birthTime && birth.timeUnknown)
    return { ...birth, timeUnknown }
  })
  /** 칸을 저장된 사람으로 채울 때마다 하나 는다 — 칸이 새로 시작해, 고른 도시 한 줄이 앞 사람 것으로 남지 않게. */
  const [filled, setFilled] = useState(0)
  /** 도시를 치기만 하고 목록에서 고르지 않았다 — 좌표가 없으면 시간대를 잘못 잡는다. */
  const [cityOpen, setCityOpen] = useState(false)
  const [saving, setSaving] = useState(false)

  // 불러오기 — 내 정보 + 등록된 지인. 이 기기의 내 정보는 네트워크를 기다리지 않고 바로 보인다.
  const [people, setPeople] = useState<Saved[]>(() => {
    const mine = getStoredBirthInfo()
    return mine?.birthDate ? [savedHere(mine)] : []
  })
  const [who, setWho] = useState('')
  // 지인을 불러왔으면 칸의 값은 그 사람 것 — 이번에만 쓰고 내 정보(계정 · 이 기기)는 그대로 둔다.
  const someoneElse = who !== '' && who !== ME
  const savesMine = persist && !someoneElse
  // 칸을 하나라도 고치거나 불러왔나 — 그 뒤로는 늦게 온 계정의 생일로 바꾸지 않는다.
  const touchedRef = useRef(false)

  const fill = useCallback((person: Saved) => {
    if (person.name) setName(person.name)
    setBirth(person.birth)
    setFilled((times) => times + 1)
    setCityOpen(false)
  }, [])

  useEffect(() => {
    if (!accountApis) return
    let cancelled = false

    /** 창은 손대기 전까지 계정의 생일을 따른다 — 이 기기에 저장본이 없거나(새 폰) 계정보다 오래됐으면,
        빈 칸 · 옛 값이 저장되며 계정을 덮어쓴다. */
    const follow = (user: AccountRow, me: Saved) => {
      if (cancelled || !persist || touchedRef.current || !me.birth.birthDate) return
      // 시각을 적은 적이 없으면 '모름' 체크 대신 빈 칸 — 위 처음 값과 같은 규칙.
      const timeUnknown =
        user.birthTimeUnknown === true || (Boolean(user.birthTime) && me.birth.timeUnknown)
      // 저장본이 있으면, 계정의 생일이 빠진 칸 없이 그대로 저장할 수 있을 때만 바꾼다.
      const complete =
        me.birth.gender &&
        (me.birth.birthTime || timeUnknown) &&
        (!me.birth.city || me.birth.latitude != null)
      // 시각 칸만 빈 채로 열렸으면 시각을 넣으러 온 창 — 계정이 '모름'이어도 칸을 다시 잠그지 않는다.
      const addingTime =
        Boolean(seed?.birthDate) && !seed?.birthTime && seed?.birthTimeUnknown !== true
      if (complete || !seed?.birthDate) {
        fill({ ...me, birth: { ...me.birth, timeUnknown: timeUnknown && !addingTime } })
      }
    }

    const collect = async () => {
      // 손님이거나 연결이 끊겼으면 null — 이 기기의 저장본으로 충분하다.
      const answer = async (path: string) => {
        try {
          const response = await fetch(path)
          return response.ok ? await response.json() : null
        } catch {
          return null
        }
      }
      const user: AccountRow | undefined = (await answer('/api/me/profile'))?.user
      let me: Saved | null = null
      if (user && (user.birthDate || user.birthTime)) {
        me = savedRow(ME, user)
        follow(user, me)
      } else {
        const here = getStoredBirthInfo()
        if (here?.birthDate) me = savedHere(here)
      }
      const circle: unknown = (await answer('/api/me/circle?limit=50'))?.data?.people
      const others = (Array.isArray(circle) ? (circle as CircleRow[]) : [])
        .filter((person) => person?.name)
        .map((person) =>
          savedRow(String(person.id), { ...person, tzId: person.tzId ?? person.timezone })
        )
      if (!cancelled) setPeople([...(me ? [me] : []), ...others])
    }

    void collect()
    return () => {
      cancelled = true
    }
  }, [accountApis, persist, seed, fill])

  // 창이 먼저 포커스를 받고(Overlay), 그 다음에. 계정의 생일로 칸이 새로 시작하면 한 번 더. 저장된 사람을
  // 고른 뒤에는 커서를 고르던 곳에 둔다.
  useEffect(() => {
    if (!goTo || who) return
    const frame = requestAnimationFrame(() => document.getElementById(`${formId}-${goTo}`)?.focus())
    return () => cancelAnimationFrame(frame)
  }, [goTo, who, filled, formId])

  const load = (key: string) => {
    const person = people.find((each) => each.key === key)
    if (!person) return
    touchedRef.current = true
    // 지인을 보다가 이름 없는 '내 정보'로 돌아와도 그 사람 이름이 남지 않게.
    if (someoneElse) setName('')
    fill(person)
    setWho(key)
  }

  const save = async (event: FormEvent) => {
    event.preventDefault()
    const { birthDate, timeUnknown, gender, latitude, longitude, timeZone } = birth
    if (birth.city.trim() && latitude == null) return setCityOpen(true)
    if (!gender) return
    setSaving(true)
    const city = birth.city.trim() || undefined
    // Only persist coords/tz when the city is still present. Clearing the
    // city must also clear them so a stale resolution doesn't outlive the
    // text it was tied to. The one place without a name is a birthday that
    // came with coordinates and time zone only: nobody touched the city
    // field then (typing in it empties all three), so it stays as it was.
    const hasPlace = Boolean(city || (latitude != null && longitude != null && timeZone))
    const info = {
      name: name.trim() || undefined,
      birthDate,
      birthTime: timeUnknown ? '00:00' : birth.birthTime,
      birthTimeUnknown: timeUnknown,
      gender,
      city,
      latitude: hasPlace && typeof latitude === 'number' ? latitude : undefined,
      longitude: hasPlace && typeof longitude === 'number' ? longitude : undefined,
      timeZone: hasPlace && timeZone ? timeZone : undefined,
    }
    // persist=false 거나 지인을 불러왔으면 내 프로필/localStorage 를 건드리지 않고 입력값만
    // 부모로 넘긴다 — 내 정체성을 덮어쓰면 안 되므로.
    if (savesMine) {
      saveBirthInfo(info)
      // 계정에도 — 상담사는 이 기기가 아니라 계정의 생일을 읽는다. 안 보내면 고친 뒤에도 옛 값으로 답한다.
      if (accountApis) {
        await tellAccount({
          ...(info.name ? { name: info.name } : {}),
          birthDate,
          birthTime: timeUnknown ? null : info.birthTime,
          // 명시 플래그 — '00:00'(실제 자정 출생)과 "시간 모름"을 DB 에서 구분.
          birthTimeUnknown: timeUnknown,
          gender,
          birthCity: city ?? null,
          // 출생지 좌표 — 진태양시 보정이 달력 · 궁합 · 상담에서 똑같이 적용되도록.
          latitude: info.latitude ?? null,
          longitude: info.longitude ?? null,
          tzId: info.timeZone ?? null,
        })
      }
    }
    onSaved({ ...info, savedAt: new Date().toISOString() })
  }

  const remove = async () => {
    if (!(await ask(w.ask))) return
    clearBirthInfo()
    // 서버 프로필도 비워야 다음 동기화 때 옛 값이 다시 살아나지 않는다.
    if (accountApis) {
      await tellAccount({
        birthDate: null,
        birthTime: null,
        birthTimeUnknown: null,
        birthCity: null,
        tzId: null,
      })
    }
    onDeleted?.()
  }

  return (
    <Dialog
      title={title}
      text={subtitle ?? (savesMine ? w.mine : w.notMine)}
      cross={w.cancel}
      onClose={onClose}
      actions={
        <>
          <Button type="submit" form={formId} busy={saving} busyLabel={w.saving}>
            {submitLabel}
          </Button>
          <Button kind="second" onClick={onClose}>
            {w.cancel}
          </Button>
          {seed?.birthDate && savesMine && (
            <Button kind="quiet" disabled={saving} onClick={() => void remove()}>
              {w.remove}
            </Button>
          )}
        </>
      }
    >
      <form id={formId} className={styles.form} onSubmit={(event) => void save(event)}>
        {people.length > 0 && (
          <SelectField label={w.load} value={who} onChange={(event) => load(event.target.value)}>
            <option value="">{w.pick}</option>
            {people.map((person) => (
              <option key={person.key} value={person.key}>
                {person.key === ME ? w.me : person.name}
              </option>
            ))}
          </SelectField>
        )}
        <BirthFields
          key={filled}
          locale={locale}
          value={birth}
          onChange={(patch) => {
            touchedRef.current = true
            setBirth((before) => ({ ...before, ...patch }))
            setCityOpen(false)
          }}
          own={savesMine}
          required
          cityExample={cityExample}
          timeId={goTo && `${formId}-time`}
        />
        <TextField
          label={start.name}
          hint={start.nameNote}
          value={name}
          maxLength={64}
          autoComplete={savesMine ? 'name' : 'off'}
          onChange={(event) => {
            touchedRef.current = true
            setName(event.target.value)
          }}
        />
        {cityOpen && (
          <p role="alert" className={styles.problem}>
            {BIRTH_WORDS[locale].cityPick}
          </p>
        )}
      </form>
      {dialog}
    </Dialog>
  )
}

/** The account is only a second place. What is on this device counts for this visit. */
async function tellAccount(birth: Record<string, unknown>) {
  try {
    await fetch('/api/me/profile', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(birth),
    })
  } catch {
    // localStorage 에는 이미 저장(삭제)돼 있다.
  }
}
