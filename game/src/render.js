// Lexifall rendering: every DOM update and visual effect lives here. The
// renderer reads game state and paints it; it never changes the rules.
import * as L from './logic.js';

export function fmt(n) { return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
export function fmtTime(ms) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
}

export function createRenderer() {
  const $ = (id) => document.getElementById(id);
  const els = {
    hud: $('hud'), hudRound: $('hud-round'), hudScore: $('hud-score'),
    targetText: $('target-text'), targetFill: $('target-fill'),
    timerText: $('timer-text'), timerFill: $('timer-fill'), timerBar: $('timer-bar'),
    streakBox: $('streak-box'), streakFlame: $('streak-flame'), streakMult: $('streak-mult'), streakCount: $('streak-count'),
    gameArea: $('game-area'), banner: $('round-banner'),
    chainHint: $('chain-hint'), wordBar: $('word-bar'), wordLetters: $('word-letters'),
    wordPlaceholder: $('word-placeholder'), wordMeta: $('word-meta'),
    rack: $('rack'), btnShuffle: $('btn-shuffle'), shuffleCount: $('shuffle-count'),
    btnClear: $('btn-clear'), btnHint: $('btn-hint'), btnSubmit: $('btn-submit'), btnPause: $('btn-pause'),
    foundList: $('found-list'),
    title: $('screen-title'), logo: $('logo'), btnPlay: $('btn-play'), btnHowto: $('btn-howto'), titleBest: $('title-best'),
    ovHowto: $('overlay-howto'), btnHowtoClose: $('btn-howto-close'),
    ovPause: $('overlay-pause'), pauseStats: $('pause-stats'), btnResume: $('btn-resume'), btnRestart: $('btn-restart'), btnQuit: $('btn-quit'),
    ovRound: $('overlay-round'), roundTitle: $('round-title'), roundStars: $('round-stars'),
    rsScore: $('rs-score'), rsTimebonus: $('rs-timebonus'), rsWords: $('rs-words'), rsBestword: $('rs-bestword'),
    roundNextNote: $('round-next-note'), btnNextRound: $('btn-next-round'),
    ovOver: $('overlay-over'), overScore: $('over-score'), overNewbest: $('over-newbest'),
    overBestline: $('over-bestline'), overCloseline: $('over-closeline'),
    osRounds: $('os-rounds'), osWords: $('os-words'), osLongest: $('os-longest'), osStreak: $('os-streak'),
    overWords: $('over-words'), btnAgain: $('btn-again'), btnMenu: $('btn-menu'),
    toastLayer: $('toast-layer'), fxLayer: $('fx-layer'), srLive: $('sr-live'),
  };

  let frozen = false; // screenshot scenes: no motion, no timers, final values at once
  let displayedScore = 0;
  let scoreTween = null;
  let bannerTimer = null;

  function setFrozen(v) { frozen = v; }
  function announce(msg) { els.srLive.textContent = msg; }
  function toast(msg, kind, ms) {
    if (frozen) return;
    const t = document.createElement('div');
    t.className = 'toast' + (kind ? ' ' + kind : '');
    t.textContent = msg;
    els.toastLayer.appendChild(t);
    setTimeout(() => {
      t.classList.add('out');
      setTimeout(() => { if (t.parentNode) t.parentNode.removeChild(t); }, 320);
    }, ms || 1900);
  }
  function centerOf(el) {
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }
  function popup(text, sub, x, y, cls) {
    if (frozen) return;
    const p = document.createElement('div');
    p.className = 'popup' + (cls ? ' ' + cls : '');
    p.style.left = x + 'px'; p.style.top = y + 'px';
    const main = document.createElement('div'); main.textContent = text; p.appendChild(main);
    if (sub) {
      const s = document.createElement('div');
      s.textContent = sub;
      s.style.fontSize = '13px'; s.style.fontWeight = '800'; s.style.opacity = '.9'; s.style.textAlign = 'center';
      p.appendChild(s);
    }
    els.fxLayer.appendChild(p);
    const anim = p.animate([
      { transform: 'translate(-50%,-50%) scale(.6)', opacity: 0 },
      { transform: 'translate(-50%,-90%) scale(1.12)', opacity: 1, offset: 0.25 },
      { transform: 'translate(-50%,-170%) scale(1)', opacity: 1, offset: 0.7 },
      { transform: 'translate(-50%,-230%) scale(.95)', opacity: 0 },
    ], { duration: 1150, easing: 'ease-out' });
    anim.onfinish = () => { if (p.parentNode) p.parentNode.removeChild(p); };
  }
  function burst(x, y, colors) {
    if (frozen) return;
    for (let i = 0; i < 12; i++) {
      const p = document.createElement('div');
      p.className = 'particle';
      p.style.left = x + 'px'; p.style.top = y + 'px';
      p.style.background = colors[i % colors.length];
      els.fxLayer.appendChild(p);
      const ang = (Math.PI * 2 * i) / 12 + Math.random() * 0.5;
      const dist = 55 + Math.random() * 75;
      const dx = Math.cos(ang) * dist, dy = Math.sin(ang) * dist - 30;
      const anim = p.animate([
        { transform: 'translate(-50%,-50%) rotate(0deg) scale(1)', opacity: 1 },
        { transform: 'translate(calc(-50% + ' + dx + 'px), calc(-50% + ' + dy + 'px)) rotate(' + (Math.random() * 260 - 130) + 'deg) scale(.3)', opacity: 0 },
      ], { duration: 620 + Math.random() * 260, easing: 'cubic-bezier(.2,.8,.4,1)' });
      anim.onfinish = () => { if (p.parentNode) p.parentNode.removeChild(p); };
    }
  }
  function tweenScore(to) {
    if (frozen) { displayedScore = to; els.hudScore.textContent = fmt(to); return; }
    if (scoreTween) cancelAnimationFrame(scoreTween);
    const from = displayedScore, start = performance.now(), dur = 320;
    const step = (now) => {
      const t = Math.min(1, (now - start) / dur);
      displayedScore = Math.round(from + (to - from) * (1 - Math.pow(1 - t, 3)));
      els.hudScore.textContent = fmt(displayedScore);
      if (t < 1) scoreTween = requestAnimationFrame(step);
    };
    scoreTween = requestAnimationFrame(step);
  }
  function countUp(el, to, dur) {
    if (frozen) { el.textContent = fmt(to); return; }
    const start = performance.now();
    const step = (now) => {
      const t = Math.min(1, (now - start) / dur);
      el.textContent = fmt(Math.round(to * (1 - Math.pow(1 - t, 3))));
      if (t < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
  function setDisplayedScore(v) { displayedScore = v; els.hudScore.textContent = fmt(v); }

  function renderTimer(state) {
    const pct = state.roundTimeMs ? Math.min(100, (state.timeLeftMs / state.roundTimeMs) * 100) : 0;
    els.timerFill.style.width = pct + '%';
    els.timerText.textContent = fmtTime(state.timeLeftMs);
    els.timerFill.classList.toggle('warn', state.timeLeftMs < 15000 && state.timeLeftMs >= 6000);
    els.timerFill.classList.toggle('danger', state.timeLeftMs < 6000);
    els.timerBar.classList.toggle('danger-pulse', state.timeLeftMs < 6000 && state.phase === 'playing' && !frozen);
  }
  function renderHUD(state) {
    els.hudRound.textContent = state.round;
    els.targetText.textContent = fmt(state.roundScore) + ' / ' + fmt(state.target);
    els.targetFill.style.width = Math.min(100, state.target ? (state.roundScore / state.target) * 100 : 0) + '%';
    const nextMult = L.streakMult(state.streak + 1);
    els.streakMult.textContent = '×' + nextMult;
    els.streakCount.textContent = 'STREAK ' + state.streak;
    els.streakFlame.style.transform = 'scale(' + (1 + (nextMult - 1) * 0.16) + ')';
    els.streakBox.classList.toggle('fever', nextMult >= 5);
    els.rack.classList.toggle('fever', nextMult >= 5);
    renderTimer(state);
    els.shuffleCount.textContent = state.shufflesLeft;
    els.btnShuffle.disabled = state.shufflesLeft <= 0 || state.phase !== 'playing';
    els.btnHint.disabled = state.phase !== 'playing' || state.timeLeftMs <= 3000;
  }
  function tileEl(id) { return els.rack.querySelector('[data-id="' + id + '"]'); }
  function renderRack(state, enteringIds) {
    els.rack.innerHTML = '';
    state.rack.forEach((t, i) => {
      const b = document.createElement('button');
      b.className = 'tile' + (t.golden ? ' golden' : '');
      b.dataset.id = t.id;
      b.setAttribute('aria-label', 'Letter ' + t.letter + ', ' + L.LETTER_VALUES[t.letter] + ' points' + (t.golden ? ', golden tile' : ''));
      b.appendChild(document.createTextNode(t.letter));
      const sm = document.createElement('small');
      sm.textContent = L.LETTER_VALUES[t.letter];
      b.appendChild(sm);
      if (enteringIds && enteringIds.indexOf(t.id) !== -1) {
        b.classList.add('entering');
        b.style.animationDelay = (i * 45) + 'ms';
      }
      els.rack.appendChild(b);
    });
    updateSelectionUI(state);
  }
  function updateSelectionUI(state) {
    els.rack.querySelectorAll('.tile').forEach((el) => {
      el.classList.toggle('selected', state.selection.indexOf(Number(el.dataset.id)) !== -1);
    });
    renderWord(state);
  }
  function renderWord(state) {
    const info = L.selectionInfo(state);
    els.wordLetters.innerHTML = '';
    for (const id of state.selection) {
      const t = state.rack.find((x) => x.id === id);
      if (!t) continue;
      const s = document.createElement('span');
      s.className = 'wl' + (t.golden ? ' golden' : '');
      s.appendChild(document.createTextNode(t.letter));
      const sm = document.createElement('small');
      sm.textContent = L.LETTER_VALUES[t.letter];
      s.appendChild(sm);
      els.wordLetters.appendChild(s);
    }
    els.wordPlaceholder.classList.toggle('hidden', info.word.length > 0);
    els.wordBar.classList.toggle('valid', info.valid);
    els.wordBar.classList.toggle('used', info.reason === 'used');
    if (info.word.length === 0) {
      els.wordMeta.textContent = '';
    } else if (info.valid) {
      els.wordMeta.innerHTML = info.word.length + ' letters · <span class="pts">+' + fmt(info.preview.points) + ' pts</span>' +
        (info.chained ? ' · chain ×' + info.preview.chainMult : '') + (info.golden ? ' · golden ×2' : '') + (info.fullRack ? ' · FULL RACK' : '');
    } else if (info.reason === 'used') {
      els.wordMeta.textContent = info.word.length + ' letters · already used this round';
    } else if (info.reason === 'short') {
      els.wordMeta.textContent = info.word.length + ' letters · need ' + state.minLen + '+';
    } else {
      els.wordMeta.textContent = info.word.length + ' letters';
    }
    // Chain bar (v2: larger, always shows the next chain bonus as a percent)
    // doubles as the first-round three-step guide: build a word, press PLAY,
    // then chain the next word from the last letter.
    const nextChainPct = Math.round((L.chainMult(state.chain + 1) - 1) * 100);
    if (state.phase === 'playing' && state.round === 1 && state.roundWords === 0) {
      els.chainHint.innerHTML = info.valid
        ? '<span class="guide-step">Step 2 of 3</span> Press <b>PLAY</b> to score <b>+' + fmt(info.preview.points) + '</b>'
        : '<span class="guide-step">Step 1 of 3</span> Tap letters to spell a word (' + state.minLen + '+ letters)';
    } else if (state.phase === 'playing' && state.round === 1 && state.roundWords === 1 && state.lastWordEnd) {
      els.chainHint.innerHTML = '<span class="guide-step">Step 3 of 3</span> Start the next word with <b>' + state.lastWordEnd + '</b> to chain it for <b>+' + nextChainPct + '%</b>';
    } else if (state.lastWordEnd && state.phase === 'playing') {
      els.chainHint.innerHTML = 'Chain: start with <b>' + state.lastWordEnd + '</b> for <b>+' + nextChainPct + '%</b>' +
        (state.chain > 0 ? ' · chain ×' + L.chainMult(state.chain + 1) + ' next' : '');
    } else {
      els.chainHint.textContent = '';
    }
    els.btnSubmit.disabled = info.word.length === 0 || state.phase !== 'playing';
    els.btnSubmit.textContent = info.valid ? 'PLAY +' + fmt(info.preview.points) : 'PLAY';
    els.btnSubmit.classList.toggle('ready', info.valid);
    els.btnClear.disabled = info.word.length === 0;
  }
  function renderFound(state) {
    const roundWords = state.wordsFound.filter((w) => w.round === state.round);
    els.foundList.innerHTML = '';
    if (!roundWords.length) {
      const e = document.createElement('span');
      e.className = 'found-empty';
      e.textContent = 'No words yet — your first one is waiting.';
      els.foundList.appendChild(e);
      return;
    }
    for (const w of roundWords) {
      const c = document.createElement('span');
      c.className = 'chip';
      c.innerHTML = w.word + ' <b>+' + fmt(w.points) + '</b>';
      els.foundList.appendChild(c);
    }
    els.foundList.scrollTop = els.foundList.scrollHeight;
  }
  function renderAll(state, enteringIds) {
    renderHUD(state);
    renderRack(state, enteringIds || null);
    renderFound(state);
    tweenScore(state.score);
  }
  function shakeWordBar() {
    els.wordBar.classList.remove('shake');
    void els.wordBar.offsetWidth;
    els.wordBar.classList.add('shake');
  }
  function markLeaving(ids) {
    for (const id of ids) { const el = tileEl(id); if (el) el.classList.add('leaving'); }
  }
  function flashHint(tileIds) {
    tileIds.forEach((id, i) => {
      const el = tileEl(id);
      if (el) { el.classList.remove('hintflash'); void el.offsetWidth; el.style.animationDelay = (i * 130) + 'ms'; el.classList.add('hintflash'); }
    });
  }
  function showBanner(state) {
    if (frozen) return;
    const cfg = L.roundConfig(state.round);
    let txt = 'ROUND ' + state.round + ' — Target ' + fmt(cfg.target);
    if (state.round === 4) txt += ' · 4+ letter words now!';
    if (state.round === 3) txt += ' · Golden tiles!';
    els.banner.textContent = txt;
    els.banner.classList.remove('hidden', 'fadeout');
    if (bannerTimer) clearTimeout(bannerTimer);
    bannerTimer = setTimeout(() => {
      els.banner.classList.add('fadeout');
      setTimeout(() => els.banner.classList.add('hidden'), 420);
    }, 1100);
  }
  function starSVG(earned, delay) {
    const wrap = document.createElement('div');
    wrap.innerHTML = '<svg viewBox="0 0 24 24" class="star' + (earned ? ' earned' : '') + '"' +
      (earned ? ' style="animation-delay:' + delay + 'ms"' : '') +
      '><path d="M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4l-5.9 3.1 1.2-6.5L2.5 9.4l6.6-.9z"/></svg>';
    return wrap.firstChild;
  }
  function showRoundOverlay(state) {
    const lr = state.lastRound;
    if (!lr) return;
    els.roundTitle.textContent = 'Round ' + lr.round + ' clear!';
    els.roundStars.innerHTML = '';
    for (let i = 0; i < 3; i++) els.roundStars.appendChild(starSVG(i < lr.stars, i * 160));
    els.rsScore.textContent = fmt(lr.roundScore);
    els.rsTimebonus.textContent = '+' + fmt(lr.timeBonusPoints);
    els.rsWords.textContent = lr.words;
    els.rsBestword.textContent = lr.bestWord || '—';
    const next = L.roundConfig(state.round + 1);
    let note = 'Next: Round ' + (state.round + 1) + ' · Target ' + fmt(next.target) + ' · ' + fmtTime(next.timeMs);
    if (next.minLen > state.minLen) note += ' · 4+ letter words from now on!';
    if (state.round + 1 === 3) note += ' · Golden tiles appear!';
    els.roundNextNote.textContent = note;
    els.btnNextRound.textContent = 'Round ' + (state.round + 1) + ' — go!';
    els.ovRound.classList.remove('hidden');
    if (!frozen) els.btnNextRound.focus();
    announce('Round ' + lr.round + ' clear. ' + lr.stars + ' stars. Time bonus ' + lr.timeBonusPoints + ' points.');
  }
  function showGameOver(state, bestScore, isNewBest) {
    countUp(els.overScore, state.score, 800);
    els.overNewbest.classList.toggle('hidden', !isNewBest);
    els.overBestline.innerHTML = 'Best: <b>' + fmt(bestScore) + '</b>';
    const diff = bestScore - state.score;
    if (!isNewBest && diff > 0 && diff <= 60) {
      els.overCloseline.textContent = 'So close — only ' + fmt(diff) + ' points from your best!';
      els.overCloseline.classList.remove('hidden');
    } else if (!isNewBest && diff === 0 && state.score > 0) {
      els.overCloseline.textContent = 'You tied your best!';
      els.overCloseline.classList.remove('hidden');
    } else {
      els.overCloseline.classList.add('hidden');
    }
    els.osRounds.textContent = state.roundsCleared;
    els.osWords.textContent = state.wordsFound.length;
    els.osLongest.textContent = state.longestWord || '—';
    els.osStreak.textContent = state.bestStreak;
    els.overWords.innerHTML = '';
    if (!state.wordsFound.length) {
      const e = document.createElement('span');
      e.className = 'found-empty';
      e.textContent = 'No words this run — the tiles are waiting.';
      els.overWords.appendChild(e);
    } else {
      for (const w of state.wordsFound) {
        const c = document.createElement('span');
        c.className = 'chip';
        c.innerHTML = w.word + ' <b>+' + fmt(w.points) + '</b>';
        els.overWords.appendChild(c);
      }
    }
    els.ovOver.classList.remove('hidden');
    if (!frozen) els.btnAgain.focus();
    announce('Time up. Final score ' + state.score + '.');
  }
  function buildLogo() {
    els.logo.innerHTML = '';
    'LEXIFALL'.split('').forEach((ch, i) => {
      const d = document.createElement('div');
      d.className = 'logo-tile' + (ch === 'X' ? ' gold' : '');
      d.style.animationDelay = (i * 70) + 'ms';
      d.appendChild(document.createTextNode(ch));
      const sm = document.createElement('small');
      sm.textContent = L.LETTER_VALUES[ch];
      d.appendChild(sm);
      els.logo.appendChild(d);
    });
  }
  function setTitleBest(score) {
    els.titleBest.textContent = score > 0 ? 'Best score: ' + fmt(score) : '';
  }
  function hideOverlays() {
    [els.ovHowto, els.ovPause, els.ovRound, els.ovOver].forEach((o) => o.classList.add('hidden'));
  }

  return {
    els, setFrozen, announce, toast, popup, burst, centerOf,
    tweenScore, setDisplayedScore,
    renderTimer, renderHUD, renderRack, updateSelectionUI, renderWord, renderFound, renderAll,
    shakeWordBar, markLeaving, flashHint, showBanner,
    showRoundOverlay, showGameOver, buildLogo, setTitleBest, hideOverlays,
  };
}
