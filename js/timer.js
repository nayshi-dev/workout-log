import { getSettings, t } from './state.js';
import { fmtDuration } from './ui.js';

let state = {
  running: false,
  total: 180,
  endAt: 0,
  remaining: 0,
  interval: null,
};

let audioCtx = null;

function ensureAudio() {
  if (!getSettings().sound) return null;
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    if (!audioCtx) audioCtx = new Ctx();
    if (audioCtx.state === 'suspended') audioCtx.resume().catch(()=>{});
    return audioCtx;
  } catch { return null; }
}

// unlock audio on first gesture
export function unlockAudio() {
  ensureAudio();
}
['pointerdown','touchstart','keydown'].forEach(ev => {
  window.addEventListener(ev, unlockAudio, { once: false, passive: true });
});

function beep() {
  if (!getSettings().sound) return;
  const ctx = ensureAudio();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const seq = [0, 0.18, 0.36, 0.62];
    for (const offset of seq) {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(880, now + offset);
      g.gain.setValueAtTime(0.0001, now + offset);
      g.gain.exponentialRampToValueAtTime(0.22, now + offset + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.16);
      o.connect(g); g.connect(ctx.destination);
      o.start(now + offset);
      o.stop(now + offset + 0.18);
    }
  } catch {}
  try { if (navigator.vibrate) navigator.vibrate([120,60,120,60,200]); } catch {}
}

function render() {
  const banner = document.getElementById('restTimerBanner');
  const timeEl = document.getElementById('restBannerTime');
  const fill = document.getElementById('restBannerFill');
  const label = document.getElementById('restBannerLabel');
  if (!banner) return;
  if (!state.running && state.remaining <= 0) {
    banner.hidden = true;
    banner.classList.remove('done');
    return;
  }
  banner.hidden = false;
  label.textContent = t('timer.rest');
  timeEl.textContent = fmtDuration(state.remaining);
  const pct = state.total > 0 ? Math.max(0, Math.min(1, state.remaining / state.total)) : 0;
  fill.style.width = (pct * 100) + '%';
  if (state.remaining <= 0) {
    banner.classList.add('done');
    label.textContent = t('timer.done');
  } else {
    banner.classList.remove('done');
  }
}

function tick() {
  if (!state.running) return;
  const left = Math.max(0, Math.ceil((state.endAt - Date.now()) / 1000));
  state.remaining = left;
  if (left <= 0) {
    state.running = false;
    clearInterval(state.interval);
    state.interval = null;
    state.remaining = 0;
    render();
    beep();
    // show a brief visual even after done
    const banner = document.getElementById('restTimerBanner');
    if (banner) {
      banner.hidden = false;
      banner.classList.add('done');
      document.getElementById('restBannerLabel').textContent = t('timer.done');
      document.getElementById('restBannerTime').textContent = '0:00';
      document.getElementById('restBannerFill').style.width = '0%';
      setTimeout(() => { if (!state.running) { banner.hidden = true; banner.classList.remove('done'); } }, 5000);
    }
    return;
  }
  render();
}

export function startRest(seconds) {
  const s = Math.max(5, Math.round(Number(seconds) || getSettings().defaultRest || 180));
  ensureAudio();
  state.total = s;
  state.remaining = s;
  state.endAt = Date.now() + s * 1000;
  state.running = true;
  clearInterval(state.interval);
  state.interval = setInterval(tick, 250);
  render();
}

export function skipRest() {
  state.running = false;
  state.remaining = 0;
  clearInterval(state.interval);
  state.interval = null;
  const banner = document.getElementById('restTimerBanner');
  if (banner) { banner.hidden = true; banner.classList.remove('done'); }
}

export function adjustRest(deltaSeconds) {
  if (!state.running && state.remaining <= 0) return;
  if (state.running) {
    state.endAt += deltaSeconds * 1000;
    if (state.endAt < Date.now()) state.endAt = Date.now();
    state.total = Math.max(state.total, Math.ceil((state.endAt - Date.now())/1000));
    tick();
  }
}

export function getTimerState() { return { ...state }; }

export function initTimerUI() {
  document.getElementById('restSkip')?.addEventListener('click', skipRest);
  document.getElementById('restPlus15')?.addEventListener('click', () => adjustRest(15));
  document.getElementById('restMinus15')?.addEventListener('click', () => adjustRest(-15));
  // keep banner in sync when returning to tab
  document.addEventListener('visibilitychange', () => { if (!document.hidden) tick(); });
}
