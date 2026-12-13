# Task: v9 fit fix (slice only) - edit ONLY fix_slice.css

## Bans (strict, ABEN rule)
- Read ONLY `fix_slice.css` (and nothing else). Do NOT open the main HTML, other mockups, images, or any other project file.
- No browser, no headless runs, no screenshots, no re-reads, no repeated self-checks. Edit ONCE, then stop with a reply of at most 5 lines.
- Edit ONLY between `/*==== BEGIN EDIT css_ed_fix ====*/` and `/*==== END EDIT css_ed_fix ====*/`. Everything above is READONLY context. Do not touch marker lines.
- Comments must be ASCII only. No Notion, no posting.

## Problem
In the "trade tracks expanded" state the page is 913px tall but must fit 390x844 with no scroll (the bottom hand area is cut off). Need to remove at least 75px (target total <= 838px).
Current measured heights (px) in that state and required targets:
- `#row-top` 77 -> 60 (its min-height rule ~61px must be overridden)
- `#bid-cards .rc` (4 cards) 93 -> 66 (also check `#bid-board` ~193 -> ~166, `#bid-cards` rows, tactic slots `.tac-slot` 42 -> 36, `.tac-up` 34 -> 30)
- `#tactic-board` 47 -> 40
- `#seat-bottom` 82 -> 66 (seat-hd 22 -> 18 allowed by padding/line-height, `.towers` 32 -> 28)
- `#control` 137 -> 126 (reduce padding/gap only; `#player-hand` stays 77 high and its cards stay 55.5x74)
- `#tech-board` stays 132; `#mid-row`/`#trade-board` stay 174.
`#col-left`/`#col-right` heights follow `#center` + `#seat-bottom`; shrinking those is enough.

## Scope selector (mandatory for all battle-ring/control size overrides)
Prefix every such rule with:
`#app #view-game:has(#mid-row.tracks #trade-board:not(.collapsed))`
so that other states are unchanged. Use `!important` where the slice's existing rules use it.

## Also (global, not scoped)
Research final-tier bonus text `.f6 b` renders 8.6px and `.f6 small` renders 5.4px. Raise both to 9px minimum under `#tech-board` (e.g. `#tech-board .f6 b,#tech-board .f6 small{font-size:9px!important}`), keeping the cell from overflowing (use `white-space:nowrap;line-height:1` if needed).

## Hard constraints
- Never reduce any existing font-size; min visible text 9px for anything you add or change.
- No `transform:scale()`, no `:root`, no backdrop-filter, no new text content, no changes to elements' order or JS.
- Do not change the card PNG hand (`#player-hand .ed-hand-card` 55.5x74) or `#trade-board`/`#tech-board` heights.
- Tactics stay under the research bid board; do not hide any element, only tighten size/padding/gap/min-height.
- Names/ids/classes: use only those visible in the slice.