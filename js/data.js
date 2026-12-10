// Catalogue d'exercices de calisthénie.
// type "reps" = on compte les répétitions, "hold" = on mesure un temps de maintien (secondes).
export const MUSCLES = [
  { id: 'pecs', label: 'Pectoraux' },
  { id: 'dos', label: 'Dos' },
  { id: 'epaules', label: 'Épaules' },
  { id: 'biceps', label: 'Biceps' },
  { id: 'triceps', label: 'Triceps' },
  { id: 'abdos', label: 'Abdos / gainage' },
  { id: 'jambes', label: 'Jambes' },
  { id: 'avant-bras', label: 'Avant-bras / grip' },
];

export const EXERCISES = [
  { id: 'pullup', name: 'Tractions', type: 'reps', muscles: ['dos', 'biceps'] },
  { id: 'chinup', name: 'Tractions supination', type: 'reps', muscles: ['biceps', 'dos'] },
  { id: 'aus-row', name: 'Rowing australien', type: 'reps', muscles: ['dos', 'biceps'] },
  { id: 'muscleup', name: 'Muscle-up', type: 'reps', muscles: ['dos', 'triceps', 'pecs'] },
  { id: 'pushup', name: 'Pompes', type: 'reps', muscles: ['pecs', 'triceps', 'epaules'] },
  { id: 'archer-pushup', name: 'Pompes archer', type: 'reps', muscles: ['pecs', 'triceps'] },
  { id: 'pike-pushup', name: 'Pompes piquées', type: 'reps', muscles: ['epaules', 'triceps'] },
  { id: 'hspu', name: 'Pompes en équilibre', type: 'reps', muscles: ['epaules', 'triceps'] },
  { id: 'dips', name: 'Dips', type: 'reps', muscles: ['triceps', 'pecs'] },
  { id: 'squat', name: 'Squats', type: 'reps', muscles: ['jambes'] },
  { id: 'pistol', name: 'Pistol squat', type: 'reps', muscles: ['jambes'] },
  { id: 'lunge', name: 'Fentes', type: 'reps', muscles: ['jambes'] },
  { id: 'leg-raise', name: 'Relevés de jambes suspendu', type: 'reps', muscles: ['abdos'] },
  { id: 'dragon-flag', name: 'Dragon flag', type: 'reps', muscles: ['abdos'] },
  { id: 'burpee', name: 'Burpees', type: 'reps', muscles: ['jambes', 'pecs'] },
  { id: 'plank', name: 'Planche (gainage)', type: 'hold', muscles: ['abdos'] },
  { id: 'lsit', name: 'L-sit', type: 'hold', muscles: ['abdos', 'triceps'] },
  { id: 'handstand', name: 'Équilibre (handstand)', type: 'hold', muscles: ['epaules'] },
  { id: 'front-lever', name: 'Front lever', type: 'hold', muscles: ['dos', 'abdos'] },
  { id: 'back-lever', name: 'Back lever', type: 'hold', muscles: ['dos', 'epaules'] },
  { id: 'planche', name: 'Planche (straddle / tuck)', type: 'hold', muscles: ['epaules', 'pecs'] },
  { id: 'dead-hang', name: 'Suspension (dead hang)', type: 'hold', muscles: ['avant-bras', 'dos'] },
];

export const SINCE_OPTIONS = [
  { id: 'new', label: 'Je débute' },
  { id: '6m', label: 'Moins de 6 mois' },
  { id: '1y', label: '6 mois à 1 an' },
  { id: '2y', label: '1 à 2 ans' },
  { id: '3y+', label: 'Plus de 2 ans' },
];

export const GOALS = [
  { id: 'force', label: 'Gagner en force' },
  { id: 'skills', label: 'Débloquer des figures' },
  { id: 'muscle', label: 'Prendre du muscle' },
  { id: 'endurance', label: 'Endurance' },
  { id: 'shape', label: 'Garder la forme' },
  { id: 'weight', label: 'Perdre du poids' },
];

export const exById = (id) =>
  EXERCISES.find((e) => e.id === id) || { id, name: id, type: id === 'custom-hold' ? 'hold' : 'reps', muscles: [] };
export const labelOf = (list, id) => (list.find((x) => x.id === id) || {}).label || id;
