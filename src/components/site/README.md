# One look: paper and ink

Every page is put together from the parts in this folder, so all of them look like one site. A page does
not choose colours, fonts, a header or a button of its own. The smallest complete example is
`src/app/contact/` (`page.tsx` and `words.ts`).

## Which part, when

Parts bring their own space around them. Put them under each other and the page is right.

| You need                                              | Use                                                                    |
| ----------------------------------------------------- | ---------------------------------------------------------------------- |
| **The page**                                          |                                                                        |
| A whole page: header, menu, h1, main, footer          | `SitePage`, once per screen; `width="text"` for reading                |
| The main screen, from edge to edge                    | `SitePage` with `width="full"`; its bands live in `components/home`    |
| A headline and what belongs to it                     | `Section`; inside `SideTitles` the headlines stand at the left         |
| `loading.tsx` of a page that waits for something      | `PageLoading` with the title of the page; for a piece of it `Loading`  |
| **Things to read**                                    |                                                                        |
| Long text                                             | `Prose`; with a next step or a contents list `Article` around it       |
| Questions that fold open                              | `Questions` (search engines get the same words), otherwise `Accordion` |
| Two to four steps, each with a drawing                | `Points`                                                               |
| Two to six things of one kind                         | `Card` in `CardGrid`                                                   |
| Rows that lead somewhere                              | `LinkList`; many short names `NameList`; articles `ReadList`           |
| What things cost                                      | `PriceList`; packs to buy `PackList`                                   |
| A drawing                                             | `InkArt`                                                               |
| What a day is good for (one of the thirteen kinds)    | `KindPicture`                                                          |
| **Things to press**                                   |                                                                        |
| A button, or a link that looks like one               | `Button`, `ButtonLink`: one `main` per screen, then `second`, `quiet`  |
| A link in a sentence                                  | `TextLink`                                                             |
| The one thing to do after reading                     | `NextStep` (words in `nextSteps.ts`); with own words `StepSheet`       |
| The step after a free result, chosen by the sales AI  | `useNextCard` and `NextCard` (words in `src/lib/sales/cards.ts`)       |
| **When something is wrong or must be asked**          |                                                                        |
| An empty list, a dead link, no connection             | `Notice` in a page, `NoticePage` for the whole screen                  |
| `error.tsx`                                           | `RouteError`; without our styles and scripts `PlainScreen`             |
| A question or a message, instead of confirm and alert | `useDialog`; with fields in it `Dialog`                                |
| "Saved" or "That didn’t save"                         | `useToast`                                                             |
| A card at the lower edge: consent, install, notices   | `EdgeCard`                                                             |
| **Forms**                                             |                                                                        |
| Something to type, choose or tick                     | `TextField`, `SelectField`, `TickField`, side by side in `FieldRow`    |
| Signing in                                            | `SignIn`                                                               |

Colours, sizes and spaces are variables in `tokens.css`; the ink ones come from
`src/lib/social/cardDesign/ink/tokens.ts`, so the site and our posts match. A new drawing is one line in
`scripts/site/ink-art.ts`, then `npx tsx scripts/site/ink-art.ts`.

## Convert the next page

1. Put its words into `words.ts` beside it, `en` and `ko`. Words that are in `src/i18n/locales` stay there.
2. Build the page from the parts and delete its old style file. Keep it a server component
   (`getServerLocale()`), and move only the piece that needs the browser into a file of its own.
3. Add its path to `convertedPaths.ts` in the same commit. That takes the old header, footer, stars and
   back button away and lays the paper ground from the first paint.
4. Leave alone: title, description, canonical, structured data, what the h1 says, links, prices, consent,
   sign-in rules and analytics events.
5. Look at it at 360, 390, 768 and 1366 px and on a phone held sideways, with the keyboard, with 200 % text
   and with reduced motion. Text is 16 px or larger, things to tap are 44 px or larger.
6. Run `npx vitest run tests/components/site` and the tests of the page.

If a page needs a layout no part has, write a small style file with layout only and take every value from
`tokens.css`. Used on two pages, it becomes a part here.

## What the guard test stops

`tests/components/site/look.test.ts` reads the parts, every converted page, every error, "not found" and
loading screen, and the windows and cards that can open on any page. It fails on a raw colour, a font name,
an own `<header>`, `<footer>` or `<button>`, gradients, shadows and blur, `alert`, `confirm` and `prompt`,
and on emoji or arrows used as icons. The exceptions are in its `ALLOWED` list. Use a part instead of adding
a line there.

It cannot see one trap: old global rules match on words in class names. Don't put `fade`, `slide`, `scale`,
`blur`, `close`, `dismiss` or `text` into one.

## When the last old page is converted

Only `/admin` is left; no page draws the old header or back button any more, so those are gone already. With
`/admin` go also: `RootParts.tsx` and `convertedPaths.ts`, `NoticeSheet`, `src/components/auth/loginLooks.ts`, the old
`Footer` and `StarrySky`, the old fonts in `src/app/layout.tsx`, and the old rules in `globals.css` and `src/styles`.
