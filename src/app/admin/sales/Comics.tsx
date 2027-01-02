'use client'

// AI가 오늘 혼자 올렸거나 탈이 있어서 안 올린 만화. 칸을 열었을 때만 읽는다. 그림과 빼기 단추는 소셜 화면에 있다.

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { faultsText, lookedToons, type LookedToon } from '../social/toonLook'

type Read = ReturnType<typeof lookedToons> | 'reading' | 'unread'

export function Comics() {
  const [read, setRead] = useState<Read>('reading')
  useEffect(() => {
    let gone = false
    fetch('/api/admin/social/toons', { cache: 'no-store' })
      .then(async (res) => {
        const json = (await res.json()) as { data?: { toons?: { comics?: LookedToon[] } } }
        const comics = json.data?.toons?.comics
        if (!res.ok || !comics) throw new Error('failed')
        if (!gone) setRead(lookedToons(comics))
      })
      .catch(() => {
        if (!gone) setRead('unread')
      })
    return () => {
      gone = true
    }
  }, [])

  return (
    <div className="border-t border-stone-100 pt-3 text-sm text-stone-800">
      <h3 className="text-[13px] font-semibold text-stone-500">오늘 만화</h3>
      <p className="mt-1">{textOf(read)}</p>
      {typeof read === 'object' && read.refused.length > 0 && (
        <ul className="mt-1 list-disc space-y-0.5 pl-5 text-[13px] text-stone-600">
          {read.refused.map((comic) => (
            <li key={comic.id}>
              {comic.title}: {comic.look && faultsText(comic.look)}.
            </li>
          ))}
        </ul>
      )}
      <Link
        href="/admin/social"
        className="inline-block py-2 font-medium text-sky-700 underline underline-offset-2"
      >
        그림을 보고 빼거나 올리기
      </Link>
    </div>
  )
}

function textOf(read: Read): string {
  if (read === 'reading') return '읽는 중…'
  if (read === 'unread') return '못 읽었어요.'
  const { released, refused } = read
  if (released === 0 && refused.length === 0) return 'AI가 혼자 올리거나 막은 만화가 없어요.'
  return `AI가 보고 올린 만화 ${released}개, 탈이 있어서 안 올린 만화 ${refused.length}개.`
}
