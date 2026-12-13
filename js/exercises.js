export const MUSCLE_GROUPS = [
  'Pecho',
  'Espalda',
  'Piernas',
  'Hombros',
  'Bíceps',
  'Tríceps',
  'Core',
  'Cardio / Otros'
];

export const DEFAULT_EXERCISES = [
  // Pecho
  { id: 'press-banca-barra', name: 'Press de banca con barra', muscle: 'Pecho', equipment: 'Barra' },
  { id: 'press-banca-mancuernas', name: 'Press de banca con mancuernas', muscle: 'Pecho', equipment: 'Mancuernas' },
  { id: 'press-inclinado-mancuernas', name: 'Press inclinado con mancuernas', muscle: 'Pecho', equipment: 'Mancuernas' },
  { id: 'press-inclinado-barra', name: 'Press inclinado con barra', muscle: 'Pecho', equipment: 'Barra' },
  { id: 'press-pecho-maquina', name: 'Press de pecho en máquina', muscle: 'Pecho', equipment: 'Máquina' },
  { id: 'aperturas-polea', name: 'Cruces / Aperturas en polea', muscle: 'Pecho', equipment: 'Polea' },
  { id: 'aperturas-maquina', name: 'Peck Deck (Contractor)', muscle: 'Pecho', equipment: 'Máquina' },
  { id: 'aperturas-mancuernas', name: 'Aperturas con mancuernas', muscle: 'Pecho', equipment: 'Mancuernas' },
  { id: 'fondos-pecho', name: 'Fondos en paralelas (pecho)', muscle: 'Pecho', equipment: 'Peso corporal' },
  { id: 'flexiones', name: 'Flexiones', muscle: 'Pecho', equipment: 'Peso corporal' },

  // Espalda
  { id: 'dominadas', name: 'Dominadas', muscle: 'Espalda', equipment: 'Peso corporal' },
  { id: 'jalon-pecho', name: 'Jalón al pecho', muscle: 'Espalda', equipment: 'Polea' },
  { id: 'jalon-agarre-cerrado', name: 'Jalón agarre estrecho / neutro', muscle: 'Espalda', equipment: 'Polea' },
  { id: 'remo-barra', name: 'Remo con barra', muscle: 'Espalda', equipment: 'Barra' },
  { id: 'remo-gironda', name: 'Remo en polea baja (Gironda)', muscle: 'Espalda', equipment: 'Polea' },
  { id: 'remo-mancuerna', name: 'Remo con mancuerna a una mano', muscle: 'Espalda', equipment: 'Mancuernas' },
  { id: 'remo-maquina', name: 'Remo en máquina / pecho apoyado', muscle: 'Espalda', equipment: 'Máquina' },
  { id: 'remo-t', name: 'Remo en barra T', muscle: 'Espalda', equipment: 'Máquina' },
  { id: 'pullover-polea', name: 'Pull-over en polea alta', muscle: 'Espalda', equipment: 'Polea' },
  { id: 'peso-muerto', name: 'Peso muerto convencional', muscle: 'Espalda', equipment: 'Barra' },
  { id: 'face-pull', name: 'Face Pull en polea', muscle: 'Espalda', equipment: 'Polea' },
  { id: 'encogimientos', name: 'Encogimientos de trapecio', muscle: 'Espalda', equipment: 'Mancuernas' },

  // Piernas
  { id: 'sentadilla-barra', name: 'Sentadilla libre con barra', muscle: 'Piernas', equipment: 'Barra' },
  { id: 'sentadilla-hack', name: 'Sentadilla Hack', muscle: 'Piernas', equipment: 'Máquina' },
  { id: 'sentadilla-multipower', name: 'Sentadilla en Multipower', muscle: 'Piernas', equipment: 'Máquina' },
  { id: 'prensa-piernas', name: 'Prensa de piernas', muscle: 'Piernas', equipment: 'Máquina' },
  { id: 'zancadas-bulgaras', name: 'Sentadilla búlgara', muscle: 'Piernas', equipment: 'Mancuernas' },
  { id: 'zancadas', name: 'Zancadas caminando', muscle: 'Piernas', equipment: 'Mancuernas' },
  { id: 'extension-cuadriceps', name: 'Extensión de cuádriceps', muscle: 'Piernas', equipment: 'Máquina' },
  { id: 'curl-femoral-tumbado', name: 'Curl femoral tumbado', muscle: 'Piernas', equipment: 'Máquina' },
  { id: 'curl-femoral-sentado', name: 'Curl femoral sentado', muscle: 'Piernas', equipment: 'Máquina' },
  { id: 'peso-muerto-rumano', name: 'Peso muerto rumano (RDL)', muscle: 'Piernas', equipment: 'Barra' },
  { id: 'hip-thrust', name: 'Hip Thrust', muscle: 'Piernas', equipment: 'Barra' },
  { id: 'aductores-maquina', name: 'Aductores en máquina', muscle: 'Piernas', equipment: 'Máquina' },
  { id: 'gemelos-pie', name: 'Elevación de gemelos de pie', muscle: 'Piernas', equipment: 'Máquina' },
  { id: 'gemelos-sentado', name: 'Elevación de gemelos sentado', muscle: 'Piernas', equipment: 'Máquina' },

  // Hombros
  { id: 'press-militar-barra', name: 'Press militar con barra', muscle: 'Hombros', equipment: 'Barra' },
  { id: 'press-hombro-mancuernas', name: 'Press de hombro con mancuernas', muscle: 'Hombros', equipment: 'Mancuernas' },
  { id: 'press-hombro-maquina', name: 'Press de hombro en máquina', muscle: 'Hombros', equipment: 'Máquina' },
  { id: 'elevaciones-laterales', name: 'Elevaciones laterales con mancuernas', muscle: 'Hombros', equipment: 'Mancuernas' },
  { id: 'elevaciones-laterales-polea', name: 'Elevaciones laterales en polea', muscle: 'Hombros', equipment: 'Polea' },
  { id: 'pajaros-posterior', name: 'Pájaros / Deltoides posterior', muscle: 'Hombros', equipment: 'Mancuernas' },
  { id: 'peck-deck-inverso', name: 'Aperturas inversas en máquina', muscle: 'Hombros', equipment: 'Máquina' },
  { id: 'elevaciones-frontales', name: 'Elevaciones frontales', muscle: 'Hombros', equipment: 'Mancuernas' },

  // Bíceps
  { id: 'curl-biceps-barra', name: 'Curl de bíceps con barra Z', muscle: 'Bíceps', equipment: 'Barra' },
  { id: 'curl-biceps-mancuernas', name: 'Curl alterno con mancuernas', muscle: 'Bíceps', equipment: 'Mancuernas' },
  { id: 'curl-martillo', name: 'Curl martillo', muscle: 'Bíceps', equipment: 'Mancuernas' },
  { id: 'curl-inclinado', name: 'Curl en banco inclinado', muscle: 'Bíceps', equipment: 'Mancuernas' },
  { id: 'curl-predicador', name: 'Curl en banco Scott (Predicador)', muscle: 'Bíceps', equipment: 'Máquina' },
  { id: 'curl-polea-baja', name: 'Curl de bíceps en polea baja', muscle: 'Bíceps', equipment: 'Polea' },
  { id: 'curl-concentrado', name: 'Curl concentrado', muscle: 'Bíceps', equipment: 'Mancuernas' },

  // Tríceps
  { id: 'extension-triceps-cuerda', name: 'Extensión de tríceps en polea (cuerda)', muscle: 'Tríceps', equipment: 'Polea' },
  { id: 'extension-triceps-barra', name: 'Extensión de tríceps en polea (barra)', muscle: 'Tríceps', equipment: 'Polea' },
  { id: 'press-frances', name: 'Press francés con barra Z', muscle: 'Tríceps', equipment: 'Barra' },
  { id: 'extension-trasnuca-polea', name: 'Extensión de tríceps por encima de la cabeza', muscle: 'Tríceps', equipment: 'Polea' },
  { id: 'extension-katana', name: 'Extensión unilateral en polea', muscle: 'Tríceps', equipment: 'Polea' },
  { id: 'fondos-triceps', name: 'Fondos para tríceps', muscle: 'Tríceps', equipment: 'Peso corporal' },
  { id: 'press-cerrado', name: 'Press banca agarre cerrado', muscle: 'Tríceps', equipment: 'Barra' },

  // Core
  { id: 'crunch-polea', name: 'Crunch abdominal en polea', muscle: 'Core', equipment: 'Polea' },
  { id: 'elevacion-piernas', name: 'Elevación de piernas colgado', muscle: 'Core', equipment: 'Peso corporal' },
  { id: 'plancha', name: 'Plancha abdominal (segundos)', muscle: 'Core', equipment: 'Peso corporal' },
  { id: 'rueda-abdominal', name: 'Rueda abdominal (Ab Wheel)', muscle: 'Core', equipment: 'Otros' },
  { id: 'russian-twist', name: 'Giros rusos (Russian Twist)', muscle: 'Core', equipment: 'Peso corporal' },

  // Cardio / Otros
  { id: 'cinta-inclinada', name: 'Cinta inclinada (minutos)', muscle: 'Cardio / Otros', equipment: 'Cardio' },
  { id: 'bici-estatica', name: 'Bicicleta estática (minutos)', muscle: 'Cardio / Otros', equipment: 'Cardio' },
  { id: 'remo-ergometro', name: 'Remo ergómetro (minutos)', muscle: 'Cardio / Otros', equipment: 'Cardio' }
];
