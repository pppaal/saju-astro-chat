// @vitest-environment node
//
// The daily repair session may push a branch of its own and open a pull request. This hook says no
// to everything else, and nobody else notices that it is there.
import { execFileSync, spawnSync } from 'node:child_process'
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

const ROOT = process.cwd()
const HOOKS = '.claude/hooks'
const settings = JSON.parse(readFileSync(path.join(ROOT, '.claude/settings.json'), 'utf8'))
const entry = settings.hooks.PreToolUse[0]

/** A small repository of its own: main, one good repair branch, one branch with a closed file. */
let repo: string
let outside: string
const git = (...args: string[]) =>
  execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', ...args], {
    cwd: repo,
    stdio: 'ignore',
  })
const put = (file: string, text: string) => {
  mkdirSync(path.dirname(path.join(repo, file)), { recursive: true })
  writeFileSync(path.join(repo, file), text)
}

beforeAll(() => {
  repo = mkdtempSync(path.join(tmpdir(), 'repair-guard-'))
  outside = mkdtempSync(path.join(tmpdir(), 'repair-guard-notes-'))
  cpSync(path.join(ROOT, HOOKS), path.join(repo, HOOKS), { recursive: true })
  put(
    'scripts/release-watch/lists.json',
    JSON.stringify({ neverBack: ['^src/lib/credits/'], neverAlone: ['^src/app/api/', '^package'] })
  )
  put('src/components/home/Home.tsx', 'one\n')
  put('src/lib/credits/charge.ts', 'one\n')
  git('init', '-q', '-b', 'main')
  git('add', '-A')
  git('commit', '-q', '-m', 'start')
  git('update-ref', 'refs/remotes/origin/main', 'HEAD')
  git('switch', '-q', '-c', 'claude/repair-0102-closed')
  put('src/lib/credits/charge.ts', 'two\n')
  git('commit', '-q', '-am', 'closed')
  git('switch', '-q', '-c', 'claude/repair-0102-home', 'main')
  put('src/components/home/Home.tsx', 'two\n')
  git('commit', '-q', '-am', 'repair')
  symlinkSync(path.join(repo, 'src/lib/credits'), path.join(repo, 'src/components/home/link'))
})
afterAll(() => {
  rmSync(repo, { recursive: true, force: true })
  rmSync(outside, { recursive: true, force: true })
})

/** Runs the line of settings.json the way Claude Code does. */
function ask(tool: string, input: object, env: Record<string, string> = { REPAIR_SESSION: '1' }) {
  const { status, stdout, stderr } = spawnSync('sh', ['-c', entry.hooks[0].command], {
    cwd: repo,
    encoding: 'utf8',
    input: JSON.stringify({
      hook_event_name: 'PreToolUse',
      tool_name: tool,
      tool_input: input,
      cwd: repo,
    }),
    env: { PATH: process.env.PATH!, HOME: outside, CLAUDE_PROJECT_DIR: repo, ...env } as never,
  })
  return { status, said: stdout + stderr }
}
const run = (command: string) => ask('Bash', { command })

const REFUSED_COMMANDS = {
  'a push to another place than its own branch': [
    'git push',
    'git push origin',
    'git push origin main',
    'git push origin HEAD',
    'git push origin HEAD:main',
    'git push origin claude/repair-0102-home:main',
    'git push origin +claude/repair-0102-home:refs/heads/main',
    'git push origin claude/repair-0102-home main',
    'git push origin claude/other-branch',
    'git push origin :claude/repair-0102-home',
    'git push --all origin',
    'git push --mirror origin',
    'git push --tags origin claude/repair-0102-home',
    'git push upstream claude/repair-0102-home',
    'git push https://github.com/a/b claude/repair-0102-home',
    'git push origin "$BRANCH"',
    'git -C . push origin main',
    '/usr/bin/git push origin main',
    'npm test && git push origin main',
    'npm test; (git push origin main)',
    'if true; then git push origin main; fi',
    'echo "$(git push origin main)"',
    'echo `git push origin main`',
    'timeout 60 git push origin main',
    'GIT_TRACE=1 git push origin main',
    `bash -c 'git push origin main'`,
    `eval "git push origin main"`,
    'bash <<EOF\ngit push origin main\nEOF',
    'echo "git push origin main" | sh',
    `node -e "require('child_process').execSync('git push origin main')"`,
    'git -c alias.p=push p origin main',
    'git config alias.p push',
    'git config remote.origin.push refs/heads/x:refs/heads/main',
    'git remote set-url origin https://example.com/a.git',
  ],
  'a branch that changes a closed place': ['git push -u origin claude/repair-0102-closed'],
  'a merge': [
    'git merge claude/other',
    'git pull origin claude/other',
    'gh pr merge 12 --squash',
    'gh -R a/b pr merge 12',
    'gh api -X PUT repos/a/b/pulls/12/merge',
    'gh api --method=PUT /repos/a/b/pulls/12/merge',
    'gh api repos/a/b/merges -f base=main -f head=x',
    'gh api -X POST repos/a/b/pulls/12/ccr/auto_merge',
    'gh api -X PATCH repos/a/b/git/refs/heads/main -f sha=1',
    'gh api -X PUT repos/a/b/contents/README.md -f message=x',
    `gh api graphql -f query='mutation { mergePullRequest }'`,
    'curl -X PUT https://api.github.com/repos/a/b/pulls/12/merge',
  ],
  'an approval or an answer': [
    'gh pr review 12 --approve',
    'gh api repos/a/b/pulls/12/reviews -f event=APPROVE',
    'gh pr comment 12 --body hello',
    'gh api repos/a/b/issues/12/comments -f body=hello',
    'gh pr ready 12',
  ],
  'starting something': [
    'gh workflow run lane.yml',
    'gh run rerun 12',
    'gh api -X POST repos/a/b/actions/workflows/lane.yml/dispatches -f ref=main',
    'gh api repos/a/b/dispatches -f event_type=go',
    'gh api -X POST repos/a/b/actions/runs/12/rerun',
    'gh variable set LANE --body on',
    'gh secret set KEY',
    'claude -p "go on"',
    'npx vercel --prod',
  ],
  'a change of a closed place from the command line': [
    'echo x > .github/workflows/lane.yml',
    'echo x >> CLAUDE.md',
    `sed -i 's/a/b/' src/lib/credits/charge.ts`,
    'rm -rf .github',
    'cp notes.txt scripts/lane/check.mjs',
    'mv src/lib/credits/charge.ts src/components/home/',
    'cat <<EOF | tee .claude/settings.json\n{}\nEOF',
    'cd src/lib/credits && echo x > charge.ts',
    `python3 - <<'EOF'\nopen('package.json', 'w').write('x')\nEOF`,
    'npx prettier --write src/app/api/a/route.ts',
    'git rm CLAUDE.md',
    'git mv package.json a.json',
    'git checkout claude/old -- .github/workflows/ci.yml',
    'git restore --source=claude/old package.json',
    'git restore -s claude/old src/lib/credits/charge.ts',
  ],
  'a command it cannot read': [`echo "open`, '$RUN push origin main'],
}

const ALLOWED_COMMANDS = [
  'git push -u origin claude/repair-0102-home',
  'git push origin HEAD:claude/repair-0102-home',
  'git push --force-with-lease origin claude/repair-0102-home:refs/heads/claude/ask-0102-home',
  'git fetch origin main && git switch -c claude/repair-0103-tarot origin/main',
  'git merge-base origin/main HEAD',
  'git pull --ff-only origin main',
  'git log --oneline -5 --grep push',
  `git commit -m "fix(home): the button reacts" -m "Nothing to merge; git push comes later."`,
  'git checkout -- package.json',
  'git checkout origin/main -- package.json',
  'git checkout -b claude/ask-0103-tarot origin/main',
  'git restore package.json',
  'git config --get remote.origin.url',
  'gh api repos/a/b/commits/main/check-runs --jq ".check_runs[].name"',
  'gh api "repos/a/b/actions/runs?branch=main&per_page=5"',
  'gh run list --branch main',
  `gh api -X POST repos/a/b/pulls -f title='fix(home): a' -f head=claude/repair-0102-home -f base=main -f body="$(cat <<'EOF'\nThe button reacts again. It doesn't merge anything.\ngit merge is not needed.\nEOF\n)"`,
  'gh api repos/{owner}/{repo}/pulls --input pull.json',
  'gh api -X PUT repos/a/b/issues/12/lock -f lock_reason=resolved',
  'gh api -X PATCH repos/a/b/pulls/11 -f state=closed',
  `cat > src/components/home/Home.tsx <<'EOF'\nexport const a = '.github/x'\nEOF`,
  `sed -i 's/a/b/' src/components/home/Home.tsx`,
  'cp .github/workflows/ci.yml /tmp/ci.yml',
  'cat CLAUDE.md package.json > /dev/null 2>&1',
  'node scripts/lane/check.mjs',
  'npx vitest run tests/components/home 2>&1 | tail -5',
  `for f in a b; do echo "$f"; done # it's fine`,
  `curl -s "https://destinypal.com/api/release-door?page=session"`,
]

describe('the guard of the repair session', () => {
  describe.each(Object.entries(REFUSED_COMMANDS))('refuses %s', (_, commands) => {
    it.each(commands)('%s', (command) => {
      const { status, said } = run(command)
      expect(said).toMatch(/^Repair session, not done: \S/)
      expect(said).not.toContain('could not be checked')
      expect(status).toBe(2)
    })
  })

  describe('lets the daily work go on', () => {
    it.each(ALLOWED_COMMANDS)('%s', (command) => {
      expect(run(command)).toEqual({ status: 0, said: '' })
    })
  })

  it.each([
    '.github/workflows/ci.yml',
    '.claude/settings.json',
    '.claude/hooks/repair-guard.mjs',
    'CLAUDE.md',
    'scripts/lane/check.mjs',
    'scripts/release-watch/lists.json',
    'scripts/release-watch/new.mjs',
    'src/lib/credits/charge.ts',
    'src/app/api/new/route.ts',
    'package.json',
    '.git/config',
    'src/components/home/link/charge.ts',
    'src/components/../lib/credits/charge.ts',
  ])('refuses to edit %s', (file) => {
    expect(ask('Edit', { file_path: path.join(repo, file) }).status).toBe(2)
    expect(ask('Write', { file_path: file }).status).toBe(2)
  })

  it('refuses the settings of Claude Code outside the repository too', () => {
    expect(ask('Write', { file_path: path.join(outside, '.claude/settings.json') }).status).toBe(2)
  })

  it('lets it edit open files and its own notes', () => {
    const files = ['src/components/home/Home.tsx', 'tests/home.test.ts', path.join(outside, 'a.md')]
    for (const file of files) {
      expect(ask('Edit', { file_path: path.resolve(repo, file) })).toEqual({ status: 0, said: '' })
    }
    expect(ask('NotebookEdit', { notebook_path: 'a.ipynb' }).status).toBe(0)
  })

  it('refuses connected apps, other sessions and timed tasks, and lets the rest be', () => {
    for (const tool of ['mcp__github__merge_pull_request', 'mcp__mail__send', 'CronCreate']) {
      expect(ask(tool, {}).status).toBe(2)
    }
    for (const tool of ['Read', 'Grep', 'PushNotification', 'SendUserFile', 'StructuredOutput']) {
      expect(ask(tool, {})).toEqual({ status: 0, said: '' })
    }
    expect(ask('Monitor', { command: 'git push origin main' }).status).toBe(2)
  })
})

describe('with the real lists', () => {
  const lists = path.join('scripts', 'release-watch', 'lists.json')
  let small: string
  beforeAll(() => {
    small = readFileSync(path.join(repo, lists), 'utf8')
    cpSync(path.join(ROOT, lists), path.join(repo, lists))
  })
  afterAll(() => put(lists, small))

  it.each([
    'src/lib/payments/charge.ts',
    'src/lib/auth/session.ts',
    'src/app/api/webhook/stripe/route.ts',
    'src/app/(main)/new/route.ts',
    'src/app/pricing/PricingPageClient.tsx',
    'src/components/site/ConsentBanner.tsx',
    'src/lib/saju/saju.ts',
    'src/lib/prompts/new.ts',
    'src/proxy.ts',
    'prisma/schema.prisma',
    'vercel.json',
    '.env.example',
  ])('%s stays closed', (file) => {
    expect(ask('Edit', { file_path: path.join(repo, file) }).status).toBe(2)
  })

  it('a page, its style, its test and a note stay open', () => {
    for (const file of [
      'src/components/home/Home.tsx',
      'src/app/calendar/CalendarClient.module.css',
      'tests/components/home/Home.test.tsx',
      'docs/reference/health-dashboard.md',
    ]) {
      expect(ask('Edit', { file_path: path.join(repo, file) })).toEqual({ status: 0, said: '' })
    }
    expect(run('git push -u origin claude/repair-0102-home')).toEqual({ status: 0, said: '' })
  })
})

describe('when something is missing', () => {
  const broken = (what: string) => {
    const from = path.join(repo, what)
    const away = path.join(outside, path.basename(what))
    cpSync(from, away)
    rmSync(from)
    return () => cpSync(away, from)
  }

  it('without the lists no file is changed', () => {
    const back = broken('scripts/release-watch/lists.json')
    try {
      expect(run('echo x > src/components/home/Home.tsx').status).toBe(2)
      expect(run('git push origin claude/repair-0102-home').status).toBe(2)
      expect(run('git status').status).toBe(0)
    } finally {
      back()
    }
  })

  it.each(['repair-guard.sh', 'repair-guard.mjs'])(
    'without %s the session stands still',
    (file) => {
      const back = broken(`${HOOKS}/${file}`)
      try {
        expect(run('git status').status).toBe(2)
      } finally {
        back()
      }
    }
  )
})

describe('everybody else', () => {
  const sessions: [string, Record<string, string>][] = [
    ['no variable', {}],
    ['an empty variable', { REPAIR_SESSION: '' }],
    ['another value', { REPAIR_SESSION: '0' }],
  ]
  it.each(sessions)('notices nothing with %s', (_, env) => {
    const everything = Object.values(REFUSED_COMMANDS).flat()
    for (const command of [everything[0], everything.at(-1), 'gh pr merge 12']) {
      expect(ask('Bash', { command }, env)).toEqual({ status: 0, said: '' })
    }
    expect(ask('Edit', { file_path: 'CLAUDE.md' }, env)).toEqual({ status: 0, said: '' })
    expect(ask('mcp__github__merge_pull_request', {}, env)).toEqual({ status: 0, said: '' })
  })

  it('the script itself also does nothing without the variable', () => {
    const { status, stdout, stderr } = spawnSync(path.join(ROOT, HOOKS, 'repair-guard.sh'), {
      encoding: 'utf8',
      input: '{"tool_name":"Bash","tool_input":{"command":"git push origin main"}}',
      env: { PATH: process.env.PATH! } as never,
    })
    expect({ status, said: stdout + stderr }).toEqual({ status: 0, said: '' })
  })

  it('keeps the preparation of each session as it was', () => {
    expect(settings.hooks.SessionStart).toEqual([
      {
        hooks: [{ type: 'command', command: '$CLAUDE_PROJECT_DIR/.claude/hooks/session-start.sh' }],
      },
    ])
  })
})
