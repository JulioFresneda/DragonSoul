import { DEFAULT_EXERCISES } from './exercises.js';

const STORAGE_KEY = 'dragonsoul_state_v1';

export const DEFAULT_TAG_ID = 'default';

export const TAG_COLORS = [
  '#0099ff',
  '#2dd4bf',
  '#10b981',
  '#a855f7',
  '#f43f5e',
  '#eab308',
  '#6366f1'
];

export function uid(prefix = 'id') {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

function createStarterTags() {
  return [
    { id: DEFAULT_TAG_ID, name: 'Gym habitual', color: '#0099ff' }
  ];
}

function createStarterRoutines() {
  return [
    {
      id: 'rt_pecho_triceps',
      name: 'Pecho y Tríceps',
      description: 'Empuje enfocado en pecho y tríceps',
      exercises: [
        {
          exerciseId: 'press-banca-barra',
          variants: ['press-banca-mancuernas', 'press-pecho-maquina'],
          restSeconds: 120,
          note: 'Retracción escapular y bajada controlada',
          sets: [
            { weight: 60, reps: 10, type: 'N' },
            { weight: 60, reps: 10, type: 'N' },
            { weight: 60, reps: 8, type: 'N' },
            { weight: 60, reps: 8, type: 'N' }
          ]
        },
        {
          exerciseId: 'press-inclinado-mancuernas',
          variants: ['press-inclinado-barra'],
          restSeconds: 90,
          note: 'Banco a 30 grados',
          sets: [
            { weight: 22, reps: 10, type: 'N' },
            { weight: 22, reps: 10, type: 'N' },
            { weight: 22, reps: 10, type: 'N' }
          ]
        },
        {
          exerciseId: 'aperturas-polea',
          variants: ['aperturas-maquina', 'aperturas-mancuernas'],
          restSeconds: 75,
          note: 'Aguantar 1s en máxima contracción',
          sets: [
            { weight: 15, reps: 12, type: 'N' },
            { weight: 15, reps: 12, type: 'N' },
            { weight: 15, reps: 12, type: 'N' }
          ]
        },
        {
          exerciseId: 'extension-triceps-cuerda',
          variants: ['extension-triceps-barra'],
          restSeconds: 60,
          note: 'Codos pegados al cuerpo',
          sets: [
            { weight: 20, reps: 12, type: 'N' },
            { weight: 20, reps: 12, type: 'N' },
            { weight: 20, reps: 12, type: 'N' }
          ]
        },
        {
          exerciseId: 'press-frances',
          variants: ['extension-trasnuca-polea'],
          restSeconds: 75,
          note: '',
          sets: [
            { weight: 25, reps: 10, type: 'N' },
            { weight: 25, reps: 10, type: 'N' },
            { weight: 25, reps: 10, type: 'N' }
          ]
        }
      ]
    },
    {
      id: 'rt_espalda_biceps',
      name: 'Espalda y Bíceps',
      description: 'Tracción completa de espalda y bíceps',
      exercises: [
        {
          exerciseId: 'jalon-pecho',
          variants: ['dominadas', 'jalon-agarre-cerrado'],
          restSeconds: 90,
          note: 'Llevar barra a la parte alta del pecho',
          sets: [
            { weight: 55, reps: 10, type: 'N' },
            { weight: 55, reps: 10, type: 'N' },
            { weight: 55, reps: 10, type: 'N' },
            { weight: 55, reps: 8, type: 'N' }
          ]
        },
        {
          exerciseId: 'remo-gironda',
          variants: ['remo-maquina', 'remo-barra'],
          restSeconds: 90,
          note: 'Sin balancear el torso',
          sets: [
            { weight: 50, reps: 10, type: 'N' },
            { weight: 50, reps: 10, type: 'N' },
            { weight: 50, reps: 10, type: 'N' }
          ]
        },
        {
          exerciseId: 'remo-mancuerna',
          variants: ['remo-t'],
          restSeconds: 75,
          note: '',
          sets: [
            { weight: 24, reps: 10, type: 'N' },
            { weight: 24, reps: 10, type: 'N' },
            { weight: 24, reps: 10, type: 'N' }
          ]
        },
        {
          exerciseId: 'curl-biceps-barra',
          variants: ['curl-biceps-mancuernas', 'curl-polea-baja'],
          restSeconds: 60,
          note: '',
          sets: [
            { weight: 25, reps: 10, type: 'N' },
            { weight: 25, reps: 10, type: 'N' },
            { weight: 25, reps: 10, type: 'N' }
          ]
        },
        {
          exerciseId: 'curl-martillo',
          variants: ['curl-inclinado'],
          restSeconds: 60,
          note: '',
          sets: [
            { weight: 12, reps: 12, type: 'N' },
            { weight: 12, reps: 12, type: 'N' },
            { weight: 12, reps: 12, type: 'N' }
          ]
        }
      ]
    },
    {
      id: 'rt_pierna_hombro',
      name: 'Pierna y Hombro',
      description: 'Tren inferior + deltoides',
      exercises: [
        {
          exerciseId: 'sentadilla-barra',
          variants: ['sentadilla-hack', 'sentadilla-multipower'],
          restSeconds: 150,
          note: 'Profundidad paralela o mayor',
          sets: [
            { weight: 70, reps: 8, type: 'N' },
            { weight: 70, reps: 8, type: 'N' },
            { weight: 70, reps: 8, type: 'N' },
            { weight: 70, reps: 8, type: 'N' }
          ]
        },
        {
          exerciseId: 'prensa-piernas',
          variants: ['zancadas-bulgaras'],
          restSeconds: 120,
          note: 'Pies a anchura de hombros',
          sets: [
            { weight: 120, reps: 12, type: 'N' },
            { weight: 120, reps: 12, type: 'N' },
            { weight: 120, reps: 12, type: 'N' }
          ]
        },
        {
          exerciseId: 'curl-femoral-sentado',
          variants: ['curl-femoral-tumbado'],
          restSeconds: 75,
          note: '',
          sets: [
            { weight: 45, reps: 12, type: 'N' },
            { weight: 45, reps: 12, type: 'N' },
            { weight: 45, reps: 12, type: 'N' }
          ]
        },
        {
          exerciseId: 'press-hombro-mancuernas',
          variants: ['press-hombro-maquina', 'press-militar-barra'],
          restSeconds: 90,
          note: '',
          sets: [
            { weight: 16, reps: 10, type: 'N' },
            { weight: 16, reps: 10, type: 'N' },
            { weight: 16, reps: 10, type: 'N' }
          ]
        },
        {
          exerciseId: 'elevaciones-laterales',
          variants: ['elevaciones-laterales-polea'],
          restSeconds: 60,
          note: 'Subida controlada hasta altura de hombro',
          sets: [
            { weight: 8, reps: 15, type: 'N' },
            { weight: 8, reps: 15, type: 'N' },
            { weight: 8, reps: 15, type: 'N' }
          ]
        }
      ]
    }
  ];
}

export function createDefaultState() {
  return {
    version: 2,
    settings: {
      unit: 'kg',
      defaultRest: 90,
      soundEnabled: true,
      vibrateEnabled: true,
      wakeLockEnabled: true,
      barWeight: 20,
      activeTagId: DEFAULT_TAG_ID
    },
    tags: createStarterTags(),
    customExercises: [],
    exerciseNotes: {},
    exerciseMeta: {},
    routines: createStarterRoutines(),
    history: [],
    activeWorkout: null
  };
}

function normalizeState(parsed) {
  const defaults = createDefaultState();
  const tags = Array.isArray(parsed.tags) && parsed.tags.length ? parsed.tags : defaults.tags;
  const defTag = tags.find((t) => t.id === DEFAULT_TAG_ID);
  if (!defTag) {
    tags.unshift({ id: DEFAULT_TAG_ID, name: 'Gym habitual', color: '#0099ff' });
  } else if (defTag.color === '#f97316') {
    defTag.color = '#0099ff';
  }

  const routines = (Array.isArray(parsed.routines) ? parsed.routines : defaults.routines).map((rt) => ({
    ...rt,
    exercises: (rt.exercises || []).map((ex) => ({
      ...ex,
      variants: Array.isArray(ex.variants) ? ex.variants : []
    }))
  }));

  const history = (Array.isArray(parsed.history) ? parsed.history : []).map((w) => ({
    ...w,
    tagId: w.tagId || DEFAULT_TAG_ID
  }));

  const settings = { ...defaults.settings, ...(parsed.settings || {}) };
  if (!tags.some((t) => t.id === settings.activeTagId)) {
    settings.activeTagId = DEFAULT_TAG_ID;
  }

  let activeWorkout = parsed.activeWorkout || null;
  if (activeWorkout) {
    activeWorkout = {
      ...activeWorkout,
      tagId: activeWorkout.tagId || DEFAULT_TAG_ID,
      exercises: (activeWorkout.exercises || []).map((ex) => ({
        ...ex,
        primaryExerciseId: ex.primaryExerciseId || ex.exerciseId,
        variants: Array.isArray(ex.variants) ? ex.variants : []
      }))
    };
  }

  return {
    ...defaults,
    ...parsed,
    version: 2,
    settings,
    tags,
    customExercises: Array.isArray(parsed.customExercises) ? parsed.customExercises : [],
    exerciseNotes: parsed.exerciseNotes || {},
    exerciseMeta: parsed.exerciseMeta || {},
    routines,
    history,
    activeWorkout
  };
}

export function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const fresh = createDefaultState();
      saveState(fresh);
      return fresh;
    }
    return normalizeState(JSON.parse(raw));
  } catch (err) {
    console.error('Error loading state:', err);
    return createDefaultState();
  }
}

export function saveState(state) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (err) {
    console.error('Error saving state:', err);
  }
}

// ---------- Tags Helpers ----------
export function getTagById(state, tagId) {
  const id = tagId || DEFAULT_TAG_ID;
  return (
    state.tags.find((t) => t.id === id) ||
    state.tags.find((t) => t.id === DEFAULT_TAG_ID) || {
      id: DEFAULT_TAG_ID,
      name: 'Gym habitual',
      color: '#0099ff'
    }
  );
}

export function getActiveTag(state) {
  return getTagById(state, state.settings.activeTagId);
}

export function getExerciseNote(state, exerciseId, tagId = DEFAULT_TAG_ID) {
  const tid = tagId || DEFAULT_TAG_ID;
  if (tid !== DEFAULT_TAG_ID) {
    const tagSpecific = state.exerciseNotes[`${exerciseId}::${tid}`];
    if (tagSpecific !== undefined) return tagSpecific;
  }
  return state.exerciseNotes[exerciseId] || '';
}

export function setExerciseNote(state, exerciseId, note, tagId = DEFAULT_TAG_ID) {
  const tid = tagId || DEFAULT_TAG_ID;
  const key = tid === DEFAULT_TAG_ID ? exerciseId : `${exerciseId}::${tid}`;
  state.exerciseNotes[key] = note;
}

export function isExerciseUnilateral(state, exerciseId) {
  if (state.exerciseMeta && state.exerciseMeta[exerciseId]?.unilateral !== undefined) {
    return Boolean(state.exerciseMeta[exerciseId].unilateral);
  }
  const custom = state.customExercises.find((e) => e.id === exerciseId);
  return Boolean(custom?.unilateral);
}

export function setExerciseUnilateral(state, exerciseId, unilateral) {
  if (!state.exerciseMeta) state.exerciseMeta = {};
  state.exerciseMeta[exerciseId] = {
    ...(state.exerciseMeta[exerciseId] || {}),
    unilateral: Boolean(unilateral)
  };
  const custom = state.customExercises.find((e) => e.id === exerciseId);
  if (custom) custom.unilateral = Boolean(unilateral);
}

export function getEffectiveSetReps(setObj) {
  if (setObj && (setObj.repsL !== undefined || setObj.repsR !== undefined)) {
    const l = Number(setObj.repsL);
    const r = Number(setObj.repsR);
    const hasL = setObj.repsL !== '' && setObj.repsL !== undefined && Number.isFinite(l);
    const hasR = setObj.repsR !== '' && setObj.repsR !== undefined && Number.isFinite(r);
    if (hasL && hasR) return Math.round(((l + r) / 2) * 10) / 10;
    if (hasL) return l;
    if (hasR) return r;
  }
  return Number(setObj?.reps) || 0;
}

// ---------- Exercises Helpers ----------
export function getAllExercises(state) {
  return [...state.customExercises, ...DEFAULT_EXERCISES];
}

export function getExerciseById(state, id) {
  return (
    state.customExercises.find((e) => e.id === id) ||
    DEFAULT_EXERCISES.find((e) => e.id === id) || {
      id,
      name: id,
      muscle: 'Otros',
      equipment: ''
    }
  );
}

export function estimate1RM(weight, reps) {
  const w = Number(weight) || 0;
  const r = Number(reps) || 0;
  if (w <= 0 || r <= 0) return 0;
  if (r === 1) return w;
  return Math.round(w * (1 + r / 30) * 10) / 10;
}

function matchesTag(workout, tagId) {
  if (!tagId || tagId === 'all') return true;
  return (workout.tagId || DEFAULT_TAG_ID) === tagId;
}

/**
 * Returns the latest completed sets for an exercise strictly within the given tagId.
 * Keeping tag histories completely isolated prevents weights from another gym/bench
 * from mixing with your primary progression.
 */
export function getPreviousExerciseLog(state, exerciseId, tagId = DEFAULT_TAG_ID) {
  const targetTag = tagId || DEFAULT_TAG_ID;
  for (const workout of state.history) {
    if (!matchesTag(workout, targetTag)) continue;
    const found = workout.exercises.find((ex) => ex.exerciseId === exerciseId);
    if (found && found.sets.some((s) => s.completed)) {
      return {
        date: workout.finishedAt || workout.startedAt,
        note: found.note || '',
        sets: found.sets.filter((s) => s.completed)
      };
    }
  }
  return null;
}

export function getBest1RMForExercise(state, exerciseId, tagId = DEFAULT_TAG_ID) {
  const targetTag = tagId || DEFAULT_TAG_ID;
  let best = 0;
  for (const workout of state.history) {
    if (!matchesTag(workout, targetTag)) continue;
    for (const ex of workout.exercises) {
      if (ex.exerciseId !== exerciseId) continue;
      for (const s of ex.sets) {
        if (!s.completed || s.type === 'W') continue;
        const rm = estimate1RM(s.weight, getEffectiveSetReps(s));
        if (rm > best) best = rm;
      }
    }
  }
  return best;
}

export function getExerciseStats(state, exerciseId, tagId = DEFAULT_TAG_ID) {
  let maxWeight = 0;
  let best1RM = 0;
  let bestSetVolume = 0;
  let totalSets = 0;
  const timeline = [];

  const chronological = [...state.history].reverse();
  for (const workout of chronological) {
    if (!matchesTag(workout, tagId)) continue;
    const ex = workout.exercises.find((e) => e.exerciseId === exerciseId);
    if (!ex) continue;
    const completed = ex.sets.filter((s) => s.completed);
    if (!completed.length) continue;

    let sessionMaxW = 0;
    let sessionBest1RM = 0;
    let sessionVolume = 0;

    for (const s of completed) {
      const w = Number(s.weight) || 0;
      const r = getEffectiveSetReps(s);
      const rm = s.type === 'W' ? 0 : estimate1RM(w, r);
      const vol = Math.max(0, w) * r;

      totalSets += 1;
      sessionVolume += vol;
      if (w > sessionMaxW || sessionMaxW === 0) sessionMaxW = w;
      if (rm > sessionBest1RM) sessionBest1RM = rm;
      if (w > maxWeight || (maxWeight === 0 && totalSets === 1)) maxWeight = w;
      if (rm > best1RM) best1RM = rm;
      if (vol > bestSetVolume) bestSetVolume = vol;
    }

    timeline.push({
      date: workout.finishedAt || workout.startedAt,
      tagId: workout.tagId || DEFAULT_TAG_ID,
      maxWeight: sessionMaxW,
      best1RM: sessionBest1RM,
      volume: Math.round(sessionVolume)
    });
  }

  return { maxWeight, best1RM, bestSetVolume, totalSets, timeline };
}

export function getLastTrainedDateForRoutine(state, routineId) {
  const match = state.history.find((w) => w.routineId === routineId);
  return match ? (match.finishedAt || match.startedAt) : null;
}

export function getWorkoutsThisWeek(state) {
  const now = new Date();
  const day = (now.getDay() + 6) % 7;
  const monday = new Date(now);
  monday.setHours(0, 0, 0, 0);
  monday.setDate(now.getDate() - day);
  return state.history.filter((w) => new Date(w.finishedAt || w.startedAt) >= monday).length;
}
