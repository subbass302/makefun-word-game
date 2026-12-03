// Lexifall controller: owns the game state, wires mouse, touch and keyboard
// input to the rules in logic.js, runs the round timer, and drives screen
// flow (title, play, pause, round complete, game over) through render.js.
import * as L from './logic.js';
import { createRenderer, fmt, fmtTime } from './render.js';
import { stageShotScene } from './shots.js';

export function boot() {
  const R = createRenderer();
  const els = R.els;
  let state = null;
  let locked = false;      // true during the 250ms tile-pop animation
  let pendingOver = false; // time ran out mid-animation: show game over after it
  let shotMode = false;    // ?shot= scenes: frozen, no timer
  let graceUntil = 0;      // brief no-tick window while the round banner shows
  let firstWordToastShown = false;

  /* ---------- best-score persistence ---------- */
  let best = { score: 0, round: 0 };
  function loadBest() {
    try {
      const raw = window.localStorage.getItem('lexifall.best');
      if (raw) { const p = JSON.parse(raw); if (p && typeof p.score === 'number') best = p; }
    } catch (e) { /* storage unavailable: play without persistence */ }
  }
  function saveBestIfBeaten(score, round) {
    if (score > best.score) {
      best = { score, round };
      try { window.localStorage.setItem('lexifall.best', JSON.stringify(best)); } catch (e) {}
      return true;
    }
    return false;
  }

  /* ---------- screen flow ---------- */
  function showTitle() {
    R.hideOverlays();
    els.hud.classList.add('hidden');
    els.gameArea.classList.add('hidden');
    els.title.classList.remove('hidden');
    R.setTitleBest(best.score);
  }
  function enterGameUI() {
    els.title.classList.add('hidden');
    els.hud.classList.remove('hidden');
    els.gameArea.classList.remove('hidden');
    R.hideOverlays();
    locked = false; pendingOver = false;
    R.setDisplayedScore(state.score);
    R.renderAll(state, shotMode ? null : state.rack.map((t) => t.id));
    if (!shotMode) {
      R.showBanner(state);
      graceUntil = performance.now() + 650;
    }
    if (state.round === 1 && !firstWordToastShown && !shotMode) {
      firstWordToastShown = true;
      setTimeout(() => R.toast('Tap letters to spell a word!', 'good', 2200), 500);
    }
  }
  function newRun(seed) {
    state = L.createGame(seed || ((Date.now() % 2147483647) || 1));
    L.startGame(state);
    enterGameUI();
    R.announce('Round 1. Target ' + state.target + '. Tap letters to build a word.');
  }
  function gameOver() {
    const isNewBest = shotMode ? false : saveBestIfBeaten(state.score, state.round);
    R.showGameOver(state, best.score, isNewBest);
  }

  /* ---------- submit feedback ---------- */
  function breakdownSub(bd) {
    const parts = [];
    if (bd.lengthMult > 1) parts.push('length ×' + bd.lengthMult);
    if (bd.streakMult > 1) parts.push('streak ×' + bd.streakMult);
    if (bd.chainMult > 1) parts.push('chain ×' + bd.chainMult);
    if (bd.goldenMult > 1) parts.push('golden ×2');
    if (bd.fullRack) parts.push('FULL RACK +150');
    return parts.join(' · ');
  }
  function handleEvents(events) {
    for (const ev of events) {
      if (ev.type === 'accepted') {
        locked = true;
        R.markLeaving(ev.removedIds);
        const c = R.centerOf(els.wordBar);
        R.popup('+' + fmt(ev.points), breakdownSub(ev.breakdown), c.x, c.y - 10, ev.golden || ev.fullRack ? 'gold' : '');
        R.burst(c.x, c.y, ev.golden ? ['#ffb020', '#ffe259', '#fff6e3', '#2dd4bf'] : ['#2dd4bf', '#ffb020', '#c4b5fd', '#fff6e3']);
        if (ev.timeBonusMs > 0) {
          const tc = R.centerOf(els.timerBar);
          R.popup('+' + (ev.timeBonusMs / 1000) + 's', '', tc.x, tc.y - 6, 'chain');
        }
        if (ev.chain >= 2) R.toast('Chain ×' + L.chainMult(ev.chain) + '!', 'good', 1300);
        if (ev.fullRack) R.toast('FULL RACK! Every tile used!', 'gold', 1800);
        if (ev.reshuffled) R.toast('No words left in that rack — reshuffled!', '', 2000);
        const newMult = L.streakMult(ev.streak + 1);
        if (ev.streak >= 2 && newMult > L.streakMult(ev.streak)) R.toast('Streak multiplier ×' + newMult + '!', 'gold', 1400);
        R.announce(ev.word + ', plus ' + ev.points + ' points. Score ' + state.score + '.');
        R.renderHUD(state); R.renderWord(state); R.renderFound(state); R.tweenScore(state.score);
        setTimeout(() => {
          R.renderRack(state, ev.newTileIds);
          locked = false;
          if (state.phase === 'roundComplete') setTimeout(() => R.showRoundOverlay(state), 420);
          else if (pendingOver) { pendingOver = false; gameOver(); }
        }, 250);
      } else if (ev.type === 'rejected') {
        R.shakeWordBar();
        if (ev.reason === 'short') R.toast('Words need ' + ev.minLen + '+ letters', 'bad', 1500);
        else if (ev.reason === 'used') R.toast('Already used this round', 'bad', 1500);
        else if (ev.reason === 'unknown') R.toast('Not in the word list — streak lost', 'bad', 1700);
        R.renderHUD(state); R.renderWord(state);
      } else if (ev.type === 'shuffled') {
        R.renderRack(state, ev.newTileIds);
        R.renderHUD(state);
        R.toast('Fresh rack!', '', 1200);
      } else if (ev.type === 'shuffleDenied') {
        R.toast('No shuffles left this round', 'bad', 1500);
      } else if (ev.type === 'hint') {
        R.flashHint(ev.tileIds);
        R.toast('Hint: follow the glowing tiles (−3s)', '', 1600);
        R.renderTimer(state); R.renderHUD(state);
      } else if (ev.type === 'hintDenied') {
        R.toast('Not enough time for a hint', 'bad', 1500);
      } else if (ev.type === 'hintNone') {
        R.toast('No hint available — try Shuffle', 'bad', 1500);
      } else if (ev.type === 'timeUp') {
        if (locked) pendingOver = true;
        else gameOver();
      }
    }
  }
  function doSubmit() {
    if (locked || !state) return;
    handleEvents(L.submit(state));
  }

  /* ---------- input: mouse, touch, keyboard ---------- */
  document.addEventListener('click', (e) => {
    const b = e.target.closest ? e.target.closest('button') : null;
    if (b) b.blur(); // keep Enter/Space for the game, not the last-clicked button
  });
  els.rack.addEventListener('click', (e) => {
    if (locked || !state) return;
    const btn = e.target.closest ? e.target.closest('.tile') : null;
    if (!btn) return;
    L.toggleTile(state, Number(btn.dataset.id));
    R.updateSelectionUI(state);
  });
  els.btnSubmit.addEventListener('click', doSubmit);
  els.btnClear.addEventListener('click', () => { if (!locked) { L.clearSelection(state); R.updateSelectionUI(state); } });
  els.btnShuffle.addEventListener('click', () => { if (!locked) handleEvents(L.shuffle(state)); });
  els.btnHint.addEventListener('click', () => { if (!locked) handleEvents(L.hint(state)); });
  els.btnPause.addEventListener('click', () => {
    if (state && state.phase === 'playing') {
      L.pause(state);
      els.pauseStats.textContent = 'Round ' + state.round + ' · Score ' + fmt(state.score) + ' · ' + fmtTime(state.timeLeftMs) + ' left';
      els.ovPause.classList.remove('hidden');
      els.btnResume.focus();
    }
  });
  els.btnResume.addEventListener('click', () => { L.resume(state); els.ovPause.classList.add('hidden'); });
  els.btnRestart.addEventListener('click', () => { R.hideOverlays(); newRun(); });
  els.btnQuit.addEventListener('click', () => {
    if (state) { saveBestIfBeaten(state.score, state.round); L.quitToTitle(state); }
    showTitle();
  });
  els.btnNextRound.addEventListener('click', () => {
    L.nextRound(state);
    enterGameUI();
    R.announce('Round ' + state.round + '. Target ' + state.target + '.');
  });
  els.btnAgain.addEventListener('click', () => newRun());
  els.btnMenu.addEventListener('click', () => { if (state) L.quitToTitle(state); showTitle(); });
  els.btnPlay.addEventListener('click', () => newRun());
  els.btnHowto.addEventListener('click', () => { els.ovHowto.classList.remove('hidden'); els.btnHowtoClose.focus(); });
  els.btnHowtoClose.addEventListener('click', () => els.ovHowto.classList.add('hidden'));
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && state && state.phase === 'playing' && !state.paused && !shotMode) {
      els.btnPause.click();
    }
  });
  document.addEventListener('keydown', (e) => {
    if (!state) return;
    const key = e.key;
    if (!els.ovHowto.classList.contains('hidden')) {
      if (key === 'Escape' || key === 'Enter') { els.ovHowto.classList.add('hidden'); e.preventDefault(); }
      return;
    }
    if (state.phase === 'title') {
      if (key === 'Enter' || key === ' ') { newRun(); e.preventDefault(); }
      return;
    }
    if (state.phase === 'roundComplete') {
      if (key === 'Enter') { els.btnNextRound.click(); e.preventDefault(); }
      return;
    }
    if (state.phase === 'gameOver') {
      if (key === 'Enter') { newRun(); e.preventDefault(); }
      return;
    }
    if (state.phase !== 'playing') return;
    if (state.paused) {
      if (key === 'Escape') { els.btnResume.click(); e.preventDefault(); }
      return;
    }
    if (locked) return;
    if (key === 'Escape') { els.btnPause.click(); e.preventDefault(); return; }
    if (key === 'Enter' || key === ' ') { doSubmit(); e.preventDefault(); return; }
    if (key === 'Backspace') { L.backspace(state); R.updateSelectionUI(state); e.preventDefault(); return; }
    if (/^[a-zA-Z]$/.test(key)) {
      if (L.typeLetter(state, key)) R.updateSelectionUI(state);
      e.preventDefault();
    }
  });

  /* ---------- round timer ---------- */
  let lastTs = null;
  function loop(ts) {
    requestAnimationFrame(loop);
    if (!state) return;
    if (lastTs === null) { lastTs = ts; return; }
    const dt = Math.min(ts - lastTs, 250);
    lastTs = ts;
    if (shotMode) return;
    if (state.phase === 'playing' && !state.paused && ts >= graceUntil) {
      const events = L.tick(state, dt);
      R.renderTimer(state);
      if (state.timeLeftMs <= 3000) els.btnHint.disabled = true;
      if (events.length) handleEvents(events);
    }
  }
  requestAnimationFrame(loop);

  /* ---------- boot ---------- */
  loadBest();
  R.buildLogo();
  const params = new URLSearchParams(window.location.search);
  const shot = params.get('shot');
  if (shot) {
    shotMode = true;
    document.documentElement.classList.add('shot');
    R.setFrozen(true);
    const seed = parseInt(params.get('seed') || '7', 10) || 7;
    const scene = stageShotScene(shot, seed);
    state = scene.state;
    if (scene.screen === 'title') {
      showTitle();
    } else if (scene.screen === 'howto') {
      showTitle();
      els.ovHowto.classList.remove('hidden');
    } else {
      enterGameUI();
      if (scene.screen === 'roundComplete') R.showRoundOverlay(state);
    }
  } else {
    const seedParam = parseInt(params.get('seed') || '', 10);
    state = L.createGame(seedParam > 0 ? seedParam : ((Date.now() % 2147483647) || 1));
    showTitle();
  }
  window.__LEXIFALL__ = { logic: L, getState: () => state, version: 2 };
}
