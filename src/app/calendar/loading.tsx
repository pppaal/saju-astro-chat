import DestinyShellSkeleton from '@/components/calendar/DestinyShellSkeleton'
import AfterTapOnly from './AfterTapOnly'

// 다른 페이지에서 달력 링크를 누르면 서버가 답할 때까지 보이는 화면(Next 가 미리 받아 두어 바로 뜬다). 없으면
// 느린 연결에서 눌러도 아무 일이 없는 것처럼 보인다. 주소로 바로 들어온 사람에게는 나가지 않는다(AfterTapOnly)
// — 그 사람의 첫 HTML 은 페이지가 스스로 고른 첫 화면이다(page.tsx 머리말).
export default function Loading() {
  return (
    <>
      <AfterTapOnly />
      <DestinyShellSkeleton />
    </>
  )
}
