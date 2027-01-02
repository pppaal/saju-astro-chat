#!/usr/bin/env node
/**
 * May this change go through the lane? The part that only reads files.
 *
 *   node scripts/lane/check.mjs [base=origin/main] [head=HEAD]      yes or no, with every reason
 *
 * The lane takes one kind of change: a repair of a fault a visitor can see (open.json names the
 * places). Words, colours and ways to ask, sign in or pay are not repairs. Whatever is unknown,
 * unreadable or unexpected is a no.
 *
 * `judgeChange` gets two file trees and a way to read a file, so the same rules run on this
 * computer (git) and on GitHub (its interface, without a checkout of the branch).
 */
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import postcss from 'postcss'
import ts from 'typescript'
import { asText, lineDiff } from './lines.mjs'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const LISTS = path.join(HERE, '../release-watch/lists.json')

export const OPEN = JSON.parse(readFileSync(path.join(HERE, 'open.json'), 'utf8'))

// ── Places ──────────────────────────────────────────────────────────────────

const words = (list) => list.map((one) => one.replace(/[()]/g, '\\$&')).join('|')
const ENDING = '[\\w./()[\\]-]+(\\.tsx?|\\.module\\.css)$'
const OPEN_PLACE = [
  new RegExp(`^src/components/(${words(OPEN.components)})/${ENDING}`),
  new RegExp(`^src/app/(${words(OPEN.app)})/${ENDING}`),
]

/** Names that stay closed inside an open folder. A hook decides, it does not show. */
const CLOSED_NAME =
  /(\/hooks\/|\/use[A-Z][^/]*$|birthInfo|birthAccount|DeleteAccount|visitor|Storage|recentPairs|Handoff|assemble|Server\.tsx?|\/load|consent|crisis|care|legal|polic|safety|unlock|pric|pack|pay|checkout|refund|credit|paywall|signin|login|auth|account|session|NextCard|prompt|layout\.tsx|route\.tsx?|template\.tsx|opengraph|twitter-image|manifest|sitemap|robots|metadata|seo|track|metric|admin)/i

const NEVER_MOVED = /\.(test|spec|stories|d)\.tsx?$/

/** `tests/` only, without the folders the normal test run leaves out. */
const TEST = /^tests\/(?!e2e\/|integration\/|performance\/)[\w./[\]-]+\.test\.tsx?$/
const CLOSED_TEST =
  /(guard|golden|snapshot|safety|crisis|money|credit|payment|stripe|auth|consent|legal|polic|config|workflow|prompt|llm|lane|release|sales|watch|admin|proxy|middleware|cron|webhook)/i
const GENERATED = /^docs\/reference\/[\w.-]+\.md$/

/**
 * The places that never go live without a person, whatever open.json says: both lists of the watch
 * after a release. Half a list is no list.
 */
export function readNeverAlone(file = LISTS) {
  const lists = JSON.parse(readFileSync(file, 'utf8'))
  return ['neverBack', 'neverAlone'].flatMap((name) => {
    const list = lists[name]
    if (!Array.isArray(list) || !list.length || list.some((one) => typeof one !== 'string' || !one))
      throw new Error(`${name} is not a list of patterns`)
    return list.map((one) => new RegExp(one, 'i'))
  })
}

/** In an open folder and without a closed name. */
export const isOpenPlace = (file) =>
  OPEN_PLACE.some((place) => place.test(file)) && !CLOSED_NAME.test(file) && !NEVER_MOVED.test(file)

export const isTestFile = (file) => TEST.test(file)

// ── Words and ways ──────────────────────────────────────────────────────────

/** An address that asks, signs in or pays. A link to one of these never changes in the lane. */
export const WAY =
  /^(https:\/\/(www\.)?destinypal\.com)?\/(ko\/)?(destiny-counselor|compatibility\/counselor|auth|pricing|year-report|2027|checkout|success|api\/(auth|checkout)|tarot(?!\/(cards|daily|history)([/?#]|$)))([/?#]|$)/

/** The same by name, for an address that is put together elsewhere. */
const WAY_NAME =
  /counselor|sign_?in|log_?in|pricing|credit|checkout|unlock|\bbuy|ask(href|\b)|year_?report/i

/** A file that holds one of these, before or after the change, is closed as a whole. */
const CLOSED_FILE =
  /\/api\/(checkout|webhook|auth|me|admin|share|counselor|credits|consent|user)|signIn\(|signOut\(|['"]@\/lib\/(credits|payments|stripe|auth|safety|legal|llm|prompts|security|user|push|db|consent|counselor|social|sales)|@prisma|server-only|['"]use server|next\/(headers|cookies|cache|server)|crisis|hotline|dangerouslySetInnerHTML|generateMetadata|export const metadata|force-dynamic|revalidate/

/** Who is signed in, who has credits, who is under age, what is asked of the server: closed as well. */
const DECIDES =
  /sign_?in|getCredits|showDepleted|creditModal|creditError|\bcredits?\b|apiFetch\(|\bfetch\(|useSession|isAuthed|signedIn|\b40[123]\b|idempotency|turnId|isMinor|\bowned\b|unlock/i

/** Code that may neither come nor go. */
const STOP_CODE =
  /\bfetch\(|XMLHttpRequest|sendBeacon|WebSocket|EventSource|\beval\b|\bFunction\b|<script|<iframe|<object|<embed|next\/script|process\.|document\.|window\.|globalThis|\bself\b|navigator\.|\blocation\b|localStorage|sessionStorage|indexedDB|innerHTML|insertAdjacent|postMessage|importScripts|Worker\b|\batob\b|\bbtoa\b|fromCharCode|__proto__|\bconstructor\b|\brequire\(|\bimport\(|https?:|javascript:|data:|blob:|\/\/[\w-]+\.\w|eslint-disable|@ts-(ignore|expect-error|nocheck)|\bas any\b|\bas unknown\b|useSession|track\w*\(|lib\/metrics|18\+|\p{Bidi_Control}|[\u200B-\u200D\u2060\uFEFF\u00AD]/u
/** Words about money, promises, health, age or the machine itself: no changed line has one. */
const STOP_WORD =
  /[$₩€£]\s?\d|\b(price|prices|pricing|credits?|free|charged?|refunds?|refunded|discount|sale|guarantee[ds]?|promised?|cure[ds]?|heal|diagnos\w*|death|die[ds]?|lottery|AI|under 18|consent|pay|paid|payment|checkout|password)\b|무료|크레딧|결제|환불|할인|보장|가격|인공지능|동의|사망|로또/i

const TEST_STOP =
  /\.(skip|only|todo|fails|skipIf|runIf|concurrent|retry)\b|\b(xit|xdescribe|xtest)\b|process\b|child_process|execSync|spawn|writeFile|appendFile|unlink|rmSync|\bfetch\b|https?:\/\/(?!(www\.)?(destinypal\.com|example\.com))|node:|eslint-disable|@ts-|\bimport\(|\brequire\(|globalThis|\beval\b|\bFunction\b|expect\.extend|defineProperty|prototype\b/

// ── What a piece of code says, apart from how ───────────────────────────────

/** Readable attributes: what a person sees or a screen reader says. */
const READABLE =
  /^(title|alt|placeholder|label|aria-label|aria-description|aria-roledescription|content|busyLabel)$/
/** A word of code: a state, a role, a type. Never something a person reads. */
const CODE_WORD = /^[a-z][A-Za-z0-9:_-]*$/
/** Words of code a repair may bring along. Any other one has to be in the file already. */
const COMMON_CODE =
  /^(button|submit|click|keydown|nearest|center|start|end|smooth|instant|auto|polite|true|false|)$/
/** Parts a visitor presses or types in. */
const TOUCH =
  /^(a|button|input|select|textarea|form|label|summary|details|Link|\w*(Link|Button|Field))$/
const HIDES = /^(hidden|inert|aria-hidden|disabled|aria-disabled|tabIndex|readOnly)$/

/** Is this part of the page there only sometimes: behind a question, or after another way out? */
function onlySometimes(node) {
  for (let at = node, up = node.parent; up; at = up, up = up.parent) {
    if (ts.isConditionalExpression(up) || ts.isIfStatement(up) || ts.isCaseOrDefaultClause(up))
      return true
    if (ts.isBinaryExpression(up) && up.right === at) return true
    if (ts.isBlock(up) && up.statements.some((one) => one.pos < at.pos && ts.isIfStatement(one)))
      return true
  }
  return false
}

const isText = (node) =>
  ts.isStringLiteral(node) ||
  ts.isNoSubstitutionTemplateLiteral(node) ||
  ts.isTemplateHead(node) ||
  ts.isTemplateMiddle(node) ||
  ts.isTemplateTail(node)

const COMPARES = new Set([
  ts.SyntaxKind.EqualsEqualsEqualsToken,
  ts.SyntaxKind.ExclamationEqualsEqualsToken,
  ts.SyntaxKind.EqualsEqualsToken,
  ts.SyntaxKind.ExclamationEqualsToken,
])

/** Where a text stands: 'text' when a person can read it, the name of its attribute, or 'code'. */
function standsIn(node, source) {
  const { parent } = node
  if (
    ts.isLiteralTypeNode(parent) ||
    ts.isCaseClause(parent) ||
    ts.isElementAccessExpression(parent)
  )
    return 'code'
  if (ts.isBinaryExpression(parent) && COMPARES.has(parent.operatorToken.kind)) return 'code'
  if (ts.isPropertyAssignment(parent) || ts.isArrayLiteralExpression(parent)) return 'text'
  for (let up = parent; up; up = up.parent) {
    if (ts.isJsxAttribute(up)) return up.name.getText(source)
    if (ts.isJsxElement(up) || ts.isJsxFragment(up)) return 'text'
  }
  return 'code'
}

export function readCode(text, name = 'file.tsx') {
  const source = ts.createSourceFile(
    name,
    text,
    ts.ScriptTarget.Latest,
    true,
    name.endsWith('.ts') ? ts.ScriptKind.TS : ts.ScriptKind.TSX
  )
  const says = {
    broken: source.parseDiagnostics.length > 0,
    readable: [],
    codeWords: [],
    targets: [],
    ways: [],
    unsureWay: false,
    styles: [],
    classes: [],
    hides: [],
    handlers: [],
    touch: [],
    tags: [],
    imports: [],
  }
  const flat = (node) => node.getText(source).replace(/\s+/g, ' ')
  const walk = (node) => {
    if (ts.isImportDeclaration(node) || (ts.isExportDeclaration(node) && node.moduleSpecifier)) {
      says.imports.push({ from: node.moduleSpecifier.text, text: flat(node) })
      return
    }
    if (ts.isJsxText(node)) {
      const seen = node.text.replace(/\s+/g, ' ').trim()
      if (seen) says.readable.push(seen)
      return
    }
    if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
      const tag = node.tagName.getText(source)
      says.tags.push(tag)
      if (TOUCH.test(tag)) says.touch.push(tag)
      let way = WAY_NAME.test(node.attributes.getText(source))
      const look = (inner) => {
        if (isText(inner) && WAY.test(inner.text)) way = true
        else ts.forEachChild(inner, look)
      }
      look(node.attributes)
      // A way is closed with everything in it: its tag, its words, its class.
      if (way) {
        const whole = ts.isJsxOpeningElement(node) ? node.parent : node
        says.ways.push(flat(whole))
        says.unsureWay ||= onlySometimes(whole)
      }
    }
    if (ts.isJsxAttribute(node)) {
      const attribute = node.name.getText(source)
      if (attribute === 'style') says.styles.push(flat(node))
      if (HIDES.test(attribute)) says.hides.push(flat(node))
      if (/^on[A-Z]/.test(attribute)) says.handlers.push(attribute)
      if (/^(className|class)$/i.test(attribute)) says.classes.push(flat(node))
    }
    if (isText(node)) {
      const where = standsIn(node, source)
      const value = node.text
      if (/^(className|class|style)$/i.test(where)) return
      if (/^[/#?]|^https?:|^mailto:|^tel:/.test(value)) says.targets.push(value)
      else if (where === 'text' || READABLE.test(where)) says.readable.push(value)
      else if (CODE_WORD.test(value) || value === '') says.codeWords.push(value)
      else says.readable.push(value)
      if (!ts.isTemplateHead(node)) return
    }
    ts.forEachChild(node, walk)
  }
  ts.forEachChild(source, walk)
  return says
}

/** What came and what went, each thing as often as it did. */
export function comeAndGo(before, after) {
  const left = new Map()
  for (const one of before) left.set(one, (left.get(one) ?? 0) + 1)
  const came = []
  for (const one of after) {
    const open = left.get(one) ?? 0
    if (open > 0) left.set(one, open - 1)
    else came.push(one)
  }
  const went = [...left].flatMap(([one, times]) => Array(times).fill(one))
  return { came, went }
}

const same = (before, after) => {
  const { came, went } = comeAndGo(before, after)
  return came.length === 0 && went.length === 0
}

// ── Addresses of our own pages ──────────────────────────────────────────────

/**
 * Does one of our pages answer at this address? `files` are all paths of main. A page with a changing
 * part answers a wrong address too, so it only counts when `loose` is set.
 */
export function isOurPage(address, files, loose = false) {
  const plain = address.replace(/[?#].*$/, '').replace(/\/$/, '')
  if (!/^(\/[\w-]+)*$/.test(plain)) return false
  const wanted = plain.split('/').filter(Boolean)
  return [...files].some((file) => {
    const page = /^src\/app\/(?:(.*)\/)?page\.tsx$/.exec(file)
    if (!page) return false
    const parts = (page[1] ?? '').split('/').filter((part) => part && !/^\(.*\)$/.test(part))
    return (
      parts.length === wanted.length &&
      parts.every((part, at) => part === wanted[at] || (loose && /^\[.*\]$/.test(part)))
    )
  })
}

// ── Code files ──────────────────────────────────────────────────────────────

/** Tailwind words that only give something room. Everything else in a class name is a look. */
const ROOM_CLASS =
  /^((sm|md|lg|xl):)?(min-w-0|min-h-0|max-w-full|w-full|w-auto|h-auto|flex-(wrap|col|row|1)|shrink-0|grow|break-words|whitespace-normal|overflow-(visible|auto|x-auto|y-auto)|(gap|p|px|py|pt|pb|pl|pr|m|mx|my|mt|mb|ml|mr)-([0-9]|1[0-9]|2[0-4]))$/

function classesOf(list) {
  const plain = []
  const moduleNames = []
  let strange = false
  for (const attribute of list) {
    for (const name of attribute.matchAll(/\bstyles\.(\w+)|\bstyles\[/g)) {
      if (name[1]) moduleNames.push(name[1])
      else strange = true
    }
    for (const text of attribute.matchAll(/(["'`])([^"'`]*)\1/g))
      plain.push(
        ...text[2]
          .replace(/\$\{[^}]*\}/g, ' ')
          .split(/\s+/)
          .filter(Boolean)
      )
  }
  return { plain, moduleNames, strange }
}

function readImport(from, file, files) {
  if (/^(react|next\/link|next\/image)$/.test(from)) return true
  let base
  if (from.startsWith('@/')) base = `src/${from.slice(2)}`
  else if (/^\.\.?\//.test(from)) base = path.posix.join(path.posix.dirname(file), from)
  else return false
  return ['', '.tsx', '.ts', '/index.tsx', '/index.ts'].some(
    (end) => files.has(base + end) && isOpenPlace(base + end)
  )
}

function judgeCode(file, before, after, files) {
  const why = []
  const [old, now] = [readCode(before, file), readCode(after, file)]
  if (old.broken || now.broken) why.push('code that cannot be read')
  if (!same(old.readable, now.readable)) why.push('words changed')
  const { came: newWords } = comeAndGo(old.codeWords, now.codeWords)
  if (newWords.some((word) => !COMMON_CODE.test(word) && !old.codeWords.includes(word)))
    why.push('words changed')
  if (old.unsureWay || now.unsureWay) why.push('closed content')
  if (!same(old.ways, now.ways)) why.push('way to ask, sign in or pay changed')
  if (!same(old.styles, now.styles)) why.push('style written into the page')
  if (comeAndGo(old.hides, now.hides).came.length) why.push('something hidden or switched off')
  if (comeAndGo(old.handlers, now.handlers).went.length) why.push('a reaction taken away')
  if (comeAndGo(old.touch, now.touch).went.length) why.push('a button, link or field taken away')
  if (now.tags.length < old.tags.length) why.push('something taken off the page')

  const targets = comeAndGo(old.targets, now.targets)
  if (targets.came.length !== targets.went.length) why.push('link came or went')
  else if (targets.came.length) {
    const all = [...targets.came, ...targets.went]
    if (all.some((one) => WAY.test(one))) why.push('way to ask, sign in or pay changed')
    // Only a broken link is a fault: the old page is not there, the new one is.
    if (targets.went.some((one) => !one.startsWith('/') || isOurPage(one, files, true)))
      why.push('link changed that was not broken')
    if (targets.came.some((one) => !isOurPage(one, files)))
      why.push('link to a page that is not there')
  }

  const classes = [classesOf(old.classes), classesOf(now.classes)]
  const plain = comeAndGo(classes[0].plain, classes[1].plain)
  if ([...plain.came, ...plain.went].some((name) => !ROOM_CLASS.test(name)))
    why.push('look changed')
  if (classes[1].strange && !same(old.classes, now.classes))
    why.push('class name that cannot be read')

  const imports = comeAndGo(
    old.imports.map((one) => one.text),
    now.imports.map((one) => one.text)
  )
  for (const text of imports.came) {
    const from = now.imports.find((one) => one.text === text).from
    if (!readImport(from, file, files)) why.push('import from a closed place')
  }
  return why
}

// ── Styles ──────────────────────────────────────────────────────────────────

/** Properties that only make room. Colour, letters, layers and hiding are not among them. */
const ROOM = new Set(
  `width max-width min-width height max-height min-height
   padding padding-top padding-right padding-bottom padding-left padding-inline padding-block
   padding-inline-start padding-inline-end padding-block-start padding-block-end
   margin margin-top margin-right margin-bottom margin-left margin-inline margin-block
   margin-inline-start margin-inline-end margin-block-start margin-block-end
   gap row-gap column-gap flex flex-wrap flex-basis flex-grow flex-shrink flex-direction
   align-items align-self align-content justify-content justify-self justify-items
   grid-template-columns grid-template-rows grid-auto-rows grid-auto-columns
   overflow overflow-x overflow-y overflow-wrap word-break hyphens white-space text-wrap
   line-height box-sizing scroll-margin-top`
    .trim()
    .split(/\s+/)
)
const MUST_HAVE_SIZE = /^(width|max-width|height|max-height|flex-basis|line-height|grid-)/
const SMALLEST = {
  px: 16,
  rem: 1,
  em: 1,
  ch: 2,
  '%': 10,
  vw: 10,
  vh: 10,
  dvh: 10,
  svh: 10,
  '': 1,
  fr: 0.2,
}
const LARGEST = {
  px: 2000,
  rem: 120,
  em: 120,
  ch: 200,
  '%': 100,
  vw: 100,
  vh: 100,
  dvh: 100,
  svh: 100,
  '': 12,
  fr: 12,
}

export function valueIsRoom(property, value) {
  if (/^overflow/.test(property) && !/^(visible|auto|scroll)( (visible|auto|scroll))?$/.test(value))
    return false
  let rest = value.replace(/calc\(100(%|vw|vh|dvh|svh) - (\d{1,3})px\)/g, (all, unit, px) =>
    Number(px) <= 200 ? `60${unit}` : 'no('
  )
  rest = rest
    .replace(/var\(--[\w-]+\)|env\(safe-area-inset-\w+\)/g, '16px')
    .replace(/minmax\(0,/g, 'minmax(16px,')
  if (/\b(?!min\(|max\(|clamp\(|minmax\(|repeat\()[\w-]+\(/.test(rest)) return false
  if (!/^[\w\s.,%()-]+$/.test(rest)) return false
  const size = MUST_HAVE_SIZE.test(property)
  for (const [, sign, digits, unit] of rest.matchAll(/(-?)(\d*\.?\d+)([a-z%]*)/g)) {
    const number = Number(digits)
    if (sign || !(unit in LARGEST) || number > LARGEST[unit]) return false
    if (size && number < SMALLEST[unit]) return false
  }
  return true
}

/** The simple selectors of a module: our classes, a tag inside one, a state. */
const SELECTOR = /^(?=.*\.)[\w\s.,>+~:()-]+$/

function rulesOf(text) {
  const rules = []
  const flat = (value) => value.replace(/\s+/g, ' ').trim()
  postcss.parse(text).walk((node) => {
    const above = []
    for (let up = node.parent; up && up.type !== 'root'; up = up.parent)
      above.unshift(up.type === 'atrule' ? `@${up.name} ${flat(up.params)}` : flat(up.selector))
    if (node.type === 'decl')
      rules.push({
        where: above,
        property: node.prop.toLowerCase(),
        value: flat(node.value),
        important: Boolean(node.important),
      })
    else if (node.type === 'atrule' && !node.nodes?.length)
      rules.push({
        where: above,
        property: `@${node.name}`,
        value: flat(node.params),
        important: false,
      })
  })
  return rules
}

function judgeStyle(before, after) {
  const why = []
  let old, now
  try {
    ;[old, now] = [rulesOf(before), rulesOf(after)].map((list) =>
      list.map((one) => JSON.stringify(one))
    )
  } catch {
    return ['style that cannot be read']
  }
  const { came, went } = comeAndGo(old, now)
  const places = new Set(old.map((one) => JSON.stringify(JSON.parse(one).where)))
  for (const text of [...came, ...went]) {
    const rule = JSON.parse(text)
    if (!ROOM.has(rule.property)) why.push('look changed')
  }
  for (const text of came) {
    const rule = JSON.parse(text)
    if (rule.important) why.push('style that overrules others')
    if (ROOM.has(rule.property) && !valueIsRoom(rule.property, rule.value))
      why.push('style that hides or shrinks')
    if (!places.has(JSON.stringify(rule.where)))
      for (const step of rule.where)
        if (
          step.startsWith('@')
            ? !/^@media \((min|max)-width: ?\d+(\.\d+)?(px|rem|em)\)$/.test(step)
            : !SELECTOR.test(step) ||
              /:(?!hover|focus|active|first|last|not|nth|disabled)/.test(step)
        )
          why.push('style for something else')
  }
  if (came.length === 0 && went.length === 0) {
    // Same rules in another order, or only a comment: nothing a visitor sees, so nothing to repair.
    why.push('style without an effect')
  }
  return why
}

// ── Tests ───────────────────────────────────────────────────────────────────

const callName = (node) => {
  let call = node
  while (ts.isCallExpression(call) || ts.isPropertyAccessExpression(call)) call = call.expression
  return ts.isIdentifier(call) ? call.text : ''
}
const isCall = (statement, names) =>
  ts.isExpressionStatement(statement) &&
  ts.isCallExpression(statement.expression) &&
  names.includes(callName(statement.expression))

const bodyOf = (statement) => {
  const inner = statement.expression.arguments.find(
    (one) => ts.isArrowFunction(one) || ts.isFunctionExpression(one)
  )
  return inner && ts.isBlock(inner.body) ? inner.body.statements : null
}

/** An expectation about something: it has a matcher, and not both sides are written down. */
function countChecks(node) {
  let found = 0
  const walk = (inner) => {
    if (ts.isCallExpression(inner) && ts.isPropertyAccessExpression(inner.expression)) {
      let base = inner.expression.expression
      while (ts.isPropertyAccessExpression(base)) base = base.expression
      if (
        ts.isCallExpression(base) &&
        ts.isIdentifier(base.expression) &&
        base.expression.text === 'expect'
      ) {
        const about = base.arguments[0]
        const fixed =
          about &&
          (ts.isLiteralExpression(about) || /^(true|false|null|undefined)$/.test(about.getText()))
        if (about && !fixed) found++
      }
    }
    ts.forEachChild(inner, walk)
  }
  walk(node)
  return found
}

/**
 * An existing test file may only gain whole new tests: every statement it had is still there, word for
 * word and in its order, and nothing new stands between them but tests. So nobody can turn an
 * expectation round, wrap it, or leave a test before it is reached.
 */
function judgeTest(file, before, after) {
  const why = []
  const read = (text) =>
    ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
  const now = read(after)
  if (now.parseDiagnostics.length) return { why: ['test that cannot be read'], checks: 0 }
  let checks = 0
  if (before === null) {
    checks = countChecks(now)
  } else {
    const grown = (oldList, newList, top) => {
      let at = 0
      for (const statement of newList) {
        const text = statement.getText()
        if (at < oldList.length && oldList[at].getText() === text) {
          at++
          continue
        }
        const old = oldList[at]
        if (old && isCall(statement, ['describe']) && isCall(old, ['describe'])) {
          const [a, b] = [bodyOf(old), bodyOf(statement)]
          const head = (one, body) =>
            body ? one.getText().slice(0, body.pos - one.getStart()) : one.getText()
          if (a && b && head(old, a) === head(statement, b)) {
            grown(a, b, false)
            at++
            continue
          }
        }
        const whole = isCall(statement, ['describe']) ? bodyOf(statement) : null
        if (isCall(statement, ['it', 'test']) || whole?.every((one) => isCall(one, ['it', 'test'])))
          checks += countChecks(statement)
        // Packages and our own parts. Another file of the tests would run before the old ones.
        else if (top && ts.isImportDeclaration(statement)) {
          if (!/^(@\/|@?[a-z])(?!.*\.\.)/.test(statement.moduleSpecifier.text))
            why.push('existing test changed')
        } else why.push('existing test changed')
      }
      if (at < oldList.length) why.push('existing test changed')
    }
    grown(read(before).statements, now.statements, true)
    // vitest lifts these to the top of the file, where they would reach the old tests.
    const { added } = lineDiff(before, after)
    if (
      added.some((line) =>
        /\bvi\.(mock|doMock|hoisted|stubGlobal|stubEnv|unmock|useFakeTimers|setSystemTime)\b|\b(before|after)(Each|All)\b/.test(
          line
        )
      )
    )
      why.push('existing test changed')
  }
  const { added } = lineDiff(before ?? '', after)
  if (added.some((line) => TEST_STOP.test(line)))
    why.push('test reaches outside or is switched off')
  return { why, checks }
}

// ── The whole change ────────────────────────────────────────────────────────

/**
 * @param {object} input
 * @param {Map<string, {mode: string, sha: string}>} input.before  every file of main
 * @param {Map<string, {mode: string, sha: string}>} input.after   every file of the branch
 * @param {(sha: string) => Promise<string|null>} input.read       content, null when it is not text
 * @param {RegExp[]} input.neverAlone
 */
export async function judgeChange({ before, after, read, neverAlone }) {
  const why = []
  const say = (reason, file) => why.push(file ? `${reason}: ${file}` : reason)
  const changed = [...new Set([...before.keys(), ...after.keys()])]
    .filter(
      (file) =>
        before.get(file)?.sha !== after.get(file)?.sha ||
        before.get(file)?.mode !== after.get(file)?.mode
    )
    .sort()
  const files = new Set(before.keys())
  const result = { ok: false, why, changed, source: [], tests: [], styleOnly: true }
  if (changed.length === 0) say('nothing changed')
  if (changed.length > OPEN.size.files + OPEN.size.testFiles + 12) {
    say(`${changed.length} files`)
    return result
  }
  let lines = 0
  let testLines = 0
  let checks = 0
  for (const file of changed) {
    const [old, now] = [before.get(file), after.get(file)]
    if (
      neverAlone.some((place) => place.test(file)) &&
      !(TEST.test(file) || GENERATED.test(file))
    ) {
      say('closed place', file)
      if (isOpenPlace(file)) say('open and closed at once', file)
      continue
    }
    if ((old && old.mode !== '100644') || (now && now.mode !== '100644')) {
      say('not a plain file', file)
      continue
    }
    const [oldText, text] = [old ? await read(old.sha) : null, now ? await read(now.sha) : null]
    if ((old && oldText === null) || (now && text === null)) {
      say('picture or unreadable file', file)
      continue
    }
    if (GENERATED.test(file)) {
      // Written by our own program: a small repair moves a number in it and nothing else.
      const words = (page) => page.replace(/\d[\d,.]*/g, '0')
      if (!old || !now) say('file came or went', file)
      else if (words(oldText) !== words(text)) say('words changed', file)
      continue
    }
    const { added, removed } = lineDiff(oldText ?? '', text ?? '')
    if (TEST.test(file)) {
      result.tests.push(file)
      testLines += added.length + removed.length
      if (CLOSED_TEST.test(file)) say('closed test', file)
      if (!now) {
        say('test taken away', file)
        continue
      }
      if (removed.length) say('existing test changed', file)
      const verdict = judgeTest(file, oldText, text)
      checks += verdict.checks
      for (const reason of verdict.why) say(reason, file)
      continue
    }
    if (!isOpenPlace(file)) {
      say('closed place', file)
      continue
    }
    result.source.push(file)
    lines += added.length + removed.length
    if (!old || !now) {
      say('file came or went', file)
      continue
    }
    const style = file.endsWith('.css')
    if (!style) result.styleOnly = false
    for (const line of [...added, ...removed]) {
      if (STOP_CODE.test(line)) say('code that reaches outside', file)
      if (STOP_WORD.test(line)) say('stop word', file)
    }
    if ([oldText, text].some((one) => CLOSED_FILE.test(one) || DECIDES.test(one)))
      say('closed content', file)
    for (const reason of style ? judgeStyle(oldText, text) : judgeCode(file, oldText, text, files))
      say(reason, file)
  }
  const { size } = OPEN
  if (result.source.length > size.files) say(`more than ${size.files} files`)
  if (lines > size.lines) say(`more than ${size.lines} lines`)
  if (result.tests.length > size.testFiles) say(`more than ${size.testFiles} test files`)
  if (testLines > size.testLines) say(`more than ${size.testLines} test lines`)
  if (result.source.length === 0) say('no repair of something visible')
  else if (!result.styleOnly && checks === 0) say('no new expectation in a test')
  result.why = [...new Set(why)]
  result.ok = result.why.length === 0
  return result
}

// ── On this computer ────────────────────────────────────────────────────────

export function gitReader(repo) {
  const git = (...args) =>
    execFileSync('git', ['-C', repo, ...args], {
      maxBuffer: 1 << 28,
      stdio: ['ignore', 'pipe', 'ignore'],
    })
  const tree = (ref) => {
    const files = new Map()
    for (const line of git('ls-tree', '-r', '-z', ref)
      .toString('utf8')
      .split('\0')
      .filter(Boolean)) {
      const [head, file] = line.split('\t')
      const [mode, , sha] = head.split(' ')
      files.set(file, { mode, sha })
    }
    return files
  }
  const read = async (sha) => asText(git('cat-file', 'blob', sha))
  const mergeBase = (a, b) => git('merge-base', a, b).toString().trim()
  return { tree, read, mergeBase }
}

async function main([base = 'origin/main', head = 'HEAD']) {
  const repo = path.resolve(HERE, '../..')
  const { tree, read, mergeBase } = gitReader(repo)
  const verdict = await judgeChange({
    before: tree(mergeBase(base, head)),
    after: tree(head),
    read,
    neverAlone: existsSync(LISTS) ? readNeverAlone() : [/./],
  })
  console.log(verdict.ok ? 'yes' : 'no')
  for (const reason of verdict.why) console.log(`  ${reason}`)
  process.exitCode = verdict.ok ? 0 : 1
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href)
  main(process.argv.slice(2)).catch((error) => {
    console.log('no')
    console.log(`  ${error.message}`)
    process.exitCode = 1
  })
