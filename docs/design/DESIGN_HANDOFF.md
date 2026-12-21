# Masroufna (مصروفنا) — Developer Design Handoff

> **Approved UI/UX Reference Specification**  
> Target: Separate production implementation using Codex  
> Status: Exact reproduction reference of the current approved implementation.

## Production design requirements

- Use the original Masroufna logo at `assets/brand/masroufna-logo.png` throughout the production app, including the sign-in landing page, invitation screens, and responsive navigation. This asset overrides the prototype's house-shaped logo mark.
- Use consistent animated feedback for meaningful actions across the app, including recording, correcting, and deleting Transactions, managing Categories and Members, and creating, accepting, copying, and withdrawing invitations. Show a compact, non-blocking, top-center success message with an animated checkmark and automatic dismissal. Show failures requiring action and warnings in centered dialogs with clear explanations and recovery or confirmation controls. The product owner selected this mixed placement (prototype C) after comparing three variants. The source is archived on `prototype/shared-action-feedback` at `e64e277`.
- Keep field validation beside the relevant inputs and preserve unfinished form data on operation failure. Require confirmation before permanently deleting records, archiving Categories, removing Members, or withdrawing invitations. Normal saves and Category restoration proceed directly. Reuse semantic success, warning, and destructive colors, localize feedback in English and Arabic, and respect reduced-motion preferences.
- Dismiss success messages automatically after 2.2 seconds and allow immediate manual dismissal while the user continues working. Keep the error dialog open until resolved or dismissed; provide contextual recovery and prevent duplicate financial records during retries. Require an explicit decision in warning dialogs and show success only after the confirmed operation succeeds. Quick Category creation shows success, selects the new Category automatically, and preserves the originating Transaction draft. Future Account Onboarding and Sign-in will use the shared feedback experience.
- Display one success message at a time. The next success replaces the previous one, and an error or confirmation dialog takes priority. If the result of a write is uncertain, guide the user to check the latest records before retrying. Keep newly created invitation links available to copy after the success message, and offer manual copying if the clipboard action fails.

---

## 1. Design System & Tokens

### 1.1 Color Palette & Semantic Tokens

The application implements the **"Calm Power"** aesthetic using native CSS OKLCH tokens configured in `src/styles.css` with Tailwind CSS v4 `@theme inline`.

#### Semantic Color Tokens

| Token Variable | Tailwind Utility | Light Theme (OKLCH) | Light Approx Hex | Dark Theme (OKLCH) | Dark Approx Hex | Description & Intent |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `--background` | `bg-background` | `oklch(0.982 0.008 80)` | `#FAF7F2` | `oklch(0.200 0.020 180)` | `#0E1B19` | Warm cream background (light) / deep forest charcoal (dark) |
| `--foreground` | `text-foreground` | `oklch(0.270 0.020 250)` | `#1F2933` | `oklch(0.940 0.010 90)` | `#F0EFEB` | Soft slate charcoal primary text (light) / warm white (dark) |
| `--card` | `bg-card` | `oklch(0.995 0.004 80)` | `#FCFAF7` | `oklch(0.245 0.022 180)` | `#162522` | Card elevated surface |
| `--card-foreground` | `text-card-foreground` | `oklch(0.270 0.020 250)` | `#1F2933` | `oklch(0.940 0.010 90)` | `#F0EFEB` | Text on card surfaces |
| `--primary` | `bg-primary`, `text-primary` | `oklch(0.420 0.075 172)` | `#0F5C4D` | `oklch(0.720 0.090 170)` | `#34A388` | Deep Mediterranean Emerald (brand anchor) |
| `--primary-foreground` | `text-primary-foreground` | `oklch(0.985 0.008 80)` | `#FAF8F5` | `oklch(0.200 0.030 180)` | `#0B1E1A` | High-contrast text on primary |
| `--primary-soft` | `bg-primary-soft` | `oklch(0.930 0.030 172)` | `#DDEFEA` | `oklch(0.320 0.040 172)` | `#1A3730` | Tinted emerald tint for active states, badges & mic bubble |
| `--secondary` | `bg-secondary` | `oklch(0.955 0.014 80)` | `#F3EFE9` | `oklch(0.290 0.020 180)` | `#1C2D2A` | Warm sand secondary surface |
| `--muted` | `bg-muted` | `oklch(0.955 0.012 80)` | `#F2EEE8` | `oklch(0.280 0.018 180)` | `#1B2A27` | Subtle divider and fill surfaces |
| `--muted-foreground` | `text-muted-foreground` | `oklch(0.500 0.020 240)` | `#6E7A84` | `oklch(0.720 0.020 150)` | `#A2B5AE` | Secondary supporting labels and timestamps |
| `--gold` | `bg-gold`, `text-gold` | `oklch(0.720 0.110 85)` | `#C9A24B` | `oklch(0.780 0.090 85)` | `#D8B562` | Warm gold accent (rate pill, progress bar, stars) |
| `--gold-soft` | `bg-gold-soft` | `oklch(0.940 0.040 85)` | `#F6EDE0` | `oklch(0.320 0.040 85)` | `#383120` | Subtle gold tint for banner highlights & rate pill badge |
| `--coral` | `bg-coral`, `text-coral` | `oklch(0.670 0.130 38)` | `#E07A5F` | `oklch(0.730 0.110 38)` | `#E88C74` | Warning / alert / overbudget indicator |
| `--coral-soft` | `bg-coral-soft` | `oklch(0.950 0.035 38)` | `#FBECE8` | `oklch(0.320 0.040 38)` | `#3C241F` | Alert backdrop container |
| `--sage` | `bg-sage`, `text-sage` | `oklch(0.620 0.070 150)` | `#5A9E7A` | `oklch(0.740 0.070 150)` | `#7BBFA0` | Positive state / paid badge indicator |
| `--sage-soft` | `bg-sage-soft` | `oklch(0.940 0.030 150)` | `#E3F2E9` | `oklch(0.300 0.030 150)` | `#1E3529` | Soft sage background for paid badges |
| `--destructive` | `bg-destructive` | `oklch(0.600 0.150 32)` | `#DE4336` | `oklch(0.700 0.130 32)` | `#E65E52` | Void action button / destructive confirms |
| `--border` | `border-border` | `oklch(0.910 0.012 80)` | `#E5DFD7` | `oklch(1 0 0 / 9%)` | `rgba(255,255,255,0.09)` | Subtle boundary line |
| `--input` | `border-input` | `oklch(0.900 0.014 80)` | `#E1DBD2` | `oklch(1 0 0 / 13%)` | `rgba(255,255,255,0.13)` | Form input boundary |

#### Specialized Gradients

- **Hero Banner Gradient (`--gradient-hero` / `bg-hero`)**:
  - Light: `linear-gradient(140deg, oklch(0.38 0.07 172), oklch(0.30 0.055 190))`
  - Dark: `linear-gradient(140deg, oklch(0.34 0.06 172), oklch(0.26 0.04 195))`

#### Category Color Palette (`--cat-1` to `--cat-14`)

- `--cat-1`: `oklch(0.62 0.10 150)` (Groceries)
- `--cat-2`: `oklch(0.50 0.07 250)` (Housing)
- `--cat-3`: `oklch(0.75 0.13 85)` (Electricity)
- `--cat-4`: `oklch(0.65 0.09 225)` (Water)
- `--cat-5`: `oklch(0.58 0.10 290)` (Internet)
- `--cat-6`: `oklch(0.64 0.12 45)` (Fuel)
- `--cat-7`: `oklch(0.63 0.12 15)` (Health)
- `--cat-8`: `oklch(0.55 0.08 200)` (Education)
- `--cat-9`: `oklch(0.68 0.12 60)` (Eating Out)
- `--cat-10`: `oklch(0.60 0.11 330)` (Clothing)
- `--cat-11`: `oklch(0.55 0.06 110)` (Home)
- `--cat-12`: `oklch(0.70 0.10 0)` (Family & Gifts)
- `--cat-13`: `oklch(0.45 0.07 172)` (Savings)
- `--cat-14`: `oklch(0.60 0.02 250)` (Other)

---

### 1.2 Typography

Loaded in `<head>` via Google Fonts:

```html
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Arabic:wght@400;500;600;700&family=Inter:wght@400;500;600;700&display=swap" />
```

- **Font Families**:
  - English / Default (`--font-sans`): `"Inter", "IBM Plex Sans Arabic", ui-sans-serif, system-ui, sans-serif`
  - Arabic (`--font-arabic`): `"IBM Plex Sans Arabic", "Inter", ui-sans-serif, system-ui, sans-serif`
  - Activated globally via: `html[lang="ar"] body { font-family: var(--font-arabic); }`
- **Heading Typography Rules**:
  - English: `letter-spacing: -0.015em;`
  - Arabic: `letter-spacing: 0;` (`html[lang="ar"] h1, h2, h3 { letter-spacing: 0; }`)
- **Monetary / Tabular Numbers Utility (`@utility money`)**:
  - Definition:

    ```css
    @utility money {
      font-family: "Inter", ui-sans-serif, system-ui, sans-serif;
      font-variant-numeric: tabular-nums;
    }
    ```

  - **Critical Rule**: All numbers, prices, dates, and currency combinations MUST be wrapped in `dir="ltr"` and carry the `money` class so that Lebanese numerals never reverse or misalign when rendered inside an Arabic RTL page.

---

### 1.3 Elevation, Shadows & Border Radii

- **Border Radii**:
  - Base token: `--radius: 1.25rem` (20px)
  - Default cards: `rounded-[1.25rem]` or `rounded-[1.5rem]` (24px)
  - Modals & Dialogs: `rounded-3xl` (28px)
  - Buttons, Filters, Search inputs, Rate badges: `rounded-full` (9999px)
  - Form inputs / select triggers: `rounded-xl` (16px)
  - Category icon containers: `rounded-xl` (sm: 8px) or `rounded-2xl` (md/lg: 16px/20px)
- **Shadows**:
  - `--shadow-soft`: `0 1px 2px oklch(0.3 0.02 200 / 0.04), 0 8px 24px -12px oklch(0.3 0.03 200 / 0.12)`
  - `--shadow-lift`: `0 2px 4px oklch(0.3 0.02 200 / 0.05), 0 18px 40px -16px oklch(0.3 0.04 190 / 0.22)`
- **Surface Utilities**:

  ```css
  @utility card-surface {
    background-color: var(--card);
    border: 1px solid var(--border);
    border-radius: calc(var(--radius) + 4px); /* ~24px */
    box-shadow: var(--shadow-soft);
  }

  @utility lift {
    transition: transform 200ms ease, box-shadow 200ms ease;
    &:hover {
      transform: translateY(-2px);
      box-shadow: var(--shadow-lift);
    }
  }
  ```

---

### 1.4 Icons & Visual Assets

- **Icon Library**: `lucide-react`
- **Default Icon Stroke Width**: `1.8` across navigation, buttons, and badges.
- **Category Icon Tint System**: Background tint is computed dynamically using CSS Color Module 4 `color-mix`: `style={{ backgroundColor: color-mix(in oklab, ${c.color} 16%, transparent), color: c.color }}`

---

## 2. Application Layout & Responsiveness

### 2.1 Bilingual Bidirectional Layout (LTR / RTL)

- State controlled in `src/i18n/app-context.tsx`.
- Root document attribute updates dynamically: `<html lang="ar" dir="rtl">` or `<html lang="en" dir="ltr">`.
- CSS layout uses logical CSS properties (`start`, `end`, `ps-*`, `pe-*`, `ms-*`, `me-*`) so alignment inverts seamlessly between English and Arabic.

### 2.2 Shell Architecture (`src/components/app/shell.tsx`)

1. **Desktop Viewport (`lg:` ≥ 1024px)**:
   - **Sidebar**: Fixed on leading edge (`fixed inset-y-0 start-0 z-30 w-64 bg-sidebar border-e p-4`).
     - Brand logo at top.
     - Large "+ Add expense" CTA button (`h-12 rounded-full text-base shadow-soft bg-primary`).
     - Vertical navigation stack with 8 destinations.
     - Tagline at bottom in `text-xs text-muted-foreground`.
   - **Main Content Area**: Offset by `lg:ps-64`.
   - **Top Sticky Header**: `sticky top-0 z-20 backdrop-blur bg-background/85 border-b px-6 py-3`.
     - Live LBP/USD Exchange Rate Pill: `rounded-full bg-gold-soft px-3 py-1.5 text-xs font-semibold text-accent-foreground`.
     - Language switch button (`EN` / `ع` toggle).
     - Light/Dark theme toggle (`Sun` / `Moon`).
     - Active family member avatar dropdown (`R` / `L`).
   - **Floating AI Advisor Action**: Fixed button in bottom trailing corner (`fixed bottom-8 end-8 z-30 rounded-full bg-hero px-4 py-3 text-sm font-semibold shadow-lift`).
2. **Mobile Viewport (< 1024px)**:
   - Desktop sidebar is hidden (`hidden lg:flex`).
   - Header includes compact Logo icon.
   - **Bottom Navigation Bar**: `fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 items-end border-t bg-card/95 backdrop-blur px-2 pt-2 pb-[max(env(safe-area-inset-bottom),0.5rem)]`.
     - Slots: [Home] [Expenses] [Floating Elevated "+" Action] [Goals] [More Dropdown].
     - **Center CTA Button**: `-mt-7 grid size-16 place-items-center rounded-full bg-primary text-primary-foreground shadow-lift ring-4 ring-background active:scale-95`.
   - Floating AI button shifts up: `bottom-24 end-4`.

---

## 3. Component Inventory

### 3.1 Custom App Components (`src/components/app/bits.tsx`)

#### `CategoryIcon`

- **Props**: `id: string`, `size?: "sm" | "md" | "lg"`, `className?: string`
- **Dimensions**:
  - `sm`: `size-8 rounded-xl` (icon: `size-4`)
  - `md`: `size-11 rounded-2xl` (icon: `size-5`)
  - `lg`: `size-14 rounded-2xl` (icon: `size-6`)
- **Styling**: `inline-grid place-items-center` with `16%` alpha background tint of category color.

#### `CategoryChip`

- **Props**: `id: string`
- **Styling**: Pill badge with a colored dot and category text: `rounded-full px-2.5 py-1 text-xs font-medium` with `14%` alpha background and `75%` text blend.

#### `DualAmount`

- **Props**: `usd: number`, `lbp: number`, `align?: "start" | "end"`, `size?: "md" | "lg"`, `muted?: boolean`
- **Structure**: Stacked currency output.
  - Primary: `$###.##` in bold tabular numerals.
  - Secondary: `###,### L.L.` in muted tabular numerals.
  - Handles voided state with `line-through` and `opacity-60`.

#### `CountUp`

- **Props**: `value: number`, `format: (n: number) => string`
- **Engine**: Framer Motion `animate(0, value, { duration: 1.1, ease: [0.22, 1, 0.36, 1] })`.
- Respects `prefers-reduced-motion` automatically.

#### `MonthSwitcher`

- **Props**: `value: string` (YYYY-MM), `onChange: (m: string) => void`, `max: string`
- **Structure**: Compact rounded-full capsule with ghost chevron buttons and localized month name in center.
- RTL-aware: Chevrons invert automatically based on direction.

#### `Page` & `PageHeader`

- **Structure**: Animated container with `initial={{ opacity: 0, y: 10 }}` and responsive padding: `mx-auto w-full max-w-7xl px-4 pb-32 pt-6 sm:px-6 lg:px-10 lg:pb-16 lg:pt-8`.

#### `EmptyState` & `ErrorState`

- **EmptyState**: Centered layout with golden blur ambient spotlight (`bg-gold-soft blur-xl`), primary icon bubble, heading, body copy, and action button.
- **ErrorState**: Coral themed alert card (`bg-coral-soft text-coral`) with retry button.

---

### 3.2 Add / Edit Expense Dialog (`src/components/app/add-expense.tsx`)

- **Trigger**: Global state `addOpen` from `useApp()`, or explicit `editing: Expense`.
- **Voice-First Input**:
  - Circular pulsating mic button: `size-14 rounded-full bg-primary text-primary-foreground`.
  - Real-time speech recognition hook (`webkitSpeechRecognition` / `SpeechRecognition` targeting `ar-LB` or `en-US`).
  - Fallback simulation for unsupported browsers.
  - Natural language parser (`src/lib/voice-parse.ts`): Extracts number, Arabic number words (e.g. *مليونين*, *مية*), currency ($ vs LBP), and category keywords (e.g. *بنزين*, *سوبرماركت*).
  - Animated preview banner displaying recognized data with a "Use this" button.
- **Form Inputs**:
  - Dual-currency amount input with `$ / L.L.` toggle tabs.
  - Live dynamic conversion banner showing equivalent value at the confirmed rate.
  - Exchange rate override field.
  - Category select with visual icons.
  - Date picker (capped at today).
  - Note input field.
  - Recorded-by parent selector (toggles between Rami and Lina).

---

## 4. Page-by-Page Documentation

### 4.1 Dashboard (`src/routes/index.tsx`)

- **Route**: `/` (supports optional query `?month=YYYY-MM`).
- **Sections**:
  1. **Top Header**: Title + MonthSwitcher component.
  2. **Hero Spend Card** (`lg:col-span-2`, `bg-hero`, `text-primary-foreground`):
     - Ambient blurred golden radial gradient in top corner.
     - Big spend metric formatted with `CountUp` ($5,420 / L.L. equivalent).
     - Linear progress bar against monthly budget ($3,200) with gold fill.
     - Percentage pill badge comparing to previous month with direction arrow.
  3. **3 Stat Cards** (`lg:col-span-1` vertical stack):
     - Biggest Category (Icon + Name + Amount).
     - Daily Average (USD & LBP).
     - Remaining Budget (or Over-budget alert in Coral).
  4. **Spending by Category Card** (`lg:col-span-1`):
     - Recharts donut chart (`PieChart` with `innerRadius={52} outerRadius={80}`).
     - Top 5 categories legend with color dots and USD values.
  5. **Spending Over Time Card** (`lg:col-span-2`):
     - Recharts 6-month historical area chart (`AreaChart` with primary gradient stroke/fill).
     - Direction-aware XAxis (`reversed={lang === "ar"}`).
  6. **Recent Expenses Card** (`lg:col-span-2`):
     - Last 6 transactions with category icons, note, date, and `DualAmount`.
     - "See all" link redirecting to `/expenses`.
  7. **Masroufna AI Insight Card** (`lg:col-span-1`):
     - Soft gold container (`bg-gold-soft/60`).
     - AI Sparkles icon and proactive advice on biggest category / surplus.
     - "Ask about this" button pointing to `/ask`.

---

### 4.2 Expenses Ledger (`src/routes/expenses.tsx`)

- **Route**: `/expenses` (supports query params: `q`, `cat`, `month`, `member`, `status`).
- **Sections**:
  1. **Interactive Filter Toolbar**:
     - Live search input with leading search icon.
     - Category dropdown filter.
     - Month selector dropdown.
     - Member selector dropdown (All, Rami, Lina).
     - Status selector (Paid, Voided).
  2. **Summary Row**:
     - Filtered results counter (`X results`).
     - Total spent in filtered view (`DualAmount`).
  3. **Desktop Data Table (`md:table`)**:
     - Columns: Date, Note, Category Chip, USD/LBP DualAmount, Exchange Rate Used, Recorded By, Status Badge, Actions.
     - Row hover highlight: `hover:bg-muted/40`.
     - Voided row state: `line-through` note and muted text.
  4. **Mobile Card List (`md:hidden`)**:
     - Clean stacked list items with CategoryIcon, Note, Date, Member, DualAmount, and 3-dot dropdown menu.
  5. **Actions Dropdown Menu**:
     - Edit: Opens `ExpenseDialog` pre-filled.
     - Void: Opens `AlertDialog` confirmation with Destructive action.

---

### 4.3 Outlined App Routes (Placeholders Ready for Implementation)

All structured identically with `<Page>`, `<PageHeader>`, and contextual `<EmptyState>`:

- `/ask` — Ask Masroufna (AI Financial Advisor)
- `/goals` — Household Savings Goals
- `/debts` — Debt & Loan Tracking (owed / owe)
- `/receipts` — Receipt Scanner & Archive
- `/reports` — Reports & Financial Analytics
- `/settings` — Household, Currency & Category Settings

---

## 5. Technical Implementation & Data Flow

### 5.1 Technology Stack

- **Framework**: React 19, TanStack Start v1 (Vite 8, Nitro Edge).
- **Routing**: `@tanstack/react-router` (file-based routing under `src/routes/`).
- **Server State**: `@tanstack/react-query` v5.
- **Component Library**: Radix UI primitives + Tailwind CSS v4.
- **Charts**: `recharts` v2.
- **Animations**: `framer-motion` v15.
- **Icons**: `lucide-react`.
- **Notifications**: `sonner`.

### 5.2 Key Data Interfaces (`src/data/types.ts`)

```ts
export type Currency = "USD" | "LBP";
export type MemberId = "p1" | "p2";
export type ExpenseStatus = "paid" | "voided";

export interface Expense {
  id: string;
  date: string;           // yyyy-mm-dd
  categoryId: string;
  note: string;
  usd: number;
  lbp: number;
  rate: number;           // e.g. 89500 or 90000
  originalCurrency: Currency;
  recordedBy: MemberId;   // "p1" (Rami) | "p2" (Lina)
  status: ExpenseStatus;  // "paid" | "voided"
  receiptId?: string;
}
```

### 5.3 Lebanese Currency Engine (`src/lib/money.ts`)

- Default Exchange Rate: `90,000 LBP / 1 USD`.
- Dual storage: Every financial entry records both USD and LBP along with the exact exchange rate confirmed at entry time.
- Helper functions:
  - `formatUsd(n)` -> `$1,250` or `$12.50`
  - `formatLbp(n, lang)` -> `١١٢،٥٠٠ ل.ل.` (Arabic) or `112,500 L.L.` (English)
  - `formatRate(r, lang)` -> `1$ = ٩٠,٠٠٠ ل.ل.` (Arabic) or `1$ = 90,000 L.L.` (English)

---

## 6. Design Guidelines for Future Features

To preserve the visual identity and UX harmony when building out remaining screens:

1. **Strictly Use Semantic Tokens**:
   - Never write arbitrary hex values (`#fff`, `#000`) or raw Tailwind color scales (`bg-slate-900`, `text-emerald-500`).
   - Use `bg-background`, `text-foreground`, `bg-card`, `bg-primary`, `bg-gold-soft`, `bg-coral-soft`, etc.
2. **Tabular Numerals for Currency**:
   - Always wrap monetary displays in `<span dir="ltr" className="money font-semibold">`.
3. **Card Consistency**:
   - Use `<Card>` or `className="card-surface p-5 sm:p-6"` with `rounded-[1.25rem]`.
   - Add the `lift` class for clickable or interactive summary cards.
4. **Bilingual RTL / LTR Compliance**:
   - Use logical properties: `ms-auto`, `me-2`, `ps-4`, `pe-4`, `text-start`, `text-end`.
   - Never hardcode `ml-*`, `mr-*`, `pl-*`, `pr-*`, `left-*`, or `right-*`.
5. **Animation Standards**:
   - Page transitions: 300ms fade-and-slide via `<Page>`.
   - Action buttons: `active:scale-95 transition-transform`.
   - Interactive hover states: 200ms ease.
