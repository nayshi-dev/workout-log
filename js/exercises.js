import { getAll, get, put, del, uid } from './db.js';
import { EXERCISES } from './data/exercises.js';
import { LEGACY_ALIASES } from './data/aliases.js';

export function resolveExerciseId(id) {
  return LEGACY_ALIASES[id] || id;
}

// Support both legacy (free-exercise-db) and GymVisual dataset
const LEGACY_IMAGE_BASE = 'https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/exercises/';

let _all = null;

export async function getAllExercises() {
  if (_all) return _all;
  const customs = await getAll('customExercises');
  const base = EXERCISES.map(e => ({ ...e, _source: 'base' }));
  const cust = customs.map(e => ({ ...e, _source: 'custom' }));
  _all = [...cust.sort((a,b)=> (a.name||'').localeCompare(b.name||'')), ...base];
  return _all;
}

export async function refreshExercises() { _all = null; return getAllExercises(); }

export function getExerciseByIdSync(id) {
  if (!_all) return null;
  const rid = resolveExerciseId(id);
  return _all.find(e => e.id === rid) || null;
}

export async function getExerciseById(id) {
  const all = await getAllExercises();
  const rid = resolveExerciseId(id);
  return all.find(e => e.id === rid) || null;
}

export function exerciseImageUrl(ex, index=0) {
  if (!ex) return null;
  if (ex.imageData) return ex.imageData;
  if (ex.images && ex.images.length > 0) {
    const img = ex.images[index % ex.images.length];
    if (!img) return null;
    if (img.startsWith('http') || img.startsWith('data:')) return img;
    return LEGACY_IMAGE_BASE + img.replace(/^\//,'');
  }
  return null;
}

export function exerciseThumbUrl(ex) {
  if (!ex) return null;
  if (ex.imageData) return ex.imageData;
  if (ex.thumbnail) return ex.thumbnail;
  return exerciseGifUrl(ex) || exerciseImageUrl(ex, 0);
}

export function exerciseGifUrl(ex) {
  if (!ex) return null;
  if (ex.gifData) return ex.gifData;
  if (ex.gif && (ex.gif.startsWith('http') || ex.gif.startsWith('data:'))) return ex.gif;
  // for GymVisual dataset, gif is also in images[0]
  if (ex.source === 'gymvisual' && ex.images && ex.images[0]) return ex.images[0];
  return null;
}

export function getInstructions(ex, lang='en') {
  if (!ex) return [];
  const ins = ex.instructions;
  if (Array.isArray(ins)) return ins;
  if (ins && typeof ins === 'object') {
    return ins[lang] || ins.en || ins.fr || [];
  }
  return [];
}

export async function saveCustomExercise(data) {
  const ex = {
    id: data.id || ('custom-' + uid()),
    name: data.name,
    force: data.force || null,
    level: data.level || null,
    mechanic: data.mechanic || null,
    equipment: data.equipment || 'body only',
    primary: data.primary || [],
    secondary: data.secondary || [],
    instructions: data.instructions || [],
    category: data.category || 'strength',
    images: [],
    imageData: data.imageData || null, // single image/gif dataURL
    gifData: data.gifData || null,
    _source: 'custom'
  };
  // if gif provided, store as gifData
  if (ex.imageData && ex.imageData.startsWith('data:image/gif')) {
    ex.gifData = ex.imageData;
  }
  await put('customExercises', ex);
  _all = null;
  return ex;
}

export async function deleteCustomExercise(id) {
  await del('customExercises', id);
  _all = null;
}

export function getMuscleGroups(list) {
  const s = new Set();
  for (const e of list) for (const m of (e.primary||[])) s.add(m);
  return Array.from(s).sort();
}
export function getEquipmentList(list) {
  const s = new Set();
  for (const e of list) if (e.equipment) s.add(e.equipment);
  return Array.from(s).sort();
}
export function getCategories(list) {
  const s = new Set();
  for (const e of list) if (e.category) s.add(e.category);
  return Array.from(s).sort();
}
