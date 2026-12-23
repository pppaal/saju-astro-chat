import localFont from 'next/font/local'

// Two families, two small files, served from our own site (licences: src/app/fonts/*-OFL.txt).
// Both files were cut to the letters US English needs plus accented names; Korean falls back to the
// phone's own font. Imported only by the site parts, so an old page loads neither file.

/** Headlines: Newsreader, one weight, drawn for large sizes. */
const headline = localFont({
  src: '../../app/fonts/newsreader-headline-latin.woff2',
  weight: '500',
  style: 'normal',
  display: 'swap',
  variable: '--font-site-headline',
  adjustFontFallback: 'Times New Roman',
})

/** Everything else: Instrument Sans, from 400 to 600. */
const text = localFont({
  src: '../../app/fonts/instrument-sans-latin.woff2',
  weight: '400 600',
  style: 'normal',
  display: 'swap',
  variable: '--font-site-text',
  adjustFontFallback: 'Arial',
})

/** Class names that make both fonts available below an element. SitePage and Dialog already carry them. */
export const siteFonts = `${headline.variable} ${text.variable}`
