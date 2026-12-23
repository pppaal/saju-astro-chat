/**
 * The address we count a page under.
 *
 * A table of the zodiac says in its address who sits there (/korean-zodiac/table/ox-rabbit). All tables count as the one
 * page /korean-zodiac/table, so neither our own list of visits nor Google Analytics knows the animals of anybody's family.
 */
import { TABLE_PATH } from '@/lib/zodiacYear/paths'

export const ONE_TABLE = new RegExp(`^((?:/ko)?${TABLE_PATH})/.*$`)

export function countedPath<Path extends string | null | undefined>(pathname: Path) {
  return pathname ? pathname.replace(ONE_TABLE, '$1') : pathname
}
