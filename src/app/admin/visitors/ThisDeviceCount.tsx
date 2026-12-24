'use client'

import { useEffect, useState } from 'react'
import { isDeviceUncounted, setDeviceUncounted } from '@/lib/analytics/countMark'

/**
 * "이 기기는 방문 수에서 빼기" — 이 브라우저에 표시를 하나 남긴다(countMark). 표시가 있으면
 * 로그인하지 않고 사이트를 봐도 세지 않는다. 로그인한 관리자는 표시가 없어도 세지 않는다.
 */
export default function ThisDeviceCount() {
  // 쿠키는 브라우저에서만 읽을 수 있다 — 화면이 뜬 뒤에 읽는다.
  const [uncounted, setUncounted] = useState(false)
  const [blocked, setBlocked] = useState(false)
  useEffect(() => setUncounted(isDeviceUncounted()), [])

  const change = () => {
    const changed = setDeviceUncounted(!uncounted)
    setBlocked(!changed)
    setUncounted(isDeviceUncounted())
  }

  return (
    <div className="mb-6 rounded-2xl border border-stone-200 bg-white px-4 py-3">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <p role="status" className="text-base leading-relaxed text-stone-700">
          {uncounted
            ? '이 기기는 방문 수에서 빠져 있어요.'
            : '로그인하지 않고 볼 때는 이 기기도 방문 수에 들어가요.'}
        </p>
        <button
          type="button"
          onClick={change}
          className="min-h-[44px] rounded-full border border-stone-300 bg-white px-5 text-base font-medium text-stone-700 transition hover:bg-stone-100"
        >
          {uncounted ? '이 기기도 다시 세기' : '이 기기는 방문 수에서 빼기'}
        </button>
      </div>
      {blocked && (
        <p role="alert" className="mt-2 text-base leading-relaxed text-rose-800">
          바꾸지 못했어요. 이 브라우저가 쿠키를 막고 있어요. 쿠키를 허용한 뒤 다시 눌러 주세요.
        </p>
      )}
    </div>
  )
}
