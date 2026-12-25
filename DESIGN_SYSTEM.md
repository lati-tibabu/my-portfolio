# Design system

Taken from the public website as it is built today. The personal app (`/personal`, `/notes`) uses the same system in its own colours. (`DESIGN.md` is an older reference for a different look.)

## Principles

1. **Editorial.** A serif headline leads; a small mono label above it says where you are.
2. **Flat.** Hairlines and surface steps separate things. No shadows, gradients or decoration.
3. **One solid panel.** A page gets a single dark block, for its key numbers.
4. **Ink is the accent.** Primary actions and current items use near-black in light mode and light gray in dark mode.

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
| Page | `#fafafa` | `#fafafa` | `#161616` |
| Card | `#ffffff` | `#ffffff` | `#1d1d1d` |
| Line | `#e8e8e8` | `#dedede` | `#383838` |
| Text | `#171717` | `#171717` | `#f5f5f5` |
| Muted text | `#636363` | `#595959` | `#b5b5b5` |
| Primary action | `#171717` | `#171717` | `#e8e8e8` |
| Solid panel | `#171717` | `#171717` | `#080808` |

The personal workspace uses neutral grays for overview cards, charts, and status controls. Status labels and icons distinguish states.
