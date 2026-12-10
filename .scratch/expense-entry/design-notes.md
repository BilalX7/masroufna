# Expense entry design notes

## Approved prototype result

Use layout A, with the amount first. Show one amount and a USD/LBP selector for each Expense. For LBP, keep the editable Payment Rate and the USD equivalent by the amount field. Put Category, Payer, Payment Date, and optional Billing Months below them, followed by one **Save expense** action.

All three trial layouts fit the 360 px Arabic viewport. Layout A is the design input for implementation, with the later decision to use a single currency per Expense. Use a USD grocery purchase and an LBP EDL Bill to verify the form in both languages.

Lead the monthly dashboard with the combined USD total. Show the original USD and LBP totals as a breakdown.

## Brand asset and sampled colors

Use the supplied [Masroufna logo](../../assets/brand/masroufna-logo.png). The original is a 1254 × 1254 PNG. Keep the bilingual logo intact for sign-in and brand placements with room to read the wordmark.

| Sample | Hex | Proposed role |
| --- | --- | --- |
| Deep green background | `#011F18` | Body text and dark brand areas |
| Forest green glow | `#033F2D` | Primary buttons and active navigation |
| Green arc | `#57BD81` | Decorative accents and chart fills |
| Mint arc highlight | `#89DFA4` | Selected backgrounds with dark green text |
| Wallet cream | `#F4EADA` | Secondary surfaces |
| Paper ivory | `#FDF8ED` | Main light background |

Forest green on paper ivory has an 11.31:1 contrast ratio. Forest green on mint has a 7.51:1 ratio. The green arc on ivory has a 2.20:1 ratio, so use it as a decorative accent or pair it with a dark label.

## Proposed v1 design system

Use shadcn/ui and Tailwind CSS with React and Vite. Give shared colors semantic CSS variables so the dashboard and expense form use the same visual rules. Start with buttons, labeled inputs, currency and category selection, cards, and the Void confirmation dialog.

Support Arabic RTL and English LTR from the first screen. Use direction-aware spacing and navigation, and keep each currency amount and its code together when the layout mirrors.

Use warm minimalism with Swiss-style alignment. Use light ivory surfaces for everyday screens and a dark green sign-in landing screen with the full logo, English/Arabic language switch, and a sign-in button. Keep a consistent grid for amounts, dates, and labels in both directions.

## Typography

Use **IBM Plex Sans** for English and **IBM Plex Sans Arabic** for Arabic. Use Regular (400) for body text, Semibold (600) for labels and buttons, and Bold (700) for page titles and monthly totals. Give Arabic enough line height for comfortable reading. Check the LBP amount and its USD equivalent at phone width with the fonts loaded, including how digits align and how currency codes sit next to amounts in RTL.

Self-host the webfont weights used in v1 and bundle their Open Font License. [IBM Plex typefaces and license](https://www.ibm.com/design/language/typography/typeface/) · [Official font files](https://github.com/IBM/plex)

[shadcn/ui Vite setup](https://ui.shadcn.com/docs/installation/vite) · [Theming](https://ui.shadcn.com/docs/theming) · [RTL](https://ui.shadcn.com/docs/rtl)
