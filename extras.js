// =====================================================================
// Aquecimento, alongamentos e rotina da noite.
// Pensado para postura (costas curvadas) e pouca mobilidade/flexibilidade.
// Só exercícios conhecidos, sem pesos: no máximo um elástico, um rolo de
// espuma ou a barra de elevações.
// =====================================================================

// AQUECIMENTO NO GINÁSIO (3–4 min, tudo de pé, sem deitar no chão).
// 3 exercícios rápidos e específicos do dia; depois vêm as séries de
// aproximação no 1.º exercício de força. A mobilidade "a sério" (torácica,
// anca, posteriores) passou para a ROTINA DA NOITE, em casa.
// Chave = tipo do dia (DAY_TYPE no app.js): upper (Upper/Push) | pull | lower (Lower/Legs)
const WARMUP = {
  upper: [
    { name: 'Deslocamentos de ombro com elástico', dose: '10', desc: 'De pé, elástico largo com os braços esticados. Passa-o por cima da cabeça até trás e volta, devagar.' },
    { name: 'Rotação externa com elástico', dose: '12 por lado', desc: 'De pé, cotovelo colado ao corpo a 90°. Roda o antebraço para fora contra o elástico e volta devagar.' },
    { name: 'Flexões escapulares na parede ou no banco', dose: '10', desc: 'Mãos na parede ou num banco, braços esticados. Junta e afasta as omoplatas sem dobrar os cotovelos.' },
  ],
  pull: [
    { name: 'Retrações escapulares na barra', dose: '8', desc: 'Pendurado na barra (pés no chão se precisares), braços esticados: puxa as omoplatas para baixo e para trás, pausa 1 s.' },
    { name: 'Band pull-aparts', dose: '15', desc: 'De pé, elástico à frente do peito com os braços esticados. Afasta as mãos juntando as omoplatas; volta devagar.' },
    { name: 'Rotações torácicas de pé', dose: '8 por lado', desc: 'De pé, joelhos ligeiramente dobrados, braços cruzados no peito. Roda o tronco para cada lado sem mexer a anca.' },
  ],
  lower: [
    { name: 'Balanços de perna (frente e lado)', dose: '10 + 10 por perna', desc: 'Apoiado numa parede ou máquina, balança a perna para a frente e para trás, depois de lado a lado, aumentando a amplitude.' },
    { name: 'Agachamento com peso do corpo', dose: '10', desc: 'Devagar, desce até onde for confortável com o peito alto; pausa 1 s em baixo.' },
    { name: 'Mobilidade de tornozelo de pé', dose: '10 por lado', desc: 'Pé à frente perto de uma parede ou banco: leva o joelho para a frente, por cima dos dedos, sem levantar o calcanhar.' },
  ],
};
const WARMUP_MIN = '3–4 min';

// ALONGAMENTOS FINAIS (3–4 min, 30 s cada; side = por lado).
// Só os músculos trabalhados no dia (o resto faz-se na rotina da noite).
// key: ham = posteriores, hipflex = flexores da anca, chest = peito/ombros (já não obrigatórios).
const STRETCH_SECS = 30;
const STRETCH_MAX_SECS = 240; // 4 min no máximo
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

// ROTINA DA NOITE (10–15 min, todos os dias, em casa, antes de dormir).
// Movimentos calmos e alongamentos estáticos de 30–45 s, nada intenso.
// Fixos todas as noites: torácica (open books, cat-cow) e anca (90/90,
// círculos de anca). Mais 1 de posteriores, 1 de flexores da anca, 1 de
// peito/ombros e 1 de core para a postura, que variam de dia para dia.
// Nos dias de treino não repete o que já está no aquecimento ou nos
// alongamentos do ginásio: escolhe outro da mesma zona e, se a zona não
// tiver alternativa, um da categoria 'outra' (zonas que costumam faltar).
// same = nomes do mesmo exercício noutras listas (ex. banco ≈ degrau).
// secs = tempo do temporizador (side = por lado, com aviso a meio).
const NIGHT_ROUTINE = [
  // Torácica (fixos)
  { name: 'Open books', cat: 'toracica', fixed: true, secs: 105, side: true, dose: '8 por lado', desc: 'Deitado de lado, joelhos dobrados, braços juntos à frente. Abre o braço de cima até ao outro lado, seguindo a mão com os olhos; expira ao abrir.' },
  { name: 'Cat-cow', cat: 'toracica', fixed: true, secs: 75, dose: '10 lentos', desc: 'De quatro apoios, arredonda as costas a expirar e arqueia a inspirar, devagar, vértebra a vértebra.' },
  // Anca (fixos)
  { name: '90/90 de anca', cat: 'anca', fixed: true, secs: 90, dose: '10 transições', desc: 'Sentado com as duas pernas dobradas a 90°. Roda os joelhos de um lado para o outro, peito alto; apoia as mãos atrás se precisares.' },
  { name: 'Círculos de anca em quatro apoios', cat: 'anca', fixed: true, secs: 75, side: true, dose: '5 + 5 por lado', desc: 'De quatro apoios, faz círculos grandes e lentos com o joelho (frente, lado, trás), 5 num sentido e 5 no outro, sem rodar o tronco.' },
  // Posteriores (1 por noite)
  { name: 'Isquiotibiais deitado com elástico', cat: 'posteriores', secs: 80, side: true, dose: '40 s por lado', desc: 'Deitado de costas, elástico (ou toalha) no pé, sobe a perna esticada até sentir alongar. Costas no chão.' },
  { name: 'Isquiotibiais sentado', cat: 'posteriores', secs: 80, side: true, dose: '40 s por lado', desc: 'Perna esticada à frente, a outra dobrada. Inclina o tronco a partir da anca, costas direitas.' },
  { name: 'Isquiotibiais em pé com pé num degrau', cat: 'posteriores', same: ['Isquiotibiais em pé com pé no banco'], secs: 80, side: true, dose: '40 s por lado', desc: 'Calcanhar num degrau ou cadeira baixa, perna esticada, inclina o tronco à frente com as costas direitas.' },
  { name: 'Isquiotibiais na ombreira da porta', cat: 'posteriores', secs: 80, side: true, dose: '40 s por lado', desc: 'Deitado de costas numa porta aberta: uma perna esticada no chão, a outra esticada apoiada na ombreira. Aproxima-te até sentir alongar, sem esforço.' },
  // Flexores da anca (1 por noite)
  { name: 'Couch stretch', cat: 'flexores', secs: 80, side: true, dose: '40 s por lado', desc: 'Joelho de trás junto à parede ou sofá, pé apoiado atrás. Tronco direito e aperta o glúteo.' },
  { name: 'Flexor da anca ajoelhado', cat: 'flexores', secs: 80, side: true, dose: '40 s por lado', desc: 'Um joelho no chão (com uma almofada), aperta o glúteo desse lado e empurra a anca para a frente.' },
  { name: 'Flexor da anca na beira da cama', cat: 'flexores', secs: 80, side: true, dose: '40 s por lado', desc: 'Deitado de costas na beira da cama, abraça um joelho ao peito e deixa a outra perna cair para fora da cama, descontraída.' },
  { name: 'Afundo baixo com braço acima', cat: 'flexores', secs: 80, side: true, dose: '40 s por lado', desc: 'Afundo baixo, braço do lado do joelho de trás esticado por cima da cabeça, inclina ligeiramente para o outro lado.' },
  // Peito e ombros (1 por noite)
  { name: 'Alongamento de peito na porta', cat: 'peito', secs: 80, side: true, dose: '40 s por lado', desc: 'Antebraço na ombreira, cotovelo à altura do ombro, roda o corpo para o lado oposto.' },
  { name: 'Peito deitado com braço em T', cat: 'peito', secs: 80, side: true, dose: '40 s por lado', desc: 'Deitado de barriga para baixo, um braço aberto em T; roda o corpo devagar para o outro lado.' },
  { name: 'Ombros com mãos atrás das costas', cat: 'peito', secs: 45, dose: '45 s', desc: 'Entrelaça as mãos atrás das costas (ou segura um elástico) e afasta-as do corpo, peito aberto e ombros para baixo.' },
  { name: 'Extensões torácicas no rolo', cat: 'peito', secs: 75, dose: '3 zonas × 6', desc: 'Rolo (ou toalha enrolada) atravessado nas costas, mãos na nuca, inclina para trás devagar. Abre o peito e endireita as costas.' },
  // Core para a postura (1 por noite)
  { name: 'Dead bug', cat: 'core', secs: 75, dose: '2 × 6 por lado, lento', desc: 'Deitado de costas, braços para o teto e joelhos a 90°. Estica o braço e a perna opostos devagar, com a lombar sempre colada ao chão.' },
  { name: 'Bird dog', cat: 'core', secs: 75, dose: '6 por lado (pausa 2 s)', desc: 'De quatro apoios, estica o braço e a perna opostos até ficarem alinhados com as costas, sem rodar a anca; pausa 2 s e volta.' },
  // Outras zonas (só quando a zona do dia já foi feita no ginásio)
  { name: 'Rotação da coluna deitado', cat: 'outra', secs: 80, side: true, dose: '40 s por lado', desc: 'Deitado de costas, braços em T. Leva os joelhos dobrados para um lado com os ombros no chão; respira fundo.' },
  { name: 'Adutores em sapo', cat: 'outra', secs: 45, dose: '45 s', desc: 'De quatro apoios, afasta os joelhos devagar com os pés para fora e leva a anca para trás até sentir a parte de dentro das coxas.' },
  { name: 'Gémeos num degrau', cat: 'outra', secs: 80, side: true, dose: '40 s por lado', desc: 'Ponta do pé num degrau, deixa o calcanhar descer devagar com a perna esticada. Segura-te ao corrimão.' },
  { name: 'Dorsal ajoelhado na cama ou cadeira', cat: 'outra', secs: 45, dose: '45 s', desc: 'Ajoelhado, cotovelos apoiados na beira da cama ou numa cadeira, deixa o peito descer entre os braços com as costas direitas.' },
];
const NIGHT_PLAN = ['toracica', 'anca', 'posteriores', 'flexores', 'peito', 'core'];

// Teste de flexibilidade (1 vez por mês)
const FLEX_TEST = {
  name: 'Tocar nos pés em pé',
  desc: 'Descalço, pés juntos e joelhos esticados. Aquece 2–3 min, depois desce devagar com os braços esticados e fica 2 s no ponto mais baixo. Mede a distância das pontas dos dedos ao chão: se não chegas, é negativo (ex. −12 cm); se passas, é positivo (ex. +4 cm).',
  everyDays: 28,
};

// Cardio leve (opcional) — nunca HIIT, nunca nos dias de pernas
const CARDIO_DAYS = [1, 3, 4]; // Segunda, Quarta, Quinta
const CARDIO_MACHINES = ['Passadeira inclinada', 'Bicicleta', 'Elíptica'];
