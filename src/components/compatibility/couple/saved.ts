/**
 * Births this browser or this account already knows, so nobody types their own birthday twice.
 * Import it only on demand: the time zones of the whole world come along.
 */
import {
  getStoredBirthInfo,
  timeToState,
  type StoredBirthInfo,
} from '@/app/(main)/birthInfoStorage'
import type { SiteLocale } from '@/components/site/links'
import { resolveBirthTimezoneOnDevice } from '@/lib/datetime/resolveTimezone'
import { getUserTimezone } from '@/lib/saju/timezone'
import { showBirthday } from './birthday'
import type { PersonDraft } from './draft'

export interface SavedPerson {
  id: string
  /** The whole name, as it stands in the visitor's own list. */
  name: string
  draft: PersonDraft
}

type Known = Pick<StoredBirthInfo, 'birthDate'> &
  Partial<Omit<StoredBirthInfo, 'birthDate' | 'gender' | 'savedAt'>>

/** "Maya Johnson" is Maya here: only first names go into a report. */
function firstName(name: string): string {
  const whole = name.trim()
  return /^[\p{Script=Latin}\p{M}'’.-]+\s/u.test(whole) ? whole.split(/\s+/)[0] : whole
}

/** The way it stands in the form. */
function toDraft(known: Known, locale: SiteLocale): PersonDraft {
  const { city = '', latitude, longitude, timeZone } = known
  const onMap = city && typeof latitude === 'number' && typeof longitude === 'number'
  return {
    name: firstName(known.name ?? ''),
    birthday: showBirthday(known.birthDate, locale),
    time: timeToState(known.birthTime, known.birthTimeUnknown).birthTime,
    city: onMap ? city : '',
    place: onMap
      ? {
          label: city,
          latitude,
          longitude,
          timeZone: resolveBirthTimezoneOnDevice(
            { timezone: timeZone, latitude, longitude },
            getUserTimezone()
          ),
        }
      : null,
  }
}

interface Row {
  id?: string
  name?: string | null
  birthDate?: string | null
  birthTime?: string | null
  birthTimeUnknown?: boolean | null
  birthCity?: string | null
  latitude?: number | null
  longitude?: number | null
  tzId?: string | null
}

function fromRow(row: Row | undefined, locale: SiteLocale): PersonDraft | null {
  if (!row?.birthDate) return null
  const { name, birthDate, birthTime, birthTimeUnknown, birthCity, latitude, longitude, tzId } = row
  return toDraft(
    {
      name: name ?? '',
      birthDate,
      birthTime: birthTime ?? '',
      birthTimeUnknown: birthTimeUnknown ?? undefined,
      city: birthCity ?? '',
      latitude: latitude ?? undefined,
      longitude: longitude ?? undefined,
      timeZone: tzId ?? undefined,
    },
    locale
  )
}

/** Only a help: when it does not load, the visitor types. */
async function load<Data>(url: string): Promise<Data | null> {
  try {
    const res = await fetch(url)
    return res.ok ? ((await res.json()) as Data) : null
  } catch {
    return null
  }
}

/** The visitor's own birth: from this browser, else from the account of a signed-in visitor. */
export async function loadMyBirth(
  signedIn: boolean,
  locale: SiteLocale
): Promise<PersonDraft | null> {
  const here = getStoredBirthInfo()
  if (here?.birthDate) return toDraft(here, locale)
  if (!signedIn) return null
  return fromRow((await load<{ user?: Row }>('/api/me/profile'))?.user, locale)
}

/** The people a signed-in visitor saved before. */
export async function loadSavedPeople(locale: SiteLocale): Promise<SavedPerson[]> {
  const circle = await load<{ data?: { people?: Row[] } }>('/api/me/circle?limit=50')
  return (circle?.data?.people ?? []).flatMap((row, i) => {
    const draft = fromRow(row, locale)
    return draft && row.name ? [{ id: row.id ?? String(i), name: row.name, draft }] : []
  })
}

/** Woman or man, when this browser has the visitor's own answer with the same birthday. */
export function knownSex(birthDate: string): 'F' | 'M' | null {
  const mine = getStoredBirthInfo()
  if (mine?.birthDate !== birthDate) return null
  return mine.gender === 'female' ? 'F' : mine.gender === 'male' ? 'M' : null
}
