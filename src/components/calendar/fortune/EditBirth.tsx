'use client'

/**
 * 달력 위의 출생 정보 창 — 잘못 넣은 생일을 고치거나 태어난 시각을 넣는다(누를 때만 받는다).
 * 창은 다른 화면과 같은 BirthInfoModal. 저장하면 그 정보의 달력을 새로 연다 — 주소만 바꾸면 화면에
 * 남아 있던 달과 고른 날이 앞 정보 것이라, 페이지를 처음부터 다시 받는다.
 */
import { useEffect, useState } from 'react'
import BirthInfoModal from '@/app/(main)/components/BirthInfoModal'
import {
  buildReportBirthQuery,
  getStoredBirthInfo,
  type StoredBirthInfo,
} from '@/app/(main)/birthInfoStorage'
import { coldCalendarCopy } from '@/app/calendar/coldGateCopy'
import {
  birthQueryKey,
  clearBirthRouteFailure,
  sameBirthQuery,
} from '@/components/birth/birthRouteFailure'
import { BIRTH_WORDS, START_WORDS } from '@/components/birth/paper/words'
import type { AppLocale } from '@/i18n/localeSwitch'
import paperWindow from '@/app/2027/paperWindow.module.css'

/** 다른 사람의 달력(받은 링크)을 고칠 때 — 내 저장 정보는 그대로 둔다. */
const OTHER_PERSON_NOTE = {
  en: 'Only for this page. Your own saved details stay as they are.',
  ko: '이 화면에만 써요. 저장된 내 정보는 그대로예요.',
} as const

const OPENING = { en: 'Loading…', ko: '불러오는 중…' } as const

/**
 * 이 달력이 내 것인가(저장해도 되는가). 주소에 출생 정보가 없으면 로그인 본명으로 연 내 달력이고,
 * 있으면 내 저장 정보와 같아야 한다. 저장한 것이 없는 손님은 덮어쓸 것이 없다.
 */
export function isOwnCalendar(
  search: string,
  mine: StoredBirthInfo | null,
  signedIn: boolean | undefined,
  locale: AppLocale
): boolean {
  if (birthQueryKey(search) === null) return true
  if (!mine) return signedIn === false
  return sameBirthQuery(search, buildReportBirthQuery(mine, locale))
}

export default function EditBirth({
  locale,
  birth,
  addTime,
  signedIn,
  onClose,
}: {
  locale: AppLocale
  /** 이 화면이 그린 사람. */
  birth: Omit<StoredBirthInfo, 'savedAt'>
  /** 태어난 시각을 넣으러 왔다 — '시간 모름' 표시를 풀고 연다. */
  addTime: boolean
  signedIn: boolean | undefined
  onClose: () => void
}) {
  const copy = coldCalendarCopy(locale).form
  const words = BIRTH_WORDS[locale]
  const [opening, setOpening] = useState(false)
  const [own] = useState(() =>
    isOwnCalendar(window.location.search, getStoredBirthInfo(), signedIn, locale)
  )

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div className={paperWindow.paper}>
      <BirthInfoModal
        open
        locale={locale}
        initial={{
          ...birth,
          ...(addTime ? { birthTime: '', birthTimeUnknown: undefined } : {}),
          savedAt: '',
        }}
        persist={own}
        signedIn={signedIn}
        title={copy.title}
        // START_WORDS.kept(이 기기에 저장)는 손님에게만 맞는 말이다.
        subtitle={
          own
            ? signedIn === false
              ? START_WORDS[locale].kept
              : undefined
            : OTHER_PERSON_NOTE[locale]
        }
        submitLabel={opening ? OPENING[locale] : copy.submitLabel}
        nameLast
        cityPlaceholder={words.cityExample}
        genderNote={words.genderNote}
        onClose={onClose}
        onDeleted={() => window.location.assign('/calendar')}
        onSaved={(info) => {
          setOpening(true)
          clearBirthRouteFailure()
          window.location.assign(`/calendar?${buildReportBirthQuery(info, locale)}`)
        }}
      />
    </div>
  )
}
