# DESIGN.md

The visual system of the DeerFlow frontend, as it ships today. It records what the
code already does so new UI matches it. The source of truth stays in code:
tokens in `src/styles/globals.css`, primitives in `src/components/ui/`. When this
file and the code disagree, fix one of them in the same change.

## Surfaces

The app has three surfaces that share one token set:

| Surface            | Routes                             | Character                                                                                                   |
| ------------------ | ---------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| Workspace (app UI) | `/workspace/*`, `/login`, `/setup` | Dense, calm, task-focused. Most UI work happens here.                                                       |
| Docs               | `/[lang]/docs/*` (Nextra 4)        | Reading-first. Nextra theme with the landing `Header` in place of Nextra's navbar.                          |
| Landing and blog   | `/`, `/blog/*`                     | Original Warm Alabaster + Deep Forest Pine editorial theme with full dark-mode support via `--df-*` tokens. |

## Color

Colors are shadcn-style semantic tokens taken from the Vexton theme
(`vexton-ai/tooling/tailwind/theme.css`), defined as hex on `:root` and `.dark`
in `globals.css` and exposed to Tailwind through `@theme inline`
(`bg-background`, `text-muted-foreground`, `border-border`, ...). Tokens are
mapped by role, not by name.

- **Neutrals are cool slate.** Light surfaces are a faint blue-white page
  (`#fafafe`) with white cards; dark surfaces are slate 950/900.
- **The brand hue is blue, and it is an accent.** `--brand` is blue 700 in
  light mode and blue 400 in dark mode; `--ring` is blue 500 in both. Use
  `bg-brand/10`, `text-brand` for brand tints and accents.
- **`--primary` is the ink solid, not the blue.** Vexton's default button is
  its dark `secondary` solid, and DeerFlow's default button and strong accents
  read `--primary`, so `--primary` takes that value: near-black in light mode,
  near-white in dark mode.
- `--destructive` is red. Charts use `--chart-1..5` (blue, emerald, violet,
  amber, cyan), the same in both modes.
- **`--secondary` is a soft fill, not Vexton's dark solid.** In light mode it
  is `#eaeaf3`, between `--accent` and `--background`; in dark mode
  it is `#1e293b` (equal to `--accent`), because the mix is invisible on dark
  cards. `--secondary-foreground` = `--foreground`, because DeerFlow uses it for
  secondary buttons and input fills.
- **`--muted` is Vexton's recessed well.** It is `#f8fafc` in light mode and
  `#020817` in dark mode: a fill that sits just below the card it is placed on
  (user bubbles, tool and step cards, code wells). Content areas sit on
  `--card`, so the well reads against the card, not the page. The dark fill
  keeps at least 1.12:1 against `--card`, and `--foreground` and
  `--muted-foreground` stay at 4.5:1 or more on it. The light fills are plain
  hex because an `oklch` `color-mix` of two near-grey colors can lose its hue
  and render pink.
- **Status colors are tokens**: `--success`, `--warning`, `--info`,
  `--purple`, `--destructive`, each with a `-foreground`, plus `--highlight`
  (amber) and the switch tokens. Use `text-success`, `bg-warning/10`,
  `border-destructive/30`, never `emerald-*`, `amber-*` or `red-*`.
- **The sidebar sits on the page**: `--sidebar` = `--background`; the other
  `--sidebar-*` tokens (foreground, primary, primary-foreground, accent,
  accent-foreground, border, ring) point at their unprefixed token.
- `tests/unit/styles/design-tokens.test.ts` pins every value to the Vexton
  source and checks WCAG AA (4.5:1) for the main text/surface pairs in both
  modes.

| Token                  | Light                 | Dark                  | Use                                         |
| ---------------------- | --------------------- | --------------------- | ------------------------------------------- |
| `--background`         | `#fafafe`             | `#020617`             | Page                                        |
| `--foreground`         | `#292b35`             | `#f8fafc`             | Body text                                   |
| `--card` / `--popover` | `#ffffff`             | `#0f172a`             | Raised surfaces, menus, popovers            |
| `--primary`            | `#292b35`             | `#f8fafc`             | Default buttons, strong accents (ink solid) |
| `--brand`              | `#1d4ed8`             | `#60a5fa`             | Blue brand tints and accents                |
| `--primary-foreground` | `#ffffff`             | `#020617`             | Text on primary                             |
| `--secondary`          | `#eaeaf3`             | `#1e293b`             | Secondary buttons, input fills              |
| `--muted`              | `#f8fafc`             | `#020817`             | Recessed wells: bubbles, tool cards, code   |
| `--muted-foreground`   | `#475569`             | `#94a3b8`             | Secondary text, captions                    |
| `--accent`             | `#ddddea`             | `#1e293b`             | Hover and active rows                       |
| `--border` / `--input` | `#e3ebf6` / `#8491a3` | `#2b303d` / `#64748b` | Hairlines, field borders                    |
| `--ring`               | `#3b82f6`             | `#3b82f6`             | Focus outlines                              |
| `--destructive`        | `#b91c1c`             | `#f87171`             | Errors, delete                              |

Rules:

- Use semantic tokens, never raw hex or Tailwind palette colors, in app and docs
  UI. Raw hex belongs only in the `:root` / `.dark` token blocks. Exceptions
  that exist today are listed under **Known exceptions**.
- Tints are `color-mix(in oklch, var(--token) N%, transparent)` or Tailwind
  opacity modifiers (`bg-secondary/60`), so they follow the theme.
- The user's chat message bubble is a muted well: `bg-muted rounded-xl px-4
py-2`, no border, set in `message-list-item.tsx`. Tool and step cards are
  `rounded-lg border-border/60 bg-muted/40` (`/50` for the step group).
- Theme switching is `next-themes` with `attribute="class"` and system default.
  Every new color must work in both modes; check both before shipping.

## Typography

- **Sans** (`--font-sans`): Figtree, the Vexton interface font, loaded with
  `next/font/local` in the root layout as `--font-figtree`. The platform UI
  stack (`ui-sans-serif, system-ui`) follows as the fallback. Used for all UI
  and body text. The landing surface layers **DM Sans**
  (`--font-landing-sans` / `.font-landing-sans`) for editorial body copy.
- **Wordmark**: the brand is the **Vexton symbol plus the word "Vexton"** in
  Figtree semibold. Use `BrandLogo` (`src/components/brand-logo.tsx`) on the
  auth pages, the workspace header and the share page; set the label size with
  `className`. It swaps the dark-ink symbol for the white one in dark mode, and
  the name is read once. `withLabel={false}` shows the symbol alone (collapsed
  sidebar), and then the symbol carries the name "Vexton". The serif font is no
  longer used for the brand.
- **Serif** (`Newsreader` via `--font-landing-serif` / `.font-landing-serif`,
  and Tailwind `font-serif`): left only on the landing pages (hero headline,
  section headings, featured highlights). Don't use it for UI labels or body
  text.
- **Mono** (`JetBrains Mono` via `--font-mono` / `font-mono`): numbered section
  eyebrows, code, filesystem paths, IDs, and token counts.
- Dark mode keeps the regular weight, as in Vexton.
- Vexton's type utilities exist for labels and display text: `type-display`,
  `type-body`, `type-micro` (13px labels), `type-eyebrow`, and `text-2xs`
  (10px). Use them instead of arbitrary `text-[10px]`/`text-[11px]`.
- Sizes are Tailwind's scale. UI text is `text-sm` (14px); body and reading text
  is `text-base` (16px); don't set body copy smaller than 14px.

## Shape, spacing, elevation

- **Radius**: `--radius` is 12px (`0.75rem`) and the scale is proportional, as
  in Vexton: `sm` 0.6x, `md` 0.8x (~10px) for controls, `lg` (12px) for cards,
  `xl` 1.4x (~17px) for bubbles, `2xl` 1.8x (~22px) for the main panel. The
  composer is `rounded-[1rem]`. Keep radii consistent within one component.
- **Spacing**: Tailwind's 4px scale. Page gutters are `px-4` on mobile.
- **Width**: `.container-md` steps 40/48/64/80rem; workspace panes use
  `--container-width-{xs,sm,md,lg}`.
- **Elevation**: borders carry elevation; shadows are for hover and for things
  that float. In-flow cards rest without a shadow. Floating surfaces (menus,
  popovers, pickers) use `shadow-floating`, floating bars `shadow-toolbar`,
  wells `shadow-inset-surface`, selection `shadow-selected`; not `shadow-lg`.
- **App frame**: the sidebar (17.5rem) sits on `--background` with no divider.
  The main panel is a card that floats beside it: `bg-card`, `md:border`,
  `md:rounded-2xl`, inset by `md:my-2 md:mr-2` (`workspace-content.tsx`).
  Page containers fill the panel (`h-full`), not the viewport. Title rows sit
  on the panel with a `border-b` hairline. Opaque fills and scroll masks inside
  the panel use `bg-card`; a `bg-background` fill there shows as a dark block.
  Check this after every upstream merge.
- **Nav rows**: 36px rows, 12px gap, 20px icons, `rounded-lg`; the active row
  is a card chip with a hairline and semibold text. These rules live in
  `globals.css` and target the sidebar primitive's data attributes, so the
  generated `components/ui/sidebar.tsx` stays untouched.

## Components

Build from `src/components/ui/` (shadcn on Radix) before writing new primitives:
`Button`, `Input`, `Textarea`, `Select`, `Dialog`, `Sheet`, `DropdownMenu`,
`Command`, `Tooltip`, `HoverCard`, `Tabs`, `Switch`, `Badge`, `Card`, `Empty`,
`Skeleton`, `Sonner` (toasts), and more.

- **Buttons** (`button.tsx`): `default` (primary), `outline`, `secondary`,
  `ghost`, `link`, `destructive`. Sizes `sm` (32px), `default` (36px), `lg`
  (40px), `icon*`. One `default` button per area; the rest are `outline` or
  `ghost`.
- **Icons**: `lucide-react` at `size-4` inside controls. `@radix-ui/react-icons`
  only where it is already used (e.g. the GitHub mark).
- **Empty states**: use `Empty` with a sentence that says what to do next, not
  only "No items."
- **Loading**: `Skeleton` for layout-shaped loading, a spinner only for short
  inline waits.
- **Overlays**: Radix `Sheet`/`Dialog` lock body scrolling and pointer events.
  Nested portals must stay inside the modal's allowed content region, above
  z-50, with pointer events enabled. Mobile docs search uses Headless UI's
  `Portal.Group` targeting the sheet content; z-index alone cannot permit scroll.
  See `components/landing/mobile-nav.tsx`.

## Docs (Nextra)

- The docs layout renders the landing `Header` instead of Nextra's navbar, and
  never renders Nextra's `<Head>`, so Nextra's `--nextra-*` variables are unset.
  Restyle Nextra parts with app tokens in `globals.css` (see the search panel
  rules) instead of defining `--nextra-*`.
- Search is Nextra's `<Search>` in the header's `search` slot (desktop) and the
  mobile menu sheet (below `sm`), localized via `t.home.search*`, with an
  `aria-label`. Matches use a soft foreground tint plus bold, not inverted
  blocks.
- Known gap: below 768px there is no control to open the docs sidebar.

## Motion

- Short, functional transitions: `transition-colors` on hover, Radix
  enter/exit animations, `tw-animate-css` utilities. Durations 150 to 300ms.
- Named animations live in `@theme` in `globals.css` (`fade-in`, `fade-in-up`,
  `loading-bar`, `skeleton-entrance`, ...). Reuse them before adding new ones.
- Respect `prefers-reduced-motion` for anything that loops or moves content.

## Accessibility

- Every input has a visible label or an `aria-label`; placeholders are hints,
  not labels.
- Icon-only buttons need `aria-label` (e.g. `aria-label="Open menu"`).
- Keep the visible focus ring (`focus-visible:ring-ring/50`); never remove
  outlines without a replacement.
- Touch targets in mobile-only UI are at least 44px tall.
- Body text contrast is at least 4.5:1 in both themes; `muted-foreground` is for
  secondary text only.

## Copy

- Utility language in the app: say what the area is or what the user can do.
- Every user-visible string goes through `src/core/i18n/locales/` with both
  `en-US` and `zh-CN` entries.
- Use the typographic ellipsis (`…`) in placeholders and loading text.

## Known exceptions

Raw palette colors that stay on purpose, because a theme token would change
what they show:

- The WeChat QR box (`channels/wechat-qr-login.tsx`) is white in both themes
  so the code scans; everything drawn inside it keeps fixed neutrals.
- Theme preview swatches (`settings/appearance-settings-page.tsx`) always show
  their own mode.
- The remote-browser canvas (`browser-view/browser-view-panel.tsx`) is a fixed
  dark backdrop with a white loading scrim.
- Third-party marks: the WeChat provider tile
  (`channels/channel-runtime-config-dialog.tsx`) and the white plugin-logo
  backdrop (`capabilities/plugin-icon.tsx`).
- Mention chip categories (`mentions/inline-references.ts`): files stay rose
  and extensions teal, because `destructive` and `success` would read as
  status.

File-format identity tiles in `workspace/file-type-icon.tsx` use four paired
light/dark tints in `styles/globals.css`: green for spreadsheets, blue for Word,
orange for slides, and purple for JSON. Icons and type captions also identify the
format, so color is supplementary. These tints apply only to file identity tiles;
surrounding controls use semantic tokens. Rendered document colors belong to the
file content and preserve the author's styling.

Landing-scoped tokens and legacy decorative primitives. Don't copy legacy
decorative effects into app or docs UI:

- The landing page (`/`) uses DeerFlow's original `--df-*` editorial tokens
  defined on `:root` and `.dark` in `globals.css`: **Warm Alabaster**
  (`#FAF9F6` canvas, `#F2F0EA` soft bands, `#FFFFFF` panels) with **Deep Forest
  Pine** (`#1C5D4A` light / `#58B89C` luminous sage pine in dark mode) as the
  single signature accent, paired with `Newsreader` + `DM Sans` + `JetBrains
Mono` typography and a subtle 24px dot-matrix canvas (`.landing-dot-bg`).
  Filled accent buttons and active pills with white text must always use
  `--df-cta` / `--df-cta-fg` (`#1C5D4A` light, `#1F6B55` dark) rather than
  `--df-accent` so contrast stays WCAG AA compliant in dark mode.
- Legacy decorative utilities (`.golden-text`, `.ambilight`) and primitives
  (`aurora-text`, `flickering-grid`, `shine-border` in `components/ui/`) remain
  only where still referenced by workspace or auth screens and are not used on
  the landing page.
