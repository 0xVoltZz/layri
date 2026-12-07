# Design tokens and the RTL checklist

Use the language, direction, fonts, and tokens the audience and brand need. These snippets use the bundled Tailwind starter. Apply the direction and accessibility patterns to the project's own stack. Treat the starter's palette, fonts and application layouts as examples: preserve an existing site's design or use the direction chosen for a new build.

## Tokens (Tailwind v4)

Tokens live in `packages/ui/src/theme.css` inside `@theme`, so each one is also a utility
(`--color-paper` → `bg-paper`, `--radius-card` → `rounded-card`, `--font-display` → `font-display`).
Use the client's identity when it exists (logo, colours, fonts from their files or site). This
set comes from a real-estate client with a charcoal-and-brass identity. Reuse its token structure
when useful, and choose colors, typography and geometry from the actual brief. Do not adopt this
palette by default for unrelated sites.

```css
@theme {
  /* surfaces */
  --color-paper: #ecedea;        /* page ground on desktop; #f4f4f1 works on phones */
  --color-sheet: #ffffff;        /* cards */
  --color-tint: #f5f5f2;         /* quiet fills, inputs, chips */
  /* ink; muted keeps 4.5:1 on paper */
  --color-ink: #22201e;
  --color-muted: #5e5b56;
  --color-faint: #a3a09a;
  --color-line: #dfdfda;
  --color-control-line: #76736e; /* visible field boundaries */
  /* action */
  --color-primary: #22201e;
  --color-primary-hover: #3a3633;
  --color-on-primary: #ffffff;
  /* one accent family */
  --color-accent: #7a5b2e;       /* text and icons on light */
  --color-accent-soft: #f3ecdf;
  /* status only, never decoration */
  --color-ok: #2e7d57;   --color-ok-bg: #e3f1e9;
  --color-warn: #7a5512; --color-warn-bg: #f7ebd3;
  --color-bad: #b03a2e;  --color-bad-bg: #f6e0dc;
  --color-info: #1f4e79; --color-info-bg: #e3ecf5;
  --radius-card: 14px;
  --radius-control: 10px;
  --font-sans: 'IBM Plex Sans Arabic', system-ui, sans-serif;
  --font-display: 'Alexandria', 'IBM Plex Sans Arabic', system-ui, sans-serif;
}

@layer base {
  body { background: var(--color-paper); color: var(--color-ink); font-family: var(--font-sans); line-height: 1.7; }
}

@utility num {
  direction: ltr;
  unicode-bidi: isolate;
  font-variant-numeric: tabular-nums;
}
```

- This starter pairs Alexandria headings with IBM Plex Sans Arabic text.
  Retain established project fonts or choose a licensed pair suited to the new direction, with
  complete Arabic glyph coverage where needed. Verify the chosen loading strategy (see `web.md`).
- Use `tabular-nums` (or the `num` utility) wherever numbers line up: tables, amounts, KPIs.
- In a multi-party app, give each party one accent family (blue
  `#1f4e79`/`#e8eef5`, green `#2e7d57`/`#e6f2ec`, terracotta `#9c4a2b`/`#f6eae4`) by redefining
  `--color-accent*` under `[data-party='…']`; keep the company's own accent for the public site
  and the back office.
- A dark header (`bg-ink`), light company pill, and wider tables are one back-office treatment from this starter, not requirements for other projects. Choose header and navigation treatments from the site's direction.
- For a requested WhatsApp simulation, the starter uses `#efeae2` for the chat background, white bubbles, and a `#075e54` header
  so readers recognize the message as it would arrive on WhatsApp.
- Components use token utilities only (`bg-sheet text-ink border-line`); no raw hex in components.

## Direction with Tailwind v4

An Arabic page uses `<html lang="ar" dir="rtl">`. Use logical utilities to handle direction without manual mirroring:

| Use | Not | Means |
| --- | --- | --- |
| `ms-*` / `me-*` | `ml-*` / `mr-*` | margin-inline-start / end |
| `ps-*` / `pe-*` | `pl-*` / `pr-*` | padding-inline-start / end |
| `start-*` / `end-*` | `left-*` / `right-*` | inset-inline-start / end |
| `text-start` / `text-end` | `text-left` / `text-right` | |
| `border-s` / `border-e` | `border-l` / `border-r` | |
| `rounded-s-*` / `rounded-e-*` | `rounded-l-*` / `rounded-r-*` | |
| `ms-auto` | `ml-auto` | push to the end of a flex row (left in RTL) |
| `gap-*` | `space-x-*` | spacing in rows |

- Arrows and chevrons that mean "next" or "back" flip: `rtl:-scale-x-100` on the icon. Icons that
  don't mean direction (search, plus, check) stay as they are.
- `rtl:` and `ltr:` variants exist for the rare case a logical utility can't express.
- Transforms (`translate-x-*`) are physical. Mirror directional motion with `rtl:` when its meaning changes in RTL. Pointer tracking and other physical movement should still follow the actual pointer or object.

## RTL and CSS checklist

Check each affected screen before finishing. Expand the checks to other consumers when changing a
shared component or global direction rules. Use the relevant checks below for the current change.

| Check | Symptom | Fix |
| --- | --- | --- |
| Percent signs and numbers inside Arabic text | `2%` shows as `%2`; phone numbers and ranges flip | Wrap them: `<span className="num">2%</span>`. Build helpers `pct(r)`, `money(n)` that return the wrapped number plus «ر.س» |
| Descendant selectors on generic tags | A KPI value rendered tiny because `.kpi span` also hit the nested number span | Style with utilities on the element itself; in CSS use child selectors (`.kpi > span`) |
| Class names shared by a component and a layout region | A «شارك على الواتساب» button stretched to panel size because it had the panel's class | Utilities avoid this; for custom classes, namespace them and search before reusing a name |
| Entry animations | Every chat message re-animated on each render and looked faded | Animate only items added since the last paint (track the count shown) |
| `position: sticky` not sticking | The bottom nav scrolled away | An ancestor had `overflow-hidden`; use `overflow-clip`, which makes no scroll container |
| `display: inline-block` on table cells | Table columns collapsed after a number class reached a `td` | The `num` utility sets no `display`; never add `inline-block` to a class that can land on a cell |
| Dates without a year | «حتى 10 نوفمبر» on a licence expiry was ambiguous | Show the year on anything that expires or is legal. `toLocaleDateString('ar-SA-u-ca-gregory-nu-latn', …)` gives Gregorian dates with Latin digits; Hijri only if the client asks |
| Mixed Arabic and Latin acronyms in print | «الـCRM» came out garbled in the PDF | Reword so the Latin word stands alone («نظام CRM»), or wrap it in `<span dir="ltr">` |
| Numbered boxes | Absolutely positioned step numbers sat on top of the text | Pad the side the number sits on (`ps-*` when the number is at `start-*`) |
| Buttons in modals | Two button rows («حفظ PDF» above «إغلاق») | One action row: the modal takes extra buttons and puts them beside «إغلاق» |
| Print | The whole app printed, not the document | `print:hidden` on everything except the sheet; the demo mark stays visible in print |
| Phone layout | A side panel squeezed the app at 390px | Below `lg`, side panels become full-screen overlays with a floating button and an unread count |
| Contrast | Grey hints or fields blend into the page | Check text and placeholders at ≥ 4.5:1 on their actual ground. Give meaningful control boundaries a separate token with ≥ 3:1 contrast; decorative dividers may stay subtle. |
| Inputs | Phone/code direction or mobile keyboard is wrong | Keep Latin-digit values and Latin-alphabet codes LTR; use a numeric keyboard for digit-only codes and a text keyboard when letters are allowed. Use `autoComplete="one-time-code"` for OTPs. Follow [OTP and code inputs](code-inputs.md) for segmented codes. |
| Long words | E-mails and URLs overflowed cards | Use `wrap-anywhere` on the text and `min-w-0` on shrinking flex/grid children; keep controls from shrinking. Test a maximum-length value without spaces at 320px. |
| Reset looked broken | «ابدأ من جديد» reseeded the server but the page kept old data | Reset/refetch the affected queries. Keep confirmed reset success separate from refresh failure; refresh reads must never repeat the reset POST. For a lost reset response, review current data before explicitly resetting again. |
| Form fields | The field or its error had no clear accessible relationship | Give each field an `id`, `name` and visible label. Associate help/errors, mark invalid values, and announce submission errors once. Choose numeric, decimal or telephone input modes from the actual data. |
| Modals under cards | A `fixed` overlay painted under page cards and was clipped | An animated (transformed) ancestor traps `fixed` children; render modals and drawers with `createPortal(…, document.body)` |
| Typing in a dialog | Focus jumped back to the first field after each character | The focus trap's effect depended on `onClose`, a new function every render; keep the handler in a ref and depend on `[open]` only |
| Active menu item | «الرئيسية» stayed lit on every child page | Pick the item with the longest matching path prefix, not every item whose prefix matches |
| `num` on table cells or dates | Columns misaligned, Arabic dates reordered | Put `num` on a `<span>` inside the cell, and only on Latin-digit values; never on Arabic date text |
| Clickable rows | Table rows and cards opened only with the mouse | Use a real link for navigation or a button for an action inside the card or table cell, with visible focus. Preserve table semantics and avoid nested controls. Adding `tabIndex` and key handlers alone does not give an element the correct role or native link behavior. |

## Copy

- Write one idea per line with plain verbs and a brief, warm tone: «أهلاً محمد، حسابك جاهز».
- Buttons name the action: «فعّل حسابي», «احجز زيارة», «أضف المهمة».
- Make the next step clear where the flow needs one; choose a link, button, inline instruction,
  or card according to the page's purpose and hierarchy.
- Error messages say what to do: «هذا العميل مسجّل باسمك مسبقاً.» Avoid bare codes such as "Error 409".
- Write messages in the voice of a person from the company; avoid system jargon.
- Never put an unverified legal or regulatory claim in the UI.

## Layout habits

These examples suit task-oriented applications. Use them where they fit the workflow.
Give marketing sites, portfolios and other designs their own information hierarchy; avoid
carrying over this starter's navigation and cards by default.

- Design for mobile first for field users (brokers, suppliers, customers, students). Start with
  desktop for back-office screens and keep them usable at 390px.
- For an app with frequent switching between a few destinations, a short phone tab bar can work; a task-grouped side menu may suit its desktop layout. Choose navigation from the actual workflow and space available.
- The starter's `bg-sheet rounded-card border border-line` treatment is an example for grouped content. Use cards only where grouping helps; lists, tables, open sections, or editorial layouts may fit better. Make the primary action clear within each task.
- Give empty lists a next step («لا توجد مهام بعد. أضف أول مهمة.»). Avoid a bare "no data" message.
