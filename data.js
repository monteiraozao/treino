// =====================================================================
// Plano inicial. Só é usado na primeira vez que a app abre (ou ao
// "Repor plano original"). Depois disso, o plano vive no localStorage
// e edita-se no separador "Plano".
//
// Cada exercício ("slot") tem:
//   variants: lista de alternativas para o mesmo músculo. A 1.ª é a atual.
//             Se fixed = true, usa sempre a 1.ª.
//   sets:     número de séries
//   repMin / repMax: intervalo de repetições para a progressão
// =====================================================================

// Pequena ajuda para escrever o plano de forma compacta.
// reps = o máximo do intervalo; o mínimo fica 2 abaixo (3 abaixo se reps ≥ 15).
function ex(id, variants, sets, reps, fixed = false) {
  const repMin = reps >= 15 ? reps - 3 : reps - 2;
  return { id, variants, sets, repMin, repMax: reps, fixed };
}

// Índices dos dias seguem o JavaScript: 0 = Domingo, 1 = Segunda, ..., 6 = Sábado
const DEFAULT_PLAN = {
  days: [
    { name: '', exercises: [] }, // Domingo: descanso
    {
      name: 'Upper',
      exercises: [
        ex('seg-1', ['Seated Shoulder Press', 'Dumbbell Seated Shoulder Press'], 3, 10),
        ex('seg-2', ['Pull-up'], 3, 10, true),
        ex('seg-3', ['Lever Pec Deck Fly', 'Cable Crossover'], 3, 12),
        ex('seg-4', ['Lever Seated Row', 'Cable Seated Row'], 3, 12),
        ex('seg-5', ['Chest Dip'], 3, 10, true),
        ex('seg-6', ['Dumbbell Incline Biceps Curl', 'Cable Curl'], 3, 12),
      ],
    },
    {
      name: 'Lower',
      exercises: [
        ex('ter-1', ['Barbell Stiff Legged Deadlift'], 3, 10, true),
        ex('ter-2', ['Lever Leg Extension', 'Lever Leg Press'], 3, 12),
        ex('ter-3', ['Lever Seated Hip Abduction', 'Cable Hip Abduction'], 3, 15),
        ex('ter-4', ['Plate Hyperextension', 'Cable Pull Through'], 3, 15),
        ex('ter-5', ['Cable Standing Crunch', 'Cable Kneeling Crunch'], 3, 15),
        ex('ter-6', ['Cable Twist', 'Pallof Press'], 2, 10),
      ],
    },
    {
      name: 'Push',
      exercises: [
        ex('qua-1', ['Incline Bench Press'], 3, 8, true),
        ex('qua-2', ['Cable Standing Fly', 'Low-to-High Cable Fly'], 3, 12),
        ex('qua-3', ['Lateral Raise', 'Cable Lateral Raise'], 3, 15),
        ex('qua-4', ['Triceps Pushdown', 'Rope Triceps Pushdown'], 3, 12),
        ex('qua-5', ['Lying Triceps Extension', 'Overhead Cable Triceps Extension'], 3, 12),
      ],
    },
    {
      name: 'Pull',
      exercises: [
        ex('qui-1', ['Cable Wide-Grip Lat Pulldown'], 3, 10, true),
        ex('qui-2', ['Lever Seated Row', 'Cable Seated Row'], 3, 10),
        ex('qui-3', ['Straight Back Seated Row', 'Chest Supported T-Bar Row'], 3, 12),
        ex('qui-4', ['Cable Seated Rear Delt Fly with Chest Support', 'Face Pull'], 3, 15),
        ex('qui-5', ['Preacher Curl', 'Lever Preacher Curl'], 3, 12),
        ex('qui-6', ['Hammer Curl', 'Cable Rope Hammer Curl'], 3, 12),
      ],
    },
    {
      name: 'Legs',
      exercises: [
        ex('sex-1', ['Full Squat'], 3, 10, true),
        ex('sex-2', ['Lever Lying Leg Curl', 'Lever Seated Leg Curl'], 3, 10),
        ex('sex-3', ['Lever Seated Hip Adduction', 'Cable Hip Adduction'], 3, 12),
        ex('sex-4', ['Lever Standing Calf Raise', 'Lever Seated Calf Raise'], 3, 12),
        ex('sex-5', ['Cable Standing Crunch', 'Cable Kneeling Crunch'], 3, 12),
        ex('sex-6', ['Cable Twist', 'Pallof Press'], 2, 10),
      ],
    },
    { name: '', exercises: [] }, // Sábado: descanso
  ],
};
