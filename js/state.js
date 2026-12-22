import { get, put, getAll, del } from './db.js';

const DEFAULTS = {
  language: (navigator.language || 'en').toLowerCase().startsWith('fr') ? 'fr' : 'en',
  unit: 'kg',
  defaultRest: 180,
  sound: true,
  theme: 'light',
};

let _cache = null;

export async function loadSettings() {
  const rows = await getAll('settings');
  const map = { ...DEFAULTS };
  for (const r of rows) map[r.key] = r.value;
  _cache = map;
  return map;
}

export function getSettings() { return _cache || { ...DEFAULTS }; }

export async function setSetting(key, value) {
  await put('settings', { key, value });
  if (_cache) _cache[key] = value;
}

export function t(key) {
  const lang = getSettings().language || 'en';
  const dict = window.__I18N__[lang] || window.__I18N__.en;
  const parts = key.split('.');
  let cur = dict;
  for (const p of parts) { if (cur && typeof cur === 'object' && p in cur) cur = cur[p]; else { cur = null; break; } }
  if (cur == null) {
    // fallback en
    let en = window.__I18N__.en;
    for (const p of parts) { if (en && typeof en === 'object' && p in en) en = en[p]; else { en = null; break; } }
    return en != null ? en : key;
  }
  return cur;
}

export function muscleLabel(m) {
  const lang = getSettings().language || 'en';
  const dict = window.__I18N__[lang]?.muscles || {};
  return dict[m] || m;
}

export function toDisplayWeight(kg) {
  const s = getSettings();
  if (kg == null || kg === '' || isNaN(Number(kg))) return '';
  const v = Number(kg);
  if (s.unit === 'lb') return +(v * 2.2046226218).toFixed(2);
  return +v.toFixed(2);
}
export function toKg(value) {
  const s = getSettings();
  if (value == null || value === '' || isNaN(Number(value))) return null;
  const v = Number(value);
  if (s.unit === 'lb') return +(v / 2.2046226218).toFixed(4);
  return +v.toFixed(4);
}
export function unitLabel() { return getSettings().unit || 'kg'; }

export function fmtDate(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  const lang = getSettings().language || 'en';
  return d.toLocaleDateString(lang === 'fr' ? 'fr-FR' : 'en-GB', { day:'2-digit', month:'short', year:'numeric' });
}
export function fmtDateShort(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  const lang = getSettings().language || 'en';
  return d.toLocaleDateString(lang === 'fr' ? 'fr-FR' : 'en-GB', { day:'2-digit', month:'short' });
}
export function todayISO() {
  const d = new Date();
  const off = d.getTimezoneOffset();
  const local = new Date(d.getTime() - off*60000);
  return local.toISOString().slice(0,10);
}
export function isoDate(d) {
  const off = d.getTimezoneOffset();
  const local = new Date(d.getTime() - off*60000);
  return local.toISOString().slice(0,10);
}
