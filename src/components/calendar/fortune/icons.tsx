/**
 * 쉬운 달력 아이콘 — 한 번 그린 SVG 심볼을 <use> 로 재사용한다. 모든 심볼은 currentColor 로 칠하고,
 * 색은 쓰는 곳의 클래스(.root 토큰 --sun · --best-ink · --slate …)가 정한다 — 지난 날은 같은 모양을
 * 흐린 회색으로(표시는 남긴다), 라이트/다크도 같이 바뀐다.
 *
 * 압축 달력(K1r2r3) 표시는 셋뿐이다: 해(좋음) · 별(최고, 그달 엔진 best 하나) · 구름(쉬어 가기).
 * mixed · ordinary 는 표시 없음(drawnState 'none'). 표시는 색만이 아니라 모양으로도 다르다.
 * 링크 미리보기 그림(src/lib/share/dayMarks.ts)은 색을 박은 자기 사본을 쓴다.
 */
import type { DrawnMark } from '@/lib/calendar-engine/plain/plainWords'

export type IconId =
  | Exclude<DrawnMark, 'none'>
  | 'left'
  | 'right'
  | 'close'
  | 'yes'
  | 'no'
  | 'cal'
  | 'chat'
  | 'share'
  | 'logo'
  | 'clock'
  | 'moon'

export function Icon({ id, className }: { id: IconId; className?: string }) {
  return (
    <svg className={className} aria-hidden="true" focusable="false">
      <use href={`#fc-${id}`} />
    </svg>
  )
}

/** 그려지는 표시의 아이콘 — 표시 없는 날(none)은 그리지 않는다. */
export function MarkIcon({ mark, className }: { mark: DrawnMark; className?: string }) {
  if (mark === 'none') return null
  return <Icon id={mark} className={className} />
}

export function IconSprite() {
  return (
    <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true" focusable="false">
      <symbol id="fc-good" viewBox="0 0 24 24">
        <circle cx="12" cy="12" r="4.6" fill="currentColor" />
        <g stroke="currentColor" strokeWidth="2" strokeLinecap="round">
          <path d="M12 2.6v2.3M12 19.1v2.3M2.6 12h2.3M19.1 12h2.3M5.35 5.35l1.6 1.6M17.05 17.05l1.6 1.6M5.35 18.65l1.6-1.6M17.05 6.95l1.6-1.6" />
        </g>
      </symbol>
      <symbol id="fc-best" viewBox="0 0 24 24">
        <path
          d="M12 2.2l2.95 6.1 6.7.85-4.9 4.65 1.25 6.65L12 17.2l-6 3.25 1.25-6.65L2.35 9.15l6.7-.85z"
          fill="currentColor"
        />
      </symbol>
      <symbol id="fc-easy" viewBox="0 0 24 24">
        <path
          d="M6.6 19h11a4.3 4.3 0 0 0 .55-8.55A5.8 5.8 0 0 0 7 9.6 4.7 4.7 0 0 0 6.6 19z"
          fill="currentColor"
        />
      </symbol>
      <symbol id="fc-share" viewBox="0 0 24 24">
        <path
          d="M12 3.5v11M7.5 8L12 3.5 16.5 8M6 12.5v6.25c0 .97.78 1.75 1.75 1.75h8.5c.97 0 1.75-.78 1.75-1.75V12.5"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </symbol>
      <symbol id="fc-left" viewBox="0 0 24 24">
        <path
          d="M14.5 5.5L8 12l6.5 6.5"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </symbol>
      <symbol id="fc-right" viewBox="0 0 24 24">
        <path
          d="M9.5 5.5L16 12l-6.5 6.5"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </symbol>
      <symbol id="fc-close" viewBox="0 0 24 24">
        <path
          d="M6.5 6.5l11 11M17.5 6.5l-11 11"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.3"
          strokeLinecap="round"
        />
      </symbol>
      <symbol id="fc-yes" viewBox="0 0 24 24">
        <path
          d="M5 12.5l4.5 4.5L19 7.5"
          fill="none"
          stroke="currentColor"
          strokeWidth="3.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </symbol>
      <symbol id="fc-no" viewBox="0 0 24 24">
        <path
          d="M6 12h12"
          fill="none"
          stroke="currentColor"
          strokeWidth="3.2"
          strokeLinecap="round"
        />
      </symbol>
      <symbol id="fc-cal" viewBox="0 0 24 24">
        <g fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
          <rect x="3.5" y="5" width="17" height="15.5" rx="3" />
          <path d="M3.5 10h17M8 3v4M16 3v4" />
        </g>
      </symbol>
      <symbol id="fc-clock" viewBox="0 0 24 24">
        <g fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
          <circle cx="12" cy="12" r="8.5" />
          <path d="M12 7.5V12l3 2" />
        </g>
      </symbol>
      <symbol id="fc-moon" viewBox="0 0 24 24">
        <circle cx="12" cy="12" r="7.5" fill="none" stroke="currentColor" strokeWidth="2" />
      </symbol>
      <symbol id="fc-chat" viewBox="0 0 24 24">
        <path
          d="M5 5.5h14a1.5 1.5 0 0 1 1.5 1.5v9a1.5 1.5 0 0 1-1.5 1.5H10l-4.5 3.5V17.5H5A1.5 1.5 0 0 1 3.5 16V7A1.5 1.5 0 0 1 5 5.5z"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinejoin="round"
        />
      </symbol>
      <symbol id="fc-logo" viewBox="0 0 24 24">
        <circle cx="12" cy="12" r="3" fill="currentColor" />
        <path
          d="M12 2.5v3.2M12 18.3v3.2M2.5 12h3.2M18.3 12h3.2"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </symbol>
    </svg>
  )
}
