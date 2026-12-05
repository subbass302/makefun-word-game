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

- Endless round ladder: 7→10 tiles, targets 130→910 then +21% per round, clocks
  60s→40s, minimum word length 3→4, golden tiles from Round 3.
- 8,006-word embedded dictionary of common English words (3–10 letters,
  frequency-ranked), so almost any word a player tries is judged fairly —
  including the everyday words players reach for first (quiz, penguin,
  basketball, strawberry, xylophone) and 84 ten-letter words.
- Racks are guaranteed playable: every deal and refill is checked against the
  dictionary, repaired with vowel balancing, and biased toward racks holding a
  5+ letter word. About a third of fresh deals are seeded from a long
  dictionary word, so 9–10 letter plays and the full-rack bonus are genuinely
  on the table (full-rack chance ~35% per deal at every rack size, measured
  over 1,500 deals per size). No dead racks, no dead ends.
- A persistent chain bar above the rack always shows the next chain letter and
  its bonus percent; Round 1 teaches the loop in three steps (spell a word →
  press PLAY → chain from the last letter) right on the play screen.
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
- `game/src/words.js` — the 8,006-word dictionary.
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

- **Logic (Node):** 119,619 assertions, 0 failures — dictionary integrity (8,006
  words, 84 ten-letter, everyday-word spot checks, misspelling rejects), scoring
  formula and every multiplier table, v2 round targets, deal guarantees across
  1,500 seeded deals per rack size (always playable, always a 5+ letter word,
  full-rack chance >25% at every size), a real 10-letter full-rack play scored
  in autopilot games, determinism (identical deal sequences and autopilot runs
  per seed), and a 60-seed fuzz run asserting rack playability and state
  invariants after every move.
- **Difficulty calibration:** two autopilot player models (best-word and
  human-like) × 40 runs each, before and after the v2 changes. Long-word
  seeding lifts a strong player's scoring rate by roughly a third, so round
  targets scale ×1.3 (130→910, then +21% per round): after recalibration the
  strong player's median time-to-target matches v1 round by round (e.g. Round 8:
  18.2s in both), while a short-word player's early rounds stay welcoming.
- **Browser (headless Chrome via CDP):** full flow at 1280×480 — title → play,
  the three-step Round 1 guide (spell → PLAY → chain +25%), tile-click word
  building, chain bar showing +50% after a chained word, hint flash, shuffle,
  pause/resume, keyboard typing + Enter submit, round completion; the play
  screenshot scene verified in-page as a 10-letter full-rack moment
  (STRAWBERRY, +1,275 with chain ×1.25 and golden ×2); zero console errors;
  zero non-localhost requests.
- **Mobile (390×844, touch emulation):** no horizontal overflow, chain bar and
  guide visible, zero console errors.
- **Gate checks:** 4 screenshots, JPEG 1280×480, largest 89,141 bytes (cap
  262,144); dossier text 144,617 bytes (cap 163,840); two `main.ts` runs
  produce byte-identical output trees.
