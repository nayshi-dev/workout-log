export function esc(s) {
  return String(s ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
}

export function qs(sel, el=document) { return el.querySelector(sel); }
export function qsa(sel, el=document) { return Array.from(el.querySelectorAll(sel)); }

export function toast(msg) {
  const root = document.getElementById('toastRoot');
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = msg;
  root.appendChild(el);
  setTimeout(() => { el.style.opacity = '0'; el.style.transition = 'opacity .25s'; setTimeout(()=>el.remove(), 260); }, 2200);
}

export function openModal({ title, content, actions = '', wide=false, onMount=null }) {
  const root = document.getElementById('modalRoot');
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.innerHTML = `
    <div class="modal ${wide ? '' : 'modal-sm'}" role="dialog" aria-modal="true">
      <div class="modal-head">
        <h2 class="modal-title">${esc(title)}</h2>
        <button class="icon-btn" data-close aria-label="Close">
          <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M6 6l12 12M18 6 6 18"/></svg>
        </button>
      </div>
      <div class="modal-body">${content}</div>
      ${actions ? `<div class="modal-foot" style="padding:0 22px 20px 22px;display:flex;gap:10px;justify-content:flex-end;flex-wrap:wrap">${actions}</div>` : ''}
    </div>`;
  const close = () => { overlay.remove(); document.removeEventListener('keydown', onKey); };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) close();
    if (e.target.closest('[data-close]')) close();
  });
  document.addEventListener('keydown', onKey);
  root.appendChild(overlay);
  if (onMount) onMount(overlay, close);
  return { close, el: overlay };
}

export function confirmDialog({ title, message, okText='OK', cancelText='Cancel', danger=false }) {
  return new Promise((resolve) => {
    const { close, el } = openModal({
      title,
      content: `<p style="margin:0;color:#374151;line-height:1.6">${esc(message)}</p>`,
      actions: `
        <button class="btn" data-cancel>${esc(cancelText)}</button>
        <button class="btn ${danger ? 'btn-danger' : 'btn-primary'}" data-ok>${esc(okText)}</button>`
    });
    el.querySelector('[data-cancel]').addEventListener('click', () => { close(); resolve(false); });
    el.querySelector('[data-ok]').addEventListener('click', () => { close(); resolve(true); });
  });
}

export function fmtDuration(sec) {
  sec = Math.max(0, Math.round(sec));
  const m = Math.floor(sec/60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2,'0')}`;
}
export function fmtMinSec(sec) {
  sec = Math.max(0, Math.round(sec));
  const m = Math.floor(sec/60);
  const s = sec % 60;
  if (m <= 0) return `${s}s`;
  if (s === 0) return `${m}m`;
  return `${m}m ${s}s`;
}

export function uid() {
  return Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 9);
}

export function debounce(fn, ms=250) {
  let t; return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), ms); };
}

export function escapeAttr(s){ return esc(s).replace(/`/g,'&#96;'); }
