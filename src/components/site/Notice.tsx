import type { ReactNode } from 'react'
import { Button, ButtonLink } from './Button'
import { ERROR_WORDS, type ErrorWords } from './errorWords'
import { InkArt, type InkArtName } from './InkArt'
import type { SiteLocale } from './links'
import styles from './site.module.css'
import { TextLink } from './TextLink'

export type NoticeKind = 'error' | 'notFound' | 'empty' | 'offline' | 'expired' | 'noAccess'

export type NoticeAction = { label: string } & (
  | { href: string; onClick?: undefined; busy?: undefined; busyLabel?: undefined }
  | { href?: undefined; onClick: () => void; busy?: boolean; busyLabel?: string }
)

/** The drawing and the plain words of each kind. A page gives its own words when it knows more. */
const KINDS: Record<NoticeKind, { art: InkArtName } & Record<SiteLocale, ErrorWords>> = {
  error: { art: 'tower', en: ERROR_WORDS.en, ko: ERROR_WORDS.ko },
  notFound: { art: 'lantern', en: ERROR_WORDS.en.notFound, ko: ERROR_WORDS.ko.notFound },
  empty: {
    art: 'book',
    en: { title: 'Nothing here yet', text: 'Your readings will show up here once you have one.' },
    ko: { title: '아직 아무것도 없어요', text: '리딩을 하면 여기에 모여요.' },
  },
  offline: { art: 'cliff', en: ERROR_WORDS.en.offline, ko: ERROR_WORDS.ko.offline },
  expired: {
    art: 'leaf',
    en: { title: 'This link no longer works', text: 'It was only good for a limited time.' },
    ko: { title: '더 이상 쓸 수 없는 링크예요', text: '정해진 기간에만 열리는 링크였어요.' },
  },
  noAccess: {
    art: 'lock',
    en: {
      title: 'You can’t open this page',
      text: 'It belongs to another account, or you need to sign in first.',
    },
    ko: {
      title: '이 페이지는 열 수 없어요',
      text: '다른 계정의 페이지이거나, 먼저 로그인이 필요해요.',
    },
  },
}

export interface NoticeProps {
  kind: NoticeKind
  locale: SiteLocale
  /** Default: the plain words of this kind. */
  title?: string
  /** One sentence. */
  text?: string
  art?: InkArtName
  /** At most three: the main button, the other choice, and a small way out. */
  actions?:
    | readonly [NoticeAction]
    | readonly [NoticeAction, NoticeAction]
    | readonly [NoticeAction, NoticeAction, NoticeAction]
  /** A short code the visitor can send us: an error digest, never the message of the error. */
  code?: string
  /** 'h1' when it is the whole page, 'h2' (default) when it stands inside one. */
  as?: 'h1' | 'h2'
  /** Anything else that belongs right under the sentence. */
  children?: ReactNode
}

const ACTION_KINDS = ['main', 'second', 'quiet'] as const

/** One screen for everything that didn't go as planned: a drawing, a title, a sentence, a way on. */
export function Notice({
  kind,
  locale,
  title,
  text,
  art,
  actions,
  code,
  as: Heading = 'h2',
  children,
}: NoticeProps) {
  const words = KINDS[kind][locale]
  const wholePage = Heading === 'h1'
  return (
    <div
      className={wholePage ? styles.top : `${styles.top} ${styles.topSmall}`}
      role={kind === 'error' ? 'alert' : undefined}
    >
      <div>
        <Heading className={wholePage ? styles.h1 : styles.h2}>{title ?? words.title}</Heading>
        <p className={styles.lead}>{text ?? words.text}</p>
        {children}
        {actions && (
          <div className={styles.actions}>
            {actions.map(({ label, href, onClick, busy, busyLabel }, i) =>
              href !== undefined ? (
                <ButtonLink key={label} kind={ACTION_KINDS[i]} href={href}>
                  {label}
                </ButtonLink>
              ) : (
                <Button
                  key={label}
                  kind={ACTION_KINDS[i]}
                  onClick={onClick}
                  busy={busy}
                  busyLabel={busyLabel}
                >
                  {label}
                </Button>
              )
            )}
          </div>
        )}
        {code && (
          <p className={styles.code}>
            {locale === 'ko' ? (
              <>
                오류 코드 <span translate="no">{code}</span>. 계속 이러면 이 코드를{' '}
                <TextLink href="/contact">보내 주세요</TextLink>.
              </>
            ) : (
              <>
                Error code <span translate="no">{code}</span>. If this keeps happening,{' '}
                <TextLink href="/contact">send us the code</TextLink>.
              </>
            )}
          </p>
        )}
      </div>
      <InkArt name={art ?? KINDS[kind].art} height={260} first />
    </div>
  )
}
