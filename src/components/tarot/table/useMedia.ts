import { useEffect, useState } from 'react'

/** 화면 조건이 지금 맞는가. 서버와 첫 그리기에서는 언제나 false. */
export function useMedia(query: string): boolean {
  const [matches, setMatches] = useState(false)
  useEffect(() => {
    const media = window.matchMedia?.(query)
    if (!media) return
    const read = () => setMatches(media.matches)
    read()
    media.addEventListener('change', read)
    return () => media.removeEventListener('change', read)
  }, [query])
  return matches
}
