# Languages

The site speaks English only (owner decision 20). Korean texts stay in the code and come back with
one switch.

- `localeSwitch.ts`: the switch (`KO_SWITCH`, read as `KO_ENABLED`) and `enabledLocale()`. Every place that decides on a
  language goes through it. The one exception, the language of a chat answer, is at its end.
- `server.ts`: the language of a request, for server code.
- `I18nProvider.tsx`: `useI18n()` gives `t('group.key')` in pages. A missing key does not fail, the
  page shows the last word of its name.
- `locales/en`, `locales/ko`: the texts, one file per area. Both languages get every new text.

Many texts do not stand here but next to their page as pairs (`{ ko, en }`), and the words for the
model stand in `src/lib/prompts`.
