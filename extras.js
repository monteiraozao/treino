// =====================================================================
// Aquecimento, alongamentos e rotina da noite.
// Pensado para postura (costas curvadas) e pouca mobilidade/flexibilidade.
// Só exercícios conhecidos, sem pesos: no máximo um elástico, material de
// casa (toalha de banho enrolada, cadeira, cama) ou a barra de elevações.
// Sem rolo de espuma nem 2 bolas de ténis (o Monteiro só tem uma bola).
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
// Só os músculos que trabalharam de facto no dia (o resto faz-se na rotina da noite):
//   target = músculos que o alongamento estica a sério; só entra se TODOS
//            foram trabalhados no dia (principais ou secundários do treino).
//   muscles = músculos que conta para cobrir o dia (escolha por séries).
//   open = abre o peito / estica os dorsais: tem preferência (postura curvada).
// Postura curvada: nada que arredonde as costas ou afaste as omoplatas
// (ex. abraço às costas, postura da criança, joelhos ao peito, isquiotibiais
// sentado no chão).
const STRETCH_SECS = 30;
const STRETCH_MAX_SECS = 240; // 4 min no máximo
const STRETCHES = [
  // Posteriores (costas sempre direitas ou apoiadas no chão)
  { name: 'Isquiotibiais deitado com elástico', target: ['hamstrings'], muscles: ['hamstrings', 'calves'], side: true, desc: 'Deitado de costas, elástico no pé, sobe a perna esticada até sentir alongar. Costas e cabeça no chão.' },
  { name: 'Isquiotibiais em pé com pé no banco', target: ['hamstrings'], muscles: ['hamstrings'], side: true, desc: 'Calcanhar num banco baixo, perna esticada. Peito alto e costas direitas: inclina a partir da anca, sem arredondar.' },
  // Flexores da anca / quadríceps
  { name: 'Flexor da anca ajoelhado', target: ['quads'], muscles: ['quads', 'abs'], side: true, desc: 'Um joelho no chão, aperta o glúteo desse lado e empurra a anca para a frente. Tronco direito.' },
  { name: 'Couch stretch', target: ['quads'], muscles: ['quads'], side: true, desc: 'Joelho de trás junto a uma parede ou banco, pé apoiado atrás. Tronco direito, aperta o glúteo.' },
  { name: 'Afundo baixo com braço acima', target: ['quads'], muscles: ['quads', 'obliques', 'lats'], open: true, side: true, desc: 'Em afundo baixo, braço do lado do joelho de trás esticado por cima da cabeça, inclina ligeiramente para o outro lado.' },
  { name: 'Quadríceps em pé', target: ['quads'], muscles: ['quads'], side: true, desc: 'Agarra o pé atrás de ti e leva o calcanhar ao glúteo, joelhos juntos e tronco direito.' },
  // Peito e ombros da frente (abrem o peito)
  { name: 'Alongamento de peito na porta', target: ['chest'], muscles: ['chest', 'shoulders'], open: true, side: true, desc: 'Antebraço na ombreira, cotovelo à altura do ombro, roda o corpo para o lado oposto. Omoplata para trás e para baixo.' },
  { name: 'Peito deitado com braço em T', target: ['chest'], muscles: ['chest', 'shoulders'], open: true, side: true, desc: 'Deitado de barriga para baixo, um braço aberto em T; roda o corpo para o outro lado.' },
  { name: 'Ombros com mãos atrás das costas', target: ['chest', 'shoulders'], muscles: ['chest', 'shoulders'], open: true, side: false, desc: 'Entrelaça as mãos atrás das costas (ou segura um elástico) e afasta-as do corpo: peito aberto, omoplatas juntas e ombros para baixo.' },
  // Dorsais (peito a descer, costas direitas)
  { name: 'Dorsal no banco com o peito a descer', target: ['lats'], muscles: ['lats', 'triceps'], open: true, side: false, desc: 'Ajoelhado atrás de um banco, mãos no banco com os braços esticados. Leva a anca para trás e deixa o peito descer entre os braços, costas direitas (sem arredondar).' },
  { name: 'Dorsal agarrado a uma coluna', target: ['lats'], muscles: ['lats', 'upperback'], open: true, side: true, desc: 'Agarra uma coluna ou o poste de uma máquina com uma mão, à altura do peito. Leva a anca para trás e para fora, com o braço esticado e o peito virado para o chão, até sentir o lado das costas.' },
  { name: 'Dorsal pendurado na barra', target: ['lats'], muscles: ['lats', 'forearms'], open: true, side: false, desc: 'Pendura-te descontraído, pés no chão se precisares. Deixa os ombros subir e respira fundo.' },
  // Bíceps e antebraços (abrem o peito)
  { name: 'Bíceps na parede', target: ['biceps'], muscles: ['biceps', 'chest'], open: true, side: true, desc: 'Braço esticado atrás de ti com a palma na parede (polegar para baixo); roda o corpo para fora, peito aberto.' },
  { name: 'Bíceps com mãos atrás num banco', target: ['biceps'], muscles: ['biceps', 'shoulders'], open: true, side: false, desc: 'De costas para um banco, mãos nele atrás de ti com os braços esticados e as palmas para baixo. Dá um pequeno passo à frente: peito alto, omoplatas juntas.' },
  { name: 'Antebraços: flexores do pulso', target: ['forearms'], muscles: ['forearms'], side: true, desc: 'Braço esticado à frente, palma para cima. Com a outra mão puxa os dedos para baixo e para trás. Ombro para baixo.' },
  // Deltoide posterior: sem deixar a omoplata afastar-se
  { name: 'Deltoide posterior com a omoplata presa', target: ['rear'], muscles: ['rear'], side: true, desc: 'Encosta a omoplata do braço a alongar a uma parede (ou segura-a para trás e para baixo). Leva esse braço à frente do peito com a outra mão, sem deixar o ombro avançar nem as costas arredondar.' },
  // Tríceps (só nos dias em que treinou tríceps)
  { name: 'Tríceps por cima da cabeça', target: ['triceps'], muscles: ['triceps', 'lats'], open: true, side: true, desc: 'Mão nas costas, puxa o cotovelo com a outra mão. Peito alto, sem arquear a lombar.' },
  // Restantes, por músculo
  { name: 'Figura 4 deitado', target: ['glutes'], muscles: ['glutes', 'abductors'], side: true, desc: 'Deitado de costas, tornozelo sobre o joelho oposto, puxa a perna para ti. Cabeça e costas no chão.' },
  { name: 'Adutores em sapo', target: ['adductors'], muscles: ['adductors'], side: false, desc: 'De quatro apoios, afasta os joelhos devagar com os pés para fora e leva a anca para trás, costas direitas.' },
  { name: 'Gémeos na parede', target: ['calves'], muscles: ['calves'], side: true, desc: 'Perna de trás esticada, calcanhar no chão, inclina-te para a parede.' },
  { name: 'Cobra', target: ['abs'], muscles: ['abs', 'obliques'], open: true, side: false, desc: 'Deitado de barriga, levanta o peito com os braços, ancas no chão e ombros longe das orelhas.' },
  { name: 'Inclinação lateral em pé', target: ['obliques'], muscles: ['obliques', 'lats'], open: true, side: true, desc: 'Braço por cima da cabeça, inclina o tronco para o lado sem rodar o peito para o chão.' },
  { name: 'Rotação da coluna deitado', target: ['lowerback'], muscles: ['lowerback', 'obliques', 'glutes'], open: true, side: true, desc: 'Deitado de costas, braços em T. Leva os joelhos dobrados para um lado com os dois ombros no chão.' },
];

// ROTINA DA NOITE (todos os dias, em casa, antes de dormir, sem limite de tempo:
// ~20–23 min). Movimentos calmos e alongamentos estáticos de 30–45 s.
// Postura curvada: nada que arredonde as costas ou afaste as omoplatas
// (exceção: cat-cow, a pedido do Monteiro, porque acaba a arquear);
// preferência por abrir o peito e esticar os dorsais.
// Fixos todas as noites: torácica (open books, cat-cow, rotação torácica com
// a mão na nuca) e anca (90/90, círculos de anca). Mais 2 de posteriores/compressão, 1 de
// flexores da anca, 1 de peito/ombros, 1 de dorsais e 3 de postura (costas
// curvadas e ombros para a frente), que variam de dia para dia.
// Nos dias de treino não repete o que já está no aquecimento ou nos
// alongamentos do ginásio: escolhe outro da mesma zona e, se a zona não
// tiver alternativa, um da categoria 'outra' (zonas que costumam faltar).
// same = nomes do mesmo exercício noutras listas (ex. banco ≈ degrau).
// secs = tempo do temporizador (side = por lado, com aviso a meio).
const NIGHT_ROUTINE = [
  // Torácica (fixos)
  { name: 'Open books', cat: 'toracica', fixed: true, secs: 105, side: true, dose: '8 por lado', desc: 'Deitado de lado, joelhos dobrados, braços juntos à frente. Abre o braço de cima até ao outro lado, seguindo a mão com os olhos; expira ao abrir.' },
  { name: 'Rotação torácica com a mão na nuca', cat: 'toracica', fixed: true, secs: 80, side: true, dose: '8 por lado', desc: 'De quatro apoios, uma mão na nuca. Roda o cotovelo para baixo, em direção ao braço de apoio, e depois abre-o para o teto, seguindo-o com os olhos; pausa 1–2 s em cima. A anca não mexe.' },
  { name: 'Cat-cow', cat: 'toracica', fixed: true, secs: 75, dose: '10 lentos', desc: 'De quatro apoios, arredonda as costas a expirar e arqueia a inspirar, devagar, vértebra a vértebra. Acaba sempre na posição arqueada (peito para a frente, omoplatas juntas).' },
  // Anca (fixos)
  { name: '90/90 de anca', cat: 'anca', fixed: true, secs: 90, dose: '10 transições', desc: 'Sentado com as duas pernas dobradas a 90°. Roda os joelhos de um lado para o outro, peito alto; apoia as mãos atrás se precisares.' },
  { name: 'Círculos de anca em quatro apoios', cat: 'anca', fixed: true, secs: 75, side: true, dose: '5 + 5 por lado', desc: 'De quatro apoios, costas direitas, faz círculos grandes e lentos com o joelho (frente, lado, trás), 5 num sentido e 5 no outro, sem rodar o tronco.' },
  // Posteriores e compressão (2 destes 3 todas as noites, pedido do Monteiro para o L-sit).
  // O pike é sentado, mas a dobrar pela anca com as costas direitas (nunca arredondadas).
  { name: 'Pike stretch sentado', cat: 'posteriores', secs: 100, dose: '2 × 30–45 s', desc: 'Senta-te na beira de uma almofada ou toalha dobrada, pernas esticadas e juntas à frente. Peito alto: inclina a partir da anca, com as costas direitas, até sentir a parte de trás das coxas. Se as costas arredondarem, volta um pouco atrás ou dobra ligeiramente os joelhos. Descansa 10 s entre as duas.' },
  { name: 'Elevações de pernas sentado', cat: 'posteriores', secs: 150, dose: '3 × 8, 2 s em cima', desc: 'Sentado no chão, pernas esticadas e juntas, mãos no chão ao lado das coxas, costas direitas. Levanta as duas pernas sem dobrar os joelhos, aguenta 2 s em cima e desce devagar. Descansa ~20 s entre séries. Se for demais, levanta uma perna de cada vez ou põe as mãos mais atrás.' },
  { name: 'Posteriores deitado com toalha', cat: 'posteriores', same: ['Isquiotibiais deitado com elástico'], secs: 80, side: true, dose: '30–45 s por perna', desc: 'Deitado de costas, toalha à volta do pé, sobe a perna esticada até sentir alongar. A outra perna fica no chão; costas e cabeça apoiadas.' },
  // Flexores da anca (1 por noite)
  { name: 'Couch stretch', cat: 'flexores', secs: 80, side: true, dose: '40 s por lado', desc: 'Joelho de trás junto à parede ou sofá, pé apoiado atrás. Tronco direito e aperta o glúteo.' },
  { name: 'Flexor da anca ajoelhado', cat: 'flexores', secs: 80, side: true, dose: '40 s por lado', desc: 'Um joelho no chão (com uma almofada), aperta o glúteo desse lado e empurra a anca para a frente.' },
  { name: 'Flexor da anca na beira da cama', cat: 'flexores', secs: 80, side: true, dose: '40 s por lado', desc: 'Deitado de costas na beira da cama, segura um joelho dobrado e deixa a outra perna cair para fora da cama, descontraída. Cabeça e ombros apoiados.' },
  { name: 'Afundo baixo com braço acima', cat: 'flexores', secs: 80, side: true, dose: '40 s por lado', desc: 'Afundo baixo, braço do lado do joelho de trás esticado por cima da cabeça, inclina ligeiramente para o outro lado.' },
  // Peito e ombros (1 por noite): abrem o peito
  { name: 'Alongamento de peito na porta', cat: 'peito', secs: 80, side: true, dose: '40 s por lado', desc: 'Antebraço na ombreira, cotovelo à altura do ombro, roda o corpo para o lado oposto. Omoplata para trás e para baixo.' },
  { name: 'Peito deitado com braço em T', cat: 'peito', secs: 80, side: true, dose: '40 s por lado', desc: 'Deitado de barriga para baixo, um braço aberto em T; roda o corpo devagar para o outro lado.' },
  { name: 'Ombros com mãos atrás das costas', cat: 'peito', secs: 45, dose: '45 s', desc: 'Entrelaça as mãos atrás das costas (ou segura um elástico) e afasta-as do corpo, peito aberto e ombros para baixo.' },
  { name: 'Peito deitado na toalha enrolada', cat: 'peito', same: ['Peito deitado no rolo'], secs: 90, dose: '90 s', desc: 'Enrola bem uma toalha de banho (ou um tapete de yoga) e deita-te de costas em cima dela, ao longo da coluna, da lombar à cabeça (cabeça apoiada na toalha, joelhos dobrados). Braços abertos em T, palmas para cima; deixa os ombros cair para o chão e respira fundo.' },
  // Dorsais (1 por noite): peito a descer, costas direitas
  { name: 'Dorsal ajoelhado na cama ou cadeira', cat: 'dorsais', same: ['Dorsal no banco com o peito a descer'], secs: 45, dose: '45 s', desc: 'Ajoelhado, mãos (ou cotovelos) na beira da cama ou numa cadeira. Leva a anca para trás e deixa o peito descer entre os braços com as costas direitas.' },
  { name: 'Dorsal na ombreira da porta', cat: 'dorsais', same: ['Dorsal agarrado a uma coluna'], secs: 80, side: true, dose: '40 s por lado', desc: 'Agarra a ombreira com uma mão à altura do peito. Leva a anca para trás e para fora, braço esticado e peito virado para o chão, até sentir o lado das costas.' },
  { name: 'Dorsal deitado com braços acima', cat: 'dorsais', secs: 60, dose: '60 s', desc: 'Deitado de costas, joelhos dobrados e lombar no chão. Estica os braços por cima da cabeça até ao chão (ou até onde der, sem a lombar levantar) e respira fundo.' },
  // Postura (3 por noite, a rodar): costas curvadas e ombros para a frente.
  // Sem pesos: no máximo elástico, toalha enrolada, cadeira ou cama (sem rolo nem bolas).
  { name: 'Chin tucks', cat: 'postura', secs: 60, dose: '10 × 3 s', desc: 'Deitado de costas (ou de pé encostado à parede), leva o queixo para trás como para fazer «papada», sem baixar a cabeça. Pausa 3 s e solta.' },
  { name: 'Wall angels', cat: 'postura', same: ['Wall slides'], secs: 60, dose: '10', desc: 'Costas, cabeça e ancas encostadas à parede, braços em «W» com os cotovelos e as costas das mãos na parede. Sobe os braços em «Y» e volta, sem descolar a lombar.' },
  { name: 'Y-T-W deitado', cat: 'postura', secs: 90, dose: '8 de cada', desc: 'Deitado de barriga para baixo, testa numa toalha, polegares para cima. Levanta os braços em Y, depois em T, depois em W (cotovelos dobrados), apertando as omoplatas; pausa 1 s em cima.' },
  { name: 'Extensão torácica na cadeira', cat: 'postura', same: ['Extensões torácicas com bolas de ténis', 'Extensões torácicas no rolo'], secs: 60, dose: '10', desc: 'Sentado numa cadeira, costas de cima (abaixo das omoplatas) apoiadas no encosto, mãos na nuca e cotovelos para a frente. Inclina para trás por cima do encosto, devagar, abrindo o peito para o teto, e volta. A lombar fica no assento; quem dobra é a parte de cima das costas.' },
  { name: 'Extensão torácica ajoelhado na beira da cama', cat: 'postura', secs: 75, dose: '8–10 × 2 s em baixo', desc: 'Ajoelhado em frente à cama, cotovelos apoiados na beira, mãos na nuca. Leva a anca para trás e deixa o peito descer entre os braços, com as costas direitas; pausa 2 s em baixo e volta.' },
  { name: 'Esfinge', cat: 'postura', secs: 90, dose: '3 × 20 s', desc: 'Deitado de barriga para baixo, apoiado nos antebraços com os cotovelos debaixo dos ombros. Empurra o chão, leva o peito para a frente e para cima e os ombros para longe das orelhas. 20 s, descansa 10 s, 3 vezes.' },
  { name: 'Band pull-aparts', cat: 'postura', secs: 45, dose: '15', desc: 'De pé, elástico à frente do peito com os braços esticados. Afasta as mãos juntando as omoplatas, ombros para baixo; volta devagar.' },
  { name: 'Prone cobra', cat: 'postura', secs: 90, dose: '3 × 20 s', desc: 'Deitado de barriga para baixo, braços ao lado do corpo, palmas para baixo. Levanta o peito e as mãos do chão, roda os polegares para fora e junta as omoplatas; olha para o chão. 20 s, descansa 10 s, 3 vezes.' },
  { name: 'Bird dog', cat: 'postura', secs: 75, dose: '8 por lado', desc: 'De quatro apoios, estica o braço e a perna opostos até ficarem alinhados com as costas, sem rodar a anca; pausa 2 s e volta.' },
  // Outras zonas (só quando a zona do dia já foi feita no ginásio)
  { name: 'Isquiotibiais em pé com pé num degrau', cat: 'outra', same: ['Isquiotibiais em pé com pé no banco'], secs: 80, side: true, dose: '40 s por lado', desc: 'Calcanhar num degrau ou cadeira baixa, perna esticada. Peito alto: inclina a partir da anca, sem arredondar as costas.' },
  { name: 'Isquiotibiais na ombreira da porta', cat: 'outra', secs: 80, side: true, dose: '40 s por lado', desc: 'Deitado de costas numa porta aberta: uma perna esticada no chão, a outra esticada apoiada na ombreira. Aproxima-te até sentir alongar, sem esforço.' },
  { name: 'Dead bug', cat: 'outra', secs: 75, dose: '2 × 6 por lado, lento', desc: 'Deitado de costas, braços para o teto e joelhos a 90°. Estica o braço e a perna opostos devagar, com a lombar sempre colada ao chão.' },
  { name: 'Rotação da coluna deitado', cat: 'outra', secs: 80, side: true, dose: '40 s por lado', desc: 'Deitado de costas, braços em T. Leva os joelhos dobrados para um lado com os ombros no chão; respira fundo.' },
  { name: 'Adutores em sapo', cat: 'outra', secs: 45, dose: '45 s', desc: 'De quatro apoios, afasta os joelhos devagar com os pés para fora e leva a anca para trás até sentir a parte de dentro das coxas.' },
  { name: 'Gémeos num degrau', cat: 'outra', secs: 80, side: true, dose: '40 s por lado', desc: 'Ponta do pé num degrau, deixa o calcanhar descer devagar com a perna esticada. Segura-te ao corrimão.' },
  { name: 'Bíceps na parede', cat: 'outra', secs: 80, side: true, dose: '40 s por lado', desc: 'Braço esticado atrás de ti com a palma na parede (polegar para baixo); roda o corpo para fora, peito aberto.' },
];
// Sem limite de tempo (pedido do Monteiro): 3 de postura todas as noites.
const NIGHT_PLAN = ['toracica', 'anca', 'posteriores', 'flexores', 'peito', 'dorsais', 'postura'];
const NIGHT_POSTURE = [3, 3];
const NIGHT_HAMS = [2, 2]; // posteriores/compressão: 2 todas as noites

// Teste de flexibilidade (1 vez por mês)
const FLEX_TEST = {
  name: 'Tocar nos pés em pé',
  desc: 'Descalço, pés juntos e joelhos esticados. Aquece 2–3 min, depois desce devagar com os braços esticados e fica 2 s no ponto mais baixo. Mede a distância das pontas dos dedos ao chão: se não chegas, é negativo (ex. −12 cm); se passas, é positivo (ex. +4 cm).',
  everyDays: 28,
};

// Cardio leve (opcional) — nunca HIIT, nunca nos dias de pernas
const CARDIO_DAYS = [1, 3, 4]; // Segunda, Quarta, Quinta
const CARDIO_MACHINES = ['Passadeira inclinada', 'Bicicleta', 'Elíptica'];

// =====================================================================
// CALISTENIA: progressões por níveis. Cada nível tem séries × meta
// (reps ou segundos). Cumprir a meta em todas as séries em 2 sessões
// seguidas → a app sugere subir de nível.
//   gym: feita no ginásio. Por defeito logo depois do aquecimento, antes
//   do treino principal: cansa os mesmos músculos, conta no volume semanal
//   (muscles = série inteira, sec = meia série) e na fadiga/contexto dos
//   exercícios seguintes.
//   at: 'end' = no FIM do treino, depois do último exercício e antes dos
//   alongamentos (o L-sit cansa o core e os flexores da anca, que fazem
//   falta no agachamento). Conta no volume, mas não na fadiga de nenhum
//   exercício (já não vem nada depois). Substitui o core desse dia.
//   at: 'press' = logo a seguir ao 1.º press de peito (os dips na barra, 2026-12-28):
//   nunca a frio, é a 2.ª pressão do dia e conta nas 15–18 séries do treino.
//   Cansa os exercícios seguintes, mas não o press. ramp = 1 série de aproximação
//   antes, à parte (não conta no histórico).
//   days = dias da semana (0 = domingo).
//   needs = só desbloqueia quando essa progressão estiver no último nível.
//   posture (num nível) = o que tens de manter. Só deixa subir desse nível
//   se marcares «Mantive a postura» (além da meta, para a app sugerir).
// =====================================================================
const CALI = [
  {
    key: 'lsit', title: 'L-sit', gym: true, at: 'end', days: [2, 5], muscles: ['abs'], sec: ['triceps'], where: 'Paralelas ou 2 bancos',
    levels: [
      { name: 'Suporte de braços esticados', sets: 3, target: 20, unit: 's', posture: 'costas direitas, braços e pernas esticados', desc: 'Nas paralelas (ou entre 2 bancos), braços esticados, ombros para baixo e longe das orelhas, corpo direito. Aguenta sem dobrar os cotovelos.' },
      { name: 'Tuck sit', sets: 3, target: 15, unit: 's', posture: 'costas direitas, joelhos à altura da anca', desc: 'Em suporte, sobe os joelhos dobrados até à altura da anca e aguenta. Costas direitas, ombros para baixo.' },
      { name: 'L-sit com uma perna esticada', sets: 3, target: 10, unit: 's', posture: 'costas direitas, perna da frente bem esticada', desc: 'Como o tuck sit, mas com uma perna esticada à frente à altura da anca e a outra dobrada. Troca de perna em cada série.' },
      { name: 'Uma perna esticada, alternando', sets: 3, target: 20, from: 10, unit: 's', posture: 'costas direitas, a perna esticada sem dobrar o joelho', desc: 'Em tuck sit, estica uma perna à frente à altura da anca durante ~5 s, dobra-a e estica a outra, sem pousar os pés. Continua a alternar até ao fim da série. Se as costas arredondarem ou o joelho dobrar, a série acaba aí.' },
      { name: 'L-sit', sets: 3, target: 10, unit: 's', posture: 'costas direitas, pernas bem esticadas', desc: 'As duas pernas esticadas e juntas à frente, à altura da anca, pontas dos pés esticadas. Braços esticados e ombros para baixo.' },
    ],
  },
  {
    key: 'mu_push', title: 'Muscle-up · empurrar', gym: true, at: 'press', days: [3], muscles: ['chest', 'triceps'], sec: ['shoulders'], dips: true, where: 'Barra direita',
    ramp: { name: 'Flexões ou dips assistidos', reps: '10–15' },
    levels: [
      { name: 'Dips na barra direita', sets: 3, target: 8, unit: 'reps', desc: 'Em cima de uma barra direita (barra de elevações baixa ou Smith), mãos à largura dos ombros, corpo um pouco inclinado à frente. Desce até a barra chegar perto da barriga e empurra até esticar os braços.' },
      { name: 'Dips na barra com transição', sets: 3, target: 5, unit: 'reps', desc: 'Começa por cima da barra, braços esticados. Desce até o peito chegar à barra, com os cotovelos para trás (como na saída do muscle-up), e volta a empurrar até esticar.' },
    ],
  },
  {
    key: 'mu_pull', title: 'Muscle-up · puxar', gym: true, days: [4], muscles: ['lats', 'biceps'], sec: ['upperback'], where: 'Barra de elevações',
    levels: [
      { name: 'Pull-ups explosivos até ao peito', sets: 3, target: 5, unit: 'reps', desc: 'Pega à largura dos ombros. Puxa o mais rápido que conseguires até o peito tocar (ou quase) na barra. Desce controlado.' },
      { name: 'Pull-ups explosivos até à barriga', sets: 3, target: 5, unit: 'reps', desc: 'Ainda mais alto e mais rápido: leva a barra até à barriga, inclinando o corpo para trás e empurrando a barra em direção às ancas.' },
      { name: 'Transição assistida', sets: 3, target: 3, unit: 'reps', desc: 'Com elástico (pés ou joelhos no elástico) ou numa barra baixa com os pés no chão: puxa até à barriga e passa os pulsos e o peito por cima da barra, acabando em suporte.' },
      { name: 'Negativos de muscle-up', sets: 3, target: 3, unit: 'reps', desc: 'Sobe para cima da barra (com um salto ou um banco). Desce em 5 s: dips até ao peito na barra, transição para baixo e pull-up negativo até esticar os braços.' },
      { name: 'Muscle-up completo', sets: 3, target: 3, unit: 'reps', needs: 'mu_push', desc: 'Pull-up explosivo até à barriga, passa os pulsos rapidamente por cima da barra e empurra (dips) até esticar. Começa com 1 por série se for preciso.' },
    ],
  },
  {
    key: 'hs', title: 'Pino contra a parede', gym: false, days: [6, 0], muscles: ['shoulders'], sec: ['triceps'], where: 'Em casa, numa parede livre',
    levels: [
      { name: 'Prancha com pés na parede', sets: 3, target: 30, from: 20, unit: 's', desc: 'Prancha de braços esticados, de costas para a parede, com os pés apoiados nela à altura da anca (corpo em L). Ombros por cima das mãos, abdominal apertado.' },
      { name: 'Pino de peito virado para a parede', sets: 3, target: 30, unit: 's', desc: 'De barriga para a parede: sobe a andar com os pés pela parede até as mãos ficarem a 10–20 cm dela e o corpo direito. Empurra o chão, abdominal e glúteos apertados. Desce a andar.' },
      // Nível 3 dividido em 4 sub-níveis (o salto para o pino livre era grande)
      { label: '3a', name: 'Trocas de pé', sets: 3, target: 10, unit: 'reps', desc: 'No pino de peito para a parede: tira um pé da parede e volta a pô-lo, depois o outro. Cada pé que sai e volta conta 1 troca. Ombros por cima das mãos, abdominal apertado.' },
      { label: '3b', name: 'Toe pulls', sets: 3, target: 5, unit: 'reps', desc: 'No pino de peito para a parede, só com as pontas dos pés a tocar nela. Afasta os dois pés 1–2 cm da parede, equilibra-te 1–2 s com os dedos das mãos e volta a tocar.' },
      { label: '3c', name: 'Pino com os pés a 2–5 cm da parede', sets: 3, target: 10, from: 5, unit: 's', desc: 'De peito para a parede, afasta os dois pés 2–5 cm e aguenta o equilíbrio com os dedos das mãos. Se cair para a parede, toca nela e volta a afastar.' },
      { label: '3d', name: 'Heel pulls de costas para a parede', sets: 3, target: 5, from: 2, unit: 's', desc: 'Pino de costas para a parede (sobe com um impulso, calcanhares na parede). Tira os calcanhares da parede puxando com os dedos das mãos e aguenta o equilíbrio.' },
      { label: '4', name: 'Pino livre', sets: 3, target: 30, unit: 's', desc: 'Perto da parede (para segurança), sobe com um impulso controlado e equilibra-te com os dedos das mãos e o abdominal apertado. Sai a rodar para o lado se cair.' },
    ],
  },
];
const CALI_REST = 60; // descanso entre séries de calistenia (s)
const WRIST_WARMUP = { name: 'Aquecimento de pulsos', secs: 60, dose: '1 min', desc: 'Roda os pulsos nos dois sentidos. Depois, de quatro apoios com as mãos no chão (dedos para a frente, para os lados e para trás), balança o corpo devagar para a frente e para trás.' };

// =====================================================================
// TREINO EM CASA (dias «Sem ginásio»: férias, viagem, ginásio fechado).
// ~30–40 min, SEM material de ginásio: só o peso do corpo e coisas que há
// em qualquer casa (cadeiras, mesa robusta, porta, toalha, mochila com
// livros, cama, degrau/escada). Sem hip thrust/glute bridge nem walking
// lunges. Sem dobradiça com carga (lombar): a remada com mochila é feita
// com uma mão apoiada numa cadeira.
// Cada exercício tem níveis (variante mais difícil ou mais lenta). Dentro
// de um nível a meta sobe 1 rep (ou 5 s) por série sempre que todas as
// séries a cumprem; ao chegar ao máximo do nível passa ao nível seguinte.
// Esta progressão é à parte: não mexe nos pesos do ginásio.
//   cali = começa no mesmo nível da calistenia do ginásio (L-sit, pino),
//          porque os níveis são os mesmos.
// =====================================================================
const HOME_REST = 60; // descanso entre séries em casa (s)
const HOME_EX = {
  pushup: {
    title: 'Flexões', muscles: ['chest', 'triceps'], sec: ['shoulders'], where: 'Chão (e uma mesa ou cadeira)',
    levels: [
      { name: 'Flexões inclinadas na mesa', sets: 3, min: 10, max: 20, unit: 'reps', tempo: '2-0-1', desc: 'Mãos na beira de uma mesa robusta (encostada à parede), corpo direito dos calcanhares à cabeça. Desce até o peito quase tocar e empurra.' },
      { name: 'Flexões', sets: 3, min: 8, max: 15, unit: 'reps', tempo: '2-0-1', desc: 'Mãos um pouco mais largas que os ombros, cotovelos a ~45° do corpo, abdominal e glúteos apertados. Peito quase ao chão.' },
      { name: 'Flexões lentas', sets: 3, min: 8, max: 12, unit: 'reps', tempo: '3-1-1', desc: 'Como as flexões normais, mas desces em 3 s e paras 1 s com o peito perto do chão.' },
      { name: 'Flexões com pés elevados', sets: 3, min: 8, max: 15, unit: 'reps', tempo: '2-0-1', desc: 'Pés numa cadeira ou na cama, mãos no chão. Mais peso nos braços e mais peito de cima. Corpo sempre direito.' },
      { name: 'Flexões archer', sets: 3, min: 4, max: 10, unit: 'reps', side: true, tempo: '2-0-1', desc: 'Mãos bem afastadas. Desce para um lado, com esse braço a dobrar e o outro quase esticado; sobe e troca. Conta reps por lado.' },
    ],
  },
  diamond: {
    title: 'Flexões diamante', muscles: ['triceps', 'chest'], sec: ['shoulders'], where: 'Chão (e uma mesa)',
    levels: [
      { name: 'Flexões diamante inclinadas na mesa', sets: 3, min: 8, max: 15, unit: 'reps', tempo: '2-0-1', desc: 'Mãos juntas na beira da mesa, polegares e indicadores a formar um diamante. Cotovelos junto ao corpo.' },
      { name: 'Flexões diamante', sets: 3, min: 6, max: 12, unit: 'reps', tempo: '2-0-1', desc: 'No chão, mãos em diamante debaixo do peito. Cotovelos para trás, junto às costelas.' },
      { name: 'Flexões diamante lentas', sets: 3, min: 6, max: 10, unit: 'reps', tempo: '3-1-1', desc: 'Desce em 3 s, pausa 1 s em baixo e empurra.' },
      { name: 'Flexões diamante com pés elevados', sets: 3, min: 6, max: 12, unit: 'reps', tempo: '2-0-1', desc: 'Pés numa cadeira ou na cama, mãos em diamante no chão.' },
    ],
  },
  pike: {
    title: 'Pike push-ups', muscles: ['shoulders'], sec: ['triceps'], where: 'Chão (e uma cadeira)',
    levels: [
      { name: 'Pike push-ups', sets: 3, min: 6, max: 12, unit: 'reps', tempo: '2-0-1', desc: 'Anca bem alta (V invertido), mãos à largura dos ombros. Dobra os cotovelos e leva a cabeça ao chão, à frente das mãos; empurra.' },
      { name: 'Pike push-ups lentas', sets: 3, min: 6, max: 10, unit: 'reps', tempo: '3-1-1', desc: 'Como as pike push-ups, mas desces em 3 s e paras 1 s perto do chão.' },
      { name: 'Pike push-ups com pés na cadeira', sets: 3, min: 5, max: 10, unit: 'reps', tempo: '2-0-1', desc: 'Pés numa cadeira, anca por cima dos ombros, tronco quase na vertical. Leva a cabeça ao chão à frente das mãos.' },
      { name: 'Pike push-ups com pés na cadeira, lentas', sets: 3, min: 5, max: 8, unit: 'reps', tempo: '3-1-1', desc: 'Pés na cadeira, desce em 3 s e pausa 1 s em baixo.' },
    ],
  },
  dips: {
    title: 'Dips entre duas cadeiras', muscles: ['triceps', 'chest'], sec: ['shoulders'], where: '2 cadeiras robustas, sem rodas, encostadas a uma parede ou presas',
    levels: [
      { name: 'Dips entre cadeiras com os pés no chão', sets: 3, min: 8, max: 15, unit: 'reps', tempo: '2-0-1', desc: 'Duas cadeiras de costas uma para a outra, mãos nos encostos ou nos assentos. Pés no chão à frente para ajudar; desce até os cotovelos a 90°, ombros para baixo.' },
      { name: 'Dips entre cadeiras', sets: 3, min: 6, max: 12, unit: 'reps', tempo: '2-0-1', desc: 'Joelhos dobrados e pés no ar, corpo um pouco inclinado à frente. Desce até 90° nos cotovelos e empurra até esticar.' },
      { name: 'Dips entre cadeiras lentos', sets: 3, min: 6, max: 10, unit: 'reps', tempo: '3-1-1', desc: 'Desce em 3 s e pausa 1 s em baixo, sem deixar os ombros subir.' },
      { name: 'Dips entre cadeiras com mochila', sets: 3, min: 6, max: 12, unit: 'reps', tempo: '2-0-1', desc: 'Com uma mochila com livros às costas. Põe mais livros quando chegares ao máximo.' },
    ],
  },
  tablerow: {
    title: 'Remada invertida debaixo da mesa', muscles: ['upperback', 'lats'], sec: ['biceps', 'rear'], where: 'Mesa robusta (de madeira maciça, que não vire)',
    levels: [
      { name: 'Remada invertida com joelhos dobrados', sets: 3, min: 8, max: 15, unit: 'reps', tempo: '2-1-2', desc: 'Deitado debaixo da mesa, agarra a beira com as mãos à largura dos ombros. Joelhos dobrados, pés no chão; puxa o peito à mesa juntando as omoplatas. Testa antes se a mesa não levanta.' },
      { name: 'Remada invertida com pernas esticadas', sets: 3, min: 8, max: 15, unit: 'reps', tempo: '2-1-2', desc: 'Corpo direito dos calcanhares aos ombros, glúteos apertados. Puxa o peito à beira da mesa.' },
      { name: 'Remada invertida com pausa em cima', sets: 3, min: 6, max: 12, unit: 'reps', tempo: '2-2-3', desc: 'Pernas esticadas. Pausa 2 s em cima com as omoplatas juntas e desce em 3 s.' },
      { name: 'Remada invertida com pés numa cadeira', sets: 3, min: 6, max: 12, unit: 'reps', tempo: '2-1-2', desc: 'Calcanhares numa cadeira, corpo direito e na horizontal. A mais difícil.' },
    ],
  },
  doorrow: {
    title: 'Remada com toalha na porta', muscles: ['upperback', 'rear'], sec: ['biceps', 'lats'], where: 'Porta fechada (à chave) e uma toalha de banho',
    levels: [
      { name: 'Remada com toalha na porta', sets: 3, min: 10, max: 15, unit: 'reps', tempo: '2-1-2', desc: 'Dá um nó numa ponta da toalha, passa-o para o outro lado e fecha a porta à chave (o nó fica preso). Fica do lado para onde a porta abre para longe de ti: ao puxar, ela encosta ao batente. Agarra as duas pontas, pés perto da porta, inclina-te para trás e puxa o peito às mãos.' },
      { name: 'Remada com toalha mais inclinado', sets: 3, min: 10, max: 15, unit: 'reps', tempo: '2-1-2', desc: 'Pés mais perto da porta, corpo mais inclinado para trás: mais peso. Omoplatas juntas em cima.' },
      { name: 'Remada com toalha lenta', sets: 3, min: 8, max: 12, unit: 'reps', tempo: '2-2-3', desc: 'Bem inclinado. Pausa 2 s em cima e desce em 3 s.' },
      { name: 'Remada com toalha a um braço', sets: 3, min: 6, max: 12, unit: 'reps', side: true, tempo: '2-1-2', desc: 'Uma mão nas duas pontas da toalha, o outro braço livre. Não deixes o corpo rodar. Reps por lado.' },
    ],
  },
  bagrow: {
    title: 'Remada com mochila', muscles: ['lats', 'upperback'], sec: ['biceps', 'rear'], where: 'Mochila com livros e uma cadeira ou a cama',
    levels: [
      { name: 'Remada com mochila apoiado numa cadeira', sets: 3, min: 10, max: 15, unit: 'reps', side: true, tempo: '2-1-2', desc: 'Mão e joelho do mesmo lado numa cadeira ou na beira da cama, costas direitas e apoiadas (sem dobrar a lombar com peso). Puxa a mochila pela alça até à anca, cotovelo junto ao corpo.' },
      { name: 'Remada com mochila com pausa', sets: 3, min: 10, max: 15, unit: 'reps', side: true, tempo: '2-2-3', desc: 'Igual, com pausa de 2 s em cima e descida em 3 s.' },
      { name: 'Remada com mochila mais pesada', sets: 3, min: 8, max: 15, unit: 'reps', side: true, tempo: '2-1-2', desc: 'Põe mais livros na mochila (ou uma 2.ª mochila). Mantém as costas direitas e apoiadas.' },
    ],
  },
  ytw: {
    title: 'Superman / Y-T-W', muscles: ['upperback', 'rear'], sec: ['lowerback', 'traps'], where: 'Chão e uma toalha',
    levels: [
      { name: 'Superman com pausa', sets: 3, min: 8, max: 15, unit: 'reps', tempo: '1-2-1', desc: 'Deitado de barriga para baixo, braços esticados à frente. Levanta braços, peito e pernas ao mesmo tempo, sem dobrar o pescoço; pausa 2 s.' },
      { name: 'Y-T-W deitado', sets: 3, min: 5, max: 10, unit: 'reps', tempo: '1-2-1', desc: 'Testa numa toalha, polegares para cima. Cada rep = Y + T + W, apertando as omoplatas e com pausa de 2 s em cima.' },
      { name: 'Y-T-W com pausa longa', sets: 3, min: 5, max: 8, unit: 'reps', tempo: '1-4-1', desc: 'Como o Y-T-W, mas aguentas 4 s em cada posição.' },
    ],
  },
  bulgarian: {
    title: 'Bulgarian split squat', muscles: ['quads', 'glutes'], sec: ['adductors'], where: 'Uma cadeira (encostada à parede)',
    levels: [
      { name: 'Bulgarian split squat na cadeira', sets: 3, min: 8, max: 15, unit: 'reps', side: true, tempo: '2-0-1', desc: 'Peito do pé de trás no assento da cadeira, pé da frente afastado. Desce até o joelho de trás quase tocar no chão, tronco direito. Reps por perna.' },
      { name: 'Bulgarian split squat lento', sets: 3, min: 8, max: 12, unit: 'reps', side: true, tempo: '3-1-1', desc: 'Desce em 3 s e pausa 1 s em baixo.' },
      { name: 'Bulgarian split squat com mochila', sets: 3, min: 8, max: 12, unit: 'reps', side: true, tempo: '3-1-1', desc: 'Com a mochila com livros às costas (ou abraçada ao peito). Põe mais livros quando chegares ao máximo.' },
    ],
  },
  slowsquat: {
    title: 'Agachamento lento', muscles: ['quads', 'glutes'], sec: ['adductors'], where: 'Chão',
    levels: [
      { name: 'Agachamento lento', sets: 3, min: 10, max: 20, unit: 'reps', tempo: '4-1-1', desc: 'Pés à largura dos ombros. Desce em 4 s até onde for confortável com o peito alto, pausa 1 s em baixo e sobe em 1 s.' },
      { name: 'Agachamento lento com pausa longa', sets: 3, min: 10, max: 15, unit: 'reps', tempo: '5-2-1', desc: 'Desce em 5 s e fica 2 s em baixo, sem perder a tensão.' },
      { name: 'Agachamento lento com mochila', sets: 3, min: 10, max: 15, unit: 'reps', tempo: '4-1-1', desc: 'Mochila com livros abraçada ao peito, cotovelos para baixo.' },
      { name: 'Agachamento 1½ com mochila', sets: 3, min: 8, max: 12, unit: 'reps', tempo: '4-1-1', desc: 'Desce, sobe até meio, volta a descer e sobe até ao fim = 1 rep. Mochila ao peito.' },
    ],
  },
  stepup: {
    title: 'Step-ups', muscles: ['quads', 'glutes'], sec: ['hamstrings'], where: 'Cadeira robusta (encostada à parede) ou degrau da escada',
    levels: [
      { name: 'Step-ups num degrau', sets: 3, min: 10, max: 15, unit: 'reps', side: true, tempo: '1-0-3', desc: 'Pé inteiro no degrau (ou 2 degraus). Sobe empurrando com essa perna, sem impulso da de baixo; desce em 3 s. Reps por perna.' },
      { name: 'Step-ups na cadeira', sets: 3, min: 8, max: 12, unit: 'reps', side: true, tempo: '1-0-3', desc: 'Na cadeira (mais alto). Tronco ligeiramente à frente, a perna de cima é que trabalha; desce devagar.' },
      { name: 'Step-ups na cadeira com mochila', sets: 3, min: 8, max: 12, unit: 'reps', side: true, tempo: '1-0-3', desc: 'Com a mochila com livros às costas.' },
    ],
  },
  nordic: {
    title: 'Nordic curl assistido', muscles: ['hamstrings'], sec: ['calves'], where: 'Cama (pés presos debaixo) e uma almofada para os joelhos',
    levels: [
      { name: 'Nordic curl parcial', sets: 3, min: 4, max: 8, unit: 'reps', tempo: '3-0-X', desc: 'Joelhos numa almofada, calcanhares presos debaixo da cama (ou alguém a segurar). Corpo direito dos joelhos à cabeça, glúteos apertados (não dobres a anca). Inclina para a frente em 3 s até onde controlas e volta; usa as mãos para subir.' },
      { name: 'Nordic curl negativo', sets: 3, min: 4, max: 8, unit: 'reps', tempo: '5-0-X', desc: 'Desce em 5 s até ao chão, apara-te com as mãos e empurra para voltar a subir.' },
      { name: 'Nordic curl com pouca ajuda', sets: 3, min: 3, max: 6, unit: 'reps', tempo: '4-0-2', desc: 'Desce em 4 s e sobe com os posteriores, com o mínimo de empurrão das mãos.' },
    ],
  },
  calf: {
    title: 'Gémeos num degrau', muscles: ['calves'], sec: [], where: 'Degrau ou escada (segura-te ao corrimão)',
    levels: [
      { name: 'Gémeos num degrau, dois pés', sets: 3, min: 15, max: 25, unit: 'reps', tempo: '2-2-1', desc: 'Pontas dos pés no degrau. Desce o calcanhar devagar até alongar, pausa 2 s em baixo e sobe até ao máximo.' },
      { name: 'Gémeos num degrau, um pé', sets: 3, min: 10, max: 20, unit: 'reps', side: true, tempo: '2-2-1', desc: 'Só com um pé no degrau, o outro atrás. Pausa 2 s em baixo. Reps por perna.' },
      { name: 'Gémeos a um pé com mochila', sets: 3, min: 10, max: 15, unit: 'reps', side: true, tempo: '2-2-1', desc: 'Um pé, com a mochila com livros às costas.' },
    ],
  },
  lsit: {
    title: 'L-sit entre duas cadeiras', muscles: ['abs'], sec: ['triceps'], cali: 'lsit', where: '2 cadeiras robustas encostadas a uma parede',
    levels: [
      { name: 'Suporte de braços esticados', sets: 3, min: 10, max: 20, unit: 's', posture: 'costas direitas, braços e pernas esticados', desc: 'Mãos nos assentos das duas cadeiras, braços esticados, ombros para baixo. Levanta os pés do chão e aguenta.' },
      { name: 'Tuck sit', sets: 3, min: 8, max: 15, unit: 's', posture: 'costas direitas, joelhos à altura da anca', desc: 'Em suporte, sobe os joelhos dobrados até à altura da anca e aguenta. Costas direitas.' },
      { name: 'L-sit com uma perna esticada', sets: 3, min: 5, max: 10, unit: 's', posture: 'costas direitas, perna da frente bem esticada', desc: 'Uma perna esticada à frente e a outra dobrada. Troca de perna em cada série.' },
      { name: 'Uma perna esticada, alternando', sets: 3, min: 10, max: 20, unit: 's', posture: 'costas direitas, a perna esticada sem dobrar o joelho', desc: 'Entre as cadeiras, estica uma perna ~5 s, dobra-a e estica a outra, sem pousar os pés. Alterna até ao fim da série, com as costas direitas.' },
      { name: 'L-sit', sets: 3, min: 5, max: 15, unit: 's', posture: 'costas direitas, pernas bem esticadas', desc: 'As duas pernas esticadas à frente à altura da anca. Braços esticados e ombros para baixo.' },
    ],
  },
  handstand: {
    title: 'Pino contra a parede', muscles: ['shoulders'], sec: ['triceps', 'abs'], cali: 'hs', wrists: true, where: 'Parede livre',
    levels: [
      { name: 'Prancha com pés na parede', sets: 3, min: 20, max: 30, unit: 's', desc: 'Prancha de braços esticados, de costas para a parede, pés nela à altura da anca (corpo em L). Ombros por cima das mãos.' },
      { name: 'Pino de peito virado para a parede', sets: 3, min: 15, max: 30, unit: 's', desc: 'Sobe a andar com os pés pela parede até as mãos ficarem a 10–20 cm dela. Empurra o chão, abdominal apertado. Desce a andar.' },
      { label: '3a', name: 'Trocas de pé', sets: 3, min: 6, max: 10, unit: 'reps', desc: 'No pino de peito para a parede: tira um pé e volta a pô-lo, depois o outro. Cada pé que sai e volta conta 1 troca.' },
      { label: '3b', name: 'Toe pulls', sets: 3, min: 3, max: 5, unit: 'reps', desc: 'Só as pontas dos pés a tocar na parede: afasta os dois pés 1–2 cm durante 1–2 s e volta a tocar.' },
      { label: '3c', name: 'Pino com os pés a 2–5 cm da parede', sets: 3, min: 5, max: 10, unit: 's', desc: 'De peito para a parede, afasta os dois pés 2–5 cm e aguenta com os dedos das mãos.' },
      { label: '3d', name: 'Heel pulls de costas para a parede', sets: 3, min: 2, max: 5, unit: 's', desc: 'De costas para a parede, tira os calcanhares da parede e aguenta o equilíbrio.' },
      { label: '4', name: 'Pino livre', sets: 3, min: 10, max: 30, unit: 's', desc: 'Perto da parede, sobe com um impulso controlado e equilibra-te. Sai a rodar para o lado se cair.' },
    ],
  },
  hollow: {
    title: 'Hollow body', muscles: ['abs'], sec: ['obliques'], where: 'Chão',
    levels: [
      { name: 'Hollow com joelhos dobrados', sets: 3, min: 20, max: 40, unit: 's', desc: 'Deitado de costas, lombar colada ao chão, ombros levantados, joelhos dobrados por cima da anca e braços ao lado das orelhas.' },
      { name: 'Hollow com pernas esticadas', sets: 3, min: 20, max: 40, unit: 's', desc: 'Pernas esticadas e baixas, sem a lombar descolar do chão. Se descolar, sobe as pernas.' },
      { name: 'Hollow rocks', sets: 3, min: 10, max: 20, unit: 'reps', desc: 'Na posição de hollow, balança para a frente e para trás como uma cadeira de baloiço, sem perder a forma.' },
    ],
  },
};
// Exercícios por dia, no tipo de dia do plano: Upper = Push + Pull
const HOME_DAYS = {
  1: ['pushup', 'tablerow', 'pike', 'doorrow', 'dips', 'handstand'], // Upper
  2: ['nordic', 'bulgarian', 'slowsquat', 'calf', 'lsit'],           // Lower (posteriores primeiro)
  3: ['pushup', 'dips', 'pike', 'diamond', 'handstand', 'hollow'],   // Push
  4: ['tablerow', 'doorrow', 'bagrow', 'ytw', 'hollow'],             // Pull
  5: ['slowsquat', 'stepup', 'nordic', 'calf', 'lsit'],              // Legs (quadríceps primeiro)
};
// Aquecimento em casa (~3 min, sem material)
const HOME_WARMUP = {
  upper: [
    { name: 'Círculos de braços', dose: '10 + 10', desc: 'Braços esticados ao lado, círculos pequenos que vão crescendo, para a frente e para trás.' },
    { name: 'Flexões escapulares na parede', dose: '10', desc: 'Mãos na parede, braços esticados. Junta e afasta as omoplatas sem dobrar os cotovelos.' },
    { name: 'Aquecimento de pulsos', dose: '1 min', desc: 'Roda os pulsos e, de quatro apoios, balança o corpo para a frente e para trás com as mãos no chão.' },
  ],
  pull: [
    { name: 'Círculos de braços', dose: '10 + 10', desc: 'Braços esticados ao lado, círculos pequenos que vão crescendo, para a frente e para trás.' },
    { name: 'Rotações torácicas de pé', dose: '8 por lado', desc: 'Joelhos ligeiramente dobrados, braços cruzados no peito. Roda o tronco para cada lado sem mexer a anca.' },
    { name: 'Remada com toalha leve', dose: '10', desc: 'Toalha presa na porta, corpo quase direito: 10 remadas fáceis, juntando as omoplatas.' },
  ],
  lower: [
    { name: 'Balanços de perna (frente e lado)', dose: '10 + 10 por perna', desc: 'Apoiado numa parede, balança a perna para a frente e para trás, depois de lado a lado.' },
    { name: 'Agachamento com peso do corpo', dose: '10', desc: 'Devagar, desce até onde for confortável com o peito alto; pausa 1 s em baixo.' },
    { name: 'Mobilidade de tornozelo na parede', dose: '10 por lado', desc: 'Pé perto da parede: leva o joelho à parede, por cima dos dedos, sem levantar o calcanhar.' },
  ],
};
