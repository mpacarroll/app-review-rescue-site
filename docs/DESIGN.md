# Design: App Review Rescue

This file is public, like everything in this repository.

Source: `style.css`, which is the only stylesheet, and the pages as built.

## Look

Navy on a pale page, with a dark version that follows the visitor's system setting. Plain, quiet and quick to read. There are no photographs, no icons beside text and no movement.

## Color

Colors are variables at the top of `style.css`. Use the variable, never a new color in a rule, and set both versions.

| Variable | Light | Dark | For |
| --- | --- | --- | --- |
| `--bg` | `#f4f5f7` | `#11151d` | page |
| `--surface` | `#ffffff` | `#1a2030` | header, cards, fields |
| `--ink` | `#18202f` | `#e9ecf1` | text, links, focus ring |
| `--muted` | `#485164` | `#b9c0cc` | secondary text |
| `--line` | `#858c99` | `#6f7889` | borders |
| `--silver` | `#c9ced6` | `#3a4356` | trim only, never text or a control's border |
| `--accent` | `#1b2a4a` | `#c9d3e6` | buttons, header rule |
| `--accent-ink` | `#ffffff` | `#11151d` | text on a button |
| `--code-bg` | `#eceef2` | `#242b3b` | code and sample replies |
| `--error` | `#9b1c1c` | `#ffb4b4` | form errors, always with words |

Measured on these values, text is at least 6.8 to 1 against every background in both versions, and the line color is at least 3.1 to 1. Keep text at 4.5 or more and control borders at 3 or more.

## Type

The visitor's own system font, so nothing is downloaded. Body text is 1.0625rem with a line height of 1.6. The h1 grows with the screen from 1.9 to 2.8rem, h2 is 1.5rem, and small print is 0.95rem, never smaller for a sentence someone has to read.

## Layout

- One centered column, 60rem at most, with 16px at each side. Guides use `.prose`, 44rem.
- Cards and fields sit in a grid that drops to one column by itself. The one width rule is at 40rem, where the top buttons go full width.
- No page scrolls sideways at 390px. A wide table scrolls inside its own `.table-wrap`.
- One filled button for the main action in a row, and `.button-quiet` for the other.
- The price, the terms link and the refund rules stay next to the buy button.

## Accessibility

- Every page has one h1, one `main`, a skip link as the first Tab stop, and `lang="en"`.
- Every focusable control keeps the 3px outline. Never remove it without a replacement.
- Buttons and fields are at least 44px tall.
- The decoder's label and hint are tied to its box, and focus moves to the answer's heading when it appears.
- Color is never the only sign of anything.
- The page reads without JavaScript. Only the free tool needs it, and the decoder page says so and links the guides instead.

`node .claude/skills/verify/check.js` checks the headings, the skip link, sideways scrolling and the journey at both widths. The rest is checked by eye and by keyboard.

## Words

Plain American English, short sentences, no em dashes, no exclamation points. Say what happens next and what it costs. Link text names the page it opens.
