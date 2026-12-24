# i18n Refactoring

This directory contains the refactored internationalization (i18n) system for the application.

## Changes Made

### 1. File Structure

**Before:**

```
src/i18n/locales/
├── ko.json (2,142 lines, 104KB)
├── en.json (1,974 lines, 94KB)
└── (6 other incomplete locales)
```

**After:**

```
src/i18n/locales/
├── ko/
│   ├── common.json         (app, ui, error, menu, emoji)
│   ├── chat.json           (unified chat translations)
│   ├── services.json
│   ├── tarot.json
│   ├── calendar.json
│   ├── personality.json
│   ├── dream.json
│   ├── numerology.json
│   ├── iching.json
│   ├── pastlife.json
│   ├── compatibility.json
│   ├── destinymap.json
│   ├── features.json       (community, myjourney, history, profile, auth)
│   └── misc.json           (pricing, policy, form, success)
└── en/ (same structure)
```

### 2. Consolidated Chat i18n

**Before:** 3 separate implementations

- `src/components/destiny-map/chat-i18n.ts` (9 languages, 43 keys)
- `src/components/tarot/data/tarot-chat-i18n.ts` (2 languages, 15 keys)
- Inline translations in main i18n

**After:** Unified system

- `src/i18n/locales/{locale}/chat.json` - All chat translations
- `src/components/destiny-map/chat-i18n.ts` - Chat UI copy + crisis detection (`CHAT_I18N`, `detectCrisis`)

### 3. Benefits

- **Smaller files**: ~10-15KB per file vs 100KB+ monolithic files
- **Faster loading**: Can lazy-load service-specific translations
- **Easier maintenance**: Changes isolated to relevant files
- **Better git diffs**: Smaller, focused changes
- **No duplication**: Single source of truth for chat UI

## Usage

### Basic Translation

```tsx
import { useI18n } from '@/i18n/I18nProvider'

function MyComponent() {
  const { t } = useI18n()

  return <h1>{t('common.appName')}</h1>
}
```

### Chat Translations

```tsx
import { CHAT_I18N, type LangKey } from '@/components/destiny-map/chat-i18n'

function ChatComponent({ lang }: { lang: LangKey }) {
  const chat = CHAT_I18N[lang]

  return (
    <div>
      <input placeholder={chat.placeholder} />
      <button>{chat.send}</button>
    </div>
  )
}
```

### Crisis Detection

```tsx
import { detectCrisis } from '@/components/destiny-map/chat-i18n'

const isCrisis = detectCrisis(userMessage, 'ko')
if (isCrisis) {
  // Show crisis support modal
}
```

## Serving locale: the EN-only switch

The product currently ships **English only** (owner decision 20). `src/i18n/localeSwitch.ts`
is the single switch:

- `KO_ENABLED = false` — every visitor gets English regardless of `Accept-Language`, the
  `locale` cookie, `?lang` / `?locale`, or `/ko` URLs.
- `enabledLocale(raw, fallback?)` normalises any input (cookie, query, request body, DB
  column) to a served locale — always `'en'` while KO is off. `isLocaleEnabled(l)` and
  `ENABLED_LOCALES` answer "is this locale served?".

Everything that decides a locale goes through it:

| Surface                                                                                                  | While KO is off                                                                                                                                                                     |
| -------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/proxy.ts`                                                                                           | `/ko`, `/ko/` and `/ko/*` → **308** to the English path (query kept, `lang`/`locale` dropped; `/ko/api/*` untouched). `x-locale` is `en`; the `locale` cookie is never set (below). |
| `detectServerLocale` · `getServerLocale` · root layout · `/free` · integrated report · `I18nProvider`    | Always `en`; `setLocale('ko')` is a no-op.                                                                                                                                          |
| API inputs (`extractLocale`, counselor/compat `lang`, tarot `language`, astrology `locale`, social card) | A client sending `ko` still gets EN prompts, labels and error messages.                                                                                                             |
| Prisma `locale` columns (`PushSubscription`, `CounselorChatSession`, `TarotReading`)                     | Writers store `en`; push readers send English to legacy `'ko'` rows (the `"ko"` column default is legacy — no migration).                                                           |
| Share links (`createShareLink`, `/r/[token]` page + OG)                                                  | `isKo` is stored as `false`; old Korean shares render English UI copy (the stored user text is unchanged).                                                                          |
| SEO (`sitemap.ts`, `robots.ts`, `SEO.tsx`, root layout, blog, indexnow, manifest)                        | English URLs only, hreflang `en-US` + `x-default`, `og:locale` `en_US`, no `/ko` entries.                                                                                           |
| UI                                                                                                       | The EN/KO toggle (GlobalHeader, AppShell, home header, calendar topbar) is hidden; the components stay.                                                                             |

Payments are not locale-driven: checkout uses one Stripe Price per pack, so the switch never
changes what a user is charged. Only the on-screen price label (₩ / $) follows the client locale.

While KO is off, neither the proxy nor `I18nProvider` persists the locale (no `locale` cookie,
no `localStorage.locale`), and a stored `locale=ko` is left in place. Every reader goes through
the switch, so a leftover `ko` is ignored now and counts again after re-enabling. Writing
`locale=en` here would pin EN-only-era visitors to English after the flip. `public/manifest.json`
`"lang": "en"` is static on purpose (the manifest's name and description are English) and is not
driven by the switch.

Korean strings, `ko/` dictionaries and KO components are **kept**. To re-enable Korean, set
`KO_SWITCH = true` in `localeSwitch.ts`. Tests cover both sides: `tests/i18n/enOnly.*.test.ts`,
`tests/proxy.enOnly.test.ts` and `tests/i18n/localeSwitch.test.ts` (default), plus the KO tests
that mock the switch on:

```ts
vi.mock('@/i18n/localeSwitch', async (importOriginal) => {
  const m = await importOriginal<typeof import('@/i18n/localeSwitch')>()
  return { ...m, ...m.createLocalePolicy(true) }
})
```

## Adding New Translations

1. Add to appropriate file in `src/i18n/locales/{locale}/`
2. Keep key structure consistent across locales
3. Run type generation (if using TypeScript types)

Example:

```json
// src/i18n/locales/ko/features.json
{
  "community": {
    "newFeature": "새 기능",
    "newFeatureDesc": "새로운 기능 설명"
  }
}
```

## File Organization Strategy

Files are organized by **domain/feature**:

- **common.json**: App-wide UI elements (buttons, errors, navigation)
- **chat.json**: All chat/conversation interfaces
- **{service}.json**: Service-specific content (tarot, calendar, etc.)
- **features.json**: Feature modules (community, profile, etc.)
- **misc.json**: Everything else (pricing, policies, etc.)

## Backup

Original files are backed up as:

- `ko.json.backup`
- `en.json.backup`
- `I18nProvider.tsx.backup`

## Testing

After refactoring:

1. Run `npm run build` to verify no build errors
2. Test each major page:
   - Landing page
   - Services (tarot, calendar, personality, etc.)
   - Chat interfaces
   - Community features
3. Test language switching (EN ↔ KO)
4. Verify no missing translations

## Performance Notes

The new structure maintains the same runtime performance as before since all translations are imported at build time and bundled together. Future optimization could add:

- Lazy loading for service-specific translations
- Tree-shaking of unused translations
- Dynamic imports for on-demand loading

## Maintenance

When adding new features:

1. Add translations to appropriate domain file
2. If creating a major new feature, consider creating a new file
3. Keep files under ~500 lines for maintainability
4. Document any new translation keys in this README
