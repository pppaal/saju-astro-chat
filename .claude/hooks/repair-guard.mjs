// The limits of the daily repair session: it prepares a repair on a branch of its own and opens a
// pull request. It does not release, approve or start anything, and it leaves closed places alone.
//
// Input: what Claude Code is about to do, as JSON. Exit 0 = go on. Anything else = refused, and the
// sentence on standard error is what the session reads.
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, realpathSync } from 'node:fs'
import path from 'node:path'

const PROJECT = path.resolve(import.meta.dirname, '../..')
const LISTS = path.join(PROJECT, 'scripts/release-watch/lists.json')

const OWN_BRANCH = /^(?:refs\/heads\/)?claude\/(?:repair|ask)-[\w.-]+$/
const ALWAYS_CLOSED = [
  /^\.(?:git|github|claude|husky)\//,
  /(?:^|\/)CLAUDE(?:\.local)?\.md$/,
  /^scripts\/(?:lane|release-watch)\//,
]

class Refused extends Error {}
const refuse = (reason) => {
  throw new Refused(reason)
}

// ---------------------------------------------------------------- closed places

let closedList
function closedPatterns() {
  if (closedList) return closedList
  try {
    const { neverBack = [], neverAlone } = JSON.parse(readFileSync(LISTS, 'utf8'))
    const patterns = [...neverBack, ...neverAlone]
    if (!neverAlone.length || patterns.some((one) => typeof one !== 'string' || !one)) throw 0
    closedList = patterns.map((one) => new RegExp(one, 'i'))
  } catch {
    refuse('the list of closed places cannot be read, so no file may be changed.')
  }
  return closedList
}

const isClosed = (file) =>
  [...ALWAYS_CLOSED, ...closedPatterns()].some((rule) => rule.test(file) || rule.test(`${file}/`))

/** Refuses a change of this file when it lies in a closed place of its repository. */
function checkFile(file, cwd) {
  if (!file) return
  const asked = path.resolve(cwd, file)
  let there = asked
  while (!existsSync(there)) there = path.dirname(there)
  for (const full of [asked, path.join(realpathSync(there), path.relative(there, asked))]) {
    if (/\/\.claude\/(?:settings[^/]*\.json$|hooks(?:\/|$))/.test(full))
      refuse(`${file} is closed.`)
    let root = path.dirname(full)
    while (root !== '/' && !existsSync(path.join(root, '.git'))) root = path.dirname(root)
    if (root !== '/' && isClosed(path.relative(root, full))) refuse(`${file} is a closed place.`)
  }
}

// ---------------------------------------------------------------- reading a command line

const unreadable = () => refuse('this command line cannot be read. Write it more plainly.')

/** The name that ends a text handed over with <<, read from just behind the sign. */
const textName = (code, i) => code.slice(i).match(/^\s*(['"]?)([\w-]+)\1/) ?? unreadable()

/** That text: it starts behind the line end at `i`. */
function textAfter(code, i, name) {
  const rest = code.slice(i + 1)
  const last = rest.match(new RegExp(`^\\t*${name}$`, 'm'))
  return last
    ? { text: rest.slice(0, last.index), end: i + last.index + last[0].length }
    : { text: rest, end: code.length }
}

/** End of a $( … ) whose inside starts at `i`. */
function closing(code, i) {
  const waiting = []
  for (let depth = 1; i < code.length; i++) {
    const c = code[i]
    if (c === '\\') i++
    else if (c === "'" || c === '"') {
      for (i++; i < code.length && code[i] !== c; i++) if (c === '"' && code[i] === '\\') i++
    } else if (code.startsWith('<<<', i)) i += 2
    else if (code.startsWith('<<', i)) {
      const name = textName(code, i + (code[i + 2] === '-' ? 3 : 2))
      waiting.push(name[2])
      i += name[0].length + 1
    } else if (c === '\n') {
      for (const name of waiting.splice(0)) i = textAfter(code, i, name).end
    } else if (c === '(') depth++
    else if (c === ')' && --depth === 0) return i
  }
  return unreadable()
}

/**
 * The single commands of a command line: their words, the files they write into (>) and the text
 * they get (<<). Commands inside $( ) and ` ` are commands too.
 */
function commandsOf(code) {
  const found = []
  let command
  let word = null
  let target = null
  const waiting = []
  const start = () => (command = { words: [], writes: [], input: null })
  const endWord = () => {
    if (word === null) return
    if (target === '>') command.writes.push(word)
    else if (target === '<<<') command.input = word
    else if (target === null) command.words.push(word)
    word = target = null
  }
  const end = () => {
    endWord()
    if (command.words.length || command.writes.length) found.push(command)
    start()
  }
  /** Reads $( ) or ` ` at position i and returns the position of its last letter, or i when it is none. */
  const inner = (i) => {
    const dollar = code[i] === '$' && code[i + 1] === '('
    if (!dollar && code[i] !== '`') return i
    const last = dollar ? closing(code, i + 2) : code.indexOf('`', i + 1)
    if (last < 0) unreadable()
    found.push(...commandsOf(code.slice(i + (dollar ? 2 : 1), last)))
    word = (word ?? '') + '$( )'
    return last
  }
  start()
  for (let i = 0; i < code.length; i++) {
    const c = code[i]
    if (c === '\\') {
      if (code[i + 1] !== '\n') word = (word ?? '') + (code[i + 1] ?? '')
      i++
    } else if (c === "'") {
      const last = code.indexOf("'", i + 1)
      if (last < 0) unreadable()
      word = (word ?? '') + code.slice(i + 1, last)
      i = last
    } else if (c === '"') {
      word ??= ''
      for (i++; code[i] !== '"'; i++) {
        if (i >= code.length) unreadable()
        const last = inner(i)
        if (last !== i) i = last
        else word += code[i] === '\\' ? code[++i] : code[i]
      }
    } else if (c === '`' || (c === '$' && code[i + 1] === '(')) {
      i = inner(i)
    } else if (c === '#' && word === null) {
      while (i + 1 < code.length && code[i + 1] !== '\n') i++
    } else if (c === '<' || c === '>' || (c === '&' && code[i + 1] === '>')) {
      const sign = code.slice(i).match(/^(?:<<<|<<-?|<\(|>\(|&?>>?\|?|<)/)[0]
      if (/^\d+$/.test(word ?? '')) word = null // the 2 of 2>
      endWord()
      i += sign.length - 1
      if (sign === '<(' || sign === '>(') {
        const last = closing(code, i + 1)
        found.push(...commandsOf(code.slice(i + 1, last)))
        i = last
      } else if (sign === '<<' || sign === '<<-') {
        const name = textName(code, i + 1)
        waiting.push({ command, name: name[2] })
        i += name[0].length
      } else if (code[i + 1] === '&') {
        i++ // >&2
        while (/[\d-]/.test(code[i + 1] ?? '')) i++
      } else target = sign === '<' || sign === '<<<' ? sign : '>'
    } else if (c === '\n' && waiting.length) {
      for (const { command: reader, name } of waiting.splice(0)) {
        const { text, end: last } = textAfter(code, i, name)
        reader.input = text
        i = last
      }
      end()
    } else if (';|&()\n'.includes(c)) end()
    else if (/\s/.test(c)) endWord()
    else word = (word ?? '') + c
  }
  end()
  return found
}

// ---------------------------------------------------------------- judging a command

const RUNS_ANOTHER = new Set(
  'sudo env command builtin exec nohup time nice setsid stdbuf timeout flock xargs npx find'.split(
    ' '
  )
)
const SHELLS = new Set(['bash', 'sh', 'zsh', 'dash'])
const LANGUAGES = new Set(['node', 'python', 'python3', 'perl', 'ruby'])
/** Commands that change the files they name. For a copy only the last name counts. */
const WRITERS = {
  sed: (words) => words.some((word) => /^(?:-[a-zA-Z]*i|--in-place)/.test(word)),
  perl: (words) => words.some((word) => /^-[a-zA-Z]*i/.test(word)),
  prettier: (words) => words.some((word) => word === '--write' || word === '-w'),
  eslint: (words) => words.includes('--fix'),
}
for (const name of 'tee cp mv rm touch truncate ln install patch rsync'.split(' ')) {
  WRITERS[name] = () => true
}
const COPIES = new Set(['cp', 'ln', 'install', 'rsync'])
const judged = (name) =>
  SHELLS.has(name) ||
  LANGUAGES.has(name) ||
  name in WRITERS ||
  ['git', 'gh', 'eval', 'curl', 'wget', 'claude', 'vercel'].includes(name)

function checkCommand(code, cwd) {
  for (const { words: all, writes, input } of commandsOf(code)) {
    for (const file of writes) checkFile(file, cwd)
    let words = all
    while (
      words.length &&
      /^(?:\w+=.*|if|then|elif|else|do|while|until|!|\{|\})$/s.test(words[0])
    ) {
      words = words.slice(1)
    }
    if (!words.length) continue
    if (RUNS_ANOTHER.has(path.basename(words[0]))) {
      const line = words[words.indexOf('-c') + 1]
      if (path.basename(words[0]) === 'flock' && words.includes('-c')) checkCommand(line, cwd)
      const at = words.findIndex((word, i) => i > 0 && judged(path.basename(word)))
      if (at < 0) continue
      words = words.slice(at)
    }
    const name = path.basename(words[0])
    const args = words.slice(1)
    if (name.includes('$')) refuse('write the name of the command out.')
    if (name === 'cd' && args[0]) cwd = path.resolve(cwd, args[0])
    if (name === 'git') checkGit(args, cwd)
    if (name === 'gh') checkGh(args)
    if (name === 'eval') checkCommand(args.join(' '), cwd)
    if (name === 'claude') refuse('this session starts no other session.')
    if (name === 'vercel') refuse('this session does not release.')
    if (
      (name === 'curl' || name === 'wget') &&
      args.some((arg) => arg.includes('api.github.com'))
    ) {
      refuse('use "gh api" for GitHub.')
    }
    if (SHELLS.has(name)) {
      const flag = args.findIndex((arg) => /^-[a-z]*c$/.test(arg))
      if (flag >= 0) checkCommand(args[flag + 1] ?? '', cwd)
      else if (input !== null) checkCommand(input, cwd)
      else if (!args.some((arg) => !arg.startsWith('-'))) {
        refuse('write the commands out instead of handing them to a shell.')
      }
    }
    if (LANGUAGES.has(name)) checkScript(`${args.join(' ')}\n${input ?? ''}`, cwd)
    if (WRITERS[name]?.(args)) {
      const files = args.filter((arg) => !arg.startsWith('-'))
      for (const file of COPIES.has(name) ? files.slice(-1) : files) checkFile(file, cwd)
    }
  }
}

/** Code given directly to node, python and so on: no way to GitHub, no closed file written. */
function checkScript(code, cwd) {
  if (
    /\b(?:git|gh)\b[^\n;]*\b(?:push|merge|review|workflow|dispatches)\b|api\.github\.com/.test(code)
  ) {
    refuse('call git and gh directly, not from a script.')
  }
  if (/writeFile|appendFile|write_text|\.write\(|open\([^)]*,\s*['"][wax]/.test(code)) {
    for (const [, text] of code.matchAll(/['"`]([^'"`\n]*[./][^'"`\n]*)['"`]/g))
      checkFile(text, cwd)
  }
}

// ---------------------------------------------------------------- git

const WITH_VALUE = new Set(['-C', '-c', '--git-dir', '--work-tree', '--namespace'])
const OTHER_WAYS =
  /^(?:alias|url|remote|push|branch|include|includeif|credential)\.|^core\.(?:hookspath|sshcommand)/i
const PUSH_OPTIONS =
  /^(?:-u|-f|-q|-v|-n|--set-upstream|--force|--force-with-lease(?:=.*)?|--quiet|--verbose|--dry-run|--progress|--porcelain)$/

/** Files git removes, moves or takes from another version. Back to the state of main is always fine. */
function changedByGit(name, rest) {
  const known = (version) => /^(?:HEAD|(?:origin\/)?main)$/.test(version)
  const plain = rest.filter((arg) => !arg.startsWith('-'))
  if (name === 'rm' || name === 'mv') return plain
  if (name === 'checkout') return rest[0] === '--' || known(plain[0]) ? [] : plain.slice(1)
  if (name !== 'restore') return []
  const at = rest.findIndex((arg) => /^(?:-s|--source)/.test(arg))
  const version = rest[at]?.match(/^(?:-s|--source=)(.+)$/)?.[1] ?? rest[at + 1]
  return at < 0 || known(version) ? [] : plain
}

function checkGit(args, cwd) {
  let i = 0
  for (; args[i]?.startsWith('-'); i++) {
    if (args[i] === '-c' && OTHER_WAYS.test(args[i + 1] ?? ''))
      refuse('git settings stay as they are.')
    if (args[i] === '-C') cwd = path.resolve(cwd, args[i + 1] ?? '.')
    if (WITH_VALUE.has(args[i])) i++
  }
  const [name, ...rest] = args.slice(i)
  if (name === 'push') checkPush(rest, cwd)
  if (name === 'merge' && !rest.some((arg) => /^--(?:ff-only|abort|quit)$/.test(arg))) {
    refuse('this session does not merge.')
  }
  if (name === 'pull' && !rest.includes('--ff-only')) {
    refuse('this session does not merge. Use "git fetch origin main".')
  }
  if (name === 'config' && rest.some((arg) => OTHER_WAYS.test(arg))) {
    if (!rest.some((arg) => /^(?:get|list|-l|--get.*|--list)$/.test(arg))) {
      refuse('git settings stay as they are.')
    }
  }
  if (
    name === 'remote' &&
    /^(?:add|set-|rename|rm|remove)/.test(rest.find((arg) => !arg.startsWith('-')) ?? '')
  ) {
    refuse('git settings stay as they are.')
  }
  for (const file of changedByGit(name, rest)) checkFile(file, cwd)
  if (/^(?:send-pack|http-push|update-ref|subtree|svn)$/.test(name ?? '')) {
    refuse(`"git ${name}" is not used here.`)
  }
}

function checkPush(args, cwd) {
  const plain = args.filter((arg) => !arg.startsWith('-'))
  const option = args.find((arg) => arg.startsWith('-') && !PUSH_OPTIONS.test(arg))
  if (option) refuse(`"git push ${option}" is not used here.`)
  const [remote, ...branches] = plain
  if (remote !== 'origin' || !branches.length) {
    refuse('name the place and the branch: git push -u origin claude/repair-<date>-<place>')
  }
  for (const branch of branches) {
    const [from, to = from] = branch.replace(/^\+/, '').split(':')
    if (!from || !OWN_BRANCH.test(to)) {
      refuse('only branches named claude/repair-… or claude/ask-… are pushed.')
    }
    let files
    try {
      files = execFileSync(
        'git',
        ['diff', '--name-only', '--no-renames', '-z', `origin/main...${from}`],
        {
          cwd,
          encoding: 'utf8',
          maxBuffer: 1 << 28,
          timeout: 60_000,
          stdio: ['ignore', 'pipe', 'ignore'],
        }
      )
    } catch {
      refuse('the branch cannot be compared with main. Run "git fetch origin main" first.')
    }
    const closed = files.split('\0').find((file) => file && isClosed(file))
    if (closed) refuse(`the branch changes a closed place: ${closed}`)
  }
}

// ---------------------------------------------------------------- GitHub

const GH_READS =
  /^(?:pr (?:view|list|diff|checks|status)|run (?:list|view|watch|download)|workflow (?:list|view)|repo view|auth status)$/
const GH_OWN = /^pr (?:create|close|lock)$/
const REPOSITORY = String.raw`repos/(?:[^/]+/[^/]+|\$\{?\w+\}?)`
/** What the session may change through the API: open, edit or close a pull request, lock its comments. */
const API_WRITES = [
  ['POST', new RegExp(`^${REPOSITORY}/pulls$`)],
  ['PATCH', new RegExp(`^${REPOSITORY}/pulls/\\d+$`)],
  ['PUT', new RegExp(`^${REPOSITORY}/issues/\\d+/lock$`)],
]

function checkGh(args) {
  if (args[0] === 'api') return checkApi(args.slice(1))
  const words = args.filter(
    (arg, i) => !arg.startsWith('-') && !/^(?:-R|--repo)$/.test(args[i - 1] ?? '')
  )
  const name = words.slice(0, 2).join(' ')
  if (name && !GH_READS.test(name) && !GH_OWN.test(name)) {
    refuse(`"gh ${name}": this session does not merge, approve, answer or start anything.`)
  }
}

function checkApi(args) {
  let address = null
  let method = null
  let sends = false
  for (let i = 0; i < args.length; i++) {
    const arg = args[i]
    const [, flag, attached] = arg.match(/^(--[\w-]+|-[a-zA-Z])(?:=?([^]+))?$/) ?? []
    if (!flag) {
      address ??= arg
      continue
    }
    if (/^(?:--paginate|--slurp|--silent|--verbose|--include|-i)$/.test(flag)) continue
    const value = attached ?? args[++i] ?? ''
    if (flag === '-X' || flag === '--method') method = value.toUpperCase()
    if (/^(?:-f|-F|--field|--raw-field|--input)$/.test(flag)) sends = true
    if (/method-override/i.test(value)) refuse('this header is not used here.')
  }
  method ??= sends ? 'POST' : 'GET'
  if (method === 'GET') return
  const place = (address ?? '').replace(/^(?:https:\/\/api\.github\.com)?\//, '')
  if (!API_WRITES.some(([allowed, rule]) => allowed === method && rule.test(place))) {
    refuse(`"${method} ${place}": this session does not merge, approve, answer or start anything.`)
  }
}

// ---------------------------------------------------------------- what Claude Code is about to do

function check({ tool_name: tool, tool_input: input = {}, cwd = process.cwd() }) {
  if (/^(?:Edit|MultiEdit|Write|NotebookEdit)$/.test(tool)) {
    checkFile(input.file_path ?? input.notebook_path ?? refuse('no file named.'), cwd)
  }
  if (/^(?:Bash|Monitor)$/.test(tool)) checkCommand(input.command ?? '', cwd)
  // Connected apps, other sessions and timed tasks: none of them belongs to a repair.
  if (/^mcp__/.test(tool) || /^(?:CronCreate|RemoteTrigger|SendMessage)$/.test(tool)) {
    refuse(`${tool} does not belong to a repair.`)
  }
}

try {
  check(JSON.parse(readFileSync(0, 'utf8')))
} catch (error) {
  const reason = error instanceof Refused ? error.message : 'this step could not be checked.'
  process.stderr.write(`Repair session, not done: ${reason}\n`)
  process.exit(2)
}
