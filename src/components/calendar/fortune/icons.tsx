/**
 * 쉬운 달력 아이콘 — 한 번 그린 SVG 심볼을 <use> 로 재사용한다. 색은 .root 의 토큰
 * (--sun · --cloud · --plain · --cutout)을 상속해 라이트/다크가 같이 바뀐다.
 * 표시는 색만이 아니라 *모양*으로도 다르다: 해(좋음) · 해+별(최고) · 해+구름(들쭉날쭉) ·
 * 줄(보통) · 구름(쉬어 가기).
 */
import type { DayKind } from '@/lib/calendar-engine/plain/plainTypes'

export type IconId =
  | DayKind
  | 'new'
  | 'full'
  | 'season'
  | 'left'
  | 'right'
  | 'close'
  | 'yes'
  | 'ease'
  | 'cal'
  | 'chat'
  | 'share'
  | 'logo'
  | 'pillars'
  | 'orbit'

export function Icon({ id, className }: { id: IconId; className?: string }) {
  return (
    <svg className={className} aria-hidden="true" focusable="false">
      <use href={`#fc-${id}`} />
    </svg>
  )
}

export function IconSprite() {
  return (
    <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true" focusable="false">
      <defs>
        <path
          id="fc-p-cloud"
          d="M7 19h10.5a4 4 0 0 0 .6-7.95A5.5 5.5 0 0 0 7.4 10.2 4.4 4.4 0 0 0 7 19z"
        />
      </defs>
      <symbol id="fc-good" viewBox="0 0 24 24">
        <circle cx="12" cy="12" r="4.6" fill="var(--sun)" />
        <g stroke="var(--sun)" strokeWidth="1.9" strokeLinecap="round">
          <path d="M12 2.6v2.3M12 19.1v2.3M2.6 12h2.3M19.1 12h2.3M5.35 5.35l1.6 1.6M17.05 17.05l1.6 1.6M5.35 18.65l1.6-1.6M17.05 6.95l1.6-1.6" />
        </g>
      </symbol>
      <symbol id="fc-best" viewBox="0 0 24 24">
        <circle cx="11" cy="13" r="4.4" fill="var(--sun)" />
        <g stroke="var(--sun)" strokeWidth="1.9" strokeLinecap="round">
          <path d="M11 4.1v2.2M11 19.7v2.2M2.1 13h2.2M17.7 13h2.2M4.7 6.7l1.55 1.55M15.75 17.75l1.55 1.55M4.7 19.3l1.55-1.55" />
        </g>
        <path
          d="M19 .9l1.45 3.15L23.6 5.5l-3.15 1.45L19 10.1l-1.45-3.15L14.4 5.5l3.15-1.45z"
          fill="var(--sun)"
          stroke="var(--cutout)"
          strokeWidth="1.4"
          paintOrder="stroke"
          strokeLinejoin="round"
        />
      </symbol>
      <symbol id="fc-mixed" viewBox="0 0 24 24">
        <circle cx="8.6" cy="8.6" r="3.5" fill="var(--sun)" />
        <g stroke="var(--sun)" strokeWidth="1.7" strokeLinecap="round">
          <path d="M8.6 1.6v1.7M1.6 8.6h1.7M3.65 3.65l1.2 1.2M13.55 3.65l-1.2 1.2M3.65 13.55l1.2-1.2" />
        </g>
        <use
          href="#fc-p-cloud"
          transform="translate(3.6 3.2) scale(.86)"
          fill="var(--cloud)"
          stroke="var(--cutout)"
          strokeWidth="2.6"
          paintOrder="stroke"
        />
      </symbol>
      <symbol id="fc-ordinary" viewBox="0 0 24 24">
        <path d="M6.5 12h11" stroke="var(--plain)" strokeWidth="3" strokeLinecap="round" />
      </symbol>
      <symbol id="fc-easy" viewBox="0 0 24 24">
        <use href="#fc-p-cloud" transform="translate(-.4 -.6)" fill="var(--cloud)" />
      </symbol>
      <symbol id="fc-new" viewBox="0 0 10 10">
        <circle cx="5" cy="5" r="4" fill="currentColor" />
      </symbol>
      <symbol id="fc-full" viewBox="0 0 10 10">
        <circle cx="5" cy="5" r="3.6" fill="none" stroke="currentColor" strokeWidth="1.5" />
      </symbol>
      <symbol id="fc-season" viewBox="0 0 10 10">
        <path
          d="M5 .8v8.4M1.4 2.9l7.2 4.2M1.4 7.1l7.2-4.2"
          stroke="currentColor"
          strokeWidth="1.4"
          strokeLinecap="round"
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
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </symbol>
      <symbol id="fc-right" viewBox="0 0 24 24">
        <path
          d="M9.5 5.5L16 12l-6.5 6.5"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </symbol>
      <symbol id="fc-close" viewBox="0 0 24 24">
        <path
          d="M6.5 6.5l11 11M17.5 6.5l-11 11"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
      </symbol>
      <symbol id="fc-yes" viewBox="0 0 20 20">
        <circle cx="10" cy="10" r="9" fill="var(--sun-soft)" />
        <path
          d="M6.2 10.3l2.6 2.6 5-5.4"
          fill="none"
          stroke="var(--sun)"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </symbol>
      <symbol id="fc-ease" viewBox="0 0 20 20">
        <circle cx="10" cy="10" r="9" fill="var(--cloud-soft)" />
        <path
          d="M6.4 10h7.2"
          fill="none"
          stroke="var(--cloud)"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </symbol>
      <symbol id="fc-cal" viewBox="0 0 24 24">
        <g
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <rect x="3.5" y="5" width="17" height="15.5" rx="3" />
          <path d="M3.5 10h17M8 3v4M16 3v4M12 13v5M9.5 15.5h5" />
        </g>
      </symbol>
      <symbol id="fc-chat" viewBox="0 0 24 24">
        <path
          d="M5 18.5V7.5A3 3 0 0 1 8 4.5h8a3 3 0 0 1 3 3v6a3 3 0 0 1-3 3H9.5L5 19.5z"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinejoin="round"
        />
      </symbol>
      {/* 'Why this mark' 카드 — 사주(네 기둥) · 점성(궤도). */}
      <symbol id="fc-pillars" viewBox="0 0 24 24">
        <g fill="currentColor">
          <rect x="3" y="5" width="3.2" height="14" rx="1.2" />
          <rect x="8.1" y="5" width="3.2" height="14" rx="1.2" />
          <rect x="13.2" y="5" width="3.2" height="14" rx="1.2" />
          <rect x="18.3" y="5" width="3.2" height="14" rx="1.2" opacity=".45" />
        </g>
      </symbol>
      <symbol id="fc-orbit" viewBox="0 0 24 24">
        <ellipse
          cx="12"
          cy="12"
          rx="9.5"
          ry="4.2"
          transform="rotate(-20 12 12)"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
        />
        <circle cx="12" cy="12" r="3.4" fill="currentColor" />
        <circle cx="20" cy="8.6" r="1.7" fill="currentColor" />
      </symbol>
      <symbol id="fc-logo" viewBox="0 0 24 24">
        <circle cx="12" cy="12" r="4" fill="currentColor" />
        <path
          d="M12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </symbol>
    </svg>
  )
}
