// =====================================================================
// Aquecimento de mobilidade e alongamentos.
// Só exercícios conhecidos, sem pesos e sem material especial
// (no máximo um elástico ou a barra de elevações).
// A app escolhe 4 de cada lista para cada dia e muda-os com o plano
// (de 4 em 4 semanas).
// =====================================================================

// Aquecimento (~5 min). type: upper | lower | pull
const MOBILITY = [
  // Parte de cima (Upper, Push)
  { name: 'Círculos de braços', dose: '10 para a frente + 10 para trás', desc: 'Braços esticados, círculos pequenos que vão crescendo.', type: ['upper', 'pull'] },
  { name: 'Band pull-aparts', dose: '15 reps', desc: 'Elástico à frente do peito, afasta as mãos juntando as omoplatas.', type: ['upper', 'pull'] },
  { name: 'Rotações torácicas', dose: '8 por lado', desc: 'De quatro apoios, mão na nuca, roda o cotovelo para o teto.', type: ['upper', 'pull'] },
  { name: 'Flexões escapulares', dose: '10 reps', desc: 'Em prancha alta, braços esticados, afasta e junta as omoplatas.', type: ['upper'] },
  { name: 'Deslocamentos de ombro com elástico', dose: '10 reps', desc: 'Elástico largo, passa os braços esticados por cima da cabeça e volta.', type: ['upper'] },
  { name: 'Wall slides', dose: '10 reps', desc: 'Costas e braços na parede, desliza os braços para cima e para baixo.', type: ['upper', 'pull'] },
  { name: 'Balanços cruzados de braços', dose: '15 reps', desc: 'Abre os braços e cruza-os à frente do peito, alternando o de cima.', type: ['upper'] },
  // Costas (Pull)
  { name: 'Cat-cow', dose: '10 reps', desc: 'De quatro apoios, arredonda e arqueia as costas devagar.', type: ['pull'] },
  { name: 'Dead hang leve', dose: '20–30 s', desc: 'Pendura-te na barra com os pés a tocar no chão se precisares.', type: ['pull'] },
  { name: 'Elevações escapulares', dose: '8 reps', desc: 'Pendurado na barra, braços esticados, puxa as omoplatas para baixo.', type: ['pull'] },
  // Parte de baixo (Lower, Legs)
  { name: 'Balanços de perna (frente/trás)', dose: '10 por perna', desc: 'Apoiado numa parede, balança a perna descontraída.', type: ['lower'] },
  { name: 'Balanços de perna (lado a lado)', dose: '10 por perna', desc: 'De frente para a parede, balança a perna para os lados.', type: ['lower'] },
  { name: 'Agachamento com peso do corpo', dose: '10 reps', desc: 'Devagar, desce até onde for confortável, peito para cima.', type: ['lower'] },
  { name: 'Mobilidade de tornozelo na parede', dose: '10 por lado', desc: 'Pé perto da parede, leva o joelho à parede sem levantar o calcanhar.', type: ['lower'] },
  { name: 'Círculos de anca', dose: '10 para cada lado', desc: 'Mãos na cintura, faz círculos grandes com a anca.', type: ['lower'] },
  { name: 'Afundo com rotação', dose: '5 por lado', desc: 'Afundo à frente e roda o tronco para o lado da perna da frente.', type: ['lower'] },
  { name: 'Abertura de anca em pé', dose: '8 por perna', desc: 'Levanta o joelho e roda-o para fora, como a abrir um portão.', type: ['lower'] },
];

// Alongamentos estáticos (30 s cada; side = por lado)
const STRETCHES = [
  { name: 'Alongamento de peito na porta', muscles: ['chest', 'shoulders'], side: true, desc: 'Antebraço na ombreira da porta, roda o corpo para o lado oposto.' },
  { name: 'Ombro com braço cruzado', muscles: ['shoulders', 'rear', 'upperback'], side: true, desc: 'Puxa o braço esticado à frente do peito com a outra mão.' },
  { name: 'Tríceps por cima da cabeça', muscles: ['triceps', 'lats'], side: true, desc: 'Mão nas costas, puxa o cotovelo com a outra mão.' },
  { name: 'Bíceps na parede', muscles: ['biceps', 'chest', 'forearms'], side: true, desc: 'Palma na parede atrás de ti, roda o corpo para fora.' },
  { name: 'Postura da criança', muscles: ['lats', 'lowerback', 'upperback'], side: false, desc: 'Ajoelhado, senta nos calcanhares e estica os braços à frente.' },
  { name: 'Dorsal pendurado na barra', muscles: ['lats', 'forearms'], side: false, desc: 'Pendura-te descontraído, pés no chão se precisares.' },
  { name: 'Abraço às costas', muscles: ['upperback', 'rear', 'traps'], side: false, desc: 'Abraça-te, arredonda as costas e afasta as omoplatas.' },
  { name: 'Pescoço inclinado', muscles: ['traps'], side: true, desc: 'Inclina a orelha para o ombro, sem forçar.' },
  { name: 'Quadríceps em pé', muscles: ['quads'], side: true, desc: 'Agarra o pé atrás de ti e leva o calcanhar ao glúteo.' },
  { name: 'Flexor da anca ajoelhado', muscles: ['quads', 'abs'], side: true, desc: 'Um joelho no chão, empurra a anca para a frente.' },
  { name: 'Isquiotibiais sentado', muscles: ['hamstrings', 'lowerback', 'calves'], side: true, desc: 'Perna esticada à frente, inclina o tronco com as costas direitas.' },
  { name: 'Figura 4 deitado', muscles: ['glutes', 'abductors', 'lowerback'], side: true, desc: 'Deitado, tornozelo sobre o joelho oposto, puxa a perna para ti.' },
  { name: 'Borboleta', muscles: ['adductors'], side: false, desc: 'Sentado, plantas dos pés juntas, deixa os joelhos descer.' },
  { name: 'Gémeos na parede', muscles: ['calves'], side: true, desc: 'Perna de trás esticada, calcanhar no chão, inclina-te para a parede.' },
  { name: 'Cobra', muscles: ['abs', 'obliques'], side: false, desc: 'Deitado de barriga, levanta o peito com os braços, ancas no chão.' },
  { name: 'Inclinação lateral em pé', muscles: ['obliques', 'lats'], side: true, desc: 'Braço por cima da cabeça, inclina o tronco para o lado.' },
  { name: 'Joelhos ao peito', muscles: ['lowerback', 'glutes'], side: false, desc: 'Deitado de costas, abraça os joelhos junto ao peito.' },
];

// Cardio leve (opcional) — nunca HIIT, nunca nos dias de pernas
const CARDIO_DAYS = [1, 3, 4]; // Segunda, Quarta, Quinta
const CARDIO_MACHINES = ['Passadeira inclinada', 'Bicicleta', 'Elíptica'];
