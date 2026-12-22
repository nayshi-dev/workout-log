export const DB_NAME = 'workout-log-db';
export const DB_VER = 1;

function openDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VER);
    req.onupgradeneeded = (e) => {
      const db = req.result;
      if (!db.objectStoreNames.contains('templates')) {
        const s = db.createObjectStore('templates', { keyPath: 'id' });
        s.createIndex('updatedAt', 'updatedAt');
      }
      if (!db.objectStoreNames.contains('sessions')) {
        const s = db.createObjectStore('sessions', { keyPath: 'id' });
        s.createIndex('date', 'date');
        s.createIndex('templateId', 'templateId');
      }
      if (!db.objectStoreNames.contains('weights')) {
        const s = db.createObjectStore('weights', { keyPath: 'id' });
        s.createIndex('date', 'date');
      }
      if (!db.objectStoreNames.contains('customExercises')) {
        db.createObjectStore('customExercises', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('settings')) {
        db.createObjectStore('settings', { keyPath: 'key' });
      }
      // active session (single)
      if (!db.objectStoreNames.contains('active')) {
        db.createObjectStore('active', { keyPath: 'key' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

let _dbp;
export function db() { if (!_dbp) _dbp = openDB(); return _dbp; }

async function tx(store, mode, fn) {
  const d = await db();
  return new Promise((resolve, reject) => {
    const t = d.transaction(store, mode);
    const s = t.objectStore(store);
    const r = fn(s);
    t.oncomplete = () => resolve(r && r._result !== undefined ? r._result : r);
    t.onerror = () => reject(t.error);
  });
}

function reqToPromise(r) { return new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }); }

export async function getAll(store) {
  const d = await db();
  return reqToPromise(d.transaction(store).objectStore(store).getAll());
}
export async function get(store, key) {
  const d = await db();
  return reqToPromise(d.transaction(store).objectStore(store).get(key));
}
export async function put(store, val) {
  const d = await db();
  return reqToPromise(d.transaction(store, 'readwrite').objectStore(store).put(val));
}
export async function del(store, key) {
  const d = await db();
  return reqToPromise(d.transaction(store, 'readwrite').objectStore(store).delete(key));
}
export async function clear(store) {
  const d = await db();
  return reqToPromise(d.transaction(store, 'readwrite').objectStore(store).clear());
}
export async function getAllByIndex(store, indexName) {
  const d = await db();
  return reqToPromise(d.transaction(store).objectStore(store).index(indexName).getAll());
}

export function uid() {
  return Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 9);
}
