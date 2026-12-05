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

The product currently ships **English only** for a global audience (owner decision 20,
2026-11-29). `src/i18n/localeSwitch.ts` is the single switch:

- `KO_ENABLED = false` — every visitor gets English regardless of `Accept-Language`, the
  `locale` cookie, `?lang` / `?locale`, or `/ko` URLs.
- `enabledLocale(raw, fallback?)` normalises any input (cookie, query, request body, DB
  column) to a served locale — always `'en'` while KO is off. `isLocaleEnabled(l)` and
  `ENABLED_LOCALES` answer "is this locale served?".

Everything that decides a locale goes through it:

| Surface                                                                              | What happens while KO is off                                                                                                                                                                               |
| ------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/proxy.ts`                                                                       | `/ko` and `/ko/*` → **308** to the English path (query kept, `lang`/`locale` dropped; `/ko/api/*` untouched). `x-locale` and `<html lang>` are `en`; a stored `locale=ko` cookie is overwritten with `en`. |
| `detectServerLocale` · `getServerLocale` · root layout · `I18nProvider`              | Always `en`; `setLocale('ko')` is a no-op.                                                                                                                                                                 |
| API routes (`extractLocale`, counselor/tarot/compat `lang`, `currencyForLocale`)     | A client sending `ko` still gets EN prompts and USD pricing.                                                                                                                                               |
| Prisma `locale` columns (`PushSubscription`, `CounselorChatSession`, `TarotReading`) | Writers store `en`; push readers send English to legacy `'ko'` rows (the `"ko"` column default is legacy — no migration).                                                                                  |
| SEO (`sitemap.ts`, `SEO.tsx`, layout, blog, `robots.ts`, `next.config.ts`)           | English URLs only, hreflang `en-US` + `x-default`, `og:locale` `en_US`, no `/ko` entries.                                                                                                                  |
| UI                                                                                   | The EN/KO toggle (GlobalHeader, AppShell, home `HomeNav`) is hidden; the components stay.                                                                                                                  |

Korean strings, `ko/` dictionaries and KO components are **kept**. To re-enable Korean,
set `KO_SWITCH = true` in `localeSwitch.ts` — the `/ko` rewrite, toggle, `ko-KR` hreflang
and ko → KRW pricing come back. Tests cover both sides: `tests/i18n/enOnly.*.test.ts`
(default) and `tests/i18n/localeSwitch.koEnabled.test.ts` plus the KO tests that mock the
switch on:

```ts
vi.mock('@/i18n/localeSwitch', async (importOriginal) => {
  const m = await importOriginal<typeof import('@/i18n/localeSwitch')>()
  return { ...m, ...m.createLocalePolicy(true) }
})
```

### No Hangul on English pages

An English visitor must not see Korean UI text. When you add a string, write both sides of the
ko/en pair and render the EN side whenever `locale !== 'ko'`:

- Korean readings on EN pages are romanised (`iljuRomanName` → `Gapja`, `sibsinRomanName` →
  `Bigyeon`); Hanja glyphs (甲子) are fine — they are not Hangul.
- A "name in the other language" sub-line (e.g. the Korean tarot card name under the English
  one) renders only while `KO_ENABLED` is on.
- Screens outside `I18nProvider` (`global-error.tsx`) default to English and read the `locale`
  cookie only through `enabledLocale`.

The blocking e2e job guards this: `e2e/public-pages-smoke.spec.ts` → "No visible Hangul for a
Korean-browser visitor" loads 15 public pages with `Accept-Language: ko-KR` and a `locale=ko`
cookie and fails on any visible Hangul (text, `aria-label`/`title`/`alt`/`placeholder`, `<title>`,
meta description) outside `HANGUL_ALLOWLIST`. Add to the allowlist only with a reason (today:
Korean statute names quoted in the EN terms of service). Unit-level checks live in
`tests/i18n/enOnly.hangulLeaks.test.tsx` and `tests/i18n/enOnly.push.test.ts`.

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
