/** What stands in the form, and how it becomes a request. Pure; the clock comes in as `today`. */
import type { SiteLocale } from '@/components/site/links'
import type {
  CoupleKind,
  CouplePersonInput,
  CouplePlace,
  CoupleReportRequest,
} from '@/lib/compatibility/coupleReport/types'
import { readBirthday, type Day } from './birthday'
import { COUPLE_WORDS, type CoupleWords } from './words'

export interface PersonDraft {
  name: string
  /** As it stands in the field: "03 / 14 / 1992". */
  birthday: string
  /** "HH:mm", empty when nobody knows it. */
  time: string
  city: string
  /** Only a city picked from the list has a place. */
  place: CouplePlace | null
}

export interface CoupleDraft {
  me: PersonDraft
  them: PersonDraft
  kind: CoupleKind | null
}

export const NOBODY: PersonDraft = { name: '', birthday: '', time: '', city: '', place: null }
export const EMPTY_DRAFT: CoupleDraft = { me: NOBODY, them: NOBODY, kind: null }

/** What one key or one tap changes. */
export interface DraftChange {
  me?: Partial<PersonDraft>
  them?: Partial<PersonDraft>
  kind?: CoupleKind | null
}

/** Several changes at once each keep what the others did. */
export function changeDraft(now: CoupleDraft, { me, them, ...rest }: DraftChange): CoupleDraft {
  return { ...now, ...rest, me: { ...now.me, ...me }, them: { ...now.them, ...them } }
}

/** What this tab still knows, under what was typed since. Another birthday is another person. */
export function underTyped(before: CoupleDraft, typed: CoupleDraft): CoupleDraft {
  const person = (who: 'me' | 'them'): PersonDraft => {
    const { birthday, name } = typed[who]
    if (birthday && birthday !== before[who].birthday) return typed[who]
    return { ...before[who], name: name || before[who].name }
  }
  return { me: person('me'), them: person('them'), kind: typed.kind ?? before.kind }
}

export type DraftField = 'me' | 'them' | 'kind' | 'myCity' | 'theirCity'
export type DraftErrors = Partial<Record<DraftField, string>>

/** "22:34" as "10:34 PM". */
export function showTime(time: string, locale: SiteLocale): string {
  const [hour, minute] = time.split(':').map(Number)
  return new Date(2000, 0, 1, hour, minute).toLocaleTimeString(
    locale === 'ko' ? 'ko-KR' : 'en-US',
    { hour: 'numeric', minute: '2-digit' }
  )
}

/** What is wrong with the birthday in the field, in plain words, or null. */
function birthdayProblem(
  text: string,
  who: 'me' | 'them',
  { locale, today }: { locale: SiteLocale; today: Day }
): string | null {
  const wrong: CoupleWords['wrong'] = COUPLE_WORDS[locale].wrong
  const read = readBirthday(text, locale, today)
  switch (read.kind) {
    case 'ok':
      return null
    case 'empty':
      return who === 'me' ? wrong.empty : wrong.emptyTheirs
    case 'month':
      return wrong.month(read.month)
    case 'day':
      return wrong.day(read.month, read.days)
    default:
      return wrong[read.kind]
  }
}

function toInput(person: PersonDraft, locale: SiteLocale, today: Day): CouplePersonInput {
  const read = readBirthday(person.birthday, locale, today)
  return {
    name: person.name.trim() || null,
    birthDate: read.kind === 'ok' ? read.iso : '',
    birthTime: person.time || null,
    place: person.place,
  }
}

export interface DraftContext {
  locale: SiteLocale
  today: Day
  /** The visitor's own time zone. */
  timeZone: string
  /** The link this visitor came with: then the other birthday is on the server already. */
  invite?: { token: string; kind: CoupleKind | null } | null
}

/** The visitor alone, for a link that waits for the other one. */
export function readMe(
  me: PersonDraft,
  context: Pick<DraftContext, 'locale' | 'today'>
): { person: CouplePersonInput } | { errors: DraftErrors } {
  const wrong = birthdayProblem(me.birthday, 'me', context)
  if (wrong) return { errors: { me: wrong } }
  return { person: toInput(me, context.locale, context.today) }
}

/** The request for the finished form, or what is still missing in it. */
export function readDraft(
  draft: CoupleDraft,
  context: DraftContext
): { request: CoupleReportRequest } | { errors: DraftErrors } {
  const { locale, today, timeZone, invite } = context
  const wrong = COUPLE_WORDS[locale].wrong
  const errors: DraftErrors = {}

  const mine = birthdayProblem(draft.me.birthday, 'me', context)
  if (mine) errors.me = mine
  if (draft.me.city.trim() && !draft.me.place) errors.myCity = wrong.city
  if (!invite) {
    const theirs = birthdayProblem(draft.them.birthday, 'them', context)
    if (theirs) errors.them = theirs
    if (draft.them.city.trim() && !draft.them.place) errors.theirCity = wrong.city
  }
  const kind = invite?.kind ?? draft.kind
  if (!kind) errors.kind = wrong.kind
  if (!kind || Object.keys(errors).length > 0) return { errors }

  return {
    request: {
      kind,
      first: toInput(draft.me, locale, today),
      second: invite ? { invite: invite.token } : toInput(draft.them, locale, today),
      timeZone,
    },
  }
}
