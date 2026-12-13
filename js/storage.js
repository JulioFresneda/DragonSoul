import { DEFAULT_EXERCISES } from './exercises.js';

const STORAGE_KEY = 'dragongym_state_v1';

export function uid(prefix = 'id') {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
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
    version: 1,
    settings: {
      unit: 'kg',
      defaultRest: 90,
      soundEnabled: true,
      vibrateEnabled: true,
      wakeLockEnabled: true,
      barWeight: 20
    },
    customExercises: [],
    exerciseNotes: {},
    routines: createStarterRoutines(),
    history: [],
    activeWorkout: null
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
    const parsed = JSON.parse(raw);
    const defaults = createDefaultState();
    return {
      ...defaults,
      ...parsed,
      settings: { ...defaults.settings, ...(parsed.settings || {}) },
      customExercises: Array.isArray(parsed.customExercises) ? parsed.customExercises : [],
      exerciseNotes: parsed.exerciseNotes || {},
      routines: Array.isArray(parsed.routines) ? parsed.routines : defaults.routines,
      history: Array.isArray(parsed.history) ? parsed.history : [],
      activeWorkout: parsed.activeWorkout || null
    };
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

export function getPreviousExerciseLog(state, exerciseId) {
  for (const workout of state.history) {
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

export function getBest1RMForExercise(state, exerciseId) {
  let best = 0;
  for (const workout of state.history) {
    for (const ex of workout.exercises) {
      if (ex.exerciseId !== exerciseId) continue;
      for (const s of ex.sets) {
        if (!s.completed) continue;
        const rm = estimate1RM(s.weight, s.reps);
        if (rm > best) best = rm;
      }
    }
  }
  return best;
}

export function getExerciseStats(state, exerciseId) {
  let maxWeight = 0;
  let best1RM = 0;
  let bestSetVolume = 0;
  let totalSets = 0;
  const timeline = [];

  const chronological = [...state.history].reverse();
  for (const workout of chronological) {
    const ex = workout.exercises.find((e) => e.exerciseId === exerciseId);
    if (!ex) continue;
    const completed = ex.sets.filter((s) => s.completed);
    if (!completed.length) continue;

    let sessionMaxW = 0;
    let sessionBest1RM = 0;
    let sessionVolume = 0;

    for (const s of completed) {
      const w = Number(s.weight) || 0;
      const r = Number(s.reps) || 0;
      const rm = estimate1RM(w, r);
      const vol = w * r;

      totalSets += 1;
      sessionVolume += vol;
      if (w > sessionMaxW) sessionMaxW = w;
      if (rm > sessionBest1RM) sessionBest1RM = rm;
      if (w > maxWeight) maxWeight = w;
      if (rm > best1RM) best1RM = rm;
      if (vol > bestSetVolume) bestSetVolume = vol;
    }

    timeline.push({
      date: workout.finishedAt || workout.startedAt,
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
  const day = (now.getDay() + 6) % 7; // Monday = 0
  const monday = new Date(now);
  monday.setHours(0, 0, 0, 0);
  monday.setDate(now.getDate() - day);
  return state.history.filter((w) => new Date(w.finishedAt || w.startedAt) >= monday).length;
}
