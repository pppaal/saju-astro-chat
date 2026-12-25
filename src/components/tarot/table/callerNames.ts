'use client'

// 공유 그림에서 지울 이름들. 리더는 계정에 저장한 이름을 듣는데, 그 이름은 로그인할 때의 이름과 다를 수
// 있다(메인 화면에서 바꾼 이름은 세션에 없다). 그래서 그림을 만들기 전에 저장된 이름을 물어본다.

import { useSession } from 'next-auth/react'
import { useEffect, useState } from 'react'
import { cleanShareHook } from '@/components/tarot/shareCardData'
import { apiFetch } from '@/lib/api'
import { hideName } from '@/lib/tarot/hideName'

const WAIT_MS = 5000
const NOBODY: readonly string[] = []

/** 이름들, 아직 묻는 중이면 'asking', 물어보지 못했으면 'unknown' — 그때는 리더의 말을 그림에 넣지 않는다. */
export type CallerNames = readonly string[] | 'asking' | 'unknown'

async function savedName(signal: AbortSignal): Promise<string | null | undefined> {
  const res = await apiFetch('/api/me/profile', { suppressAuthModal: true, signal })
  if (!res.ok) return undefined
  const { user } = (await res.json()) as { user?: { name?: string | null } }
  return user && (user.name ?? null)
}

export function useCallerNames(): CallerNames {
  const { data: session, status } = useSession()
  const signedIn = Boolean(session?.user)
  const signInName = session?.user?.name ?? null
  const [saved, setSaved] = useState<string | null | 'asking' | undefined>('asking')
  useEffect(() => {
    if (!signedIn) return
    let live = true
    const stop = new AbortController()
    const timer = setTimeout(() => stop.abort(), WAIT_MS)
    savedName(stop.signal)
      .catch(() => undefined)
      .then((name) => {
        clearTimeout(timer)
        if (live) setSaved(name)
      })
    return () => {
      live = false
      clearTimeout(timer)
      stop.abort()
    }
  }, [signedIn])
  if (status === 'loading' || (signedIn && saved === 'asking')) return 'asking'
  if (!signedIn) return NOBODY
  if (saved === undefined) return 'unknown'
  return [signInName, saved].filter((name): name is string => Boolean(name))
}

/** 그림에 넣을 한 줄. 이름은 지우고, 쓸 수 있는 줄이 없으면 카드 이름(otherwise)으로. */
export function lineWithoutName(
  lines: readonly string[],
  names: readonly string[],
  otherwise: string
): string {
  const nameless = (text: string) => names.reduce(hideName, text)
  // 다듬으면서 따옴표나 끝의 말이 빠지면 부르는 말이 새로 드러날 수 있다. 다듬은 다음 한 번 더 본다.
  const clean = lines.map((line) => nameless(cleanShareHook(nameless(line), 60)).trim())
  return clean.find((line) => line !== '') ?? otherwise
}
