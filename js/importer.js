import { DEFAULT_TAG_ID, uid, getAllExercises, setExerciseNote } from './storage.js';

/**
 * RFC-4180 compliant CSV parser with automatic delimiter detection (comma or semicolon)
 * and support for quoted fields, escaped quotes, and multiline notes.
 */
export function parseCSV(text) {
  const clean = text.replace(/^\uFEFF/, '');
  // Detect delimiter from first line outside quotes
  const firstLineEnd = clean.indexOf('\n');
  const headerLine = firstLineEnd === -1 ? clean : clean.slice(0, firstLineEnd);
  const commaCount = (headerLine.match(/,/g) || []).length;
  const semiCount = (headerLine.match(/;/g) || []).length;
  const delim = semiCount > commaCount ? ';' : ',';

  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    const next = clean[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delim) {
      row.push(field);
      field = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
      i++;
    } else if (ch === '\n' || ch === '\r') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  if (!rows.length) return [];
  const headers = rows[0].map((h) => h.trim());
  const records = [];

  for (let r = 1; r < rows.length; r++) {
    const vals = rows[r];
    if (!vals.length || vals.every((v) => !v.trim())) continue;
    const obj = {};
    for (let c = 0; c < headers.length; c++) {
      obj[headers[c]] = vals[c] !== undefined ? vals[c] : '';
    }
    records.push(obj);
  }

  return records;
}

function pickField(row, candidates) {
  for (const key of candidates) {
    if (row[key] !== undefined && row[key] !== '') return row[key];
  }
  // Case-insensitive / substring fallback
  const keys = Object.keys(row);
  for (const cand of candidates) {
    const low = cand.toLowerCase();
    const match = keys.find((k) => k.toLowerCase() === low);
    if (match && row[match] !== '') return row[match];
  }
  return '';
}

function parseDurationToMs(raw) {
  if (!raw) return 0;
  const s = String(raw).trim();
  if (/^\d+(\.\d+)?$/.test(s)) {
    return Math.round(parseFloat(s) * 1000);
  }
  // Handle Strong legacy strings like "1h 12m", "45m", "52m 10s"
  let totalSec = 0;
  const h = s.match(/(\d+)\s*h/i);
  const m = s.match(/(\d+)\s*m/i);
  const sec = s.match(/(\d+)\s*s/i);
  if (h) totalSec += parseInt(h[1], 10) * 3600;
  if (m) totalSec += parseInt(m[1], 10) * 60;
  if (sec) totalSec += parseInt(sec[1], 10);
  return totalSec * 1000;
}

function parseDateToISO(dateStr, tzStr = '') {
  if (!dateStr) return new Date().toISOString();
  const clean = dateStr.trim().replace(' ', 'T');
  // Extract offset like (+02:00) from "Europe/Madrid (+02:00) [device]"
  const offsetMatch = String(tzStr || '').match(/([+-]\d{2}:\d{2})/);
  const candidate = offsetMatch ? `${clean}${offsetMatch[1]}` : clean;
  const parsed = new Date(candidate);
  if (!Number.isNaN(parsed.getTime())) return parsed.toISOString();
  const fallback = new Date(dateStr);
  return Number.isNaN(fallback.getTime()) ? new Date().toISOString() : fallback.toISOString();
}

export function inferMuscleAndEquipment(exerciseName) {
  const n = exerciseName.toLowerCase();

  let equipment = '';
  if (n.includes('barbell') || n.includes('barra')) equipment = 'Barra';
  else if (n.includes('dumbbell') || n.includes('mancuerna')) equipment = 'Mancuernas';
  else if (n.includes('smith') || n.includes('multipower')) equipment = 'Multipower';
  else if (n.includes('cable') || n.includes('polea')) equipment = 'Polea';
  else if (n.includes('machine') || n.includes('máquina')) equipment = 'Máquina';
  else if (n.includes('assisted') || n.includes('asistid')) equipment = 'Asistida';
  else if (n.includes('pull up') || n.includes('chin up') || n.includes('dip') || n.includes('plank')) {
    equipment = 'Peso corporal';
  }

  let muscle = 'Cardio / Otros';
  if (n.includes('elliptical') || n.includes('treadmill') || n.includes('cinta') || n.includes('bike') || n.includes('run')) {
    muscle = 'Cardio / Otros';
  } else if (n.includes('tricep') || n.includes('pushdown') || n.includes('skullcrusher') || n.includes('francés')) {
    muscle = 'Tríceps';
  } else if (n.includes('leg curl') || n.includes('femoral') || n.includes('squat') || n.includes('leg press') ||
    n.includes('leg extension') || n.includes('calf') || n.includes('gemelo') || n.includes('hip ') ||
    n.includes('glute') || n.includes('lunge') || n.includes('zancada') || n.includes('kickback') ||
    n.includes('pull through') || n.includes('sentadilla') || n.includes('adductor') || n.includes('abductor')) {
    muscle = 'Piernas';
  } else if (n.includes('curl') || n.includes('bicep') || n.includes('bícep')) {
    muscle = 'Bíceps';
  } else if (n.includes('reverse fly') || n.includes('lateral raise') || n.includes('front raise') ||
    n.includes('shoulder') || n.includes('military') || n.includes('overhead press') || n.includes('hombro') ||
    n.includes('elevaciones laterales')) {
    muscle = 'Hombros';
  } else if (n.includes('bench') || n.includes('chest') || n.includes('pec deck') || n.includes('crossover') ||
    n.includes('fly') || n.includes('pecho') || n.includes('apertura')) {
    muscle = 'Pecho';
  } else if (n.includes('pull up') || n.includes('chin up') || n.includes('pulldown') || n.includes('row') ||
    n.includes('deadlift') || n.includes('face pull') || n.includes('espalda') || n.includes('remo') ||
    n.includes('dominada') || n.includes('jalón') || n.includes('peso muerto')) {
    muscle = 'Espalda';
  } else if (n.includes('crunch') || n.includes('plank') || n.includes('plancha') || n.includes('ab wheel') ||
    n.includes('knee raise') || n.includes('abdominal') || n.includes('core')) {
    muscle = 'Core';
  }

  return { muscle, equipment };
}

function slugifyExerciseId(name) {
  const base = name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return `imp_${base || uid('ex')}`;
}

function mapSetType(rawSet) {
  const s = String(rawSet || '').trim().toUpperCase();
  if (s === 'W' || s === 'WARMUP') return 'W';
  if (s === 'D' || s === 'DROP' || s === 'DROPSET') return 'D';
  if (s === 'F' || s === 'FAILURE') return 'F';
  return 'N';
}

/**
 * Parses a Strong / Hevy CSV file and returns structured preview data
 * without mutating app state yet.
 */
export function parseStrongCSV(csvText, state) {
  const rows = parseCSV(csvText);
  if (!rows.length) {
    throw new Error('El archivo CSV está vacío o no tiene filas válidas.');
  }

  const sample = rows[0];
  const hasDate = Boolean(pickField(sample, ['Date', 'start_time']));
  const hasExercise = Boolean(pickField(sample, ['Exercise', 'Exercise Name', 'exercise_title']));
  if (!hasDate || !hasExercise) {
    throw new Error('No parece un CSV de Strong/Hevy (faltan columnas Date o Exercise).');
  }

  // Index existing exercises by lowercase name so we reuse IDs when exact match exists
  const existingByName = new Map();
  for (const ex of getAllExercises(state)) {
    existingByName.set(ex.name.trim().toLowerCase(), ex.id);
  }

  const newExercisesMap = new Map(); // id -> exercise object
  const workoutMap = new Map(); // key -> workout builder
  let totalSets = 0;

  for (const row of rows) {
    const rawDate = pickField(row, ['Date', 'start_time']);
    const rawExercise = pickField(row, ['Exercise', 'Exercise Name', 'exercise_title']).trim();
    const rawSet = pickField(row, ['Set', 'Set Order', 'set_index']).trim();
    if (!rawDate || !rawExercise) continue;
    // Skip Strong non-set marker rows like "Rest Timer" or "Note"
    if (/rest/i.test(rawSet) || /note/i.test(rawSet)) continue;

    const rawWorkout = (pickField(row, ['Workout', 'Workout Name', 'title']) || 'Entrenamiento').trim();
    const rawTz = pickField(row, ['Timezone']);
    const rawDur = pickField(row, ['Workout Duration (s)', 'Duration']);
    const rawWeight = pickField(row, ['Weight (kg)', 'Weight', 'Weight (lbs)', 'weight_kg', 'weight_lbs']);
    const rawReps = pickField(row, ['Reps', 'reps']);
    const rawSetDur = pickField(row, ['Duration (s)', 'Seconds', 'duration_seconds']);
    const rawRest = pickField(row, ['Rest Timer (s)', 'Rest']);
    const rawWkNote = pickField(row, ['Workout Notes', 'description']).trim();
    const rawExNote = pickField(row, ['Exercise Notes', 'Notes', 'exercise_notes']).trim();

    // Resolve exercise ID
    const normExName = rawExercise.toLowerCase();
    let exerciseId = existingByName.get(normExName);
    if (!exerciseId) {
      exerciseId = slugifyExerciseId(rawExercise);
      existingByName.set(normExName, exerciseId);
      const { muscle, equipment } = inferMuscleAndEquipment(rawExercise);
      newExercisesMap.set(exerciseId, {
        id: exerciseId,
        name: rawExercise,
        muscle,
        equipment,
        custom: true
      });
    }

    const wkKey = `${rawDate}__${rawWorkout}`;
    if (!workoutMap.has(wkKey)) {
      const startedISO = parseDateToISO(rawDate, rawTz);
      const durationMs = parseDurationToMs(rawDur);
      const finishedISO = new Date(new Date(startedISO).getTime() + durationMs).toISOString();
      const cleanedWkNote = rawWkNote && rawWkNote.toLowerCase() !== rawWorkout.toLowerCase() ? rawWkNote : '';
      workoutMap.set(wkKey, {
        key: wkKey,
        name: rawWorkout,
        startedAt: startedISO,
        finishedAt: finishedISO,
        durationMs,
        note: cleanedWkNote,
        exercisesOrder: [],
        exercisesById: new Map()
      });
    }

    const wk = workoutMap.get(wkKey);
    if (!wk.exercisesById.has(exerciseId)) {
      const exEntry = {
        exerciseId,
        primaryExerciseId: exerciseId,
        restSeconds: parseInt(rawRest, 10) || state.settings.defaultRest || 90,
        note: rawExNote,
        sets: []
      };
      wk.exercisesById.set(exerciseId, exEntry);
      wk.exercisesOrder.push(exEntry);
    }

    const exObj = wk.exercisesById.get(exerciseId);
    if (rawExNote && !exObj.note) exObj.note = rawExNote;
    const parsedRest = parseInt(rawRest, 10);
    if (parsedRest > 0) exObj.restSeconds = parsedRest;

    const weightVal = rawWeight !== '' ? parseFloat(String(rawWeight).replace(',', '.')) : 0;
    const repsVal = rawReps !== ''
      ? parseFloat(String(rawReps).replace(',', '.'))
      : (rawSetDur !== '' ? parseFloat(String(rawSetDur).replace(',', '.')) : 0);

    exObj.sets.push({
      type: mapSetType(rawSet),
      weight: Number.isFinite(weightVal) ? weightVal : 0,
      reps: Number.isFinite(repsVal) ? repsVal : 0,
      completed: true
    });
    totalSets += 1;
  }

  // Finalize workouts sorted newest first
  const workouts = Array.from(workoutMap.values())
    .map((wk) => {
      let volume = 0;
      let completedSets = 0;
      for (const ex of wk.exercisesOrder) {
        for (const s of ex.sets) {
          completedSets += 1;
          volume += Math.max(0, Number(s.weight) || 0) * (Number(s.reps) || 0);
        }
      }
      return {
        id: uid('wk'),
        routineId: null,
        tagId: DEFAULT_TAG_ID,
        name: wk.name,
        startedAt: wk.startedAt,
        finishedAt: wk.finishedAt,
        durationMs: wk.durationMs,
        volume: Math.round(volume),
        completedSets,
        prCount: 0,
        note: wk.note,
        exercises: wk.exercisesOrder
      };
    })
    .sort((a, b) => new Date(b.startedAt) - new Date(a.startedAt));

  // Build routine candidates grouped by workout name (latest session first)
  const routineStats = new Map();
  for (const w of workouts) {
    const existing = routineStats.get(w.name);
    if (!existing) {
      routineStats.set(w.name, {
        name: w.name,
        count: 1,
        lastDate: w.startedAt,
        latestWorkout: w
      });
    } else {
      existing.count += 1;
    }
  }

  const latestTs = workouts.length ? new Date(workouts[0].startedAt).getTime() : Date.now();
  const recentWindowMs = 120 * 86400000; // 120 days from latest workout

  const routineCandidates = Array.from(routineStats.values())
    .sort((a, b) => new Date(b.lastDate) - new Date(a.lastDate))
    .map((rc) => ({
      ...rc,
      recommended: latestTs - new Date(rc.lastDate).getTime() <= recentWindowMs
    }));

  const dateMin = workouts.length ? workouts[workouts.length - 1].startedAt : null;
  const dateMax = workouts.length ? workouts[0].startedAt : null;

  return {
    workouts,
    newExercises: Array.from(newExercisesMap.values()),
    routineCandidates,
    totalSets,
    dateMin,
    dateMax
  };
}

/**
 * Applies a parsed Strong import into app state with deduplication,
 * target tag assignment, and selected routine template creation.
 */
export function applyStrongImport(state, parsed, options) {
  const {
    targetTagId = DEFAULT_TAG_ID,
    selectedRoutineNames = [],
    replaceStarterRoutines = false,
    skipDuplicates = true
  } = options;

  // 1. Add missing custom exercises
  const existingExIds = new Set(getAllExercises(state).map((e) => e.id));
  let addedExercises = 0;
  for (const ex of parsed.newExercises) {
    if (!existingExIds.has(ex.id)) {
      state.customExercises.push(ex);
      existingExIds.add(ex.id);
      addedExercises += 1;
    }
  }

  // 2. Optionally remove untouched default starter routines
  if (replaceStarterRoutines) {
    const starterIds = new Set(['rt_pecho_triceps', 'rt_espalda_biceps', 'rt_pierna_hombro']);
    state.routines = state.routines.filter((r) => !starterIds.has(r.id));
  }

  // 3. Create or match selected routines from latest workouts
  const routineIdByName = new Map();
  for (const r of state.routines) {
    routineIdByName.set(r.name.trim().toLowerCase(), r.id);
  }

  const selectedSet = new Set(selectedRoutineNames);
  let createdRoutines = 0;

  for (const cand of parsed.routineCandidates) {
    if (!selectedSet.has(cand.name)) continue;
    const key = cand.name.trim().toLowerCase();
    if (routineIdByName.has(key)) continue;

    const latest = cand.latestWorkout;
    const newRoutineId = uid('rt');
    const routineObj = {
      id: newRoutineId,
      name: cand.name,
      description: `Importada de Strong (${cand.count} sesiones)`,
      exercises: latest.exercises.map((ex) => ({
        exerciseId: ex.exerciseId,
        variants: [],
        restSeconds: ex.restSeconds || state.settings.defaultRest || 90,
        note: ex.note || '',
        sets: ex.sets.map((s) => ({
          type: s.type || 'N',
          weight: s.weight,
          reps: s.reps
        }))
      }))
    };

    state.routines.push(routineObj);
    routineIdByName.set(key, newRoutineId);
    createdRoutines += 1;
  }

  // 4. Merge workout history with deduplication
  const existingKeys = new Set(
    state.history.map((w) => `${new Date(w.startedAt).toISOString().slice(0, 19)}__${w.name.trim().toLowerCase()}`)
  );

  let importedWorkouts = 0;
  let skippedWorkouts = 0;

  // Iterate chronological (oldest -> newest) so latest exercise notes win
  const chronological = [...parsed.workouts].reverse();
  for (const w of chronological) {
    const dedupKey = `${new Date(w.startedAt).toISOString().slice(0, 19)}__${w.name.trim().toLowerCase()}`;
    if (skipDuplicates && existingKeys.has(dedupKey)) {
      skippedWorkouts += 1;
      continue;
    }

    const linkedRoutineId = routineIdByName.get(w.name.trim().toLowerCase()) || null;
    const entry = {
      ...w,
      tagId: targetTagId,
      routineId: linkedRoutineId
    };

    state.history.push(entry);
    existingKeys.add(dedupKey);
    importedWorkouts += 1;

    // Persist latest exercise notes for this tag
    for (const ex of entry.exercises) {
      if (ex.note && ex.note.trim()) {
        setExerciseNote(state, ex.exerciseId, ex.note.trim(), targetTagId);
      }
    }
  }

  // Sort history newest first
  state.history.sort((a, b) => new Date(b.startedAt) - new Date(a.startedAt));

  return {
    importedWorkouts,
    skippedWorkouts,
    createdRoutines,
    addedExercises
  };
}
