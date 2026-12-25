'use client'

import { useState } from 'react'
import { signIn, signOut, useSession } from 'next-auth/react'
import ChatActionModals from '@/components/counselor/ChatActionModals'
import { Button, IconButton } from '@/components/site/Button'
import { CloseMark } from '@/components/site/icons'
import { SITE_LINKS, type SiteLocale } from '@/components/site/links'
import { Loading } from '@/components/site/Loading'
import { Overlay } from '@/components/site/Overlay'
import { SmartLink } from '@/components/site/SmartLink'
import site from '@/components/site/site.module.css'
import { clearClientCacheAndSignOut } from '@/lib/auth/clearClientCache'
import type { ChatActionsError } from '@/lib/counselor/useChatActions'
import { rememberCheckoutReturn } from '@/lib/payments/checkoutReturn'
import { ChatButton } from './ChatButton'
import { useSavedChats, type SavedChat } from './useSavedChats'
import { CHAT_WORDS, type ChatKind } from './words'
import styles from './chat.module.css'

export interface ChatMenuProps {
  kind: ChatKind
  locale: SiteLocale
  open: boolean
  onClose: () => void
  onNewChat: () => void
  /** Opens "What we know about you". */
  onAbout: () => void
  /** The chat on the screen, once it has a question. */
  active?: { id: string; title?: string | null } | null
  /** The page renames and deletes its own chat, because its title and its messages change with it. */
  onRenameActive: () => void
  onDeleteActive: () => void
  onError?: (error: ChatActionsError) => void
}

const PLACES: Record<ChatKind, string> = {
  destiny: '/destiny-counselor',
  compat: '/compatibility/counselor',
}

/** So many chats fit on a phone together with the way out. */
const FEW = 8

/** The menu of a counselor. It stays in the page while it is closed, so its list is there at once. */
export function ChatMenu(props: ChatMenuProps) {
  const { kind, open, active, onError } = props
  const saved = useSavedChats({ kind, open, active, onError })
  return open ? <Menu {...props} saved={saved} /> : null
}

type Saved = ReturnType<typeof useSavedChats>

function Menu({
  kind,
  locale,
  onClose,
  onNewChat,
  onAbout,
  onRenameActive,
  onDeleteActive,
  saved,
}: ChatMenuProps & { saved: Saved }) {
  const w = CHAT_WORDS[locale]
  const { data: session } = useSession()
  const [asking, setAsking] = useState<{ what: 'rename' | 'delete'; chat: SavedChat } | null>(null)
  const then = (go: () => void) => () => {
    onClose()
    go()
  }

  const ask = (what: 'rename' | 'delete') => (chat: SavedChat) => {
    if (chat.active) then(what === 'rename' ? onRenameActive : onDeleteActive)()
    else setAsking({ what, chat })
  }

  return (
    <Overlay place="side" label={w.menu} onClose={onClose}>
      <div className={site.menuTop}>
        <SmartLink href="/" onClick={onClose} className={site.brand}>
          DestinyPal
        </SmartLink>
        <IconButton label={w.close} onClick={onClose}>
          <CloseMark />
        </IconButton>
      </div>

      <Button wide kind={saved.signedIn ? 'main' : 'second'} onClick={then(onNewChat)}>
        {w.newChat}
      </Button>
      <div className={styles.menuRow}>
        <ChatButton look="row" aria-haspopup="dialog" onClick={then(onAbout)}>
          {w.about[kind]}
        </ChatButton>
      </div>

      {saved.signedIn ? (
        <Chats
          kind={kind}
          locale={locale}
          saved={saved}
          onClose={onClose}
          onRename={ask('rename')}
          onDelete={ask('delete')}
        />
      ) : (
        <div className={site.menuSignIn}>
          <p>{w.signInForChats}</p>
          <Button
            wide
            onClick={() => void signIn(undefined, { callbackUrl: window.location.href })}
          >
            {w.signIn}
          </Button>
        </div>
      )}

      <nav aria-label="DestinyPal">
        <ul className={site.menuAccount}>
          <li>
            <SmartLink href="/" onClick={onClose}>
              {w.home}
            </SmartLink>
          </li>
          <li>
            <SmartLink href={SITE_LINKS.account.href} onClick={onClose}>
              {SITE_LINKS.account[locale]}
            </SmartLink>
          </li>
          <li>
            <SmartLink href={SITE_LINKS.credits.href} onClick={then(rememberCheckoutReturn)}>
              {SITE_LINKS.credits[locale]}
            </SmartLink>
          </li>
        </ul>
      </nav>

      {saved.signedIn && (
        <div className={site.menuSignIn}>
          {session?.user?.email && <p>{w.signedInAs(session.user.email)}</p>}
          <Button
            kind="second"
            onClick={() => void clearClientCacheAndSignOut(() => signOut({ callbackUrl: '/' }))}
          >
            {w.signOut}
          </Button>
        </div>
      )}

      <ChatActionModals
        lang={locale}
        currentTitle={asking?.chat.name}
        renameOpen={asking?.what === 'rename'}
        onCloseRename={() => setAsking(null)}
        onConfirmRename={(title) => {
          setAsking(null)
          if (asking) void saved.rename(asking.chat.id, title)
        }}
        deleteOpen={asking?.what === 'delete'}
        onCloseDelete={() => setAsking(null)}
        onConfirmDelete={() => {
          setAsking(null)
          if (asking) void saved.remove(asking.chat.id)
        }}
      />
    </Overlay>
  )
}

function Chats({
  kind,
  locale,
  saved,
  onClose,
  onRename,
  onDelete,
}: {
  kind: ChatKind
  locale: SiteLocale
  saved: Saved
  onClose: () => void
  onRename: (chat: SavedChat) => void
  onDelete: (chat: SavedChat) => void
}) {
  const w = CHAT_WORDS[locale]
  const [editing, setEditing] = useState(false)
  const [all, setAll] = useState(false)
  const { chats, state, reload } = saved
  const shown = all ? chats : chats.slice(0, FEW)

  const words = (chat: SavedChat) => {
    const [first, second] = chat.people
    const who = second ? w.pair(first, second) : first
    return {
      name: chat.name || (chat.active ? w.thisChat : w.untitled),
      note: [chat.active && chat.name && w.thisChat, who].filter(Boolean).join(' · '),
    }
  }

  const row = (chat: SavedChat) => {
    const { name, note } = words(chat)
    if (editing) {
      return (
        <div className={styles.editRow}>
          <p>{name}</p>
          <Button
            kind="quiet"
            compact
            aria-label={w.renameChat(name)}
            onClick={() => onRename(chat)}
          >
            {w.rename}
          </Button>
          <Button
            kind="quiet"
            compact
            aria-label={w.removeChat(name)}
            onClick={() => onDelete(chat)}
          >
            {w.remove}
          </Button>
        </div>
      )
    }
    if (chat.active) {
      return (
        <ChatButton look="row" note={note} aria-current="true" onClick={onClose}>
          {name}
        </ChatButton>
      )
    }
    return (
      <SmartLink
        href={`${PLACES[kind]}?session=${chat.id}`}
        onClick={onClose}
        className={styles.row}
      >
        <span>
          {name}
          {note && <small>{note}</small>}
        </span>
      </SmartLink>
    )
  }

  return (
    <section className={styles.chats}>
      <div className={styles.chatsTop}>
        <h2 className={site.h3}>{w.chats}</h2>
        {chats.length > 0 && (
          <Button kind="quiet" compact onClick={() => setEditing(!editing)}>
            {editing ? w.done : w.edit}
          </Button>
        )}
      </div>
      {chats.length === 0 && state === 'loading' && (
        <Loading locale={locale} label={w.loadingChats} />
      )}
      {chats.length === 0 && state === 'ready' && <p>{w.noChats}</p>}
      {/* Without this the chat on the screen would look like the only one there is. */}
      {!chats.some((chat) => !chat.active) && state === 'failed' && (
        <p role="alert">
          {w.chatsFailed}{' '}
          <Button kind="quiet" compact onClick={() => void reload()}>
            {w.tryAgain}
          </Button>
        </p>
      )}
      {(['today', 'week', 'older'] as const).map((when) => {
        const some = shown.filter((chat) => chat.when === when)
        if (!some.length) return null
        return (
          <div key={when}>
            <h3>{w.when[when]}</h3>
            <ul className={styles.rows}>
              {some.map((chat) => (
                <li key={chat.id}>{row(chat)}</li>
              ))}
            </ul>
          </div>
        )
      })}
      {shown.length < chats.length && (
        <Button kind="quiet" onClick={() => setAll(true)}>
          {w.allChats(chats.length)}
        </Button>
      )}
    </section>
  )
}
