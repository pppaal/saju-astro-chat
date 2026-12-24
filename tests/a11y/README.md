# Accessibility tests

`npm run test:a11y` (12 s) checks four parts with axe: header, consent banner, error screen, and
`pages.test.tsx`, which looks at made-up HTML and at no page of the site.

- `axe-helper.ts` starts axe. Three rules about whole pages are off, because only parts are tested.
- axe sees no colours here (there is no real browser), so contrast is not checked.
- Real pages: `e2e/accessibility.spec.ts` with Playwright. It does not run by itself.
- By itself: `.github/workflows/accessibility.yml`, on pull requests that touch components or pages, and every night.
