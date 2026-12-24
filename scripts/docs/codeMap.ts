/**
 * The code map. Joins what people wrote (docs/code-map/areas.json) with what can be measured
 * (importGraph.ts, vercel.json) and gives the parts of docs/CODE_MAP.md. generate.ts puts them
 * into the file (`npm run docs:sync`); tests/docs/code-map.test.ts uses the same functions to
 * keep the written part true.
 *
 * Only rough words are printed for sizes and long lists are cut, so that an ordinary change
 * does not make the page old.
 */
import fs from 'node:fs'
import path from 'node:path'
import {
  addressOf,
  buildImportGraph,
  isAppEntry,
  isConfigEntry,
  isTestFile,
  reach,
  type ImportGraph,
} from './importGraph'

export const AREAS_FILE = 'docs/code-map/areas.json'

export interface Area {
  group: string
  title: string
  /** Folders or files. The longest path that fits a file wins. */
  paths: string[]
  purpose: string
  /** `path` or `path#name,name`, then what it is good for. */
  start: string[]
  mustNotBreak?: string[]
  check: string[]
  traps?: string[]
  /** Short guide with the rules that are easy to break. */
  guide?: string
  /** Branch that brings the folder. Until it is there, the entry is neither printed nor checked. */
  arrivesWith?: string
}

export interface CodeMapData {
  wants: { group: string; items: { want: string; go: string }[] }[]
  misleading: { name: string; is: string }[]
  switches: { name: string; readIn: string; normally: string; does: string }[]
  jobs: { route: string; does: string; ifItFails: string }[]
  areas: Area[]
  /** A file or a folder that nothing uses, on purpose. `goesWith`: the branch that settles it. */
  unreached: { path: string; why: string; goesWith?: string }[]
  envNotInExample: { name: string; why: string }[]
}

export function loadCodeMap(root: string): CodeMapData {
  return JSON.parse(fs.readFileSync(path.join(root, AREAS_FILE), 'utf8')) as CodeMapData
}

const inside = (file: string, folder: string) => file === folder || file.startsWith(`${folder}/`)

/** The area with the longest path that fits this file. */
export function areaOf(data: CodeMapData, file: string): Area | undefined {
  let best: Area | undefined
  let length = 0
  for (const area of data.areas) {
    for (const folder of area.paths) {
      if (folder.length > length && inside(file, folder)) {
        best = area
        length = folder.length
      }
    }
  }
  return best
}

// ── Measured facts ──────────────────────────────────────────────────

interface Place {
  address: string
  loads: Set<string>
}

/** Pages with everything they load (their own layouts included, the root layout apart). */
function pagesOf(graph: ImportGraph): Place[] {
  const entries = graph.files.filter(isAppEntry)
  return entries
    .filter((file) => /\/page\.tsx$/.test(file))
    .map((page) => {
      const folder = path.posix.dirname(page)
      const own = entries.filter((file) => {
        const dir = path.posix.dirname(file)
        const frame = /\/(layout|template)\.tsx$/.test(file) && dir !== 'src/app'
        return !file.endsWith('/route.ts') && (dir === folder || (frame && inside(folder, dir)))
      })
      return { address: addressOf(page), loads: reach(graph.runtime, own) }
    })
}

function routesOf(graph: ImportGraph): Place[] {
  return graph.files
    .filter((file) => isAppEntry(file) && /\/route\.tsx?$/.test(file))
    .map((file) => ({ address: addressOf(file), loads: reach(graph.runtime, [file]) }))
}

const withoutComments = (source: string) =>
  source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1')

/** Address of an API route -> source files that name it in a text (fetch goes by text, not by import). */
export function apiCallers(graph: ImportGraph, addresses: string[]): Map<string, Set<string>> {
  const routes = addresses
    .filter((address) => address.startsWith('/api/'))
    .map((address) => ({ address, parts: address.split('/') }))
    .sort((a, b) => (a.address.match(/\[/g)?.length ?? 0) - (b.address.match(/\[/g)?.length ?? 0))
  const callers = new Map<string, Set<string>>()
  for (const [file, source] of graph.text) {
    if (!file.startsWith('src/') || file.startsWith('src/app/api/') || isTestFile(file)) {
      continue
    }
    for (const [, text] of withoutComments(source).matchAll(/['"`](\/api\/[^'"`\s?#]*)/g)) {
      const parts = text.replace(/\$\{[^}]*\}?/g, '*').split('/')
      const route = routes.find(
        (r) =>
          r.parts.length === parts.length &&
          r.parts.every((part, i) => part === parts[i] || part.startsWith('[') || parts[i] === '*')
      )
      if (route) {
        callers.set(route.address, (callers.get(route.address) ?? new Set()).add(file))
      }
    }
  }
  return callers
}

/** A list a person can read: all of it when short, else only the first parts of the addresses. */
function shortList(addresses: string[], depth: number): string {
  const all = [...new Set(addresses)].sort()
  if (all.length <= 6) {
    return all.map((a) => `\`${a}\``).join(', ')
  }
  const groups = new Map<string, string[]>()
  for (const address of all) {
    const key = address
      .split('/')
      .slice(0, depth + 1)
      .join('/')
    groups.set(key, [...(groups.get(key) ?? []), address])
  }
  const names = [...groups].map(([key, list]) => (list.length > 1 ? `${key}/*` : list[0]))
  const shown = names.slice(0, 8).map((name) => `\`${name}\``)
  return shown.join(', ') + (names.length > 8 ? ' and more' : '')
}

function sizeWord(lines: number): string {
  return lines < 500 ? 'small' : lines < 2500 ? 'medium' : lines < 10000 ? 'large' : 'very large'
}

interface Facts {
  size: string
  lines: string[]
}

function measure(data: CodeMapData, graph: ImportGraph): Map<Area, Facts> {
  const owned = new Map<Area, Set<string>>()
  for (const file of graph.files) {
    const area = areaOf(data, file)
    if (area) {
      owned.set(area, (owned.get(area) ?? new Set()).add(file))
    }
  }
  const pages = pagesOf(graph)
  const routes = routesOf(graph)
  const frame = reach(
    graph.runtime,
    graph.files.filter((file) =>
      /^src\/app\/(layout|error|global-error|not-found)\.tsx$/.test(file)
    )
  )
  const callers = apiCallers(
    graph,
    routes.map((route) => route.address)
  )
  const facts = new Map<Area, Facts>()
  for (const area of data.areas) {
    const files = owned.get(area) ?? new Set<string>()
    const touches = (loads: Set<string>) => [...files].some((file) => loads.has(file))
    const lines: string[] = []

    const own = [...files].filter((file) => isAppEntry(file) && /\/(page|route)\.tsx?$/.test(file))
    const ownAddresses = own.map(addressOf)
    if (own.length) {
      lines.push(`Addresses: ${shortList(ownAddresses, own.some(isApi) ? 3 : 2)}`)
    }
    const calledBy = new Set(ownAddresses.flatMap((address) => [...(callers.get(address) ?? [])]))
    if (own.some(isApi)) {
      const from = pages.filter((p) => [...calledBy].some((file) => p.loads.has(file)))
      const everywhere = [...calledBy].some((file) => frame.has(file))
      const list = from.length
        ? shortList(
            from.map((p) => p.address),
            1
          )
        : ''
      lines.push(
        `Called from: ${[everywhere ? 'the frame of every page' : '', list].filter(Boolean).join(', ') || 'no page in src'}`
      )
    }
    const usedByPages = pages.filter((p) => touches(p.loads) && !ownAddresses.includes(p.address))
    const usedByRoutes = routes.filter((r) => touches(r.loads) && !ownAddresses.includes(r.address))
    const users = [
      touches(frame)
        ? 'every page'
        : shortList(
            usedByPages.map((p) => p.address),
            1
          ),
      usedByRoutes.length > routes.length / 2
        ? 'most API routes'
        : shortList(
            usedByRoutes.map((r) => r.address),
            2
          ),
    ].filter(Boolean)
    if (users.length) {
      lines.push(`Loaded by: ${users.join('; ')}`)
    }

    const testFolders = new Map<string, number>()
    for (const file of graph.files.filter((f) => /^tests\/.*\.(test|spec)\.tsx?$/.test(f))) {
      if ([...(graph.runtime.get(file) ?? [])].some((target) => files.has(target))) {
        const folder = path.posix.dirname(file).split('/').slice(0, 4).join('/')
        testFolders.set(folder, (testFolders.get(folder) ?? 0) + 1)
      }
    }
    const most = [...testFolders]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, 4)
    if (most.length && !area.paths.some((folder) => folder.startsWith('tests'))) {
      const names = most.map(([folder]) => `\`${folder}\``).sort()
      lines.push(
        `Tests that load it: ${names.join(', ')}${testFolders.size > 4 ? ' and more' : ''}`
      )
    }
    const count = [...files].reduce(
      (sum, file) => sum + (graph.text.get(file)?.split('\n').length ?? 0),
      0
    )
    facts.set(area, { size: count ? sizeWord(count) : '', lines })
  }
  return facts
}

const isApi = (file: string) => file.startsWith('src/app/api/')

// ── The page ────────────────────────────────────────────────────────

/** `path#name what for` -> [path, names, what for] */
export function parseStart(item: string): { file: string; names: string[]; why: string } {
  const [ref, ...rest] = item.split(' ')
  const [file, names] = ref.split('#')
  return { file, names: names?.split(',').filter(Boolean) ?? [], why: rest.join(' ') }
}

/** A folder that another branch brings is described before it is there. */
export const present = (root: string, area: Area): boolean =>
  !area.arrivesWith || area.paths.some((folder) => fs.existsSync(path.join(root, folder)))

const bullets = (items: string[], indent = '') => items.map((item) => `${indent}- ${item}`)

function wantsPart(data: CodeMapData): string {
  return data.wants
    .flatMap(({ group, items }) => [
      `**${group}**`,
      '',
      ...bullets(items.map(({ want, go }) => `${want} → ${go}`)),
      '',
    ])
    .join('\n')
}

function namesPart(data: CodeMapData): string {
  return bullets(data.misleading.map(({ name, is }) => `${name}: ${is}`)).join('\n')
}

function switchesPart(data: CodeMapData): string {
  const rows = data.switches.map(
    ({ name, readIn, normally, does }) =>
      `\`${name}\` (${normally}): ${does} Read in \`${readIn.split('#')[0]}\`.`
  )
  return bullets(rows).join('\n')
}

/** `35 8 * * *` -> `08:35`, `30 20 * * 1` -> `Mon 20:30` */
function clock(schedule: string): string {
  const [minute, hour, , , day] = schedule.split(' ')
  const time = `${hour.padStart(2, '0')}:${minute.padStart(2, '0')}`
  return day === '*' ? time : `${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][+day]} ${time}`
}

export function cronTimes(root: string): Map<string, string[]> {
  const vercel = JSON.parse(fs.readFileSync(path.join(root, 'vercel.json'), 'utf8')) as {
    crons: { path: string; schedule: string }[]
  }
  const times = new Map<string, string[]>()
  for (const { path: route, schedule } of vercel.crons) {
    times.set(route, [...(times.get(route) ?? []), clock(schedule)])
  }
  return times
}

function jobsPart(root: string, data: CodeMapData): string {
  const times = cronTimes(root)
  return bullets(
    data.jobs.map(
      ({ route, does, ifItFails }) =>
        `\`${route}\` at ${(times.get(route) ?? ['no time in vercel.json']).join(' ')}: ${does} If it fails: ${ifItFails}`
    )
  ).join('\n')
}

function areasPart(root: string, data: CodeMapData, graph: ImportGraph): string {
  const facts = measure(data, graph)
  const out: string[] = []
  let group = ''
  for (const area of data.areas.filter((a) => present(root, a))) {
    if (area.group !== group) {
      group = area.group
      out.push(`## ${group}`, '')
    }
    const { size, lines } = facts.get(area)!
    const list = (title: string, items?: string[]) =>
      items?.length ? [`- ${title}`, ...bullets(items, '  ')] : []
    out.push(
      `### ${area.title}`,
      '',
      `${area.paths.map((folder) => `\`${folder}\``).join(', ')}${size ? ` (${size})` : ''}`,
      '',
      area.purpose,
      '',
      ...list(
        '**Start here**',
        area.start.map(parseStart).map(({ file, names, why }) => {
          const what = names.map((name) => `\`${name}\``).join(', ')
          return `\`${file}\`${what ? ` ${what}` : ''}${why ? `: ${why}` : ''}`
        })
      ),
      ...list('**Must not break**', area.mustNotBreak),
      ...list('**Check**', area.check),
      ...list('**Traps**', area.traps),
      ...(area.guide
        ? [`- **Read before you change it:** [${area.guide}](${area.guide.replace('docs/', '')})`]
        : []),
      ...bullets(lines),
      ''
    )
  }
  return out.join('\n')
}

/** Key in docs/CODE_MAP.md -> text. The graph is read once for all of them. */
export function codeMapGenerators(root: string): Record<string, () => string> {
  const data = loadCodeMap(root)
  return {
    'code-map-wants': () => wantsPart(data),
    'code-map-names': () => namesPart(data),
    'code-map-switches': () => switchesPart(data),
    'code-map-jobs': () => jobsPart(root, data),
    'code-map-areas': () => areasPart(root, data, buildImportGraph(root)),
  }
}

// ── What the guard test asks ────────────────────────────────────────

/** Source files no page, route, script or settings file leads to. */
export function unreachedSources(graph: ImportGraph): string[] {
  const live = reach(
    graph.imports,
    graph.files.filter(
      (file) => isAppEntry(file) || isConfigEntry(file) || file.startsWith('scripts/')
    )
  )
  return graph.files.filter(
    (file) =>
      file.startsWith('src/') &&
      !isTestFile(file) &&
      !/\.(d\.ts|json)$/.test(file) &&
      !live.has(file)
  )
}
