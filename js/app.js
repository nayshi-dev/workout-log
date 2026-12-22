import { I18N } from './i18n.js';
import { db, getAll, get, put, del, uid } from './db.js';
import { loadSettings, getSettings, setSetting, t, muscleLabel, toDisplayWeight, toKg, unitLabel, fmtDate, fmtDateShort, todayISO, isoDate } from './state.js';
import { getAllExercises, getExerciseById, exerciseImageUrl, exerciseThumbUrl, exerciseGifUrl, saveCustomExercise, getMuscleGroups, getEquipmentList, getCategories, getInstructions, resolveExerciseId } from './exercises.js';
import { esc, qs, qsa, toast, openModal, confirmDialog, fmtDuration, fmtMinSec } from './ui.js';
import { startRest, skipRest, initTimerUI } from './timer.js';
import { muscleMapSVG, muscleLegendHTML } from './anatomy.js';

window.__I18N__ = I18N;

let allExercises = [];
let activeSession = null; // in-memory mirror

/* ---------- helpers ---------- */
function setTitle(key, fallback) {
  const el = document.getElementById('pageTitle');
  el.textContent = t(key) || fallback || '';
  document.title = (t(key) || fallback || 'Workout') + ' - ' + t('appName');
}
function setActions(html='') { document.getElementById('topbarActions').innerHTML = html; }
function content(html) { document.getElementById('content').innerHTML = html; }
function getRoute() {
  const h = location.hash.replace(/^#\/?/, '') || 'workouts';
  const [path, query] = h.split('?');
  const params = new URLSearchParams(query || '');
  return { path: path.replace(/\/$/,''), params };
}
function navTo(hash) { location.hash = hash; }

function applyI18n() {
  qsa('[data-i18n]').forEach(el => { const k = el.getAttribute('data-i18n'); el.textContent = t(k); });
  document.getElementById('brandName').textContent = t('appName');
  document.documentElement.lang = getSettings().language || 'en';
}

function applyTheme() {
  const dark = getSettings().theme === 'dark';
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', dark ? '#0d1117' : '#111827');
  try { localStorage.setItem('workout-log-theme', dark ? 'dark' : 'light'); } catch (_) {}
}

function exName(id) {
  const ex = exById(id);
  return ex ? ex.name : id;
}
function exById(id) { const rid = resolveExerciseId(id); return allExercises.find(e => e.id === rid) || null; }

function defaultSets() {
  return [1,2,3].map(n => ({ n, repsMin: null, repsMax: null, targetWeight: null }));
}

function formatTarget(set, unit) {
  const parts = [];
  const repTarget = formatRepTarget(set);
  if (repTarget) parts.push(`${repTarget} reps`);
  if (set.targetWeight != null && set.targetWeight !== '') {
    const disp = toDisplayWeight(set.targetWeight);
    if (disp !== '') parts.push(`${disp} ${unit}`);
  }
  return parts.join(' · ');
}

function formatRepTarget(set) {
  if (set.repsMin != null || set.repsMax != null) {
    if (set.repsMin != null && set.repsMax != null) return `${set.repsMin}-${set.repsMax}`;
    if (set.repsMin != null) return `${set.repsMin}+`;
    return `≤${set.repsMax}`;
  }
  return '';
}

async function refreshActiveBadge() {
  const a = await get('active', 'current');
  activeSession = a ? a.value : null;
  const badge = document.getElementById('activeBadge');
  if (badge) badge.hidden = !activeSession;
}
/* ---------- WORKOUTS (templates + history) ---------- */
async function renderWorkouts() {
  setTitle('workouts.title', 'Workouts');
  setActions(`<button class="btn btn-primary" id="btnNewTemplate">
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 5v14M5 12h14"/></svg>
    <span>${esc(t('workouts.newTemplate'))}</span></button>`);

  const templates = (await getAll('templates')).sort((a,b)=>(b.updatedAt||b.createdAt||'').localeCompare(a.updatedAt||a.createdAt||''));
  const sessions = (await getAll('sessions')).sort((a,b)=>(b.date||'').localeCompare(a.date||''));

  const tplHtml = templates.length ? `
    <div class="template-list">
      ${templates.map(tpl => {
        const nEx = (tpl.exercises||[]).length;
        const nSets = (tpl.exercises||[]).reduce((a,e)=>a+(e.sets||[]).length,0);
        const last = sessions.find(s => s.templateId === tpl.id);
        return `
        <div class="card template-card">
          <div class="template-card-top">
            <div style="min-width:0">
              <h3 class="template-name">${esc(tpl.name || t('builder.namePh'))}</h3>
              <div class="template-meta">
                <span>${nEx} ${esc(t('workouts.exercises'))}</span>
                <span>${nSets} ${esc(t('workouts.sets'))}</span>
              </div>
              ${last ? `<div class="template-meta" style="margin-top:4px"><span>${esc(t('workouts.lastDone'))}: ${esc(fmtDateShort(last.date))}</span></div>` : ''}
            </div>
            <div class="row" style="gap:2px;flex-shrink:0">
              <button class="icon-btn" data-edit="${esc(tpl.id)}" title="${esc(t('workouts.edit'))}">
                <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 20h4l10.2-10.2a1 1 0 0 0 0-1.4l-2.6-2.6a1 1 0 0 0-1.4 0L4 16v4Z"/></svg>
              </button>
              <button class="icon-btn" data-dup="${esc(tpl.id)}" title="${esc(t('workouts.duplicate'))}">
                <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="9" y="9" width="10" height="10" rx="2"/><path d="M7 15H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h7a2 2 0 0 1 2 2v1"/></svg>
              </button>
              <button class="icon-btn danger" data-del="${esc(tpl.id)}" title="${esc(t('workouts.delete'))}">
                <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M5 7h14M9 7V5h6v2M8 7l1 12h6l1-12"/></svg>
              </button>
            </div>
          </div>
          <div class="template-actions">
            <button class="btn btn-primary" data-start="${esc(tpl.id)}">
              <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><path d="M8 5l11 7-11 7z"/></svg>
              ${esc(t('workouts.start'))}
            </button>
          </div>
        </div>`;
      }).join('')}
    </div>` : `<div class="empty"><div class="empty-title">${esc(t('workouts.noTemplates'))}</div></div>`;

  const histHtml = sessions.length ? `
    <div class="history-list">
      ${sessions.slice(0,30).map(s => {
        const nSets = (s.exercises||[]).reduce((a,e)=>a+(e.sets||[]).filter(x=>x.doneAt).length,0);
        return `
        <div class="history-item">
          <div class="history-main">
            <p class="history-name">${esc(s.name || t('session.title'))}</p>
            <div class="history-meta">${esc(fmtDate(s.date))} · ${nSets} ${esc(t('workouts.sets'))}</div>
          </div>
          <div class="history-actions">
            <button class="btn btn-sm" data-repeat="${esc(s.id)}">${esc(t('workouts.repeat'))}</button>
          </div>
        </div>`;
      }).join('')}
    </div>` : `<div class="empty"><div class="empty-title">${esc(t('workouts.noHistory'))}</div></div>`;

  content(`
    <div class="section-head">
      <div>
        <h2 class="section-title">${esc(t('workouts.templates'))}</h2>
      </div>
    </div>
    ${tplHtml}
    <div class="section-head" style="margin-top:28px">
      <div>
        <h2 class="section-title">${esc(t('workouts.history'))}</h2>
      </div>
    </div>
    ${histHtml}
  `);

  qs('#btnNewTemplate').addEventListener('click', () => navTo('#/workout/new'));
  qsa('[data-edit]').forEach(b => b.addEventListener('click', () => navTo(`#/workout/edit?id=${b.dataset.edit}`)));
  qsa('[data-dup]').forEach(b => b.addEventListener('click', () => duplicateTemplate(b.dataset.dup)));
  qsa('[data-del]').forEach(b => b.addEventListener('click', () => deleteTemplate(b.dataset.del)));
  qsa('[data-start]').forEach(b => b.addEventListener('click', () => startSessionFromTemplate(b.dataset.start)));
  qsa('[data-repeat]').forEach(b => b.addEventListener('click', () => startSessionFromHistory(b.dataset.repeat)));
}

async function duplicateTemplate(id) {
  const tpl = await get('templates', id);
  if (!tpl) return;
  const copy = JSON.parse(JSON.stringify(tpl));
  copy.id = uid();
  copy.name = tpl.name + ' (copy)';
  copy.createdAt = new Date().toISOString();
  copy.updatedAt = copy.createdAt;
  await put('templates', copy);
  toast(t('common.ok'));
  renderWorkouts();
}

async function deleteTemplate(id) {
  const ok = await confirmDialog({ title: t('workouts.delete'), message: t('workouts.confirmDelete'), okText: t('common.delete'), cancelText: t('common.cancel'), danger:true });
  if (!ok) return;
  await del('templates', id);
  renderWorkouts();
}

async function startSessionFromTemplate(templateId) {
  const tpl = await get('templates', templateId);
  if (!tpl) return;
  const session = {
    id: uid(),
    templateId: tpl.id,
    name: tpl.name,
    date: new Date().toISOString(),
    startedAt: new Date().toISOString(),
    finishedAt: null,
    notes: '',
    exercises: (tpl.exercises || []).map(e => ({
      exerciseId: e.exerciseId,
      restSec: e.restSec ?? null,
      sets: (e.sets || []).map((s, i) => ({
        n: i+1,
        targetRepsMin: s.repsMin ?? null,
        targetRepsMax: s.repsMax ?? null,
        targetWeight: s.targetWeight ?? null,
        weight: s.targetWeight != null ? toDisplayWeight(s.targetWeight) : '',
        reps: '',
        doneAt: null
      }))
    }))
  };
  activeSession = session;
  await put('active', { key: 'current', value: session });
  await refreshActiveBadge();
  navTo('#/session');
}

async function startSessionFromHistory(sessionId) {
  const old = await get('sessions', sessionId);
  if (!old) return;
  const session = {
    id: uid(),
    templateId: old.templateId || null,
    name: old.name,
    date: new Date().toISOString(),
    startedAt: new Date().toISOString(),
    finishedAt: null,
    notes: '',
    exercises: (old.exercises || []).map(e => ({
      exerciseId: e.exerciseId,
      restSec: e.restSec ?? null,
      sets: (e.sets || []).map((s, i) => {
        const w = (s.weightKg != null && s.weightKg !== '') ? toDisplayWeight(s.weightKg)
          : (s.weight !== '' && s.weight != null ? s.weight
          : (s.targetWeight != null ? toDisplayWeight(s.targetWeight) : ''));
        return {
          n: i+1,
          targetRepsMin: s.targetRepsMin ?? null,
          targetRepsMax: s.targetRepsMax ?? null,
          targetWeight: s.targetWeight ?? null,
          weight: w,
          reps: (s.reps ?? '') === 0 ? 0 : (s.reps ?? ''),
          doneAt: null
        };
      })
    }))
  };
  activeSession = session;
  await put('active', { key: 'current', value: session });
  await refreshActiveBadge();
  navTo('#/session');
}
/* ---------- BUILDER ---------- */
let builderState = null;

async function renderBuilder(params) {
  const id = params.get('id');
  const editing = !!id;
  let tpl = null;
  if (editing) tpl = await get('templates', id);
  if (editing && !tpl) { navTo('#/workouts'); return; }

  builderState = tpl ? JSON.parse(JSON.stringify(tpl)) : {
    id: uid(),
    name: '',
    notes: '',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    exercises: []
  };
  // normalize
  builderState.exercises = (builderState.exercises || []).map(e => ({
    exerciseId: e.exerciseId,
    restSec: e.restSec ?? null,
    sets: (e.sets && e.sets.length ? e.sets : defaultSets()).map((s,i)=>({
      n:i+1,
      repsMin: s.repsMin ?? null,
      repsMax: s.repsMax ?? null,
      targetWeight: s.targetWeight ?? null
    }))
  }));

  setTitle(editing ? 'builder.titleEdit' : 'builder.titleNew', editing ? 'Edit Workout' : 'New Workout');
  setActions('');

  renderBuilderBody();
}

function renderBuilderBody() {
  const unit = unitLabel();
  const rows = builderState.exercises.map((ex, exIdx) => {
    const meta = exById(ex.exerciseId);
    const name = meta ? meta.name : ex.exerciseId;
    const muscle = meta && meta.primary && meta.primary[0] ? muscleLabel(meta.primary[0]) : '';
    const restVal = ex.restSec ?? '';
    return `
    <div class="exercise-block" data-ex-idx="${exIdx}">
      <div class="exercise-block-head">
        <div style="flex:1;min-width:180px">
          <div class="exercise-block-name">${esc(name)}</div>
          ${muscle ? `<div class="exercise-block-muscle">${esc(muscle)}</div>` : ''}
        </div>
        <div class="rest-field">
          <label>${esc(t('builder.restSec'))}</label>
          <input class="input input-sm" type="number" min="0" step="15" placeholder="${getSettings().defaultRest}" value="${esc(restVal)}" data-rest="${exIdx}">
        </div>
        <button class="icon-btn danger" data-remove-ex="${exIdx}" title="${esc(t('builder.remove'))}">
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M6 6l12 12M18 6 6 18"/></svg>
        </button>
      </div>
      <div style="overflow:auto">
        <table class="sets-table">
          <thead>
            <tr>
              <th class="col-num">${esc(t('builder.set'))}</th>
              <th>${esc(t('builder.repMin'))}</th>
              <th>${esc(t('builder.repMax'))}</th>
              <th>${esc(t('builder.weight'))} (${esc(unit)})</th>
              <th class="col-action"></th>
            </tr>
          </thead>
          <tbody>
            ${(ex.sets||[]).map((s, sIdx) => `
              <tr>
                <td class="set-num">${sIdx+1}</td>
                <td><input class="set-input" type="number" min="0" inputmode="numeric" value="${s.repsMin ?? ''}" data-field="repsMin" data-ex="${exIdx}" data-set="${sIdx}" placeholder="-"></td>
                <td><input class="set-input" type="number" min="0" inputmode="numeric" value="${s.repsMax ?? ''}" data-field="repsMax" data-ex="${exIdx}" data-set="${sIdx}" placeholder="-"></td>
                <td><input class="set-input" type="number" min="0" step="0.5" inputmode="decimal" value="${s.targetWeight != null ? toDisplayWeight(s.targetWeight) : ''}" data-field="targetWeight" data-ex="${exIdx}" data-set="${sIdx}" placeholder="${esc(unit)}"></td>
                <td class="col-action">
                  <button class="icon-btn danger" data-remove-set="${exIdx}:${sIdx}" title="${esc(t('common.delete'))}">
                    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M5 7h14M10 11v5M14 11v5M8 7l1 11h6l1-11M9 7V5h6v2"/></svg>
                  </button>
                </td>
              </tr>`).join('')}
          </tbody>
        </table>
      </div>
      <div class="exercise-block-foot">
        <button class="btn btn-sm" data-add-set="${exIdx}">+ ${esc(t('session.addSet'))}</button>
      </div>
    </div>`;
  }).join('');

  content(`
    <div class="card card-pad builder-top">
      <div class="field">
        <label for="tplName">${esc(t('builder.name'))}</label>
        <input class="input" id="tplName" type="text" placeholder="${esc(t('builder.namePh'))}" value="${esc(builderState.name)}">
      </div>
    </div>

    <div class="section-head">
      <h2 class="section-title">${esc(t('nav.exercises'))}</h2>
    </div>

    <div id="builderExercises">
      ${rows || `<div class="empty"><div class="empty-title">${esc(t('builder.noExercises'))}</div></div>`}
    </div>

    <div class="bottom-actions" style="margin-top:14px">
      <button class="btn" id="builderAddExercise">+ ${esc(t('builder.addExercise'))}</button>
    </div>

    <div class="bottom-actions-row" style="margin-top:16px">
      <button class="btn btn-primary" id="builderSaveBottom">${esc(t('builder.save'))}</button>
      <button class="btn" id="builderCancelBottom">${esc(t('builder.cancel'))}</button>
    </div>
  `);

  qs('#tplName').addEventListener('input', e => { builderState.name = e.target.value; });
  qs('#builderAddExercise').addEventListener('click', openExercisePickerForBuilder);
  qs('#builderSaveBottom').addEventListener('click', saveBuilder);
  qs('#builderCancelBottom').addEventListener('click', () => navTo('#/workouts'));

  qsa('[data-rest]').forEach(inp => inp.addEventListener('input', e => {
    const idx = Number(e.target.dataset.rest);
    const v = e.target.value;
    builderState.exercises[idx].restSec = v === '' ? null : Math.max(0, Number(v));
  }));
  qsa('[data-field]').forEach(inp => inp.addEventListener('input', e => {
    const ex = Number(e.target.dataset.ex);
    const si = Number(e.target.dataset.set);
    const field = e.target.dataset.field;
    const v = e.target.value;
    if (field === 'targetWeight') builderState.exercises[ex].sets[si].targetWeight = v === '' ? null : toKg(v);
    else {
      const value = v === '' ? null : Number(v);
      const exercise = builderState.exercises[ex];
      exercise.sets[si][field] = value;
      if (si === 0 && (field === 'repsMin' || field === 'repsMax')) {
        exercise.sets.slice(1).forEach((set, index) => {
          set[field] = value;
          const peer = qs(`[data-field="${field}"][data-ex="${ex}"][data-set="${index + 1}"]`);
          if (peer) peer.value = v;
        });
      }
    }
  }));
  qsa('[data-remove-ex]').forEach(btn => btn.addEventListener('click', () => {
    builderState.exercises.splice(Number(btn.dataset.removeEx), 1);
    renderBuilderBody();
  }));
  qsa('[data-add-set]').forEach(btn => btn.addEventListener('click', () => {
    const ex = builderState.exercises[Number(btn.dataset.addSet)];
    const last = ex.sets[ex.sets.length-1] || { repsMin:null, repsMax:null, targetWeight:null };
    ex.sets.push({ n: ex.sets.length+1, repsMin:last.repsMin, repsMax:last.repsMax, targetWeight:last.targetWeight });
    renderBuilderBody();
  }));
  qsa('[data-remove-set]').forEach(btn => btn.addEventListener('click', () => {
    const [exIdx, sIdx] = btn.dataset.removeSet.split(':').map(Number);
    const ex = builderState.exercises[exIdx];
    if (ex.sets.length <= 1) return;
    ex.sets.splice(sIdx, 1);
    ex.sets.forEach((s,i)=>s.n=i+1);
    renderBuilderBody();
  }));
}

function openExercisePickerForBuilder() {
  openExercisePicker((exercise) => {
    builderState.exercises.push({
      exerciseId: exercise.id,
      restSec: null,
      sets: defaultSets()
    });
    renderBuilderBody();
  });
}

async function saveBuilder() {
  const name = (builderState.name || '').trim();
  if (!name) { toast(t('builder.namePh')); qs('#tplName')?.focus(); return; }
  builderState.name = name;
  builderState.updatedAt = new Date().toISOString();
  if (!builderState.createdAt) builderState.createdAt = builderState.updatedAt;
  // reindex sets
  builderState.exercises.forEach(ex => { (ex.sets||[]).forEach((s,i)=>{ s.n=i+1; }); });
  await put('templates', builderState);
  toast(t('common.ok'));
  navTo('#/workouts');
}
/* ---------- SESSION (active log) ---------- */
async function renderSession() {
  await refreshActiveBadge();
  const s = activeSession || (await get('active','current'))?.value || null;
  activeSession = s;

  setTitle('session.title', 'Session');
  if (!s) {
    setActions('');
    content(`<div class="empty">
      <div class="empty-title">${esc(t('session.empty'))}</div>
      <div style="margin-top:14px"><button class="btn btn-primary" id="goWorkouts">${esc(t('nav.workouts'))}</button></div>
    </div>`);
    qs('#goWorkouts').addEventListener('click', ()=>navTo('#/workouts'));
    return;
  }

  setActions('');
  renderSessionBody();
}

function calcElapsed(startedAt) {
  if (!startedAt) return '';
  const ms = Date.now() - new Date(startedAt).getTime();
  const totalMin = Math.max(0, Math.floor(ms/60000));
  const h = Math.floor(totalMin/60);
  const m = totalMin % 60;
  if (h > 0) return `${h}h ${String(m).padStart(2,'0')}m`;
  return `${m} min`;
}

async function persistActive() {
  if (activeSession) await put('active', { key:'current', value: activeSession });
}

function renderSessionBody() {
  const s = activeSession;
  if (!s) return;
  const unit = unitLabel();
  const elapsed = calcElapsed(s.startedAt);

  const exHtml = (s.exercises||[]).map((ex, exIdx) => {
    const meta = exById(ex.exerciseId);
    const name = meta ? meta.name : ex.exerciseId;
    const restLabel = ex.restSec != null ? fmtMinSec(ex.restSec) : fmtMinSec(getSettings().defaultRest);
    return `
    <div class="session-exercise" data-ex-idx="${exIdx}">
      <div class="session-exercise-head">
        <div>
          <div class="session-exercise-name">${esc(name)}</div>
          <div class="small muted" style="margin-top:2px">${esc(t('session.rest'))}: ${esc(restLabel)}</div>
        </div>
        <div class="session-exercise-target">
          <button class="icon-btn danger" data-s-remove-ex="${exIdx}" title="${esc(t('session.removeExercise'))}">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M6 6l12 12M18 6 6 18"/></svg>
          </button>
        </div>
      </div>
      <div style="overflow:auto">
        <table class="sets-table log-table">
          <thead>
            <tr>
              <th class="col-num">${esc(t('session.set'))}</th>
              <th class="hide-mobile">${esc(t('session.target'))}</th>
              <th>${esc(t('session.weight'))} (${esc(unit)})</th>
              <th>${esc(t('session.reps'))}</th>
              <th class="col-check">${esc(t('session.done'))}</th>
              <th class="col-action"></th>
            </tr>
          </thead>
          <tbody>
            ${(ex.sets||[]).map((set, sIdx) => {
              const target = formatTarget({repsMin:set.targetRepsMin, repsMax:set.targetRepsMax, targetWeight:set.targetWeight}, unit);
              const done = !!set.doneAt;
              return `
              <tr class="${done ? 'set-done-row' : ''}">
                <td class="set-num">${sIdx+1}</td>
                <td class="hide-mobile small muted">${esc(target || '-')}</td>
                <td><input class="set-input" type="number" min="0" step="0.5" inputmode="decimal" value="${esc(set.weight ?? '')}" data-s-field="weight" data-ex="${exIdx}" data-set="${sIdx}" placeholder="${esc(unit)}"></td>
                <td><input class="set-input" type="number" min="0" inputmode="numeric" value="${esc(set.reps ?? '')}" data-s-field="reps" data-ex="${exIdx}" data-set="${sIdx}" placeholder="${esc(formatRepTarget(set) || '0')}"></td>
                <td class="col-check">
                  <button class="check-btn ${done ? 'done' : ''}" data-check="${exIdx}:${sIdx}" aria-label="${esc(t('session.done'))}" aria-pressed="${done ? 'true':'false'}">
                    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>
                  </button>
                </td>
                <td class="col-action">
                  <button class="icon-btn danger" data-s-remove-set="${exIdx}:${sIdx}" title="${esc(t('common.delete'))}">
                    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M5 7h14M10 11v5M14 11v5M8 7l1 11h6l1-11M9 7V5h6v2"/></svg>
                  </button>
                </td>
              </tr>`;
            }).join('')}
          </tbody>
        </table>
      </div>
      <div class="exercise-block-foot">
        <button class="btn btn-sm" data-s-add-set="${exIdx}">+ ${esc(t('session.addSet'))}</button>
      </div>
    </div>`;
  }).join('');

  content(`
    <div class="session-head">
      <div>
        <h2 class="session-title">${esc(s.name || t('session.title'))}</h2>
        <div class="session-meta">${esc(fmtDate(s.date))} · ${esc(t('session.elapsed'))}: <span id="elapsedTime">${esc(elapsed)}</span></div>
      </div>
    </div>

    <div id="sessionExercises">
      ${exHtml || `<div class="empty"><div class="empty-title">${esc(t('builder.noExercises'))}</div></div>`}
    </div>

    <div class="bottom-actions" style="margin-top:14px">
      <button class="btn" id="sessionAddExBottom">+ ${esc(t('session.addExercise'))}</button>
    </div>

    <div class="bottom-actions-row" style="margin-top:16px">
      <button class="btn btn-primary" id="sessionFinishBottom">${esc(t('session.finish'))}</button>
    </div>
  `);

  // wire
  qs('#sessionAddExBottom').addEventListener('click', () => openExercisePicker((exercise) => {
    activeSession.exercises.push({
      exerciseId: exercise.id,
      restSec: null,
      sets: [1,2,3].map(n => ({ n, targetRepsMin:null, targetRepsMax:null, targetWeight:null, weight:'', reps:'', doneAt:null }))
    });
    persistActive();
    renderSessionBody();
  }));
  qs('#sessionFinishBottom').addEventListener('click', finishSession);

  qsa('[data-s-field]').forEach(inp => inp.addEventListener('input', e => {
    const ex = Number(e.target.dataset.ex);
    const si = Number(e.target.dataset.set);
    const field = e.target.dataset.sField;
    activeSession.exercises[ex].sets[si][field] = e.target.value;
    persistActive();
  }));

  qsa('[data-check]').forEach(btn => btn.addEventListener('click', () => {
    const [exIdx, sIdx] = btn.dataset.check.split(':').map(Number);
    toggleSetDone(exIdx, sIdx);
  }));

  qsa('[data-s-add-set]').forEach(btn => btn.addEventListener('click', () => {
    const ex = activeSession.exercises[Number(btn.dataset.sAddSet)];
    const last = ex.sets[ex.sets.length-1] || {};
    ex.sets.push({ n: ex.sets.length+1, targetRepsMin:last.targetRepsMin ?? null, targetRepsMax:last.targetRepsMax ?? null, targetWeight:last.targetWeight ?? null, weight:last.weight ?? '', reps:last.reps ?? '', doneAt:null });
    persistActive();
    renderSessionBody();
  }));

  qsa('[data-s-remove-set]').forEach(btn => btn.addEventListener('click', () => {
    const [exIdx, sIdx] = btn.dataset.sRemoveSet.split(':').map(Number);
    const ex = activeSession.exercises[exIdx];
    if (ex.sets.length <= 1) return;
    ex.sets.splice(sIdx, 1);
    ex.sets.forEach((s,i)=>s.n=i+1);
    persistActive();
    renderSessionBody();
  }));

  qsa('[data-s-remove-ex]').forEach(btn => btn.addEventListener('click', async () => {
    const idx = Number(btn.dataset.sRemoveEx);
    const ok = await confirmDialog({ title: t('session.removeExercise'), message: exName(activeSession.exercises[idx].exerciseId), okText: t('common.delete'), cancelText: t('common.cancel'), danger:true });
    if (!ok) return;
    activeSession.exercises.splice(idx,1);
    persistActive();
    renderSessionBody();
  }));
}

function toggleSetDone(exIdx, sIdx) {
  const ex = activeSession.exercises[exIdx];
  const set = ex.sets[sIdx];
  if (!set) return;
  const wasDone = !!set.doneAt;
  if (wasDone) {
    set.doneAt = null;
    persistActive();
    renderSessionBody();
    return;
  }
  // mark done
  set.doneAt = new Date().toISOString();
  persistActive();
  renderSessionBody();
  // start rest timer (per exercise, else default)
  const restSec = (ex.restSec != null && ex.restSec !== '') ? Number(ex.restSec) : getSettings().defaultRest;
  startRest(restSec);
}

async function finishSession() {
  if (!activeSession) return;
  const ok = await confirmDialog({ title: t('session.finish'), message: t('session.confirmFinish'), okText: t('common.confirm'), cancelText: t('common.cancel') });
  if (!ok) return;
  activeSession.finishedAt = new Date().toISOString();
  activeSession.date = activeSession.finishedAt;
  // normalize weights/reps for storage
  for (const ex of (activeSession.exercises||[])) {
    for (const set of (ex.sets||[])) {
      if (set.weight !== '' && set.weight != null) {
        const kg = toKg(set.weight);
        set.weightKg = kg;
        set.weight = Number(set.weight);
      } else {
        set.weightKg = null;
        set.weight = '';
      }
      if (set.reps !== '' && set.reps != null) set.reps = Number(set.reps);
      else set.reps = '';
    }
  }
  await put('sessions', activeSession);
  await del('active', 'current');
  activeSession = null;
  await refreshActiveBadge();
  skipRest();
  toast(t('common.ok'));
  navTo('#/workouts');
}
/* ---------- EXERCISE PICKER ---------- */
function openExercisePicker(onPick) {
  let q = '';
  let muscle = '';
  const renderList = (overlay) => {
    const listEl = overlay.querySelector('#pickerList');
    let items = allExercises;
    if (muscle) items = items.filter(e => (e.primary||[]).includes(muscle) || (e.secondary||[]).includes(muscle));
    if (q) {
      const qq = q.toLowerCase();
      items = items.filter(e => (e.name||'').toLowerCase().includes(qq) || (e.primary||[]).some(m=>m.includes(qq)) || (e.equipment||'').toLowerCase().includes(qq));
    }
    items = items.slice(0, 120);
    listEl.innerHTML = items.map(e => {
      const img = exerciseThumbUrl(e);
      const anatomy = img ? '' : muscleMapSVG(e.primary||[], e.secondary||[]);
      return `
      <div class="picker-item" data-pick-id="${esc(e.id)}">
        <div class="picker-thumb">
          ${img ? `<img src="${esc(img)}" alt="${esc(e.name)}" loading="lazy" onerror="this.style.display='none';this.nextElementSibling.style.display='flex'"><div class="picker-thumb-fallback" style="display:none">${anatomy}</div>` : `<div class="picker-thumb-fallback">${anatomy}</div>`}
        </div>
        <div style="flex:1;min-width:0">
          <div class="picker-item-name">${esc(e.name)}</div>
          <div class="picker-item-meta">${esc((e.primary||[]).map(muscleLabel).join(', '))}${e._source==='custom' ? ' · ' + esc(t('exercises.custom')) : ''}</div>
        </div>
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" style="color:var(--muted)"><path d="M9 6l6 6-6 6"/></svg>
      </div>`;
    }).join('') || `<div class="empty" style="margin:8px 0"><div class="empty-title">${esc(t('exercises.noResults'))}</div></div>`;
    listEl.querySelectorAll('[data-pick-id]').forEach(el => el.addEventListener('click', () => {
      const ex = allExercises.find(x => x.id === el.dataset.pickId);
      if (ex) { onPick(ex); overlay.__close(); }
    }));
  };

  const muscles = getMuscleGroups(allExercises);
  const { close, el } = openModal({
    title: t('builder.addExercise'),
    content: `
      <div class="picker-search stack">
        <input class="input" id="pickerSearch" type="search" placeholder="${esc(t('exercises.search'))}">
        <select class="input" id="pickerMuscle">
          <option value="">${esc(t('exercises.allMuscles'))}</option>
          ${muscles.map(m=>`<option value="${esc(m)}">${esc(muscleLabel(m))}</option>`).join('')}
        </select>
      </div>
      <div class="picker-list" id="pickerList" style="margin-top:10px"></div>
    `,
    wide: false,
    onMount(overlay, closeFn) {
      overlay.__close = closeFn;
      const search = overlay.querySelector('#pickerSearch');
      const sel = overlay.querySelector('#pickerMuscle');
      search.addEventListener('input', e => { q = e.target.value; renderList(overlay); });
      sel.addEventListener('change', e => { muscle = e.target.value; renderList(overlay); });
      renderList(overlay);
      setTimeout(()=>search.focus(), 50);
    }
  });
  return { close, el };
}
/* ---------- EXERCISES CATALOG ---------- */
let exState = { q:'', muscle:'', equipment:'', category:'' };

async function renderExercises() {
  setTitle('exercises.title', 'Exercises');
  setActions(`<button class="btn btn-primary" id="btnCreateExercise">+ ${esc(t('exercises.create'))}</button>`);

  const muscles = getMuscleGroups(allExercises);
  const equipment = getEquipmentList(allExercises);
  const categories = getCategories(allExercises);

  const list = filterExercises();

  content(`
    <div class="exercise-toolbar">
      <div class="field search-field">
        <label>${esc(t('exercises.search'))}</label>
        <input class="input" id="exSearch" type="search" placeholder="${esc(t('exercises.search'))}" value="${esc(exState.q)}">
      </div>
      <div class="field">
        <label>${esc(t('exercises.primary'))}</label>
        <select class="input" id="exMuscle">
          <option value="">${esc(t('exercises.allMuscles'))}</option>
          ${muscles.map(m=>`<option value="${esc(m)}" ${exState.muscle===m?'selected':''}>${esc(muscleLabel(m))}</option>`).join('')}
        </select>
      </div>
      <div class="field">
        <label>${esc(t('exercises.equipment'))}</label>
        <select class="input" id="exEquip">
          <option value="">${esc(t('exercises.allEquipment'))}</option>
          ${equipment.map(m=>`<option value="${esc(m)}" ${exState.equipment===m?'selected':''}>${esc(m)}</option>`).join('')}
        </select>
      </div>
      <div class="field">
        <label>${esc(t('exercises.category'))}</label>
        <select class="input" id="exCat">
          <option value="">${esc(t('exercises.allCategories'))}</option>
          ${categories.map(m=>`<option value="${esc(m)}" ${exState.category===m?'selected':''}>${esc(m)}</option>`).join('')}
        </select>
      </div>
    </div>
    <div class="muted small" style="margin:0 0 14px 2px">${list.length} / ${allExercises.length}</div>
    <div class="exercise-grid" id="exerciseGrid">
      ${renderExerciseCards(list.slice(0, 120))}
    </div>
    ${list.length > 120 ? `<div style="margin-top:16px;text-align:center"><button class="btn" id="exLoadMore">Load more</button></div>` : ''}
  `);

  qs('#btnCreateExercise').addEventListener('click', openCreateExerciseModal);
  qs('#exSearch').addEventListener('input', e => { exState.q = e.target.value; rerenderExerciseGrid(); });
  qs('#exMuscle').addEventListener('change', e => { exState.muscle = e.target.value; rerenderExerciseGrid(); });
  qs('#exEquip').addEventListener('change', e => { exState.equipment = e.target.value; rerenderExerciseGrid(); });
  qs('#exCat').addEventListener('change', e => { exState.category = e.target.value; rerenderExerciseGrid(); });
  wireExerciseCards();
  const more = qs('#exLoadMore');
  if (more) more.addEventListener('click', () => {
    const grid = qs('#exerciseGrid');
    const shown = grid.querySelectorAll('[data-ex-id]').length;
    const list2 = filterExercises();
    grid.insertAdjacentHTML('beforeend', renderExerciseCards(list2.slice(shown, shown + 120)));
    if (shown + 120 >= list2.length) more.remove();
    wireExerciseCards();
  });
}

function filterExercises() {
  let items = allExercises;
  if (exState.muscle) items = items.filter(e => (e.primary||[]).includes(exState.muscle) || (e.secondary||[]).includes(exState.muscle));
  if (exState.equipment) items = items.filter(e => e.equipment === exState.equipment);
  if (exState.category) items = items.filter(e => e.category === exState.category);
  if (exState.q) {
    const q = exState.q.toLowerCase();
    items = items.filter(e => (e.name||'').toLowerCase().includes(q) || (e.primary||[]).some(m=>m.toLowerCase().includes(q)) || (e.secondary||[]).some(m=>m.toLowerCase().includes(q)) || (e.equipment||'').toLowerCase().includes(q));
  }
  return items;
}

function renderExerciseCards(list) {
  if (!list.length) return `<div class="empty" style="grid-column:1/-1"><div class="empty-title">${esc(t('exercises.noResults'))}</div></div>`;
  return list.map(e => {
    const prim = (e.primary||[])[0];
    const img = exerciseThumbUrl(e);
    const anatomy = muscleMapSVG(e.primary||[], e.secondary||[]);
    return `
    <div class="exercise-card" data-ex-id="${esc(e.id)}" tabindex="0" role="button">
      <div class="exercise-thumb">
        ${img ? `<img src="${esc(img)}" alt="${esc(e.name)}" loading="lazy" onerror="this.style.display='none';this.nextElementSibling.style.display='flex'"><div class="thumb-anatomy-fallback" style="display:none">${anatomy}</div>` : `<div class="thumb-anatomy-fallback">${anatomy}</div>`}
      </div>
      <div class="exercise-card-body">
        <p class="exercise-card-name">${esc(e.name)}</p>
        <div class="pill-row">
          ${prim ? `<span class="pill primary-muscle">${esc(muscleLabel(prim))}</span>` : ''}
          ${e._source==='custom' ? `<span class="pill custom">${esc(t('exercises.custom'))}</span>` : ''}
          ${e.equipment ? `<span class="pill">${esc(e.equipment)}</span>` : ''}
        </div>
      </div>
    </div>`;
  }).join('');
}

function wireExerciseCards() {
  qsa('[data-ex-id]').forEach(card => {
    const handler = () => openExerciseDetail(card.dataset.exId);
    card.addEventListener('click', handler);
    card.addEventListener('keydown', (e)=>{ if(e.key==='Enter'||e.key===' ') { e.preventDefault(); handler(); } });
  });
}

function rerenderExerciseGrid() {
  const list = filterExercises();
  const grid = qs('#exerciseGrid');
  if (grid) grid.innerHTML = renderExerciseCards(list.slice(0, 120));
  // update count
  const countEl = document.querySelector('.exercise-count');
  if (countEl) countEl.textContent = `${list.length} / ${allExercises.length}`;
  // update load more
  const more = qs('#exLoadMore');
  if (more) more.style.display = list.length > 120 ? '' : 'none';
  wireExerciseCards();
}
/* ---------- EXERCISE DETAIL ---------- */
function openExerciseDetail(id) {
  const ex = exById(id);
  if (!ex) return;
  const gif = exerciseGifUrl(ex);
  const primary = ex.primary || [];
  const secondary = ex.secondary || [];

  const anatomy = muscleMapSVG(primary, secondary);
  const lang = getSettings().language || 'en';
  const instructions = getInstructions(ex, lang);
  const instrHtml = (instructions && instructions.length)
    ? `<ol>${instructions.map(s=>`<li>${esc(s)}</li>`).join('')}</ol>`
    : `<p class="muted">-</p>`;

  const mediaHtml = `
      <div class="detail-media">
        <div class="anim-wrap">
          ${gif ? `<img id="detailImg" src="${esc(gif)}" alt="${esc(ex.name)}" class="detail-real-img" onerror="this.style.display='none';this.nextElementSibling.style.display='flex'"><div class="detail-anatomy" style="display:none">${anatomy}</div>` : `<div class="detail-anatomy">${anatomy}</div>`}
          <div class="anim-controls">
            <span class="muted small">${esc(ex.attribution || '© Gym visual — https://gymvisual.com/')}</span>
          </div>
        </div>
      </div>`;

  const metaLine = [ex.equipment, ex.level, ex.category].filter(Boolean).map(x=>`<span class="pill">${esc(x)}</span>`).join(' ');

  const { el, close } = openModal({
    title: ex.name,
    content: `
      <div class="detail-layout">
        <div>
          ${mediaHtml}
          <div style="margin-top:10px" class="pill-row">${metaLine}</div>
        </div>
        <div>
          <div class="detail-section">
            <h3>${esc(t('exercises.anatomy'))}</h3>
            <div class="muscle-map-wrap">
              ${anatomy}
              ${muscleLegendHTML(primary, secondary, t, muscleLabel)}
            </div>
          </div>
          <div class="detail-section">
            <h3>${esc(t('exercises.instructions'))}</h3>
            ${instrHtml}
          </div>
          ${ex._source === 'custom' ? `
          <div class="detail-section">
            <button class="btn btn-danger btn-sm" id="deleteCustomEx">${esc(t('common.delete'))}</button>
          </div>` : ''}
        </div>
      </div>
    `,
    wide: true,
    onMount(overlay) {

      const delBtn = overlay.querySelector('#deleteCustomEx');
      if (delBtn) delBtn.addEventListener('click', async () => {
        const ok = await confirmDialog({ title: t('common.delete'), message: ex.name, okText: t('common.delete'), cancelText: t('common.cancel'), danger:true });
        if (!ok) return;
        const { deleteCustomExercise } = await import('./exercises.js');
        await deleteCustomExercise(ex.id);
        allExercises = await getAllExercises();
        close();
        if (getRoute().path === 'exercises') renderExercises();
        toast(t('common.ok'));
      });
    }
  });
}

/* ---------- CREATE CUSTOM EXERCISE ---------- */
function openCreateExerciseModal() {
  const muscleOptions = getMuscleGroups(allExercises).map(m=>`<option value="${esc(m)}">${esc(muscleLabel(m))}</option>`).join('');
  const { el, close } = openModal({
    title: t('customEx.title'),
    content: `
      <div class="stack">
        <div class="field">
          <label>${esc(t('customEx.name'))}</label>
          <input class="input" id="cxName" type="text" placeholder="e.g. Landmine Press">
        </div>
        <div class="field">
          <label>${esc(t('customEx.primary'))}</label>
          <select class="input" id="cxPrimary">
            <option value="">-</option>
            ${muscleOptions}
          </select>
        </div>
        <div class="field">
          <label>${esc(t('customEx.secondary'))}</label>
          <input class="input" id="cxSecondary" type="text" placeholder="shoulders, triceps">
        </div>
        <div class="field">
          <label>${esc(t('exercises.equipment'))}</label>
          <input class="input" id="cxEquip" type="text" placeholder="dumbbell / barbell / body only">
        </div>
        <div class="field">
          <label>${esc(t('customEx.instructions'))}</label>
          <textarea class="input" id="cxInstr" rows="4" placeholder="1. ..."></textarea>
        </div>
        <div class="field">
          <label>${esc(t('customEx.image'))}</label>
          <input class="input" id="cxImage" type="file" accept="image/*">
          <div id="cxPreview" style="margin-top:8px"></div>
        </div>
      </div>
    `,
    actions: `
      <button class="btn" data-close>${esc(t('common.cancel'))}</button>
      <button class="btn btn-primary" id="cxSave">${esc(t('customEx.save'))}</button>
    `,
    onMount(overlay, closeFn) {
      let imageData = null;
      const fileInput = overlay.querySelector('#cxImage');
      const preview = overlay.querySelector('#cxPreview');
      fileInput.addEventListener('change', async (e) => {
        const file = e.target.files && e.target.files[0];
        if (!file) { imageData = null; preview.innerHTML=''; return; }
        imageData = await fileToDataUrl(file, 900);
        preview.innerHTML = `<img src="${imageData}" alt="preview" style="max-width:100%;max-height:180px;border-radius:10px;border:1px solid #e5e7eb">`;
      });
      overlay.querySelector('#cxSave').addEventListener('click', async () => {
        const name = overlay.querySelector('#cxName').value.trim();
        if (!name) { overlay.querySelector('#cxName').focus(); return; }
        const primary = overlay.querySelector('#cxPrimary').value;
        const secondaryRaw = overlay.querySelector('#cxSecondary').value;
        const secondary = secondaryRaw.split(',').map(s=>s.trim().toLowerCase()).filter(Boolean);
        const equipment = overlay.querySelector('#cxEquip').value.trim() || 'body only';
        const instructions = overlay.querySelector('#cxInstr').value.split('\n').map(s=>s.trim()).filter(Boolean);
        await saveCustomExercise({
          name, primary: primary ? [primary] : [], secondary, equipment, instructions,
          imageData, category:'strength'
        });
        allExercises = await getAllExercises();
        toast(t('customEx.saved'));
        closeFn();
        if (getRoute().path === 'exercises') renderExercises();
      });
    }
  });
}

function fileToDataUrl(file, maxDim=900) {
  return new Promise((resolve, reject) => {
    // For GIF keep as-is to preserve animation
    if (file.type === 'image/gif') {
      const r = new FileReader();
      r.onload = () => resolve(r.result);
      r.onerror = reject;
      r.readAsDataURL(file);
      return;
    }
    const r = new FileReader();
    r.onload = () => {
      const img = new Image();
      img.onload = () => {
        let { width:w, height:h } = img;
        const scale = Math.min(1, maxDim / Math.max(w,h));
        w = Math.round(w*scale); h = Math.round(h*scale);
        const c = document.createElement('canvas');
        c.width = w; c.height = h;
        const ctx = c.getContext('2d');
        ctx.drawImage(img,0,0,w,h);
        resolve(c.toDataURL('image/jpeg', 0.85));
      };
      img.onerror = () => resolve(r.result); // fallback
      img.src = r.result;
    };
    r.onerror = reject;
    r.readAsDataURL(file);
  });
}
/* ---------- PROFILE (weight + chart + calendar) ---------- */
let profileState = { monthOffset: 0, selectedDate: todayISO() };

async function renderProfile() {
  setTitle('profile.title', 'Profile');
  setActions('');
  const weights = (await getAll('weights')).sort((a,b)=>(a.date||'').localeCompare(b.date||''));
  const sessions = (await getAll('sessions')).sort((a,b)=>(b.date||'').localeCompare(a.date||''));
  const unit = unitLabel();

  const selected = profileState.selectedDate || todayISO();
  const daySessions = sessions.filter(s => (s.date||'').slice(0,10) === selected);

  content(`
    <div class="profile-grid">
      <div class="stack">
        <div class="card card-pad">
          <div class="section-head" style="margin-top:0">
            <div>
              <h2 class="section-title">${esc(t('profile.weight'))}</h2>
              <p class="section-sub">${esc(t('profile.chart'))}</p>
            </div>
          </div>
          <div class="weight-form" style="margin-bottom:16px">
            <div class="field">
              <label for="weightDate">${esc(t('profile.date'))}</label>
              <input class="input" id="weightDate" type="date" value="${esc(todayISO())}">
            </div>
            <div class="field">
              <label for="weightValue">${esc(t('profile.value'))} (${esc(unit)})</label>
              <input class="input" id="weightValue" type="number" min="0" step="0.1" inputmode="decimal" placeholder="${unit==='kg' ? '75.0' : '165.0'}">
            </div>
            <div class="field" style="flex:0 0 auto">
              <label>&nbsp;</label>
              <button class="btn btn-primary" id="saveWeight">${esc(t('profile.save'))}</button>
            </div>
          </div>
          <div class="chart-wrap">
            ${weights.length ? `<canvas id="weightChart"></canvas>` : `<div class="empty" style="height:100%;display:flex;align-items:center;justify-content:center"><div class="empty-title">${esc(t('profile.noData'))}</div></div>`}
          </div>
          <div class="weight-history" id="weightHistory">
            ${weights.slice().reverse().slice(0,20).map(w => {
              const disp = toDisplayWeight(w.weightKg);
              return `
              <div class="weight-row">
                <span>${esc(fmtDate(w.date))}</span>
                <span class="w-val">${esc(disp)} ${esc(unit)}</span>
                <button class="icon-btn danger" data-del-weight="${esc(w.id)}" title="${esc(t('profile.delete'))}">
                  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M6 6l12 12M18 6 6 18"/></svg>
                </button>
              </div>`;
            }).join('') || ''}
          </div>
        </div>
      </div>

      <div class="stack">
        <div class="card card-pad">
          <div class="section-head" style="margin-top:0">
            <div>
              <h2 class="section-title">${esc(t('profile.calendar'))}</h2>
            </div>
          </div>
          ${renderCalendar(sessions)}
          <div class="cal-detail" id="calDetail">
            ${renderCalendarDetail(selected, daySessions)}
          </div>
        </div>
      </div>
    </div>
  `);

  qs('#saveWeight').addEventListener('click', saveWeightEntry);
  qsa('[data-del-weight]').forEach(btn => btn.addEventListener('click', async () => {
    await del('weights', btn.dataset.delWeight);
    renderProfile();
  }));

  wireCalendar(sessions);

  if (weights.length) drawWeightChart(weights);
}

async function saveWeightEntry() {
  const date = qs('#weightDate').value;
  const val = qs('#weightValue').value;
  if (!date || val === '' || isNaN(Number(val))) return;
  const kg = toKg(val);
  if (kg == null) return;
  const entry = { id: 'w-' + date + '-' + uid().slice(-4), date, weightKg: kg, createdAt: new Date().toISOString() };
  // if same date exists, replace it
  const existing = (await getAll('weights')).find(w => (w.date||'').slice(0,10) === date);
  if (existing) { entry.id = existing.id; entry.createdAt = existing.createdAt; }
  await put('weights', entry);
  qs('#weightValue').value = '';
  toast(t('common.ok'));
  renderProfile();
}

function drawWeightChart(weights) {
  const canvas = qs('#weightChart');
  if (!canvas) return;
  const wrap = canvas.parentElement;
  const w = wrap.clientWidth || 600;
  const h = wrap.clientHeight || 280;
  const dpr = window.devicePixelRatio || 1;
  canvas.width = Math.floor(w * dpr);
  canvas.height = Math.floor(h * dpr);
  canvas.style.width = w + 'px';
  canvas.style.height = h + 'px';
  const ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);

  const data = weights.map(x => ({ date: x.date, val: toDisplayWeight(x.weightKg) })).filter(x => x.val !== '' && !isNaN(Number(x.val)));
  if (!data.length) return;
  const vals = data.map(d=>Number(d.val));
  let minV = Math.min(...vals);
  let maxV = Math.max(...vals);
  if (minV === maxV) { minV -= 1; maxV += 1; }
  const pad = (maxV - minV) * 0.15;
  minV -= pad; maxV += pad;

  const left = 42, right = 16, top = 16, bottom = 30;
  const iw = w - left - right;
  const ih = h - top - bottom;
  const xFor = (i) => left + (data.length === 1 ? iw/2 : (i/(data.length-1))*iw);
  const yFor = (v) => top + ih - ((v - minV)/(maxV - minV))*ih;

  // grid
  ctx.clearRect(0,0,w,h);
  ctx.strokeStyle = '#e5e7eb';
  ctx.lineWidth = 1;
  ctx.fillStyle = '#6b7280';
  ctx.font = '11px -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  const ticks = 4;
  for (let i=0;i<=ticks;i++){
    const v = minV + (i/ticks)*(maxV-minV);
    const y = yFor(v);
    ctx.beginPath(); ctx.moveTo(left, y); ctx.lineTo(w-right, y); ctx.stroke();
    ctx.fillText(Number(v.toFixed(1)).toString(), left-6, y);
  }

  // x labels
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  const maxLabels = Math.max(2, Math.floor(iw / 70));
  const step = Math.max(1, Math.ceil(data.length / maxLabels));
  for (let i=0;i<data.length;i+=step){
    const d = new Date(data[i].date);
    const label = `${d.getDate()}/${d.getMonth()+1}`;
    ctx.fillText(label, xFor(i), top+ih+8);
  }
  // always show last
  if ((data.length-1) % step !== 0) {
    const i = data.length-1;
    const d = new Date(data[i].date);
    const label = `${d.getDate()}/${d.getMonth()+1}`;
    ctx.fillText(label, xFor(i), top+ih+8);
  }

  // area
  ctx.beginPath();
  data.forEach((d,i)=>{ const x=xFor(i), y=yFor(Number(d.val)); if(i===0) ctx.moveTo(x,y); else ctx.lineTo(x,y); });
  ctx.strokeStyle = '#2563eb';
  ctx.lineWidth = 2.5;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.stroke();
  // fill
  const lastX = xFor(data.length-1);
  const firstX = xFor(0);
  ctx.lineTo(lastX, top+ih);
  ctx.lineTo(firstX, top+ih);
  ctx.closePath();
  const grad = ctx.createLinearGradient(0, top, 0, top+ih);
  grad.addColorStop(0, 'rgba(37,99,235,0.20)');
  grad.addColorStop(1, 'rgba(37,99,235,0.0)');
  ctx.fillStyle = grad;
  ctx.fill();

  // points
  data.forEach((d,i)=>{
    const x=xFor(i), y=yFor(Number(d.val));
    ctx.beginPath(); ctx.arc(x,y,3.5,0,Math.PI*2); ctx.fillStyle='#2563eb'; ctx.fill();
    ctx.strokeStyle='#fff'; ctx.lineWidth=1.5; ctx.stroke();
  });
}

function renderCalendar(sessions) {
  const base = new Date();
  base.setDate(1);
  base.setMonth(base.getMonth() + (profileState.monthOffset||0));
  const year = base.getFullYear();
  const month = base.getMonth();
  const monthName = base.toLocaleDateString(getSettings().language === 'fr' ? 'fr-FR' : 'en-GB', { month:'long', year:'numeric' });

  const firstDay = new Date(year, month, 1);
  const lastDay = new Date(year, month+1, 0);
  // Monday start
  let startDow = (firstDay.getDay() + 6) % 7; // 0=Mon
  const totalCells = Math.ceil((startDow + lastDay.getDate()) / 7) * 7;

  const sessionDates = new Set(sessions.map(s => (s.date||'').slice(0,10)));
  const today = todayISO();
  const selected = profileState.selectedDate;

  const dowLabels = getSettings().language === 'fr'
    ? ['Lun','Mar','Mer','Jeu','Ven','Sam','Dim']
    : ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];

  let cells = '';
  for (let i=0;i<totalCells;i++){
    const dayNum = i - startDow + 1;
    const cellDate = new Date(year, month, dayNum);
    const iso = isoDate(cellDate);
    const outside = cellDate.getMonth() !== month;
    const has = sessionDates.has(iso);
    const isToday = iso === today;
    const isSel = iso === selected;
    const cls = ['cal-cell', outside?'outside':'', isToday?'today':'', isSel?'selected':''].filter(Boolean).join(' ');
    cells += `<button class="${cls}" data-cal-date="${iso}" aria-label="${iso}">
      <span>${cellDate.getDate()}</span>
      ${has ? '<span class="dot-log"></span>' : ''}
    </button>`;
  }

  return `
    <div class="calendar">
      <div class="cal-head">
        <button class="btn btn-sm" id="calPrev" aria-label="Prev">‹</button>
        <div class="cal-month">${esc(monthName)}</div>
        <button class="btn btn-sm" id="calNext" aria-label="Next">›</button>
      </div>
      <div class="cal-grid">
        ${dowLabels.map(d=>`<div class="cal-dow">${esc(d)}</div>`).join('')}
        ${cells}
      </div>
    </div>
  `;
}

function renderCalendarDetail(dateStr, daySessions) {
  const nice = fmtDate(dateStr);
  if (!daySessions.length) {
    return `<div class="cal-detail-title">${esc(nice)}</div><div class="muted small">${esc(t('profile.noSession'))}</div>`;
  }
  return `
    <div class="cal-detail-title">${esc(nice)} — ${daySessions.length} ${esc(t('profile.sessions'))}</div>
    ${daySessions.map(s => {
      const setsDone = (s.exercises||[]).reduce((a,e)=>a+(e.sets||[]).filter(x=>x.doneAt).length,0);
      const exCount = (s.exercises||[]).length;
      return `
      <div class="cal-session-item">
        <div class="name">${esc(s.name || t('session.title'))}</div>
        <div class="meta">${exCount} ${esc(t('workouts.exercises'))} · ${setsDone} ${esc(t('workouts.sets'))}</div>
        <div style="margin-top:8px;display:flex;gap:8px;flex-wrap:wrap">
          <button class="btn btn-sm" data-cal-repeat="${esc(s.id)}">${esc(t('workouts.repeat'))}</button>
        </div>
      </div>`;
    }).join('')}
  `;
}

function wireCalendar(sessions) {
  qs('#calPrev')?.addEventListener('click', () => { profileState.monthOffset = (profileState.monthOffset||0) - 1; renderProfile(); });
  qs('#calNext')?.addEventListener('click', () => { profileState.monthOffset = (profileState.monthOffset||0) + 1; renderProfile(); });
  qsa('[data-cal-date]').forEach(btn => btn.addEventListener('click', () => {
    profileState.selectedDate = btn.dataset.calDate;
    renderProfile();
  }));
  qsa('[data-cal-repeat]').forEach(btn => btn.addEventListener('click', () => startSessionFromHistory(btn.dataset.calRepeat)));
}
/* ---------- SETTINGS ---------- */
async function renderSettings() {
  setTitle('settings.title', 'Settings');
  setActions('');
  const s = getSettings();

  content(`
    <div class="stack" style="max-width:760px">
      <div class="card card-pad">
        <h2 class="section-title" style="margin:0 0 4px 0">${esc(t('settings.title'))}</h2>
        <p class="section-sub" style="margin:0 0 8px 0">${esc(t('settings.aboutText'))}</p>

        <div class="settings-list">
          <div class="setting-row">
            <div>
              <div class="setting-label">${esc(t('settings.language'))}</div>
              <div class="setting-desc">Français / English</div>
            </div>
            <div class="setting-control">
              <select class="input" id="setLang">
                <option value="en" ${s.language==='en'?'selected':''}>English</option>
                <option value="fr" ${s.language==='fr'?'selected':''}>Français</option>
              </select>
            </div>
          </div>

          <div class="setting-row">
            <div>
              <div class="setting-label">${esc(t('settings.unit'))}</div>
              <div class="setting-desc">kg / lb</div>
            </div>
            <div class="setting-control">
              <select class="input" id="setUnit">
                <option value="kg" ${s.unit==='kg'?'selected':''}>Kilograms (kg)</option>
                <option value="lb" ${s.unit==='lb'?'selected':''}>Pounds (lb)</option>
              </select>
            </div>
          </div>

          <div class="setting-row">
            <div>
              <div class="setting-label">${esc(t('settings.defaultRest'))}</div>
              <div class="setting-desc">3:00 = 180</div>
            </div>
            <div class="setting-control">
              <input class="input" id="setRest" type="number" min="15" step="15" value="${esc(s.defaultRest ?? 180)}">
            </div>
          </div>

          <div class="setting-row">
            <div>
              <div class="setting-label">${esc(t('settings.sound'))}</div>
              <div class="setting-desc">${s.sound ? esc(t('settings.soundOn')) : esc(t('settings.soundOff'))}</div>
            </div>
            <div class="setting-control" style="min-width:auto">
              <button class="toggle ${s.sound ? 'on' : ''}" id="setSound" aria-pressed="${s.sound ? 'true':'false'}" aria-label="${esc(t('settings.sound'))}"></button>
            </div>
          </div>

          <div class="setting-row">
            <div>
              <div class="setting-label">${esc(t('settings.darkMode'))}</div>
              <div class="setting-desc">${s.theme === 'dark' ? esc(t('settings.darkOn')) : esc(t('settings.darkOff'))}</div>
            </div>
            <div class="setting-control" style="min-width:auto">
              <button class="toggle ${s.theme === 'dark' ? 'on' : ''}" id="setTheme" aria-pressed="${s.theme === 'dark' ? 'true':'false'}" aria-label="${esc(t('settings.darkMode'))}"></button>
            </div>
          </div>
        </div>
      </div>

      <div class="card card-pad">
        <h2 class="section-title" style="margin:0 0 4px 0">${esc(t('settings.data'))}</h2>
        <p class="section-sub" style="margin:0 0 16px 0">Export / import JSON</p>
        <div class="row wrap">
          <button class="btn" id="btnExport">${esc(t('settings.export'))}</button>
          <label class="btn" style="cursor:pointer">
            ${esc(t('settings.import'))}
            <input type="file" id="importFile" accept="application/json" style="display:none">
          </label>
        </div>
      </div>

      <div class="card card-pad">
        <h2 class="section-title" style="margin:0 0 4px 0">${esc(t('settings.about'))}</h2>
        <p class="section-sub" style="margin:0">${esc(t('settings.aboutText'))}</p>
        <p class="small muted" style="margin:10px 0 0 0">v1.0 · GitHub Pages / offline PWA</p>
      </div>
    </div>
  `);

  qs('#setLang').addEventListener('change', async (e) => {
    await setSetting('language', e.target.value);
    applyI18n();
    renderSettings();
  });
  qs('#setUnit').addEventListener('change', async (e) => {
    await setSetting('unit', e.target.value);
    renderSettings();
  });
  qs('#setRest').addEventListener('change', async (e) => {
    const v = Math.max(15, Number(e.target.value) || 180);
    await setSetting('defaultRest', v);
    e.target.value = v;
    toast(t('common.ok'));
  });
  qs('#setSound').addEventListener('click', async () => {
    const next = !getSettings().sound;
    await setSetting('sound', next);
    renderSettings();
  });
  qs('#setTheme').addEventListener('click', async () => {
    const next = getSettings().theme === 'dark' ? 'light' : 'dark';
    await setSetting('theme', next);
    applyTheme();
    renderSettings();
  });
  qs('#btnExport').addEventListener('click', exportData);
  qs('#importFile').addEventListener('change', importData);
}

async function exportData() {
  const payload = {
    version: 1,
    exportedAt: new Date().toISOString(),
    templates: await getAll('templates'),
    sessions: await getAll('sessions'),
    weights: await getAll('weights'),
    customExercises: await getAll('customExercises'),
    settings: await getAll('settings'),
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `workout-log-backup-${todayISO()}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
  toast(t('settings.exportDone'));
}

async function importData(e) {
  const file = e.target.files && e.target.files[0];
  if (!file) return;
  try {
    const text = await file.text();
    const data = JSON.parse(text);
    const stores = ['templates','sessions','weights','customExercises','settings'];
    for (const store of stores) {
      if (Array.isArray(data[store])) {
        for (const item of data[store]) await put(store, item);
      }
    }
    await loadSettings();
    allExercises = await (await import('./exercises.js')).refreshExercises();
    applyI18n();
    applyTheme();
    await refreshActiveBadge();
    toast(t('settings.importDone'));
    renderSettings();
  } catch (err) {
    console.error(err);
    toast(t('settings.importError'));
  } finally {
    e.target.value = '';
  }
}
/* ---------- Router & boot ---------- */
async function render() {
  applyI18n();
  const { path, params } = getRoute();
  // nav active
  qsa('.nav-item[data-route]').forEach(a => a.classList.toggle('active', a.dataset.route === path || (path.startsWith('workout') && a.dataset.route==='workouts')));
  try {
    if (path === 'workouts' || path === '' ) await renderWorkouts();
    else if (path === 'workout/new') await renderBuilder(new URLSearchParams());
    else if (path === 'workout/edit') await renderBuilder(params);
    else if (path === 'session') await renderSession();
    else if (path === 'exercises') await renderExercises();
    else if (path === 'profile') await renderProfile();
    else if (path === 'settings') await renderSettings();
    else await renderWorkouts();
  } catch (err) {
    console.error(err);
    content(`<div class="empty"><div class="empty-title">Error</div><div class="small muted" style="margin-top:8px">${esc(err.message||String(err))}</div></div>`);
  }
  const contentEl = document.getElementById('content');
  if (contentEl) contentEl.scrollTop = 0;
  window.scrollTo({ top: 0, behavior: 'instant' });
}

async function boot() {
  await loadSettings();
  window.__I18N__ = I18N;
  allExercises = await getAllExercises();
  initTimerUI();
  await refreshActiveBadge();
  applyI18n();
  applyTheme();

  window.addEventListener('hashchange', render);

  // topbar scroll shadow (works for both window and mobile inner scroll)
  const topbar = document.querySelector('.topbar');
  const contentEl = document.getElementById('content');
  const onScroll = () => topbar.classList.toggle('scrolled', window.scrollY > 4 || (contentEl && contentEl.scrollTop > 4));
  window.addEventListener('scroll', onScroll, { passive: true });
  if (contentEl) contentEl.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  // elapsed timer refresh when on session
  setInterval(() => {
    const { path } = getRoute();
    if (path === 'session' && activeSession && activeSession.startedAt) {
      const el = document.getElementById('elapsedTime');
      if (el) el.textContent = calcElapsed(activeSession.startedAt);
    }
  }, 15000);

  // default route
  if (!location.hash) location.hash = '#/workouts';
  await render();

  // register service worker
  if ('serviceWorker' in navigator) {
    try {
      const reg = await navigator.serviceWorker.register('./sw.js', { scope: './' });
      // update on new version
      reg.addEventListener('updatefound', () => {
        const nw = reg.installing;
        if (!nw) return;
        nw.addEventListener('statechange', () => {
          if (nw.state === 'installed' && navigator.serviceWorker.controller) {
            // new version available; activate on next load
            console.log('New version available');
          }
        });
      });
    } catch (e) {
      console.warn('SW registration failed', e);
    }
  }
}

boot();
