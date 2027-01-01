---
"@vitavision/ui": patch
---

The dark theme is a soft neutral grey instead of near-black. The light theme does not change.

| Token | Old | New |
|---|---|---|
| `--ground` | `#0b0d0f` | `#16191d` |
| `--surface` | `#14171a` | `#1e2226` |
| `--raised` | `#1b1f23` | `#25292e` |
| `--overlay` | `#1f242a` | `#2a2f35` |
| `--line` | `#23282d` | `#2c3338` |
| `--line-strong` | `#666e74` | `#757d84` |
| `--fg-muted` | `#8b949b` | `#9aa3aa` |
| `--fg-subtle` | `#838d94` | `#949ea5` |

The quiet text and the borders are lighter to match, so text stays at least 4.5:1 and control borders at least 3:1 on every surface. `--canvas`, behind images, stays near-black. In dark, badges, callouts and the `danger` button have an opaque fill (their tint on `--surface`, through the new `--tint-base`), so their text stays readable in a dialog or popover. Charts and 3D scenes read these tokens and follow without an update.

To keep the old look, set the old values under `.dark` after importing `styles.css`. An app that copies a dark value by hand, such as a `theme-color` meta tag or a splash background, should take the new one.
