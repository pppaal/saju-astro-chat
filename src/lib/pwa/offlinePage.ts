// src/lib/pwa/offlinePage.ts
//
// 오프라인 폴백 문서(/offline) — 서비스워커(public/push-sw.js)가 설치 때 프리캐시해 두고,
// 네트워크가 끊긴 상태의 페이지 이동에 대신 보여 주는 화면.
//
// 왜 Next 페이지가 아니라 자체 완결 HTML 인가(FX-10):
//  - 예전 /offline 은 'use client' 페이지라 루트 레이아웃 + 라우트 JS 청크에 기대 동작했다.
//    오프라인에선 그 청크가 캐시에 없어 하이드레이션이 안 됐고, 그래서 '다시 시도' 버튼과
//    'online' 이벤트 자동 새로고침이 둘 다 죽어 있었다(손님이 직접 새로고침해야 했음).
//  - 여기서 만드는 문서는 스타일·스크립트를 전부 인라인으로 담아, 캐시된 HTML 한 장만으로
//    완전히 동작한다(외부 CSS/JS/폰트 0개).
//
// 문구는 ko/en 쌍으로 두고 로케일 스위치(enabledLocale)로 고른다 — 영어 전용(KO_ENABLED=false)
// 중엔 항상 영어. 스위치를 켜면 한국어가 그대로 돌아온다.
//
// CSP: proxy 는 text/html 요청에만 nonce CSP 를 붙인다. 인라인 <script> 에는 요청의 x-nonce 를
// 그대로 싣는다 — SW 가 응답(헤더 포함)을 통째로 캐시하므로 캐시본의 CSP nonce 와 본문 nonce 가
// 항상 짝이 맞는다. nonce 가 없으면(CSP 없는 응답) 속성을 생략한다.

import { enabledLocale, type AppLocale } from '@/i18n/localeSwitch'

export interface OfflineCopy {
  /** <title> */
  title: string
  heading: string
  body: string
  retry: string
  checking: string
  stillOffline: string
  backOnline: string
  /** 결제 직후 등 불안한 순간을 위한 안심 문구 — 크레딧·계정은 서버에 있다(사실). */
  safeNote: string
}

export const OFFLINE_COPY: Record<AppLocale, OfflineCopy> = {
  en: {
    title: 'Offline · DestinyPal',
    heading: 'You’re offline',
    body: 'Check your Wi-Fi or mobile data. This page reloads by itself as soon as you’re back online.',
    retry: 'Try again',
    checking: 'Checking your connection…',
    stillOffline: 'Still offline. We’ll reload as soon as the connection is back.',
    backOnline: 'Back online — reloading…',
    safeNote: 'Your account and credits are stored safely on our servers.',
  },
  ko: {
    title: '오프라인 · DestinyPal',
    heading: '오프라인 상태예요',
    body: '와이파이나 모바일 데이터를 확인해 주세요. 다시 연결되면 이 페이지가 자동으로 새로고침돼요.',
    retry: '다시 시도',
    checking: '연결을 확인하는 중…',
    stillOffline: '아직 오프라인이에요. 연결되는 대로 바로 새로고침할게요.',
    backOnline: '다시 연결됐어요 — 새로고침하는 중…',
    safeNote: '계정과 크레딧은 서버에 안전하게 보관돼 있어요.',
  },
}

export function offlineCopy(locale: AppLocale): OfflineCopy {
  return OFFLINE_COPY[enabledLocale(locale)]
}

/**
 * 요청 헤더로 오프라인 문서의 로케일을 정한다 — proxy 가 주입한 x-locale 이 가장 권위적,
 * 없으면(SW 프리캐시 요청 등) locale 쿠키 → Accept-Language. 결과는 항상 enabledLocale 을
 * 거치므로 영어 전용 중엔 무엇이 와도 'en'.
 */
export function offlineLocaleFromHeaders(headers: Headers): AppLocale {
  const fromHeader = headers.get('x-locale')
  if (fromHeader === 'ko' || fromHeader === 'en') return enabledLocale(fromHeader)
  const cookie = (headers.get('cookie') || '').match(/(?:^|;\s*)locale=(ko|en)\b/)?.[1]
  if (cookie) return enabledLocale(cookie)
  const accept = (headers.get('accept-language') || '').toLowerCase()
  return enabledLocale(accept.startsWith('ko') ? 'ko' : 'en')
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

/** 인라인 <script> 안에 JSON 을 안전하게 싣는다(</script> 탈출 · U+2028/2029 차단). */
function scriptJson(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029')
}

/**
 * 오프라인 화면의 동작 — 하이드레이션 없이 도는 순수 인라인 스크립트(ES5 문법만).
 *  - '다시 시도': 실제로 연결을 확인(작은 정적 파일을 no-store 로 요청)하고, 되면 새로고침,
 *    아니면 "아직 오프라인" 안내. (오프라인에서 그냥 reload 하면 같은 폴백만 다시 떠서
 *    '버튼이 안 먹는다'로 보였다.)
 *  - window 'online' 이벤트 → 같은 확인 후 자동 새로고침.
 *  - 'online' 이 안 오는 경우(와이파이는 붙었는데 인터넷만 끊겼다 돌아온 경우 등)를 위해,
 *    화면이 보이는 동안 8초마다 조용히 확인한다.
 *  - 폴백은 원래 가려던 URL 그대로 떠 있으므로 reload 하면 그 페이지로 돌아간다.
 *    /offline 을 직접 연 경우만 홈으로 보낸다.
 */
export const OFFLINE_SCRIPT = `(function(){
var T=window.__OFFLINE_COPY__||{};
var btn=document.getElementById('offline-retry');
var msg=document.getElementById('offline-status');
var busy=false,done=false;
function say(t){if(msg){msg.textContent=t||'';}}
function go(){
  if(done)return;done=true;say(T.backOnline);
  if(btn){btn.disabled=true;}
  setTimeout(function(){
    if(location.pathname==='/offline'){location.replace('/');}else{location.reload();}
  },400);
}
function probe(manual){
  if(busy||done)return;busy=true;
  if(manual){say(T.checking);if(btn){btn.disabled=true;}}
  var finished=false;
  function fail(){
    if(finished)return;finished=true;busy=false;
    if(btn){btn.disabled=false;}
    if(manual){say(T.stillOffline);}
  }
  var timer=setTimeout(fail,5000);
  try{
    fetch('/manifest.json?online-check='+Date.now(),{cache:'no-store',credentials:'omit'})
      .then(function(r){clearTimeout(timer);if(finished)return;finished=true;busy=false;if(r&&r.ok){go();}else{fail();}})
      .catch(function(){clearTimeout(timer);fail();});
  }catch(e){clearTimeout(timer);fail();}
}
if(btn){btn.addEventListener('click',function(){probe(true);});}
window.addEventListener('online',function(){probe(false);});
window.addEventListener('offline',function(){say('');});
setInterval(function(){
  if(document.visibilityState==='hidden')return;
  if(navigator.onLine===false)return;
  probe(false);
},8000);
document.addEventListener('visibilitychange',function(){
  if(document.visibilityState==='visible'&&navigator.onLine!==false){probe(false);}
});
})();`

const WIFI_OFF_ICON = `<svg width="88" height="88" viewBox="0 0 24 24" fill="none" stroke="#d4b572" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18.364 5.636a9 9 0 010 12.728m0 0l-2.829-2.829m2.829 2.829L21 21M15.536 8.464a5 5 0 010 7.072m0 0l-2.829-2.829m-4.243 2.829a5 5 0 01-.707-7.364m1.414 5.95l-2.829 2.829m0 0l-3.536 3.536M3 3l3.536 3.536"/></svg>`

const OFFLINE_STYLE = `
*{box-sizing:border-box}
html,body{margin:0;padding:0}
body{min-height:100vh;min-height:100dvh;display:flex;align-items:center;justify-content:center;
  padding:24px 16px;background:linear-gradient(180deg,#0f172a 0%,#1e293b 100%);color:#e2e8f0;
  font-family:system-ui,-apple-system,'Segoe UI',Roboto,'Apple SD Gothic Neo','Malgun Gothic',sans-serif;
  -webkit-text-size-adjust:100%;text-align:center}
main{width:100%;max-width:420px}
.brand{font-weight:700;letter-spacing:.02em;color:#e8cc8a;font-size:15px;margin:0 0 28px}
.icon{margin:0 auto 24px;display:block}
h1{font-size:28px;line-height:1.25;margin:0 0 12px;color:#fff;font-weight:700}
p{margin:0}
.body{font-size:16px;line-height:1.6;color:#cbd5e1;margin:0 0 28px}
button{appearance:none;border:0;cursor:pointer;min-height:48px;min-width:160px;padding:12px 28px;
  border-radius:999px;background:#d4b572;color:#1c1917;font-size:16px;font-weight:600;font-family:inherit}
button:hover{background:#e8cc8a}
button:focus-visible{outline:2px solid #e8cc8a;outline-offset:3px}
button:disabled{opacity:.6;cursor:default}
.status{min-height:24px;margin:16px 0 0;font-size:14px;line-height:1.5;color:#e8cc8a}
.note{margin:32px 0 0;padding:14px 16px;border:1px solid #334155;border-radius:12px;
  background:rgba(30,41,59,.6);font-size:14px;line-height:1.5;color:#94a3b8}
`

/** 자체 완결 오프라인 HTML 문서. */
export function renderOfflineHtml(opts: { locale: AppLocale; nonce?: string | null }): string {
  const locale = enabledLocale(opts.locale)
  const copy = offlineCopy(locale)
  const nonceAttr = opts.nonce ? ` nonce="${escapeHtml(opts.nonce)}"` : ''
  return `<!doctype html>
<html lang="${locale}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex, nofollow">
<meta name="theme-color" content="#0f172a">
<title>${escapeHtml(copy.title)}</title>
<style>${OFFLINE_STYLE}</style>
</head>
<body>
<main>
<p class="brand">DestinyPal</p>
<span class="icon">${WIFI_OFF_ICON}</span>
<h1>${escapeHtml(copy.heading)}</h1>
<p class="body">${escapeHtml(copy.body)}</p>
<button type="button" id="offline-retry">${escapeHtml(copy.retry)}</button>
<p class="status" id="offline-status" role="status" aria-live="polite"></p>
<p class="note">${escapeHtml(copy.safeNote)}</p>
</main>
<script${nonceAttr}>window.__OFFLINE_COPY__=${scriptJson({
    checking: copy.checking,
    stillOffline: copy.stillOffline,
    backOnline: copy.backOnline,
  })};${OFFLINE_SCRIPT}</script>
</body>
</html>`
}
