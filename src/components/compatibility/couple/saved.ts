/** Births this browser or this account already knows, so nobody types their own birthday twice. */
import { getStoredBirthInfo } from '@/app/(main)/birthInfoStorage'
import type { fromKnown } from './draft'

export type KnownBirth = Parameters<typeof fromKnown>[0]
export type SavedPerson = KnownBirth & { id: string; name: string }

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

const known = (row: Row): KnownBirth | null =>
  row.birthDate
    ? {
        name: row.name ?? '',
        birthDate: row.birthDate,
        birthTime: row.birthTime ?? '',
        birthTimeUnknown: row.birthTimeUnknown ?? undefined,
        city: row.birthCity ?? '',
        latitude: row.latitude ?? undefined,
        longitude: row.longitude ?? undefined,
        timeZone: row.tzId ?? undefined,
      }
    : null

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
export async function loadMyBirth(signedIn: boolean): Promise<KnownBirth | null> {
  const here = getStoredBirthInfo()
  if (here?.birthDate) return here
  if (!signedIn) return null
  const profile = await load<{ user?: Row }>('/api/me/profile')
  return profile?.user ? known(profile.user) : null
}

/** The people a signed-in visitor saved before. */
export async function loadSavedPeople(): Promise<SavedPerson[]> {
  const circle = await load<{ data?: { people?: Row[] } }>('/api/me/circle?limit=50')
  return (circle?.data?.people ?? []).flatMap((row, i) => {
    const birth = known(row)
    return birth && row.name ? [{ ...birth, id: row.id ?? String(i), name: row.name }] : []
  })
}
