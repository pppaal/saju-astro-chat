/** The address of a birthday page: whose chart it shows, and the way to correct it. */

import { birthInfoFromQuery } from '../birthRouteFailure'

type Params = Record<string, string | string[] | undefined>

/** With this in the address, the page shows its form instead of the result. */
const EDIT = 'edit'

export const isEditing = (params: Params): boolean => params[EDIT] !== undefined

/** The search parameters of a page as one string, without the wish to edit. */
export function queryOf(params: Params): string {
  const query = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    const first = Array.isArray(value) ? value[0] : value
    if (first !== undefined && key !== EDIT) query.set(key, first)
  }
  return query.toString()
}

/** The same page with its form, filled in with what it shows now. */
export const editHref = (base: string, query: string): string =>
  `${base}?${EDIT}=1${query && `&${query}`}`

/** The birth details in an address, for a talk with the counselor about this very chart. */
export const birthOf = (query: string) => birthInfoFromQuery(query) ?? undefined
