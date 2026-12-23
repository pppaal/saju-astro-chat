/**
 * The address of a shared reading (/r/Ab12Cd34) is its key: whoever has it can open the page. So no
 * statistic keeps it, neither our own list of visits nor an outside one. All of them count as one page.
 */
export const LINK_KEY = /^((?:\/ko)?\/r)\/[^/]+/

/** '/r/Ab12Cd34' becomes '/r/[token]', every other path stays as it is. */
export const withoutLinkKey = (path: string) => path.replace(LINK_KEY, '$1/[token]')
