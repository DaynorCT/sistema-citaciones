# Citaciones admin design system

Source: `src/app/globals.css`. This is a read-only mirror of the admin UI, not a new theme.

## Colors

All values below are from `src/app/globals.css` (`:root`).

| Token | Value | Role |
| --- | --- | --- |
| `--primary` | `#0544a5` | Actions and focus |
| `--primary-dark` | `#043b7a` | Primary hover |
| `--primary-soft` | `#e4ebf6` | Soft primary surface |
| `--primary-tint` | `#d4e2f2` | Selected accents |
| `--ink` | `#172a3a` | Body text |
| `--text-strong` | `#111827` | Strong text |
| `--muted` | `#5a6b7a` | Secondary text |
| `--placeholder` | `#7a8894` | Placeholder only |
| `--background` | `#f3f5f7` | Page background |
| `--surface` | `#ffffff` | Dialog and input surface |
| `--field-muted` | `#edf1f4` | Disabled fields |
| `--line` | `#e3e7eb` | Borders |
| `--success` | `#237a57` | Positive status |
| `--success-soft` | `#e4f1eb` | Success surface |
| `--on-success` | `#ffffff` | Text on success |
| `--warning` | `#e86f00` | Warning accent |
| `--warning-dark` | `#c45c00` | Warning hover |
| `--warning-soft` | `#fef0e6` | Warning surface |
| `--on-warning` | `#7a4a00` | Text on warning-soft |
| `--error` | `#dc2626` | Error accent |
| `--error-dark` | `#b91c1c` | Error hover |
| `--error-soft` | `#fde8e8` | Error surface |
| `--on-error` | `#ffffff` | Text on error |
| `--neutral-soft` | `#e8ecef` | Neutral surface |
| `--on-primary` | `#ffffff` | Text on primary |

The dialog backdrop uses `rgba(14, 27, 42, 0.45)` (`src/app/globals.css`, `.dialog-backdrop`).

## Typography

`src/app/globals.css`: `--font-sans`: `ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif`. Body and controls use 14px; field labels use 13px/600; hints use 12px; the dialog heading uses 17px.

## Spacing, corners and depth

`src/app/globals.css`: `--space-xs` 4px, `--space-sm` 8px, `--space-md` 12px, `--space-lg` 16px, `--space-xl` 24px. Radius tokens: `--radius-sm` 6px, `--radius-md` 8px, `--radius-lg` 10px, `--radius-pill` 28px. `--card-shadow`: `0 4px 12px rgba(14, 27, 42, 0.06)`.

## Components

- Dashboard cards (`src/app/globals.css`, `.card`, `.card-head`): surface, 16px padding, radius-lg and card shadow. Card headings use 17px/600; secondary text uses muted.
- Dashboard indicators (`src/app/globals.css`, `.kpi`, `.kpi-label`, `.kpi-value`): labels use 12px/600 in muted, values use 30px/700 with a 1.15 line height. The indicator icon uses primary.
- Dialog (`src/app/globals.css`, `.dialog`): surface, 24px padding, radius-lg, card shadow, scroll on vertical overflow. Template editor maximum width is 760px.
- Fields (`src/app/globals.css`, `.field`): label above the control, 4px gap, 38px minimum control height and radius-sm. Controls are full width.
- Buttons (`src/app/globals.css`, `.btn`): 14px/600 and radius-sm. Primary uses primary/on-primary; secondary uses surface/primary and a line border. Keep actions right-aligned in dialogs.
- Focus (`src/app/globals.css`, `:focus-visible`): 2px primary outline with a 2px offset.
- Responsive grid (`src/app/globals.css`, `.dialog-form-grid`): two equal columns with 12px gap; stack at or below 520px.
