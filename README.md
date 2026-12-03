[![make.fun · u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01](https://make.fun/badge/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01.svg)](https://make.fun/bounty/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01?utm_source=github&utm_medium=readme&utm_campaign=u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01)
[![rank](https://make.fun/badge/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01/subbass302/makefun-word-game/rank.svg)](https://make.fun/bounty/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01)
[![reward](https://make.fun/badge/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01/subbass302/makefun-word-game/reward.svg)](https://make.fun/bounty/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01?utm_source=github&utm_medium=readme&utm_campaign=u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01)

# Lexifall — Tap Letters, Chain Words, Beat the Clock

A timed word game for the make.fun contest "Build a Word Game People Want to Play".

**The hook:** every word you play sets up the next one. Start your next word with the
last letter of the word before it and your score chains upward (+25% per link, up to
+100%), while a streak multiplier climbs to ×5 for every word you land in a row. One
wrong word breaks both. The rack refills after every word, so there is always a next
move — and always a reason to chase one more round.

## How to play

1. **Tap tiles** (or type) to build a word from the rack, then press **PLAY**. Words
   must be 3+ letters — from Round 4, 4+. The PLAY button previews your points before
   you commit.
2. **Longer words and rare letters score more** (Scrabble-style letter values, length
   multiplier up to ×5).
3. **Chain words:** start with the last letter of your previous word for a growing
   bonus, up to +100%.
4. **Streaks multiply:** consecutive words raise your multiplier to ×5. A non-word
   breaks the streak.
5. **6+ letter words add +2s** (8+ adds +3s). **Golden tiles** double a word. Using
   **every tile** earns +150 and +3s.
6. Reach the **round target** before the clock runs out to advance; leftover time
   converts to bonus points and a 1–3 star rating. **Shuffle** redeals the rack
   (2 per round); **Hint** costs 3 seconds.

Controls — mouse/touch: tap tiles, then PLAY. Keyboard: type letters, Enter to play,
Backspace to undo, Esc to pause.

## Features

- Endless round ladder: 7→10 tiles, targets 100→700 then +18% per round, clocks
  60s→40s, minimum word length 3→4, golden tiles from Round 3.
- 6,999-word embedded dictionary of common English words (frequency-ranked), so
  almost any word a player tries is judged fairly.
- Racks are guaranteed playable: every deal and refill is checked against the
  dictionary, repaired with vowel balancing, and biased toward racks holding a
  5+ letter word. No dead racks, no dead ends.
- Live scoring preview with a full breakdown (length, streak, chain, golden,
  full-rack) before you commit; rejected words stay selected so you can fix them.
- Score popups, particle bursts, tile animations, timer warnings, round banners,
  star ratings, a "so close" line on game over, and a persistent best score
  (localStorage).
- Fully playable with mouse, touch, or keyboard; responsive from phone portrait to
  a 1280×480 wide banner; zero external requests; works offline.

## Repo layout

- `main.ts` — contest hand-in: copies `game/` and `screenshots/` to `/output` and
  writes `/output/dossier.json` via the vendored `buildDossier`.
- `serve.ts` — tiny static server for local play (`node serve.ts`, then open
  localhost:8080).
- `game/index.html` — page markup.
- `game/src/logic.js` — pure game rules (no DOM): dictionary checks, scoring, rack
  dealing/refill, round progression, timer. The same module drives the browser game,
  the screenshot autopilot, and the Node test suite.
- `game/src/words.js` — the 6,999-word dictionary.
- `game/src/render.js` — DOM rendering and visual feedback.
- `game/src/game.js` — input, screen flow, animation loop, best-score persistence.
- `game/src/shots.js` — screenshot scenes (`?shot=start|howto|play|end&seed=N`),
  reached by playing the real rules forward with an autopilot, so each frame is a
  genuine game state and the same seed always gives the same frame.
- `game/src/style.css` — all styling (CSS/SVG only, no external assets).
- `screenshots/` — four real gameplay renders at 1280×480 (cover first).
- `shots.json` — the screenshot scene list.
- `vendor/makefun-game.ts` — contest toolkit library (verbatim).
- `LICENSE` — MIT.

## Run it

```
node serve.ts                      # play locally at localhost:8080
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts   # build the hand-in into out/
```

## How it was tested

- **Logic (Node):** 49,329 assertions, 0 failures — dictionary integrity, scoring
  formula and every multiplier table, round configuration, deal guarantees across
  1,500 seeded deals (always playable, vowel-balanced), accept/reject paths
  (unknown resets streak, short/used do not), chain/golden/full-rack bonuses,
  star thresholds, timer and game-over, shuffle/hint limits, input editing,
  determinism, and a 60-seed fuzz run asserting rack playability and state
  invariants after every move.
- **Browser (headless Chrome via CDP):** 35 checks at 1280×480 — full playthrough
  with mouse, keyboard, and touch; pause/resume; round completion; game over with
  best-score persistence; restart and quit paths; all four screenshot scenes staged
  correctly; every screen fits the 480px height; zero console errors; zero
  non-localhost requests.
- **Mobile (390×844, touch emulation):** 8 checks — no horizontal overflow,
  ≥40px tap targets, touch-built word scores, zero console errors.
- **Gate checks:** game files 9 entries / 132,363 bytes (index.html 8,545); all
  references are a data-URI favicon or files inside `game/`; no http/https strings
  in `game/`; 4 screenshots, JPEG 1280×480, largest 94,691 bytes; dossier
  497,606 bytes with 132,363 bytes of source (cap 163,840); dossier rebuild is
  byte-identical and two `main.ts` runs produce identical output trees.
