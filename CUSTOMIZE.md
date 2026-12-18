# Customization guide · Convey Connects

Every path below is relative to the project root. After editing, run `npm run preview` to check locally
and `npm run deploy` to publish.

## Colours
| What | Where |
|---|---|
| Dark theme colours (background, cards, text, gold accent, status colours) | `src/styles/global.css` → `:root { --bg … --gd … }` |
| Light theme colours | `src/styles/global.css` → `:root[data-theme='light']` |
| Accent colour only (buttons, highlights) | `--gd` in both blocks above |
| Performance chart colours | `src/components/Performance.tsx` → `COLORS` |
| Road scene in Virtual Test Drive | accent follows `--gd`; sky and road tones are in `src/lib/scene.ts` (`drawScene`) |
| PDF colours | `src/lib/pdf.ts` → `const C = { ink, gold, paper … }` |
| Browser address-bar colour on phones | `src/pages/index.astro` → `<meta name="theme-color">` and `public/site.webmanifest` |
| Default theme (dark / light) | `src/components/App.tsx` → `useState('dark')` for `th` |

## Fonts
1. Pick the font families on fonts.google.com and change the `<link ... fonts.googleapis.com ...>` in `src/pages/index.astro`.
2. Put the same names in `src/styles/global.css` → `--font-display` (headings and big numbers) and `--font-body` (text).
   The Virtual Test Drive canvas and the health ring read these variables too.
3. PDFs use the built-in Times and Helvetica fonts (`src/lib/pdf.ts`), independent of the website fonts.

## Layout and sizes
| What | Where |
|---|---|
| Sidebar width, card corner radius, page padding, logo height | `src/styles/global.css` → `--sidebar-w`, `--radius`, `--page-pad`, `--logo-h` |
| Navigation menu items and their order | `src/components/App.tsx` → `const tabs = [...]` |
| Dashboard widgets: default position and size on desktop | `src/components/Overview.tsx` → `DEFAULT_LAYOUT` (10 columns; x, y, w, h) |
| Same for tablet (6 columns) and phone (2 columns) | `LAYOUT_MD` and `LAYOUT_XS` in the same file |
| When the tablet/phone layouts apply | `breakpoints={{lg: 900, md: 560, xs: 0}}` in `Overview.tsx` (content width in px) |
| When the sidebar turns into a drawer | `@media (max-width: 960px)` in `global.css` (section 6) |
| Phone-only rules | `@media (max-width: 640px)` in `global.css` |
| Users can drag/resize widgets on screens wider than | `@media (min-width: 1140px)` → `.layout-tools` in `global.css` |

## Logo and favicon
| What | Where |
|---|---|
| Logo shown in sidebar, top bar and login | replace `public/logo.svg` (keep the name) or change `logo` in `src/config/brand.ts` |
| Logo with its own text (hide the written name) | `src/config/brand.ts` → `showName: false` |
| Logo height | `--logo-h` in `src/styles/global.css` |
| Product name (tab title, logo text) | `src/config/brand.ts` → `name`; also `short_name` in `public/site.webmanifest` |
| Favicon (browser tab) | replace `public/favicon.svg` and `public/favicon.ico` |
| iPhone home-screen icon | replace `public/apple-touch-icon.png` (180 × 180) |
| Android / install icons | replace `public/icon-192.png` (192 × 192) and `public/icon-512.png` (512 × 512) |
| Logo inside PDFs | the PDF header draws the name as text: `addPage` in `src/lib/pdf.ts` |

## Text and language
- All interface text (Indonesian and English): `src/lib/i18n.ts`.
- Default language: the `lang` state in `src/components/App.tsx`.
- Company name, founder, tax rate, payment term for documents: top of `src/lib/pdf.ts`.
- Demo accounts and sample data: `src/lib/db.ts` → `seed()` (only used when the database is empty).

## Sidebar and account page
- Menu groups and order: `src/components/App.tsx` → `const NAV = [[...], [...]]` (each inner list is one group with a divider).
- Menu icons: `src/components/icons.tsx` (one entry per menu name).
- Sidebar look (width, spacing, collapsed icon rail, avatar): `src/styles/global.css`, rules from `aside {` to `.seg button.on`.
- Account page: `src/components/Profile.tsx`; its text is in `src/lib/i18n.ts`.
- Admin database status card: `src/components/DbStatus.tsx`.
