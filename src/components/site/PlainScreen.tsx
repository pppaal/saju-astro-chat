import { INK, INK_2, INK_3, PAPER, SEAL } from '@/lib/social/cardDesign/ink/tokens'
import { ERROR_WORDS, type ErrorWords } from './errorWords'
import type { SiteLocale } from './links'

/**
 * The look of a screen that can't count on any file of the site: this one and the offline page
 * (src/lib/pwa/offlinePage.ts). Same measures as tokens.css, written out.
 */
export const PLAIN_CSS = `
html:has(.dp-plain){background:${PAPER};color-scheme:light}
.dp-plain{box-sizing:border-box;min-height:100vh;min-height:100dvh;display:flex;flex-direction:column;padding:20px 20px 40px;background:${PAPER};color:${INK_2};font:400 18px/1.5 system-ui,-apple-system,Segoe UI,Roboto,Apple SD Gothic Neo,Malgun Gothic,sans-serif;text-align:left;overflow-wrap:break-word}
.dp-plain h1,.dp-plain p{margin:0}
.dp-brand,.dp-plain h1{color:${INK};font-family:Iowan Old Style,Palatino Linotype,Georgia,Apple SD Gothic Neo,Malgun Gothic,serif;font-weight:500}
.dp-brand,.dp-plain>div{width:100%;max-width:34rem}
.dp-plain>div{margin:auto}
.dp-plain>.dp-brand{margin:0 auto;padding:10px 0;font-size:22px;text-decoration:none}
.dp-plain svg{display:block;margin-bottom:28px}
.dp-plain h1{font-size:clamp(34px,28px + 2.2vw,48px);letter-spacing:-.015em;line-height:1.1}
.dp-plain h1+p{margin-top:16px;font-size:19px}
.dp-go{display:flex;flex-wrap:wrap;gap:12px;margin:28px 0}
.dp-go>*{box-sizing:border-box;min-height:54px;padding:14px 26px;border:2px solid ${INK};border-radius:5px 3px 6px 3px/3px 6px 3px 5px;background:none;color:${INK};font:inherit;font-weight:600;line-height:22px;text-decoration:none;cursor:pointer}
.dp-go>:first-child{background:${INK};color:${PAPER}}
.dp-go>[aria-disabled=true]{opacity:.6;cursor:default}
.dp-plain :focus-visible{outline:3px solid ${SEAL}!important;outline-offset:3px!important}
.dp-go~p{color:${INK_3};font-size:16px}
@media (max-height:480px) and (min-width:480px){.dp-plain svg{float:right;margin:0 0 12px 24px}}
.dp-late>*{animation:dp-late 1ms 1.5s both}
@keyframes dp-late{from{visibility:hidden}}
`

export interface PlainScreenProps extends Partial<ErrorWords> {
  locale: SiteLocale
  /** An error digest, never the message of the error. */
  code?: string
  /** Only paper at first; the words come when the drawn screen has not arrived after 1.5 seconds. */
  late?: boolean
}

/**
 * The last screen that still works when everything else is gone. It brings its own few styles, needs no
 * file, no script and no provider, and both ways on are plain links: "Try again" opens this same
 * address from scratch. Used by global-error, by the one ErrorBoundary, and by NoticePage when its
 * drawn screen can't be fetched or takes too long.
 */
export function PlainScreen({ locale, title, text, code, late }: PlainScreenProps) {
  const words = ERROR_WORDS[locale]
  return (
    <div className={late ? 'dp-plain dp-late' : 'dp-plain'} data-paper="" role="alert">
      <style>{PLAIN_CSS}</style>
      {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- the app's own links may be what broke */}
      <a className="dp-brand" href="/">
        DestinyPal
      </a>
      <div>
        <svg width="186" height="30" viewBox="0 0 186 30" fill="none" aria-hidden="true">
          <path
            d="M3 14c14-9 24 8 38 0s22-7 31 1c4 4 4 9-1 11M97 6c-4 5-1 9 6 8 12-2 22-7 36-1s26 4 44-2"
            stroke={INK}
            strokeWidth="2.5"
            strokeLinecap="round"
          />
          <circle cx="85" cy="19" r="2.6" fill={SEAL} />
        </svg>
        <h1>{title ?? words.title}</h1>
        <p>{text ?? words.text}</p>
        <div className="dp-go">
          <a href="">{words.again}</a>
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- as above */}
          <a href="/">{words.home}</a>
        </div>
        {code && (
          <p>
            {words.code} <span translate="no">{code}</span>
          </p>
        )}
      </div>
    </div>
  )
}
