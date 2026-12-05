// Screenshot scenes behind ?shot=start|howto|play|end&seed=N. Each scene is
// reached by playing the real rules forward with a simple autopilot (always
// the best chain-aware word on the rack), so a frame is what a short game
// really looks like, and the same seed always gives the same frame.
import * as L from './logic.js';

function selectBest(state) {
  const bw = L.bestWord(state.rack.map((t) => t.letter), state.minLen, state.usedWords, state.lastWordEnd);
  if (!bw) return false;
  const used = {};
  state.selection = [];
  for (const ch of bw.w) {
    const t = state.rack.find((x) => x.letter === ch && !used[x.id]);
    if (!t) return false;
    used[t.id] = 1;
    state.selection.push(t.id);
  }
  return true;
}

// Play one autopilot move: submit the best word, then let thinkMs pass.
function move(state, thinkMs) {
  if (state.phase === 'roundComplete') { L.nextRound(state); return true; }
  if (state.phase !== 'playing') return false;
  if (!selectBest(state)) return false;
  L.submit(state);
  L.tick(state, thinkMs);
  return true;
}

// A human-like move: the first common word the rack can build (the dictionary
// is frequency-ordered), preferring 5-7 letters. Used for the end scene so
// the round fills with everyday words the way a real run does.
function humanWord(state) {
  const counts = {};
  for (const t of state.rack) counts[t.letter] = (counts[t.letter] || 0) + 1;
  const formable = (word) => {
    const need = {};
    for (const c of word) { need[c] = (need[c] || 0) + 1; if (need[c] > (counts[c] || 0)) return false; }
    return true;
  };
  let fallback = null;
  for (const w of L.DICT) {
    if (w.length < state.minLen || state.usedWords.has(w)) continue;
    if (!formable(w)) continue;
    if (w.length >= 5 && w.length <= 7) return w;
    if (!fallback) fallback = w;
  }
  return fallback;
}
function humanMove(state, thinkMs) {
  if (state.phase === 'roundComplete') { L.nextRound(state); return true; }
  if (state.phase !== 'playing') return false;
  const w = humanWord(state);
  if (!w) return false;
  const used = {};
  state.selection = [];
  for (const ch of w) {
    const t = state.rack.find((x) => x.letter === ch && !used[x.id]);
    if (!t) return false;
    used[t.id] = 1;
    state.selection.push(t.id);
  }
  L.submit(state);
  L.tick(state, thinkMs);
  return true;
}

export function stageShotScene(name, seed) {
  const state = L.createGame(seed);
  if (name === 'howto') return { state, screen: 'howto' };
  if (name !== 'play' && name !== 'end') return { state, screen: 'title' };
  L.startGame(state);
  if (name === 'end') {
    // Brisk play until round 3 is cleared: the end-of-round moment, with
    // golden tiles and a hot streak in the run behind it.
    let guard = 0;
    while (guard++ < 300) {
      if (state.phase === 'roundComplete' && state.round >= 3) break;
      if (!humanMove(state, 1700)) break;
    }
    return { state, screen: state.phase === 'roundComplete' ? 'roundComplete' : 'play' };
  }
  // Play scene (v2): climb to a 9-10 tile round, play into the round so the
  // target bar, streak and found-words list are alive, then shuffle for a
  // long-word rack and stop with a 9-10 letter word built and ready, so the
  // cover frame shows the depth the v2 dictionary and dealing now support.
  const bestLen = () => {
    const bw = L.bestWord(state.rack.map((t) => t.letter), state.minLen, state.usedWords, state.lastWordEnd);
    return bw ? bw.len : 0;
  };
  let guard = 0;
  while (guard++ < 400) {
    if (state.phase === 'playing' && state.round >= 5 && state.roundScore >= 250) {
      if (bestLen() >= 9) break;
      if (state.shufflesLeft > 0) { L.shuffle(state); continue; }
      if (state.round >= 9) break;
    }
    if (!move(state, 2600)) break;
  }
  if (state.phase === 'playing') {
    L.tick(state, 9000);
    selectBest(state);
  }
  return { state, screen: 'play' };
}
