---
name: SAST Shop
register: product
theme: system (light / dark via prefers-color-scheme)
tokens: packages/ui/src/styles/globals.css
---

# SAST Shop Design System

## Overview

SAST Shop is a compact, task-oriented campus commerce interface built for Feishu mobile (`apps/mobile`) and desktop (`apps/desktop`). Warm neutral surfaces, crisp bordered cards, clear semantic status badges, and a single **Action Coral** interactive accent keep focus on products, prices, order states, and payment verification.

- **Quiet chrome, compact density**: Task flows prioritize scannability and rapid completion over marketing whitespace, decorative gradients, or full-screen hero banners.
- **Single brand accent**: Action Coral (`#c23d1a` light / `#ff9a78` dark) carries primary actions, links, active states, and focus rings. No secondary brand color exists.
- **System color scheme**: Shared semantic CSS variables and native controls switch automatically via `@media (prefers-color-scheme: dark)` in `packages/ui/src/styles/globals.css` without reload, alongside `@media (prefers-contrast: more)`, `@media (prefers-reduced-transparency: reduce)`, and `@media (forced-colors: active)` accessibility fallbacks. Product photos and brand illustrations retain their original colors; payment QR codes keep a white quiet zone for reliable scanning.

## Color Tokens

All UI surfaces, text, borders, and statuses consume semantic tokens defined in `packages/ui/src/styles/globals.css` (mapped via `@theme inline`). Avoid hardcoding raw hex values in app code.

### Core & Domain Tokens

| Token                    | Light     | Dark      | Role                                                                                     |
| ------------------------ | --------- | --------- | ---------------------------------------------------------------------------------------- |
| `--background`           | `#f6f3ef` | `#111114` | Page canvas (warm cream / near-black)                                                    |
| `--foreground`           | `#1d1d1f` | `#f5f5f7` | Primary ink                                                                              |
| `--card` / `--popover`   | `#ffffff` | `#1b1b20` | Elevated card, sheet, dialog, and popover surface                                        |
| `--primary`              | `#c23d1a` | `#ff9a78` | Action Coral / Soft Coral interactive accent                                             |
| `--primary-foreground`   | `#ffffff` | `#2b1008` | Text/icon on `--primary`                                                                 |
| `--secondary`            | `#f0ebe5` | `#24242a` | Secondary button and subtle control surface                                              |
| `--secondary-foreground` | `#333333` | `#f5f5f7` | Text on `--secondary`                                                                    |
| `--muted`                | `#eeeae5` | `#202026` | Muted fills, drag handles, subtle hover surfaces                                         |
| `--muted-foreground`     | `#636368` | `#a1a1aa` | Secondary labels, hints, placeholders                                                    |
| `--accent`               | `#fff0e8` | `#24242a` | Soft coral-tinted highlight surface                                                      |
| `--destructive`          | `#d70015` | `#ff453a` | Errors, destructive actions, cancellations                                               |
| `--border`               | `#e3dcd4` | `#303038` | Card, divider, and header borders                                                        |
| `--input`                | `#d9d0c7` | `#3a3a42` | Text input borders                                                                       |
| `--ring`                 | `#c23d1a` | `#ff9a78` | Keyboard `focus-visible` ring                                                            |
| `--image-surface`        | `#f3ede5` | `#28231f` | Product image container & loading placeholder fill                                       |
| `--section-highlight`    | `#fff0e8` | `#3a211a` | Emphasized notice/section tint (`--section-highlight-foreground`: `#71301e` / `#ffd8c9`) |
| `--service-fee`          | `#92540f` | `#f0ba70` | Errand / service fee text accent                                                         |

### Semantic Status Badges

`Badge` variants pair background, foreground, and 1px border tokens so status remains legible in both light and dark modes (never rely on color alone — always include clear status text):

| Variant     | Light (bg / fg / border)          | Dark (bg / fg / border)           | Typical Use                            |
| ----------- | --------------------------------- | --------------------------------- | -------------------------------------- |
| `neutral`   | `#f5f5f7` / `#333333` / `#e0e0e0` | `#24242a` / `#d6d6dc` / `#3a3a42` | Closed, cancelled, neutral tags        |
| `warning`   | `#fff4d8` / `#8a4b00` / `#f2d18b` | `#3d2a08` / `#ffd98a` / `#76540c` | Pending acceptance, caution            |
| `info`      | `#e8f7ff` / `#006b9a` / `#bfe6f8` | `#082f42` / `#8bdfff` / `#155f80` | In progress, purchasing, distributing  |
| `payment`   | `#eaf2ff` / `#0759bd` / `#c8dcff` | `#102a4d` / `#8ec5ff` / `#1f4f87` | Awaiting payment / bill states         |
| `attention` | `#fff0e7` / `#a33b00` / `#ffd0b8` | `#4a1f05` / `#ffbc91` / `#873d12` | Action required, partial delivery      |
| `review`    | `#f1eaff` / `#6731a6` / `#ddccff` | `#2b184f` / `#c7a8ff` / `#593894` | Reported payment awaiting confirmation |
| `success`   | `#e8f8ee` / `#08723d` / `#bfe8cd` | `#0b3320` / `#8fe0ad` / `#176239` | Completed, confirmed, active           |
| `danger`    | `#fff0f0` / `#c21f32` / `#ffd1d6` | `#4a1118` / `#ff9aa6` / `#8a2632` | Failed, error, rejected                |

## Typography

- **Sans (`--font-sans`)**: `"SF Pro Text", "SF Pro Display", system-ui, -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", Arial, sans-serif` — no external Google Fonts.
- **Mono (`--font-mono`)**: `ui-monospace, "SFMono-Regular", Menlo, Monaco, Consolas, monospace` — used for order numbers, barcodes, and payment remark codes.
- **Scale & weights**: Standard Tailwind utility ladder (`text-xs` 12px badges/meta, `text-sm` 14px desktop body/buttons/descriptions, `text-base` 16px mobile text inputs to prevent iOS auto-zoom, `text-lg` 18px sheet/dialog titles & key prices). Weights use `400` (body), `500` (buttons, badges, labels), and `600` (titles, prices, emphasis).
- **Numeric alignment**: Apply `tabular-nums` to all monetary amounts, quantities, counts, and order/payment codes.

## Layout & Responsive Architecture

Spacing follows Tailwind's 4px/8px grid (`p-4` card interiors, compact vertical stacks, `InfiniteListStatus` at list tails so the final card never collides with bottom edges).

### Mobile (`apps/mobile` — 320px–428px, primary viewport 390×844)

- **Viewport shell (`MobileShell`)**: Fixed `h-dvh` flex column reserving `pt-[var(--mobile-safe-top)]` (`env(safe-area-inset-top, 0px)` by default, upgraded via `@supports (-webkit-touch-callout: none)` to `calc(max(env(safe-area-inset-top, 0px), 24px) + 8px)` on iOS/iPadOS so iPadOS status bars and iPhone Dynamic Islands never overlap `MobileHeader`, `StickySearchBar`, `Toaster`, `AuthBootstrap`, fullscreen `ImagePreview`, or tall `Drawer` sheets); scrolling stays strictly inside `MobileScrollArea` with hidden `app-scrollbar` so content never scrolls behind navigation.
- **Primary routes (`/shop`, `/group`, `/orders`, `/profile`)**: No secondary top bar; all primary routes share uniform `pt-4 pb-6` spacing (`MobileScrollArea` adds `pb-8` when the bottom nav is visible so scrolled bottom actions clear the center FAB). Fixed bottom nav (`h-16` + `env(safe-area-inset-bottom)`, `max-w-md`) displays four module tabs flanking a raised center circular `+` publish button (`size-14 -mt-8 rounded-full`, opening the publish/Pocket Drawer). Hides automatically and drops its spacer when the virtual keyboard opens (`useMobileKeyboard`).
- **Secondary routes**: Sticky translucent top bar (`MobileHeader`, `min-h-13`, `bg-background/90 backdrop-blur-xl`, left back + home buttons with route-prefix deep-link fallbacks when `history.length <= 1`, scroll-revealed centered title, right action slot aligned to content edges).
- **Sticky search & split category rails**: List search bars wrap `SearchInput` in `StickySearchBar` (`sticky top-0 z-20`, frosted backdrop + scrolled elevation); store browsing and template management use a borderless header with a flush-bottom `w-[84px]` left L1 category rail pinned beneath the sticky search bar and horizontal L2 filter chips.

### Desktop (`apps/desktop` — 900px–1440px+)

- **Viewport shell (`DesktopShell`)**: Fixed `h-dvh` grid with a left sidebar (`4.5rem` icon rail expanding to `14rem` at `lg:`) containing the `SastShopMark` header, 4 primary nav links, and bottom "上架现货" CTA; `/group/shop/[id]` hides the sidebar for full-width store browsing. Main content scrolls independently inside `max-w-7xl px-5 pt-6 pb-10 xl:px-8`.
- **Information density**: Multi-column scannable layouts, side-by-side forms, independent filter axes (search, view, type, status never silently reset each other), and full keyboard support without hover-only actions.

## Shapes, Borders & Elevation

Radii derive from `--radius: 0.625rem` (10px):

- **`--radius-sm` (6px)**: Compact tags and nested controls.
- **`--radius-md` (8px)**: `Input`, `Badge`, `Select`, `Button` (`xs`), inline thumbnails.
- **`--radius-lg` (10px)**: Standard `Button` (`default`/`sm`/`lg`) and `Card` (`rounded-lg border border-border bg-card`).
- **`--radius-xl` (14px)**: `Dialog` content, feature entry cards.
- **Special radii**: `rounded-t-[18px]` for mobile bottom `Drawer`; `rounded-full` for circular publish FAB, avatars, and drag handles.
- **Elevation**: Cards and list items stay flat with `1px` `--border` separation; shadows (`shadow-lg`, `shadow-xl`) are reserved for floating overlays (`Drawer`, `Dialog`, center FAB).

## Components & Interaction Patterns

Shared primitives live in `packages/ui/src/components` (Radix UI + Vaul + shadcn patterns) and must preserve Radix `data-*` state attributes and accessibility semantics.

- **Buttons (`Button`)**: Variants `default`, `outline` (crisp `bg-card` surface with subtle border and hover tint rather than recessed `--background`), `secondary`, `ghost`, `destructive`, `link`, `text`, `plain`, `destructive-text`. Touch-first sizing (`h-11` / 44px on mobile with `px-4`/`px-3.5`; `md:h-9 md:px-3.5` default, `md:h-8 md:px-3` sm, `md:h-10` lg on desktop; `size-11 md:size-9` icon buttons). Subtle press feedback (`active:not-aria-[haspopup]:translate-y-px`) and `focus-visible:ring-3 focus-visible:ring-ring/50`.
- **Text Controls (`Input`, `Textarea`, `InputGroup`, `Select`, `SearchInput`, `ExpandableSearch`)**: `h-11 md:h-9` (including `SearchInput` default size for a 44px mobile touch target), `rounded-md border-input bg-card`, `text-base md:text-sm`, invalid styling via `aria-invalid`; `SelectTrigger` truncates long values cleanly without clipping. Desktop `/shop` and `/orders` keep the always-visible capsule `SearchInput` (with inline clear button), matching list and drawer search boxes. Mobile `/shop` and `/orders` top header rows use `ExpandableSearch` paired with `useSearchHistory`: a single shape-morphing `h-11` pill (`w-11` circular icon button → `w-full` search field, no `"取消"` button) with a crossfading leading `←` exit button (`exitLabel`), a portaled dismiss scrim (`data-slot="expandable-search-backdrop"`, `data-translucent="overlay"`) that intercepts outside taps when the query is empty, and an attached local search history card (`data-slot="expandable-search-history"`) supporting tap-to-search, per-chip removal, and clear-all deletion (`Escape` clears/exits to trigger; blur collapses when empty while keeping active search results open on result taps).
- **Display Tabs & Segmented Control (`DisplayTabBar`, `DisplayTabPanel`, `SegmentedControl`, `ShopChannelBar`, `ShopChannelPanel`, `ErrandFlowGuide`)**: `DisplayTabBar` / `DisplayTabPanel` generalize top-level display tabs (used by `/shop` channels and `/orders` types) with GPU-scaled active typography, a sliding coral underline (`data-slot="display-tab-indicator"`), roving `tabIndex`, `ArrowLeft`/`ArrowRight`/`Home`/`End` keyboard navigation, 44px mobile touch hit targets, and directional panel transitions without `overflow-x: hidden` so sticky children keep working. `SegmentedControl` provides a recessed `role="radiogroup"` perspective switcher (`data-no-tab-swipe="true"`, equal-width CSS grid, sliding card thumb `data-slot="segmented-control-thumb"`, and full arrow/`Home`/`End` keyboard navigation). `/group` uses the connected 4-step `ErrandFlowGuide` with an adjacent `?` role-guide modal trigger.
- **Overlays (`Drawer`, `Dialog`, `ResponsiveDialog`)**: Mobile uses bottom `Drawer` (`max-h-[min(88dvh,calc(100dvh-var(--mobile-safe-top)-0.75rem))]`, drag handle, `overflow-hidden`, internal `data-vaul-no-drag` body scroll, `DrawerHeader` centering both `DrawerTitle` and `DrawerDescription` by default, `DrawerFooter` with full-bleed `p-4` and safe-area bottom padding) — never Sheet. Desktop uses centered `Dialog` (`rounded-xl border border-border bg-popover p-6 shadow-lg shadow-foreground/10 sm:max-w-md`, left-aligned `DialogHeader`, scrollable flex body with pinned footer on tall forms). `ResponsiveDialog` switches at `min-width: 768px`.
- **Expandable Cards**: Maintain `aria-expanded` and use `Collapsible` animations; never nest interactive `<button>` elements inside clickable card headers.
- **Media & Feedback**: Use `ManagedImage` for product/store photos with `--image-surface` placeholder (no broken-image icons); non-fullscreen `fit="contain"` cards render a blurred same-source `object-cover` ambient backdrop behind the sharp foreground to avoid flat pillarboxes without cropping products. Use `Empty`, `LoadFailure`, `InfiniteListStatus`, `Skeleton`, and `Sonner` toasts consistently.

## Shop Transaction UI

- **Identity & avatars**: Show a person's avatar beside their name in payment and order details using API identity, with an initial fallback when unavailable.
- **Payment platform marks**: Display the WeChat Pay or Alipay symbol beside the platform name (following the selected collection code or bill channel). Platform symbols use their own brand colors; adjacent names and buttons stay in semantic app colors.
- **Brief cards & detail hierarchy**: Order brief cards stay scannable—omit raw order numbers (`orderNo`) and duplicate item counts (keep order numbers with `CopyButton` on detail pages and admin). When a detail page's fixed footer has only a contact action, render it as a full-width labeled button rather than an isolated icon square.
- **Bill & payment status**: Keep submitted-payment status inside the bill card and keep `"我已支付"` as the single primary CTA in `PaymentDialog` (`"打开支付宝付款"` secondary; `"保存收款码"` and `"打开扫一扫"` paired side-by-side with clear guidance). In captain payment verification (`CollectingPaymentView`), surface direct `"确认收款"` on `pending_confirmation` cards alongside `Collapsible` breakdowns, and hide missing payment-channel rows on unpaid bills.
- **Payment remark code ("付款标识码")**: Explain via `PaymentCodeHelp` (adjacent `?` icon opening a `Drawer` on mobile or `Popover` on desktop) with `TextHighlight` subtle marker underlines on key instructions. Treat transaction-number supplementation as a secondary aid inside the bill card when the payer forgot the remark.
- **Drawer reachability**: Reserve safe-area bottom spacing below Drawer content and footer actions; scroll only the inner body so actions remain reachable on short screens.
- **Errand checklist & distribution rows**: Purchase checklists use checked vs indeterminate checkbox states to distinguish full purchase from partial/skipped items. Distribution rows pair a full-distribution checkbox with explicit compact text actions (`部分` / `不发` / `撤销`) and explicit validation errors in quantity/price drawers.
- **Header & copy controls**: Align mobile secondary-page header actions with content edges on wide screens. Keep inline utility triggers (`CopyButton`, `PaymentCodeHelp`) at 24px in normal layout flow while expanding mobile touch hit areas (`after:-inset-2`) so they stay comfortable to tap without covering adjacent numbers.
- **Business cancellation**: Place order/demand/task cancellation actions at the page header's right edge as red text-only buttons (`destructive-text`, no icons), always guarded by confirmation dialogs and pending/unverified-result recovery checks. Form cancellations and row-level actions remain in context.

## Loading States

- **Single-stage loading by fetch boundary**: Client-fetched routes (`useCachedResource`) mount their real static chrome (headings, channel tabs, search bars, filters) immediately and render a single local skeleton for dynamic data regions—never add duplicate route-level `loading.tsx` files or `MobileNavigationSkeleton` overlays that cause two-stage skeleton flashes. Server-fetched detail routes (`async` Server Components awaiting backend RPCs) keep a single route-level `loading.tsx` shared with `MobileNavigationSkeleton`.
- Match each route's real title, filters, card proportions, responsive columns, and detail sections; mobile and desktop use their own page structures, and payment verification uses a separate fallback from purchasing.
- Keep navigation mounted in the shared shell, reserve space for fixed bottom bars, and keep placeholders non-interactive without invented prices, names, counts, or statuses.
- Reuse the same card skeleton for initial loading and pagination. Retain existing content during local refreshes, scoping placeholders to the updating region.
- Group placeholders under an accessible loading status, hide decorative shapes (`aria-hidden`), and use shared `Skeleton` tokens with reduced-motion support.

## Brand Assets & Iconography

Source files and prompts live in `design/brand/` and export via `node design/brand/export-assets.mjs` to both apps' `public/brand/` as lossless transparent WebP (`384×384` for empty states; `256×256` `-compact` for `≤64px` entries).

- **Visual language**: Matte warm clay illustrations combining cream-white and Action Coral (`#c23d1a`), rendered via `BrandIllustration` with empty `alt=""` (decorative; pages always provide clear text titles/status).
- **Navigation & utility icons**: Primary navigation uses custom monochrome marks (`SastShopMark`, `SastGroupMark`, `SastOrdersMark`, `SastProfileMark` at 24px mobile / 20px desktop) inheriting theme/active color. Utility controls use Remixicon (`@remixicon/react`).
- **Boundaries**: Never replace real user avatars, product photos, store logos, or WeChat/Alipay symbols with brand illustrations; collection-code illustrations are intentionally abstract and non-scannable.

## Motion & Accessibility

- **Motion**: Keep transitions brief and functional (`slide-up`/`slide-down` 160ms ease-out; `popover-in`/`popover-out` for popovers and `SelectContent`; `collapsible-down`/`collapsible-up` 200ms `cubic-bezier(0.16, 1, 0.3, 1)`; `DisplayTabBar` / `ShopChannelBar` GPU text scale + sliding underline, `DisplayTabPanel` / `ShopChannelPanel` directional slide, `SegmentedControl` sliding thumb, and `MobileHeader` scroll-title fade/slide). Respect `@media (prefers-reduced-motion: reduce)` across custom animations, Radix collapsibles, selects, Vaul drawers, dialogs, and buttons, and respect `@media (prefers-reduced-transparency: reduce)` on `[data-translucent="background"]`, `[data-translucent="card"]`, and modal/drawer overlays.
- **Accessibility baseline**: WCAG 2.1 AA contrast (including `@media (prefers-contrast: more)` light/dark token overrides and `@media (forced-colors: active)` indicator fallbacks), visible keyboard focus (`focus-visible`), minimum `44×44px` touch targets on mobile (including distribution controls, icon buttons, and bottom bar actions), semantic HTML first, and clear Chinese copy without unexplained jargon.
