import { MUSCLE_GROUPS } from './exercises.js';
import {
  uid,
  loadState,
  saveState,
  createDefaultState,
  getAllExercises,
  getExerciseById,
  estimate1RM,
  getPreviousExerciseLog,
  getBest1RMForExercise,
  getExerciseStats,
  getLastTrainedDateForRoutine,
  getWorkoutsThisWeek
} from './storage.js';
import { restTimer, formatSeconds, formatDuration } from './timer.js';

// ---------- State ----------
let state = loadState();
let currentTab = 'routines';
let workoutOverlayOpen = false;
let workoutElapsedInterval = null;
let selectedProgressExerciseId = null;
let selectedProgressMetric = 'best1RM';
let toastTimeout = null;
let routineDraft = null; // Used while editing a routine

// ---------- DOM References ----------
const $main = document.getElementById('app-main');
const $headerTitle = document.getElementById('header-title');
const $headerSubtitle = document.getElementById('header-subtitle');
const $navItems = document.querySelectorAll('.nav-item');
const $workoutOverlay = document.getElementById('active-workout-overlay');
const $minWorkoutBar = document.getElementById('minimized-workout-bar');
const $minWorkoutName = document.getElementById('min-workout-name');
const $minWorkoutMeta = document.getElementById('min-workout-meta');
const $restBar = document.getElementById('rest-timer-bar');
const $restLabel = document.getElementById('rest-timer-label');
const $restCountdown = document.getElementById('rest-countdown');
const $restFill = document.getElementById('rest-progress-fill');
const $modalBackdrop = document.getElementById('modal-backdrop');
const $modalSheet = document.getElementById('modal-sheet');
const $toast = document.getElementById('toast');

// ---------- Utilities ----------
function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function unit() {
  return state.settings.unit || 'kg';
}

function showToast(msg) {
  $toast.textContent = msg;
  $toast.classList.remove('hidden');
  clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => {
    $toast.classList.add('hidden');
  }, 2600);
}

function formatRelativeDate(iso) {
  if (!iso) return 'Sin entrenar aún';
  const d = new Date(iso);
  const now = new Date();
  const startOfDay = (dt) => new Date(dt.getFullYear(), dt.getMonth(), dt.getDate());
  const diffDays = Math.round((startOfDay(now) - startOfDay(d)) / 86400000);
  if (diffDays <= 0) return 'Hoy';
  if (diffDays === 1) return 'Ayer';
  if (diffDays < 7) return `Hace ${diffDays} días`;
  return d.toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });
}

function formatFullDate(iso) {
  const d = new Date(iso);
  return d.toLocaleDateString('es-ES', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit'
  });
}

function formatVolume(vol) {
  const v = Math.round(vol);
  if (v >= 10000) return `${(v / 1000).toFixed(1)}t`;
  return `${v.toLocaleString('es-ES')} ${unit()}`;
}

function calcWorkoutVolume(workout) {
  let total = 0;
  for (const ex of workout.exercises) {
    for (const s of ex.sets) {
      if (s.completed) {
        total += (Number(s.weight) || 0) * (Number(s.reps) || 0);
      }
    }
  }
  return Math.round(total);
}

function countCompletedSets(workout) {
  let count = 0;
  for (const ex of workout.exercises) {
    for (const s of ex.sets) {
      if (s.completed) count += 1;
    }
  }
  return count;
}

function persist() {
  saveState(state);
}

// ---------- Modal System ----------
function openModal(title, bodyHtml, onMount) {
  $modalSheet.innerHTML = `
    <div class="modal-header">
      <h2 class="modal-title">${esc(title)}</h2>
      <button class="icon-btn" id="modal-close-btn" aria-label="Cerrar">✕</button>
    </div>
    <div class="modal-body" id="modal-body">${bodyHtml}</div>
  `;
  $modalBackdrop.classList.remove('hidden');
  document.getElementById('modal-close-btn').addEventListener('click', closeModal);
  if (onMount) onMount(document.getElementById('modal-body'));
}

function closeModal() {
  $modalBackdrop.classList.add('hidden');
  $modalSheet.innerHTML = '';
}

$modalBackdrop.addEventListener('click', (e) => {
  if (e.target === $modalBackdrop) closeModal();
});

// ---------- Rest Timer Integration ----------
restTimer.onTick = (info) => {
  if (!info) {
    $restBar.classList.add('hidden');
    return;
  }
  $restBar.classList.remove('hidden');
  $restLabel.textContent = `Descanso · ${info.label}`;
  $restCountdown.textContent = formatSeconds(info.remainingSec);
  $restFill.style.width = `${info.pct}%`;
};

restTimer.onFinish = (label) => {
  if (state.settings.soundEnabled) restTimer.playDoneChime();
  if (state.settings.vibrateEnabled) restTimer.vibrate();
  showToast(`🔔 ¡Descanso terminado! A por la siguiente (${label})`);
};

document.getElementById('btn-rest-minus').addEventListener('click', () => restTimer.adjust(-15));
document.getElementById('btn-rest-plus').addEventListener('click', () => restTimer.adjust(15));
document.getElementById('btn-rest-skip').addEventListener('click', () => restTimer.stop());

// Re-sync timer & wake lock when returning from lock screen / background
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') {
    if (restTimer.isRunning()) restTimer._tick();
    if (state.activeWorkout && state.settings.wakeLockEnabled) {
      restTimer.requestWakeLock();
    }
  }
});

// ---------- Navigation ----------
$navItems.forEach((btn) => {
  btn.addEventListener('click', () => {
    currentTab = btn.dataset.tab;
    $navItems.forEach((n) => n.classList.toggle('active', n.dataset.tab === currentTab));
    render();
  });
});

document.getElementById('btn-plate-calc').addEventListener('click', openPlateCalculatorModal);

$minWorkoutBar.addEventListener('click', () => {
  if (state.activeWorkout) openWorkoutOverlay();
});

// ---------- Main Render ----------
function render() {
  updateHeader();
  updateMinimizedBar();

  if (currentTab === 'routines') renderRoutinesTab();
  else if (currentTab === 'history') renderHistoryTab();
  else if (currentTab === 'progress') renderProgressTab();
  else if (currentTab === 'settings') renderSettingsTab();
}

function updateHeader() {
  const titles = {
    routines: ['DragonGym', 'Tus rutinas y entrenos'],
    history: ['Historial', `${state.history.length} ${state.history.length === 1 ? 'sesión registrada' : 'sesiones registradas'}`],
    progress: ['Progreso', 'Evolución y marcas personales'],
    settings: ['Ajustes', 'Preferencias y copias de seguridad']
  };
  const [title, sub] = titles[currentTab] || ['DragonGym', ''];
  $headerTitle.textContent = title;
  $headerSubtitle.textContent = sub;
}

function updateMinimizedBar() {
  if (state.activeWorkout && !workoutOverlayOpen) {
    $minWorkoutBar.classList.remove('hidden');
    $minWorkoutName.textContent = state.activeWorkout.name;
    const elapsed = formatDuration(Date.now() - state.activeWorkout.startedAt);
    const sets = countCompletedSets(state.activeWorkout);
    $minWorkoutMeta.textContent = `${elapsed} · ${sets} series hechas`;
  } else {
    $minWorkoutBar.classList.add('hidden');
  }
}

// =========================================================
// TAB 1: ROUTINES
// =========================================================
function renderRoutinesTab() {
  const weekCount = getWorkoutsThisWeek(state);
  const totalCount = state.history.length;
  const routineCount = state.routines.length;

  let routinesHtml = '';
  if (!state.routines.length) {
    routinesHtml = `
      <div class="card empty-state">
        <h3>Todavía no tienes rutinas</h3>
        <p>Crea tu primera rutina (ej. Pecho - Tríceps) o empieza un entrenamiento libre.</p>
        <button class="btn btn-primary" id="btn-empty-new-routine">+ Crear primera rutina</button>
      </div>
    `;
  } else {
    routinesHtml = state.routines
      .map((rt) => {
        const lastDate = getLastTrainedDateForRoutine(state, rt.id);
        const totalSets = rt.exercises.reduce((acc, ex) => acc + ex.sets.length, 0);
        const previewLines = rt.exercises
          .slice(0, 5)
          .map((ex) => {
            const info = getExerciseById(state, ex.exerciseId);
            return `
              <div class="routine-ex-line">
                <span>${esc(info.name)}</span>
                <span class="routine-ex-sets">${ex.sets.length} × ${ex.sets[0]?.reps || 10} · ⏱${ex.restSeconds}s</span>
              </div>
            `;
          })
          .join('');
        const moreCount = rt.exercises.length > 5 ? `<div class="routine-meta">+${rt.exercises.length - 5} ejercicios más</div>` : '';

        return `
          <article class="card card-interactive" data-routine-id="${esc(rt.id)}">
            <div class="routine-card-top">
              <div>
                <h3 class="routine-name">${esc(rt.name)}</h3>
                <div class="routine-meta">${rt.exercises.length} ejercicios · ${totalSets} series · ${formatRelativeDate(lastDate)}</div>
              </div>
              <div class="routine-actions-mini">
                <button class="icon-btn" data-action="edit-routine" data-id="${esc(rt.id)}" title="Editar rutina" aria-label="Editar rutina">✎</button>
                <button class="icon-btn" data-action="dup-routine" data-id="${esc(rt.id)}" title="Duplicar rutina" aria-label="Duplicar rutina">⧉</button>
                <button class="icon-btn danger" data-action="del-routine" data-id="${esc(rt.id)}" title="Eliminar rutina" aria-label="Eliminar rutina">🗑</button>
              </div>
            </div>
            <div class="routine-exercises-preview">
              ${previewLines || '<div class="routine-meta">Sin ejercicios aún</div>'}
              ${moreCount}
            </div>
            <button class="btn btn-primary btn-block" data-action="start-routine" data-id="${esc(rt.id)}">
              ▶ Iniciar entrenamiento
            </button>
          </article>
        `;
      })
      .join('');
  }

  $main.innerHTML = `
    <div class="stats-grid">
      <div class="stat-tile">
        <span class="stat-value accent">${weekCount}</span>
        <span class="stat-label">Esta semana</span>
      </div>
      <div class="stat-tile">
        <span class="stat-value">${totalCount}</span>
        <span class="stat-label">Total entrenos</span>
      </div>
      <div class="stat-tile">
        <span class="stat-value">${routineCount}</span>
        <span class="stat-label">Rutinas</span>
      </div>
    </div>

    <div class="quick-actions-row">
      <button class="btn btn-primary" id="btn-new-routine">+ Nueva rutina</button>
      <button class="btn btn-secondary" id="btn-free-workout">⚡ Entreno libre</button>
    </div>

    <div class="section-row">
      <h2 class="section-title">Mis rutinas</h2>
      <button class="btn btn-ghost btn-sm" id="btn-open-library">Ejercicios →</button>
    </div>

    ${routinesHtml}
  `;

  document.getElementById('btn-new-routine')?.addEventListener('click', () => openRoutineEditor(null));
  document.getElementById('btn-empty-new-routine')?.addEventListener('click', () => openRoutineEditor(null));
  document.getElementById('btn-free-workout')?.addEventListener('click', () => startWorkoutFromRoutine(null));
  document.getElementById('btn-open-library')?.addEventListener('click', openExerciseLibraryModal);

  $main.querySelectorAll('[data-action="start-routine"]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const rt = state.routines.find((r) => r.id === btn.dataset.id);
      if (rt) startWorkoutFromRoutine(rt);
    });
  });

  $main.querySelectorAll('[data-action="edit-routine"]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const rt = state.routines.find((r) => r.id === btn.dataset.id);
      if (rt) openRoutineEditor(rt);
    });
  });

  $main.querySelectorAll('[data-action="dup-routine"]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const rt = state.routines.find((r) => r.id === btn.dataset.id);
      if (!rt) return;
      const copy = JSON.parse(JSON.stringify(rt));
      copy.id = uid('rt');
      copy.name = `${rt.name} (copia)`;
      state.routines.push(copy);
      persist();
      render();
      showToast('Rutina duplicada');
    });
  });

  $main.querySelectorAll('[data-action="del-routine"]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const rt = state.routines.find((r) => r.id === btn.dataset.id);
      if (!rt) return;
      if (confirm(`¿Eliminar la rutina "${rt.name}"? Tu historial de entrenos no se borrará.`)) {
        state.routines = state.routines.filter((r) => r.id !== rt.id);
        persist();
        render();
        showToast('Rutina eliminada');
      }
    });
  });
}

// ---------- Routine Editor Modal ----------
function openRoutineEditor(existingRoutine) {
  routineDraft = existingRoutine
    ? JSON.parse(JSON.stringify(existingRoutine))
    : {
        id: uid('rt'),
        name: '',
        description: '',
        exercises: []
      };
  renderRoutineEditorModal(Boolean(existingRoutine));
}

function renderRoutineEditorModal(isEditing) {
  const exListHtml = routineDraft.exercises.length
    ? routineDraft.exercises
        .map((ex, idx) => {
          const info = getExerciseById(state, ex.exerciseId);
          const defaultW = ex.sets[0]?.weight ?? 0;
          const defaultR = ex.sets[0]?.reps ?? 10;
          return `
            <div class="editor-ex-card" data-idx="${idx}">
              <div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
                <div>
                  <div style="font-weight:800; color:#fb923c;">${esc(info.name)}</div>
                  <div style="font-size:0.74rem; color:var(--text-muted);">${esc(info.muscle)}</div>
                </div>
                <div style="display:flex; gap:4px;">
                  <button class="icon-btn" data-ed-move="up" data-idx="${idx}" ${idx === 0 ? 'disabled style="opacity:0.35"' : ''}>↑</button>
                  <button class="icon-btn" data-ed-move="down" data-idx="${idx}" ${idx === routineDraft.exercises.length - 1 ? 'disabled style="opacity:0.35"' : ''}>↓</button>
                  <button class="icon-btn danger" data-ed-del="${idx}">✕</button>
                </div>
              </div>
              <div class="editor-ex-grid">
                <div>
                  <label>Series</label>
                  <input class="input" type="number" min="1" max="20" inputmode="numeric" data-ed-field="setsCount" data-idx="${idx}" value="${ex.sets.length}">
                </div>
                <div>
                  <label>Reps</label>
                  <input class="input" type="number" min="1" max="100" inputmode="numeric" data-ed-field="reps" data-idx="${idx}" value="${defaultR}">
                </div>
                <div>
                  <label>Peso (${unit()})</label>
                  <input class="input" type="number" step="0.5" min="0" inputmode="decimal" data-ed-field="weight" data-idx="${idx}" value="${defaultW}">
                </div>
                <div>
                  <label>Desc. (s)</label>
                  <input class="input" type="number" step="5" min="10" max="600" inputmode="numeric" data-ed-field="restSeconds" data-idx="${idx}" value="${ex.restSeconds ?? state.settings.defaultRest}">
                </div>
              </div>
              <div style="margin-top:8px;">
                <input class="input" type="text" placeholder="Nota (ej. asiento nivel 4, agarre neutro...)" data-ed-field="note" data-idx="${idx}" value="${esc(ex.note || '')}" style="font-size:0.86rem; padding:8px 10px;">
              </div>
            </div>
          `;
        })
        .join('')
    : `<div class="empty-state" style="padding:20px 10px;"><p>Añade ejercicios a esta rutina para configurar series, pesos y descanso.</p></div>`;

  const html = `
    <div class="form-group">
      <label class="form-label">Nombre de la rutina</label>
      <input id="ed-routine-name" class="input" type="text" placeholder="Ej: Pecho y Tríceps" value="${esc(routineDraft.name)}">
    </div>
    <div class="form-group">
      <label class="form-label">Descripción (opcional)</label>
      <input id="ed-routine-desc" class="input" type="text" placeholder="Ej: Día 1 - Fuerza / Hipertrofia" value="${esc(routineDraft.description || '')}">
    </div>
    <div class="section-row" style="margin-top:16px;">
      <span class="section-title">Ejercicios (${routineDraft.exercises.length})</span>
      <button class="btn btn-secondary btn-sm" id="btn-ed-add-ex">+ Añadir ejercicio</button>
    </div>
    <div id="ed-ex-list">${exListHtml}</div>
    <div style="display:flex; gap:10px; margin-top:16px;">
      <button class="btn btn-secondary" style="flex:1;" id="btn-ed-cancel">Cancelar</button>
      <button class="btn btn-primary" style="flex:2;" id="btn-ed-save">Guardar rutina</button>
    </div>
  `;

  openModal(isEditing ? 'Editar rutina' : 'Nueva rutina', html, (body) => {
    const syncHeaderInputs = () => {
      routineDraft.name = body.querySelector('#ed-routine-name').value;
      routineDraft.description = body.querySelector('#ed-routine-desc').value;
    };

    body.querySelector('#ed-routine-name').addEventListener('input', syncHeaderInputs);
    body.querySelector('#ed-routine-desc').addEventListener('input', syncHeaderInputs);

    body.querySelectorAll('[data-ed-field]').forEach((input) => {
      input.addEventListener('change', () => {
        const idx = Number(input.dataset.idx);
        const field = input.dataset.edField;
        const ex = routineDraft.exercises[idx];
        if (!ex) return;
        if (field === 'setsCount') {
          const count = Math.max(1, Math.min(20, parseInt(input.value, 10) || 1));
          const template = ex.sets[ex.sets.length - 1] || { weight: 0, reps: 10, type: 'N' };
          while (ex.sets.length < count) ex.sets.push({ ...template });
          while (ex.sets.length > count) ex.sets.pop();
        } else if (field === 'reps') {
          const r = Math.max(1, parseInt(input.value, 10) || 10);
          ex.sets.forEach((s) => (s.reps = r));
        } else if (field === 'weight') {
          const w = Math.max(0, parseFloat(input.value) || 0);
          ex.sets.forEach((s) => (s.weight = w));
        } else if (field === 'restSeconds') {
          ex.restSeconds = Math.max(10, parseInt(input.value, 10) || state.settings.defaultRest);
        } else if (field === 'note') {
          ex.note = input.value;
        }
      });
    });

    body.querySelectorAll('[data-ed-move]').forEach((btn) => {
      btn.addEventListener('click', () => {
        syncHeaderInputs();
        const idx = Number(btn.dataset.idx);
        const target = btn.dataset.edMove === 'up' ? idx - 1 : idx + 1;
        if (target < 0 || target >= routineDraft.exercises.length) return;
        const [moved] = routineDraft.exercises.splice(idx, 1);
        routineDraft.exercises.splice(target, 0, moved);
        renderRoutineEditorModal(isEditing);
      });
    });

    body.querySelectorAll('[data-ed-del]').forEach((btn) => {
      btn.addEventListener('click', () => {
        syncHeaderInputs();
        routineDraft.exercises.splice(Number(btn.dataset.edDel), 1);
        renderRoutineEditorModal(isEditing);
      });
    });

    body.querySelector('#btn-ed-add-ex').addEventListener('click', () => {
      syncHeaderInputs();
      openExercisePickerModal((pickedExercise) => {
        const savedNote = state.exerciseNotes[pickedExercise.id] || '';
        const prev = getPreviousExerciseLog(state, pickedExercise.id);
        const w = prev?.sets[0]?.weight ?? 0;
        const r = prev?.sets[0]?.reps ?? 10;
        routineDraft.exercises.push({
          exerciseId: pickedExercise.id,
          restSeconds: state.settings.defaultRest,
          note: savedNote,
          sets: [
            { weight: w, reps: r, type: 'N' },
            { weight: w, reps: r, type: 'N' },
            { weight: w, reps: r, type: 'N' }
          ]
        });
        renderRoutineEditorModal(isEditing);
      }, () => renderRoutineEditorModal(isEditing));
    });

    body.querySelector('#btn-ed-cancel').addEventListener('click', () => {
      routineDraft = null;
      closeModal();
    });

    body.querySelector('#btn-ed-save').addEventListener('click', () => {
      syncHeaderInputs();
      const name = routineDraft.name.trim();
      if (!name) {
        showToast('Ponle un nombre a la rutina');
        return;
      }
      routineDraft.name = name;
      routineDraft.description = (routineDraft.description || '').trim();

      // Persist exercise notes too
      routineDraft.exercises.forEach((ex) => {
        if (ex.note && ex.note.trim()) {
          state.exerciseNotes[ex.exerciseId] = ex.note.trim();
        }
      });

      const existingIdx = state.routines.findIndex((r) => r.id === routineDraft.id);
      if (existingIdx >= 0) state.routines[existingIdx] = routineDraft;
      else state.routines.unshift(routineDraft);

      persist();
      routineDraft = null;
      closeModal();
      render();
      showToast(isEditing ? 'Rutina actualizada' : 'Rutina creada');
    });
  });
}

// =========================================================
// EXERCISE PICKER & CUSTOM EXERCISE MODAL
// =========================================================
function openExercisePickerModal(onPick, onBack = null) {
  let selectedMuscle = 'Todos';
  let query = '';

  const renderPicker = () => {
    const all = getAllExercises(state);
    const filtered = all.filter((ex) => {
      const mOk = selectedMuscle === 'Todos' || ex.muscle === selectedMuscle;
      const qOk = !query || ex.name.toLowerCase().includes(query) || ex.muscle.toLowerCase().includes(query);
      return mOk && qOk;
    });

    const chips = ['Todos', ...MUSCLE_GROUPS]
      .map(
        (m) =>
          `<button class="filter-chip ${selectedMuscle === m ? 'active' : ''}" data-muscle="${esc(m)}">${esc(m)}</button>`
      )
      .join('');

    const items = filtered
      .map(
        (ex) => `
        <button class="picker-item" data-pick-id="${esc(ex.id)}">
          <div>
            <div class="picker-item-name">${esc(ex.name)}</div>
            <div class="picker-item-sub">${esc(ex.muscle)}${ex.equipment ? ' · ' + esc(ex.equipment) : ''}</div>
          </div>
          <span class="badge badge-accent">+ Añadir</span>
        </button>
      `
      )
      .join('');

    const html = `
      <div style="display:flex; gap:8px; margin-bottom:10px;">
        <input id="picker-search" class="input" type="search" placeholder="Buscar ejercicio..." value="${esc(query)}">
        <button class="btn btn-secondary" id="btn-create-custom-ex" style="white-space:nowrap;">+ Nuevo</button>
      </div>
      <div class="chip-bar">${chips}</div>
      <div class="picker-list" id="picker-list">
        ${items || '<div class="empty-state" style="padding:20px;"><p>No se encontraron ejercicios. ¡Créalo con "+ Nuevo"!</p></div>'}
      </div>
      ${onBack ? '<button class="btn btn-ghost btn-block" id="btn-picker-back" style="margin-top:12px;">← Volver</button>' : ''}
    `;

    openModal('Elegir ejercicio', html, (body) => {
      const searchEl = body.querySelector('#picker-search');
      searchEl.focus();
      searchEl.setSelectionRange(searchEl.value.length, searchEl.value.length);

      searchEl.addEventListener('input', (e) => {
        query = e.target.value.trim().toLowerCase();
        renderPickerListOnly(body);
      });

      body.querySelectorAll('.filter-chip').forEach((chip) => {
        chip.addEventListener('click', () => {
          selectedMuscle = chip.dataset.muscle;
          body.querySelectorAll('.filter-chip').forEach((c) => c.classList.toggle('active', c.dataset.muscle === selectedMuscle));
          renderPickerListOnly(body);
        });
      });

      body.querySelector('#btn-create-custom-ex').addEventListener('click', () => {
        openCreateCustomExerciseModal((newEx) => {
          onPick(newEx);
        }, renderPicker);
      });

      body.querySelector('#btn-picker-back')?.addEventListener('click', onBack);
      bindPickButtons(body);
    });
  };

  const renderPickerListOnly = (body) => {
    const all = getAllExercises(state);
    const filtered = all.filter((ex) => {
      const mOk = selectedMuscle === 'Todos' || ex.muscle === selectedMuscle;
      const qOk = !query || ex.name.toLowerCase().includes(query) || ex.muscle.toLowerCase().includes(query);
      return mOk && qOk;
    });
    const listEl = body.querySelector('#picker-list');
    listEl.innerHTML = filtered.length
      ? filtered
          .map(
            (ex) => `
          <button class="picker-item" data-pick-id="${esc(ex.id)}">
            <div>
              <div class="picker-item-name">${esc(ex.name)}</div>
              <div class="picker-item-sub">${esc(ex.muscle)}${ex.equipment ? ' · ' + esc(ex.equipment) : ''}</div>
            </div>
            <span class="badge badge-accent">+ Añadir</span>
          </button>
        `
          )
          .join('')
      : '<div class="empty-state" style="padding:20px;"><p>Sin resultados. Pulsa "+ Nuevo" para añadirlo.</p></div>';
    bindPickButtons(body);
  };

  const bindPickButtons = (body) => {
    body.querySelectorAll('[data-pick-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const ex = getExerciseById(state, btn.dataset.pickId);
        onPick(ex);
      });
    });
  };

  renderPicker();
}

function openCreateCustomExerciseModal(onCreated, onCancel) {
  const muscleOpts = MUSCLE_GROUPS.map((m) => `<option value="${esc(m)}">${esc(m)}</option>`).join('');
  const html = `
    <div class="form-group">
      <label class="form-label">Nombre del ejercicio</label>
      <input id="custom-ex-name" class="input" type="text" placeholder="Ej: Press convergente Hammer">
    </div>
    <div class="form-group">
      <label class="form-label">Grupo muscular</label>
      <select id="custom-ex-muscle" class="select">${muscleOpts}</select>
    </div>
    <div class="form-group">
      <label class="form-label">Equipamiento (opcional)</label>
      <input id="custom-ex-eq" class="input" type="text" placeholder="Ej: Máquina, Barra, Polea, Mancuernas">
    </div>
    <div style="display:flex; gap:10px; margin-top:16px;">
      <button class="btn btn-secondary" style="flex:1;" id="btn-ce-cancel">Cancelar</button>
      <button class="btn btn-primary" style="flex:2;" id="btn-ce-save">Crear ejercicio</button>
    </div>
  `;
  openModal('Nuevo ejercicio personalizado', html, (body) => {
    body.querySelector('#custom-ex-name').focus();
    body.querySelector('#btn-ce-cancel').addEventListener('click', () => {
      if (onCancel) onCancel();
      else closeModal();
    });
    body.querySelector('#btn-ce-save').addEventListener('click', () => {
      const name = body.querySelector('#custom-ex-name').value.trim();
      const muscle = body.querySelector('#custom-ex-muscle').value;
      const equipment = body.querySelector('#custom-ex-eq').value.trim();
      if (!name) {
        showToast('Escribe el nombre del ejercicio');
        return;
      }
      const newEx = { id: uid('ex'), name, muscle, equipment, custom: true };
      state.customExercises.unshift(newEx);
      persist();
      showToast(`"${name}" añadido`);
      if (onCreated) onCreated(newEx);
      else closeModal();
    });
  });
}

function openExerciseLibraryModal() {
  openExercisePickerModal((ex) => {
    // When picked from library view, show quick info & persistent note editor
    const stats = getExerciseStats(state, ex.id);
    const note = state.exerciseNotes[ex.id] || '';
    const html = `
      <div class="badge badge-accent" style="margin-bottom:10px;">${esc(ex.muscle)}${ex.equipment ? ' · ' + esc(ex.equipment) : ''}</div>
      <div class="stats-grid">
        <div class="stat-tile"><span class="stat-value">${stats.maxWeight} ${unit()}</span><span class="stat-label">Peso máx</span></div>
        <div class="stat-tile"><span class="stat-value accent">${stats.best1RM} ${unit()}</span><span class="stat-label">1RM est.</span></div>
        <div class="stat-tile"><span class="stat-value">${stats.totalSets}</span><span class="stat-label">Series</span></div>
      </div>
      <div class="form-group">
        <label class="form-label">Nota permanente para este ejercicio</label>
        <textarea id="lib-ex-note" class="textarea" placeholder="Ej: Altura asiento 3, agarre supino...">${esc(note)}</textarea>
      </div>
      <div style="display:flex; gap:10px;">
        <button class="btn btn-secondary" style="flex:1;" id="btn-lib-back">← Lista</button>
        <button class="btn btn-primary" style="flex:2;" id="btn-lib-save">Guardar nota</button>
      </div>
    `;
    openModal(ex.name, html, (body) => {
      body.querySelector('#btn-lib-back').addEventListener('click', openExerciseLibraryModal);
      body.querySelector('#btn-lib-save').addEventListener('click', () => {
        state.exerciseNotes[ex.id] = body.querySelector('#lib-ex-note').value.trim();
        persist();
        showToast('Nota guardada');
        closeModal();
      });
    });
  });
}

// =========================================================
// ACTIVE WORKOUT MODE
// =========================================================
function startWorkoutFromRoutine(routine) {
  if (state.activeWorkout) {
    if (!confirm(`Ya tienes un entreno activo ("${state.activeWorkout.name}"). ¿Quieres abrirlo en lugar de iniciar uno nuevo?`)) {
      restTimer.stop();
    } else {
      openWorkoutOverlay();
      return;
    }
  }

  const exercises = routine
    ? routine.exercises.map((ex) => {
        const prev = getPreviousExerciseLog(state, ex.exerciseId);
        return {
          uid: uid('wex'),
          exerciseId: ex.exerciseId,
          restSeconds: ex.restSeconds ?? state.settings.defaultRest,
          note: ex.note || state.exerciseNotes[ex.exerciseId] || '',
          sets: ex.sets.map((s, idx) => ({
            id: uid('set'),
            type: s.type || 'N',
            weight: prev?.sets[idx]?.weight ?? s.weight ?? '',
            reps: prev?.sets[idx]?.reps ?? s.reps ?? '',
            completed: false
          }))
        };
      })
    : [];

  state.activeWorkout = {
    id: uid('wk'),
    routineId: routine ? routine.id : null,
    name: routine ? routine.name : 'Entrenamiento libre',
    startedAt: Date.now(),
    note: '',
    exercises
  };

  persist();
  if (state.settings.wakeLockEnabled) restTimer.requestWakeLock();
  openWorkoutOverlay();
}

function openWorkoutOverlay() {
  if (!state.activeWorkout) return;
  workoutOverlayOpen = true;
  document.body.classList.add('workout-open');
  $workoutOverlay.classList.remove('hidden');
  updateMinimizedBar();
  renderActiveWorkout();
  startElapsedClock();
}

function minimizeWorkoutOverlay() {
  workoutOverlayOpen = false;
  document.body.classList.remove('workout-open');
  $workoutOverlay.classList.add('hidden');
  render();
}

function startElapsedClock() {
  clearInterval(workoutElapsedInterval);
  workoutElapsedInterval = setInterval(() => {
    if (!state.activeWorkout) {
      clearInterval(workoutElapsedInterval);
      return;
    }
    const elapsedEl = document.getElementById('wk-elapsed');
    if (elapsedEl) {
      elapsedEl.textContent = formatDuration(Date.now() - state.activeWorkout.startedAt);
    }
    if (!workoutOverlayOpen) updateMinimizedBar();
  }, 1000);
}

function updateLiveMetricsUI() {
  if (!state.activeWorkout) return;
  const volEl = document.getElementById('wk-volume');
  const setsEl = document.getElementById('wk-sets');
  if (volEl) volEl.textContent = formatVolume(calcWorkoutVolume(state.activeWorkout));
  if (setsEl) setsEl.textContent = String(countCompletedSets(state.activeWorkout));
}

function renderActiveWorkout() {
  const wk = state.activeWorkout;
  if (!wk) return;

  const exercisesHtml = wk.exercises.length
    ? wk.exercises
        .map((ex, exIdx) => {
          const info = getExerciseById(state, ex.exerciseId);
          const prevLog = getPreviousExerciseLog(state, ex.exerciseId);
          let normalCounter = 0;

          const setsHtml = ex.sets
            .map((s, sIdx) => {
              if (s.type === 'N') normalCounter += 1;
              const setBadgeText = s.type === 'N' ? normalCounter : s.type;
              const prevSet = prevLog?.sets[sIdx];
              const prevText = prevSet ? `${prevSet.weight}×${prevSet.reps}` : '—';

              return `
                <div class="set-row ${s.completed ? 'completed' : ''}" data-ex-idx="${exIdx}" data-set-idx="${sIdx}">
                  <button class="set-type-btn type-${esc(s.type)}" data-act="cycle-type" title="Cambiar tipo de serie (Normal / Calentamiento / Drop / Fallo)">
                    ${setBadgeText}
                  </button>
                  <button class="set-prev" data-act="copy-prev" data-pw="${prevSet?.weight ?? ''}" data-pr="${prevSet?.reps ?? ''}" title="Toca para copiar marca anterior" style="text-align:left;">
                    ${esc(prevText)}
                  </button>
                  <input class="set-input" type="number" step="0.5" min="0" inputmode="decimal" placeholder="0" data-field="weight" value="${s.weight === '' ? '' : esc(s.weight)}">
                  <input class="set-input" type="number" min="0" inputmode="numeric" placeholder="0" data-field="reps" value="${s.reps === '' ? '' : esc(s.reps)}">
                  <button class="set-check-btn" data-act="toggle-set" aria-label="Marcar serie completada">
                    ✓
                  </button>
                </div>
              `;
            })
            .join('');

          return `
            <article class="ex-card" data-ex-idx="${exIdx}">
              <div class="ex-card-head">
                <div>
                  <h3 class="ex-card-title">${esc(info.name)}</h3>
                  <div class="ex-card-sub">
                    <span class="badge">${esc(info.muscle)}</span>
                    <button class="rest-chip" data-act="edit-rest" data-ex-idx="${exIdx}">
                      ⏱ ${ex.restSeconds}s
                    </button>
                  </div>
                </div>
                <div style="display:flex; gap:4px;">
                  <button class="icon-btn" data-act="move-ex-up" data-ex-idx="${exIdx}" ${exIdx === 0 ? 'disabled style="opacity:0.35"' : ''} title="Subir">↑</button>
                  <button class="icon-btn" data-act="move-ex-down" data-ex-idx="${exIdx}" ${exIdx === wk.exercises.length - 1 ? 'disabled style="opacity:0.35"' : ''} title="Bajar">↓</button>
                  <button class="icon-btn danger" data-act="remove-ex" data-ex-idx="${exIdx}" title="Quitar ejercicio">✕</button>
                </div>
              </div>

              <textarea class="ex-note-box" rows="1" placeholder="Añadir nota del ejercicio (agarre, sensaciones, asiento...)" data-act="ex-note" data-ex-idx="${exIdx}">${esc(ex.note || '')}</textarea>

              <div class="sets-header">
                <span>Set</span>
                <span>Anterior</span>
                <span>${unit().toUpperCase()}</span>
                <span>Reps</span>
                <span>OK</span>
              </div>

              <div class="sets-list">${setsHtml}</div>

              <div class="ex-card-footer">
                <button class="btn btn-secondary btn-sm" style="flex:1;" data-act="add-set" data-ex-idx="${exIdx}">+ Añadir serie</button>
                ${
                  ex.sets.length > 1
                    ? `<button class="btn btn-ghost btn-sm" data-act="del-last-set" data-ex-idx="${exIdx}" title="Quitar última serie">− Quitar serie</button>`
                    : ''
                }
              </div>
            </article>
          `;
        })
        .join('')
    : `
      <div class="card empty-state">
        <h3>Sin ejercicios en esta sesión</h3>
        <p>Pulsa "+ Añadir ejercicio" para empezar a registrar series.</p>
      </div>
    `;

  $workoutOverlay.innerHTML = `
    <div class="workout-topbar">
      <div class="workout-topbar-row">
        <button class="icon-btn" id="wk-minimize" title="Minimizar" aria-label="Minimizar">↓</button>
        <div class="workout-title-wrap">
          <input id="wk-name-input" class="workout-title-input" value="${esc(wk.name)}" aria-label="Nombre del entrenamiento">
        </div>
        <button class="icon-btn" id="wk-plate-btn" title="Calculadora de discos" aria-label="Calculadora de discos">⚖</button>
        <button class="btn btn-success btn-sm" id="wk-finish-top">Finalizar</button>
      </div>
      <div class="workout-live-metrics">
        <div class="live-metric">
          <strong id="wk-elapsed">${formatDuration(Date.now() - wk.startedAt)}</strong>
          <span>Tiempo</span>
        </div>
        <div class="live-metric">
          <strong id="wk-volume">${formatVolume(calcWorkoutVolume(wk))}</strong>
          <span>Volumen</span>
        </div>
        <div class="live-metric">
          <strong id="wk-sets">${countCompletedSets(wk)}</strong>
          <span>Series</span>
        </div>
      </div>
    </div>

    <div class="workout-body" id="workout-body">
      ${exercisesHtml}

      <button class="btn btn-secondary btn-block" id="wk-add-exercise" style="margin-bottom:10px;">
        + Añadir ejercicio
      </button>

      <div style="display:flex; gap:10px; margin-top:16px;">
        <button class="btn btn-danger" style="flex:1;" id="wk-discard">Descartar</button>
        <button class="btn btn-primary" style="flex:2;" id="wk-finish-bottom">Finalizar entreno</button>
      </div>
    </div>
  `;

  bindActiveWorkoutEvents();
}

function bindActiveWorkoutEvents() {
  const wk = state.activeWorkout;
  if (!wk) return;

  document.getElementById('wk-minimize').addEventListener('click', minimizeWorkoutOverlay);
  document.getElementById('wk-plate-btn').addEventListener('click', openPlateCalculatorModal);
  document.getElementById('wk-finish-top').addEventListener('click', openFinishWorkoutModal);
  document.getElementById('wk-finish-bottom').addEventListener('click', openFinishWorkoutModal);

  document.getElementById('wk-name-input').addEventListener('input', (e) => {
    wk.name = e.target.value;
    persist();
  });

  document.getElementById('wk-discard').addEventListener('click', () => {
    if (confirm('¿Seguro que quieres descartar este entrenamiento? Se perderán las series registradas hoy.')) {
      state.activeWorkout = null;
      persist();
      restTimer.stop();
      restTimer.releaseWakeLock();
      minimizeWorkoutOverlay();
      showToast('Entrenamiento descartado');
    }
  });

  document.getElementById('wk-add-exercise').addEventListener('click', () => {
    openExercisePickerModal((picked) => {
      const prev = getPreviousExerciseLog(state, picked.id);
      const w = prev?.sets[0]?.weight ?? '';
      const r = prev?.sets[0]?.reps ?? 10;
      wk.exercises.push({
        uid: uid('wex'),
        exerciseId: picked.id,
        restSeconds: state.settings.defaultRest,
        note: state.exerciseNotes[picked.id] || '',
        sets: [
          { id: uid('set'), type: 'N', weight: w, reps: r, completed: false },
          { id: uid('set'), type: 'N', weight: w, reps: r, completed: false },
          { id: uid('set'), type: 'N', weight: w, reps: r, completed: false }
        ]
      });
      persist();
      closeModal();
      renderActiveWorkout();
    });
  });

  // Exercise-level controls
  $workoutOverlay.querySelectorAll('[data-act="ex-note"]').forEach((ta) => {
    const autoResize = () => {
      ta.style.height = 'auto';
      ta.style.height = `${Math.max(38, ta.scrollHeight)}px`;
    };
    autoResize();
    ta.addEventListener('input', () => {
      autoResize();
      const idx = Number(ta.dataset.exIdx);
      wk.exercises[idx].note = ta.value;
      state.exerciseNotes[wk.exercises[idx].exerciseId] = ta.value;
      persist();
    });
  });

  $workoutOverlay.querySelectorAll('[data-act="edit-rest"]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.exIdx);
      openRestSecondsModal(wk.exercises[idx], () => {
        persist();
        renderActiveWorkout();
      });
    });
  });

  $workoutOverlay.querySelectorAll('[data-act="move-ex-up"]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.exIdx);
      if (idx <= 0) return;
      const [item] = wk.exercises.splice(idx, 1);
      wk.exercises.splice(idx - 1, 0, item);
      persist();
      renderActiveWorkout();
    });
  });

  $workoutOverlay.querySelectorAll('[data-act="move-ex-down"]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.exIdx);
      if (idx >= wk.exercises.length - 1) return;
      const [item] = wk.exercises.splice(idx, 1);
      wk.exercises.splice(idx + 1, 0, item);
      persist();
      renderActiveWorkout();
    });
  });

  $workoutOverlay.querySelectorAll('[data-act="remove-ex"]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.exIdx);
      const info = getExerciseById(state, wk.exercises[idx].exerciseId);
      if (confirm(`¿Quitar "${info.name}" de este entrenamiento?`)) {
        wk.exercises.splice(idx, 1);
        persist();
        renderActiveWorkout();
      }
    });
  });

  $workoutOverlay.querySelectorAll('[data-act="add-set"]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.exIdx);
      const ex = wk.exercises[idx];
      const last = ex.sets[ex.sets.length - 1] || { weight: '', reps: 10, type: 'N' };
      ex.sets.push({
        id: uid('set'),
        type: 'N',
        weight: last.weight,
        reps: last.reps,
        completed: false
      });
      persist();
      renderActiveWorkout();
    });
  });

  $workoutOverlay.querySelectorAll('[data-act="del-last-set"]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.exIdx);
      const ex = wk.exercises[idx];
      if (ex.sets.length > 1) {
        ex.sets.pop();
        persist();
        renderActiveWorkout();
      }
    });
  });

  // Set-level controls
  $workoutOverlay.querySelectorAll('.set-row').forEach((row) => {
    const exIdx = Number(row.dataset.exIdx);
    const setIdx = Number(row.dataset.setIdx);
    const ex = wk.exercises[exIdx];
    const setObj = ex.sets[setIdx];

    row.querySelector('[data-act="cycle-type"]').addEventListener('click', () => {
      const cycle = ['N', 'W', 'D', 'F'];
      const next = cycle[(cycle.indexOf(setObj.type) + 1) % cycle.length];
      setObj.type = next;
      const labels = { N: 'Serie normal', W: 'Calentamiento (W)', D: 'Drop set (D)', F: 'Al fallo (F)' };
      persist();
      renderActiveWorkout();
      showToast(labels[next]);
    });

    row.querySelector('[data-act="copy-prev"]').addEventListener('click', (e) => {
      const pw = e.currentTarget.dataset.pw;
      const pr = e.currentTarget.dataset.pr;
      if (!pw && !pr) return;
      setObj.weight = pw;
      setObj.reps = pr;
      persist();
      renderActiveWorkout();
    });

    row.querySelectorAll('.set-input').forEach((inp) => {
      inp.addEventListener('input', () => {
        setObj[inp.dataset.field] = inp.value;
        persist();
        updateLiveMetricsUI();
      });
    });

    row.querySelector('[data-act="toggle-set"]').addEventListener('click', () => {
      const nowCompleted = !setObj.completed;
      setObj.completed = nowCompleted;
      row.classList.toggle('completed', nowCompleted);
      persist();
      updateLiveMetricsUI();

      if (nowCompleted) {
        const info = getExerciseById(state, ex.exerciseId);
        // Launch rest timer for this exercise
        restTimer.start(ex.restSeconds ?? state.settings.defaultRest, info.name);

        // PR Check (only on non-warmup sets)
        if (setObj.type !== 'W') {
          const prevBest = getBest1RMForExercise(state, ex.exerciseId);
          const current1RM = estimate1RM(setObj.weight, setObj.reps);
          if (prevBest > 0 && current1RM > prevBest) {
            showToast(`🏆 ¡Nuevo PR en ${info.name}! (1RM est. ${current1RM} ${unit()})`);
          }
        }
      }
    });
  });
}

function openRestSecondsModal(exerciseObj, onUpdate) {
  const presets = [30, 45, 60, 75, 90, 120, 150, 180, 240];
  const info = getExerciseById(state, exerciseObj.exerciseId);

  const presetsHtml = presets
    .map(
      (sec) =>
        `<button class="btn ${exerciseObj.restSeconds === sec ? 'btn-primary' : 'btn-secondary'} btn-sm" data-preset="${sec}">${sec}s</button>`
    )
    .join('');

  const html = `
    <p style="margin:0 0 12px; color:var(--text-muted); font-size:0.88rem;">
      Tiempo de descanso automático al completar una serie de <strong>${esc(info.name)}</strong>:
    </p>
    <div style="display:grid; grid-template-columns:repeat(3, 1fr); gap:8px; margin-bottom:14px;">
      ${presetsHtml}
    </div>
    <div class="form-group">
      <label class="form-label">Segundos personalizados</label>
      <input id="custom-rest-input" class="input" type="number" min="5" max="600" inputmode="numeric" value="${exerciseObj.restSeconds}">
    </div>
    <div style="display:flex; gap:10px;">
      <button class="btn btn-secondary" style="flex:1;" id="btn-rest-start-now">▶ Iniciar ahora</button>
      <button class="btn btn-primary" style="flex:1;" id="btn-rest-save">Guardar</button>
    </div>
  `;

  openModal('Temporizador de descanso', html, (body) => {
    const input = body.querySelector('#custom-rest-input');
    body.querySelectorAll('[data-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        input.value = btn.dataset.preset;
        exerciseObj.restSeconds = Number(btn.dataset.preset);
        onUpdate();
        closeModal();
      });
    });

    body.querySelector('#btn-rest-save').addEventListener('click', () => {
      exerciseObj.restSeconds = Math.max(5, parseInt(input.value, 10) || state.settings.defaultRest);
      onUpdate();
      closeModal();
    });

    body.querySelector('#btn-rest-start-now').addEventListener('click', () => {
      exerciseObj.restSeconds = Math.max(5, parseInt(input.value, 10) || state.settings.defaultRest);
      onUpdate();
      restTimer.start(exerciseObj.restSeconds, info.name);
      closeModal();
    });
  });
}

function openFinishWorkoutModal() {
  const wk = state.activeWorkout;
  if (!wk) return;

  const completedSets = countCompletedSets(wk);
  const volume = calcWorkoutVolume(wk);
  const durationMs = Date.now() - wk.startedAt;

  // Detect PRs achieved in this session
  const prs = [];
  for (const ex of wk.exercises) {
    const prevBest = getBest1RMForExercise(state, ex.exerciseId);
    let sessionBest = 0;
    for (const s of ex.sets) {
      if (s.completed && s.type !== 'W') {
        const rm = estimate1RM(s.weight, s.reps);
        if (rm > sessionBest) sessionBest = rm;
      }
    }
    if (sessionBest > 0 && prevBest > 0 && sessionBest > prevBest) {
      prs.push({ name: getExerciseById(state, ex.exerciseId).name, rm: sessionBest });
    }
  }

  const linkedRoutine = wk.routineId ? state.routines.find((r) => r.id === wk.routineId) : null;

  const html = `
    <div class="stats-grid">
      <div class="stat-tile"><span class="stat-value">${formatDuration(durationMs)}</span><span class="stat-label">Duración</span></div>
      <div class="stat-tile"><span class="stat-value accent">${formatVolume(volume)}</span><span class="stat-label">Volumen</span></div>
      <div class="stat-tile"><span class="stat-value">${completedSets}</span><span class="stat-label">Series</span></div>
    </div>

    ${
      completedSets === 0
        ? `<div class="card" style="background:var(--warning-bg); border-color:rgba(245,158,11,0.3); font-size:0.86rem;">
             No has marcado ninguna serie como completada (✓). Puedes volver y marcarlas o guardar igualmente.
           </div>`
        : ''
    }

    ${
      prs.length
        ? `<div class="card" style="background:var(--warning-bg); border-color:rgba(245,158,11,0.35);">
             <div style="font-weight:800; color:var(--warning); margin-bottom:4px;">🏆 ¡${prs.length} Nuevo(s) Récord(s) Personal(es)!</div>
             ${prs.map((p) => `<div style="font-size:0.84rem;">• ${esc(p.name)} — 1RM est. ${p.rm} ${unit()}</div>`).join('')}
           </div>`
        : ''
    }

    <div class="form-group">
      <label class="form-label">Nota general del entrenamiento (opcional)</label>
      <textarea id="finish-wk-note" class="textarea" placeholder="Sensaciones, energía, sueño...">${esc(wk.note || '')}</textarea>
    </div>

    ${
      linkedRoutine
        ? `<label style="display:flex; align-items:center; gap:10px; margin-bottom:16px; font-size:0.88rem; cursor:pointer;">
             <input type="checkbox" id="finish-update-routine" checked style="width:20px; height:20px; accent-color:var(--accent);">
             <span>Actualizar la rutina <strong>${esc(linkedRoutine.name)}</strong> con los pesos, series, descansos y notas de hoy</span>
           </label>`
        : ''
    }

    <div style="display:flex; gap:10px;">
      <button class="btn btn-secondary" style="flex:1;" id="btn-finish-cancel">Seguir</button>
      <button class="btn btn-primary" style="flex:2;" id="btn-finish-confirm">Guardar entreno</button>
    </div>
  `;

  openModal('Finalizar entrenamiento', html, (body) => {
    body.querySelector('#btn-finish-cancel').addEventListener('click', closeModal);
    body.querySelector('#btn-finish-confirm').addEventListener('click', () => {
      const note = body.querySelector('#finish-wk-note').value.trim();
      const shouldUpdateRoutine = body.querySelector('#finish-update-routine')?.checked;

      // Save finished log
      const logEntry = {
        id: wk.id,
        routineId: wk.routineId,
        name: wk.name.trim() || 'Entrenamiento',
        startedAt: new Date(wk.startedAt).toISOString(),
        finishedAt: new Date().toISOString(),
        durationMs,
        volume,
        completedSets,
        prCount: prs.length,
        note,
        exercises: wk.exercises.map((ex) => ({
          exerciseId: ex.exerciseId,
          restSeconds: ex.restSeconds,
          note: ex.note || '',
          sets: ex.sets.map((s) => ({
            type: s.type,
            weight: Number(s.weight) || 0,
            reps: Number(s.reps) || 0,
            completed: Boolean(s.completed)
          }))
        }))
      };

      state.history.unshift(logEntry);

      // Update template if opted in
      if (linkedRoutine && shouldUpdateRoutine) {
        linkedRoutine.exercises = wk.exercises.map((ex) => ({
          exerciseId: ex.exerciseId,
          restSeconds: ex.restSeconds,
          note: ex.note || '',
          sets: ex.sets.map((s) => ({
            type: s.type || 'N',
            weight: Number(s.weight) || 0,
            reps: Number(s.reps) || 10
          }))
        }));
      }

      // Persist exercise notes
      wk.exercises.forEach((ex) => {
        if (ex.note && ex.note.trim()) {
          state.exerciseNotes[ex.exerciseId] = ex.note.trim();
        }
      });

      state.activeWorkout = null;
      persist();
      restTimer.stop();
      restTimer.releaseWakeLock();
      closeModal();

      workoutOverlayOpen = false;
      document.body.classList.remove('workout-open');
      $workoutOverlay.classList.add('hidden');
      currentTab = 'history';
      $navItems.forEach((n) => n.classList.toggle('active', n.dataset.tab === currentTab));
      render();
      showToast('🔥 ¡Entrenamiento guardado!');
    });
  });
}

// =========================================================
// TAB 2: HISTORY
// =========================================================
function renderHistoryTab() {
  const totalWorkouts = state.history.length;
  const totalVol = state.history.reduce((acc, w) => acc + (w.volume || 0), 0);
  const totalSets = state.history.reduce((acc, w) => acc + (w.completedSets || 0), 0);

  if (!totalWorkouts) {
    $main.innerHTML = `
      <div class="card empty-state">
        <h3>Aún no hay entrenamientos</h3>
        <p>Inicia una rutina desde la pestaña Rutinas y al terminar aparecerá aquí tu historial completo.</p>
        <button class="btn btn-primary" id="btn-go-routines">Ir a Rutinas</button>
      </div>
    `;
    document.getElementById('btn-go-routines').addEventListener('click', () => {
      currentTab = 'routines';
      $navItems.forEach((n) => n.classList.toggle('active', n.dataset.tab === 'routines'));
      render();
    });
    return;
  }

  const cardsHtml = state.history
    .map((w) => {
      const exBlocks = w.exercises
        .map((ex) => {
          const completed = ex.sets.filter((s) => s.completed);
          if (!completed.length) return '';
          const info = getExerciseById(state, ex.exerciseId);
          const pills = completed
            .map((s) => {
              const prefix = s.type && s.type !== 'N' ? `[${s.type}] ` : '';
              return `<span class="history-set-pill">${prefix}${s.weight}${unit()} × ${s.reps}</span>`;
            })
            .join('');
          return `
            <div class="history-detail-ex">
              <h4>${esc(info.name)}</h4>
              ${ex.note ? `<p class="history-detail-note">“${esc(ex.note)}”</p>` : ''}
              <div class="history-sets-inline">${pills}</div>
            </div>
          `;
        })
        .join('');

      return `
        <article class="card">
          <div class="history-card-head">
            <div>
              <h3 class="routine-name">${esc(w.name)}</h3>
              <div class="history-date">${formatFullDate(w.finishedAt || w.startedAt)}</div>
            </div>
            <div style="display:flex; gap:6px;">
              <button class="icon-btn" data-hist-repeat="${esc(w.id)}" title="Repetir este entreno">↻</button>
              <button class="icon-btn danger" data-hist-del="${esc(w.id)}" title="Eliminar del historial">🗑</button>
            </div>
          </div>
          <div class="history-pills">
            <span class="badge">⏱ ${formatDuration(w.durationMs || 0)}</span>
            <span class="badge badge-accent">🏋 ${formatVolume(w.volume || 0)}</span>
            <span class="badge">${w.completedSets || 0} ${(w.completedSets || 0) === 1 ? 'serie' : 'series'}</span>
            ${w.prCount ? `<span class="badge badge-pr">🏆 ${w.prCount} PR</span>` : ''}
          </div>
          ${w.note ? `<p class="history-detail-note" style="margin-bottom:8px;">📝 ${esc(w.note)}</p>` : ''}
          ${exBlocks || '<div class="routine-meta">Sin series marcadas</div>'}
        </article>
      `;
    })
    .join('');

  $main.innerHTML = `
    <div class="stats-grid">
      <div class="stat-tile">
        <span class="stat-value accent">${totalWorkouts}</span>
        <span class="stat-label">Entrenos</span>
      </div>
      <div class="stat-tile">
        <span class="stat-value">${formatVolume(totalVol)}</span>
        <span class="stat-label">Volumen total</span>
      </div>
      <div class="stat-tile">
        <span class="stat-value">${totalSets}</span>
        <span class="stat-label">Series totales</span>
      </div>
    </div>
    ${cardsHtml}
  `;

  $main.querySelectorAll('[data-hist-del]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (confirm('¿Eliminar esta sesión del historial?')) {
        state.history = state.history.filter((w) => w.id !== btn.dataset.histDel);
        persist();
        render();
        showToast('Sesión eliminada');
      }
    });
  });

  $main.querySelectorAll('[data-hist-repeat]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const w = state.history.find((h) => h.id === btn.dataset.histRepeat);
      if (!w) return;
      startWorkoutFromRoutine({
        id: w.routineId || null,
        name: w.name,
        exercises: w.exercises
      });
    });
  });
}

// =========================================================
// TAB 3: PROGRESS & CHARTS
// =========================================================
function renderProgressTab() {
  // Gather exercises that appear in history first, then all others
  const loggedIds = new Set();
  for (const w of state.history) {
    for (const ex of w.exercises) {
      if (ex.sets.some((s) => s.completed)) loggedIds.add(ex.exerciseId);
    }
  }

  const allExercises = getAllExercises(state);
  const loggedExercises = allExercises.filter((e) => loggedIds.has(e.id));
  const otherExercises = allExercises.filter((e) => !loggedIds.has(e.id));

  if (!selectedProgressExerciseId) {
    selectedProgressExerciseId = loggedExercises[0]?.id || allExercises[0]?.id;
  }

  const stats = getExerciseStats(state, selectedProgressExerciseId);
  const optionsHtml = `
    ${
      loggedExercises.length
        ? `<optgroup label="Con historial (${loggedExercises.length})">
            ${loggedExercises
              .map(
                (e) =>
                  `<option value="${esc(e.id)}" ${e.id === selectedProgressExerciseId ? 'selected' : ''}>${esc(e.name)}</option>`
              )
              .join('')}
           </optgroup>`
        : ''
    }
    <optgroup label="Todos los ejercicios">
      ${otherExercises
        .map(
          (e) =>
            `<option value="${esc(e.id)}" ${e.id === selectedProgressExerciseId ? 'selected' : ''}>${esc(e.name)}</option>`
        )
        .join('')}
    </optgroup>
  `;

  // Muscle volume breakdown across all history
  const muscleCounts = {};
  let maxMuscleSets = 1;
  for (const w of state.history) {
    for (const ex of w.exercises) {
      const done = ex.sets.filter((s) => s.completed).length;
      if (!done) continue;
      const m = getExerciseById(state, ex.exerciseId).muscle || 'Otros';
      muscleCounts[m] = (muscleCounts[m] || 0) + done;
      if (muscleCounts[m] > maxMuscleSets) maxMuscleSets = muscleCounts[m];
    }
  }

  const muscleBarsHtml = Object.keys(muscleCounts).length
    ? Object.entries(muscleCounts)
        .sort((a, b) => b[1] - a[1])
        .map(
          ([muscle, sets]) => `
          <div style="margin-bottom:10px;">
            <div style="display:flex; justify-content:space-between; font-size:0.84rem; margin-bottom:4px;">
              <span>${esc(muscle)}</span>
              <span style="color:var(--text-muted); font-variant-numeric:tabular-nums;">${sets} ${sets === 1 ? 'serie' : 'series'}</span>
            </div>
            <div style="height:8px; background:var(--surface-2); border-radius:999px; overflow:hidden;">
              <div style="height:100%; width:${Math.round((sets / maxMuscleSets) * 100)}%; background:var(--accent-gradient); border-radius:999px;"></div>
            </div>
          </div>
        `
        )
        .join('')
    : '<p style="color:var(--text-muted); font-size:0.86rem; margin:0;">Completa tu primer entreno para ver el reparto de series por grupo muscular.</p>';

  $main.innerHTML = `
    <div class="card">
      <div class="form-group" style="margin-bottom:12px;">
        <label class="form-label">Selecciona un ejercicio</label>
        <select id="prog-ex-select" class="select">${optionsHtml}</select>
      </div>

      <div class="stats-grid" style="margin-bottom:12px;">
        <div class="stat-tile">
          <span class="stat-value accent">${stats.best1RM} ${unit()}</span>
          <span class="stat-label">1RM estimado</span>
        </div>
        <div class="stat-tile">
          <span class="stat-value">${stats.maxWeight} ${unit()}</span>
          <span class="stat-label">Peso máximo</span>
        </div>
        <div class="stat-tile">
          <span class="stat-value">${stats.totalSets}</span>
          <span class="stat-label">Series totales</span>
        </div>
      </div>

      <div class="chip-bar" style="margin-bottom:4px;">
        <button class="filter-chip ${selectedProgressMetric === 'best1RM' ? 'active' : ''}" data-metric="best1RM">1RM estimado</button>
        <button class="filter-chip ${selectedProgressMetric === 'maxWeight' ? 'active' : ''}" data-metric="maxWeight">Peso máximo</button>
        <button class="filter-chip ${selectedProgressMetric === 'volume' ? 'active' : ''}" data-metric="volume">Volumen sesión</button>
      </div>

      <div class="chart-box">
        ${renderLineChartSVG(stats.timeline, selectedProgressMetric)}
      </div>
    </div>

    <div class="card">
      <h3 class="section-title" style="margin-bottom:14px;">Series por grupo muscular</h3>
      ${muscleBarsHtml}
    </div>
  `;

  document.getElementById('prog-ex-select').addEventListener('change', (e) => {
    selectedProgressExerciseId = e.target.value;
    renderProgressTab();
  });

  $main.querySelectorAll('[data-metric]').forEach((btn) => {
    btn.addEventListener('click', () => {
      selectedProgressMetric = btn.dataset.metric;
      renderProgressTab();
    });
  });
}

function renderLineChartSVG(timeline, metric) {
  if (!timeline.length) {
    return `<div style="height:170px; display:flex; align-items:center; justify-content:center; color:var(--text-muted); font-size:0.86rem; text-align:center; padding:12px;">
      Sin registros todavía para este ejercicio.<br>Cuando lo entrenes aparecerá tu gráfica de evolución aquí.
    </div>`;
  }

  const values = timeline.map((p) => p[metric]);
  const minV = Math.min(...values);
  const maxV = Math.max(...values);
  const padMin = minV === maxV ? Math.max(0, minV * 0.85) : minV - (maxV - minV) * 0.15;
  const padMax = minV === maxV ? (maxV || 10) * 1.15 : maxV + (maxV - minV) * 0.15;
  const range = Math.max(0.1, padMax - padMin);

  const W = 440;
  const H = 185;
  const padL = 42;
  const padR = 18;
  const padT = 18;
  const padB = 30;
  const chartW = W - padL - padR;
  const chartH = H - padT - padB;

  const coords = timeline.map((pt, i) => {
    const x = timeline.length === 1 ? padL + chartW / 2 : padL + (i / (timeline.length - 1)) * chartW;
    const y = padT + chartH - ((pt[metric] - padMin) / range) * chartH;
    return { x, y, val: pt[metric], date: pt.date };
  });

  const polyline = coords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');
  const area = `${coords[0].x.toFixed(1)},${padT + chartH} ${polyline} ${coords[coords.length - 1].x.toFixed(1)},${padT + chartH}`;

  // 3 horizontal gridlines
  const gridLines = [0, 0.5, 1]
    .map((t) => {
      const y = padT + chartH - t * chartH;
      const v = Math.round((padMin + t * range) * 10) / 10;
      return `
        <line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="rgba(255,255,255,0.08)" stroke-dasharray="3 3"/>
        <text x="${padL - 6}" y="${y + 4}" text-anchor="end" fill="#8f9bb3" font-size="10">${v}</text>
      `;
    })
    .join('');

  const pointsHtml = coords
    .map((c, idx) => {
      const showLabel = coords.length <= 6 || idx === 0 || idx === coords.length - 1;
      const dateStr = new Date(c.date).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });
      return `
        <circle cx="${c.x}" cy="${c.y}" r="4.5" fill="#f97316" stroke="#090b10" stroke-width="2"/>
        ${
          showLabel
            ? `<text x="${c.x}" y="${c.y - 9}" text-anchor="middle" fill="#f3f5f9" font-size="10" font-weight="700">${c.val}</text>
               <text x="${c.x}" y="${H - 8}" text-anchor="middle" fill="#626e85" font-size="9.5">${dateStr}</text>`
            : ''
        }
      `;
    })
    .join('');

  return `
    <svg class="chart-svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet">
      <defs>
        <linearGradient id="chartAreaGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#f97316" stop-opacity="0.35"/>
          <stop offset="100%" stop-color="#f97316" stop-opacity="0"/>
        </linearGradient>
      </defs>
      ${gridLines}
      ${coords.length > 1 ? `<polygon points="${area}" fill="url(#chartAreaGrad)"/>` : ''}
      ${coords.length > 1 ? `<polyline points="${polyline}" fill="none" stroke="#f97316" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>` : ''}
      ${pointsHtml}
    </svg>
  `;
}

// =========================================================
// TAB 4: SETTINGS & BACKUP
// =========================================================
function renderSettingsTab() {
  const s = state.settings;
  $main.innerHTML = `
    <div class="card">
      <h3 class="section-title" style="margin-bottom:8px;">Preferencias</h3>

      <div class="setting-row">
        <div>
          <div class="setting-title">Unidad de peso</div>
          <div class="setting-desc">Kilogramos (kg) o Libras (lb)</div>
        </div>
        <select id="set-unit" class="select" style="width:92px; padding:8px 10px;">
          <option value="kg" ${s.unit === 'kg' ? 'selected' : ''}>kg</option>
          <option value="lb" ${s.unit === 'lb' ? 'selected' : ''}>lb</option>
        </select>
      </div>

      <div class="setting-row">
        <div>
          <div class="setting-title">Descanso por defecto</div>
          <div class="setting-desc">Segundos al añadir ejercicios nuevos</div>
        </div>
        <input id="set-default-rest" class="input" type="number" min="10" max="600" step="5" value="${s.defaultRest}" style="width:92px; text-align:center; padding:8px;">
      </div>

      <div class="setting-row">
        <div>
          <div class="setting-title">Peso de barra (Calculadora)</div>
          <div class="setting-desc">Olímpica estándar: 20 ${unit()}</div>
        </div>
        <input id="set-bar-weight" class="input" type="number" min="0" max="50" step="2.5" value="${s.barWeight ?? 20}" style="width:92px; text-align:center; padding:8px;">
      </div>

      <div class="setting-row">
        <div>
          <div class="setting-title">Sonido fin de descanso</div>
          <div class="setting-desc">Aviso sonoro al llegar a 00:00</div>
        </div>
        <label class="toggle">
          <input type="checkbox" id="set-sound" ${s.soundEnabled ? 'checked' : ''}>
          <span class="toggle-slider"></span>
        </label>
      </div>

      <div class="setting-row">
        <div>
          <div class="setting-title">Vibración</div>
          <div class="setting-desc">Vibrar al terminar el descanso (Android)</div>
        </div>
        <label class="toggle">
          <input type="checkbox" id="set-vibrate" ${s.vibrateEnabled ? 'checked' : ''}>
          <span class="toggle-slider"></span>
        </label>
      </div>

      <div class="setting-row">
        <div>
          <div class="setting-title">Mantener pantalla encendida</div>
          <div class="setting-desc">Evita que el móvil se apague entrenando</div>
        </div>
        <label class="toggle">
          <input type="checkbox" id="set-wakelock" ${s.wakeLockEnabled ? 'checked' : ''}>
          <span class="toggle-slider"></span>
        </label>
      </div>

      <button class="btn btn-secondary btn-block btn-sm" id="btn-test-chime" style="margin-top:12px;">
        🔔 Probar sonido y vibración
      </button>
    </div>

    <div class="card">
      <h3 class="section-title" style="margin-bottom:10px;">Herramientas</h3>
      <div style="display:flex; flex-direction:column; gap:8px;">
        <button class="btn btn-secondary btn-block" id="btn-set-library">📚 Biblioteca de ejercicios y notas</button>
        <button class="btn btn-secondary btn-block" id="btn-set-plates">⚖ Calculadora de discos</button>
      </div>
    </div>

    <div class="card">
      <h3 class="section-title" style="margin-bottom:6px;">Copia de seguridad</h3>
      <p style="margin:0 0 12px; font-size:0.82rem; color:var(--text-muted);">
        Todos tus datos se guardan localmente en tu móvil. Exporta una copia JSON de vez en cuando o si cambias de teléfono.
      </p>
      <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px; margin-bottom:12px;">
        <button class="btn btn-primary btn-sm" id="btn-export-json">⬇ Exportar JSON</button>
        <label class="btn btn-secondary btn-sm" style="cursor:pointer;">
          ⬆ Importar JSON
          <input type="file" id="input-import-json" accept="application/json" style="display:none;">
        </label>
      </div>
      <button class="btn btn-danger btn-block btn-sm" id="btn-reset-all">Restablecer datos de fábrica</button>
    </div>

    <div style="text-align:center; color:var(--text-dim); font-size:0.76rem; margin-top:8px;">
      DragonGymApp v1.0 · PWA Offline-First
    </div>
  `;

  document.getElementById('set-unit').addEventListener('change', (e) => {
    state.settings.unit = e.target.value;
    persist();
    renderSettingsTab();
    showToast(`Unidad cambiada a ${state.settings.unit}`);
  });

  document.getElementById('set-default-rest').addEventListener('change', (e) => {
    state.settings.defaultRest = Math.max(10, parseInt(e.target.value, 10) || 90);
    persist();
    showToast(`Descanso por defecto: ${state.settings.defaultRest}s`);
  });

  document.getElementById('set-bar-weight').addEventListener('change', (e) => {
    state.settings.barWeight = Math.max(0, parseFloat(e.target.value) || 20);
    persist();
  });

  document.getElementById('set-sound').addEventListener('change', (e) => {
    state.settings.soundEnabled = e.target.checked;
    persist();
  });

  document.getElementById('set-vibrate').addEventListener('change', (e) => {
    state.settings.vibrateEnabled = e.target.checked;
    persist();
  });

  document.getElementById('set-wakelock').addEventListener('change', (e) => {
    state.settings.wakeLockEnabled = e.target.checked;
    persist();
    if (!e.target.checked) restTimer.releaseWakeLock();
  });

  document.getElementById('btn-test-chime').addEventListener('click', () => {
    restTimer.playDoneChime();
    restTimer.vibrate();
    showToast('🔔 Sonido de aviso probado');
  });

  document.getElementById('btn-set-library').addEventListener('click', openExerciseLibraryModal);
  document.getElementById('btn-set-plates').addEventListener('click', openPlateCalculatorModal);

  document.getElementById('btn-export-json').addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const dateStr = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `dragongym-backup-${dateStr}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Copia de seguridad descargada');
  });

  document.getElementById('input-import-json').addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const imported = JSON.parse(reader.result);
        if (!imported || !Array.isArray(imported.routines) || !Array.isArray(imported.history)) {
          throw new Error('Formato inválido');
        }
        if (confirm('¿Sobrescribir tus datos actuales con esta copia de seguridad?')) {
          state = { ...createDefaultState(), ...imported };
          persist();
          render();
          showToast('Copia restaurada con éxito');
        }
      } catch (_) {
        showToast('Error: archivo JSON no válido');
      }
    };
    reader.readAsText(file);
  });

  document.getElementById('btn-reset-all').addEventListener('click', () => {
    if (confirm('¿Borrar TODOS tus entrenos y rutinas y restaurar las rutinas de ejemplo?')) {
      restTimer.stop();
      state = createDefaultState();
      persist();
      render();
      showToast('App restablecida');
    }
  });
}

// =========================================================
// PLATE CALCULATOR MODAL
// =========================================================
function openPlateCalculatorModal() {
  let target = 80;
  let bar = state.settings.barWeight ?? 20;

  const plateColors = {
    25: { color: '#dc2626', h: 72, w: 20 },
    20: { color: '#2563eb', h: 70, w: 19 },
    15: { color: '#eab308', h: 62, w: 18 },
    10: { color: '#16a34a', h: 54, w: 17 },
    5: { color: '#f8fafc', h: 46, w: 16, darkText: true },
    2.5: { color: '#64748b', h: 38, w: 15 },
    1.25: { color: '#475569', h: 32, w: 14 }
  };

  const renderCalc = (body) => {
    const perSide = Math.max(0, (target - bar) / 2);
    const available = [25, 20, 15, 10, 5, 2.5, 1.25];
    let rem = perSide;
    const plates = [];
    for (const p of available) {
      while (rem >= p - 0.001) {
        plates.push(p);
        rem = Math.round((rem - p) * 100) / 100;
      }
    }

    const visual = body.querySelector('#plate-visual');
    const summary = body.querySelector('#plate-summary');

    if (target < bar) {
      visual.innerHTML = `<span style="color:var(--text-muted); font-size:0.86rem;">El peso objetivo es menor que la barra (${bar} ${unit()})</span>`;
      summary.textContent = '';
      return;
    }

    const blocksHtml = plates
      .map((p) => {
        const cfg = plateColors[p];
        return `<div class="plate-block" style="background:${cfg.color}; height:${cfg.h}px; width:${cfg.w}px; ${cfg.darkText ? 'color:#090b10;' : ''}">${p}</div>`;
      })
      .join('');

    visual.innerHTML = `
      <div class="bar-sleeve"></div>
      ${blocksHtml || '<span style="color:var(--text-muted); font-size:0.84rem; padding:0 10px;">Solo barra</span>'}
      <div class="bar-sleeve" style="width:18px;"></div>
    `;

    const grouped = {};
    plates.forEach((p) => (grouped[p] = (grouped[p] || 0) + 1));
    const listText = Object.entries(grouped)
      .map(([p, c]) => `${c} × ${p}${unit()}`)
      .join('  +  ');

    summary.innerHTML = `
      <div style="font-weight:800; font-size:0.95rem; margin-bottom:4px;">Por cada lado (${perSide} ${unit()}):</div>
      <div style="color:#fb923c; font-weight:700;">${listText || 'Ningún disco'}</div>
      ${rem > 0 ? `<div style="font-size:0.78rem; color:var(--text-muted); margin-top:4px;">Resto no cubierto por lado: ${rem} ${unit()}</div>` : ''}
    `;
  };

  const html = `
    <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px;">
      <div class="form-group">
        <label class="form-label">Peso total (${unit()})</label>
        <input id="pc-target" class="input" type="number" step="2.5" min="0" inputmode="decimal" value="${target}">
      </div>
      <div class="form-group">
        <label class="form-label">Peso barra (${unit()})</label>
        <input id="pc-bar" class="input" type="number" step="2.5" min="0" inputmode="decimal" value="${bar}">
      </div>
    </div>
    <div id="plate-visual" class="plate-visual"></div>
    <div id="plate-summary" style="text-align:center;"></div>
  `;

  openModal('Calculadora de discos', html, (body) => {
    const tEl = body.querySelector('#pc-target');
    const bEl = body.querySelector('#pc-bar');
    const update = () => {
      target = parseFloat(tEl.value) || 0;
      bar = parseFloat(bEl.value) || 0;
      renderCalc(body);
    };
    tEl.addEventListener('input', update);
    bEl.addEventListener('input', update);
    renderCalc(body);
  });
}

// ---------- Service Worker Registration & Boot ----------
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch((err) => {
      console.warn('SW registration failed:', err);
    });
  });
}

render();
if (state.activeWorkout) {
  startElapsedClock();
  updateMinimizedBar();
}
