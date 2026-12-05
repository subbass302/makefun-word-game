// Lexifall rules: pure game logic with no DOM access, so the same code drives
// the browser game, the screenshot autopilot and the Node test suite.
//
// The loop: tap letter tiles to build a word before the round timer runs out.
// Longer words and rare letters score more; consecutive words build a streak
// multiplier (up to x5); starting a word with the last letter of the previous
// one chains it for a growing bonus (up to +100%); 6+ letter words add time;
// golden tiles double a word; using every tile earns a full-rack bonus.
// Reach the round target to advance; leftover time becomes bonus points.
import { WORDS } from './words.js';

export const LETTER_VALUES = { A: 1, B: 3, C: 3, D: 2, E: 1, F: 4, G: 2, H: 4, I: 1, J: 8, K: 5, L: 1, M: 3, N: 1, O: 1, P: 3, Q: 10, R: 1, S: 1, T: 1, U: 1, V: 4, W: 4, X: 8, Y: 4, Z: 10 };
const BAG_COUNTS = { A: 9, B: 2, C: 2, D: 4, E: 12, F: 2, G: 3, H: 2, I: 9, J: 1, K: 1, L: 4, M: 2, N: 6, O: 8, P: 2, Q: 1, R: 6, S: 4, T: 6, U: 4, V: 2, W: 2, X: 1, Y: 2, Z: 1 };
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const VOWEL_SET = { A: 1, E: 1, I: 1, O: 1, U: 1 };
const VOWEL_BAG = [['E', 40], ['A', 65], ['I', 85], ['O', 95], ['U', 100]];

const BAG_TABLE = [];
{
  let acc = 0;
  for (let i = 0; i < 26; i++) { acc += BAG_COUNTS[LETTERS[i]]; BAG_TABLE.push([LETTERS[i], acc]); }
}
const BAG_TOTAL = BAG_TABLE[BAG_TABLE.length - 1][1];

function idx(ch) { return ch.charCodeAt(0) - 65; }

// Dictionary plus per-word metadata (letter counts, base score) grouped by
// length, so rack analysis stays fast enough to run on every deal and refill.
export const DICT = new Set();
const META_BY_LEN = {};
for (const w of WORDS) {
  const W = w.toUpperCase();
  DICT.add(W);
  const counts = {};
  let base = 0;
  for (const c of W) { counts[c] = (counts[c] || 0) + 1; base += LETTER_VALUES[c]; }
  const pairs = Object.keys(counts).map((k) => [idx(k), counts[k]]);
  (META_BY_LEN[W.length] = META_BY_LEN[W.length] || []).push({ w: W, len: W.length, base, pairs });
}
export function isWord(w) { return DICT.has(String(w).toUpperCase()); }

/* ---------- deterministic RNG (mulberry32, state kept in the game state) ---------- */
function nextRandom(state) {
  state.rngState = (state.rngState + 0x6D2B79F5) >>> 0;
  let t = state.rngState;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
function randInt(state, n) { return Math.floor(nextRandom(state) * n); }

function drawLetter(state) {
  const r = nextRandom(state) * BAG_TOTAL;
  for (const [ch, cum] of BAG_TABLE) { if (r < cum) return ch; }
  return 'E';
}
function drawVowel(state) {
  const r = nextRandom(state) * 100;
  for (const [ch, cum] of VOWEL_BAG) { if (r < cum) return ch; }
  return 'E';
}
function drawConsonant(state) { let c; do { c = drawLetter(state); } while (VOWEL_SET[c]); return c; }
function targetVowels(size) { return size >= 10 ? 4 : 3; }

// Nudge a rack toward a healthy vowel count so words stay buildable.
function repairVowels(state, letters, mutable) {
  const size = letters.length, target = targetVowels(size);
  const countV = () => letters.reduce((n, c) => n + (VOWEL_SET[c] ? 1 : 0), 0);
  let guard = 0;
  while (countV() < target && guard++ < 60) {
    const cands = [];
    for (let i = 0; i < size; i++) if (!VOWEL_SET[letters[i]] && (!mutable || mutable[i])) cands.push(i);
    if (!cands.length) break;
    letters[cands[randInt(state, cands.length)]] = drawVowel(state);
  }
  guard = 0;
  while (countV() > target && guard++ < 60) {
    const cands = [];
    for (let i = 0; i < size; i++) if (VOWEL_SET[letters[i]] && (!mutable || mutable[i])) cands.push(i);
    if (!cands.length) break;
    letters[cands[randInt(state, cands.length)]] = drawConsonant(state);
  }
  return letters;
}

/* ---------- rack analysis: which words can these letters build? ---------- */
function rackCounts(letters) {
  const counts = new Array(26).fill(0);
  for (const c of letters) counts[idx(c)]++;
  return counts;
}
function formable(meta, counts) {
  for (const [i, n] of meta.pairs) { if (counts[i] < n) return false; }
  return true;
}
export function maxFormableLen(letters, minLen, usedSet) {
  const counts = rackCounts(letters);
  const maxL = Math.min(letters.length, 10);
  for (let len = maxL; len >= minLen; len--) {
    for (const m of META_BY_LEN[len] || []) {
      if (usedSet && usedSet.has(m.w)) continue;
      if (formable(m, counts)) return len;
    }
  }
  return 0;
}
// The best word a rack can build: longest first, then highest letter score,
// preferring a chain word (starting with chainLetter) when it is nearly as long.
export function bestWord(letters, minLen, usedSet, chainLetter) {
  const counts = rackCounts(letters);
  const maxL = Math.min(letters.length, 10);
  let bestAny = null, bestChain = null;
  for (let len = maxL; len >= minLen; len--) {
    for (const m of META_BY_LEN[len] || []) {
      if (usedSet && usedSet.has(m.w)) continue;
      if (!formable(m, counts)) continue;
      if (!bestAny || (len === bestAny.len && m.base > bestAny.base)) bestAny = m;
      if (chainLetter && m.w[0] === chainLetter && (!bestChain || (len === bestChain.len && m.base > bestChain.base))) bestChain = m;
    }
  }
  if (bestChain && bestAny && bestChain.len >= bestAny.len - 1) return bestChain;
  return bestAny;
}

// Deal a rack that is guaranteed playable (at least one legal word), and
// usually rich (a 5+ letter word on the table). Retries weighted draws, then
// falls back to seeding the rack from a dictionary word.
export function dealRackLetters(state, size, minLen, usedSet) {
  // v2: about a third of deals seed the rack from a long dictionary word so a
  // 9-10 letter play (and the full-rack bonus) is actually on the table. The
  // seeded letters are immutable; only filler tiles get vowel repair, so the
  // long word survives the shuffle.
  if (nextRandom(state) < 0.35) {
    for (const L of [size, size - 1, size - 2]) {
      if (L < 6 || L > size) continue;
      const list = META_BY_LEN[L] || [];
      if (!list.length) continue;
      const m = list[randInt(state, list.length)];
      if (usedSet && usedSet.has(m.w)) continue;
      const letters = m.w.split('');
      const mutable = letters.map(() => false);
      while (letters.length < size) { letters.push(drawLetter(state)); mutable.push(true); }
      repairVowels(state, letters, mutable);
      for (let i = letters.length - 1; i > 0; i--) { const j = randInt(state, i + 1); const t = letters[i]; letters[i] = letters[j]; letters[j] = t; }
      if (maxFormableLen(letters, minLen, usedSet) >= 5) return letters;
      break;
    }
  }
  let best = null, bestMax = -1;
  for (let attempt = 0; attempt < 40; attempt++) {
    const letters = [];
    for (let i = 0; i < size; i++) letters.push(drawLetter(state));
    repairVowels(state, letters, null);
    const ml = maxFormableLen(letters, minLen, usedSet);
    if (ml >= 5) return letters;
    if (ml >= minLen && ml > bestMax) { best = letters; bestMax = ml; }
    if (attempt === 19 && best) return best;
  }
  if (best) return best;
  for (const L of [6, 5, 7, 4, 8, 9, 10, 3]) {
    if (L < minLen || L > size) continue;
    const list = META_BY_LEN[L] || [];
    if (!list.length) continue;
    for (let t = 0; t < 12; t++) {
      const m = list[randInt(state, list.length)];
      if (usedSet && usedSet.has(m.w)) continue;
      const letters = m.w.split('');
      const mutable = letters.map(() => false);
      while (letters.length < size) { letters.push(drawLetter(state)); mutable.push(true); }
      repairVowels(state, letters, mutable);
      return letters;
    }
  }
  const fallback = [];
  for (let k = 0; k < size; k++) fallback.push(drawLetter(state));
  return fallback;
}

function makeTiles(state, letters, goldenChance, hasGolden) {
  let goldenIdx = -1;
  if (goldenChance > 0 && !hasGolden) {
    for (let i = 0; i < letters.length; i++) {
      if (nextRandom(state) < goldenChance) { goldenIdx = i; break; }
    }
  }
  return letters.map((ch, i) => ({ id: state.nextTileId++, letter: ch, golden: i === goldenIdx }));
}

/* ---------- round shape and scoring ---------- */
export function roundConfig(n) {
  const tiles = n === 1 ? 7 : (n <= 3 ? 8 : (n <= 5 ? 9 : 10));
  const timeMs = n === 1 ? 60000 : n === 2 ? 55000 : (n <= 4 ? 50000 : (n <= 6 ? 45000 : 40000));
  // v2 recalibration (2026-12-05 autopilot simulation, 40 runs per player
  // model): long-word seeding lifts a strong player's scoring rate by roughly
  // a third, so targets scale x1.3 and the late climb steepens a touch. A
  // short-word player's pace is unchanged, keeping early rounds welcoming.
  const targets = [130, 230, 360, 520, 700, 910];
  const target = n <= 6 ? targets[n - 1] : Math.round(910 * Math.pow(1.21, n - 6) / 10) * 10;
  const minLen = n <= 3 ? 3 : 4;
  const goldenChance = n < 3 ? 0 : 0.08;
  return { tiles, timeMs, target, minLen, goldenChance, shuffles: 2 };
}
export function lengthMult(len) { return len <= 3 ? 1 : len === 4 ? 1.5 : len === 5 ? 2 : len === 6 ? 3 : len === 7 ? 4 : 5; }
export function streakMult(streak) { return 1 + Math.min(4, Math.floor(Math.max(0, streak - 1) / 2)); }
export function chainMult(chain) { return 1 + 0.25 * Math.min(4, Math.max(0, chain)); }
export function wordBase(word) { let s = 0; for (const c of word) s += LETTER_VALUES[c] || 0; return s; }
export function scoreBreakdown(word, streakAfter, chainAfter, golden, fullRack) {
  const base = wordBase(word);
  const lm = lengthMult(word.length);
  const sm = streakMult(streakAfter);
  const cm = chainMult(chainAfter);
  const gm = golden ? 2 : 1;
  const points = Math.round(base * lm * sm * cm * gm) + (fullRack ? 150 : 0);
  let timeBonusMs = word.length >= 8 ? 3000 : word.length >= 6 ? 2000 : 0;
  if (fullRack) timeBonusMs = Math.max(timeBonusMs, 3000);
  return { base, lengthMult: lm, streakMult: sm, chainMult: cm, goldenMult: gm, fullRack: !!fullRack, points, timeBonusMs };
}

/* ---------- game state and transitions ---------- */
export function createGame(seed) {
  return {
    phase: 'title', paused: false,
    rngState: (seed >>> 0) || 1,
    round: 1, score: 0, roundScore: 0, target: 0,
    timeLeftMs: 0, roundTimeMs: 0,
    rack: [], rackSize: 0, nextTileId: 1,
    selection: [],
    streak: 0, bestStreak: 0, chain: 0, lastWordEnd: null,
    usedWords: new Set(), wordsFound: [], longestWord: '',
    shufflesLeft: 0, minLen: 3, goldenChance: 0,
    roundsCleared: 0, lastRound: null, roundWords: 0, roundBestWord: '',
  };
}
export function startRound(state, n) {
  const cfg = roundConfig(n);
  state.round = n;
  state.target = cfg.target;
  state.roundTimeMs = cfg.timeMs;
  state.timeLeftMs = cfg.timeMs;
  state.rackSize = cfg.tiles;
  state.minLen = cfg.minLen;
  state.goldenChance = cfg.goldenChance;
  state.shufflesLeft = cfg.shuffles;
  state.roundScore = 0;
  state.usedWords = new Set();
  state.selection = [];
  state.chain = 0;
  state.lastWordEnd = null;
  state.roundWords = 0;
  state.roundBestWord = '';
  state.rack = makeTiles(state, dealRackLetters(state, cfg.tiles, cfg.minLen, state.usedWords), cfg.goldenChance, false);
  state.phase = 'playing';
  state.paused = false;
  return state;
}
export function startGame(state) {
  state.score = 0; state.streak = 0; state.bestStreak = 0;
  state.chain = 0; state.lastWordEnd = null;
  state.wordsFound = []; state.longestWord = '';
  state.roundsCleared = 0; state.lastRound = null;
  return startRound(state, 1);
}
export function nextRound(state) {
  if (state.phase !== 'roundComplete') return state;
  return startRound(state, state.round + 1);
}
export function quitToTitle(state) { state.phase = 'title'; state.paused = false; return state; }
export function pause(state) { if (state.phase === 'playing') state.paused = true; return state; }
export function resume(state) { state.paused = false; return state; }

function tileById(state, id) { return state.rack.find((t) => t.id === id) || null; }
export function toggleTile(state, id) {
  if (state.phase !== 'playing' || state.paused) return state;
  const i = state.selection.indexOf(id);
  if (i >= 0) state.selection.splice(i, 1);
  else if (tileById(state, id)) state.selection.push(id);
  return state;
}
export function typeLetter(state, ch) {
  if (state.phase !== 'playing' || state.paused) return false;
  ch = String(ch).toUpperCase();
  const t = state.rack.find((x) => x.letter === ch && state.selection.indexOf(x.id) === -1);
  if (!t) return false;
  state.selection.push(t.id);
  return true;
}
export function backspace(state) {
  if (state.phase !== 'playing' || state.paused) return state;
  state.selection.pop();
  return state;
}
export function clearSelection(state) {
  if (state.phase !== 'playing' || state.paused) return state;
  state.selection = [];
  return state;
}
export function currentWord(state) {
  return state.selection.map((id) => { const t = tileById(state, id); return t ? t.letter : ''; }).join('');
}
// What the current selection would score, and why it cannot be played yet.
export function selectionInfo(state) {
  const word = currentWord(state);
  const golden = state.selection.some((id) => { const t = tileById(state, id); return t && t.golden; });
  const fullRack = word.length > 0 && word.length === state.rack.length;
  const chained = !!(state.lastWordEnd && word.length > 0 && word[0] === state.lastWordEnd);
  const chainAfter = chained ? state.chain + 1 : 0;
  let reason = null, valid = false;
  if (word.length === 0) reason = 'empty';
  else if (word.length < state.minLen) reason = 'short';
  else if (!DICT.has(word)) reason = 'unknown';
  else if (state.usedWords.has(word)) reason = 'used';
  else valid = true;
  const preview = valid ? scoreBreakdown(word, state.streak + 1, chainAfter, golden, fullRack) : null;
  return { word, valid, reason, golden, fullRack, chained, chainAfter, preview };
}

// Replace the played tiles, keeping the rack playable: repair the new tiles
// first, and only redeal the whole rack when no repair works.
function refill(state, removedIds) {
  const remaining = state.rack.filter((t) => removedIds.indexOf(t.id) === -1);
  const count = removedIds.length;
  const remLetters = remaining.map((t) => t.letter);
  const hasGolden = remaining.some((t) => t.golden);
  const combined = remLetters.slice();
  for (let i = 0; i < count; i++) combined.push(drawLetter(state));
  const mutable = combined.map((_, j) => j >= remLetters.length);
  repairVowels(state, combined, mutable);
  const playable = (letters) => maxFormableLen(letters, state.minLen, state.usedWords) >= state.minLen;
  if (!playable(combined)) {
    let fixed = false;
    for (let t = 0; t < 40 && !fixed; t++) {
      combined[remLetters.length + randInt(state, count)] = drawLetter(state);
      repairVowels(state, combined, mutable);
      if (playable(combined)) fixed = true;
    }
    if (!fixed) {
      const freshTiles = makeTiles(state, dealRackLetters(state, state.rackSize, state.minLen, state.usedWords), state.goldenChance, false);
      return { tiles: freshTiles, reshuffled: true, newTileIds: freshTiles.map((x) => x.id) };
    }
  }
  const newTiles = makeTiles(state, combined.slice(remLetters.length), state.goldenChance, hasGolden);
  return { tiles: remaining.concat(newTiles), reshuffled: false, newTileIds: newTiles.map((x) => x.id) };
}

function completeRound(state, events) {
  state.phase = 'roundComplete';
  const timeBonusPoints = Math.ceil(state.timeLeftMs / 1000) * 5;
  state.score += timeBonusPoints;
  const ratio = state.roundTimeMs ? state.timeLeftMs / state.roundTimeMs : 0;
  const stars = ratio >= 0.35 ? 3 : ratio >= 0.15 ? 2 : 1;
  state.roundsCleared++;
  state.lastRound = {
    round: state.round, stars, timeBonusPoints,
    roundScore: state.roundScore, target: state.target,
    words: state.roundWords, bestWord: state.roundBestWord, timeLeftMs: state.timeLeftMs,
  };
  events.push({ type: 'roundComplete', stars, timeBonusPoints });
}

// Play the current selection. Returns events describing what happened so the
// UI can animate it; the state is already updated.
export function submit(state) {
  if (state.phase !== 'playing' || state.paused) return [];
  const info = selectionInfo(state);
  const word = info.word;
  if (!word) return [{ type: 'noop' }];
  if (!info.valid) {
    if (info.reason === 'unknown') {
      state.streak = 0; state.chain = 0; state.lastWordEnd = null;
    }
    return [{ type: 'rejected', reason: info.reason, word, minLen: state.minLen }];
  }
  state.streak += 1;
  if (state.streak > state.bestStreak) state.bestStreak = state.streak;
  state.chain = info.chained ? state.chain + 1 : 0;
  const bd = scoreBreakdown(word, state.streak, state.chain, info.golden, info.fullRack);
  state.roundScore += bd.points;
  state.score += bd.points;
  state.usedWords.add(word);
  state.wordsFound.push({ word, points: bd.points, round: state.round });
  state.roundWords++;
  if (word.length > state.roundBestWord.length) state.roundBestWord = word;
  if (word.length > state.longestWord.length) state.longestWord = word;
  state.lastWordEnd = word[word.length - 1];
  const removedIds = state.selection.slice();
  state.selection = [];
  if (bd.timeBonusMs > 0) {
    state.timeLeftMs = Math.min(state.timeLeftMs + bd.timeBonusMs, state.roundTimeMs + 5000);
  }
  const rf = refill(state, removedIds);
  state.rack = rf.tiles;
  const events = [{
    type: 'accepted', word, points: bd.points, breakdown: bd,
    removedIds, newTileIds: rf.newTileIds, reshuffled: rf.reshuffled,
    timeBonusMs: bd.timeBonusMs, chained: info.chained, chain: state.chain,
    streak: state.streak, golden: info.golden, fullRack: info.fullRack,
  }];
  if (state.roundScore >= state.target) completeRound(state, events);
  return events;
}

export function shuffle(state) {
  if (state.phase !== 'playing' || state.paused) return [];
  if (state.shufflesLeft <= 0) return [{ type: 'shuffleDenied' }];
  state.shufflesLeft--;
  state.selection = [];
  state.rack = makeTiles(state, dealRackLetters(state, state.rackSize, state.minLen, state.usedWords), state.goldenChance, false);
  return [{ type: 'shuffled', newTileIds: state.rack.map((t) => t.id) }];
}

// A hint costs 3 seconds and points at the best word on the rack.
export function hint(state) {
  if (state.phase !== 'playing' || state.paused) return [];
  if (state.timeLeftMs <= 3000) return [{ type: 'hintDenied' }];
  const letters = state.rack.map((t) => t.letter);
  const best = bestWord(letters, state.minLen, state.usedWords, state.lastWordEnd);
  if (!best) return [{ type: 'hintNone' }];
  state.timeLeftMs -= 3000;
  const usedIds = {}, tileIds = [];
  for (const ch of best.w) {
    let pick = null;
    for (const t of state.rack) {
      if (t.letter === ch && !usedIds[t.id]) { if (t.golden) { pick = t; break; } if (!pick) pick = t; }
    }
    usedIds[pick.id] = true;
    tileIds.push(pick.id);
  }
  return [{ type: 'hint', word: best.w, tileIds }];
}

export function tick(state, dtMs) {
  if (state.phase !== 'playing' || state.paused) return [];
  state.timeLeftMs -= dtMs;
  if (state.timeLeftMs <= 0) {
    state.timeLeftMs = 0;
    state.phase = 'gameOver';
    return [{ type: 'timeUp' }];
  }
  return [];
}
