import { COUNSELOR_DRAFT_PARAM } from '@/lib/counselor/draftParam'
import { detectSocialInApp } from '@/lib/auth/detectInAppBrowser'
import { externalBrowserName, externalCopyUrl } from '@/lib/auth/openExternalBrowser'

const APPS = {
  instagram: { en: 'Instagram', ko: '인스타그램' },
  threads: { en: 'Threads', ko: '스레드' },
  facebook: { en: 'Facebook', ko: '페이스북' },
  none: { en: 'this app', ko: '이 앱' },
}

/** The question somebody just asked a counselor travels in the address (carryDraft.ts). */
function carriesQuestion(): boolean {
  try {
    return new URL(externalCopyUrl()).searchParams.has(COUNSELOR_DRAFT_PARAM)
  } catch {
    return false
  }
}

/**
 * What the sign-in panel says inside Instagram and the like, where Google signs nobody in. The button
 * names the browser that openInExternalBrowser really opens from there. Only call it in the browser.
 */
export function inAppWords(locale: 'ko' | 'en') {
  const app = APPS[detectSocialInApp(navigator.userAgent)][locale]
  const browser = externalBrowserName()
  const question = carriesQuestion()
  if (locale === 'ko') {
    const name = browser === 'browser' ? '브라우저' : browser
    return {
      title: `${app} 안에서는 Google 로그인이 안 돼요.`,
      text:
        (name
          ? `이 페이지를 ${name}에서 열고 거기서 로그인해 주세요.`
          : '오른쪽 위 ⋯ 메뉴에서 “외부 브라우저로 열기”를 누르거나, 주소를 복사해 Safari나 Chrome에 붙여 넣어 주세요.') +
        (question ? ' 쓰던 질문도 함께 넘어가요.' : ''),
      button: name ? `${name}에서 열기` : '주소 복사하기',
    }
  }
  const name = browser === 'browser' ? 'your browser' : browser
  return {
    title: `Google sign-in doesn’t work inside ${app}.`,
    text:
      (name
        ? `Open this page in ${name} and sign in there.`
        : 'Tap ⋯ at the top right, then “Open in external browser”. Or copy the link and paste it into Safari or Chrome.') +
      (question ? ' Your question comes along.' : ''),
    button: name ? `Open in ${name}` : 'Copy link',
  }
}
