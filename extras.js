// =====================================================================
// Mobilidade, aquecimento, alongamentos e rotina de casa.
// Pensado para postura (costas curvadas) e pouca mobilidade/flexibilidade.
// Só exercícios conhecidos, sem pesos: no máximo um elástico, um rolo de
// espuma ou a barra de elevações.
// =====================================================================

// AQUECIMENTO (~7 min): 4 exercícios por treino, 1 de cada categoria:
//   toracica = mobilidade torácica · costas = ativação das costas de cima
//   anca = mobilidade de anca · dia = específico dos músculos do dia
// type (só na categoria "dia"): upper | lower | pull
const MOBILITY = [
  // Mobilidade torácica
  { name: 'Extensões torácicas no rolo', cat: 'toracica', dose: '2 × 8', desc: 'Rolo atravessado a meio das costas, mãos na nuca. Inclina para trás sobre o rolo e volta; muda o rolo de sítio entre séries.' },
  { name: 'Open books', cat: 'toracica', dose: '8 por lado', desc: 'Deitado de lado, joelhos dobrados, braços juntos à frente. Abre o braço de cima até ao outro lado, seguindo a mão com os olhos.' },
  { name: 'Cat-cow', cat: 'toracica', dose: '2 × 8', desc: 'De quatro apoios, arredonda as costas a expirar e arqueia a inspirar, devagar, vértebra a vértebra.' },
  { name: 'Thread the needle', cat: 'toracica', dose: '8 por lado', desc: 'De quatro apoios, passa um braço por baixo do outro até o ombro tocar no chão, depois abre-o para o teto.' },
  { name: 'Rotações torácicas em quatro apoios', cat: 'toracica', dose: '8 por lado', desc: 'De quatro apoios, mão na nuca, roda o cotovelo para o teto sem mexer a anca.' },
  // Ativação das costas de cima
  { name: 'Band pull-aparts', cat: 'costas', dose: '2 × 15', desc: 'Elástico à frente do peito, braços esticados. Afasta as mãos juntando as omoplatas; volta devagar.' },
  { name: 'Wall slides', cat: 'costas', dose: '2 × 10', desc: 'Costas, cabeça e braços encostados à parede. Desliza os braços para cima sem os descolar e desce puxando os cotovelos para baixo.' },
  { name: 'Y-T-W deitado', cat: 'costas', dose: '6 de cada letra', desc: 'Deitado de barriga para baixo, polegares para cima. Levanta os braços em Y, depois T, depois W, apertando as omoplatas.' },
  { name: 'Face pull com elástico', cat: 'costas', dose: '2 × 15', desc: 'Elástico preso à altura da cara. Puxa para a testa abrindo os cotovelos e rodando as mãos para trás.' },
  { name: 'Retrações escapulares na barra', cat: 'costas', dose: '2 × 8', desc: 'Pendurado na barra (pés no chão se precisares), braços esticados: puxa as omoplatas para baixo e para trás.' },
  // Mobilidade de anca
  { name: '90/90 de anca', cat: 'anca', dose: '8 por lado', desc: 'Sentado com as duas pernas dobradas a 90°. Roda os joelhos de um lado para o outro, peito alto.' },
  { name: 'Alongamento dinâmico de flexores da anca', cat: 'anca', dose: '8 por lado', desc: 'Em afundo com o joelho de trás no chão, empurra a anca para a frente e levanta o braço do mesmo lado; volta e repete.' },
  { name: "World's greatest stretch", cat: 'anca', dose: '5 por lado', desc: 'Afundo grande, mão do lado de dentro do pé da frente, cotovelo ao tornozelo e depois roda o braço para o teto.' },
  { name: 'Círculos de anca em quatro apoios', cat: 'anca', dose: '6 por lado', desc: 'De quatro apoios, faz círculos grandes com o joelho (para a frente, para o lado, para trás), sem rodar o tronco.' },
  { name: 'Abertura de anca em pé', cat: 'anca', dose: '8 por perna', desc: 'Levanta o joelho e roda-o para fora, como a abrir um portão; depois ao contrário.' },
  // Específico dos músculos do dia
  { name: 'Círculos de braços', cat: 'dia', type: ['upper', 'pull'], dose: '10 + 10', desc: 'Braços esticados, círculos pequenos que vão crescendo, para a frente e para trás.' },
  { name: 'Flexões escapulares', cat: 'dia', type: ['upper'], dose: '2 × 10', desc: 'Em prancha alta, braços esticados, afasta e junta as omoplatas.' },
  { name: 'Deslocamentos de ombro com elástico', cat: 'dia', type: ['upper'], dose: '2 × 10', desc: 'Elástico largo, passa os braços esticados por cima da cabeça até trás e volta.' },
  { name: 'Flexões inclinadas lentas', cat: 'dia', type: ['upper'], dose: '2 × 8', desc: 'Mãos num banco, desce em 3 s, sobe normal. Prepara peito, ombros e tríceps.' },
  { name: 'Dead hang leve', cat: 'dia', type: ['pull'], dose: '2 × 20–30 s', desc: 'Pendura-te na barra descontraído, pés a tocar no chão se precisares.' },
  { name: 'Remada com elástico', cat: 'dia', type: ['pull'], dose: '2 × 15', desc: 'Elástico preso à frente, puxa os cotovelos para trás junto ao corpo e aperta as omoplatas.' },
  { name: 'Balanços de perna (frente/trás)', cat: 'dia', type: ['lower'], dose: '10 por perna', desc: 'Apoiado numa parede, balança a perna descontraída, aumentando a amplitude.' },
  { name: 'Agachamento com peso do corpo', cat: 'dia', type: ['lower'], dose: '2 × 10', desc: 'Devagar, desce até onde for confortável com o peito alto; pausa 1 s em baixo.' },
  { name: 'Mobilidade de tornozelo na parede', cat: 'dia', type: ['lower'], dose: '10 por lado', desc: 'Pé perto da parede, leva o joelho à parede sem levantar o calcanhar.' },
  { name: 'Good morning com peso do corpo', cat: 'dia', type: ['lower'], dose: '2 × 10', desc: 'Mãos na nuca, joelhos ligeiramente dobrados, inclina o tronco à frente com as costas direitas.' },
];

// ALONGAMENTOS FINAIS (~7 min, 30–45 s cada; side = por lado).
// key: ham = posteriores, hipflex = flexores da anca, chest = peito/ombros.
// Em todos os treinos: 1 de posteriores + 1 de flexores da anca;
// nos dias de tronco também 1 de peito/ombros; o resto segue os músculos do dia.
const STRETCH_SECS = 40;
const STRETCHES = [
  // Posteriores
  { name: 'Isquiotibiais sentado', key: 'ham', muscles: ['hamstrings', 'lowerback', 'calves'], side: true, desc: 'Perna esticada à frente, a outra dobrada. Inclina o tronco a partir da anca, costas direitas.' },
  { name: 'Isquiotibiais deitado com elástico', key: 'ham', muscles: ['hamstrings', 'calves'], side: true, desc: 'Deitado de costas, elástico no pé, sobe a perna esticada até sentir alongar. Costas no chão.' },
  { name: 'Isquiotibiais em pé com pé no banco', key: 'ham', muscles: ['hamstrings'], side: true, desc: 'Calcanhar num banco baixo, perna esticada, inclina o tronco à frente com as costas direitas.' },
  // Flexores da anca
  { name: 'Flexor da anca ajoelhado', key: 'hipflex', muscles: ['quads', 'abs'], side: true, desc: 'Um joelho no chão, aperta o glúteo desse lado e empurra a anca para a frente.' },
  { name: 'Couch stretch', key: 'hipflex', muscles: ['quads'], side: true, desc: 'Joelho de trás junto a uma parede ou sofá, pé apoiado atrás. Tronco direito, aperta o glúteo.' },
  { name: 'Afundo baixo com braço acima', key: 'hipflex', muscles: ['quads', 'obliques'], side: true, desc: 'Em afundo baixo, braço do lado do joelho de trás esticado por cima da cabeça, inclina ligeiramente para o outro lado.' },
  // Peito e ombros
  { name: 'Alongamento de peito na porta', key: 'chest', muscles: ['chest', 'shoulders'], side: true, desc: 'Antebraço na ombreira, cotovelo à altura do ombro, roda o corpo para o lado oposto.' },
  { name: 'Peito deitado com braço em T', key: 'chest', muscles: ['chest', 'shoulders'], side: true, desc: 'Deitado de barriga para baixo, um braço aberto em T; roda o corpo para o outro lado.' },
  { name: 'Ombros com mãos atrás das costas', key: 'chest', muscles: ['chest', 'shoulders'], side: false, desc: 'Entrelaça as mãos atrás das costas (ou segura um elástico) e afasta-as do corpo, peito aberto.' },
  // Restantes, por músculo
  { name: 'Ombro com braço cruzado', muscles: ['shoulders', 'rear', 'upperback'], side: true, desc: 'Puxa o braço esticado à frente do peito com a outra mão.' },
  { name: 'Tríceps por cima da cabeça', muscles: ['triceps', 'lats'], side: true, desc: 'Mão nas costas, puxa o cotovelo com a outra mão.' },
  { name: 'Bíceps na parede', muscles: ['biceps', 'forearms'], side: true, desc: 'Palma na parede atrás de ti, roda o corpo para fora.' },
  { name: 'Postura da criança', muscles: ['lats', 'lowerback', 'upperback'], side: false, desc: 'Ajoelhado, senta nos calcanhares e estica os braços à frente.' },
  { name: 'Dorsal pendurado na barra', muscles: ['lats', 'forearms'], side: false, desc: 'Pendura-te descontraído, pés no chão se precisares.' },
  { name: 'Abraço às costas', muscles: ['upperback', 'rear', 'traps'], side: false, desc: 'Abraça-te, arredonda as costas e afasta as omoplatas.' },
  { name: 'Quadríceps em pé', muscles: ['quads'], side: true, desc: 'Agarra o pé atrás de ti e leva o calcanhar ao glúteo, joelhos juntos.' },
  { name: 'Figura 4 deitado', muscles: ['glutes', 'abductors', 'lowerback'], side: true, desc: 'Deitado, tornozelo sobre o joelho oposto, puxa a perna para ti.' },
  { name: 'Borboleta', muscles: ['adductors'], side: false, desc: 'Sentado, plantas dos pés juntas, deixa os joelhos descer.' },
  { name: 'Gémeos na parede', muscles: ['calves'], side: true, desc: 'Perna de trás esticada, calcanhar no chão, inclina-te para a parede.' },
  { name: 'Cobra', muscles: ['abs', 'obliques'], side: false, desc: 'Deitado de barriga, levanta o peito com os braços, ancas no chão.' },
  { name: 'Inclinação lateral em pé', muscles: ['obliques', 'lats'], side: true, desc: 'Braço por cima da cabeça, inclina o tronco para o lado.' },
  { name: 'Joelhos ao peito', muscles: ['lowerback', 'glutes'], side: false, desc: 'Deitado de costas, abraça os joelhos junto ao peito.' },
];

// MOBILIDADE EM CASA (sábado e domingo, ~15 min, sem pesos).
// 8 exercícios por dia: 2 postura/costas de cima, 2 torácica, 2 anca,
// 1 posteriores, 1 ombros. secs = tempo do temporizador (side = por lado).
// A escolha muda de semana para semana (e sábado ≠ domingo).
const HOME_MOBILITY = [
  // Postura / costas de cima
  { name: 'Wall slides', cat: 'postura', secs: 90, dose: '2 × 10', desc: 'Costas, cabeça e braços na parede. Desliza para cima sem descolar e desce puxando os cotovelos.' },
  { name: 'Band pull-aparts', cat: 'postura', secs: 90, dose: '2 × 15', desc: 'Elástico à frente do peito, afasta as mãos juntando as omoplatas.' },
  { name: 'Y-T-W deitado', cat: 'postura', secs: 105, dose: '6 de cada letra', desc: 'De barriga para baixo, levanta os braços em Y, T e W, apertando as omoplatas.' },
  { name: 'Chin tucks na parede', cat: 'postura', secs: 90, dose: '2 × 10 (pausa 3 s)', desc: 'Costas e cabeça na parede: puxa o queixo para trás (dupla papada) sem inclinar a cabeça.' },
  { name: 'Face pull com elástico', cat: 'postura', secs: 90, dose: '2 × 15', desc: 'Elástico à altura da cara, puxa para a testa abrindo os cotovelos.' },
  { name: 'Superman com braços em W', cat: 'postura', secs: 90, dose: '2 × 10 (pausa 2 s)', desc: 'De barriga para baixo, levanta peito e braços em W, olhar para o chão.' },
  // Coluna torácica
  { name: 'Extensões torácicas no rolo', cat: 'toracica', secs: 105, dose: '3 zonas × 8', desc: 'Rolo atravessado nas costas, mãos na nuca, inclina para trás sobre o rolo. Muda o rolo de sítio.' },
  { name: 'Open books', cat: 'toracica', secs: 105, side: true, dose: '10 por lado', desc: 'Deitado de lado, joelhos dobrados, abre o braço de cima até ao outro lado.' },
  { name: 'Thread the needle', cat: 'toracica', secs: 105, side: true, dose: '8 por lado', desc: 'De quatro apoios, passa um braço por baixo do outro e depois abre-o para o teto.' },
  { name: 'Cat-cow', cat: 'toracica', secs: 90, dose: '10 lentos', desc: 'De quatro apoios, arredonda e arqueia as costas devagar.' },
  { name: 'Rolo de espuma nas costas de cima', cat: 'toracica', secs: 90, dose: '90 s', desc: 'Rolo por baixo das omoplatas, braços cruzados, rola devagar entre o meio das costas e os ombros.' },
  // Anca
  { name: '90/90 de anca', cat: 'anca', secs: 105, dose: '10 transições', desc: 'Sentado com as pernas a 90°, roda os joelhos de um lado para o outro com o peito alto.' },
  { name: 'Couch stretch', cat: 'anca', secs: 105, side: true, dose: '45 s por lado', desc: 'Joelho de trás junto à parede/sofá, pé apoiado atrás, aperta o glúteo.' },
  { name: "World's greatest stretch", cat: 'anca', secs: 105, side: true, dose: '5 por lado', desc: 'Afundo grande, cotovelo ao tornozelo, depois roda o braço para o teto.' },
  { name: 'Agachamento profundo apoiado', cat: 'anca', secs: 90, dose: '90 s', desc: 'Agarra-te a uma porta ou móvel e fica em baixo no agachamento, peito alto, a mexer a anca devagar.' },
  { name: 'Postura do sapo', cat: 'anca', secs: 90, dose: '90 s', desc: 'De quatro apoios, afasta os joelhos o mais possível e leva a anca para trás devagar.' },
  // Posteriores
  { name: 'Isquiotibiais deitado com elástico', cat: 'posteriores', secs: 105, side: true, dose: '45 s por lado', desc: 'Deitado de costas, elástico no pé, sobe a perna esticada. Costas no chão.' },
  { name: 'Isquiotibiais sentado', cat: 'posteriores', secs: 105, side: true, dose: '45 s por lado', desc: 'Perna esticada à frente, inclina o tronco a partir da anca, costas direitas.' },
  { name: 'Good morning com peso do corpo', cat: 'posteriores', secs: 90, dose: '2 × 10', desc: 'Mãos na nuca, inclina o tronco à frente com as costas direitas até sentir os posteriores.' },
  { name: 'Dobra à frente em pé (pernas afastadas)', cat: 'posteriores', secs: 90, dose: '90 s', desc: 'Pernas afastadas, joelhos ligeiramente dobrados, deixa o tronco cair e respira.' },
  // Ombros
  { name: 'Deslocamentos de ombro com elástico', cat: 'ombros', secs: 90, dose: '2 × 10', desc: 'Elástico largo, passa os braços esticados por cima da cabeça até trás e volta.' },
  { name: 'Alongamento de peito na porta', cat: 'ombros', secs: 105, side: true, dose: '45 s por lado', desc: 'Antebraço na ombreira, roda o corpo para o lado oposto.' },
  { name: 'Sleeper stretch', cat: 'ombros', secs: 105, side: true, dose: '45 s por lado', desc: 'Deitado de lado sobre o ombro, cotovelo a 90°, empurra suavemente o antebraço para o chão.' },
  { name: 'Rotação externa com elástico', cat: 'ombros', secs: 90, dose: '2 × 12 por lado', desc: 'Cotovelo junto ao corpo a 90°, roda o antebraço para fora contra o elástico.' },
];
const HOME_PLAN = [['postura', 2], ['toracica', 2], ['anca', 2], ['posteriores', 1], ['ombros', 1]];

// Teste de flexibilidade (1 vez por mês)
const FLEX_TEST = {
  name: 'Tocar nos pés em pé',
  desc: 'Descalço, pés juntos e joelhos esticados. Aquece 2–3 min, depois desce devagar com os braços esticados e fica 2 s no ponto mais baixo. Mede a distância das pontas dos dedos ao chão: se não chegas, é negativo (ex. −12 cm); se passas, é positivo (ex. +4 cm).',
  everyDays: 28,
};

// Cardio leve (opcional) — nunca HIIT, nunca nos dias de pernas
const CARDIO_DAYS = [1, 3, 4]; // Segunda, Quarta, Quinta
const CARDIO_MACHINES = ['Passadeira inclinada', 'Bicicleta', 'Elíptica'];
