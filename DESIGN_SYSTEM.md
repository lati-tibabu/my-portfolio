# Design system

Taken from the public website as it is built today. The personal app (`/personal`, `/notes`) uses the same system in its own colours. (`DESIGN.md` is an older reference for a different look.)

## Principles

1. **Editorial.** A serif headline leads; a small mono label above it says where you are.
2. **Flat.** Hairlines and surface steps separate things. No shadows, gradients or decoration.
3. **One solid panel.** A page gets a single dark block, for its key numbers.
4. **Ink is the accent.** One strong colour marks the primary action and the current item: near-black on the website, teal in the personal app.

## Type

| Role | Font | Size | Details |
|---|---|---|---|
| Page title | DM Serif Display 400 | 36–60px | line height 1.05, tracking −0.045em |
| Card or section title | DM Serif Display 400 | 20–28px | tracking −0.03em |
| Kicker | JetBrains Mono 400 | 10–11px | uppercase, tracking 0.14em, e.g. `01 / Overview` |
| Figures | JetBrains Mono 300 on cards, Plus Jakarta Sans 300 in the solid panel | 36–56px | |
| Text | Plus Jakarta Sans 400–500 | 13–15px | line height 1.6–1.75 |

DM Serif Display has one weight. Never set it bold.

## Shape and space

- Cards: 20px radius, 1px border, 24–28px padding, 16px gaps.
- Buttons and inputs: 8px radius. Filters and small actions: pills. Tags: 4px.
- Hover: the border takes the accent colour, and cards that are links lift by up to 4px.

## Colour

| Role | Website | Personal, light | Personal, dark |
|---|---|---|---|
| Page | `#fafafa` | `#fbfcfb` | `#151a1a` |
| Card | `#ffffff` | `#ffffff` | `#1a2020` |
| Line | `#e8e8e8` | `#e3e9e7` | `#2c3534` |
| Text | `#171717` | `#2a2f31` | `#e6ebea` |
| Muted text | `#636363` | `#636b6e` | `#a5b0ae` |
| Accent | `#171717` | `#3f7a73` | `#74b0a8` |
| Solid panel | `#171717` | `#2d5f59` | `#254f4a` |

Personal also has three pastels for overview cards: mint `#e1fdf9`, lime `#f5fed0`, peach `#ffece2` (dark values are in `app/personal/workspace.css`).
