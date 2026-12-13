import { MUSCLE_GROUPS } from './exercises.js';
import {
  DEFAULT_TAG_ID,
  TAG_COLORS,
  uid,
  loadState,
  saveState,
  createDefaultState,
  getTagById,
  getActiveTag,
  getExerciseNote,
  setExerciseNote,
  isExerciseUnilateral,
  setExerciseUnilateral,
  getEffectiveSetReps,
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
import { parseStrongCSV, applyStrongImport } from './importer.js';

// ---------- State ----------
let state = loadState();
let currentTab = 'routines';
let workoutOverlayOpen = false;
let workoutElapsedInterval = null;
let selectedProgressExerciseId = null;
let selectedProgressMetric = 'best1RM';
let progressTagFilter = state.settings.activeTagId || DEFAULT_TAG_ID;
let historyTagFilter = 'all';
let historySearchQuery = '';
let historyPageLimit = 25;
let toastTimeout = null;
let toastHideTimeout = null;
let modalCloseTimeout = null;
let routineDraft = null;
let lastAddedSetId = null;
let lastCycledSetId = null;
let lastCopiedSetId = null;
let lastAddedExUid = null;
let lastSwappedExUid = null;
let lastNudgedEx = null;
let lastAddedRoutineId = null;

// ---------- DOM References ----------
const $main = document.getElementById('app-main');
const $headerTitle = document.getElementById('header-title');
const $headerSubtitle = document.getElementById('header-subtitle');
const $brandLogo = document.querySelector('.brand-logo');
if ($brandLogo) $brandLogo.src = './icons/dragonsoul-192.png';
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
const $confirmBackdrop = document.getElementById('confirm-backdrop');
const $confirmCard = document.getElementById('confirm-card');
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
  clearTimeout(toastTimeout);
  clearTimeout(toastHideTimeout);
  $toast.textContent = msg;
  $toast.classList.remove('hidden', 'closing');
  $toast.style.animation = 'none';
  void $toast.offsetWidth;
  $toast.style.animation = '';
  toastTimeout = setTimeout(() => {
    $toast.classList.add('closing');
    toastHideTimeout = setTimeout(() => {
      $toast.classList.add('hidden');
      $toast.classList.remove('closing');
    }, 180);
  }, 2600);
}

function pulseElement(el, cls = 'metric-bump') {
  if (!el) return;
  el.classList.remove(cls);
  void el.offsetWidth;
  el.classList.add(cls);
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
        total += Math.max(0, Number(s.weight) || 0) * getEffectiveSetReps(s);
      }
    }
  }
  return Math.round(total);
}

function renderUnilateralBadge(exerciseId) {
  return isExerciseUnilateral(state, exerciseId)
    ? '<span class="badge-u" title="Ejercicio unilateral">U</span>'
    : '';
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

function renderTagBadgeHtml(tagId, clickable = false, attrs = '') {
  const tag = getTagById(state, tagId);
  const el = clickable ? 'button' : 'span';
  return `<${el} class="tag-pill" ${attrs} style="border-color:${esc(tag.color)}55;">
    <span class="tag-dot" style="background:${esc(tag.color)};"></span>
    <span class="tag-pill-text">${esc(tag.name)}</span>
    ${clickable ? '<span style="opacity:0.7; font-size:0.7rem;">▾</span>' : ''}
  </${el}>`;
}

function persist() {
  saveState(state);
}

// ---------- Modal System ----------
function openModal(title, bodyHtml, onMount) {
  clearTimeout(modalCloseTimeout);
  $modalBackdrop.classList.remove('closing');
  $modalSheet.innerHTML = `
    <div class="modal-header">
      <h2 class="modal-title">${esc(title)}</h2>
      <button class="icon-btn" id="modal-close-btn" aria-label="Cerrar">✕</button>
    </div>
    <div class="modal-body" id="modal-body">${bodyHtml}</div>
  `;
  $modalBackdrop.classList.remove('hidden');
  document.getElementById('modal-close-btn').addEventListener('click', () => closeModal());
  if (onMount) onMount(document.getElementById('modal-body'));
}

function closeModal(immediate = false) {
  clearTimeout(modalCloseTimeout);
  if (immediate || $modalBackdrop.classList.contains('hidden')) {
    $modalBackdrop.classList.add('hidden');
    $modalBackdrop.classList.remove('closing');
    $modalSheet.innerHTML = '';
    return;
  }
  $modalBackdrop.classList.add('closing');
  modalCloseTimeout = setTimeout(() => {
    $modalBackdrop.classList.add('hidden');
    $modalBackdrop.classList.remove('closing');
    $modalSheet.innerHTML = '';
  }, 160);
}

$modalBackdrop.addEventListener('click', (e) => {
  if (e.target === $modalBackdrop) closeModal();
});

// ---------- Custom Confirm Dialog (replaces all native browser confirm()) ----------
function openConfirmDialog({
  title = '¿Estás seguro?',
  message = '',
  confirmText = 'Confirmar',
  cancelText = 'Cancelar',
  tone = 'danger',
  icon = '⚠'
}) {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (result) => {
      if (settled) return;
      settled = true;
      $confirmBackdrop.classList.add('closing');
      setTimeout(() => {
        $confirmBackdrop.classList.add('hidden');
        $confirmBackdrop.classList.remove('closing');
        $confirmCard.innerHTML = '';
        resolve(result);
      }, 160);
    };

    const confirmBtnClass = tone === 'danger' ? 'confirm-btn-danger' : 'btn-primary';
    $confirmCard.innerHTML = `
      <div class="confirm-icon tone-${esc(tone)}">${esc(icon)}</div>
      <h3 class="confirm-title">${esc(title)}</h3>
      <p class="confirm-message">${esc(message)}</p>
      <div class="confirm-actions">
        <button class="btn btn-secondary" id="confirm-cancel-btn">${esc(cancelText)}</button>
        <button class="btn ${confirmBtnClass}" id="confirm-ok-btn">${esc(confirmText)}</button>
      </div>
    `;
    $confirmBackdrop.classList.remove('hidden', 'closing');

    const onBackdropClick = (e) => {
      if (e.target === $confirmBackdrop) {
        $confirmBackdrop.removeEventListener('click', onBackdropClick);
        finish(false);
      }
    };
    $confirmBackdrop.addEventListener('click', onBackdropClick);

    document.getElementById('confirm-cancel-btn').addEventListener('click', () => {
      $confirmBackdrop.removeEventListener('click', onBackdropClick);
      finish(false);
    });
    document.getElementById('confirm-ok-btn').addEventListener('click', () => {
      $confirmBackdrop.removeEventListener('click', onBackdropClick);
      finish(true);
    });
  });
}

// ---------- Rest Timer Integration ----------
let restHideTimeout = null;
restTimer.onTick = (info) => {
  if (!info) {
    $restCountdown.classList.remove('ending-soon');
    if (!$restBar.classList.contains('hidden') && !$restBar.classList.contains('closing')) {
      $restBar.classList.add('closing');
      clearTimeout(restHideTimeout);
      restHideTimeout = setTimeout(() => {
        $restBar.classList.add('hidden');
        $restBar.classList.remove('closing');
      }, 180);
    }
    return;
  }
  clearTimeout(restHideTimeout);
  $restBar.classList.remove('hidden', 'closing');
  $restLabel.textContent = `Descanso · ${info.label}`;
  $restCountdown.textContent = formatSeconds(info.remainingSec);
  $restCountdown.classList.toggle('ending-soon', info.remainingSec <= 5);
  $restFill.style.width = `${info.pct}%`;
};

restTimer.onFinish = (label) => {
  if (state.settings.soundEnabled) restTimer.playDoneChime();
  if (state.settings.vibrateEnabled) restTimer.vibrate();
  showToast(`🔔 ¡Descanso terminado! A por la siguiente (${label})`);
};

document.getElementById('btn-rest-minus').addEventListener('click', () => {
  restTimer.adjust(-15);
  pulseElement($restCountdown);
});
document.getElementById('btn-rest-plus').addEventListener('click', () => {
  restTimer.adjust(15);
  pulseElement($restCountdown);
});
document.getElementById('btn-rest-skip').addEventListener('click', () => restTimer.stop());

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') {
    if (restTimer.isRunning()) restTimer._tick();
    if (state.activeWorkout && state.settings.wakeLockEnabled) {
      restTimer.requestWakeLock();
    }
  }
});

// ---------- Navigation ----------
function triggerMainViewAnimation() {
  $main.classList.remove('view-animate');
  void $main.offsetWidth;
  $main.classList.add('view-animate');
}

$navItems.forEach((btn) => {
  btn.addEventListener('click', () => {
    const changed = currentTab !== btn.dataset.tab;
    currentTab = btn.dataset.tab;
    $navItems.forEach((n) => n.classList.toggle('active', n.dataset.tab === currentTab));
    render();
    if (changed) triggerMainViewAnimation();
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
    routines: ['Dragon Soul', 'Tus rutinas y entrenos'],
    history: ['Historial', `${state.history.length} ${state.history.length === 1 ? 'sesión registrada' : 'sesiones registradas'}`],
    progress: ['Progreso', 'Evolución y marcas personales'],
    settings: ['Ajustes', 'Preferencias, tags y copias']
  };
  const [title, sub] = titles[currentTab] || ['Dragon Soul', ''];
  $headerTitle.textContent = title;
  $headerSubtitle.textContent = sub;
}

function updateMinimizedBar() {
  if (state.activeWorkout && !workoutOverlayOpen) {
    $minWorkoutBar.classList.remove('hidden');
    const tag = getTagById(state, state.activeWorkout.tagId);
    $minWorkoutName.textContent = `${state.activeWorkout.name} · ${tag.name}`;
    const elapsed = formatDuration(Date.now() - state.activeWorkout.startedAt);
    const sets = countCompletedSets(state.activeWorkout);
    $minWorkoutMeta.textContent = `${elapsed} · ${sets} ${sets === 1 ? 'serie hecha' : 'series hechas'}`;
  } else {
    $minWorkoutBar.classList.add('hidden');
  }
}

// =========================================================
// TAGS SWITCHER & MANAGER MODAL
// =========================================================
function openTagPickerModal({ selectedTagId, onSelect, title = 'Seleccionar Tag (entorno)' }) {
  const renderModal = () => {
    const counts = {};
    for (const w of state.history) {
      const tid = w.tagId || DEFAULT_TAG_ID;
      counts[tid] = (counts[tid] || 0) + 1;
    }

    const listHtml = state.tags
      .map((tag) => {
        const isSelected = tag.id === selectedTagId;
        const c = counts[tag.id] || 0;
        return `
          <div class="picker-item" style="align-items:center; ${isSelected ? `border-color:${esc(tag.color)}; background:rgba(255,255,255,0.06);` : ''}">
            <button data-pick-tag="${esc(tag.id)}" style="flex:1; text-align:left; display:flex; align-items:center; gap:10px; padding:2px 0;">
              <span class="tag-dot" style="background:${esc(tag.color)}; width:12px; height:12px;"></span>
              <div>
                <div class="picker-item-name">${esc(tag.name)} ${isSelected ? '✓' : ''}</div>
                <div class="picker-item-sub">${c} ${c === 1 ? 'entreno guardado' : 'entrenos guardados'}</div>
              </div>
            </button>
            <div style="display:flex; gap:4px;">
              <button class="icon-btn" data-edit-tag="${esc(tag.id)}" title="Editar tag" aria-label="Editar tag">✎</button>
              ${
                tag.id !== DEFAULT_TAG_ID
                  ? `<button class="icon-btn danger" data-del-tag="${esc(tag.id)}" title="Eliminar tag" aria-label="Eliminar tag">🗑</button>`
                  : ''
              }
            </div>
          </div>
        `;
      })
      .join('');

    const html = `
      <p style="margin:0 0 12px; font-size:0.84rem; color:var(--text-muted);">
        Cada <strong>Tag</strong> mantiene su propio histórico de pesos, marcas anteriores, notas y récords personales por separado (ej. <em>Gym habitual</em>, <em>Pueblo</em>, <em>Viaje</em>).
      </p>
      <div class="picker-list" style="margin-bottom:14px;">${listHtml}</div>
      <button class="btn btn-primary btn-block" id="btn-new-tag">+ Crear nuevo tag</button>
    `;

    openModal(title, html, (body) => {
      body.querySelectorAll('[data-pick-tag]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const pickedId = btn.dataset.pickTag;
          closeModal();
          if (onSelect) onSelect(pickedId);
        });
      });

      body.querySelectorAll('[data-edit-tag]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const tag = state.tags.find((t) => t.id === btn.dataset.editTag);
          if (tag) {
            openTagFormModal(tag, () => renderModal());
          }
        });
      });

      body.querySelectorAll('[data-del-tag]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const tag = state.tags.find((t) => t.id === btn.dataset.delTag);
          if (!tag) return;
          const usedCount = state.history.filter((w) => (w.tagId || DEFAULT_TAG_ID) === tag.id).length;
          const msg = usedCount
            ? `Sus ${usedCount} entrenos pasarán a "${getTagById(state, DEFAULT_TAG_ID).name}" para no perder ningún dato.`
            : 'Este tag todavía no tiene entrenamientos asociados.';
          const ok = await openConfirmDialog({
            title: `¿Eliminar tag "${tag.name}"?`,
            message: msg,
            confirmText: 'Eliminar',
            cancelText: 'Cancelar',
            tone: 'danger',
            icon: '🏷'
          });
          if (!ok) return;

          state.history.forEach((w) => {
            if (w.tagId === tag.id) w.tagId = DEFAULT_TAG_ID;
          });
          if (state.activeWorkout && state.activeWorkout.tagId === tag.id) {
            state.activeWorkout.tagId = DEFAULT_TAG_ID;
          }
          if (state.settings.activeTagId === tag.id) {
            state.settings.activeTagId = DEFAULT_TAG_ID;
          }
          if (progressTagFilter === tag.id) progressTagFilter = DEFAULT_TAG_ID;
          if (historyTagFilter === tag.id) historyTagFilter = 'all';

          state.tags = state.tags.filter((t) => t.id !== tag.id);
          persist();
          showToast(`Tag "${tag.name}" eliminado`);
          render();
          renderModal();
        });
      });

      body.querySelector('#btn-new-tag').addEventListener('click', () => {
        openTagFormModal(null, (createdTag) => {
          if (createdTag && onSelect) {
            closeModal();
            onSelect(createdTag.id);
          } else {
            renderModal();
          }
        });
      });
    });
  };

  renderModal();
}

function openTagFormModal(existingTag, onDone) {
  let chosenColor = existingTag?.color || TAG_COLORS[state.tags.length % TAG_COLORS.length];

  const swatchesHtml = TAG_COLORS.map(
    (c) =>
      `<button type="button" class="tag-color-swatch ${c === chosenColor ? 'selected' : ''}" data-color="${c}" style="background:${c};" aria-label="Color ${c}"></button>`
  ).join('');

  const html = `
    <div class="form-group">
      <label class="form-label">Nombre del Tag</label>
      <input id="tag-form-name" class="input" type="text" placeholder="Ej: Pueblo, Navidad, Viaje, Casa..." value="${esc(existingTag?.name || '')}">
    </div>
    <div class="form-group">
      <label class="form-label">Color</label>
      <div class="tag-color-row">${swatchesHtml}</div>
    </div>
    <div style="display:flex; gap:10px; margin-top:18px;">
      <button class="btn btn-secondary" style="flex:1;" id="btn-tf-cancel">Volver</button>
      <button class="btn btn-primary" style="flex:2;" id="btn-tf-save">${existingTag ? 'Guardar cambios' : 'Crear y usar tag'}</button>
    </div>
  `;

  openModal(existingTag ? 'Editar Tag' : 'Nuevo Tag', html, (body) => {
    const nameInput = body.querySelector('#tag-form-name');
    nameInput.focus();

    body.querySelectorAll('.tag-color-swatch').forEach((sw) => {
      sw.addEventListener('click', () => {
        chosenColor = sw.dataset.color;
        body.querySelectorAll('.tag-color-swatch').forEach((s) => s.classList.toggle('selected', s.dataset.color === chosenColor));
      });
    });

    body.querySelector('#btn-tf-cancel').addEventListener('click', () => onDone(null));

    body.querySelector('#btn-tf-save').addEventListener('click', () => {
      const name = nameInput.value.trim();
      if (!name) {
        showToast('Escribe un nombre para el tag');
        return;
      }
      if (existingTag) {
        existingTag.name = name;
        existingTag.color = chosenColor;
        persist();
        render();
        showToast(`Tag "${name}" actualizado`);
        onDone(existingTag);
      } else {
        const created = { id: uid('tag'), name, color: chosenColor };
        state.tags.push(created);
        persist();
        showToast(`🏷 Tag "${name}" creado`);
        onDone(created);
      }
    });
  });
}

// =========================================================
// TAB 1: ROUTINES
// =========================================================
function renderRoutinesTab() {
  const weekCount = getWorkoutsThisWeek(state);
  const totalCount = state.history.length;
  const routineCount = state.routines.length;
  const activeTag = getActiveTag(state);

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
            const varCount = (ex.variants || []).length;
            return `
              <div class="routine-ex-line">
                <span>${esc(info.name)}${renderUnilateralBadge(ex.exerciseId)}</span>
                <span class="routine-ex-sets">
                  ${varCount ? `<span style="color:#7dd3fc; margin-right:5px;">⇄${varCount}</span>` : ''}${ex.sets.length}×${ex.sets[0]?.reps || 10} · ⏱${ex.restSeconds}s
                </span>
              </div>
            `;
          })
          .join('');
        const moreCount = rt.exercises.length > 5 ? `<div class="routine-meta">+${rt.exercises.length - 5} ejercicios más</div>` : '';

        return `
          <article class="card card-interactive ${rt.id === lastAddedRoutineId ? 'just-added' : ''}" data-routine-id="${esc(rt.id)}">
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
              ▶ Iniciar en ${esc(activeTag.name)}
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

    <button class="active-tag-banner" id="btn-switch-active-tag">
      <div class="active-tag-left">
        <span class="tag-dot" style="background:${esc(activeTag.color)}; width:12px; height:12px;"></span>
        <div>
          <div class="active-tag-title">Tag activo: ${esc(activeTag.name)}</div>
          <div class="active-tag-sub">Histórico de pesos y PRs separados por tag</div>
        </div>
      </div>
      <span style="color:var(--accent); font-weight:700; font-size:0.84rem; white-space:nowrap;">Cambiar ▾</span>
    </button>

    <div class="quick-actions-row">
      <button class="btn btn-primary" id="btn-new-routine">+ Nueva rutina</button>
      <button class="btn btn-secondary" id="btn-free-workout">⚡ Entreno libre</button>
    </div>

    ${
      totalCount === 0
        ? `<div class="card" style="display:flex; align-items:center; justify-content:space-between; gap:10px; padding:12px 14px; border-color:rgba(56,189,248,0.3); background:rgba(56,189,248,0.06);">
             <div style="font-size:0.83rem;">
               <strong>¿Vienes de Strong?</strong>
               <div style="color:var(--text-muted); font-size:0.76rem;">Importa tu histórico y rutinas desde CSV</div>
             </div>
             <label class="btn btn-secondary btn-sm" style="cursor:pointer; white-space:nowrap;">
               📥 Importar CSV
               <input type="file" id="input-import-strong-home" accept=".csv,text/csv" style="display:none;">
             </label>
           </div>`
        : ''
    }

    <div class="section-row">
      <h2 class="section-title">Mis rutinas</h2>
      <button class="btn btn-ghost btn-sm" id="btn-open-library">Ejercicios →</button>
    </div>

    ${routinesHtml}
  `;

  document.getElementById('btn-switch-active-tag').addEventListener('click', () => {
    openTagPickerModal({
      selectedTagId: state.settings.activeTagId,
      title: 'Elegir Tag activo',
      onSelect: (tagId) => {
        state.settings.activeTagId = tagId;
        progressTagFilter = tagId;
        persist();
        render();
        showToast(`🏷 Tag activo: ${getTagById(state, tagId).name}`);
      }
    });
  });

  document.getElementById('btn-new-routine')?.addEventListener('click', () => openRoutineEditor(null));
  document.getElementById('btn-empty-new-routine')?.addEventListener('click', () => openRoutineEditor(null));
  document.getElementById('btn-free-workout')?.addEventListener('click', () => startWorkoutFromRoutine(null));
  document.getElementById('btn-open-library')?.addEventListener('click', openExerciseLibraryModal);
  document.getElementById('input-import-strong-home')?.addEventListener('change', handleStrongCsvFileInput);

  $main.querySelectorAll('[data-action="start-routine"]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const rt = state.routines.find((r) => r.id === btn.dataset.id);
      if (!rt) return;
      const card = btn.closest('.card');
      if (card) {
        card.classList.add('launching');
        setTimeout(() => {
          card.classList.remove('launching');
          startWorkoutFromRoutine(rt);
        }, 125);
      } else {
        startWorkoutFromRoutine(rt);
      }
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
      lastAddedRoutineId = copy.id;
      state.routines.push(copy);
      persist();
      render();
      showToast('Rutina duplicada');
    });
  });

  $main.querySelectorAll('[data-action="del-routine"]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const rt = state.routines.find((r) => r.id === btn.dataset.id);
      if (!rt) return;
      const ok = await openConfirmDialog({
        title: `¿Eliminar "${rt.name}"?`,
        message: 'Se eliminará esta plantilla, pero todo tu historial de entrenamientos se conservará intacto.',
        confirmText: 'Eliminar',
        cancelText: 'Cancelar',
        tone: 'danger',
        icon: '🗑'
      });
      if (!ok) return;
      const card = btn.closest('.card');
      const commitDelete = () => {
        state.routines = state.routines.filter((r) => r.id !== rt.id);
        persist();
        render();
        showToast('Rutina eliminada');
      };
      if (card) {
        card.classList.add('exiting');
        setTimeout(commitDelete, 185);
      } else {
        commitDelete();
      }
    });
  });

  lastAddedRoutineId = null;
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
  routineDraft.exercises.forEach((ex) => {
    if (!Array.isArray(ex.variants)) ex.variants = [];
  });
  renderRoutineEditorModal(Boolean(existingRoutine));
}

function renderRoutineEditorModal(isEditing) {
  const exListHtml = routineDraft.exercises.length
    ? routineDraft.exercises
        .map((ex, idx) => {
          const info = getExerciseById(state, ex.exerciseId);
          const defaultW = ex.sets[0]?.weight ?? 0;
          const defaultR = ex.sets[0]?.reps ?? 10;
          const variants = ex.variants || [];

          const variantsHtml = variants.length
            ? variants
                .map((vid, vIdx) => {
                  const vInfo = getExerciseById(state, vid);
                  return `
                    <span class="variant-tag-removable">
                      ⇄ ${esc(vInfo.name)}
                      <button type="button" data-ed-del-var="${idx}:${vIdx}" aria-label="Quitar variante">✕</button>
                    </span>
                  `;
                })
                .join('')
            : '<span style="font-size:0.75rem; color:var(--text-dim);">Sin variantes configuradas</span>';

          return `
            <div class="editor-ex-card" data-idx="${idx}">
              <div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
                <div>
                  <div style="font-weight:800; color:var(--accent-light);">${esc(info.name)}${renderUnilateralBadge(ex.exerciseId)}</div>
                  <div style="font-size:0.74rem; color:var(--text-muted);">${esc(info.muscle)}</div>
                </div>
                <div style="display:flex; gap:4px;">
                  <button class="icon-btn" data-ed-edit-ex="${idx}" title="Editar ejercicio (unilateral / nota)" aria-label="Editar ejercicio">✎</button>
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
                  <input class="input" type="number" step="any" inputmode="decimal" data-ed-field="weight" data-idx="${idx}" value="${defaultW}">
                </div>
                <div>
                  <label>Desc. (s)</label>
                  <input class="input" type="number" step="5" min="10" max="600" inputmode="numeric" data-ed-field="restSeconds" data-idx="${idx}" value="${ex.restSeconds ?? state.settings.defaultRest}">
                </div>
              </div>
              <div style="margin-top:8px;">
                <input class="input" type="text" placeholder="Nota (ej. asiento nivel 4, agarre neutro...)" data-ed-field="note" data-idx="${idx}" value="${esc(ex.note || '')}" style="font-size:0.86rem; padding:8px 10px;">
              </div>
              <div class="editor-variants-box">
                <div class="editor-variants-head">
                  <span class="editor-variants-label">Variantes alternativas (${variants.length})</span>
                  <button type="button" class="variant-chip" data-ed-add-var="${idx}">+ Variante</button>
                </div>
                <div class="variant-tags-wrap">${variantsHtml}</div>
              </div>
            </div>
          `;
        })
        .join('')
    : `<div class="empty-state" style="padding:20px 10px;"><p>Añade ejercicios a esta rutina para configurar series, pesos, variantes y descanso.</p></div>`;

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
          const w = parseFloat(input.value);
          ex.sets.forEach((s) => (s.weight = Number.isFinite(w) ? w : 0));
        } else if (field === 'restSeconds') {
          ex.restSeconds = Math.max(10, parseInt(input.value, 10) || state.settings.defaultRest);
        } else if (field === 'note') {
          ex.note = input.value;
        }
      });
    });

    body.querySelectorAll('[data-ed-edit-ex]').forEach((btn) => {
      btn.addEventListener('click', () => {
        syncHeaderInputs();
        const idx = Number(btn.dataset.edEditEx);
        const ex = routineDraft.exercises[idx];
        if (!ex) return;
        openExerciseEditModal(ex.exerciseId, {
          onSaved: () => renderRoutineEditorModal(isEditing),
          onBack: () => renderRoutineEditorModal(isEditing)
        });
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

    body.querySelectorAll('[data-ed-add-var]').forEach((btn) => {
      btn.addEventListener('click', () => {
        syncHeaderInputs();
        const idx = Number(btn.dataset.edAddVar);
        const ex = routineDraft.exercises[idx];
        const info = getExerciseById(state, ex.exerciseId);
        openExercisePickerModal(
          (picked) => {
            if (picked.id === ex.exerciseId) {
              showToast('Ese ya es el ejercicio principal');
            } else if ((ex.variants || []).includes(picked.id)) {
              showToast('Esa variante ya está añadida');
            } else {
              ex.variants = [...(ex.variants || []), picked.id];
              showToast(`Variante "${picked.name}" añadida`);
            }
            renderRoutineEditorModal(isEditing);
          },
          () => renderRoutineEditorModal(isEditing),
          `Añadir variante para ${info.name}`,
          info.muscle
        );
      });
    });

    body.querySelectorAll('[data-ed-del-var]').forEach((btn) => {
      btn.addEventListener('click', () => {
        syncHeaderInputs();
        const [idxStr, vIdxStr] = btn.dataset.edDelVar.split(':');
        const ex = routineDraft.exercises[Number(idxStr)];
        if (ex && Array.isArray(ex.variants)) {
          ex.variants.splice(Number(vIdxStr), 1);
        }
        renderRoutineEditorModal(isEditing);
      });
    });

    body.querySelector('#btn-ed-add-ex').addEventListener('click', () => {
      syncHeaderInputs();
      openExercisePickerModal(
        (pickedExercise) => {
          const savedNote = getExerciseNote(state, pickedExercise.id, DEFAULT_TAG_ID);
          const prev = getPreviousExerciseLog(state, pickedExercise.id, DEFAULT_TAG_ID);
          const w = prev?.sets[0]?.weight ?? 0;
          const r = prev?.sets[0]?.reps ?? 10;
          routineDraft.exercises.push({
            exerciseId: pickedExercise.id,
            variants: [],
            restSeconds: state.settings.defaultRest,
            note: savedNote,
            sets: [
              { weight: w, reps: r, type: 'N' },
              { weight: w, reps: r, type: 'N' },
              { weight: w, reps: r, type: 'N' }
            ]
          });
          renderRoutineEditorModal(isEditing);
        },
        () => renderRoutineEditorModal(isEditing)
      );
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

      routineDraft.exercises.forEach((ex) => {
        if (ex.note && ex.note.trim()) {
          setExerciseNote(state, ex.exerciseId, ex.note.trim(), DEFAULT_TAG_ID);
        }
      });

      const existingIdx = state.routines.findIndex((r) => r.id === routineDraft.id);
      if (existingIdx >= 0) state.routines[existingIdx] = routineDraft;
      else {
        lastAddedRoutineId = routineDraft.id;
        state.routines.unshift(routineDraft);
      }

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
function openExercisePickerModal(onPick, onBack = null, modalTitle = 'Elegir ejercicio', initialMuscle = 'Todos') {
  let selectedMuscle = MUSCLE_GROUPS.includes(initialMuscle) ? initialMuscle : 'Todos';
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
            <div class="picker-item-name">${esc(ex.name)}${renderUnilateralBadge(ex.id)}</div>
            <div class="picker-item-sub">${esc(ex.muscle)}${ex.equipment ? ' · ' + esc(ex.equipment) : ''}</div>
          </div>
          <span class="badge badge-accent">+ Elegir</span>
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

    openModal(modalTitle, html, (body) => {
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
              <div class="picker-item-name">${esc(ex.name)}${renderUnilateralBadge(ex.id)}</div>
              <div class="picker-item-sub">${esc(ex.muscle)}${ex.equipment ? ' · ' + esc(ex.equipment) : ''}</div>
            </div>
            <span class="badge badge-accent">+ Elegir</span>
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
    <div class="setting-row" style="border-bottom:none; padding:6px 0 4px;">
      <div>
        <div class="setting-title">Ejercicio unilateral <span class="badge-u">U</span></div>
        <div class="setting-desc">Permite apuntar repes de Izquierda y Derecha por separado</div>
      </div>
      <label class="toggle">
        <input type="checkbox" id="custom-ex-unilateral">
        <span class="toggle-slider"></span>
      </label>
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
      const unilateral = body.querySelector('#custom-ex-unilateral').checked;
      if (!name) {
        showToast('Escribe el nombre del ejercicio');
        return;
      }
      const newEx = { id: uid('ex'), name, muscle, equipment, unilateral, custom: true };
      state.customExercises.unshift(newEx);
      if (unilateral) setExerciseUnilateral(state, newEx.id, true);
      persist();
      showToast(`"${name}" añadido`);
      if (onCreated) onCreated(newEx);
      else closeModal();
    });
  });
}

function openExerciseEditModal(exerciseId, { onSaved = null, onBack = null } = {}) {
  const ex = getExerciseById(state, exerciseId);
  const customRef = state.customExercises.find((e) => e.id === exerciseId);
  const activeTag = getActiveTag(state);
  const stats = getExerciseStats(state, ex.id, activeTag.id);
  const note = getExerciseNote(state, ex.id, activeTag.id);
  const unilateral = isExerciseUnilateral(state, ex.id);

  const customFieldsHtml = customRef
    ? `
      <div class="form-group">
        <label class="form-label">Nombre del ejercicio</label>
        <input id="edit-ex-name" class="input" type="text" value="${esc(customRef.name)}">
      </div>
      <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px;">
        <div class="form-group">
          <label class="form-label">Grupo muscular</label>
          <select id="edit-ex-muscle" class="select">
            ${MUSCLE_GROUPS.map((m) => `<option value="${esc(m)}" ${m === customRef.muscle ? 'selected' : ''}>${esc(m)}</option>`).join('')}
          </select>
        </div>
        <div class="form-group">
          <label class="form-label">Equipamiento</label>
          <input id="edit-ex-eq" class="input" type="text" value="${esc(customRef.equipment || '')}">
        </div>
      </div>
    `
    : `
      <div style="display:flex; flex-wrap:wrap; gap:6px; margin-bottom:10px;">
        <span class="badge badge-accent">${esc(ex.muscle)}${ex.equipment ? ' · ' + esc(ex.equipment) : ''}</span>
        ${renderTagBadgeHtml(activeTag.id)}
      </div>
    `;

  const html = `
    ${customFieldsHtml}
    <div class="stats-grid">
      <div class="stat-tile"><span class="stat-value">${stats.maxWeight} ${unit()}</span><span class="stat-label">Peso máx</span></div>
      <div class="stat-tile"><span class="stat-value accent">${stats.best1RM} ${unit()}</span><span class="stat-label">1RM est.</span></div>
      <div class="stat-tile"><span class="stat-value">${stats.totalSets}</span><span class="stat-label">Series</span></div>
    </div>

    <div class="card" style="background:var(--surface-2); padding:12px 14px; margin-bottom:14px;">
      <div class="setting-row" style="padding:0; border-bottom:none;">
        <div>
          <div class="setting-title">Ejercicio unilateral <span class="badge-u">U</span></div>
          <div class="setting-desc">Muestra una U junto al ejercicio y permite apuntar repes de Izquierda y Derecha por separado</div>
        </div>
        <label class="toggle">
          <input type="checkbox" id="edit-ex-unilateral" ${unilateral ? 'checked' : ''}>
          <span class="toggle-slider"></span>
        </label>
      </div>
    </div>

    <div class="form-group">
      <label class="form-label">Nota permanente (${esc(activeTag.name)})</label>
      <textarea id="lib-ex-note" class="textarea" placeholder="Ej: Altura asiento 3, agarre supino...">${esc(note)}</textarea>
    </div>
    <div style="display:flex; gap:10px;">
      ${onBack ? '<button class="btn btn-secondary" style="flex:1;" id="btn-lib-back">← Volver</button>' : '<button class="btn btn-secondary" style="flex:1;" id="btn-lib-close">Cancelar</button>'}
      <button class="btn btn-primary" style="flex:2;" id="btn-lib-save">Guardar</button>
    </div>
  `;

  openModal(customRef ? 'Editar ejercicio' : ex.name, html, (body) => {
    body.querySelector('#btn-lib-back')?.addEventListener('click', onBack);
    body.querySelector('#btn-lib-close')?.addEventListener('click', closeModal);
    body.querySelector('#btn-lib-save').addEventListener('click', () => {
      if (customRef) {
        const newName = body.querySelector('#edit-ex-name').value.trim();
        if (!newName) {
          showToast('El nombre no puede estar vacío');
          return;
        }
        customRef.name = newName;
        customRef.muscle = body.querySelector('#edit-ex-muscle').value;
        customRef.equipment = body.querySelector('#edit-ex-eq').value.trim();
      }

      const isUni = body.querySelector('#edit-ex-unilateral').checked;
      setExerciseUnilateral(state, ex.id, isUni);
      const newNote = body.querySelector('#lib-ex-note').value.trim();
      setExerciseNote(state, ex.id, newNote, activeTag.id);

      // Sync sets inside active workout if this exercise is currently active
      if (state.activeWorkout) {
        state.activeWorkout.exercises.forEach((wex) => {
          if (wex.exerciseId !== ex.id) return;
          if (newNote) wex.note = newNote;
          if (isUni) {
            wex.sets.forEach((s) => {
              if (s.repsL === undefined) s.repsL = s.reps ?? '';
              if (s.repsR === undefined) s.repsR = s.reps ?? '';
            });
          }
        });
      }

      persist();
      showToast(isUni ? 'Guardado (Unilateral U)' : 'Ejercicio guardado');
      if (onSaved) onSaved();
      else {
        closeModal();
        render();
      }
    });
  });
}

function openExerciseLibraryModal() {
  openExercisePickerModal((ex) => {
    openExerciseEditModal(ex.id, {
      onBack: openExerciseLibraryModal,
      onSaved: openExerciseLibraryModal
    });
  });
}

// =========================================================
// ACTIVE WORKOUT MODE
// =========================================================
async function startWorkoutFromRoutine(routine) {
  if (state.activeWorkout) {
    const startNew = await openConfirmDialog({
      title: 'Entreno en curso',
      message: `Ya tienes activo "${state.activeWorkout.name}". ¿Quieres volver al que ya empezaste o descartarlo e iniciar uno nuevo?`,
      confirmText: 'Empezar nuevo',
      cancelText: 'Abrir activo',
      tone: 'primary',
      icon: '⚡'
    });
    if (!startNew) {
      openWorkoutOverlay();
      return;
    }
    restTimer.stop();
  }

  const tagId = state.settings.activeTagId || DEFAULT_TAG_ID;

  const exercises = routine
    ? routine.exercises.map((ex) => {
        const prev = getPreviousExerciseLog(state, ex.exerciseId, tagId);
        const tagNote = getExerciseNote(state, ex.exerciseId, tagId);
        const isUni = isExerciseUnilateral(state, ex.exerciseId);
        return {
          uid: uid('wex'),
          primaryExerciseId: ex.exerciseId,
          exerciseId: ex.exerciseId,
          variants: Array.isArray(ex.variants) ? [...ex.variants] : [],
          restSeconds: ex.restSeconds ?? state.settings.defaultRest,
          note: tagId === DEFAULT_TAG_ID ? (ex.note || tagNote) : tagNote,
          sets: ex.sets.map((s, idx) => {
            const prevS = prev?.sets[idx];
            const baseReps = prevS?.reps ?? s.reps ?? '';
            const setObj = {
              id: uid('set'),
              type: s.type || 'N',
              weight: prevS?.weight ?? (tagId === DEFAULT_TAG_ID ? (s.weight ?? '') : ''),
              reps: baseReps,
              completed: false
            };
            if (isUni) {
              setObj.repsL = prevS?.repsL ?? baseReps;
              setObj.repsR = prevS?.repsR ?? baseReps;
            }
            return setObj;
          })
        };
      })
    : [];

  state.activeWorkout = {
    id: uid('wk'),
    routineId: routine ? routine.id : null,
    tagId,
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
  $workoutOverlay.classList.remove('hidden', 'closing');
  updateMinimizedBar();
  renderActiveWorkout();
  startElapsedClock();
}

function minimizeWorkoutOverlay(immediate = false) {
  const finishClose = () => {
    workoutOverlayOpen = false;
    document.body.classList.remove('workout-open');
    $workoutOverlay.classList.add('hidden');
    $workoutOverlay.classList.remove('closing');
    render();
  };
  if (immediate || $workoutOverlay.classList.contains('hidden')) {
    finishClose();
    return;
  }
  $workoutOverlay.classList.add('closing');
  setTimeout(finishClose, 185);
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
  const nextVol = formatVolume(calcWorkoutVolume(state.activeWorkout));
  const nextSets = String(countCompletedSets(state.activeWorkout));
  if (volEl && volEl.textContent !== nextVol) {
    volEl.textContent = nextVol;
    pulseElement(volEl);
  }
  if (setsEl && setsEl.textContent !== nextSets) {
    setsEl.textContent = nextSets;
    pulseElement(setsEl);
  }
}

function renderActiveWorkout() {
  const wk = state.activeWorkout;
  if (!wk) return;
  const wkTagId = wk.tagId || DEFAULT_TAG_ID;
  const wkTag = getTagById(state, wkTagId);

  const exercisesHtml = wk.exercises.length
    ? wk.exercises
        .map((ex, exIdx) => {
          const info = getExerciseById(state, ex.exerciseId);
          const isUni = isExerciseUnilateral(state, ex.exerciseId);
          const primaryId = ex.primaryExerciseId || ex.exerciseId;
          const isSwappedVariant = ex.exerciseId !== primaryId;
          const primaryInfo = isSwappedVariant ? getExerciseById(state, primaryId) : null;
          const variantPool = [primaryId, ...(ex.variants || [])].filter((id, i, arr) => id !== ex.exerciseId && arr.indexOf(id) === i);
          const prevLog = getPreviousExerciseLog(state, ex.exerciseId, wkTagId);
          let normalCounter = 0;

          const setsHtml = ex.sets
            .map((s, sIdx) => {
              if (s.type === 'N') normalCounter += 1;
              const setBadgeText = s.type === 'N' ? normalCounter : s.type;
              const prevSet = prevLog?.sets[sIdx];
              let prevText = '—';
              let prevL = '';
              let prevR = '';
              if (prevSet) {
                if (prevSet.repsL !== undefined || prevSet.repsR !== undefined) {
                  prevL = prevSet.repsL ?? prevSet.reps ?? '';
                  prevR = prevSet.repsR ?? prevSet.reps ?? '';
                  prevText = `${prevSet.weight}×${prevL}/${prevR}`;
                } else {
                  prevL = prevSet.reps ?? '';
                  prevR = prevSet.reps ?? '';
                  prevText = `${prevSet.weight}×${prevSet.reps}`;
                }
              }

              const curL = s.repsL !== undefined ? s.repsL : (s.reps === '' ? '' : s.reps);
              const curR = s.repsR !== undefined ? s.repsR : (s.reps === '' ? '' : s.reps);

              const copiedCls = s.id === lastCopiedSetId ? 'just-copied' : '';
              const repsInputsHtml = isUni
                ? `
                  <input class="set-input ${copiedCls}" type="number" min="0" inputmode="numeric" placeholder="I" aria-label="Repeticiones izquierda" data-field="repsL" value="${curL === '' ? '' : esc(curL)}">
                  <input class="set-input ${copiedCls}" type="number" min="0" inputmode="numeric" placeholder="D" aria-label="Repeticiones derecha" data-field="repsR" value="${curR === '' ? '' : esc(curR)}">
                `
                : `
                  <input class="set-input ${copiedCls}" type="number" min="0" inputmode="numeric" placeholder="0" aria-label="Repeticiones" data-field="reps" value="${s.reps === '' ? '' : esc(s.reps)}">
                `;

              return `
                <div class="set-row ${isUni ? 'unilateral' : ''} ${s.completed ? 'completed' : ''} ${s.id === lastAddedSetId ? 'just-added' : ''}" data-ex-idx="${exIdx}" data-set-idx="${sIdx}">
                  <button class="set-type-btn type-${esc(s.type)} ${s.id === lastCycledSetId ? 'just-cycled' : ''}" data-act="cycle-type" title="Cambiar tipo de serie (Normal / Calentamiento / Drop / Fallo)">
                    ${setBadgeText}
                  </button>
                  <button class="set-prev" data-act="copy-prev" data-pw="${prevSet?.weight ?? ''}" data-pr="${prevSet?.reps ?? ''}" data-pl="${prevL}" data-prr="${prevR}" title="Toca para copiar marca anterior (${esc(wkTag.name)})" style="text-align:left;">
                    ${esc(prevText)}
                  </button>
                  <input class="set-input ${copiedCls}" type="number" step="any" inputmode="decimal" placeholder="0" aria-label="Peso" data-field="weight" value="${s.weight === '' ? '' : esc(s.weight)}">
                  ${repsInputsHtml}
                  <button class="set-check-btn" data-act="toggle-set" aria-label="Marcar serie completada">
                    ✓
                  </button>
                </div>
              `;
            })
            .join('');

          const exAnimClasses = [
            ex.uid === lastAddedExUid ? 'just-added' : '',
            ex.uid === lastSwappedExUid ? 'just-swapped' : '',
            lastNudgedEx && lastNudgedEx.uid === ex.uid ? `nudge-${lastNudgedEx.dir}` : ''
          ].filter(Boolean).join(' ');

          return `
            <article class="ex-card ${exAnimClasses}" data-ex-idx="${exIdx}">
              <div class="ex-card-head">
                <div style="min-width:0; flex:1;">
                  <button class="ex-title-btn" data-act="edit-ex" data-ex-idx="${exIdx}" title="Editar ejercicio (unilateral / nota)">
                    <h3 class="ex-card-title">${esc(info.name)}${renderUnilateralBadge(ex.exerciseId)}</h3>
                  </button>
                  ${
                    isSwappedVariant
                      ? `<div class="variant-origin-note">⇄ Variante de: ${esc(primaryInfo.name)}</div>`
                      : ''
                  }
                  <div class="ex-card-sub">
                    <span class="badge">${esc(info.muscle)}</span>
                    <button class="rest-chip" data-act="edit-rest" data-ex-idx="${exIdx}">
                      ⏱ ${ex.restSeconds}s
                    </button>
                    <button class="variant-chip" data-act="swap-variant" data-ex-idx="${exIdx}">
                      ⇄ ${variantPool.length ? `Variantes (${variantPool.length})` : 'Sustituir'}
                    </button>
                  </div>
                </div>
                <div style="display:flex; gap:4px; flex-shrink:0;">
                  <button class="icon-btn" data-act="move-ex-up" data-ex-idx="${exIdx}" ${exIdx === 0 ? 'disabled style="opacity:0.35"' : ''} title="Subir">↑</button>
                  <button class="icon-btn" data-act="move-ex-down" data-ex-idx="${exIdx}" ${exIdx === wk.exercises.length - 1 ? 'disabled style="opacity:0.35"' : ''} title="Bajar">↓</button>
                  <button class="icon-btn danger" data-act="remove-ex" data-ex-idx="${exIdx}" title="Quitar ejercicio">✕</button>
                </div>
              </div>

              <textarea class="ex-note-box" rows="1" placeholder="Nota en ${esc(wkTag.name)} (asiento, inclinación, agarre...)" data-act="ex-note" data-ex-idx="${exIdx}">${esc(ex.note || '')}</textarea>

              <div class="sets-header ${isUni ? 'unilateral' : ''}">
                <span>Set</span>
                <span>${isUni ? 'Ant.' : 'Anterior'}</span>
                <span>${unit().toUpperCase()}</span>
                ${isUni ? '<span>Izq</span><span>Der</span>' : '<span>Reps</span>'}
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
          <div style="margin-top:3px;">
            ${renderTagBadgeHtml(wkTagId, true, 'id="wk-tag-switch" title="Cambiar tag de este entrenamiento"')}
          </div>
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
  lastAddedSetId = null;
  lastCycledSetId = null;
  lastCopiedSetId = null;
  lastAddedExUid = null;
  lastSwappedExUid = null;
  lastNudgedEx = null;
}

function bindActiveWorkoutEvents() {
  const wk = state.activeWorkout;
  if (!wk) return;
  const wkTagId = wk.tagId || DEFAULT_TAG_ID;

  document.getElementById('wk-minimize').addEventListener('click', minimizeWorkoutOverlay);
  document.getElementById('wk-plate-btn').addEventListener('click', openPlateCalculatorModal);
  document.getElementById('wk-finish-top').addEventListener('click', openFinishWorkoutModal);
  document.getElementById('wk-finish-bottom').addEventListener('click', openFinishWorkoutModal);

  document.getElementById('wk-tag-switch').addEventListener('click', () => {
    openTagPickerModal({
      selectedTagId: wkTagId,
      title: 'Cambiar Tag de esta sesión',
      onSelect: (newTagId) => {
        wk.tagId = newTagId;
        state.settings.activeTagId = newTagId;
        // Refresh notes for exercises that don't have a custom edit yet
        wk.exercises.forEach((ex) => {
          const noteForNewTag = getExerciseNote(state, ex.exerciseId, newTagId);
          if (noteForNewTag) ex.note = noteForNewTag;
        });
        persist();
        renderActiveWorkout();
        showToast(`🏷 Tag cambiado a "${getTagById(state, newTagId).name}"`);
      }
    });
  });

  document.getElementById('wk-name-input').addEventListener('input', (e) => {
    wk.name = e.target.value;
    persist();
  });

  document.getElementById('wk-discard').addEventListener('click', async () => {
    const ok = await openConfirmDialog({
      title: '¿Descartar entrenamiento?',
      message: 'Se perderán las series registradas en esta sesión. Tus rutinas y tu historial anterior no se tocarán.',
      confirmText: 'Descartar',
      cancelText: 'Seguir entrenando',
      tone: 'danger',
      icon: '✕'
    });
    if (!ok) return;
    state.activeWorkout = null;
    persist();
    restTimer.stop();
    restTimer.releaseWakeLock();
    minimizeWorkoutOverlay();
    showToast('Entrenamiento descartado');
  });

  document.getElementById('wk-add-exercise').addEventListener('click', () => {
    openExercisePickerModal((picked) => {
      const prev = getPreviousExerciseLog(state, picked.id, wkTagId);
      const isUni = isExerciseUnilateral(state, picked.id);
      const w = prev?.sets[0]?.weight ?? '';
      const r = prev?.sets[0]?.reps ?? 10;
      const rL = prev?.sets[0]?.repsL ?? r;
      const rR = prev?.sets[0]?.repsR ?? r;
      const makeSet = () =>
        isUni
          ? { id: uid('set'), type: 'N', weight: w, reps: r, repsL: rL, repsR: rR, completed: false }
          : { id: uid('set'), type: 'N', weight: w, reps: r, completed: false };
      const newUid = uid('wex');
      lastAddedExUid = newUid;
      wk.exercises.push({
        uid: newUid,
        primaryExerciseId: picked.id,
        exerciseId: picked.id,
        variants: [],
        restSeconds: state.settings.defaultRest,
        note: getExerciseNote(state, picked.id, wkTagId),
        sets: [makeSet(), makeSet(), makeSet()]
      });
      persist();
      closeModal();
      renderActiveWorkout();
    });
  });

  // Exercise-level controls
  $workoutOverlay.querySelectorAll('[data-act="edit-ex"]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.exIdx);
      const ex = wk.exercises[idx];
      if (!ex) return;
      openExerciseEditModal(ex.exerciseId, {
        onSaved: () => {
          closeModal();
          renderActiveWorkout();
        }
      });
    });
  });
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
      setExerciseNote(state, wk.exercises[idx].exerciseId, ta.value, wkTagId);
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

  $workoutOverlay.querySelectorAll('[data-act="swap-variant"]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.exIdx);
      openSwapVariantModal(wk, idx);
    });
  });

  $workoutOverlay.querySelectorAll('[data-act="move-ex-up"]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.exIdx);
      if (idx <= 0) return;
      const [item] = wk.exercises.splice(idx, 1);
      wk.exercises.splice(idx - 1, 0, item);
      lastNudgedEx = { uid: item.uid, dir: 'up' };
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
      lastNudgedEx = { uid: item.uid, dir: 'down' };
      persist();
      renderActiveWorkout();
    });
  });

  $workoutOverlay.querySelectorAll('[data-act="remove-ex"]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const idx = Number(btn.dataset.exIdx);
      const info = getExerciseById(state, wk.exercises[idx].exerciseId);
      const ok = await openConfirmDialog({
        title: '¿Quitar ejercicio?',
        message: `Se quitará "${info.name}" de este entrenamiento.`,
        confirmText: 'Quitar',
        cancelText: 'Cancelar',
        tone: 'danger',
        icon: '✕'
      });
      if (!ok) return;
      const card = btn.closest('.ex-card');
      const commitRemove = () => {
        wk.exercises.splice(idx, 1);
        persist();
        renderActiveWorkout();
        updateLiveMetricsUI();
      };
      if (card) {
        card.classList.add('exiting');
        setTimeout(commitRemove, 185);
      } else {
        commitRemove();
      }
    });
  });

  $workoutOverlay.querySelectorAll('[data-act="add-set"]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.exIdx);
      const ex = wk.exercises[idx];
      const isUni = isExerciseUnilateral(state, ex.exerciseId);
      const last = ex.sets[ex.sets.length - 1] || { weight: '', reps: 10, type: 'N' };
      const nextSet = {
        id: uid('set'),
        type: 'N',
        weight: last.weight,
        reps: last.reps,
        completed: false
      };
      if (isUni) {
        nextSet.repsL = last.repsL ?? last.reps;
        nextSet.repsR = last.repsR ?? last.reps;
      }
      lastAddedSetId = nextSet.id;
      ex.sets.push(nextSet);
      persist();
      renderActiveWorkout();
    });
  });

  $workoutOverlay.querySelectorAll('[data-act="del-last-set"]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.exIdx);
      const ex = wk.exercises[idx];
      if (ex.sets.length <= 1) return;
      const card = btn.closest('.ex-card');
      const rows = card?.querySelectorAll('.set-row');
      const lastRow = rows && rows.length ? rows[rows.length - 1] : null;
      const commitPop = () => {
        if (ex.sets.length > 1) {
          ex.sets.pop();
          persist();
          renderActiveWorkout();
          updateLiveMetricsUI();
        }
      };
      if (lastRow && !lastRow.classList.contains('exiting')) {
        lastRow.classList.add('exiting');
        setTimeout(commitPop, 170);
      } else {
        commitPop();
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
      lastCycledSetId = setObj.id;
      const labels = { N: 'Serie normal', W: 'Calentamiento (W)', D: 'Drop set (D)', F: 'Al fallo (F)' };
      persist();
      renderActiveWorkout();
      showToast(labels[next]);
    });

    row.querySelector('[data-act="copy-prev"]').addEventListener('click', (e) => {
      const pw = e.currentTarget.dataset.pw;
      const pr = e.currentTarget.dataset.pr;
      const pl = e.currentTarget.dataset.pl;
      const prr = e.currentTarget.dataset.prr;
      if (!pw && !pr && !pl && !prr) return;
      setObj.weight = pw;
      setObj.reps = pr;
      if (isExerciseUnilateral(state, ex.exerciseId)) {
        setObj.repsL = pl !== '' ? pl : pr;
        setObj.repsR = prr !== '' ? prr : pr;
      }
      lastCopiedSetId = setObj.id;
      persist();
      renderActiveWorkout();
    });

    row.querySelectorAll('.set-input').forEach((inp) => {
      inp.addEventListener('input', () => {
        const field = inp.dataset.field;
        setObj[field] = inp.value;
        if (field === 'repsL' || field === 'repsR') {
          setObj.reps = getEffectiveSetReps(setObj);
        }
        persist();
        updateLiveMetricsUI();
      });
    });

    row.querySelector('[data-act="toggle-set"]').addEventListener('click', () => {
      const nowCompleted = !setObj.completed;
      setObj.completed = nowCompleted;
      row.classList.toggle('completed', nowCompleted);
      if (nowCompleted) {
        row.classList.remove('just-completed');
        void row.offsetWidth;
        row.classList.add('just-completed');
        setTimeout(() => row.classList.remove('just-completed'), 460);
      }
      persist();
      updateLiveMetricsUI();

      if (nowCompleted) {
        const info = getExerciseById(state, ex.exerciseId);
        restTimer.start(ex.restSeconds ?? state.settings.defaultRest, info.name);

        if (setObj.type !== 'W') {
          const prevBest = getBest1RMForExercise(state, ex.exerciseId, wkTagId);
          const current1RM = estimate1RM(setObj.weight, getEffectiveSetReps(setObj));
          if (prevBest > 0 && current1RM > prevBest) {
            const tagName = getTagById(state, wkTagId).name;
            const suffix = wkTagId !== DEFAULT_TAG_ID ? ` [${tagName}]` : '';
            showToast(`🏆 ¡Nuevo PR en ${info.name}${suffix}! (1RM est. ${current1RM} ${unit()})`);
          }
        }
      }
    });
  });
}

// ---------- Mid-Workout Variant Swapper ----------
function openSwapVariantModal(wk, exIdx) {
  const ex = wk.exercises[exIdx];
  const wkTagId = wk.tagId || DEFAULT_TAG_ID;
  const wkTag = getTagById(state, wkTagId);
  const currentInfo = getExerciseById(state, ex.exerciseId);
  const primaryId = ex.primaryExerciseId || ex.exerciseId;

  const candidateIds = [primaryId, ...(ex.variants || [])].filter(
    (id, i, arr) => id !== ex.exerciseId && arr.indexOf(id) === i
  );

  const applySwap = (newExerciseId, saveAsRoutineVariant = false) => {
    ex.exerciseId = newExerciseId;
    if (saveAsRoutineVariant && newExerciseId !== primaryId) {
      if (!ex.variants.includes(newExerciseId)) ex.variants.push(newExerciseId);
      // Also persist directly onto the routine template if linked
      if (wk.routineId) {
        const linked = state.routines.find((r) => r.id === wk.routineId);
        const slot = linked?.exercises.find((re) => re.exerciseId === primaryId);
        if (slot) {
          if (!Array.isArray(slot.variants)) slot.variants = [];
          if (!slot.variants.includes(newExerciseId)) slot.variants.push(newExerciseId);
        }
      }
    }

    // Load variant's previous sets (strictly in current tag) into uncompleted sets
    const prev = getPreviousExerciseLog(state, newExerciseId, wkTagId);
    const isNewUni = isExerciseUnilateral(state, newExerciseId);
    ex.note = getExerciseNote(state, newExerciseId, wkTagId);
    ex.sets.forEach((s, idx) => {
      if (!s.completed) {
        const prevS = prev?.sets[idx];
        s.weight = prevS?.weight ?? '';
        s.reps = prevS?.reps ?? s.reps;
        if (isNewUni) {
          s.repsL = prevS?.repsL ?? s.reps;
          s.repsR = prevS?.repsR ?? s.reps;
        } else {
          delete s.repsL;
          delete s.repsR;
        }
      }
    });

    lastSwappedExUid = ex.uid;
    persist();
    closeModal();
    renderActiveWorkout();
    showToast(`⇄ Cambiado a ${getExerciseById(state, newExerciseId).name}`);
  };

  const candidatesHtml = candidateIds.length
    ? candidateIds
        .map((cid) => {
          const cInfo = getExerciseById(state, cid);
          const prev = getPreviousExerciseLog(state, cid, wkTagId);
          const prevSummary = prev?.sets[0]
            ? `Última (${wkTag.name}): ${prev.sets[0].weight}${unit()} × ${prev.sets[0].reps}`
            : `Sin registro en ${wkTag.name}`;
          const isOrig = cid === primaryId;
          return `
            <button class="picker-item" data-swap-to="${esc(cid)}">
              <div>
                <div class="picker-item-name">
                  ${esc(cInfo.name)} ${isOrig ? '<span class="badge badge-accent" style="margin-left:4px;">Principal</span>' : ''}
                </div>
                <div class="picker-item-sub">${esc(cInfo.muscle)} · ${esc(prevSummary)}</div>
              </div>
              <span class="variant-chip">Usar ⇄</span>
            </button>
          `;
        })
        .join('')
    : `<div class="empty-state" style="padding:18px 8px;">
         <p style="margin:0;">Este ejercicio aún no tiene variantes configuradas en la rutina. Puedes elegir cualquiera del catálogo abajo.</p>
       </div>`;

  const html = `
    <p style="margin:0 0 10px; font-size:0.84rem; color:var(--text-muted);">
      Actual: <strong style="color:var(--text);">${esc(currentInfo.name)}</strong><br>
      ¿Máquina ocupada? Cambia al instante por una variante manteniendo tu rutina intacta.
    </p>
    <div class="picker-list" style="margin-bottom:14px;">${candidatesHtml}</div>

    <label style="display:flex; align-items:center; gap:8px; font-size:0.82rem; color:var(--text-muted); margin-bottom:10px; cursor:pointer;">
      <input type="checkbox" id="chk-save-as-variant" checked style="width:18px; height:18px; accent-color:var(--accent);">
      <span>Si elijo otro ejercicio del catálogo, guardarlo como variante de esta rutina</span>
    </label>

    <button class="btn btn-secondary btn-block" id="btn-swap-any">+ Elegir otro ejercicio del catálogo</button>
  `;

  openModal('Cambiar por variante', html, (body) => {
    body.querySelectorAll('[data-swap-to]').forEach((btn) => {
      btn.addEventListener('click', () => applySwap(btn.dataset.swapTo, false));
    });

    body.querySelector('#btn-swap-any').addEventListener('click', () => {
      const savePermanent = body.querySelector('#chk-save-as-variant').checked;
      openExercisePickerModal(
        (picked) => applySwap(picked.id, savePermanent),
        () => openSwapVariantModal(wk, exIdx),
        `Sustituir ${currentInfo.name}`,
        currentInfo.muscle
      );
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
  const wkTagId = wk.tagId || DEFAULT_TAG_ID;
  const wkTag = getTagById(state, wkTagId);

  const completedSets = countCompletedSets(wk);
  const volume = calcWorkoutVolume(wk);
  const durationMs = Date.now() - wk.startedAt;

  // Detect PRs achieved in this session strictly within wkTagId
  const prs = [];
  for (const ex of wk.exercises) {
    const prevBest = getBest1RMForExercise(state, ex.exerciseId, wkTagId);
    let sessionBest = 0;
    for (const s of ex.sets) {
      if (s.completed && s.type !== 'W') {
        const rm = estimate1RM(s.weight, getEffectiveSetReps(s));
        if (rm > sessionBest) sessionBest = rm;
      }
    }
    if (sessionBest > 0 && prevBest > 0 && sessionBest > prevBest) {
      prs.push({ name: getExerciseById(state, ex.exerciseId).name, rm: sessionBest });
    }
  }

  const linkedRoutine = wk.routineId ? state.routines.find((r) => r.id === wk.routineId) : null;
  const isDefaultTag = wkTagId === DEFAULT_TAG_ID;

  const html = `
    <div style="margin-bottom:12px; display:flex; align-items:center; justify-content:space-between;">
      <span style="font-size:0.8rem; color:var(--text-muted);">Guardando en histórico de:</span>
      ${renderTagBadgeHtml(wkTagId)}
    </div>

    <div class="stats-grid">
      <div class="stat-tile"><span class="stat-value">${formatDuration(durationMs)}</span><span class="stat-label">Duración</span></div>
      <div class="stat-tile"><span class="stat-value accent">${formatVolume(volume)}</span><span class="stat-label">Volumen</span></div>
      <div class="stat-tile"><span class="stat-value">${completedSets}</span><span class="stat-label">${completedSets === 1 ? 'Serie' : 'Series'}</span></div>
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
             <div style="font-weight:800; color:var(--warning); margin-bottom:4px;">🏆 ¡${prs.length} Nuevo(s) Récord(s) en ${esc(wkTag.name)}!</div>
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
        ? `<label style="display:flex; align-items:flex-start; gap:10px; margin-bottom:16px; font-size:0.85rem; cursor:pointer;">
             <input type="checkbox" id="finish-update-routine" ${isDefaultTag ? 'checked' : ''} style="width:20px; height:20px; margin-top:2px; accent-color:var(--accent);">
             <span>
               Actualizar plantilla <strong>${esc(linkedRoutine.name)}</strong> (conservando ejercicios principales y variantes).
               ${!isDefaultTag ? `<br><em style="color:var(--text-muted); font-size:0.78rem;">Desmarcado por defecto porque entrenas con tag "${esc(wkTag.name)}" para no sobreescribir tus pesos habituales.</em>` : ''}
             </span>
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

      const logEntry = {
        id: wk.id,
        routineId: wk.routineId,
        tagId: wkTagId,
        name: wk.name.trim() || 'Entrenamiento',
        startedAt: new Date(wk.startedAt).toISOString(),
        finishedAt: new Date().toISOString(),
        durationMs,
        volume,
        completedSets,
        prCount: prs.length,
        note,
        exercises: wk.exercises.map((ex) => {
          const isUni = isExerciseUnilateral(state, ex.exerciseId);
          return {
            exerciseId: ex.exerciseId,
            primaryExerciseId: ex.primaryExerciseId || ex.exerciseId,
            unilateral: isUni,
            restSeconds: ex.restSeconds,
            note: ex.note || '',
            sets: ex.sets.map((s) => {
              const saved = {
                type: s.type,
                weight: Number(s.weight) || 0,
                reps: getEffectiveSetReps(s),
                completed: Boolean(s.completed)
              };
              if (isUni) {
                saved.repsL = Number(s.repsL !== undefined ? s.repsL : s.reps) || 0;
                saved.repsR = Number(s.repsR !== undefined ? s.repsR : s.reps) || 0;
              }
              return saved;
            })
          };
        })
      };

      state.history.unshift(logEntry);

      // Update template cleanly without overwriting primaryExerciseId with a one-off variant
      if (linkedRoutine && shouldUpdateRoutine) {
        linkedRoutine.exercises = wk.exercises.map((ex) => {
          const primaryId = ex.primaryExerciseId || ex.exerciseId;
          const existingSlot = linkedRoutine.exercises.find((re) => re.exerciseId === primaryId);
          const mergedVariants = Array.from(
            new Set([...(existingSlot?.variants || []), ...(ex.variants || [])])
          ).filter((v) => v !== primaryId);

          if (ex.exerciseId !== primaryId && existingSlot) {
            return {
              ...existingSlot,
              variants: mergedVariants
            };
          }

          return {
            exerciseId: primaryId,
            variants: mergedVariants,
            restSeconds: ex.restSeconds,
            note: ex.note || '',
            sets: ex.sets.map((s) => ({
              type: s.type || 'N',
              weight: Number(s.weight) || 0,
              reps: Number(s.reps) || 10
            }))
          };
        });
      }

      // Persist exercise notes per tag
      wk.exercises.forEach((ex) => {
        if (ex.note && ex.note.trim()) {
          setExerciseNote(state, ex.exerciseId, ex.note.trim(), wkTagId);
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
      showToast(`🔥 ¡Entrenamiento guardado en "${wkTag.name}"!`);
    });
  });
}

// =========================================================
// TAB 2: HISTORY
// =========================================================
function renderHistoryTab() {
  const byTag =
    historyTagFilter === 'all'
      ? state.history
      : state.history.filter((w) => (w.tagId || DEFAULT_TAG_ID) === historyTagFilter);

  const q = historySearchQuery.trim().toLowerCase();
  const filteredHistory = q
    ? byTag.filter((w) => {
        if (w.name.toLowerCase().includes(q)) return true;
        if ((w.note || '').toLowerCase().includes(q)) return true;
        return w.exercises.some((ex) => {
          const info = getExerciseById(state, ex.exerciseId);
          return info.name.toLowerCase().includes(q) || (ex.note || '').toLowerCase().includes(q);
        });
      })
    : byTag;

  const totalWorkouts = filteredHistory.length;
  const totalVol = filteredHistory.reduce((acc, w) => acc + (w.volume || 0), 0);
  const totalSets = filteredHistory.reduce((acc, w) => acc + (w.completedSets || 0), 0);

  const tagFilterChips = `
    <div class="chip-bar">
      <button class="filter-chip ${historyTagFilter === 'all' ? 'active' : ''}" data-h-tag="all">Todos (${state.history.length})</button>
      ${state.tags
        .map((t) => {
          const count = state.history.filter((w) => (w.tagId || DEFAULT_TAG_ID) === t.id).length;
          return `
            <button class="filter-chip ${historyTagFilter === t.id ? 'active' : ''}" data-h-tag="${esc(t.id)}" style="display:inline-flex; align-items:center; gap:6px;">
              <span class="tag-dot" style="background:${esc(t.color)};"></span>
              ${esc(t.name)} (${count})
            </button>
          `;
        })
        .join('')}
    </div>
  `;

  if (!state.history.length) {
    $main.innerHTML = `
      <div class="card empty-state">
        <h3>Aún no hay entrenamientos</h3>
        <p>Inicia una rutina desde la pestaña Rutinas o importa tu histórico CSV de Strong.</p>
        <div style="display:flex; gap:10px; justify-content:center; flex-wrap:wrap;">
          <button class="btn btn-primary" id="btn-go-routines">Ir a Rutinas</button>
          <label class="btn btn-secondary" style="cursor:pointer;">
            📥 Importar CSV de Strong
            <input type="file" id="input-import-strong-hist" accept=".csv,text/csv" style="display:none;">
          </label>
        </div>
      </div>
    `;
    document.getElementById('btn-go-routines').addEventListener('click', () => {
      currentTab = 'routines';
      $navItems.forEach((n) => n.classList.toggle('active', n.dataset.tab === 'routines'));
      render();
    });
    document.getElementById('input-import-strong-hist')?.addEventListener('change', handleStrongCsvFileInput);
    return;
  }

  const visibleHistory = filteredHistory.slice(0, historyPageLimit);
  const remainingCount = filteredHistory.length - visibleHistory.length;

  const cardsHtml = visibleHistory.length
    ? visibleHistory
        .map((w) => {
          const exBlocks = w.exercises
            .map((ex) => {
              const completed = ex.sets.filter((s) => s.completed);
              if (!completed.length) return '';
              const info = getExerciseById(state, ex.exerciseId);
              const wasVariant = ex.primaryExerciseId && ex.primaryExerciseId !== ex.exerciseId;
              const showUniBadge = ex.unilateral || isExerciseUnilateral(state, ex.exerciseId);
              const pills = completed
                .map((s) => {
                  const prefix = s.type && s.type !== 'N' ? `[${s.type}] ` : '';
                  const repsStr =
                    s.repsL !== undefined && s.repsR !== undefined
                      ? `${s.repsL}I/${s.repsR}D`
                      : `${s.reps}`;
                  return `<span class="history-set-pill">${prefix}${s.weight}${unit()} × ${repsStr}</span>`;
                })
                .join('');
              return `
                <div class="history-detail-ex">
                  <h4>${esc(info.name)}${showUniBadge ? '<span class="badge-u" title="Ejercicio unilateral">U</span>' : ''} ${wasVariant ? '<span style="font-size:0.72rem; color:#7dd3fc; font-weight:600;">⇄ Variante</span>' : ''}</h4>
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
                ${renderTagBadgeHtml(w.tagId || DEFAULT_TAG_ID)}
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
        .join('')
    : `<div class="card empty-state"><h3>Sin resultados</h3><p>No hay sesiones que coincidan con el filtro o búsqueda.</p></div>`;

  $main.innerHTML = `
    ${tagFilterChips}
    <div style="margin-bottom:12px;">
      <input id="hist-search" class="input" type="search" placeholder="Buscar por rutina, ejercicio o nota..." value="${esc(historySearchQuery)}">
    </div>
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
    ${
      remainingCount > 0
        ? `<button class="btn btn-secondary btn-block" id="btn-hist-more">Cargar 25 más (quedan ${remainingCount})</button>`
        : ''
    }
  `;

  const searchInput = document.getElementById('hist-search');
  if (historySearchQuery) {
    searchInput.focus();
    searchInput.setSelectionRange(searchInput.value.length, searchInput.value.length);
  }
  searchInput.addEventListener('input', (e) => {
    historySearchQuery = e.target.value;
    historyPageLimit = 25;
    renderHistoryTab();
  });

  document.getElementById('btn-hist-more')?.addEventListener('click', () => {
    historyPageLimit += 25;
    renderHistoryTab();
  });

  $main.querySelectorAll('[data-h-tag]').forEach((btn) => {
    btn.addEventListener('click', () => {
      historyTagFilter = btn.dataset.hTag;
      historyPageLimit = 25;
      renderHistoryTab();
    });
  });

  $main.querySelectorAll('[data-hist-del]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const ok = await openConfirmDialog({
        title: '¿Eliminar esta sesión?',
        message: 'Se borrará del historial y dejará de contar en tus estadísticas y gráficas.',
        confirmText: 'Eliminar',
        cancelText: 'Cancelar',
        tone: 'danger',
        icon: '🗑'
      });
      if (!ok) return;
      const card = btn.closest('.card');
      const commitDelete = () => {
        state.history = state.history.filter((w) => w.id !== btn.dataset.histDel);
        persist();
        render();
        showToast('Sesión eliminada');
      };
      if (card) {
        card.classList.add('exiting');
        setTimeout(commitDelete, 185);
      } else {
        commitDelete();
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
  if (progressTagFilter !== 'all' && !state.tags.some((t) => t.id === progressTagFilter)) {
    progressTagFilter = state.settings.activeTagId || DEFAULT_TAG_ID;
  }

  const tagHistory =
    progressTagFilter === 'all'
      ? state.history
      : state.history.filter((w) => (w.tagId || DEFAULT_TAG_ID) === progressTagFilter);

  const loggedIds = new Set();
  for (const w of tagHistory) {
    for (const ex of w.exercises) {
      if (ex.sets.some((s) => s.completed)) loggedIds.add(ex.exerciseId);
    }
  }

  const allExercises = getAllExercises(state);
  const loggedExercises = allExercises.filter((e) => loggedIds.has(e.id));
  const otherExercises = allExercises.filter((e) => !loggedIds.has(e.id));

  if (!selectedProgressExerciseId || (!loggedIds.has(selectedProgressExerciseId) && loggedExercises.length)) {
    selectedProgressExerciseId = loggedExercises[0]?.id || allExercises[0]?.id;
  }

  const stats = getExerciseStats(state, selectedProgressExerciseId, progressTagFilter);
  const optionsHtml = `
    ${
      loggedExercises.length
        ? `<optgroup label="Con historial (${loggedExercises.length})">
            ${loggedExercises
              .map(
                (e) =>
                  `<option value="${esc(e.id)}" ${e.id === selectedProgressExerciseId ? 'selected' : ''}>${esc(e.name)}${isExerciseUnilateral(state, e.id) ? ' (U)' : ''}</option>`
              )
              .join('')}
           </optgroup>`
        : ''
    }
    <optgroup label="Todos los ejercicios">
      ${otherExercises
        .map(
          (e) =>
            `<option value="${esc(e.id)}" ${e.id === selectedProgressExerciseId ? 'selected' : ''}>${esc(e.name)}${isExerciseUnilateral(state, e.id) ? ' (U)' : ''}</option>`
        )
        .join('')}
    </optgroup>
  `;

  const tagChipsHtml = `
    <div class="chip-bar">
      ${state.tags
        .map(
          (t) => `
          <button class="filter-chip ${progressTagFilter === t.id ? 'active' : ''}" data-p-tag="${esc(t.id)}" style="display:inline-flex; align-items:center; gap:6px;">
            <span class="tag-dot" style="background:${esc(t.color)};"></span>
            ${esc(t.name)}
          </button>
        `
        )
        .join('')}
      <button class="filter-chip ${progressTagFilter === 'all' ? 'active' : ''}" data-p-tag="all">Todos</button>
    </div>
  `;

  // Muscle volume breakdown for selected tag
  const muscleCounts = {};
  let maxMuscleSets = 1;
  for (const w of tagHistory) {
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
              <div class="muscle-bar-fill" style="height:100%; width:${Math.round((sets / maxMuscleSets) * 100)}%; background:var(--accent-gradient); border-radius:999px;"></div>
            </div>
          </div>
        `
        )
        .join('')
    : '<p style="color:var(--text-muted); font-size:0.86rem; margin:0;">Completa un entreno en este tag para ver el reparto de series por grupo muscular.</p>';

  $main.innerHTML = `
    ${tagChipsHtml}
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

  $main.querySelectorAll('[data-p-tag]').forEach((btn) => {
    btn.addEventListener('click', () => {
      progressTagFilter = btn.dataset.pTag;
      renderProgressTab();
    });
  });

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
      Sin registros todavía para este ejercicio en el tag seleccionado.<br>Cuando lo entrenes aparecerá tu gráfica de evolución aquí.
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

  // Find peak index so long histories still highlight start, peak, and latest
  let peakIdx = 0;
  for (let i = 1; i < coords.length; i++) {
    if (coords[i].val > coords[peakIdx].val) peakIdx = i;
  }

  const pointsHtml = coords
    .map((c, idx) => {
      const isEdge = idx === 0 || idx === coords.length - 1;
      const isPeak = idx === peakIdx && coords.length > 6;
      const showDot = coords.length <= 24 || isEdge || isPeak;
      const showLabel = coords.length <= 6 || isEdge || (isPeak && Math.abs(c.x - coords[0].x) > 45 && Math.abs(c.x - coords[coords.length - 1].x) > 45);
      const dateStr = new Date(c.date).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: coords.length > 15 ? '2-digit' : undefined });
      return `
        ${showDot ? `<circle class="chart-dot-anim" cx="${c.x}" cy="${c.y}" r="${coords.length > 24 ? 3.8 : 4.2}" fill="#0099ff" stroke="#070a12" stroke-width="1.8"/>` : ''}
        ${
          showLabel
            ? `<text class="chart-dot-anim" x="${c.x}" y="${c.y - 9}" text-anchor="middle" fill="#f3f5f9" font-size="10" font-weight="700">${c.val}</text>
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
          <stop offset="0%" stop-color="#0099ff" stop-opacity="0.38"/>
          <stop offset="100%" stop-color="#0099ff" stop-opacity="0"/>
        </linearGradient>
      </defs>
      ${gridLines}
      ${coords.length > 1 ? `<polygon class="chart-area-anim" points="${area}" fill="url(#chartAreaGrad)"/>` : ''}
      ${coords.length > 1 ? `<polyline class="chart-line-anim" points="${polyline}" fill="none" stroke="#0099ff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>` : ''}
      ${pointsHtml}
    </svg>
  `;
}

// =========================================================
// TAB 4: SETTINGS & BACKUP
// =========================================================
function renderSettingsTab() {
  const s = state.settings;
  const activeTag = getActiveTag(state);

  $main.innerHTML = `
    <div class="card">
      <h3 class="section-title" style="margin-bottom:8px;">Tags (Históricos separados)</h3>
      <p style="margin:0 0 12px; font-size:0.82rem; color:var(--text-muted);">
        Crea tags distintos (ej. <em>Pueblo</em>, <em>Viaje</em>, <em>Gym 2</em>) para que los pesos y PRs de cada sitio no se mezclen.
      </p>
      <div style="display:flex; flex-wrap:wrap; gap:6px; margin-bottom:12px;">
        ${state.tags.map((t) => renderTagBadgeHtml(t.id)).join('')}
      </div>
      <button class="btn btn-secondary btn-block" id="btn-manage-tags">🏷 Gestionar tags (Activo: ${esc(activeTag.name)})</button>
    </div>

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
      <h3 class="section-title" style="margin-bottom:6px;">Importar desde otra app</h3>
      <p style="margin:0 0 12px; font-size:0.82rem; color:var(--text-muted);">
        Trae todo tu histórico de entrenos, pesos, descansos, notas y rutinas desde un archivo <strong>CSV de Strong</strong> (o Hevy).
      </p>
      <label class="btn btn-primary btn-block btn-sm" style="cursor:pointer;">
        📥 Importar CSV de Strong
        <input type="file" id="input-import-strong" accept=".csv,text/csv" style="display:none;">
      </label>
    </div>

    <div class="card">
      <h3 class="section-title" style="margin-bottom:6px;">Copia de seguridad</h3>
      <p style="margin:0 0 12px; font-size:0.82rem; color:var(--text-muted);">
        Todos tus datos se guardan localmente en tu móvil. Exporta una copia JSON de vez en cuando o si cambias de teléfono.
      </p>
      <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px; margin-bottom:12px;">
        <button class="btn btn-secondary btn-sm" id="btn-export-json">⬇ Exportar JSON</button>
        <label class="btn btn-secondary btn-sm" style="cursor:pointer;">
          ⬆ Importar JSON
          <input type="file" id="input-import-json" accept="application/json" style="display:none;">
        </label>
      </div>
      <button class="btn btn-danger btn-block btn-sm" id="btn-reset-all">Restablecer datos de fábrica</button>
    </div>

    <div style="text-align:center; color:var(--text-dim); font-size:0.76rem; margin-top:8px;">
      Dragon Soul v1.6 · PWA Offline-First
      <div style="margin-top:8px;">
        <button class="btn btn-ghost btn-sm" id="btn-force-update">🔄 Buscar actualización</button>
      </div>
    </div>
  `;

  document.getElementById('btn-manage-tags').addEventListener('click', () => {
    openTagPickerModal({
      selectedTagId: state.settings.activeTagId,
      title: 'Gestionar Tags',
      onSelect: (tagId) => {
        state.settings.activeTagId = tagId;
        progressTagFilter = tagId;
        persist();
        render();
        showToast(`🏷 Tag activo: ${getTagById(state, tagId).name}`);
      }
    });
  });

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
  document.getElementById('input-import-strong').addEventListener('change', handleStrongCsvFileInput);

  document.getElementById('btn-export-json').addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const dateStr = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `dragonsoul-backup-${dateStr}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Copia de seguridad descargada');
  });

  document.getElementById('input-import-json').addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const inputEl = e.target;
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const imported = JSON.parse(reader.result);
        if (!imported || !Array.isArray(imported.routines) || !Array.isArray(imported.history)) {
          throw new Error('Formato inválido');
        }
        const ok = await openConfirmDialog({
          title: '¿Restaurar copia de seguridad?',
          message: 'Esto sustituirá tus rutinas e historial actuales por los del archivo JSON seleccionado.',
          confirmText: 'Restaurar',
          cancelText: 'Cancelar',
          tone: 'primary',
          icon: '⬆'
        });
        if (ok) {
          localStorage.setItem('dragonsoul_state_v1', JSON.stringify(imported));
          state = loadState();
          progressTagFilter = state.settings.activeTagId || DEFAULT_TAG_ID;
          historyTagFilter = 'all';
          render();
          showToast('Copia restaurada con éxito');
        }
      } catch (_) {
        showToast('Error: archivo JSON no válido');
      } finally {
        inputEl.value = '';
      }
    };
    reader.readAsText(file);
  });

  document.getElementById('btn-force-update')?.addEventListener('click', async () => {
    showToast('Buscando nueva versión...');
    try {
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      }
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((r) => r.update()));
      }
    } catch (_) {
      // Ignore
    }
    window.location.reload();
  });

  document.getElementById('btn-reset-all').addEventListener('click', async () => {
    const ok = await openConfirmDialog({
      title: '¿Restablecer de fábrica?',
      message: 'Se borrarán todos tus entrenamientos, tags y rutinas y volverán las 3 rutinas de ejemplo. Esta acción no se puede deshacer.',
      confirmText: 'Borrar todo',
      cancelText: 'Cancelar',
      tone: 'danger',
      icon: '⚠'
    });
    if (!ok) return;
    restTimer.stop();
    state = createDefaultState();
    progressTagFilter = DEFAULT_TAG_ID;
    historyTagFilter = 'all';
    persist();
    render();
    showToast('App restablecida');
  });
}

// =========================================================
// STRONG / HEVY CSV IMPORT FLOW
// =========================================================
function handleStrongCsvFileInput(e) {
  const file = e.target.files?.[0];
  if (!file) return;
  const inputEl = e.target;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const parsed = parseStrongCSV(reader.result, state);
      openStrongImportPreviewModal(parsed, file.name);
    } catch (err) {
      showToast(`Error CSV: ${err.message || 'formato no reconocido'}`);
    } finally {
      inputEl.value = '';
    }
  };
  reader.readAsText(file);
}

function openStrongImportPreviewModal(parsed, fileName) {
  const starterIds = new Set(['rt_pecho_triceps', 'rt_espalda_biceps', 'rt_pierna_hombro']);
  const hasStarterRoutines = state.routines.some((r) => starterIds.has(r.id));

  const formatShortDate = (iso) =>
    iso ? new Date(iso).toLocaleDateString('es-ES', { month: 'short', year: 'numeric' }) : '';
  const dateRange =
    parsed.dateMin && parsed.dateMax
      ? `${formatShortDate(parsed.dateMin)} – ${formatShortDate(parsed.dateMax)}`
      : '';

  const tagOptions = state.tags
    .map(
      (t) =>
        `<option value="${esc(t.id)}" ${t.id === state.settings.activeTagId ? 'selected' : ''}>${esc(t.name)}</option>`
    )
    .join('');

  const routinesCheckList = parsed.routineCandidates
    .map((rc, idx) => {
      const exCount = rc.latestWorkout.exercises.length;
      return `
        <label class="picker-item" style="cursor:pointer; padding:10px 12px;">
          <div style="display:flex; align-items:center; gap:10px; min-width:0;">
            <input type="checkbox" class="imp-rt-chk" data-rt-name="${esc(rc.name)}" ${rc.recommended ? 'checked' : ''} style="width:18px; height:18px; accent-color:var(--accent); flex-shrink:0;">
            <div style="min-width:0;">
              <div class="picker-item-name" style="overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${esc(rc.name)}</div>
              <div class="picker-item-sub">${rc.count} ${rc.count === 1 ? 'vez' : 'veces'} · ${exCount} ej. · Último: ${formatRelativeDate(rc.lastDate)}</div>
            </div>
          </div>
          ${rc.recommended ? '<span class="badge badge-accent">Reciente</span>' : ''}
        </label>
      `;
    })
    .join('');

  const html = `
    <div style="font-size:0.78rem; color:var(--text-muted); margin-bottom:10px; word-break:break-all;">
      Archivo: <strong>${esc(fileName)}</strong>${dateRange ? ` (${esc(dateRange)})` : ''}
    </div>

    <div class="stats-grid" style="margin-bottom:14px;">
      <div class="stat-tile"><span class="stat-value accent">${parsed.workouts.length}</span><span class="stat-label">Entrenos</span></div>
      <div class="stat-tile"><span class="stat-value">${parsed.totalSets.toLocaleString('es-ES')}</span><span class="stat-label">Series</span></div>
      <div class="stat-tile"><span class="stat-value">${parsed.newExercises.length}</span><span class="stat-label">Ej. nuevos</span></div>
    </div>

    <div class="form-group">
      <label class="form-label">Guardar histórico bajo el Tag</label>
      <select id="imp-target-tag" class="select">${tagOptions}</select>
    </div>

    <div class="section-row" style="margin:12px 0 6px;">
      <span class="section-title">Crear rutinas (${parsed.routineCandidates.length})</span>
      <div style="display:flex; gap:6px;">
        <button type="button" class="btn btn-ghost btn-sm" id="imp-sel-recent" style="padding:4px 8px; min-height:28px;">Recientes</button>
        <button type="button" class="btn btn-ghost btn-sm" id="imp-sel-all" style="padding:4px 8px; min-height:28px;">Todas</button>
        <button type="button" class="btn btn-ghost btn-sm" id="imp-sel-none" style="padding:4px 8px; min-height:28px;">Ninguna</button>
      </div>
    </div>
    <p style="margin:0 0 8px; font-size:0.78rem; color:var(--text-muted);">
      Hemos preseleccionado tus rutinas más recientes (con tus últimos pesos, series y tiempos de descanso).
    </p>
    <div class="picker-list" style="max-height:220px; overflow-y:auto; margin-bottom:14px; padding-right:2px;">
      ${routinesCheckList}
    </div>

    ${
      hasStarterRoutines
        ? `<label style="display:flex; align-items:center; gap:9px; font-size:0.84rem; margin-bottom:14px; cursor:pointer;">
             <input type="checkbox" id="imp-replace-starters" checked style="width:18px; height:18px; accent-color:var(--accent);">
             <span>Quitar las 3 rutinas de ejemplo iniciales</span>
           </label>`
        : ''
    }

    <div style="display:flex; gap:10px;">
      <button class="btn btn-secondary" style="flex:1;" id="btn-imp-cancel">Cancelar</button>
      <button class="btn btn-primary" style="flex:2;" id="btn-imp-confirm">Importar ahora</button>
    </div>
  `;

  openModal('Importar histórico de Strong', html, (body) => {
    const chks = () => Array.from(body.querySelectorAll('.imp-rt-chk'));

    body.querySelector('#imp-sel-all').addEventListener('click', () => {
      chks().forEach((c) => (c.checked = true));
    });
    body.querySelector('#imp-sel-none').addEventListener('click', () => {
      chks().forEach((c) => (c.checked = false));
    });
    body.querySelector('#imp-sel-recent').addEventListener('click', () => {
      const recNames = new Set(parsed.routineCandidates.filter((r) => r.recommended).map((r) => r.name));
      chks().forEach((c) => (c.checked = recNames.has(c.dataset.rtName)));
    });

    body.querySelector('#btn-imp-cancel').addEventListener('click', closeModal);
    body.querySelector('#btn-imp-confirm').addEventListener('click', () => {
      const targetTagId = body.querySelector('#imp-target-tag').value;
      const selectedRoutineNames = chks()
        .filter((c) => c.checked)
        .map((c) => c.dataset.rtName);
      const replaceStarterRoutines = Boolean(body.querySelector('#imp-replace-starters')?.checked);

      const summary = applyStrongImport(state, parsed, {
        targetTagId,
        selectedRoutineNames,
        replaceStarterRoutines,
        skipDuplicates: true
      });

      persist();
      closeModal();
      currentTab = 'routines';
      $navItems.forEach((n) => n.classList.toggle('active', n.dataset.tab === currentTab));
      render();

      const dupNote = summary.skippedWorkouts ? ` (${summary.skippedWorkouts} duplicados omitidos)` : '';
      showToast(`🔥 Importados ${summary.importedWorkouts} entrenos y ${summary.createdRoutines} rutinas${dupNote}`);
    });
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
      .map((p, idx) => {
        const cfg = plateColors[p];
        return `<div class="plate-block" style="background:${cfg.color}; height:${cfg.h}px; width:${cfg.w}px; animation-delay:${idx * 25}ms; ${cfg.darkText ? 'color:#090b10;' : ''}">${p}</div>`;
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
      <div style="color:var(--accent-light); font-weight:700;">${listText || 'Ningún disco'}</div>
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
  let reloadingForSw = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (reloadingForSw) return;
    reloadingForSw = true;
    window.location.reload();
  });

  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('./sw.js', { updateViaCache: 'none' })
      .then((reg) => {
        reg.update().catch(() => {});
      })
      .catch((err) => {
        console.warn('SW registration failed:', err);
      });
  });
}

render();
if (state.activeWorkout) {
  startElapsedClock();
  updateMinimizedBar();
}
