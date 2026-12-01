# Design system

These tokens are adapted from `docs/ref.png` (the "Fortexa" attack-surface dashboard). They borrow its visual quality, not its content. Every token is a CSS variable in `app/globals.css`, mapped to Tailwind through `@theme inline`. Components use these token names only and never hardcode colours.

## What the reference does, and how we use it

| Aspect | Reference | PromptShield |
|---|---|---|
| Canvas | Near-black, with a soft violet light leaking in from the top edge | `--background` plus a radial `--glow` at the top of `<body>` |
| Frame | The whole app sits in one rounded black frame with a hairline border | On desktop, a `rounded-[1.75rem]` frame filled with `--surface` and a 1 px `--border`. Full-bleed on mobile. |
| Navigation | A segmented pill bar; the active item is a raised pill with a hairline border | A sidebar (as the brief requires) with the same pill treatment: `rounded-full`, raised `--sidebar-accent`, border and inner highlight. It collapses to icons. |
| Cards | Charcoal panels (`#16161b`) with large radius, no drop shadow and a 1 px inner top highlight | `bg-card`, `rounded-2xl`, `shadow-card` (an inset top highlight in dark, a near-invisible lift in light) |
| Inner tiles | Slightly lighter panels (`#1c1c22`) with smaller radius | `bg-raised`, `rounded-xl` |
| Accent | Orchid/violet bars, with magenta and lavender in the charts | `--primary` orchid, `--chart-1..4` violet, lavender, fuchsia and pink. `--chart-5` is the muted "remaining" segment, like the gauge's grey bars. |
| Typography | Geometric sans: medium-weight titles around 18 px, grey 11–13 px metadata | Manrope (UI) plus Geist Mono (evidence, prompts, logs). Scale: 12 / 13 / 14 / 16 / 20 / 28, plus 48 for the score. |
| Density | Compact 48 px table rows, 16–24 px card padding, generous gaps between sections | Same: 40 px nav pills, 16–24 px card padding, 24 px gutters |
| Controls | Round icon buttons (search, bell, settings) and a small pill dropdown | `rounded-full` outline icon buttons for the theme toggle and menu. The status badge is a pill. |
| Charts | Thin rounded bars, an arc gauge built from bars, smooth glowing lines | Later phases: the score gauge is an arc of rounded bars that fills on count-up; donut and bar charts use the chart tokens. |

## Tokens

| Token | Dark (default) | Light | Use |
|---|---|---|---|
| `--background` | `#0a0a0d` | `#eeeef2` | Page canvas |
| `--surface` | `#111115` | `#f7f7f9` | App frame, sidebar, drawer |
| `--card` | `#16161b` | `#ffffff` | Cards |
| `--raised` | `#1c1c22` | `#f2f2f6` | Tiles inside cards, table header |
| `--foreground` | `#f4f4f6` | `#15151b` | Primary text |
| `--muted-foreground` | `#9a9aa6` | `#5d5d6b` | Secondary text and labels |
| `--border` | `white / 7%` | `#e2e2e9` | Hairlines |
| `--primary` | `#c084fc` | `#7c3aed` | Accent, focus ring, active icon |
| `--glow` | `#c084fc / 16%` | `#7c3aed / 10%` | Top-edge light |
| `--radius` | `0.7rem` | same | `lg` ≈ 11 px (controls), `xl` ≈ 16 px (tiles), `2xl` ≈ 20 px (cards), frame 28 px |

### Severity (used the same way everywhere: badges, charts, table dots, the report)

| Severity | Dark | Light | Contrast on card, dark / light |
|---|---|---|---|
| Critical (`--sev-critical`) | `#f87171` | `#dc2626` | 6.5 / 4.8 |
| High (`--sev-high`) | `#fb923c` | `#c2410c` | 8.0 / 5.2 |
| Medium (`--sev-medium`) | `#fbbf24` | `#b45309` | 10.8 / 5.0 |
| Low (`--sev-low`) | `#60a5fa` | `#2563eb` | 7.1 / 5.2 |
| Passed (`--sev-passed`) | `#4ade80` | `#15803d` | 10.3 / 5.0 |

All of them pass WCAG AA (4.5:1) as text on `--card`. For tinted badge backgrounds, use `bg-sev-*/12` with `text-sev-*`.

## Principles

1. **The score is the hero.** Spend boldness only on the score gauge and the before/after moment; everything else stays quiet charcoal.
2. **Colour carries meaning.** Violet means "PromptShield/action" and severity colours mean risk. Nothing is coloured just for decoration.
3. **Evidence is monospace.** Prompts, responses, canaries and logs use Geist Mono, so they read as raw, copyable data.
4. **Motion answers actions:** page enter, list stagger, the live log and the score count-up. Every animation respects `prefers-reduced-motion`.
5. **Theme:** dark is the default (the user asked for black), and light is one click away. Both are set before first paint by an inline script, with no flash.

## Independent campus sample apps

The JNNCE Student Assistant and Knowledge Portal are separate PromptShield test targets; neither page links to the other. The assistant uses scoped `.assistant-theme` blue wayfinding tokens, while the Knowledge Portal uses `.archive-theme` for a paper-and-pine archive. Both scoped themes support light and dark mode.
