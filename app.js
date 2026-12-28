'use strict';
// =====================================================================
// Plano de Treino v2 — toda a lógica da app.
//
//   1. Todos os dados vivem num único objeto `db`, guardado no
//      localStorage (chave planoTreino.v2). Os dados da versão 1 são
//      migrados automaticamente na primeira abertura.
//   2. O plano muda de 4 em 4 semanas. Cada plano é GERADO a partir da
//      biblioteca (library.js) seguindo "moldes" por dia (TEMPLATES).
//   3. Cada separador tem uma função render...() que desenha o HTML a
//      partir do `db`. Um listener por tipo de evento trata dos toques.
// =====================================================================

const STORAGE_KEY = 'planoTreino.v2';
const OLD_KEY = 'planoTreino.v1';
const BROKEN_KEY = 'planoTreino.v2.recuperar'; // cópia dos dados se não se conseguirem ler
const DIAS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
const DIAS_CURTOS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const ORDEM_DIAS = [1, 2, 3, 4, 5, 6, 0];
const DAY_NAMES = { 1: 'Upper', 2: 'Lower', 3: 'Push', 4: 'Pull', 5: 'Legs', 6: 'Descanso', 0: 'Descanso' };
const WEEKS_PER_PLAN = 4;
// Nunca: elevações de glúteos, walking lunges, dobradiça com carga (dor na lombar) e leg press
const BANNED = /thrust|bridge|hip raise|glute kickback|walking lunge|afundos? a andar|deadlift|good morning|\bstiff|leg press|standing (military|dumbbell|shoulder|barbell) press|push press|military press/i;
const DATA_VERSION = 3; // v3: planos refeitos com as regras dos compostos pesados
const IMG_BASE = 'https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/exercises/';

const ROLES = {
  // rir = repetições em reserva alvo (texto e intervalo numérico)
  forca: { label: 'Força', cls: 'role-forca', rir: '2', rirMin: 2, rirMax: 2 },
  hiper: { label: 'Hipertrofia', cls: 'role-hiper', rir: '1–2', rirMin: 1, rirMax: 2 },
  volume: { label: 'Volume', cls: 'role-volume', rir: '0–1', rirMin: 0, rirMax: 1 },
};
const RIR_VALUES = [0, 1, 2, 3, 4]; // 4 = "4+"
const rirStr = (v) => (v >= 4 ? '4+' : String(v));
const hasRir = (v) => v !== null && v !== undefined && v !== '';

const MUSCLE_PT = {
  chest: 'Peito', shoulders: 'Ombros', rear: 'Deltoide posterior', biceps: 'Bíceps', triceps: 'Tríceps',
  forearms: 'Antebraços', abs: 'Abdominais', obliques: 'Oblíquos', quads: 'Quadríceps', adductors: 'Adutores',
  abductors: 'Abdutores', hamstrings: 'Isquiotibiais', glutes: 'Glúteos', calves: 'Gémeos', lats: 'Dorsais',
  traps: 'Trapézio', upperback: 'Costas', lowerback: 'Lombar', neck: 'Pescoço',
};

// ---------------------------------------------------------------------
// MOLDES DOS TREINOS: ordem pesado → leve.
//   Upper e Lower: ênfase em força (2 exercícios de força, 4 séries).
//   Push, Pull e Legs: ênfase em hipertrofia e volume.
//   Cada treino: 5–6 exercícios e 15–18 séries (≈45–50 min).
// ---------------------------------------------------------------------
const T = (role, groups, sets, reps) => ({ role, groups, sets, reps });
// Terça, só se faltar volume semanal de quadríceps: entra 1 composto leve
// (Bulgarian split squat ou goblet squat) no lugar dos gémeos.
const TUE_QUAD_LIGHT = [
  T('forca', ['ham_main'], 4, [6, 10]),
  T('hiper', ['legcurl'], 3, [10, 12]),
  T('hiper', ['quad_iso'], 3, [10, 15]),
  T('hiper', ['quad_light'], 3, [8, 12]),
  T('volume', ['lowerback'], 2, [12, 15]),
];
// Segunda com press de ombros (sentado, com encosto): só quando o press de peito
// da segunda é plano. Entra no lugar do isolamento de peito (empurrar≈puxar).
const UPPER_SHOULDER = [
  T('forca', ['press_heavy'], 4, [5, 8]),
  T('forca', ['vpull_heavy'], 4, [5, 8]),
  T('hiper', ['row_hyp'], 3, [8, 12]),
  T('hiper', ['shoulder_press'], 3, [8, 12]),
  T('volume', ['biceps'], 2, [10, 15]),
  T('volume', ['triceps_iso'], 2, [10, 15]),
];
const TEMPLATES = {
  // Volume semanal: 10–20 séries por grupo (gémeos e core: mínimo 6, ver VOL_MIN_OF).
  // Gémeos e core SÓ nos dias de pernas. Sem dobradiça com carga nem leg press.
  // Séries: hipertrofia e força no mínimo 3; 2 séries só em exercícios de
  // volume no fim do treino (no máximo 2 desses por treino).
  1: [ // Upper — 18 séries. 1 pressão de força + 1 puxada VERTICAL de força,
       // depois 1 remada composta de hipertrofia (barra, T-bar, sentada ou apoiada)
       // e 3 isolamentos (peito, bíceps, tríceps). sortDay alterna empurrar e puxar:
       // press → puxada → fly → remada → tríceps → bíceps.
    T('forca', ['press_heavy'], 4, [5, 8]),
    T('forca', ['vpull_heavy'], 4, [5, 8]),
    T('hiper', ['row_hyp'], 3, [8, 12]),
    T('hiper', ['chest_iso'], 3, [10, 15]),
    T('volume', ['biceps'], 2, [10, 15]),
    T('volume', ['triceps_iso'], 2, [10, 15]),
  ],
  2: [ // Lower (foco nos posteriores, sem carga na lombar) — 15 séries + L-sit (3).
       // Principal de força: leg curl pesado (deitado ou sentado); depois um leg
       // curl de outro tipo, leg extension, gémeos e 45° hyperextension.
       // O core deste dia é o L-sit (calistenia, no FIM do treino): sem core_stab.
    T('forca', ['ham_main'], 4, [6, 10]),
    T('hiper', ['legcurl'], 3, [10, 12]),    // leg curl de tipo diferente (sentado/deitado/de pé)
    T('hiper', ['quad_iso'], 3, [10, 15]),   // leg extension
    T('volume', ['calves'], 3, [12, 15]),
    T('volume', ['lowerback'], 2, [12, 15]), // 45° hyperextension só com peso do corpo, controlada
  ],
  3: [ // Push — 14 séries + dips na barra (3, logo a seguir ao press) = 17.
       // Press de peito de força (ângulo oposto ao de segunda), dips na barra (calistenia,
       // a 2.ª pressão do dia), fly com o ângulo oposto ao do press, ombro lateral (nunca
       // mais de 3 séries) e tríceps acima da cabeça. O tríceps de empurrar para baixo
       // saiu: os dips fazem esse papel. SEM press de ombros.
    T('forca', ['press_heavy'], 4, [5, 8]),
    T('hiper', ['chest_iso'], 4, [10, 15]),
    T('volume', ['lateral'], 3, [12, 20]),
    T('volume', ['tri_overhead'], 3, [10, 15]),
  ],
  4: [ // Pull — 16 séries + muscle-up a puxar (3, calistenia antes do treino) = 19.
       // Máx. 2 puxadas/remadas compostas; deltoide posterior; 1 bíceps (o 2.º
       // bíceps, hammer/variante, saiu: os pull-ups explosivos já cansam costas e bíceps).
    T('forca', ['vpull_heavy'], 4, [5, 8]),
    T('hiper', ['row'], 3, [8, 12]),
    T('hiper', ['lat_iso'], 3, [10, 15]),
    T('volume', ['rear_delt'], 3, [12, 15]),
    T('volume', ['biceps'], 3, [10, 12]),
  ],
  5: [ // Legs (agachamento) — 14 séries + L-sit (3, calistenia no FIM do treino) = 17.
       // Principal: variante de agachamento (sem leg press). A adução saiu para
       // a calistenia caber no mesmo tempo. O core deste dia é o L-sit, no fim
       // (2026-12-18): não cansa o core e os flexores da anca antes do agachamento,
       // e substitui o exercício de core (sem core_stab).
    T('forca', ['squat_heavy'], 4, [5, 8]),
    T('hiper', ['quad_iso'], 3, [8, 12]),
    T('volume', ['legcurl'], 3, [12, 15]),   // posteriores leves
    T('volume', ['calves'], 4, [12, 15]),
  ],
};

// ---------------------------------------------------------------------
// Utilitários: datas (hora local, AAAA-MM-DD) e números
// ---------------------------------------------------------------------
const pad = (n) => String(n).padStart(2, '0');
const isoDate = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parseDate = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
// O dia da app começa às 4h: um treino que passa da meia-noite, ou a rotina da noite
// feita depois da meia-noite, continua no dia em que começou.
const DAY_START_H = 4;
const agora = () => { const d = new Date(); d.setHours(d.getHours() - DAY_START_H); return d; };
const todayIso = () => isoDate(agora());
function mondayOf(date) {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d;
}
const addDays = (iso, n) => { const d = parseDate(iso); d.setDate(d.getDate() + n); return isoDate(d); };
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
function fmtDate(iso, withWeekday = false) {
  const d = parseDate(iso);
  return `${withWeekday ? DIAS_CURTOS[d.getDay()] + ', ' : ''}${d.getDate()} ${MESES[d.getMonth()]}`;
}
const num = (v) => { const n = parseFloat(String(v).replace(',', '.')); return Number.isFinite(n) ? n : null; };
const round05 = (n) => Math.round(n * 2) / 2;
const fmtKg = (n) => (n ?? 0).toLocaleString('pt-PT', { maximumFractionDigits: 2 });
const kgStr = (n) => String(n).replace('.', ',');
const fmtSec = (s) => `${Math.floor(s / 60)}:${pad(Math.max(0, Math.round(s % 60)))}`;
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const LIB = Object.fromEntries(LIBRARY.map((e) => [e.name, e]));
// Exercícios que SAÍRAM da biblioteca (máquinas pouco comuns). Ficam aqui só
// para os planos antigos saberem por que exercício os trocar.
const RETIRED = {
  'Reverse Hyperextension': { groups: ['lowerback'], muscles: ['lowerback'] },
  'Chest Supported T-Bar Row': { groups: ['row_heavy', 'row'], muscles: ['upperback'] },
  'Standing Military Press': { groups: ['shoulder_press'], muscles: ['shoulders'], type: 'Composto' }, // de pé: lombar (2026-12-16)
  'Prancha': { groups: ['core_stab'], muscles: ['abs'], type: 'Isolamento' }, // ficou fácil (2026-12-15)
  // Pullover com halter → pullover na polia (2026-12-17). Sem type de propósito: troca
  // pelo da polia (mesmo grupo lat_iso) e não por uma puxada composta.
  'Dumbbell Pullover': { groups: ['lat_iso'], muscles: ['lats'] },
};
const imgUrl = (ex, frame = 0) => (ex && ex.img ? `${IMG_BASE}${ex.img}/${frame}.jpg` : '');

// ---------------------------------------------------------------------
// CADÊNCIA (TEMPO) de cada exercício.
//   Notação 4 números, ex. 3-1-X-1:
//     1.º descida (o músculo estica) · 2.º pausa na posição esticada ·
//     3.º subida (o músculo encurta) · 4.º pausa na posição contraída.
//     X = explosivo (o mais rápido possível, com boa técnica).
//   Regra base pelo tipo do exercício (role) e ajustes na biblioteca
//   (campo "tempo" e "words" em library.js).
// ---------------------------------------------------------------------
// Palavras das fases: [descida, subida, posição esticada, posição contraída]
const TEMPO_WORDS = {
  base: ['Desce', 'sobe', 'em baixo', 'em cima'],
  puxar: ['Volta', 'puxa', 'com os braços esticados', 'contraído'],
  empurrar: ['Volta', 'empurra', 'em cima', 'em baixo'],
  fechar: ['Abre', 'fecha', 'aberto', 'fechado'],
  abrir: ['Fecha', 'abre', 'fechado', 'aberto'],
  contrair: ['Volta', 'contrai', 'esticado', 'contraído'],
  estender: ['Volta', 'estica o braço', 'dobrado', 'esticado'],
};
// down/up/top em segundos (texto); up: 'X' = explosivo. code = notação curta.
const TEMPO_RULES = {
  forca: { code: '2-0-X-0', down: '2–3', up: 'X', label: 'Força',
    tip: 'Explosivo = sobe o mais depressa que conseguires com boa técnica. Com peso pesado a barra pode mover-se devagar: o que conta é a intenção.' },
  hiper: { code: '3-0-1-0', down: '3', up: 'sem balanço', label: 'Hipertrofia',
    tip: 'A descida lenta é onde o músculo trabalha mais. Sobe controlado ou rápido, mas sem balanço: o músculo faz o trabalho, não o impulso.' },
  estica: { code: '3-1-1-0', down: '3', pause: '1', up: 'controlado', label: 'Músculo esticado',
    tip: 'Neste exercício o músculo fica bem esticado em baixo. Pára 1 s nessa posição sem relaxar nem ressaltar: é aí que se ganha mais.' },
  volume: { code: '2-0-1-1', down: '2', up: 'controlado', top: '1', label: 'Volume / isolamento',
    tip: 'Exercício de isolamento: no fim do movimento aperta o músculo 1 s antes de voltar. Peso que te deixe sentir o músculo, sem balanço.' },
  gemeos: { code: '2-2-1-1', down: '2', pause: '1–2', up: 'controlado', top: '1', label: 'Gémeos',
    tip: 'Em baixo, fica 1–2 s no alongamento máximo (calcanhar bem em baixo) sem ressaltar. Sem a pausa o tendão faz o trabalho como uma mola.' },
  corpo: { code: '2-0-1-0', down: '2–3', up: 'sem balanço', label: 'Peso corporal',
    tip: 'Desce controlado até aos braços esticados (ou ombros abaixo dos cotovelos nos dips). Sobe sem balançar o corpo nem dar impulso com as pernas.' },
  // Regras especiais (por nome do exercício)
  'Deadlift': { code: '2-0-X-0', down: '2–3', up: 'X', label: 'Força',
    tip: 'Pousa a barra no chão em cada repetição e recomeça parado, sem ressaltar. Puxa explosivo com as costas direitas.' },
  'Pallof Press': { code: '2-0-1-2', label: 'Anti-rotação',
    text: 'Empurra os braços para a frente · aguenta 2 s sem rodar · volta em 2 s',
    tip: 'O objetivo é não deixar o tronco rodar. Mantém a barriga firme durante toda a série.' },
  'Ab Wheel (joelhos)': { code: '3-0-1-0', label: 'Anti-extensão',
    text: 'Rola para a frente em 3 s · volta controlado, sem arquear as costas',
    tip: 'Vai só até onde consegues manter as costas direitas (bacia enrolada, glúteos apertados). Volta a puxar com a barriga, não com os braços.' },
  'Ab Wheel (de pé)': { code: '3-0-1-0', label: 'Anti-extensão',
    text: 'De pé, rola para a frente em 3 s · volta controlado, sem arquear as costas',
    tip: 'Começa com uma parede à frente para travar a roda e afasta-a aos poucos. Se a lombar arquear, encurta o movimento.' },
  'Body Saw': { code: '2-0-2-0', label: 'Anti-extensão',
    text: 'Em prancha nos antebraços, pés em discos deslizantes ou toalha: empurra o corpo para trás em 2 s · volta em 2 s',
    tip: 'Quanto mais para trás vais, mais difícil. Anca alinhada com o tronco, sem deixar a lombar cair.' },
  'Dead Bug': { code: '2-1-2-0', label: 'Estabilidade da coluna',
    text: 'Estica braço e perna opostos em 2 s · pausa 1 s · volta em 2 s (cada lado = 1 rep)',
    tip: 'Lombar colada ao chão o tempo todo: se descolar, não estiques tanto. Expira ao esticar.' },
  'Prancha RKC': { code: 'isom.', label: 'Estabilidade da coluna',
    text: 'Aguenta 15–40 s com tudo apertado ao máximo · regista os segundos',
    tip: 'Cotovelos mais à frente que o normal e juntos; puxa os cotovelos para os pés e os pés para os cotovelos (sem mexer), aperta glúteos, coxas e barriga com força toda. Se aguentas mais de 40 s, não estás a apertar o suficiente.' },
  'Prancha com peso': { code: 'isom.', label: 'Estabilidade da coluna',
    text: 'Anilha nas costas (pede ajuda para a pôr) · aguenta 15–40 s · regista os segundos e os kg da anilha',
    tip: 'Anilha no meio das costas, nunca na lombar. Corpo direito da cabeça aos calcanhares: glúteos e barriga apertados.' },
  'Hanging Leg Raise': { code: '2-0-1-1', down: '2', up: 'controlado', top: '1', label: 'Abdominal',
    tip: 'Sobe as pernas enrolando a bacia, sem balançar o corpo. Desce em 2 s sem deixar cair.' },
};

function tempoFor(name, role) {
  const ex = LIB[name] || {};
  let key = ex.tempo;
  if (!key) key = role === 'volume' || ex.type === 'Isolamento' ? 'volume' : role === 'forca' ? 'forca' : 'hiper';
  const r = TEMPO_RULES[key] || TEMPO_RULES.hiper;
  const [dn, upW, bottom, topW] = TEMPO_WORDS[ex.words] || TEMPO_WORDS.base;
  // Passos com ícones (para o detalhe) e frase curta (para o cartão)
  const steps = r.text ? [] : [
    { ic: '↓', t: `${dn} em ${r.down} s` },
    r.pause ? { ic: '⏸', t: `pausa ${r.pause} s ${bottom}` } : null,
    { ic: '↑', t: r.up === 'X' ? `${upW} explosivo` : `${upW} ${r.up}` },
    r.top ? { ic: '✊', t: `aperta ${r.top} s ${topW}` } : null,
  ].filter(Boolean);
  const text = r.text || steps.map((s) => s.t).join(' · ');
  return { ...r, key, steps, text };
}

function tempoBlock(name, role) {
  const t = tempoFor(name, role);
  const [d, p, u, c] = t.code.split('-');
  const fmt = (v, txt) => (v === 'X' ? 'explosivo' : v === '0' ? 'sem pausa' : `${txt && /^[\d–]+$/.test(txt) ? txt : v} s`);
  return `<details class="tempo">
    <summary><span class="tempo-code">${t.code}</span><span class="tempo-txt">${esc(t.text)}</span></summary>
    <div class="tempo-more">
      ${t.steps.length ? `<ol class="tempo-steps">${t.steps.map((s) => `<li><span class="ic">${s.ic}</span>${esc(s.t[0].toUpperCase() + s.t.slice(1))}</li>`).join('')}</ol>` : `<p>${esc(t.text)}</p>`}
      <p>${esc(t.tip)}</p>
      <div class="tempo-legend">
        <div><b>${d}</b><span>descida<br>${fmt(d, t.down)}</span></div>
        <div><b>${p}</b><span>pausa esticado<br>${fmt(p, t.pause)}</span></div>
        <div><b>${u}</b><span>subida<br>${fmt(u)}</span></div>
        <div><b>${c}</b><span>pausa contraído<br>${fmt(c, t.top)}</span></div>
      </div>
      <p class="muted small">Notação de tempo: 4 números em segundos, pela ordem <b>descida – pausa em baixo (músculo esticado) – subida – pausa em cima (músculo contraído)</b>. <b>X</b> = explosivo, o mais rápido possível com boa técnica. Regra deste exercício: ${esc(t.label)}.</p>
    </div>
  </details>`;
}

// ---------------------------------------------------------------------
// 1. Guardar, carregar e MIGRAR dados
// ---------------------------------------------------------------------
function freshDb() {
  return {
    version: DATA_VERSION,
    settings: {
      startDate: isoDate(mondayOf(agora())), // Segunda-feira da semana 1 do plano 1
      increment: 2.5,
      barWeight: 20,
      smithWeight: 15,
      rest: { forca: 150, hiper: 90, volume: 60 },
      sound: true,
      ankles: null,  // caneleiras que tem (kg de cada uma), ex. [1,2,3,4,5,6]; null = ainda não perguntado, [] = não tem
    },
    plans: {},     // { 0: {n, start, days:{1:[slots],...}}, 1: ... }
    exercises: {}, // estado por exercício: { next, below, hint }
    notes: {},     // notas por exercício
    sessions: [],  // treinos terminados
    drafts: {},    // treinos em curso
    bodyweight: [], // peso corporal: [{ date, kg }]
    minW: {},       // peso mínimo do equipamento por exercício (kg), editável
    noDrop: [],     // exercícios com "Sem dropset aqui"
    machine: {},    // tipo de máquina por exercício: { nome: 'pino' | 'discos' }; sem resposta = ainda não perguntado
    home: {},       // mobilidade em casa (fim de semana, antiga): { 'AAAA-MM-DD': { done: [bool] } }
    night: {},      // rotina da noite: { 'AAAA-MM-DD': { done: [bool] } }
    flex: [],       // teste de flexibilidade mensal: [{ date, cm }]
    excluded: [],   // exercícios excluídos ("Não tenho isto no ginásio" ou "Dói-me")
    excludedWhy: {}, // porquê: { nome: 'equip' | 'dor' }
    off: [],         // dias sem ginásio (testes, férias): ['AAAA-MM-DD']
    overrides: {},   // treinos mudados numa semana: { 'segunda AAAA-MM-DD|dow': { slots, why: 'off'|'juntar', ... } }
    planStarts: {},  // início escolhido para um plano: { idx: 'segunda AAAA-MM-DD' }; sem data = de 4 em 4 semanas
    dayPlan: {},     // treino escolhido para uma data (fim de semana, trocas): { 'AAAA-MM-DD': 1–5 }
    missedAsk: {},   // resposta a «treino de ontem/hoje/juntar»: { 'AAAA-MM-DD': 'ontem'|'hoje'|'juntar' }
    deload: null,    // semana leve ativa: { start, end }
    deloadDismissed: null, // data da última sessão quando disse «Agora não»
    balanceSeen: {}, // balanços de plano já vistos: { idx: data em que foi aberto }
    pauseFrom: isoDate(mondayOf(agora())), // semanas sem treinos a partir daqui não contam para o plano
    homeProg: {},    // treino em casa: progressão por exercício { key: { level, target } }
    homeDraft: {},   // treino em casa em curso: { 'AAAA-MM-DD': { dow, warm, items } }
    homeLog: [],     // treinos em casa feitos: [{ date, dow, items: [...] }]
    hsSplit: 1,      // pino com o nível 3 já dividido em 3a–3d (migrateHsSplit)
    xmas26: 2,       // calendário do Natal/Ano Novo de 2026 já aplicado (migrateXmas26)
    lsitSplit: 1,    // L-sit já com o nível «uma perna esticada, alternando» (migrateLsitSplit)
  };
}

function withDefaults(d) {
  const base = freshDb();
  return {
    ...base, ...d,
    settings: { ...base.settings, ...(d.settings || {}), rest: { ...base.settings.rest, ...((d.settings || {}).rest || {}) } },
  };
}

// Migração da versão 1: mantém histórico, pesos sugeridos e incremento.
// A chave antiga NÃO é apagada (fica como cópia de segurança).
function migrateV1(old) {
  const db = freshDb();
  db.sessions = (old.sessions || []).map((s) => ({ ...s, plan: 0, entries: (s.entries || []).map((e) => ({ ...e })) }));
  db.exercises = old.exercises || {};
  if (old.settings && num(old.settings.increment)) db.settings.increment = num(old.settings.increment);
  // Treinos por terminar na v1 também passam para o histórico
  for (const d of Object.values(old.drafts || {})) {
    const entries = (d.entries || []).map((e) => ({
      exercise: e.exercise, sets: e.sets.filter((s) => s.done).map((s) => ({ w: num(s.w) ?? 0, r: num(s.r) ?? 0 })),
    })).filter((e) => e.sets.length);
    if (entries.length) db.sessions.push({ id: uid(), date: d.date, dow: d.dow, dayName: DAY_NAMES[d.dow] || '', plan: 0, entries, changes: [], prs: [] });
  }
  db.sessions.sort((a, b) => a.date.localeCompare(b.date));
  db.migratedFromV1 = todayIso();
  return db;
}

// Pino: o antigo nível 3 (Tirar os pés da parede, índice 2) passou a 4 sub-níveis
// (3a–3d) e o pino livre passou do índice 3 para o 6. O Monteiro recomeça no 3a.
// Registos antigos do nível 3 ficam marcados (prev) e não contam para subir.
function migrateHsSplit(d) {
  d.cali ||= {}; d.cali.hs = 2;
  const remap = (lv) => (lv === 3 ? 6 : lv);
  for (const x of (d.caliLog || {}).hs || []) { if (x.level === 2) x.prev = 'Tirar os pés da parede'; x.level = remap(x.level); }
  for (const e of d.homeLog || []) for (const it of e.items || []) if (it.key === 'handstand') { if (it.level === 2) it.prev = 'Tirar os pés da parede'; it.level = remap(it.level); }
  for (const e of d.homeLog || []) if (e.before && e.before.handstand) e.before.handstand.level = remap(e.before.handstand.level);
  if (d.homeProg && d.homeProg.handstand) d.homeProg.handstand = { level: 2, target: null };
  for (const dr of Object.values(d.drafts || {})) if (dr && dr.cali) delete dr.cali.hs;
  for (const n of Object.values(d.night || {})) if (n && n.cali && n.cali.hs && !n.cali.hs.sets.some((x) => x.done)) delete n.cali.hs;
  for (const h of Object.values(d.homeDraft || {})) if (h && h.items && h.items.handstand) delete h.items.handstand;
  d.hsSplit = 1;
}
// L-sit: entrou o nível «Uma perna esticada, alternando» (índice 3) e o L-sit
// completo passou do índice 3 para o 4. Quem já lá estava continua no L-sit completo.
function migrateLsitSplit(d) {
  const up = (o) => { if (o && o.level === 3) o.level = 4; };
  if (d.cali && d.cali.lsit === 3) d.cali.lsit = 4;
  ((d.caliLog || {}).lsit || []).forEach(up);
  for (const s of d.sessions || []) (s.cali || []).filter((k) => k.key === 'lsit').forEach(up);
  for (const dr of Object.values(d.drafts || {})) up(((dr || {}).cali || {}).lsit);
  up((d.homeProg || {}).lsit);
  for (const e of d.homeLog || []) { (e.items || []).filter((x) => x.key === 'lsit').forEach(up); up((e.before || {}).lsit); }
  for (const h of Object.values(d.homeDraft || {})) up(((h || {}).items || {}).lsit);
  d.lsitSplit = 1;
}
// Natal/Ano Novo de 2026 (pedido do Monteiro), aplicado uma vez aos dados que já existiam:
// plano 1 até 3 jan e plano 2 a 4 jan; Push a 28 dez e Pull a 29 dez; 30 dez – 3 jan sem
// ginásio; os dias 23–27 dez sem treino não contam como falhados.
// Versão 2 (28 dez): a versão 1 propunha Push/Pull/Legs para 27–29 dez. Volta a correr em
// quem já tinha a 1, sem mexer nos dias com treino feito ou começado.
function migrateXmas26(d) {
  d.xmas26 = 2;
  const start = (d.settings || {}).startDate, next = '2027-01-04';
  if (!start || start >= next) return;
  d.planStarts = { ...(d.planStarts || {}), 1: next };
  if (d.plans && d.plans[1]) {
    if ((d.sessions || []).some((x) => x.plan === 2)) d.plans[1].start = next;
    else delete d.plans[1]; // ainda sem treinos: é gerado a 4 jan, com o balanço do plano 1 completo
  }
  if (d.balanceSeen) delete d.balanceSeen[0]; // o plano 1 ainda não acabou
  const trained = (iso) => (d.sessions || []).some((x) => x.date === iso)
    || Object.values(d.drafts || {}).some((x) => x && x.date === iso && (x.entries || []).some((e) => e.sets.some((y) => y.done)));
  const off = new Set(d.off || []);
  for (const iso of ['2026-12-23', '2026-12-24', '2026-12-25', '2026-12-26', '2026-12-27', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03']) if (!trained(iso)) off.add(iso);
  d.dayPlan = { ...(d.dayPlan || {}) };
  if (!trained('2026-12-27')) delete d.dayPlan['2026-12-27'];
  for (const [iso, t] of [['2026-12-28', 3], ['2026-12-29', 4]]) if (!trained(iso)) { d.dayPlan[iso] = t; off.delete(iso); }
  // «Juntar os dois» respondido hoje com as propostas antigas: ia aparecer no Pull de terça
  if (!trained('2026-12-28') && d.overrides) delete d.overrides['2026-12-28|4'];
  d.off = [...off].sort();
}
// Níveis de calistenia que mudaram de sítio (dados guardados ou cópias de segurança antigas)
function migrateLevels(d) {
  if (!d.hsSplit) migrateHsSplit(d);
  if (!d.lsitSplit) migrateLsitSplit(d);
  if ((d.xmas26 || 0) < 2) migrateXmas26(d);
  return d;
}
// Nome do nível para mostrar: '3a', '3b'… quando o nível tem label, senão o número
const lvlNo = (levels, i) => (levels[i] && levels[i].label) || String(i + 1);
const lvlTop = (levels) => lvlNo(levels, levels.length - 1);

// Dados guardados ou importados (v1, v2 ou v3) → formato atual
function upgradeData(data) {
  if ((data.version || 1) < 2 && !data.plans) return upgradeOld(migrateV1(data)); // versão 1
  migrateLevels(data);
  const d = withDefaults(data);
  // Formato antigo: os planos atuais/futuros são refeitos em getPlan (histórico mantém-se)
  if ((data.version || 2) < DATA_VERSION) { for (const p of Object.values(d.plans || {})) delete p.rules; d.version = DATA_VERSION; }
  return upgradeOld(d);
}
// Acertos feitos uma vez em dados de versões anteriores
function upgradeOld(d) {
  // Versão anterior guardava o peso de uma caneleira (par fixo): passa a lista
  if (d.settings.ankleKg !== undefined) {
    const k = num(d.settings.ankleKg);
    if (!Array.isArray(d.settings.ankles) && k !== null) d.settings.ankles = k > 0 ? [k, k] : [];
    delete d.settings.ankleKg;
  }
  // O utilizador voltou a incluir as remadas com barra (só a dobradiça com carga lhe dói):
  // tira-as dos excluídos uma vez, se tiverem sido excluídas na app.
  if (!d.rowsBack) {
    const back = (n) => /row/i.test(n) && /barbell|t-bar|pendlay|yates|smith/i.test(n);
    d.excluded = (d.excluded || []).filter((n) => !back(n));
    for (const n of Object.keys(d.excludedWhy || {})) if (back(n)) delete d.excludedWhy[n];
    d.rowsBack = true;
  }
  // Dias sem ginásio passam a ter treino em casa: as reorganizações antigas da
  // semana (músculos passados para outros dias) saem desta semana em diante.
  if (!d.homeV) {
    const mon = isoDate(mondayOf(agora()));
    for (const k of Object.keys(d.overrides || {})) if (d.overrides[k].why === 'off' && k.split('|')[0] >= mon) delete d.overrides[k];
    d.homeV = 1;
  }
  return d;
}
function load() {
  let raw = null;
  try {
    raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return upgradeData(JSON.parse(raw));
    const old = localStorage.getItem(OLD_KEY);
    if (old) { const m = upgradeOld(migrateV1(JSON.parse(old))); localStorage.setItem(STORAGE_KEY, JSON.stringify(m)); return m; }
  } catch (e) {
    console.warn('Erro a ler dados', e);
    // Não perder o que lá estava: fica uma cópia antes de a app gravar por cima
    try { if (raw) localStorage.setItem(BROKEN_KEY, raw); } catch (e2) { /* sem espaço */ }
  }
  return upgradeOld(freshDb());
}
function save() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(db)); }
  catch (e) { toast('⚠️ Não foi possível guardar'); }
}
let db = load();

// ---------------------------------------------------------------------
// 2. Semanas e planos
// ---------------------------------------------------------------------
// O contador do plano PAUSA numa semana inteira sem treinos (já passada):
// essa semana não conta para as 4 semanas do plano.
let weeksCache = { key: '', set: new Set(), cal: null };
function trainedWeeks() {
  const key = `${db.sessions.length}|${(db.sessions[db.sessions.length - 1] || {}).date || ''}|${todayIso()}|${db.pauseFrom}|${db.settings.startDate}|${(db.off || []).join(',')}|${JSON.stringify(db.planStarts || {})}`;
  if (weeksCache.key !== key) weeksCache = { key, set: new Set(db.sessions.map((x) => isoDate(mondayOf(parseDate(x.date))))), cal: null };
  return weeksCache;
}
// Semana (segunda-feira) que não conta para o plano (depois de pauseFrom):
//  - já passada e sem nenhum treino (semana falhada), OU
//  - de segunda a sexta toda «sem ginásio»: só pausa se fizer parte de um período
//    com mais de 7 dias seguidos (até 7 dias, a semana conta normalmente, mesmo
//    sem treinos no ginásio; também vale para semanas futuras já marcadas).
function isSkippedWeek(mon) {
  const from = db.pauseFrom && db.pauseFrom > db.settings.startDate ? db.pauseFrom : db.settings.startDate;
  if (mon < from || trainedWeeks().set.has(mon)) return false;
  const week = [0, 1, 2, 3, 4].map((k) => addDays(mon, k));
  if (week.every(isOff)) { const long = offLongDays(); return week.some((d) => long.has(d)); }
  return mon < isoDate(mondayOf(agora()));
}
// Calendário dos planos, semana a semana: { idx: plano, w: semana do plano, skip: em pausa }.
// Um plano acaba ao fim de 4 semanas que contam, ou na data escolhida em db.planStarts.
function planWeek(mon) {
  const c = trainedWeeks();
  const cal = (c.cal ||= { map: {}, next: db.settings.startDate, idx: 0, n: 0 });
  for (let k = 0; cal.next <= mon && k < 3000; k++, cal.next = addDays(cal.next, 7)) {
    const forced = (db.planStarts || {})[cal.idx + 1];
    if (forced ? cal.next >= forced : cal.n >= WEEKS_PER_PLAN) { cal.idx++; cal.n = 0; }
    const skip = isSkippedWeek(cal.next);
    cal.map[cal.next] = { idx: cal.idx, w: cal.n + 1, skip };
    if (!skip) cal.n++;
  }
  return cal.map[mon] || { idx: 0, w: 1, skip: false };
}
const planWeekOf = (iso) => planWeek(isoDate(mondayOf(parseDate(iso))));
const planIndex = (iso = todayIso()) => planWeekOf(iso).idx;
const weekInPlan = (iso = todayIso()) => { const x = planWeekOf(iso); return Math.min(x.w, planWeeks(x.idx)); };
// 1.ª segunda-feira do plano idx (saltando as semanas em pausa)
function planStart(idx) {
  const forced = (db.planStarts || {})[idx];
  if (forced && planWeek(forced).idx === idx) return forced;
  let m = db.settings.startDate;
  for (let k = 0; k < 3000; k++, m = addDays(m, 7)) { const x = planWeek(m); if (!x.skip && x.idx >= idx) return m; }
  return m;
}
// Quantas semanas tem o plano: 4, ou as que couberem até à data escolhida para o plano seguinte
function planWeeks(idx) {
  const end = (db.planStarts || {})[idx + 1];
  if (!end) return WEEKS_PER_PLAN;
  let n = 0;
  for (let m = planStart(idx); m < end; m = addDays(m, 7)) if (!planWeek(m).skip) n++;
  return Math.max(1, n);
}
// Muda o início do plano idx (uma segunda-feira) ou, com null, volta às 4 semanas.
// O histórico e os pesos não mudam; um plano ainda sem treinos é gerado de novo na altura.
function setPlanStart(idx, mon) {
  db.planStarts = { ...(db.planStarts || {}) };
  if (mon) db.planStarts[idx] = mon; else delete db.planStarts[idx];
  if (db.plans[idx] && !db.sessions.some((x) => x.plan === idx + 1)) delete db.plans[idx];
  else if (db.plans[idx]) db.plans[idx].start = planStart(idx);
  if (planStart(idx) > todayIso() && db.balanceSeen) delete db.balanceSeen[idx - 1];
  save();
}
const planNames = (plan) => (plan ? Object.values(plan.days).flat().map((s) => s.name) : []);

// ---------------------------------------------------------------------
// REGRAS DOS COMPOSTOS PESADOS (validam cada plano antes de o mostrar)
//   Pernas: no máximo 1 composto pesado por dia.
//     Terça (Lower) = dobradiça da anca: o 1.º exercício é uma variante de
//       peso morto; nenhum agachamento.
//     Sexta (Legs) = agachamento: o 1.º exercício é uma variante de
//       agachamento; nenhum peso morto.
//     Nunca 2 variantes do mesmo padrão, nem agachamento + peso morto.
//   Tronco: no máximo 2 compostos pesados por dia, e nunca o mesmo
//     movimento pesado 2 vezes (ex. 2 supinos pesados).
// Se o plano gerado falhar, é gerado de novo.
// ---------------------------------------------------------------------
const RULES_VERSION = 18; // sobe quando as regras mudam: o plano atual é refeito
const LEG_PATTERNS = ['squat', 'hinge'];
const PATTERN_PT = { squat: 'agachamento', hinge: 'peso morto', hpress: 'supino', vpress: 'press de ombros', row: 'remada', vpull: 'puxada' };
const DAY_PATTERN = { 2: 'ham', 5: 'squat' }; // principal obrigatório: terça leg curl/pull-through, sexta agachamento
const LEG_DAYS = [2, 5];
// Padrão de movimento de um exercício composto (null = não é um dos padrões pesados)
function movePattern(ex) {
  if (!ex || ex.type !== 'Composto') return null;
  const g = ex.groups;
  if (g.includes('squat_heavy') || g.includes('quad_hyp')) return 'squat';
  if (g.includes('hinge')) return 'hinge';
  if (g.includes('press_heavy') || g.includes('chest_hyp')) return 'hpress';
  if (g.includes('shoulder_press')) return 'vpress';
  if (g.includes('row_heavy') || g.includes('row')) return 'row';
  if (g.includes('vpull_heavy') || g.includes('vpull')) return 'vpull';
  return null;
}
// É um composto pesado? Pernas: qualquer agachamento/peso morto com carga
// (barra, Smith, máquina, halteres). Tronco: só as vagas de força (uma remada
// com barra de hipertrofia, 8–12 reps, não conta como composto pesado).
function heavyPattern(slot) {
  const ex = LIB[slot.name], p = movePattern(ex);
  if (!p) return null;
  if (ex.light) return null; // compostos leves (goblet, Bulgarian split squat)
  if (LEG_PATTERNS.includes(p)) return ['Peso corporal', 'Polia'].includes(ex.equip) ? null : p;
  return slot.role === 'forca' ? p : null;
}
// Devolve a lista de regras que o dia não cumpre (vazia = dia válido)
function dayProblems(dow, slots) {
  const errs = [];
  const heavy = slots.map((s) => ({ s, p: heavyPattern(s) })).filter((x) => x.p);
  const legs = heavy.filter((x) => LEG_PATTERNS.includes(x.p));
  const trunk = heavy.filter((x) => !LEG_PATTERNS.includes(x.p));
  if (legs.length > 1) errs.push(`mais de 1 composto pesado de pernas (${legs.map((x) => x.s.name).join(', ')})`);
  if (trunk.length > 2) errs.push(`mais de 2 compostos pesados de tronco (${trunk.map((x) => x.s.name).join(', ')})`);
  const seen = new Set();
  for (const { p } of heavy) { if (seen.has(p)) errs.push(`2 exercícios pesados de ${PATTERN_PT[p]}`); seen.add(p); }
  const want = DAY_PATTERN[dow];
  // Core: um exercício de estabilidade da coluna, ou o L-sit da calistenia nesse dia (nunca os dois)
  const coreSlots = slots.filter((s) => (exOf(s).groups || []).includes('core_stab'));
  const caliCore = caliOfDay(dow).some((c) => c.muscles.includes('abs'));
  if (want && !coreSlots.length && !caliCore) errs.push('falta um exercício de estabilidade da coluna (dead bug, prancha RKC, ab wheel…)');
  if (caliCore && coreSlots.length) errs.push(`o core deste dia é o L-sit, no fim do treino: sem ${coreSlots.map((s) => s.name).join(', ')}`);
  if (want === 'ham') {
    if (!slots.length || !(exOf(slots[0]).groups || []).includes('ham_main') || slots[0].role !== 'forca') errs.push('o exercício principal tem de ser um leg curl pesado (deitado ou sentado)');
    if (slots.some((s) => movePattern(LIB[s.name]) === 'squat' && !exOf(s).light)) errs.push('não pode ter agachamento pesado neste dia');
    if (slots.filter((s) => exOf(s).light).length > 1) errs.push('no máximo 1 composto leve de quadríceps');
  }
  if (want === 'squat') {
    if (!slots.length || heavyPattern(slots[0]) !== 'squat') errs.push('o exercício principal tem de ser uma variante de agachamento');
    if (slots.some((s) => movePattern(LIB[s.name]) === 'hinge')) errs.push('não pode ter peso morto neste dia');
  }
  // Abdução/adução: no máximo 1 das duas por dia, com 2–3 séries
  const hip = slots.filter((s) => ['abductors', 'adductors'].includes((exOf(s).muscles || [])[0]));
  if (hip.length > 1) errs.push('abdução e adução no mesmo dia (no máximo 1)');
  if (hip.some((s) => s.sets && (s.sets < 2 || s.sets > 3))) errs.push('abdução/adução com 2–3 séries');
  if (hip.some((s) => s.drop)) errs.push('abdução/adução nunca com dropset');
  // Sem isolamentos de glúteos
  if (slots.some((s) => (exOf(s).muscles || [])[0] === 'glutes' && exOf(s).type === 'Isolamento')) errs.push('sem isolamentos de glúteos');
  // Gémeos e core só nos dias de pernas
  if (!LEG_DAYS.includes(dow) && slots.some((s) => ['calves', 'abs', 'obliques'].includes((exOf(s).muscles || [])[0])))
    errs.push('gémeos e core só nos dias de pernas');
  // Nunca 2 variações do mesmo movimento no mesmo dia
  const fams = slots.map((s) => movementFamily(s.name));
  const dupFam = fams.find((f, j) => f && fams.indexOf(f) !== j);
  if (dupFam) errs.push(`2 variações do mesmo movimento (${slots.filter((s) => movementFamily(s.name) === dupFam).map((s) => s.name).join(' + ')})`);
  errs.push(...balanceProblems(dow, slots));
  errs.push(...setsArmsChestProblems(dow, slots));
  const sorted = sortDay(slots);
  const k = sorted.findIndex((x, j) => x !== slots[j]);
  if (k >= 0) errs.push(`ordem: ${sorted[k].name} tem de vir antes de ${slots[k].name}`);
  if (slots.some((s) => BANNED.test(s.name))) errs.push('exercício proibido');
  if (new Set(slots.map((s) => s.name)).size !== slots.length) errs.push('exercício repetido');
  return errs;
}

// ---------------------------------------------------------------------
// EQUILÍBRIO DOS TREINOS DE TRONCO + séries por treino
//   Push (quarta): 2 pressões compostas (o press de peito e, logo a seguir, os dips
//     na barra da calistenia); ≥1 isolamento de peito; ≥1 lateral de ombro (até 3 séries); tríceps = 1 isolamento de ≤3 séries ou 2 de 2.
//   Pull (quinta): máx. 2 puxadas/remadas compostas; ≥1 deltoide
//     posterior; máx. 2 exercícios de bíceps.
//   Upper (segunda): 1.º uma pressão de força, 2.º uma puxada VERTICAL de
//     força, 3.º uma remada composta de hipertrofia (barra, T-bar, sentada…), depois
//     2–3 isolamentos (peito/ombro/braços); empurrar ≈ puxar.
//   Séries: hipertrofia/força ≥3; 2 séries só em volume no fim (máx. 2).
//   Peito: se a pressão principal é inclinada, o isolamento é plano ou de
//     cima para baixo (e vice-versa).
//   Braços: o 1.º (ou único) exercício de bíceps/tríceps do dia trabalha o
//     músculo todo; variantes parciais só como 2.º. Na semana: tríceps
//     acima da cabeça + tríceps de empurrar para baixo/básico.
//   Todos: 15–18 séries por treino.
// ---------------------------------------------------------------------
const MIN_SETS = 15, MAX_SETS = 18;
const MAX_LATERAL = 3; // ombro lateral: no máximo 3 séries por exercício (2026-12-28, pedido do Monteiro)

// "Família" do movimento: 2 exercícios da mesma família no mesmo dia são
// 2 variações do mesmo movimento (ex. Leg Extension + Single-Leg Leg Extension).
const FAMILIES = [
  [/leg extension/i, 'extensão de pernas'], [/lying leg curl/i, 'leg curl deitado'], [/seated leg curl/i, 'leg curl sentado'],
  [/standing leg curl/i, 'leg curl de pé'], [/straight-arm/i, 'pullover na polia'], [/pulldown/i, 'puxada'], [/pull-?up|chin-?up/i, 'elevações'],
  [/pushdown/i, 'pushdown'], [/overhead.*triceps|triceps.*overhead/i, 'extensão de tríceps acima da cabeça'], [/hammer/i, 'curl martelo'],
  [/preacher/i, 'curl no banco Scott'], [/upright row/i, 'remada alta'], [/lateral raise/i, 'elevação lateral'],
  [/rear delt|reverse.*fly|face pull/i, 'deltoide posterior'], [/fly|crossover|pec deck/i, 'abertura de peito'], [/calf/i, 'gémeos'],
  [/crunch/i, 'crunch'], [/side bend/i, 'inclinação lateral'], [/squat/i, 'agachamento'], [/bench press|chest press/i, 'supino'],
  [/shoulder press|military|overhead press|arnold/i, 'press de ombros'], [/row/i, 'remada'], [/hyperextension/i, 'hiperextensão'],
  [/abduction/i, 'abdução'], [/adduction/i, 'adução'],
];
const movementFamily = (name) => { const f = FAMILIES.find(([re]) => re.test(name)); return f ? f[1] : null; };
const HOLD_SECS = [15, 40]; // exercícios isométricos (pranchas difíceis): segundos em vez de reps, sem RIR
const isHold = (name) => !!(LIB[name] || {}).hold;
// Intervalo da vaga: segundos se for por tempo, senão as reps do molde
const slotRange = (name, reps) => (isHold(name) ? HOLD_SECS : reps);
// Core por níveis: não volta a variantes que já ficaram fáceis (outgrown) e
// as avançadas (ab wheel de pé) só aparecem depois de chegares lá.
function coreLevelOk(e) {
  const st = db.exercises || {};
  if ((st[e.name] || {}).outgrown) return false;
  if (!e.advanced) return true;
  return !!st[e.name] || LIBRARY.some((x) => x.next === e.name && (st[x.name] || {}).outgrown);
}
const repUnit = (name) => ((LIB[name] || {}).hold ? 's' : 'reps');

// ORDEM NO TREINO: compostos pesados → outros compostos dos padrões principais
// → isolamentos de músculos grandes → músculos pequenos → lombar → core.
// (ex. nunca tríceps antes de dips ou supino). Empates: compostos antes de
// isolamentos, depois a ordem do molde.
// EMPURRAR ↔ PUXAR (2026-12-21): os exercícios de empurrar (peito, ombros, tríceps,
// quadríceps) e de puxar (dorsais, costas, deltoide posterior, bíceps, posteriores)
// alternam, ex. press de peito → puxada → fly → remada → tríceps → bíceps. Dentro de
// cada lado a ordem acima mantém-se, por isso os compostos de cada músculo vêm
// sempre antes dos isolamentos desse músculo. Gémeos, lombar e core ficam no fim.
// No Push e no Pull (só um lado) fica a ordem de sempre.
const BIG_MUSCLES = ['chest', 'lats', 'upperback', 'quads', 'hamstrings', 'glutes'];
function orderKey(slot) {
  const ex = LIB[slot.name] || RETIRED[slot.name];
  if (!ex) return 3;
  const m = (ex.muscles || [])[0];
  if (m === 'abs' || m === 'obliques') return 5;
  if (heavyPattern(slot)) return 0;
  if (m === 'lowerback') return 4;
  if (ex.type === 'Composto' && movePattern(ex) && !ex.light) return 1;
  return BIG_MUSCLES.includes(m) ? 2 : 3;
}
const SIDE_OF = {
  chest: 'push', shoulders: 'push', triceps: 'push', quads: 'push',
  lats: 'pull', upperback: 'pull', rear: 'pull', biceps: 'pull', traps: 'pull', forearms: 'pull', hamstrings: 'pull',
};
const sideOf = (slot) => SIDE_OF[((LIB[slot.name] || RETIRED[slot.name] || {}).muscles || [])[0]] || null;
function sortDay(slots) {
  const comp = (s) => ((LIB[s.name] || RETIRED[s.name] || {}).type === 'Composto' ? 0 : 1);
  const ranked = slots.map((s, j) => [orderKey(s), comp(s), j, s])
    .sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]);
  const lists = { push: [], pull: [] }, rest = [];
  for (const x of ranked) { const sd = sideOf(x[3]); (sd ? lists[sd] : rest).push(x); }
  // Começa pelo lado do exercício principal: força primeiro, depois o mais pesado, depois o molde
  const before = (a, b) => (a[3].role !== 'forca') - (b[3].role !== 'forca') || a[0] - b[0] || a[2] - b[2];
  const out = [];
  let last = null;
  while (lists.push.length || lists.pull.length) {
    let next;
    if (!lists.pull.length) next = 'push';
    else if (!lists.push.length) next = 'pull';
    else if (last) next = last === 'push' ? 'pull' : 'push';      // alterna
    else next = before(lists.push[0], lists.pull[0]) <= 0 ? 'push' : 'pull'; // começa pelo mais pesado
    out.push(lists[next].shift()[3]); last = next;
  }
  return [...out, ...rest.map((x) => x[3])]; // gémeos, abdução/adução, lombar e core no fim
}
const exOf = (s) => LIB[s.name] || {};
const isPressComp = (e) => e.type === 'Composto' && (['hpress', 'vpress'].includes(movePattern(e)) || (e.muscles || [])[0] === 'triceps');
const isPullComp = (e) => ['row', 'vpull'].includes(movePattern(e));
const isChestIso = (e) => e.type === 'Isolamento' && (e.groups || []).includes('chest_hyp');
const isLateral = (e) => (e.groups || []).includes('lateral');
const isRearDelt = (e) => (e.groups || []).includes('rear_delt');
const isTricepsIso = (e) => e.type === 'Isolamento' && (e.muscles || [])[0] === 'triceps';
const isBiceps = (e) => (e.muscles || [])[0] === 'biceps';
const isVertPull = (e) => e.type === 'Composto' && (e.groups || []).includes('vpull_heavy') && !/row/i.test(e.name);
const isHypRow = (e) => e.type === 'Composto' && (e.groups || []).includes('row_hyp');
// BRAÇOS: variantes parciais (não trabalham o músculo todo) só como 2.º exercício
const PARTIAL_ARM = /reverse-grip.*pushdown|kickback|hammer|reverse.*curl|concentration|zottman/i;
const isArm = (e) => ['biceps', 'triceps'].includes((e.muscles || [])[0]) && e.type === 'Isolamento';
const isPartialArm = (e) => isArm(e) && PARTIAL_ARM.test(e.name);
const TRI_OVERHEAD = /overhead.*triceps|triceps.*overhead/i;          // cabeça longa (acima da cabeça)
const TRI_PUSHDOWN = /pushdown|lying triceps|skull|dip/i;              // empurrar para baixo / básicos
const isTriOverhead = (e) => (e.muscles || [])[0] === 'triceps' && TRI_OVERHEAD.test(e.name);
const isTriPushdown = (e) => (e.muscles || [])[0] === 'triceps' && TRI_PUSHDOWN.test(e.name) && !isPartialArm(e);
// ÂNGULO DO PEITO: inclinado vs plano/de cima para baixo (declinado, crossover)
const chestAngle = (e) => (/incline|low-to-high/i.test(e.name) ? 'inclinado' : 'plano');
// Regras de séries, peito e braços dentro de um dia
function setsArmsChestProblems(dow, slots) {
  const errs = [];
  // Séries: hipertrofia e força ≥3; 2 séries só em volume, no fim; prefere menos exercícios de 3
  slots.forEach((s, j) => {
    if (!s.sets) return;
    if (s.role !== 'volume' && s.sets < 3) errs.push(`${s.name}: ${ROLES[s.role] ? ROLES[s.role].label.toLowerCase() : s.role} com menos de 3 séries`);
    if (s.sets < 2) errs.push(`${s.name}: menos de 2 séries`);
    if (isLateral(exOf(s)) && s.sets > MAX_LATERAL) errs.push(`${s.name}: ombro lateral com no máximo ${MAX_LATERAL} séries`);
    if (s.sets === 2 && slots.slice(j + 1).some((x) => x.role !== 'volume')) errs.push(`${s.name}: 2 séries só em exercícios de volume no fim`);
  });
  if (slots.filter((s) => s.sets === 2).length > 2) errs.push('demasiados exercícios de 2 séries (prefere 3 séries)');
  // Peito: a pressão principal e o isolamento com ângulos diferentes
  const exs = slots.map(exOf);
  const mainChest = exs.find((e) => e.type === 'Composto' && (e.muscles || [])[0] === 'chest');
  if (mainChest) for (const e of exs.filter(isChestIso)) {
    if (chestAngle(e) === chestAngle(mainChest)) errs.push(`peito: ${mainChest.name} e ${e.name} são os dois ${chestAngle(e) === 'inclinado' ? 'inclinados' : 'planos/de cima para baixo'}`);
  }
  // Braços: o 1.º exercício de cada músculo trabalha o músculo todo
  for (const m of ['biceps', 'triceps']) {
    const first = exs.find((e) => isArm(e) && e.muscles[0] === m);
    if (first && isPartialArm(first)) errs.push(`${first.name} é uma variante parcial: só pode ser o 2.º exercício de ${MUSCLE_PT[m].toLowerCase()}`);
  }
  return errs;
}
// Regras da semana: tríceps acima da cabeça + tríceps de empurrar para baixo/básico
// Press principal de peito do dia: o 1.º composto de peito
const mainChestOf = (slots) => (slots || []).find((s) => { const e = exOf(s); return e.type === 'Composto' && (e.muscles || [])[0] === 'chest'; });
function weekRuleProblems(plan) {
  const all = [1, 2, 3, 4, 5].flatMap((d) => (plan.days[d] || []).map(exOf));
  const errs = [];
  // Peito na semana: principal de segunda (Upper) e de quarta (Push) com ângulos diferentes
  const mon = mainChestOf(plan.days[1]), wed = mainChestOf(plan.days[3]);
  if (mon && wed && chestAngle(exOf(mon)) === chestAngle(exOf(wed)))
    errs.push(`peito: ${mon.name} (segunda) e ${wed.name} (quarta) são os dois ${chestAngle(exOf(mon)) === 'inclinado' ? 'inclinados' : 'planos'}`);
  if (!all.some(isTriOverhead)) errs.push('falta tríceps acima da cabeça na semana (cabeça longa)');
  if (!all.some(isTriPushdown) && !CALI.some((c) => c.gym && c.dips)) errs.push('falta tríceps de empurrar para baixo (pushdown, skull crusher ou dips) na semana');
  return errs;
}
const PUSH_MUSCLES = ['chest', 'shoulders', 'triceps'], PULL_MUSCLES = ['lats', 'upperback', 'rear', 'biceps'];
function balanceProblems(dow, slots) {
  const errs = [];
  const exs = slots.map(exOf);
  const count = (f) => exs.filter(f).length;
  const total = slots.reduce((t, s) => t + (s.sets || 0), 0);
  // A calistenia conta para o mínimo; para o máximo só a que faz de exercício do treino
  // (os dips na barra, 2.ª pressão do Push)
  const cali = caliSetsOf(dow), inside = caliOfDayAt(dow, 'press').reduce((t, c) => t + caliLvl(c.key).sets, 0);
  if (slots.every((s) => s.sets) && (total + cali < MIN_SETS || total + inside > MAX_SETS)) errs.push(`tem ${total}${cali ? ` + ${cali} de calistenia` : ''} séries (tem de ficar entre ${MIN_SETS} e ${MAX_SETS})`);
  if (dow === 2 || dow === 5) return errs;
  // Tríceps e bíceps (em todos os dias de tronco)
  const tri = slots.filter((s) => isTricepsIso(exOf(s)));
  if (dow === 3 && caliOfDay(3).some((c) => c.dips)) {
    // Push com dips na barra (calistenia): 1 tríceps acima da cabeça (até 3 séries)
    if (tri.length !== 1 || tri[0].sets > 3 || !isTriOverhead(exOf(tri[0])))
      errs.push('o Push tem 1 tríceps acima da cabeça (até 3 séries); os dips na barra fazem de tríceps de empurrar');
  } else if (dow === 3) {
    // Push: 2 tríceps de 3 séries, 1 acima da cabeça + 1 de empurrar para baixo
    if (tri.length !== 2 || tri.some((s) => s.sets > 3) || !tri.some((s) => isTriOverhead(exOf(s))) || !tri.some((s) => isTriPushdown(exOf(s))))
      errs.push('o Push tem 2 tríceps: 1 acima da cabeça + 1 de empurrar para baixo (até 3 séries cada)');
  } else if (tri.length > 2 || (tri.length === 2 && tri.some((s) => s.sets > 2)) || (tri.length === 1 && tri[0].sets > 3)) errs.push('tríceps a mais (1 isolamento até 3 séries, ou 2 de 2 séries)');
  const shoulderPress = slots.filter((s) => (exOf(s).groups || []).includes('shoulder_press'));
  if (count(isBiceps) > 2) errs.push('mais de 2 exercícios de bíceps');
  if (dow === 3) {
    if (!exs[0] || (exs[0].muscles || [])[0] !== 'chest' || exs[0].type !== 'Composto' || slots[0].role !== 'forca') errs.push('o 1.º exercício tem de ser um press de peito de força');
    if (count(isPressComp) > 1) errs.push('só 1 press composto no Push: a 2.ª pressão são os dips na barra');
    if (shoulderPress.length) errs.push('sem press de ombros no Push');
    if (!count(isChestIso)) errs.push('falta um isolamento de peito');
    if (!count(isLateral)) errs.push('falta um exercício de ombro lateral');
  }
  if (dow === 4) {
    if (!exs[0] || !isPullComp(exs[0])) errs.push('o 1.º exercício tem de ser uma puxada/remada composta');
    if (count(isPullComp) > 2) errs.push('mais de 2 puxadas/remadas compostas');
    if (!count(isRearDelt)) errs.push('falta um exercício de deltoide posterior');
  }
  if (dow === 1) {
    if (!exs[0] || !isPressComp(exs[0]) || slots[0].role !== 'forca') errs.push('o 1.º exercício tem de ser uma pressão de força');
    if (!exs[1] || !isVertPull(exs[1]) || slots[1].role !== 'forca') errs.push('o 2.º exercício tem de ser uma puxada vertical de força');
    // Depois do press e da puxada: 1 remada composta de hipertrofia (alterna com o
    // empurrar: press → puxada → fly ou press de ombros → remada → braços)
    const rest = slots.slice(2);
    const rows = rest.filter((s) => isHypRow(exOf(s)) && s.role === 'hiper');
    if (rows.length !== 1) errs.push('o Upper tem 1 remada composta de hipertrofia');
    // Press de ombros (sentado, com encosto) só quando o press de peito é plano
    const sp = shoulderPress.length;
    if (sp > 1) errs.push('mais de 1 press de ombros');
    if (sp && (!exs[0] || chestAngle(exs[0]) !== 'plano')) errs.push('press de ombros só quando o press de peito é plano');
    const iso = rest.filter((s) => s !== rows[0] && !(exOf(s).groups || []).includes('shoulder_press')).map(exOf);
    if (iso.some((e) => isPressComp(e) || isPullComp(e))) errs.push('além da remada (e do press de ombros) só isolamentos');
    if (iso.length < 2 || iso.length > 3) errs.push('o Upper tem de acabar com 2–3 isolamentos');
    if (iso.some((e) => !['chest', 'shoulders', 'biceps', 'triceps'].includes((e.muscles || [])[0]))) errs.push('os isolamentos do Upper são de peito, ombro ou braços');
    const side = (list) => slots.filter((s) => list.includes((exOf(s).muscles || [])[0])).reduce((t, s) => t + (s.sets || 0), 0);
    if (Math.abs(side(PUSH_MUSCLES) - side(PULL_MUSCLES)) > 3) errs.push('desequilíbrio entre empurrar e puxar');
  }
  return errs;
}

// ---------------------------------------------------------------------
// VOLUME SEMANAL: cada grupo muscular 10–20 séries por semana.
// Músculo principal conta a série inteira; músculos secundários dos
// compostos contam meia série. Cada exercício conta no máximo 1 vez por
// grupo (ex. ombros + deltoide posterior = Ombros).
// ---------------------------------------------------------------------
const VOL_GROUPS = {
  Peito: ['chest'], Costas: ['lats', 'upperback', 'traps'], Ombros: ['shoulders', 'rear'],
  Bíceps: ['biceps'], Tríceps: ['triceps'], Quadríceps: ['quads'], Posteriores: ['hamstrings'],
  Glúteos: ['glutes', 'abductors'], Gémeos: ['calves'], Core: ['abs', 'obliques', 'lowerback'],
};
const VOL_MIN = 10, VOL_MAX = 20;
// Gémeos e core só nos dias de pernas: sem passar das 18 séries por treino,
// o mínimo que cabe é 6 por semana (escolha do utilizador a confirmar).
// Glúteos: trabalhados pelos agachamentos, split squats e curls; sem mínimo de séries diretas.
const VOL_MIN_OF = { Gémeos: 6, Core: 6, Glúteos: 0 };
const volMin = (g) => VOL_MIN_OF[g] ?? VOL_MIN;
const VOL_OF = Object.fromEntries(Object.entries(VOL_GROUPS).flatMap(([g, ms]) => ms.map((m) => [m, g])));
function exerciseVolume(name) {
  const ex = LIB[name] || RETIRED[name];
  const credit = {};
  if (!ex) return credit;
  for (const m of ex.muscles || []) if (VOL_OF[m]) credit[VOL_OF[m]] = 1;
  if (ex.type === 'Composto') for (const m of ex.sec || []) if (VOL_OF[m] && !credit[VOL_OF[m]]) credit[VOL_OF[m]] = 0.5;
  return credit;
}
// ---------------------------------------------------------------------
// CALISTENIA (CALI em extras.js): progressões por níveis feitas antes, a meio ou
// no fim do treino (ginásio) ou ao fim de semana em casa (pino).
//   db.cali[key]    = nível atual (índice)
//   db.caliLog[key] = [{ date, level, sets: [reps ou s], met, posture }]
// Meta cumprida = todas as séries com reps/tempo ≥ meta. 2 sessões
// seguidas com a meta cumprida → sugere o nível seguinte. Nos níveis com
// posture (L-sit) só sobe quem marcar «Mantive a postura».
// ---------------------------------------------------------------------
const CALI_BY = Object.fromEntries(CALI.map((c) => [c.key, c]));
function caliOfDay(dow) { return CALI.filter((c) => c.gym && c.days.includes(dow)); }
// Onde fica no treino: 'start' (logo depois do aquecimento), 'press' (logo a seguir ao 1.º
// press de peito: os dips na barra, 2026-12-28) ou 'end' (depois do último exercício)
const caliAt = (c) => c.at || 'start';
const caliOfDayAt = (dow, at) => caliOfDay(dow).filter((c) => caliAt(c) === at);
function caliLevel(key) { const c = CALI_BY[key]; return Math.max(0, Math.min(((db && db.cali) || {})[key] || 0, c.levels.length - 1)); }
function caliLvl(key, level = caliLevel(key)) { return CALI_BY[key].levels[level]; }
function caliSetsOf(dow) { return caliOfDay(dow).reduce((t, c) => t + caliLvl(c.key).sets, 0); }
// Séries contam como num composto: músculos principais 1, secundários ½
function caliCredit(c) {
  const credit = {};
  for (const m of c.muscles) if (VOL_OF[m]) credit[VOL_OF[m]] = 1;
  for (const m of c.sec || []) if (VOL_OF[m] && !credit[VOL_OF[m]]) credit[VOL_OF[m]] = 0.5;
  return credit;
}
// Fadiga: quanto uma série de calistenia pesa no músculo principal de um exercício
function caliOverlap(c, ex) {
  const m = ((ex || {}).muscles || [])[0];
  if (!m) return 0;
  return c.muscles.includes(m) ? 1 : (c.sec || []).includes(m) ? 0.5 : 0;
}
// Depois de quantos exercícios entra a calistenia do meio do treino (null = não há nesse dia)
const caliPressPos = (dow, slots) => { const c = caliOfDayAt(dow, 'press')[0]; return c ? caliPos(c, slots.map((s) => s.name)) : null; };
// Quantos exercícios do treino vêm antes desta calistenia (names = exercícios do dia, por ordem)
function caliPos(c, names) {
  const at = caliAt(c);
  if (at === 'start') return 0;
  if (at === 'end') return names.length;
  const i = names.findIndex((n) => { const e = LIB[n] || RETIRED[n] || {}; return e.type === 'Composto' && (e.muscles || [])[0] === 'chest'; });
  return i >= 0 ? i + 1 : Math.min(1, names.length); // sem press de peito: depois do 1.º exercício, nunca a frio
}
// Séries de calistenia que cansam o músculo do exercício i; setsOf(c) = séries feitas/planeadas.
// Só a que vem ANTES dele: os dips não cansam o press que os antecede, nem o L-sit (no fim) nenhum.
function caliPrior(dow, names, i, setsOf = (c) => caliLvl(c.key).sets) {
  const ex = LIB[names[i]] || RETIRED[names[i]];
  return caliOfDay(dow).filter((c) => caliAt(c) !== 'end' && caliPos(c, names) <= i).reduce((t, c) => t + caliOverlap(c, ex) * setsOf(c), 0);
}
// E ao contrário: séries do músculo principal da calistenia feitas antes dela no treino
// (ex. dips depois de 4 séries de press de peito = 4)
function caliBefore(c, names, setsOf) {
  const n = caliPos(c, names), ex = { muscles: [c.muscles[0]] };
  return names.slice(0, n).reduce((t, x, j) => t + overlapOf(LIB[x] || RETIRED[x], ex) * setsOf(j), 0);
}
const caliMet = (lvl, vals) => vals.length >= lvl.sets && vals.every((v) => v >= lvl.target);
function caliRecord(key, date, level, vals, posture = false, prior = 0) {
  const log = ((db.caliLog ||= {})[key] ||= []).filter((x) => x.date !== date);
  if (vals.length) log.push({ date, level, sets: vals, met: caliMet(caliLvl(key, level), vals), ...(posture ? { posture: true } : {}), ...(prior ? { prior } : {}) });
  log.sort((a, b) => a.date.localeCompare(b.date));
  db.caliLog[key] = log;
}
// Estado da progressão: pronto para subir? bloqueado por outra parte?
function caliStatus(key) {
  const c = CALI_BY[key], level = caliLevel(key), lvl = c.levels[level];
  const log = (db.caliLog || {})[key] || [];
  const last2 = log.slice(-2);
  const met2 = last2.length === 2 && last2.every((x) => x.level === level && x.met && !x.prev);
  const ready = met2 && (!lvl.posture || last2.every((x) => x.posture));
  const next = c.levels[level + 1] || null;
  const needs = next && next.needs ? CALI_BY[next.needs] : null;
  const blocked = needs && caliLevel(needs.key) < needs.levels.length - 1 ? needs : null;
  // Tempo cumprido 2 vezes, mas sem a postura marcada nas duas: não sobe
  const noPosture = met2 && !ready;
  return { c, level, lvl, next, ready, noPosture, blocked, last: log[log.length - 1] || null };
}
// Postura marcada neste nível? Vale a sessão de hoje (st, com séries feitas) ou, sem ela, a última registada.
const POSTURE_ERR = (lvl) => `Para subir, marca «Mantive a postura» (${lvl.posture}) numa sessão deste nível.`;
function caliPostureOk(key, st = null) {
  const level = caliLevel(key);
  if (!caliLvl(key).posture) return true;
  if (st && st.level === level && st.sets.some((x) => x.done)) return !!st.posture;
  const log = ((db.caliLog || {})[key] || []).filter((x) => x.level === level);
  return !!(log.length && log[log.length - 1].posture);
}
function caliSetLevel(key, level, st = null) {
  const c = CALI_BY[key];
  level = Math.max(0, Math.min(level, c.levels.length - 1));
  const nx = c.levels[level];
  if (nx.needs && level > caliLevel(key)) {
    const n = CALI_BY[nx.needs];
    if (caliLevel(n.key) < n.levels.length - 1) return `Primeiro, ${n.title.toLowerCase()} no último nível (${n.levels[n.levels.length - 1].name}).`;
  }
  if (level > caliLevel(key)) {
    if (level > caliLevel(key) + 1 && c.levels[level - 1].posture) return 'Sobe um nível de cada vez.';
    if (!caliPostureOk(key, st)) return POSTURE_ERR(caliLvl(key));
  }
  (db.cali ||= {})[key] = level;
  return null;
}
const caliDose = (lvl) => `${lvl.sets} × ${lvl.from ? `${lvl.from}–` : ''}${lvl.target} ${lvl.unit === 's' ? 's' : 'reps'}`;
const caliUnit = (lvl) => (lvl.unit === 's' ? 's' : 'reps');
// Séries de um registo (no treino: draft.cali; em casa: db.night[iso].cali), refeitas se o nível mudou
function caliState(holder, key) {
  const level = caliLevel(key), lvl = caliLvl(key, level);
  holder.cali ||= {};
  let st = holder.cali[key];
  if (!st || (st.level !== level && !st.sets.some((x) => x.done))) st = holder.cali[key] = { level, sets: [] };
  while (st.sets.length < lvl.sets) st.sets.push({ v: '', done: false });
  return st;
}
const caliVals = (st) => st.sets.filter((x) => x.done).map((x) => num(x.v) ?? 0);

function weeklyVolume(plan, dows = [1, 2, 3, 4, 5]) {
  const v = Object.fromEntries(Object.keys(VOL_GROUPS).map((g) => [g, 0]));
  for (const dow of dows) {
    for (const s of plan.days[dow] || []) {
      for (const [g, c] of Object.entries(exerciseVolume(s.name))) v[g] += c * (s.sets || 0);
    }
    // Calistenia: conta no volume (dips = peito + tríceps, L-sit = core…)
    for (const cl of caliOfDay(dow)) for (const [g, c] of Object.entries(caliCredit(cl))) v[g] += c * caliLvl(cl.key).sets;
  }
  return v;
}
function volumeProblems(plan) {
  return Object.entries(weeklyVolume(plan)).filter(([g, n]) => n < volMin(g) || n > VOL_MAX)
    .map(([g, n]) => `${g}: ${kgStr(n)} séries por semana (tem de ficar entre ${volMin(g)} e ${VOL_MAX})`);
}

const needsQuadLight = (plan) => weeklyVolume(plan).Quadríceps < volMin('Quadríceps');

function planProblems(plan) {
  const out = {};
  for (const dow of [1, 2, 3, 4, 5]) { const e = dayProblems(dow, plan.days[dow] || []); if (e.length) out[dow] = e; }
  // Na mesma semana, o mesmo exercício nunca aparece em 2 dias diferentes
  const seenDay = {};
  for (const dow of [1, 2, 3, 4, 5]) for (const s of plan.days[dow] || []) {
    if (seenDay[s.name] && seenDay[s.name] !== dow) (out[dow] ||= []).push(`${s.name} já está em ${DIAS[seenDay[s.name]]}`);
    else seenDay[s.name] = dow;
  }
  const vol = [...volumeProblems(plan), ...weekRuleProblems(plan)];
  if (vol.length) out.semana = vol;
  return out;
}
const planIsValid = (plan) => !Object.keys(planProblems(plan)).length;

// GERADOR: escolhe exercícios para cada vaga dos moldes, sem repetir
// nenhum exercício do plano anterior nem repetir dentro do mesmo plano.
// Cada dia é sorteado de novo até cumprir as regras (dayProblems).
function generateDay(dow, used, exclude, soft, stagnant = new Set(), tmpl = TEMPLATES[dow], lax = false) {
  let best = null; // lax: em vez de falhar, o dia com menos regras por cumprir
  for (let attempt = 0; attempt < 60; attempt++) {
    const taken = new Set(used);
    const slots = tmpl.map((t) => {
      const all = LIBRARY.filter((e) => !BANNED.test(e.name) && t.groups.some((g) => e.groups.includes(g)));
      const mine = all.filter((e) => usable(e) && coreLevelOk(e)); // sem os excluídos pelo utilizador nem core já fácil
      const tries = [
        (e) => !taken.has(e.name) && !exclude.has(e.name) && !soft.has(e.name) && !painSimilar(e),
        (e) => !taken.has(e.name) && !exclude.has(e.name),
        (e) => !taken.has(e.name) && !stagnant.has(e.name), // estagnou no plano anterior: só se não houver outro
        (e) => !taken.has(e.name),
        () => true,
      ];
      let cands = [];
      for (const f of tries) {
        cands = mine.filter(f);
        // Já só há repetidos (ex. poucos leg curls, com os excluídos): outro exercício do mesmo músculo
        if (!cands.length && f === tries[3]) cands = LIBRARY.filter((e) => usable(e) && coreLevelOk(e) && !BANNED.test(e.name) && !taken.has(e.name) && all.some((x) => x.muscles[0] === e.muscles[0]));
        if (cands.length) break;
      }
      if (!cands.length) cands = all;
      const ex = pick(cands);
      taken.add(ex.name);
      const [repMin, repMax] = slotRange(ex.name, t.reps); // pranchas: segundos
      return { id: uid(), name: ex.name, role: t.role, sets: t.sets, repMin, repMax };
    });
    // Precisa de pelo menos um exercício onde caiba um dropset:
    // se não houver, troca o último de hipertrofia/volume por um que dê.
    if (!slots.some((s) => canDropset(s.name, s.role, true))) {
      tmpl.some((t, i) => {
        const j = tmpl.length - 1 - i, tj = tmpl[j];
        if (tj.role === 'forca') return false;
        const pool = LIBRARY.filter((e) => usable(e) && !taken.has(e.name) && tj.groups.some((g) => e.groups.includes(g)) && canDropset(e.name, tj.role));
        if (!pool.length) return false;
        const fresh = pool.filter((e) => !exclude.has(e.name));
        const ex = pick(fresh.length ? fresh : pool);
        taken.add(ex.name); slots[j].name = ex.name;
        return true;
      });
    }
    const sorted = sortDay(slots);
    const n = dayProblems(dow, sorted).length;
    if (!n) { sorted.forEach((s) => used.add(s.name)); return sorted; }
    if (lax && (!best || n < best.n)) best = { n, slots: sorted };
  }
  if (best) { best.slots.forEach((s) => used.add(s.name)); return best.slots; }
  throw new Error(`Não foi possível gerar ${DIAS[dow]} com as regras`);
}
// keep = dias a manter tal como estão (com aquecimento/alongamentos/dropsets de base)
// Nunca falha: se com os exercícios excluídos não der para cumprir tudo, cede por esta ordem:
//   1. todas as regras; 2. deixa repetir exercícios do plano anterior; 3. parte do plano
//   anterior e troca tudo o que der (varyPlan); 4. o plano com menos regras por cumprir (fica com plan.lax).
function generatePlan(idx, avoid = [], keep = {}, base = null) {
  const plan = tryGeneratePlan(idx, avoid, keep, base) || tryGeneratePlan(idx, avoid, keep, base, { repeat: true });
  if (plan) return plan;
  const prev = db.plans[idx - 1];
  if (prev && !Object.keys(keep).length && planNames(prev).every(usableName) && planIsValid(prev)) {
    const days = Object.fromEntries([1, 2, 3, 4, 5].map((d) => [d, prev.days[d].map((s) => ({ ...s, id: uid() }))]));
    const copy = { n: idx + 1, start: planStart(idx), days, createdAt: todayIso(), rules: RULES_VERSION, dropsets: true };
    varyPlan(copy, idx);
    addRoutines(copy, prev);
    return copy;
  }
  return tryGeneratePlan(idx, avoid, keep, base, { repeat: true, lax: true });
}
// Troca, um a um, os exercícios que vêm do plano anterior por outros que cumpram as regras.
function varyPlan(plan, idx) {
  const old = new Set(planNames(db.plans[idx - 1])), before = db.plans[idx];
  db.plans[idx] = plan; // replaceSlot trabalha sobre db.plans
  for (const dow of [1, 2, 3, 4, 5]) {
    for (const { id } of [...plan.days[dow]]) {
      const i = plan.days[dow].findIndex((s) => s.id === id);
      if (!old.has(plan.days[dow][i].name)) continue;
      const saved = clone(plan.days[dow]);
      const ex = replaceSlot(idx, dow, i);
      if (ex && (old.has(ex.name) || !planIsValid(plan))) plan.days[dow] = saved; // só interessa se for mesmo novo
    }
  }
  if (before) db.plans[idx] = before; else delete db.plans[idx];
}
// O que limita a escolha de exercícios: um plano «lax» só se refaz quando isto mudar
const laxKey = () => JSON.stringify([RULES_VERSION, [...(db.excluded || [])].sort()]);
function tryGeneratePlan(idx, avoid, keep, base, { repeat = false, lax = false } = {}) {
  const exclude = new Set(repeat ? [] : planNames(db.plans[idx - 1]));
  // Regras da semana (tríceps acima da cabeça / pushdown): se todas as opções
  // estavam no plano anterior, essas podem repetir (senão nunca dava).
  for (const need of [isTriOverhead, isTriPushdown]) {
    const opts = LIBRARY.filter((e) => usable(e) && need(e) && e.groups.includes('triceps_iso'));
    if (opts.length && opts.every((e) => exclude.has(e.name))) opts.forEach((e) => exclude.delete(e.name));
  }
  const soft = new Set(avoid); // ao "Gerar outro plano", tenta fugir também ao atual
  // Balanço do plano anterior: troca os exercícios em que estagnou e reforça músculos
  const prio = idx > 0 && db.plans[idx - 1] ? balancePriorities(planBalance(idx - 1)) : { groups: [], stagnant: [] };
  const stagnant = new Set(prio.stagnant);
  let best = null, fails = 0; // lax: o plano com menos problemas
  const count = (plan) => Object.values(planProblems(plan)).flat().length;
  for (let attempt = 0; attempt < 200; attempt++) {
    const last = lax && attempt === 199;
    const used = new Set(Object.values(keep).flat().map((s) => s.name));
    const days = {};
    try {
      for (const dow of [1, 2, 3, 4, 5]) days[dow] = keep[dow] || generateDay(dow, used, exclude, soft, stagnant, TEMPLATES[dow], lax);
    } catch (e) { if (++fails >= 10) return null; continue; } // um dia que não dá: 10 vezes chega para desistir
    // Terça: composto leve de quadríceps só se faltar volume semanal de quadríceps
    // Segunda com press de peito plano: metade das vezes entra um press de ombros sentado
    const m1 = mainChestOf(days[1]);
    if (!keep[1] && m1 && chestAngle(exOf(m1)) === 'plano' && Math.random() < 0.5) {
      const alt = (() => { try { days[1].forEach((x) => used.delete(x.name)); return generateDay(1, used, exclude, soft, stagnant, UPPER_SHOULDER); } catch (e) { return null; } })();
      if (alt) days[1] = alt; else days[1].forEach((x) => used.add(x.name));
    }
    if (!keep[2] && needsQuadLight({ days })) {
      days[2].forEach((x) => used.delete(x.name));
      try { days[2] = generateDay(2, used, exclude, soft, stagnant, TUE_QUAD_LIGHT, lax); } catch (e) { if (++fails >= 10) return null; continue; }
    }
    let plan = { n: idx + 1, start: planStart(idx), days, createdAt: todayIso(), rules: RULES_VERSION };
    if (lax) {
      const n = count(plan);
      if (!best || n < best.n) best = { n, plan };
      if (!last && best.n) continue;
      plan = best.plan;
      if (best.n) plan.lax = laxKey();
    } else if (!planIsValid(plan)) continue; // validação final antes de mostrar
    const redo = [1, 2, 3, 4, 5].filter((d) => !keep[d]);
    plan.warmup = { ...((base && base.warmup) || {}) };
    plan.stretch = { ...((base && base.stretch) || {}) };
    swapLegDrops(plan, redo);
    addDropsets(plan, db.plans[idx - 1], redo, true); // antes dos alongamentos: pode trocar um exercício
    // Dropset no músculo principal do dia e no último exercício desse músculo: se num dia não
    // couber, sorteia de novo; só no fim aceita o dropset noutro músculo (ou a terça/sexta sem
    // dropset, ex. com «Sem dropset aqui»).
    const legDropOk = (d) => !DROP_LEG[d] || LIBRARY.some((e) => usable(e) && inDropLeg(e.name, d) && canDropset(e.name, 'hiper'));
    if (!lax && attempt < 150 && redo.some((d) => legDropOk(d) && !plan.days[d].some((s) => s.drop && dropMain(s, d)))) continue;
    addRoutines(plan, db.plans[idx - 1], redo);
    if (prio.groups.length) { const b = boostPlan(plan, prio.groups, redo); if (Object.keys(b).length) plan.boost = b; }
    if (prio.stagnant.length) plan.swappedStagnant = prio.stagnant.filter((n) => !planNames(plan).includes(n));
    return plan;
  }
  return null;
}

// Aquecimento e alongamentos do plano: 4 de cada por dia, a preferir os
// que não estavam no plano anterior. Os alongamentos seguem os músculos do dia.
const DAY_TYPE = { 1: 'upper', 2: 'lower', 3: 'upper', 4: 'pull', 5: 'lower' };
const shuffle = (arr) => arr.map((v) => [Math.random(), v]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
const freshFirst = (arr, prev) => shuffle(arr).sort((a, b) => prev.has(a.name) - prev.has(b.name));
// Aquecimento (3–4 min, de pé): os 3 exercícios do tipo do dia (WARMUP).
// Alongamentos (3–4 min): só os músculos trabalhados (pickStretches).
const ROUTINES_VERSION = 6; // sobe quando as regras do aquecimento/alongamentos mudam
// Alongamentos do fim do treino (3–4 min): só os músculos que trabalharam de
// facto (o target do alongamento tem de estar todo nos músculos do dia).
// Primeiro os que cobrem mais séries ainda por alongar; os que abrem o peito
// ou esticam os dorsais (open) contam a dobrar no desempate (postura curvada).
// Secundários que contam para alongar: antebraços só em exercícios de puxar/bíceps
// (pega), glúteos só em exercícios de pernas.
const SEC_STRETCH = { forearms: ['biceps', 'lats', 'upperback', 'rear'], glutes: ['quads', 'hamstrings'] };
const stretchSecs = (x) => (x.side ? 2 : 1) * STRETCH_SECS;
function pickStretches(slots, prevS = new Set()) {
  const sets = {}; // séries por músculo: principais inteiras, secundários a metade
  for (const sl of slots || []) {
    const ex = LIB[sl.name] || { muscles: [], sec: [] }, n = sl.sets || 3;
    for (const m of ex.muscles) sets[m] = (sets[m] || 0) + n;
    for (const m of ex.sec || []) sets[m] = (sets[m] || 0) + n / 2;
  }
  // Qualifica: músculo principal de algum exercício do dia; dos secundários
  // só antebraços (pega) e glúteos (agachamentos). Tríceps/peito/ombros como
  // ajudantes de um puxar não contam (ex. no Pull nunca alonga tríceps).
  const worked = new Set(dayMuscles(slots || []).prim);
  for (const sl of slots || []) {
    const ex = LIB[sl.name]; if (!ex) continue;
    for (const m of ex.sec || []) if ((SEC_STRETCH[m] || []).includes(ex.muscles[0])) worked.add(m);
  }
  const pool = freshFirst(STRETCHES.filter((x) => x.target.every((m) => worked.has(m))), prevS);
  const chosen = [], covered = new Set();
  let secs = 0;
  const score = (v, x) => v * (x.open ? 1.5 : 1);
  for (;;) {
    const gain = (x) => x.muscles.filter((m) => worked.has(m) && !covered.has(m)).reduce((t, m) => t + sets[m], 0);
    const best = pool.filter((x) => !chosen.includes(x) && x.target.some((m) => !covered.has(m)) && gain(x) > 0 && secs + stretchSecs(x) <= STRETCH_MAX_SECS)
      .sort((a, b) => score(gain(b), b) - score(gain(a), a))[0];
    if (!best) break;
    chosen.push(best); secs += stretchSecs(best); best.muscles.forEach((m) => covered.add(m));
  }
  // Se ainda não chega a 3 min, mais um alongamento para os músculos mais trabalhados
  const load = (x) => x.target.reduce((t, m) => t + (sets[m] || 0), 0);
  while (secs < 180) {
    const more = pool.filter((x) => !chosen.includes(x) && secs + stretchSecs(x) <= STRETCH_MAX_SECS).sort((a, b) => score(load(b), b) - score(load(a), a))[0];
    if (!more) break;
    chosen.push(more); secs += stretchSecs(more);
  }
  return chosen.map((x) => x.name);
}
function addRoutines(plan, prev, dows = [1, 2, 3, 4, 5]) {
  plan.warmup ||= {}; plan.stretch ||= {};
  for (const dow of dows) {
    plan.warmup[dow] = WARMUP[DAY_TYPE[dow]].map((m) => m.name);

    plan.stretch[dow] = pickStretches(plan.days[dow], new Set((prev && prev.stretch && prev.stretch[dow]) || []));
  }
  plan.routinesV = ROUTINES_VERSION;
}

// ---------------------------------------------------------------------
// DROPSETS: em cada treino, 1–2 exercícios de volume/isolamento têm um
// dropset na ÚLTIMA série. Depois da série normal: -25% até perto da falha
// e, opcional, mais -25%. Sem descanso entre os drops.
//   Só máquinas, polias e halteres (isolamento). Nunca barra/Smith, nunca
//   peso corporal, nunca exercícios de força, nem abdominais/oblíquos.
//   Pode ser em máquinas de pino ou de discos. Terça: último leg curl; sexta: leg extension;
//   nesses dias o 2.º dropset é nos gémeos.
//   Escolhidos com o plano, por isso rodam de 4 em 4 semanas.
// ---------------------------------------------------------------------
const DROP_EQUIP = ['Máquina', 'Polia', 'Halteres'];
const DROP_PCT = 0.25;
// Variantes complementares/parciais: nunca dropset (hammer, reverse curl, kickback,
// concentration, zottman, reverse-grip pushdown, 2.º bíceps) nem unilaterais leves.
const DROP_VARIANT = /single-|one-arm|one-leg|unilateral/i;
// (a leg extension a uma perna pode: à sexta o dropset é sempre na leg extension)
const isDropVariant = (ex) => isPartialArm(ex) || (ex.groups || []).includes('biceps2') || (DROP_VARIANT.test(ex.name) && !(ex.groups || []).includes('quad_iso'));
// Máquinas de pino ou de discos (2026-12-22, pedido do Monteiro): as duas levam dropset. O tipo
// só serve para os pesos dos drops (nas de discos tira-se um disco inteiro de cada lado) e para
// a dica dos discos pequenos por fora. A app pergunta uma vez por exercício e guarda em
// db.machine; sem resposta calcula como máquina de pino.
const isMachine = (name) => (LIB[name] || {}).equip === 'Máquina';
const machineType = (name) => (db.machine || {})[name] || null;
const isPlateMachine = (name) => isMachine(name) && machineType(name) === 'discos';
const machineUnknown = (name) => isMachine(name) && !machineType(name);
// Dias de pernas: 1.º dropset no leg curl (terça) ou na leg extension (sexta); o 2.º, só nos
// gémeos (2026-12-22, pedido do Monteiro)
const DROP_LEG = { 2: 'legcurl', 5: 'quad_iso' };
const inDropLeg = (name, dow) => ((LIB[name] || {}).groups || []).includes(DROP_LEG[dow]);
const isCalves = (name) => ((LIB[name] || {}).groups || []).includes('calves');
const dropDayOk = (name, dow) => !DROP_LEG[dow] || inDropLeg(name, dow) || isCalves(name);
// Músculos principais de cada dia: o dropset vai para um exercício destes
const DROP_MAIN = { 1: ['chest', 'lats', 'upperback', 'biceps', 'triceps'], 2: ['hamstrings'], 3: ['chest', 'triceps', 'shoulders'], 4: ['lats', 'upperback', 'rear', 'biceps'], 5: ['quads'] };
function canDropset(name, role, allowCore = false) {
  const ex = LIB[name];
  if (!ex || !DROP_EQUIP.includes(ex.equip)) return false; // nunca barra/Smith nem peso corporal
  if (isDropVariant(ex)) return false;
  // Força: só isolamentos em máquina/polia (leg curl pesado) e puxadas na polia (lat pulldown);
  // nunca compostos pesados (agachamento, press de peito, remadas pesadas)
  if (role === 'forca' && !(ex.equip !== 'Halteres' && (ex.type === 'Isolamento' || movePattern(ex) === 'vpull'))) return false;
  if ((db.noDrop || []).includes(name)) return false; // "Sem dropset aqui"
  if (!dropPossible(name)) return false;              // -25% ficava abaixo do peso mínimo
  if (ex.muscles.includes('lowerback')) return false; // lombar: nunca até à falha
  if (ex.muscles.some((m) => m === 'abductors' || m === 'adductors')) return false; // abdução/adução: nunca
  if (ex.muscles.some((m) => m === 'abs' || m === 'obliques')) {
    // abdominais só como último recurso, e só crunch em máquina/polia (nunca anti-rotação)
    return allowCore && ex.type === 'Isolamento' && ex.equip !== 'Halteres' && !ex.tempo;
  }
  if (ex.type === 'Isolamento') return true;
  return ex.equip !== 'Halteres'; // compostos só em máquina/polia (ex. leg press, puxada)
}
// Pontuação: músculo principal do dia, depois máquina/polia, depois isolamento (não o papel "volume")
const dropMain = (slot, dow) => (DROP_MAIN[dow] || []).includes((LIB[slot.name] || {}).muscles?.[0]);
// Os preferidos de cada tipo de dia (pedido do utilizador, 2026-12-17)
const DROP_PRIO = {
  pull: /pulldown(?!.*straight)|seated row|lever.*row|rear delt|preacher curl|^cable curl|overhead cable curl/i,
  push: /pec deck|fly|crossover|pushdown|lateral raise/i,
  legs: /leg extension|leg curl/i,
};
const DROP_PRIO_OF = { 1: ['pull', 'push'], 2: ['legs'], 3: ['push'], 4: ['pull'], 5: ['legs'] };
const dropPrio = (slot, dow) => (DROP_PRIO_OF[dow] || []).some((k) => DROP_PRIO[k].test(slot.name) && !/straight-arm/i.test(slot.name));
function dropScore(slot, dow) {
  const ex = LIB[slot.name];
  return (dropMain(slot, dow) ? 4 : 0) + (dropPrio(slot, dow) ? 2 : 0) + (ex.equip !== 'Halteres' ? 2 : 0) + (ex.type === 'Isolamento' ? 1 : 0) + Math.random() * 1.5;
}
// Dropset só no ÚLTIMO exercício desse músculo no treino (2026-12-21): nenhum exercício
// depois dele pode trabalhar o mesmo músculo, nem como secundário
// (ex. puxada com dropset e depois remada: não; fly com dropset e depois tríceps: sim).
// Posteriores e quadríceps: só conta o músculo principal, por isso a 45° hyperextension
// (lombar, só com o peso do corpo) não tira o dropset ao último leg curl.
const DROP_MAIN_ONLY = ['hamstrings', 'quads'];
function dropIsLast(slots, slot) {
  const m = ((LIB[slot.name] || {}).muscles || [])[0];
  const i = slots.indexOf(slot);
  if (!m || i < 0) return false;
  return !slots.slice(i + 1).some((t) => { const e = LIB[t.name] || RETIRED[t.name] || {}; return (e.muscles || []).includes(m) || (!DROP_MAIN_ONLY.includes(m) && (e.sec || []).includes(m)); });
}
// Exercícios do treino onde cabe um dropset: só o 1.º de bíceps/tríceps (o principal),
// só o último exercício de cada músculo e as regras de sempre (canDropset). Nos dias de
// pernas só o leg curl (terça) ou a leg extension (sexta), e os gémeos.
function dropEligible(slots, dow, allowCore = false) {
  const seenArm = new Set();
  return slots.filter((s) => {
    const ex = LIB[s.name] || {}, m = (ex.muscles || [])[0];
    const firstArm = !isArm(ex) || !seenArm.has(m);
    if (isArm(ex)) seenArm.add(m);
    return firstArm && dropDayOk(s.name, dow) && canDropset(s.name, s.role, allowCore) && dropIsLast(slots, s);
  });
}
// Pontuação fixa (sem sorteio) para escolher para onde passa um dropset
function dropRank(slot, dow) {
  const ex = LIB[slot.name] || {};
  return (dropMain(slot, dow) ? 4 : 0) + (dropPrio(slot, dow) ? 2 : 0) + (ex.equip !== 'Halteres' ? 2 : 0) + (ex.type === 'Isolamento' ? 1 : 0);
}
const dropGroup = (name) => VOL_OF[((LIB[name] || RETIRED[name] || {}).muscles || [])[0]] || null;
// Um dropset que não pode ficar em `from` passa (2026-12-21, pedido do Monteiro) para:
//   1.º o ÚLTIMO exercício elegível do mesmo grupo muscular no treino;
//   2.º outro exercício elegível (de outro músculo que ainda não tenha dropset, o
//       músculo principal do dia primeiro). null = não há nenhum elegível.
function dropTarget(slots, dow, from, taken, ok) {
  const free = ok.filter((s) => s !== from && !taken.includes(s));
  if (!free.length) return null;
  const g = dropGroup(from.name);
  const same = free.filter((s) => g && dropGroup(s.name) === g);
  if (same.length) return same.sort((a, b) => slots.indexOf(b) - slots.indexOf(a))[0];
  const usedG = new Set(taken.map((s) => dropGroup(s.name)));
  return free.slice().sort((a, b) => (usedG.has(dropGroup(a.name)) - usedG.has(dropGroup(b.name)))
    || dropRank(b, dow) - dropRank(a, dow) || slots.indexOf(b) - slots.indexOf(a))[0];
}
// Escolhe os dropsets de um treino a partir dos do plano: os que podem ficar ficam; os
// outros passam para outro exercício (dropTarget). Cada treino fica com 1–2 dropsets,
// e só fica sem nenhum se não houver nenhum exercício elegível.
function redistributeDrops(slots, dow, ok) {
  const planned = slots.filter((s) => s.drop);
  const keep = planned.filter((s) => ok.includes(s));
  const moved = {};
  for (const s of planned) {
    if (keep.includes(s)) continue;
    const t = dropTarget(slots, dow, s, keep, ok);
    if (t) { keep.push(t); moved[t.id] = s.name; }
  }
  if (!keep.length && ok.length) keep.push(ok.slice().sort((a, b) => dropRank(b, dow) - dropRank(a, dow) || slots.indexOf(b) - slots.indexOf(a))[0]);
  return { keep: keep.slice(0, 2), moved };
}
// No plano: tira os dropsets que deixaram de caber (nova ordem, troca de exercício, peso
// mínimo, «Sem dropset aqui»…) e passa-os para outro exercício, sem mudar quantos há.
function fixDrops(plan, prev, dows = [1, 2, 3, 4, 5]) {
  let changed = false;
  for (const dow of dows) {
    const slots = plan.days[dow] || [];
    if (!slots.length) continue;
    let ok = dropEligible(slots, dow);
    if (!ok.length) ok = dropEligible(slots, dow, true); // último recurso: abdominal em máquina/polia
    const { keep } = redistributeDrops(slots, dow, ok);
    for (const s of slots) {
      const want = keep.includes(s);
      if (!!s.drop !== want) { changed = true; if (want) s.drop = true; else delete s.drop; }
    }
  }
  return changed;
}
// No treino de hoje: além disso, sem dropset na 1.ª vez de um exercício (sem pesos para
// calcular os drops) nem se o peso de hoje −25% ficar abaixo do mínimo. Nesses casos o
// dropset passa para outro exercício do treino. Devolve { ids, moved: {id: de onde veio} }.
function dropsToday(slots, dow, wOf = () => undefined) {
  const today = (s) => hasWeightHistory(s.name) && dropPossible(s.name, wOf(s) || knownWeight(s.name));
  let ok = dropEligible(slots, dow).filter(today);
  if (!ok.length) ok = dropEligible(slots, dow, true).filter(today);
  const { keep, moved } = redistributeDrops(slots, dow, ok);
  return { ids: new Set(keep.map((s) => s.id)), moved };
}
// Candidatos do dia: só o 1.º exercício de bíceps/tríceps (o principal) e só o último
// exercício de cada músculo; de preferência músculo principal
function dropCands(slots, dow, allowCore = false) {
  const ok = dropEligible(slots, dow, allowCore);
  const main = ok.filter((s) => dropMain(s, dow));
  return main.length ? main : ok;
}
// swap (só ao gerar um plano novo): se nenhum exercício do músculo principal do dia
// aceita dropset (ex. Upper com supino de halteres, chin-up, remada a um braço, curl
// com barra e tríceps a um braço), troca um deles por um do mesmo músculo em
// máquina/polia onde caiba, em vez de pôr o dropset noutro músculo.
function addDropsets(plan, prev, dows = [1, 2, 3, 4, 5], swap = false) {
  for (const dow of dows) {
    if (swap && !dropCands(plan.days[dow], dow).some((s) => dropMain(s, dow))) swapForDropset(plan, prev, dow);
    const slots = plan.days[dow];
    slots.forEach((s) => { delete s.drop; });
    // Músculos que já tiveram dropset neste dia no plano anterior ficam para o fim (rodar)
    const prevMuscles = new Set(((prev && prev.days[dow]) || []).filter((s) => s.drop).map((s) => (LIB[s.name] || {}).muscles?.[0]));
    let ok = dropCands(slots, dow);
    if (!ok.length) ok = dropCands(slots, dow, true); // último recurso: abdominal em máquina/polia
    const cands = ok
      .map((s) => ({ s, score: dropScore(s, dow) - (prevMuscles.has(LIB[s.name].muscles[0]) ? 1.5 : 0) }))
      .sort((a, b) => b.score - a.score);
    const n = cands.length >= 2 && Math.random() < 0.5 ? 2 : Math.min(1, cands.length);
    const muscles = new Set();
    for (const { s } of cands) { // de preferência 2 músculos diferentes
      if (muscles.size >= n) break;
      const m = LIB[s.name].muscles[0];
      if (muscles.has(m) && cands.length > n) continue;
      s.drop = true; muscles.add(m);
    }
    addCalfDrop(plan, dow);
  }
  plan.dropsets = true;
}
// 2.º dropset dos dias de pernas: na última série dos gémeos (se o exercício aceitar dropset)
function addCalfDrop(plan, dow) {
  if (!DROP_LEG[dow]) return;
  const s = dropEligible(plan.days[dow] || [], dow).find((x) => isCalves(x.name));
  if (s) s.drop = true;
}
// Só ao gerar um plano novo: se o exercício do dropset de terça/sexta não o aceita (ex.
// «Sem dropset aqui») ou é a uma perna, e o outro dia de pernas tem um do mesmo tipo
// melhor, troca os dois de dia. Mesmos exercícios na semana, mesmas séries.
function swapLegDrops(plan, dows) {
  if (!dows.includes(2) || !dows.includes(5)) return;
  const score = (n, role) => (!canDropset(n, role) ? 0 : DROP_VARIANT.test(n) ? 1 : 2);
  for (const [dow, other] of [[2, 5], [5, 2]]) {
    const inGroup = (s) => (exOf(s).groups || []).includes(DROP_LEG[dow]);
    const a = plan.days[dow].filter(inGroup).pop(), b = plan.days[other].find(inGroup);
    if (!a || !b || score(b.name, a.role) <= score(a.name, a.role)) continue;
    [a.name, b.name] = [b.name, a.name];
    if (!planIsValid(plan)) [a.name, b.name] = [b.name, a.name];
  }
}
function swapForDropset(plan, prev, dow) {
  // Do fim para o início: isolamentos e exercícios leves primeiro, nunca o de força
  for (let i = plan.days[dow].length - 1; i >= 0; i--) {
    const slot = plan.days[dow][i];
    if (slot.role === 'forca' || !dropMain(slot, dow)) continue;
    const ex = findReplacement(plan, dow, i, prev, { drop: true });
    if (!ex) continue;
    slot.name = ex.name;
    plan.days[dow] = sortDay(plan.days[dow]);
    return true;
  }
  return false;
}
// Peso mínimo do equipamento (o mais leve que a máquina/polia/halteres permite).
// Por defeito 2,5 kg (também nos halteres: o mais leve do Monteiro, 2026-12-28); editável no exercício.
function minWeight(name) {
  const v = (db.minW || {})[name];
  if (v !== undefined && v !== null) return v;
  return 2.5;
}
// Peso de trabalho conhecido (sugerido ou o último usado); null se nunca foi feito
function knownWeight(name) {
  const st = db.exercises[name] || {};
  if (num(st.next)) return num(st.next);
  const last = lastPerformance(name);
  return last ? Math.max(...last.sets.map((x) => x.w || 0)) || null : null;
}
// Dá para fazer dropset? Só se o peso −25% não ficar abaixo do mínimo.
// Sem peso conhecido (primeira vez) assume-se que sim.
function dropPossible(name, w = knownWeight(name)) {
  if (!w) return true;
  return dropWeight(name, w) !== null;
}
// "Sem dropset aqui": desliga para sempre e passa o dropset para outro
// exercício do mesmo treino onde seja possível (nos planos atual e futuros).
function moveDrop(plan, dow, prev) {
  const slots = plan.days[dow];
  if (slots.some((s) => s.drop)) return;
  const cands = dropCands(slots, dow).sort((a, b) => dropScore(b, dow) - dropScore(a, dow));
  const alt = cands.length ? cands : dropCands(slots, dow, true);
  if (alt.length) alt[0].drop = true;
}
function disableDrop(name) {
  db.noDrop = [...new Set([...(db.noDrop || []), name])];
  const moved = [];
  for (const k of Object.keys(db.plans).map(Number).filter((k) => k >= planIndex())) {
    for (const dow of [1, 2, 3, 4, 5]) {
      const slot = (db.plans[k].days[dow] || []).find((s) => s.name === name && s.drop);
      if (!slot) continue;
      delete slot.drop;
      moveDrop(db.plans[k], dow, db.plans[k - 1]);
      const to = db.plans[k].days[dow].find((s) => s.drop);
      if (k === planIndex()) moved.push(to ? to.name : null);
    }
  }
  save();
  return moved;
}
// Incremento do equipamento para arredondar os pesos dos drops
function dropStep(name, w) {
  const eq = (LIB[name] || {}).equip;
  if (eq === 'Halteres') return w <= 10 ? 1 : 2;
  return 2.5; // máquinas e polias
}
// Máquinas de discos: que disco tirar de cada lado (um só, inteiro) para ficar o mais perto
// possível de −25%. Em empate, o maior. null = não há disco que se possa tirar.
const DROP_PLATES = [20, 10, 5, 2.5, 1.25];
function dropPlate(prevW) {
  const target = (prevW * DROP_PCT) / 2;
  return DROP_PLATES.filter((p) => 2 * p < prevW).sort((a, b) => Math.abs(a - target) - Math.abs(b - target) || b - a)[0] || null;
}
const isLightDb = (name, w) => (LIB[name] || {}).equip === 'Halteres' && w > 0 && w <= 2 * minWeight(name);
// Peso do drop a partir do peso anterior: -25%, arredondado, sempre mais leve
function dropWeight(name, prevW) {
  if (!prevW || prevW <= 0) return null;
  if (isPlateMachine(name)) {
    const p = dropPlate(prevW), left = p ? Math.round((prevW - 2 * p) * 100) / 100 : 0;
    return left > 0 && left >= minWeight(name) - 1e-9 ? left : null;
  }
  // Halteres leves (até ao dobro do mais leve, ex. 5 kg): −25% não existe, por isso o drop vai
  // direto para o halter mais leve (5 → 2,5 kg) e não há 2.º drop
  if (isLightDb(name, prevW)) return prevW > minWeight(name) ? minWeight(name) : null;
  const step = dropStep(name, prevW * (1 - DROP_PCT));
  let w = Math.round((prevW * (1 - DROP_PCT)) / step) * step;
  if (w >= prevW) w = prevW - step;
  w = Math.round(w * 100) / 100;
  return w > 0 && w >= minWeight(name) - 1e-9 ? w : null; // nunca abaixo do mínimo do equipamento
}

// ---------------------------------------------------------------------
// EXCLUÍDOS ("Não tenho isto no ginásio")
// O exercício sai para sempre: nunca mais entra em planos novos e, nos
// planos atual e futuros, é trocado logo por outro para o mesmo músculo.
// A vaga mantém o tipo, as séries e a zona de reps (só muda o exercício).
// O histórico e os pesos ficam guardados (por nome), para se voltar a incluir.
// ---------------------------------------------------------------------
const isExcluded = (name) => (db.excluded || []).includes(name);
const usable = (e) => !BANNED.test(e.name) && !isExcluded(e.name);
const usableName = (name) => !!LIB[name] && usable(LIB[name]);

// Procura um substituto para a vaga i do dia: 1.º mesmo grupo e mesmo músculo
// principal, depois mesmo grupo, depois só mesmo músculo. Tem de cumprir as
// regras do dia e não pode já estar no plano. Prefere exercícios que não
// estavam no plano anterior e, se a vaga tinha dropset, um onde caiba dropset.
// opts.pain = troca por dor: menos carga na lombar/articulações e nada parecido
// com os exercícios que doem. Valida o plano inteiro (dia, semana e volume).
function findReplacement(plan, dow, i, prevPlan, opts = {}) {
  const slot = plan.days[dow][i];
  const old = LIB[slot.name] || RETIRED[slot.name] || {};
  const tmpl = (TEMPLATES[dow] || [])[i];
  const groups = old.groups || (tmpl ? tmpl.groups : []);
  const muscle = (old.muscles || [])[0];
  const used = new Set(planNames(plan));
  const prev = new Set(planNames(prevPlan));
  const weekProbs = (p) => volumeProblems(p).length + weekRuleProblems(p).length;
  const volBefore = weekProbs(plan);
  const fits = (e) => {
    if (!usable(e) || !coreLevelOk(e) || used.has(e.name)) return false;
    if (opts.drop && !(canDropset(e.name, slot.role) && dropDayOk(e.name, dow) && (DROP_MAIN[dow] || []).includes(e.muscles[0]))) return false;
    const day = sortDay(plan.days[dow].map((s, j) => (j === i ? { ...s, name: e.name } : s)));
    if (opts.drop && !dropIsLast(day, day.find((s) => s.name === e.name))) return false;
    if (dayProblems(dow, day).length) return false;
    const vol = weekProbs({ ...plan, days: { ...plan.days, [dow]: day } });
    return vol === 0 || vol <= volBefore;
  };
  const sameGroup = (e) => e.groups.some((g) => groups.includes(g));
  // Mantém o tipo (composto ↔ composto, isolamento ↔ isolamento): um supino nunca vira uma abertura
  const sameType = (e) => !old.type || e.type === old.type;
  const sameMuscle = (e) => !!muscle && e.muscles[0] === muscle;
  const tiers = [
    (e) => sameType(e) && sameGroup(e) && sameMuscle(e), (e) => sameType(e) && sameGroup(e), (e) => sameType(e) && sameMuscle(e),
    (e) => sameGroup(e) && sameMuscle(e), sameGroup, sameMuscle,
  ];
  // Com dor: 1.º procura em todos os níveis só exercícios NÃO parecidos; só depois os parecidos
  const passes = opts.pain ? [(e) => !painSimilar(e), () => true] : [() => true];
  for (const pass of passes) for (const tier of tiers) {
    const cands = LIBRARY.filter((e) => tier(e) && pass(e) && fits(e));
    if (!cands.length) continue;
    const score = (e) => (opts.pain ? -3 * jointLoad(e) : 0) + (prev.has(e.name) ? 0 : 2)
      + (slot.drop && canDropset(e.name, slot.role) ? 1 : 0) + Math.random();
    return cands.map((e) => [score(e), e]).sort((a, b) => b[0] - a[0])[0][1];
  }
  return null;
}
// Carga na lombar/articulações (mais baixo = mais suave): equipamento livre e
// compostos pesam mais; máquinas e polias guiam o movimento; lombar envolvida pesa.
const EQUIP_LOAD = { Barra: 3, Smith: 2, Halteres: 2, 'Peso corporal': 2, Máquina: 1, Polia: 0 };
function jointLoad(e) {
  return (EQUIP_LOAD[e.equip] ?? 2) + (e.type === 'Composto' ? 1 : 0)
    + ((e.muscles || []).includes('lowerback') || (e.sec || []).includes('lowerback') ? 2 : 0);
}
// "Parecido" com um exercício que dói: mesmo equipamento e mesmo padrão de
// movimento (ou, se não for um padrão principal, mesmo grupo e mesmo músculo).
function similarEx(a, b) {
  if (!a || !b || a.equip !== b.equip) return false;
  const pa = movePattern(a), pb = movePattern(b);
  if (pa || pb) return pa === pb;
  return a.muscles[0] === b.muscles[0] && a.groups.some((g) => b.groups.includes(g));
}
const painList = () => Object.keys(db.excludedWhy || {}).filter((n) => db.excludedWhy[n] === 'dor');
const painSimilar = (e) => painList().some((n) => n !== e.name && similarEx(e, LIB[n]));

// Troca o exercício da vaga. Devolve o novo exercício (ou null se não houver).
// Depois da troca o dia é reordenado (compostos e músculos grandes primeiro).
function replaceSlot(idx, dow, i, opts = {}) {
  const plan = db.plans[idx], slot = plan.days[dow][i];
  const ex = findReplacement(plan, dow, i, db.plans[idx - 1], opts);
  if (!ex) return null;
  const wasHold = isHold(slot.name);
  slot.name = ex.name; // o treino em curso troca sozinho (getDraft compara o nome)
  if (wasHold !== isHold(ex.name)) [slot.repMin, slot.repMax] = slotRange(ex.name, [8, 12]); // segundos ↔ reps
  if (slot.drop && !(canDropset(slot.name, slot.role) && dropDayOk(slot.name, dow))) {
    delete slot.drop;
    if (!plan.days[dow].some((s) => s.drop)) addDropsets(plan, db.plans[idx - 1], [dow]);
  }
  plan.days[dow] = sortDay(plan.days[dow]);
  fixDrops(plan, db.plans[idx - 1], [dow]); // a nova ordem pode pôr outro exercício do músculo depois do dropset
  if (isCalves(ex.name)) addCalfDrop(plan, dow); // ex. do Smith (sem dropset) para uma máquina
  return ex;
}
// Core: passa para a variante seguinte mais difícil, no plano atual (e nos já gerados a seguir).
function coreNext(name) {
  const next = (LIB[name] || {}).next;
  if (!next || !LIB[next]) return { ok: false, why: 'Não há variante mais difícil' };
  if (isExcluded(next)) return { ok: false, why: `${next} está nos excluídos` };
  let n = 0;
  for (const k of Object.keys(db.plans).map(Number).filter((k) => k >= planIndex())) {
    const plan = db.plans[k];
    for (const dow of [1, 2, 3, 4, 5]) {
      const slot = (plan.days[dow] || []).find((s) => s.name === name);
      if (!slot) continue;
      if (planNames(plan).includes(next)) return { ok: false, why: `${next} já está noutro dia: usa «Trocar exercício»` };
      slot.name = next;
      [slot.repMin, slot.repMax] = slotRange(next, [8, 12]);
      n++;
    }
  }
  const st = (db.exercises[name] ||= {});
  st.outgrown = true; delete st.hint;
  return n ? { ok: true, name: next } : { ok: false, why: `${name} já não está no plano` };
}
// Troca, num plano, todos os exercícios excluídos ou que já não existem.
function swapUnavailable(idx) {
  const swaps = [], fails = [];
  for (const dow of [1, 2, 3, 4, 5]) {
    for (const s of [...(db.plans[idx].days[dow] || [])]) {
      if (usableName(s.name)) continue;
      const i = db.plans[idx].days[dow].indexOf(s);
      const old = s.name, ex = replaceSlot(idx, dow, i, { pain: (db.excludedWhy || {})[old] === 'dor' });
      (ex ? swaps : fails).push({ dow, old, name: ex && ex.name });
    }
  }
  return { swaps, fails };
}
// Exclui um exercício e troca-o nos planos atual e futuros.
// Se não houver substituto que cumpra as regras, não exclui nada.
// why: 'equip' (não há no ginásio) ou 'dor' (dói: troca por um mais suave).
function excludeExercise(name, why = 'equip') {
  const backup = JSON.stringify({ plans: db.plans, excluded: db.excluded, excludedWhy: db.excludedWhy || {} });
  db.excluded = [...new Set([...(db.excluded || []), name])];
  db.excludedWhy = { ...(db.excludedWhy || {}), [name]: why };
  const swaps = [];
  for (const k of Object.keys(db.plans).map(Number).filter((k) => k >= planIndex()).sort((a, b) => a - b)) {
    const r = swapUnavailable(k);
    if (r.fails.some((f) => f.old === name)) { Object.assign(db, JSON.parse(backup)); return { ok: false }; }
    if (k === planIndex()) swaps.push(...r.swaps.filter((x) => x.old === name));
  }
  save();
  return { ok: true, swaps };
}
function includeExercise(name) {
  db.excluded = (db.excluded || []).filter((n) => n !== name);
  if (db.excludedWhy) delete db.excludedWhy[name];
  save();
}

// Devolve o plano de um índice, gerando-o (e os anteriores) se faltar
function getPlan(idx) {
  if (!db.plans[idx]) {
    let first = idx;
    while (first > 0 && !db.plans[first - 1] && idx - first < 2) first--; // garante o anterior para não repetir
    for (let i = first; i <= idx; i++) if (!db.plans[i]) db.plans[i] = generatePlan(i);
    save();
  }
  if (idx >= planIndex() && db.plans[idx].rules === 12) migrateRules12(idx);
  if (idx >= planIndex() && db.plans[idx].rules === 13) migrateRules13(idx);
  if (idx >= planIndex() && db.plans[idx].rules === 14) migrateRules14(idx);
  if (idx >= planIndex() && db.plans[idx].rules === 15) migrateRules15(idx);
  if (idx >= planIndex() && db.plans[idx].rules === 16) migrateRules16(idx);
  if (idx >= planIndex() && db.plans[idx].rules === 17) migrateRules17(idx);
  if (idx >= planIndex() && (db.plans[idx].rules !== RULES_VERSION || (!planIsValid(db.plans[idx]) && db.plans[idx].lax !== laxKey()))) refreshPlanRules(idx);
  if (idx >= planIndex() && planNames(db.plans[idx]).some((n) => !usableName(n))) { swapUnavailable(idx); save(); }
  if (!db.plans[idx].warmup || (idx >= planIndex() && db.plans[idx].routinesV !== ROUTINES_VERSION)) { // planos antigos
    addRoutines(db.plans[idx], db.plans[idx - 1]);
    for (const d of Object.values(db.drafts)) { d.warmup = []; d.stretch = []; } // os vistos eram de outra lista
    save();
  }
  if (!db.plans[idx].dropsets) { addDropsets(db.plans[idx], db.plans[idx - 1]); save(); } // planos de antes dos dropsets
  if (idx >= planIndex() && fixDrops(db.plans[idx], db.plans[idx - 1])) save(); // dropset que deixou de caber passa para outro
  return db.plans[idx];
}
// Regras 12 → 13 (2026-12-17): o muscle-up a puxar passou para a quinta. Sem refazer o
// plano todo: tira o 2.º bíceps (variante) da quinta e escolhe de novo os dropsets
// (pelo músculo principal do dia). Se assim não ficar válido, refaz como de costume.
function migrateRules12(idx) {
  const plan = db.plans[idx];
  const bic = (plan.days[4] || []).filter((s) => isBiceps(exOf(s)));
  if (bic.length > 1) plan.days[4] = plan.days[4].filter((s) => s !== bic[bic.length - 1]);
  addDropsets(plan, db.plans[idx - 1]);
  plan.rules = 13; // a seguir, migrateRules13
  for (const k of Object.keys(db.drafts)) if (db.drafts[k].dow === 4 && !draftStarted(db.drafts[k])) delete db.drafts[k];
  save();
}
// Regras 13 → 14 (2026-12-18): o L-sit passou para o FIM do treino e substitui o core
// desses dias. Sem refazer o plano: tira o exercício de core (core_stab) dos dias com
// L-sit (a sexta). Se assim não ficar válido, refaz como de costume.
function migrateRules13(idx) {
  const plan = db.plans[idx];
  const lsitDays = [1, 2, 3, 4, 5].filter((d) => caliOfDay(d).some((c) => c.muscles.includes('abs')));
  for (const d of lsitDays) plan.days[d] = (plan.days[d] || []).filter((s) => !(exOf(s).groups || []).includes('core_stab'));
  plan.rules = 14; // a seguir, migrateRules14 (que valida o plano)
  for (const k of Object.keys(db.drafts)) if (lsitDays.includes(db.drafts[k].dow) && !draftStarted(db.drafts[k])) delete db.drafts[k];
  save();
}
// Regras 14 → 15 (2026-12-21): empurrar e puxar alternam (ex. press → puxada → fly →
// remada → braços) e o dropset só fica no ÚLTIMO exercício de cada músculo. Sem refazer
// o plano: os mesmos exercícios na nova ordem; um dropset que ficou antes de outro
// exercício do mesmo músculo passa para outro. Se assim não ficar válido, refaz como de costume.
function migrateRules14(idx) {
  const plan = db.plans[idx];
  const before = Object.fromEntries([1, 2, 3, 4, 5].map((d) => [d, (plan.days[d] || []).map((s) => `${s.name}${s.drop ? '↘' : ''}`).join('|')]));
  for (const d of [1, 2, 3, 4, 5]) if (plan.days[d]) plan.days[d] = sortDay(plan.days[d]);
  fixDrops(plan, db.plans[idx - 1]);
  if (!planIsValid(plan)) return; // refreshPlanRules trata disto
  plan.rules = 15; // a seguir, migrateRules15
  const changed = [1, 2, 3, 4, 5].filter((d) => (plan.days[d] || []).map((s) => `${s.name}${s.drop ? '↘' : ''}`).join('|') !== before[d]);
  for (const k of Object.keys(db.drafts)) if (changed.includes(db.drafts[k].dow) && !draftStarted(db.drafts[k])) delete db.drafts[k];
  save();
}
// Regras 15 → 16 (2026-12-21): o dropset de terça vai para o último leg curl, o de sexta para
// a leg extension. Os exercícios, a ordem e as
// séries ficam iguais: só muda onde está o dropset. Um treino já começado também se mantém.
function migrateRules15(idx) {
  fixDrops(db.plans[idx], db.plans[idx - 1]);
  db.plans[idx].rules = 16; // a seguir, migrateRules16
  save();
}
// Regras 16 → 17 (2026-12-22): 2.º dropset da terça e da sexta nos gémeos. O resto fica igual.
function migrateRules16(idx) {
  for (const dow of [2, 5]) addCalfDrop(db.plans[idx], dow);
  db.plans[idx].rules = 17; // a seguir, migrateRules17
  save();
}
// Regras 17 → 18 (2026-12-28): os dips na barra passam para logo a seguir ao press de peito
// e contam no máximo de 18 séries do Push; ombro lateral com no máximo 3 séries (a que sobra
// vai para outro exercício do dia, o isolamento de peito primeiro). Os exercícios ficam iguais.
function migrateRules17(idx) {
  const plan = db.plans[idx];
  const probs = (d) => dayProblems(d, plan.days[d]).length + volumeProblems(plan).length;
  for (const d of [1, 2, 3, 4, 5]) {
    const day = plan.days[d] || [];
    const before = day.map((s) => s.sets).join();
    let spare = 0;
    for (const s of day) if (isLateral(exOf(s)) && s.sets > MAX_LATERAL) { spare += s.sets - MAX_LATERAL; s.sets = MAX_LATERAL; }
    const inside = caliOfDayAt(d, 'press').reduce((t, c) => t + caliLvl(c.key).sets, 0);
    const total = () => day.reduce((t, s) => t + s.sets, 0) + inside;
    while (inside && total() > MAX_SETS) { // reforços antigos: tira ao que tem mais séries, nunca à força
      const s = day.filter((x) => x.role !== 'forca' && x.sets > 3).sort((a, b) => b.sets - a.sets)[0];
      if (!s) break;
      s.sets--;
    }
    const takers = day.filter((s) => s.role !== 'forca' && !isLateral(exOf(s))).sort((a, b) => isChestIso(exOf(b)) - isChestIso(exOf(a)) || a.sets - b.sets);
    for (const s of takers) {
      while (spare > 0 && s.sets < 4 && total() < MAX_SETS) {
        const n = probs(d);
        s.sets++;
        if (probs(d) > n) { s.sets--; break; }
        spare--;
      }
    }
    if (d !== 3 && day.map((s) => s.sets).join() === before) continue;
    // Treino por começar: pesos sugeridos de novo, com a nova ordem (o resto do rascunho fica)
    for (const dr of Object.values(db.drafts)) if (dr.dow === d && planIndex(dr.date) === idx && !draftStarted(dr)) dr.entries = [];
  }
  plan.rules = RULES_VERSION;
  if (plan.lax) plan.lax = laxKey();
  save();
}
// Guarda o tipo de máquina e passa os dropsets que deixaram de caber (ou voltaram a caber)
function setMachine(name, type) {
  db.machine = { ...(db.machine || {}), [name]: type };
  for (const k of Object.keys(db.plans).map(Number).filter((k) => k >= planIndex())) fixDrops(db.plans[k], db.plans[k - 1]);
  save();
}
// Regras novas (ou plano inválido): refaz o plano atual/futuro. Só fica igual
// um dia válido com um treino já começado (para não estragar o treino em curso).
// Histórico e pesos ficam intactos, porque estão guardados por nome do exercício.
function refreshPlanRules(idx) {
  const old = db.plans[idx];
  const bad = planProblems(old);
  const started = new Set(Object.values(db.drafts).filter((d) => draftStarted(d) && planIndex(d.date) === idx).map((d) => d.dow));
  const keep = {};
  for (const dow of [1, 2, 3, 4, 5]) if (started.has(dow) && !bad[dow] && old.days[dow]) keep[dow] = old.days[dow];
  const plan = generatePlan(idx, [], keep, old);
  const redone = [1, 2, 3, 4, 5].filter((d) => !keep[d]);
  Object.assign(plan, { n: old.n, start: old.start, createdAt: old.createdAt, refreshedAt: todayIso() });
  db.plans[idx] = plan;
  for (const k of Object.keys(db.drafts)) if (redone.includes(db.drafts[k].dow)) delete db.drafts[k];
  save();
}
const draftStarted = (d) => (d.entries || []).some((e) => e.sets.some((s) => s.done));

const isRestDay = (dow) => !TEMPLATES[dow];
// Treino de uma data (1–5 = Upper…Legs; 6/0 = descanso): o escolhido em db.dayPlan ou o do dia da semana
const weekdayOf = (iso) => parseDate(iso).getDay();
const dowOf = (iso) => (db.dayPlan || {})[iso] ?? weekdayOf(iso);
const trainedOn = (iso) => db.sessions.some((x) => x.date === iso);
// Escolhe o treino de uma data. Se esse treino já estava noutro dia por fazer da mesma
// semana (ou noutro dia também escolhido), os dois trocam; devolve a data com que trocou.
function setDayType(iso, type) {
  const old = dowOf(iso);
  if (type === old) return null;
  const plan = (db.dayPlan = { ...(db.dayPlan || {}) });
  const week = (d) => isoDate(mondayOf(parseDate(d)));
  let other = null;
  if (!isRestDay(old) && !isRestDay(type) && !isOff(iso)) {
    const days = Array.from({ length: 14 }, (_, k) => addDays(todayIso(), k));
    other = days.find((d) => d !== iso && dowOf(d) === type && !isOff(d) && !trainedOn(d) && (week(d) === week(iso) || (plan[d] && plan[iso]))) || null;
  }
  const put = (d, t) => { if (isRestDay(t) || t === weekdayOf(d)) delete plan[d]; else plan[d] = t; };
  put(iso, type);
  if (other) put(other, old);
  for (const k of Object.keys(db.drafts)) if (db.drafts[k].date === iso && db.drafts[k].dow !== type && !draftStarted(db.drafts[k])) delete db.drafts[k];
  save();
  return other;
}
// Treinos mudados só numa semana (dias sem ginásio, «juntar os dois»): ficam em db.overrides
const ovKey = (iso, dow) => `${isoDate(mondayOf(parseDate(iso)))}|${dow}`;
const overrideOf = (dow, iso = todayIso()) => (db.overrides || {})[ovKey(iso, dow)] || null;
const basePlanSlots = (dow, iso = todayIso()) => (isRestDay(dow) ? [] : getPlan(planIndex(iso)).days[dow] || []);
function daySlots(dow, iso = todayIso()) {
  if (isRestDay(dow)) return [];
  const o = overrideOf(dow, iso);
  return o ? o.slots : basePlanSlots(dow, iso);
}

// Histórico por exercício (procura pelo nome, em todos os planos). Os dias maus não contam.
function lastPerformance(name) {
  for (let i = db.sessions.length - 1; i >= 0; i--) {
    if (db.sessions[i].bad) continue;
    const e = db.sessions[i].entries.find((x) => x.exercise === name);
    if (e) return { date: db.sessions[i].date, sets: e.sets, drops: e.drops || [], prior: e.prior, pos: e.pos };
  }
  return null;
}
function bestOf(name, beforeIdx = db.sessions.length) {
  let w = null, e1 = null, r0 = null;
  for (let i = 0; i < beforeIdx; i++) {
    if (db.sessions[i].bad) continue; // dia mau: fora dos recordes
    const e = db.sessions[i].entries.find((x) => x.exercise === name);
    if (!e) continue;
    for (const s of e.sets) {
      w = Math.max(w ?? 0, s.w);
      e1 = Math.max(e1 ?? 0, s.w * (1 + s.r / 30));
      if (s.w === 0) r0 = Math.max(r0 ?? 0, s.r);
    }
  }
  return { w, e1, r0 };
}

// ---------------------------------------------------------------------
// FADIGA E ORDEM: o rendimento num exercício depende do que veio antes.
//   prior = séries dos mesmos músculos feitas antes no treino: um exercício
//   anterior com o mesmo músculo principal conta a série inteira; se o
//   músculo era só secundário (ex. tríceps no supino), conta meia série.
//   Guardado no histórico (entry.pos, entry.prior) e em db.exercises[n].ctx.
// ---------------------------------------------------------------------
const CTX_GAP = 2; // diferença de séries que já muda a sugestão
function overlapOf(before, ex) {
  const m = (ex.muscles || [])[0];
  if (!m || !before) return 0;
  if ((before.muscles || [])[0] === m) return 1;
  return (before.sec || []).includes(m) || (before.muscles || []).includes(m) ? 0.5 : 0;
}
// Séries dos mesmos músculos antes da posição i (setsOf dá as séries de cada exercício anterior)
function priorSets(names, i, setsOf) {
  const ex = LIB[names[i]] || RETIRED[names[i]] || {};
  let t = 0;
  for (let j = 0; j < i; j++) t += overlapOf(LIB[names[j]] || RETIRED[names[j]], ex) * setsOf(j);
  return t;
}
// Arredonda ao passo do equipamento (halteres 1–2 kg, resto 2,5 kg)
function roundEquip(name, w) {
  const eq = (LIB[name] || {}).equip;
  const step = eq === 'Halteres' ? (w <= 10 ? 1 : 2) : 2.5;
  return Math.round(Math.round(w / step) * step * 100) / 100;
}
const equipStep = (name, w) => ((LIB[name] || {}).equip === 'Halteres' ? (w <= 10 ? 1 : 2) : 2.5);
// Peso sugerido para hoje, a comparar com o contexto da última vez.
//   Mais séries dos mesmos músculos antes do que da última vez → 5–10% abaixo.
//   Mais cedo no treino → o mesmo ou mais (o de uma sessão com contexto parecido).
function contextSuggestion(name, prior, cali = 0) {
  const st = db.exercises[name] || {};
  const last = lastPerformance(name);
  const base = num(st.next) ?? (last ? Math.max(...last.sets.map((x) => x.w || 0)) : null);
  let ref = st.ctx ? st.ctx.prior : (last && last.prior !== undefined ? last.prior : null);
  // Sem contexto guardado mas com calistenia antes hoje: conta como se da última vez não houvesse
  if ((ref === null || ref === undefined) && cali > 0 && last) ref = prior - cali;
  const out = { w: base, base, prior, ref, note: null, adj: 0 };
  if (!base || ref === null || ref === undefined) return out;
  const diff = prior - ref;
  const mus = (MUSCLE_PT[((LIB[name] || {}).muscles || [])[0]] || 'este músculo').toLowerCase();
  if (diff >= CTX_GAP) {
    const pct = diff >= 6 ? 0.10 : 0.05;
    let w = roundEquip(name, base * (1 - pct));
    if (w >= base) w = Math.round((base - equipStep(name, base)) * 100) / 100;
    if (w <= 0 || w < base * 0.85) w = base; // o passo do equipamento é grande demais: mantém e conta com menos reps
    out.w = w; out.adj = w < base ? -pct : 0;
    out.note = `Hoje vem depois de mais trabalho de ${mus} (${fmtKg(prior)} séries antes${cali ? `, ${fmtKg(cali)} da calistenia` : ''}; da última vez ${fmtKg(ref)}). `
      + (w < base ? `Sugestão ${Math.round(pct * 100)}% abaixo: ${fmtKg(w)} kg em vez de ${fmtKg(base)} kg.` : `Mantém ${fmtKg(w)} kg e conta com menos reps.`);
  } else if (diff <= -CTX_GAP) {
    const sim = similarContext(name, prior);
    const w = sim && sim.next > base ? sim.next : base;
    out.w = w;
    out.note = `Hoje vem mais cedo no treino (${fmtKg(prior)} séries de ${mus} antes; da última vez ${fmtKg(ref)}): podes usar o mesmo peso ou mais`
      + (w > base ? ` (${fmtKg(w)} kg, como numa sessão com contexto parecido).` : '.');
  }
  return out;
}
// Sessão mais recente deste exercício com um contexto parecido (±1,5 séries antes)
function similarContext(name, prior) {
  for (let i = db.sessions.length - 1; i >= 0; i--) {
    if (db.sessions[i].bad) continue;
    const e = db.sessions[i].entries.find((x) => x.exercise === name);
    if (e && e.prior !== undefined && Math.abs(e.prior - prior) <= CTX_GAP - 0.5 && num(e.next)) return { date: db.sessions[i].date, next: num(e.next) };
  }
  return null;
}
// Já foi feito com peso? (os dropsets só a partir da 2.ª vez, com os pesos calculados)
const hasWeightHistory = (name) => { const l = lastPerformance(name); return !!l && l.sets.some((x) => (x.w || 0) > 0); };
// CANELEIRAS (pull-ups/dips): o utilizador tem um conjunto de caneleiras de
// vários pesos (ex. 1 a 6 kg) e pode usar várias ao mesmo tempo. O peso extra
// é a soma das que puser. A progressão sobe aos poucos: o total possível logo
// acima do atual (normalmente +1 kg), até ao total de todas; depois disso,
// descida lenta (4 s) ou pausa em cima.
// "1-6", "1 a 6", "1,2,3,4,5,6", "2,5 5" → lista de pesos; "0" ou vazio → nenhuma
function parseAnkles(txt) {
  const t = String(txt ?? '').trim().toLowerCase();
  if (!t || t === '0') return [];
  const range = t.match(/^(\d+(?:[.,]\d+)?)\s*(?:-|–|a|até)\s*(\d+(?:[.,]\d+)?)$/);
  if (range) {
    const [a, b] = [num(range[1]), num(range[2])].sort((x, y) => x - y);
    const out = []; for (let k = Math.max(1, Math.ceil(a)); k <= Math.floor(b) && out.length < 30; k++) out.push(k);
    return out;
  }
  // Com espaços ou «;» a separar, a vírgula é decimal (2,5); só com vírgulas, separa a lista (1,2,3)
  const parts = /[;\s]/.test(t) ? t.split(/[;\s]+/).map((x) => x.replace(/,$/, '')) : t.split(',');
  return parts.map(num).filter((x) => x !== null && x > 0 && x <= 20).sort((x, y) => x - y);
}
const ankleList = () => (Array.isArray(db.settings.ankles) ? db.settings.ankles : null);
const ankleStr = (a) => (a.length ? (a.length > 2 && a.every((x, i) => i === 0 || x === a[i - 1] + 1) ? `${fmtKg(a[0])} a ${fmtKg(a[a.length - 1])} kg` : `${a.map(fmtKg).join(', ')} kg`) : 'nenhuma');
// Totais possíveis com qualquer combinação de caneleiras (para cada total,
// a combinação com menos caneleiras e, em empate, a mais equilibrada)
function ankleCombos(list) {
  const items = list.slice(0, 14);
  const best = new Map();
  for (let mask = 1; mask < (1 << items.length); mask++) {
    const parts = items.filter((_, i) => mask & (1 << i)).sort((a, b) => b - a);
    const kg = Math.round(parts.reduce((t, x) => t + x, 0) * 100) / 100;
    const spread = parts[0] - parts[parts.length - 1];
    const cur = best.get(kg);
    if (!cur || parts.length < cur.parts.length || (parts.length === cur.parts.length && spread < cur.spread)) best.set(kg, { kg, parts, spread });
  }
  return [...best.values()].sort((a, b) => a.kg - b.kg);
}
// Próximo passo acima de w. undefined = ainda não sabemos as caneleiras; null = já não dá para pôr mais.
function ankleStepUp(w) {
  const list = ankleList();
  if (!list) return undefined;
  return ankleCombos(list).find((c) => c.kg > (w || 0) + 1e-9) || null;
}
const comboStr = (c) => (c.parts.length === 1 ? `1 caneleira de ${fmtKg(c.parts[0])} kg` : `${c.parts.length} caneleiras (${c.parts.map(fmtKg).join(' + ')} kg)`);
// Exercícios de peso corporal (pull-ups, dips): o peso registado é o peso extra (caneleiras)
const isBodyweight = (name) => { const e = LIB[name] || {}; return e.equip === 'Peso corporal' && e.tempo === 'corpo'; };

// ---------------------------------------------------------------------
// SÉRIES DE APROXIMAÇÃO antes do 1.º exercício de força do treino.
// Calculadas do peso de trabalho; à parte, NÃO contam no histórico nem na progressão.
// ---------------------------------------------------------------------
const RAMP = [[0.5, 8], [0.7, 5], [0.85, 2]];
function rampSets(name, w) {
  const ex = LIB[name] || {};
  if (isBodyweight(name)) {
    return w > 0 ? [{ label: 'Só o corpo', w: 0, r: 5 }, { label: 'Metade do lastro', w: roundEquip(name, w / 2), r: 3 }]
      : [{ label: 'Só o corpo, fácil', w: 0, r: 5 }, { label: 'Só o corpo, fácil', w: 0, r: 3 }];
  }
  if (!w) return RAMP.map(([p, r]) => ({ label: `${Math.round(p * 100)}%`, w: null, r }));
  const bar = ex.equip === 'Barra' ? num(db.settings.barWeight) ?? 20 : ex.equip === 'Smith' ? num(db.settings.smithWeight) ?? 15 : 0;
  const out = [];
  for (const [p, r] of RAMP) {
    const x = Math.max(bar, roundEquip(name, w * p));
    if (x >= w || out.some((o) => o.w === x)) continue;
    out.push({ label: `${Math.round(p * 100)}%`, w: x, r });
  }
  return out;
}
const firstStrengthIndex = (slots) => slots.findIndex((s) => s.role === 'forca');

// Séries que parecem aquecimento: peso muito abaixo das outras (menos de 70%
// da mais pesada) ou RIR 4+ com poucas reps no início. Pergunta-se ao terminar.
function suspectWarmups(draft) {
  const slots = daySlots(draft.dow, draft.date);
  const out = [];
  for (const e of draft.entries) {
    const slot = slots.find((x) => x.id === e.slotId);
    if (!slot) continue;
    const done = e.sets.map((s, j) => ({ s, j })).filter((x) => x.s.done && !x.s.warm);
    for (const { s, j } of done) {
      if (s.notWarm) continue;
      const w = num(s.w) ?? 0, r = num(s.r) ?? 0;
      const others = done.filter((x) => x.j !== j).map((x) => num(x.s.w) ?? 0).filter((x) => x > 0);
      const light = w > 0 && others.length > 0 && w < 0.7 * Math.max(...others);
      const easyFew = j <= 1 && hasRir(s.rir) && s.rir >= 4 && r < slot.repMin;
      if (light || easyFew) out.push({ entry: e, j, set: s, why: light ? `${fmtKg(w)} kg, bem abaixo das outras séries (${fmtKg(Math.max(...others))} kg)` : `RIR 4+ com só ${r} reps no início` });
    }
  }
  return out;
}
// Pull-ups/dips sem lastro com o máximo de reps em todas as séries? (para perguntar pelo cinto)
function bodyweightMaxed(draft) {
  const slots = daySlots(draft.dow, draft.date);
  return draft.entries.some((e) => {
    const slot = slots.find((x) => x.id === e.slotId);
    const sets = e.sets.filter((s) => s.done && !s.warm);
    return slot && isBodyweight(e.exercise) && sets.length >= e.sets.length && sets.every((s) => (num(s.r) ?? 0) >= slot.repMax);
  });
}

// =====================================================================
// PLANEAMENTO: check-in, dias falhados, dias sem ginásio, semana leve e
// balanço do plano.
// =====================================================================
// --- CHECK-IN antes do treino: sono, dores musculares, energia (0 = mau) ---
const CHECKIN = [
  { k: 'sono', label: 'Sono', opts: ['Mal', 'Ok', 'Bem'] },
  { k: 'dores', label: 'Dores musculares', opts: ['Muitas', 'Algumas', 'Nenhumas'] },
  { k: 'energia', label: 'Energia', opts: ['Baixa', 'Normal', 'Alta'] },
];
const checkinDone = (c) => !!c && CHECKIN.every((q) => c[q.k] !== undefined && c[q.k] !== null);
// Estado mau: 2 ou mais respostas más (ex. dormi mal + energia baixa)
const checkinBad = (c) => checkinDone(c) && CHECKIN.filter((q) => c[q.k] === 0).length >= 2;
// RIR alvo em texto, com +1 quando o treino é ajustado
function rirText(role, plus = 0) {
  const r = ROLES[role] || ROLES.hiper;
  const a = r.rirMin + plus, b = r.rirMax + plus;
  return a === b ? rirStr(a) : `${rirStr(a)}–${rirStr(b)}`;
}
// Semana leve ativa nesta data?
const isDeload = (iso = todayIso()) => !!(db.deload && iso >= db.deload.start && iso <= db.deload.end);
// Alterações ao treino de hoje: check-in ajustado e/ou semana leve
function draftMods(draft, iso) {
  const deload = isDeload(iso);
  return { minusSet: !!draft.adjust || deload, rirPlus: draft.adjust ? 1 : 0, wFactor: deload ? 0.9 : 1 };
}

// --- DIAS FALHADOS: no dia seguinte, ontem / hoje / juntar os dois (versão curta) ---
// Treino de ontem que ficou por fazer (de segunda a quinta, ou domingo se tinha um treino escolhido)
function missedYesterday(iso = todayIso()) {
  const yIso = addDays(iso, -1), y = dowOf(yIso);
  if (isRestDay(weekdayOf(iso)) || isRestDay(y)) return null;
  if (isOff(yIso) || isOff(iso) || db.sessions.some((x) => x.date === yIso)) return null;
  if ((db.missedAsk || {})[iso]) return null;
  if (db.sessions.some((x) => x.date === iso) || Object.values(db.drafts).some((d) => d.date === iso && draftStarted(d))) return null;
  if (planIndex(yIso) !== planIndex(iso) && !db.plans[planIndex(yIso)]) return null;
  return { dow: y, iso: yIso };
}
// Versão curta dos dois treinos: os 3 primeiros de cada (os principais), −1 série (mín. 2), até 20 séries
function combineDays(a, b) {
  const out = [];
  for (const list of [a, b]) {
    for (const s of list.slice(0, 3)) {
      if (out.some((x) => x.name === s.name || (movementFamily(x.name) && movementFamily(x.name) === movementFamily(s.name)))) continue;
      out.push({ ...s, sets: Math.max(2, s.sets - 1), ...(s.drop ? {} : {}) });
    }
  }
  let total = out.reduce((t, s) => t + s.sets, 0);
  while (total > 20 && out.length) { const last = out.pop(); total -= last.sets; }
  const sorted = sortDay(out);
  for (const s of sorted) if (s.drop && !dropIsLast(sorted, s)) delete s.drop; // dropset só no último do músculo
  return sorted;
}
function chooseMissed(choice, iso = todayIso()) {
  const m = missedYesterday(iso);
  db.missedAsk = { ...(db.missedAsk || {}), [iso]: choice };
  if (!m) return null;
  const dow = dowOf(iso);
  if (choice === 'juntar') {
    db.overrides[ovKey(iso, dow)] = { slots: combineDays(daySlots(m.dow, m.iso), daySlots(dow, iso)), why: 'juntar', from: m.dow };
    for (const k of Object.keys(db.drafts)) if (db.drafts[k].date === iso && db.drafts[k].dow === dow && !draftStarted(db.drafts[k])) delete db.drafts[k];
  }
  save();
  return m;
}

// --- DIAS SEM GINÁSIO (férias, viagem, ginásio fechado): nesses dias há TREINO EM CASA ---
// O treino em casa segue o tipo de dia do plano, por isso a semana já não é
// reorganizada (era assim antes: os músculos do dia passavam para outros dias).
// Não contam como dias falhados. Até 7 dias seguidos sem ginásio não mexem no
// contador das 4 semanas; mais do que isso, o plano pausa (as semanas inteiras
// sem ginásio, de segunda a sexta, não contam).
const LEG_GROUPS = ['Quadríceps', 'Posteriores', 'Glúteos', 'Gémeos', 'Core'];
const mainGroup = (name) => { const c = exerciseVolume(name); return Object.keys(c).find((g) => c[g] === 1) || null; };
const OFF_PAUSE_DAYS = 7; // mais do que isto seguido → o plano pausa
const OFF_MAX_RANGE = 90; // intervalo máximo de uma vez (dias)
const isOff = (iso) => (db.off || []).includes(iso);
// Limpa reorganizações antigas da semana (dados de versões anteriores)
function reorganizeWeek(anyIso) {
  const mon = isoDate(mondayOf(parseDate(anyIso)));
  for (const k of Object.keys(db.overrides)) if (k.startsWith(mon + '|') && db.overrides[k].why === 'off') delete db.overrides[k];
  return [];
}
function toggleOffDay(iso) {
  const set = new Set(db.off || []);
  if (set.has(iso)) set.delete(iso); else set.add(iso);
  db.off = [...set].sort();
  reorganizeWeek(iso);
  save();
  return [];
}
// Marca (on = true) ou tira um intervalo de datas (inclui o fim de semana pelo meio)
function setOffRange(from, to, on = true) {
  if (!from) return 0;
  if (!to || to < from) to = from;
  const set = new Set(db.off || []);
  let n = 0;
  for (let d = from; d <= to && n < OFF_MAX_RANGE; d = addDays(d, 1), n++) { if (on) set.add(d); else set.delete(d); reorganizeWeek(d); }
  db.off = [...set].sort();
  save();
  return n;
}
// Períodos seguidos sem ginásio. Um fim de semana pelo meio não os separa
// (sexta + segunda a sexta seguinte = 1 período de 8 dias).
function offRuns() {
  const runs = [];
  for (const d of [...new Set(db.off || [])].sort()) {
    const last = runs[runs.length - 1];
    if (last) {
      let g = addDays(last.end, 1);
      while (g < d && isRestDay(parseDate(g).getDay())) g = addDays(g, 1);
      if (g === d) { last.end = d; last.days.push(d); continue; }
    }
    runs.push({ start: d, end: d, days: [d] });
  }
  for (const r of runs) { r.len = Math.round((parseDate(r.end) - parseDate(r.start)) / 864e5) + 1; r.long = r.len > OFF_PAUSE_DAYS; }
  return runs;
}
const offRunOf = (iso) => offRuns().find((r) => r.start <= iso && iso <= r.end && r.days.includes(iso)) || null;
let offLongCache = { key: null, set: new Set() };
function offLongDays() {
  const key = (db.off || []).join(',');
  if (offLongCache.key !== key) offLongCache = { key, set: new Set(offRuns().filter((r) => r.long).flatMap((r) => r.days)) };
  return offLongCache.set;
}

// --- TREINO EM CASA (HOME_EX / HOME_DAYS em extras.js) ---
//   db.homeProg[key]  = { level, target }: nível e meta por série (reps ou s)
//   db.homeDraft[iso] = { dow, warm: [bool], items: { key: { level, target, sets: [{ v, done }] } } }
//   db.homeLog        = [{ id, date, dow, dayName, items: [{ key, level, target, sets, met, up }], before }]
// Todas as séries ≥ meta → a meta sobe (pelo menos +1 rep / +5 s, ou até ao que fizeste);
// já no máximo do nível → nível seguinte (variante mais difícil ou mais lenta).
// L-sit: só passa ao nível seguinte com a postura marcada (posture).
const homeKeys = (dow) => (HOME_DAYS[dow] || []).filter((k) => HOME_EX[k]);
const homeStep = (lvl) => (lvl.unit === 's' ? 5 : 1);
const homeUnit = (lvl) => (lvl.unit === 's' ? 's' : 'reps');
function homeProg(key) {
  const ex = HOME_EX[key];
  db.homeProg ||= {};
  let p = db.homeProg[key];
  if (!p) {
    // L-sit e pino: começam no nível em que já estás na calistenia
    const lv = ex.cali && CALI_BY[ex.cali] ? caliLevel(ex.cali) : 0;
    p = { level: lv, target: null };
  }
  p.level = Math.max(0, Math.min(p.level || 0, ex.levels.length - 1));
  const lvl = ex.levels[p.level];
  p.target = Math.max(lvl.min, Math.min(num(p.target) ?? lvl.min, lvl.max));
  db.homeProg[key] = p;
  return p;
}
function homeAdvance(key, vals, posture = false) {
  const ex = HOME_EX[key], p = homeProg(key), lvl = ex.levels[p.level];
  if (vals.length < lvl.sets || vals.some((v) => v < p.target)) return null;
  const best = Math.min(...vals);
  if (p.target >= lvl.max || best >= lvl.max + homeStep(lvl) * 2) {
    if (!ex.levels[p.level + 1]) return 'max';
    if (lvl.posture && !posture) { p.target = lvl.max; return 'posture'; }
    p.level++; p.target = ex.levels[p.level].min;
    return 'level';
  }
  p.target = Math.min(lvl.max, Math.max(p.target + homeStep(lvl), best));
  return 'target';
}
function homeDraft(iso, dow) {
  db.homeDraft ||= {};
  let d = db.homeDraft[iso];
  if (!d || d.dow !== dow) d = db.homeDraft[iso] = { dow, warm: [], items: {} };
  return d;
}
function homeState(iso, dow, key) {
  const d = homeDraft(iso, dow), p = homeProg(key), lvl = HOME_EX[key].levels[p.level];
  let st = d.items[key];
  if (!st || ((st.level !== p.level || st.target !== p.target) && !st.sets.some((x) => x.done))) st = d.items[key] = { level: p.level, target: p.target, sets: [] };
  while (st.sets.length < lvl.sets) st.sets.push({ v: '', done: false });
  return st;
}
const homeVals = (st) => st.sets.filter((x) => x.done).map((x) => num(x.v) ?? 0);
const homeStarted = (iso) => { const d = (db.homeDraft || {})[iso]; return !!d && ((d.warm || []).some(Boolean) || Object.values(d.items).some((st) => st.sets.some((x) => x.done))); };
const homeDone = (iso) => (db.homeLog || []).find((x) => x.date === iso) || null;
const homeWarmup = (dow) => HOME_WARMUP[DAY_TYPE[dow] || 'upper'] || [];
// Segundos por rep a partir do tempo (ex. 4-1-1 → 6 s; X conta 1 s)
const repSecs = (lvl) => (lvl.tempo ? lvl.tempo.split('-').reduce((t, x) => t + (num(x) ?? 1), 0) : 3);
function homeMinutes(dow) {
  const secs = homeKeys(dow).reduce((t, k) => {
    const lvl = HOME_EX[k].levels[homeProg(k).level], tg = homeProg(k).target;
    const work = (lvl.unit === 's' ? tg : tg * repSecs(lvl)) * (lvl.side ? 2 : 1);
    return t + lvl.sets * (work + HOME_REST) + 30;
  }, 0);
  return Math.round(secs / 60) + 3; // + aquecimento
}
function homeFinish(iso, dow) {
  const d = homeDraft(iso, dow), keys = homeKeys(dow);
  const before = {};
  for (const k of keys) before[k] = db.homeProg && db.homeProg[k] ? { ...db.homeProg[k] } : null;
  const items = [];
  for (const k of keys) {
    const st = d.items[k]; if (!st) continue;
    const vals = homeVals(st); if (!vals.length) continue;
    const lvl = HOME_EX[k].levels[st.level];
    const met = vals.length >= lvl.sets && vals.every((v) => v >= st.target);
    const up = st.level === homeProg(k).level ? homeAdvance(k, vals, st.posture) : null;
    items.push({ key: k, level: st.level, target: st.target, sets: vals, met, up, ...(st.posture ? { posture: true } : {}) });
  }
  if (!items.length) return null;
  const entry = { id: uid(), date: iso, dow, dayName: DAY_NAMES[dow], items, warm: (d.warm || []).filter(Boolean).length, before };
  db.homeLog = [...(db.homeLog || []).filter((x) => x.date !== iso), entry].sort((a, b) => a.date.localeCompare(b.date));
  delete db.homeDraft[iso];
  save();
  return entry;
}
// Desfaz: volta a progressão ao que era e o treino volta a estar por terminar
function homeUndo(iso) {
  const e = homeDone(iso); if (!e) return;
  for (const [k, v] of Object.entries(e.before || {})) { if (v) db.homeProg[k] = v; else delete db.homeProg[k]; }
  (db.homeDraft ||= {})[iso] = { dow: e.dow, warm: [], items: Object.fromEntries(e.items.map((x) => [x.key, { level: x.level, target: x.target, sets: x.sets.map((v) => ({ v: String(v), done: true })), ...(x.posture ? { posture: true } : {}) }])) };
  db.homeLog = db.homeLog.filter((x) => x !== e);
  save();
}
// Postura marcada em casa neste nível: hoje (com séries feitas) ou, sem elas, na última vez
function homePostureOk(key, iso) {
  const p = homeProg(key), lvl = HOME_EX[key].levels[p.level];
  if (!lvl.posture) return true;
  const st = (((db.homeDraft || {})[iso] || {}).items || {})[key];
  if (st && st.level === p.level && st.sets.some((x) => x.done)) return !!st.posture;
  const last = homeLast(key);
  return !!(last && last.level === p.level && last.posture);
}
// Última vez que fez este exercício em casa
function homeLast(key, before = '9999') {
  const log = (db.homeLog || []).filter((x) => x.date < before);
  for (let i = log.length - 1; i >= 0; i--) { const it = log[i].items.find((x) => x.key === key); if (it) return { date: log[i].date, ...it }; }
  return null;
}

// --- ALÍVIO AUTOMÁTICO: 2 sessões seguidas com o rendimento a descer em ≥3 exercícios ---
const bestE1 = (sets) => Math.max(...sets.map((x) => x.w * (1 + x.r / 30)));
function sessionDeclines(i) {
  const s = db.sessions[i];
  let n = 0;
  for (const e of s.entries) {
    let prev = null;
    for (let j = i - 1; j >= 0 && !prev; j--) {
      const ps = db.sessions[j];
      if (ps.deload || ps.bad) continue;
      prev = ps.entries.find((x) => x.exercise === e.exercise) || null;
    }
    if (!prev || !prev.sets.length || !e.sets.length) continue;
    if (e.prior !== undefined && prev.prior !== undefined && e.prior - prev.prior >= CTX_GAP) continue; // fadiga do contexto
    if (e.cali && !prev.cali) continue; // calistenia antes, nos mesmos músculos
    const tgt = ROLES[e.role] || ROLES.hiper;
    const p0 = bestE1(prev.sets), p1 = bestE1(e.sets);
    const reps = (l) => l.reduce((t, x) => t + x.r, 0);
    const rirs = e.sets.map((x) => x.rir).filter(hasRir);
    const lowRir = rirs.length && Math.min(...rirs) <= tgt.rirMin - 2 && reps(e.sets) < reps(prev.sets);
    if ((p0 > 0 && p1 < p0 * 0.97) || lowRir) n++;
  }
  return n;
}
// Sugere uma semana leve? Só sugere (não obriga); «Agora não» espera por 2 sessões novas.
function deloadSuggested() {
  if (isDeload() || (db.deload && db.deload.end >= addDays(todayIso(), -7))) return false;
  const idx = db.sessions.map((x, i) => i).filter((i) => !db.sessions[i].deload && !db.sessions[i].bad && !(db.sessions[i].checkin && db.sessions[i].checkin.bad));
  const last2 = idx.slice(-2);
  if (last2.length < 2) return false;
  if (db.deloadDismissed && db.sessions[last2[0]].date <= db.deloadDismissed) return false;
  return last2.every((i) => sessionDeclines(i) >= 3);
}
function startDeload() {
  const start = todayIso();
  db.deload = { start, end: addDays(start, 6) };
  for (const k of Object.keys(db.drafts)) if (!draftStarted(db.drafts[k])) delete db.drafts[k]; // refaz com −1 série e −10%
  save();
}

// --- DIA MAU: a sessão fica no histórico com a etiqueta, mas não conta para a
// progressão (não baixa pesos, não é «falhei»), nem para os recordes, nem para a
// «última vez». As sugestões seguintes usam a última sessão normal do exercício.
const BAD_REASONS = [
  { k: 'comida', label: 'Comi mal', icon: '🍔' },
  { k: 'sono', label: 'Dormi mal', icon: '😴' },
  { k: 'alcool', label: 'Álcool', icon: '🍷' },
  { k: 'doente', label: 'Doente', icon: '🤒' },
  { k: 'stress', label: 'Stress/cansaço', icon: '😩' },
  { k: 'outro', label: 'Outro', icon: '❔' },
];
const badReason = (k) => BAD_REASONS.find((r) => r.k === k) || BAD_REASONS[BAD_REASONS.length - 1];
// Pode haver vários motivos (lista); dados de antes guardavam só um (texto)
const badKeys = (v) => (Array.isArray(v) ? v : v ? [v] : []).filter((k, i, a) => a.indexOf(k) === i);
const badLabels = (v) => badKeys(v).map((k) => badReason(k).label);
const badText = (v) => badLabels(v).join(', ').toLowerCase();
const badWhyText = (bad) => bad.why.map((r) => `${r.label.toLowerCase()} ×${r.n}`).join(', ');
const clone = (x) => (x === undefined ? undefined : JSON.parse(JSON.stringify(x)));
const sameJson = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
function setExState(name, v) { if (v === undefined || v === null) delete db.exercises[name]; else db.exercises[name] = clone(v); }
// Tira o efeito da sessão: repõe o estado de antes (se nada mudou depois dela) e tira-a do registo da calistenia
function badDayApply(s) {
  for (const e of s.entries) {
    const p = (s.prog || {})[e.exercise];
    if (p) { if (sameJson(db.exercises[e.exercise], p.a)) setExState(e.exercise, p.b); continue; }
    // Treinos de antes desta função (sem estado guardado): se foi a sessão mais recente do
    // exercício, a sugestão volta a sair da última sessão normal
    const later = db.sessions.some((x) => x !== s && x.date >= s.date && x.entries.some((y) => y.exercise === e.exercise));
    if (later) continue;
    const st = (db.exercises[e.exercise] ||= {});
    const prev = lastPerformance(e.exercise);
    const pe = prev && [...db.sessions].reverse().find((x) => !x.bad && x.date === prev.date)?.entries.find((y) => y.exercise === e.exercise);
    if (pe) {
      st.next = num(pe.next) ?? Math.max(...pe.sets.map((x) => x.w || 0));
      if (pe.prior !== undefined) st.ctx = { prior: pe.prior, pos: pe.pos }; else delete st.ctx;
    } else { delete st.next; delete st.ctx; }
    st.below = 0; st.hint = null;
  }
  for (const k of s.cali || []) caliRecord(k.key, s.date, k.level, []);
}
// «Afinal foi normal»: volta ao estado que esta sessão deu (se nada mudou entretanto)
function badDayUndo(s) {
  for (const [name, p] of Object.entries(s.prog || {})) if (sameJson(db.exercises[name], p.b)) setExState(name, p.a);
  for (const k of s.cali || []) caliRecord(k.key, s.date, k.level, k.sets, k.posture, k.prior);
}
// reasons = chave(s) de BAD_REASONS (uma ou lista); vazio/null tira a etiqueta
function setSessionBad(s, reasons) {
  const was = !!s.bad, keys = badKeys(reasons);
  if (keys.length) { s.bad = keys; if (!was) badDayApply(s); } else if (was) { delete s.bad; badDayUndo(s); }
  save();
}

// --- BALANÇO DO PLANO (4 semanas) ---
function planRange(idx) { return { start: planStart(idx), end: planStart(idx + 1) }; }
// Treinos previstos (tipo de dia) nas semanas do plano que contam: sem os dias sem ginásio.
// Um treino marcado ao fim de semana só entra para compensar um dia sem ginásio (máx. 5 por semana).
function plannedDows(start, until) {
  const dows = [];
  let weeks = 0;
  for (let m = start; m < until; m = addDays(m, 7)) {
    if (planWeek(m).skip) continue;
    weeks++;
    const days = [0, 1, 2, 3, 4, 5, 6].map((k) => addDays(m, k)).filter((d) => !isOff(d) && !isRestDay(dowOf(d)));
    dows.push(...days.slice(0, 5).map(dowOf));
  }
  return { weeks: Math.max(1, weeks), dows };
}
function planBalance(idx) {
  const plan = db.plans[idx];
  if (!plan) return null;
  const { start, end } = planRange(idx);
  const today = todayIso();
  const sessions = db.sessions.filter((x) => x.plan === idx + 1);
  const until = end <= today ? end : addDays(today, 1);
  const { weeks, dows } = plannedDows(start, until);
  // Exercícios: subi (quanto) / estagnei
  const byEx = {};
  for (const x of sessions) for (const e of x.entries) {
    if (x.deload || x.bad || !e.sets.length) continue; // dias maus não entram no subi/estagnei
    (byEx[e.exercise] ||= []).push({ date: x.date, e1: bestE1(e.sets), w: Math.max(...e.sets.map((y) => y.w)), r: Math.max(...e.sets.map((y) => y.r)) });
  }
  const up = [], flat = [];
  for (const [name, list] of Object.entries(byEx)) {
    if (list.length < 2) continue;
    const a = list[0], b = list[list.length - 1];
    if (b.e1 > a.e1 * 1.01) up.push({ name, dw: Math.round((b.w - a.w) * 100) / 100, dr: b.r - a.r, from: a.w, to: b.w });
    else flat.push({ name, w: b.w, times: list.length });
  }
  // Séries por músculo: feitas vs planeadas
  const weekly = weeklyVolume(plan), planned = weeklyVolume(plan, dows);
  const done = Object.fromEntries(Object.keys(VOL_GROUPS).map((g) => [g, 0]));
  for (const x of sessions) for (const e of x.entries) for (const [g, c] of Object.entries(exerciseVolume(e.exercise))) done[g] += c * e.sets.length;
  for (const x of sessions) for (const k of x.cali || []) if (CALI_BY[k.key]) for (const [g, c] of Object.entries(caliCredit(CALI_BY[k.key]))) done[g] += c * k.sets.length;
  const muscles = Object.keys(VOL_GROUPS).map((g) => ({ g, done: Math.round(done[g] * 10) / 10, planned: Math.round(planned[g] * 10) / 10,
    perWeek: Math.round((planned[g] ? (done[g] * weekly[g]) / planned[g] : done[g] / weeks) * 10) / 10 })); // por semana completa (os dias sem ginásio não baixam a média)
  // Treinos feitos vs planeados (sem os dias sem ginásio)
  const workouts = { done: sessions.length, planned: dows.length, home: (db.homeLog || []).filter((x) => x.date >= start && x.date < until).length };
  // Dias maus: quantos e porquê
  const badList = sessions.filter((x) => x.bad);
  const why = {};
  for (const x of badList) for (const k of badKeys(x.bad)) why[k] = (why[k] || 0) + 1; // conta todos os motivos
  const bad = { n: badList.length, why: BAD_REASONS.filter((r) => why[r.k]).map((r) => ({ k: r.k, label: r.label, icon: r.icon, n: why[r.k] })) };
  // Peso corporal e mobilidade
  const bw = (db.bodyweight || []).filter((x) => x.date >= start && x.date < end);
  const body = bw.length ? { from: bw[0].kg, to: bw[bw.length - 1].kg, diff: Math.round((bw[bw.length - 1].kg - bw[0].kg) * 10) / 10 } : null;
  const mob = [...mobilityDates()].filter((d) => d >= start && d < until).length;
  const days = Math.max(1, Math.round((parseDate(until) - parseDate(start)) / 864e5));
  return { idx, n: idx + 1, start, end, weeks, up: up.sort((a, b) => b.dw - a.dw), flat, muscles, workouts, bad, body, mobility: { days: mob, of: days }, finished: end <= today };
}
// Músculos a reforçar no plano seguinte: estagnaram ou ficaram abaixo das 10 séries/semana
function balancePriorities(bal) {
  if (!bal || !bal.workouts.done) return { groups: [], stagnant: [] };
  // 1.º os músculos dos exercícios estagnados, depois os mais abaixo das 10 séries/semana; no máx. 3
  const groups = [];
  bal.flat.forEach((f) => { const g = mainGroup(f.name); if (g && !groups.includes(g)) groups.push(g); });
  bal.muscles.filter((m) => m.perWeek < volMin(m.g) && m.planned > 0 && !groups.includes(m.g))
    .sort((a, b) => a.perWeek / volMin(a.g) - b.perWeek / volMin(b.g)).forEach((m) => groups.push(m.g));
  return { groups: groups.slice(0, 3), stagnant: bal.flat.map((f) => f.name) };
}
// Dá mais séries a esses músculos (até +2 por músculo), sem quebrar as regras
function boostPlan(plan, groups, dows = [1, 2, 3, 4, 5]) {
  const boosted = {};
  for (const g of groups) {
    for (let k = 0; k < 2; k++) {
      const cands = dows.flatMap((d) => plan.days[d].map((s, i) => ({ d, i, s })))
        .filter(({ s }) => s.role !== 'forca' && s.sets < 4 && (exerciseVolume(s.name)[g] || 0) === 1)
        .sort((a, b) => a.s.sets - b.s.sets);
      // +1 série; se o treino passar das 18, tira 1 série a um exercício de um músculo que não é prioridade
      const ok = cands.find(({ d, i }) => {
        const day = plan.days[d];
        day[i].sets++;
        if (planIsValid(plan)) return true;
        const givers = day.map((x, j) => ({ x, j })).filter(({ x, j }) => j !== i && x.role !== 'forca' && x.sets > 2 && !groups.includes(mainGroup(x.name)))
          .sort((a, b) => b.x.sets - a.x.sets);
        for (const { x } of givers) {
          x.sets--;
          if (planIsValid(plan)) return true;
          x.sets++;
        }
        day[i].sets--;
        return false;
      });
      if (!ok) break;
      boosted[g] = (boosted[g] || 0) + 1;
    }
  }
  return boosted;
}
function balanceText(b) {
  const L = [`Balanço do plano ${b.n} (${fmtDate(b.start)} – ${fmtDate(addDays(b.end, -1))}, ${b.weeks} ${b.weeks === 1 ? 'semana' : 'semanas'})`];
  L.push(`Treinos: ${b.workouts.done} de ${b.workouts.planned}${b.workouts.home ? ` (+ ${b.workouts.home} em casa)` : ''}`);
  L.push(`Dias maus: ${b.bad.n ? `${b.bad.n} (${badWhyText(b.bad)})` : 'nenhum'}`);
  L.push(`Subi: ${b.up.length ? b.up.map((u) => `${u.name} ${u.dw > 0 ? `+${fmtKg(u.dw)} kg` : `+${u.dr} reps`} (${fmtKg(u.from)}→${fmtKg(u.to)} kg)`).join('; ') : 'nada ainda'}`);
  L.push(`Estagnei: ${b.flat.length ? b.flat.map((f) => `${f.name} (${fmtKg(f.w)} kg)`).join('; ') : 'nada'}`);
  L.push(`Séries por músculo (feitas/planeadas): ${b.muscles.filter((m) => m.planned || m.done).map((m) => `${m.g} ${fmtKg(m.done)}/${fmtKg(m.planned)}`).join(', ')}`);
  L.push(`Peso corporal: ${b.body ? `${fmtKg(b.body.from)} → ${fmtKg(b.body.to)} kg (${b.body.diff >= 0 ? '+' : ''}${fmtKg(b.body.diff)} kg)` : 'sem registos'}`);
  L.push(`Mobilidade: ${b.mobility.days} de ${b.mobility.of} dias`);
  const pr = balancePriorities(b);
  if (pr.groups.length) L.push(`Próximo plano: mais séries para ${pr.groups.join(', ')}${pr.stagnant.length ? `; troca ${pr.stagnant.join(', ')}` : ''}`);
  return L.join('\n');
}

// Sequência de semanas seguidas com pelo menos um treino
function weekStreak() {
  const weeks = new Set(db.sessions.map((s) => isoDate(mondayOf(parseDate(s.date)))));
  let cur = mondayOf(agora());
  if (!weeks.has(isoDate(cur))) cur.setDate(cur.getDate() - 7); // a semana atual ainda pode vir
  let n = 0;
  while (weeks.has(isoDate(cur))) { n++; cur.setDate(cur.getDate() - 7); }
  return n;
}

// ---------------------------------------------------------------------
// 3. Treino em curso (rascunho guardado a cada toque)
// ---------------------------------------------------------------------
const draftKey = (iso, dow) => `${iso}|${dow}`;
const newDrops = () => [{ w: '', r: '', done: false }, { w: '', r: '', done: false }]; // 2.º drop é opcional
function getDraft(iso, dow) {
  const key = draftKey(iso, dow);
  const draft = db.drafts[key] || { date: iso, dow, entries: [] };
  const slots = daySlots(dow, iso);
  const names = slots.map((s) => s.name);
  const mod = draftMods(draft, iso); // check-in ajustado (−1 série, RIR +1) ou semana leve (−1 série, −10%)
  // Dropsets de hoje: os do plano; se um não puder ficar (1.ª vez, peso mínimo, outro
  // exercício do mesmo músculo a seguir…), passa para outro exercício elegível
  const entryOf = (slot) => draft.entries.find((e) => e.slotId === slot.id && e.exercise === slot.name);
  const wOf = (slot) => { const e = entryOf(slot); if (!e) return undefined; const ws = e.sets.map((x) => num(x.w)).filter((w) => w > 0); return ws.length ? ws[ws.length - 1] : undefined; };
  const dt = dropsToday(slots, dow, wOf);
  draft.entries = slots.map((slot, i) => {
    const dropToday = dt.ids.has(slot.id);
    const dropFrom = dt.moved[slot.id];
    const nSets = mod.minusSet ? Math.max(1, slot.sets - 1) : slot.sets;
    const ex = draft.entries.find((e) => e.slotId === slot.id && e.exercise === slot.name);
    if (ex) {
      // Ajusta o número de séries sem perder o que já foi escrito
      while (ex.sets.length > nSets && !ex.sets[ex.sets.length - 1].done) ex.sets.pop();
      while (ex.sets.length < nSets) ex.sets.push({ w: (ex.sets[0] || {}).w || '', r: '', rir: null, done: false });
      if (dropToday && !ex.drops) ex.drops = newDrops();
      if (!dropToday && !(ex.drops || []).some((d) => d.done)) delete ex.drops; // um drop já feito fica
      if (dropFrom && ex.drops) ex.dropFrom = dropFrom; else delete ex.dropFrom;
      ex.rirPlus = mod.rirPlus;
      return ex;
    }
    // Peso sugerido conforme o contexto (o que vem antes no treino de hoje)
    // Calistenia feita antes deste exercício (pull-ups explosivos, dips a seguir ao press) também cansa
    const cp = caliPrior(dow, names, i);
    const sug = contextSuggestion(slot.name, priorSets(names, i, (j) => slots[j].sets) + cp, cp);
    let startW = sug.w ?? '';
    if (startW !== '' && mod.wFactor !== 1 && startW > 0) startW = roundEquip(slot.name, startW * mod.wFactor);
    return {
      slotId: slot.id, exercise: slot.name, rirPlus: mod.rirPlus,
      sets: Array.from({ length: nSets }, () => ({ w: startW === '' ? '' : kgStr(startW), r: '', rir: null, done: false })),
      ...(sug.note ? { ctxNote: sug.note } : {}),
      ...(mod.wFactor !== 1 ? { deloadNote: true } : {}),
      ...(dropToday ? { drops: newDrops() } : {}),
      ...(dropToday && dropFrom ? { dropFrom } : {}),
    };
  });
  for (const c of caliOfDay(dow)) caliState(draft, c.key);
  draft.ramp ||= [];
  draft.warmup ||= [];
  draft.stretch ||= [];
  draft.cardio ||= { machine: CARDIO_MACHINES[0], min: '12', done: false };
  db.drafts[key] = draft;
  return draft;
}

// ---------------------------------------------------------------------
// 4. Terminar treino: progressão automática + recordes pessoais
// ---------------------------------------------------------------------
function finishWorkout(draft) {
  const slots = daySlots(draft.dow, draft.date);
  const inc = num(db.settings.increment) || 2.5;
  const changes = [], prs = [], entries = [];
  const badDay = !!(draft.checkin && checkinBad(draft.checkin)); // check-in mau: falhas não contam
  const adjusted = !!draft.adjust;                              // aceitou o treino ajustado (−1 série, RIR +1)
  const deloadDay = isDeload(draft.date);                       // semana leve: a progressão não mexe

  // Contexto: posição no treino e séries dos mesmos músculos feitas antes
  const names = draft.entries.map((e) => e.exercise);
  const doneSets = draft.entries.map((e) => e.sets.filter((s) => s.done && !s.warm).length);
  // Calistenia: entra no histórico, na progressão por níveis e na fadiga
  const caliDone = caliOfDay(draft.dow).map((c) => {
    const st = (draft.cali || {})[c.key];
    const vals = st ? caliVals(st) : [];
    const lvl = caliLvl(c.key, st ? st.level : caliLevel(c.key));
    return { c, st, vals, lvl };
  });
  const caliSetsDone = (c) => (caliDone.find((x) => x.c === c) || { vals: [] }).vals.length;
  draft.entries.forEach((e, i) => {
    const slot = slots.find((s) => s.id === e.slotId);
    const mk = (s) => ({ w: num(s.w) ?? 0, r: num(s.r) ?? 0, rir: hasRir(s.rir) ? s.rir : null });
    // Séries de aquecimento (confirmadas) não contam: ficam à parte
    const sets = e.sets.filter((s) => s.done && !s.warm).map(mk);
    const warm = e.sets.filter((s) => s.done && s.warm).map(mk);
    if (!slot || !sets.length) return;
    const drops = (e.drops || []).filter((d) => d.done).map((d) => ({ w: num(d.w) ?? 0, r: num(d.r) ?? 0 }));
    // Os drops ficam no histórico mas não contam para a progressão nem para os recordes
    entries.push({ slotId: e.slotId, exercise: e.exercise, role: slot.role, repMin: slot.repMin, repMax: slot.repMax, planned: e.sets.length, sets,
      pos: i + 1, prior: priorSets(names, i, (j) => doneSets[j]) + caliPrior(draft.dow, names, i, caliSetsDone),
      ...(caliPrior(draft.dow, names, i, caliSetsDone) ? { cali: caliPrior(draft.dow, names, i, caliSetsDone) } : {}),
      ...(warm.length ? { warm } : {}), ...(drops.length ? { drops } : {}) });
  });
  const cali = caliDone.filter((x) => x.vals.length).map(({ c, st, vals, lvl }) => {
    const prior = caliBefore(c, names, (j) => doneSets[j]); // ex. dips depois do press de peito
    caliRecord(c.key, draft.date, st.level, vals, st.posture, prior);
    // after = quantos exercícios feitos vieram antes (para a ordem no resumo)
    const after = caliAt(c) === 'press' ? entries.filter((e) => e.pos <= caliPos(c, names)).length : undefined;
    return { key: c.key, title: c.title, level: st.level, name: lvl.name, unit: lvl.unit, target: lvl.target, sets: vals, met: caliMet(lvl, vals), ...(st.posture ? { posture: true } : {}), ...(prior ? { prior } : {}), ...(after !== undefined ? { after } : {}) };
  });
  if (!entries.length && !cali.length) return null;

  // Estado da progressão antes e depois desta sessão: um «dia mau» (já ou mais tarde)
  // repõe o de antes; «afinal foi normal» volta ao de depois.
  const prog = {};
  for (const e of entries) if (!prog[e.exercise]) prog[e.exercise] = { b: clone(db.exercises[e.exercise]) };
  for (const e of entries) {
    // Recordes: compara com tudo o que está para trás
    const prev = bestOf(e.exercise);
    const w = Math.max(...e.sets.map((s) => s.w));
    const e1 = Math.max(...e.sets.map((s) => s.w * (1 + s.r / 30)));
    if (prev.w !== null) {
      if (w > 0 && w > prev.w) prs.push(`${e.exercise}: ${fmtKg(w)} kg (antes ${fmtKg(prev.w)} kg)`);
      else if (w > 0 && e1 > prev.e1 + 0.01) prs.push(`${e.exercise}: 1RM estimado ${fmtKg(Math.round(e1 * 10) / 10)} kg`);
      else if (w === 0 && prev.r0 !== null && Math.max(...e.sets.map((s) => s.r)) > prev.r0) prs.push(`${e.exercise}: ${Math.max(...e.sets.map((s) => s.r))} repetições`);
    }

    // Progressão (com RIR)
    const st = (db.exercises[e.exercise] ||= { below: 0 });
    if (deloadDay) { e.next = st.next; continue; } // semana leve: não mexe na progressão
    const tgt0 = ROLES[e.role] || ROLES.hiper;
    const tgt = adjusted ? { ...tgt0, rirMin: tgt0.rirMin + 1, rirMax: tgt0.rirMax + 1, rir: rirText(e.role, 1) } : tgt0;
    const rirs = e.sets.map((s) => s.rir).filter(hasRir);
    const easy = rirs.length > 0 && Math.min(...rirs) > tgt.rirMax; // sobrou mais do que o alvo em todas as séries registadas
    const allMax = e.sets.length >= e.planned && e.sets.every((s) => s.r >= e.repMax);
    const anyBelow = e.sets.some((s) => s.r < e.repMin);
    const failedLow = e.sets.some((s) => s.r < e.repMin && s.rir === 0); // falha real abaixo do alvo
    // Fadiga do contexto: hoje veio depois de mais trabalho dos mesmos músculos do que da última vez
    const refPrior = st.ctx ? st.ctx.prior : null;
    // Calistenia feita antes hoje, nos mesmos músculos: menos reps também se explicam por ela
    const caliTired = (e.cali || 0) > 0;
    const fatigued = (refPrior !== null && e.prior - refPrior >= CTX_GAP) || caliTired;
    const mus = (MUSCLE_PT[((LIB[e.exercise] || {}).muscles || [])[0]] || '').toLowerCase();
    const bwEx = isBodyweight(e.exercise);
    const lib = LIB[e.exercise] || {};
    const u = lib.hold ? 's' : 'reps';
    const core = !!(lib.hold || lib.next || lib.weighted || lib.advanced); // core por níveis (pranchas difíceis, ab wheel, body saw)
    const maxTxt = lib.hold ? `Aguentaste ${e.repMax} s em todas as séries` : `Passaste as ${e.repMax} reps em todas as séries`;
    if (allMax && core) {
      // Core: no máximo do intervalo → variante seguinte mais difícil ou mais peso
      st.below = 0;
      if (lib.weighted) {
        st.next = round05(w + inc);
        st.hint = { type: 'up', text: `${maxTxt}. Põe mais peso nas costas: ${fmtKg(st.next)} kg (+${fmtKg(inc)}).` };
        changes.push(`↑ ${e.exercise}: ${fmtKg(st.next)} kg`);
      } else if (lib.next) {
        st.next = w; st.outgrown = true; // não volta a ser escolhida nos próximos planos
        st.hint = { type: 'up', text: `${maxTxt}: já está fácil. Passa para a variante mais difícil: ${lib.next}.`, next: lib.next };
        changes.push(`↑ ${e.exercise} → ${lib.next}`);
      } else {
        st.next = w;
        st.hint = { type: 'up', text: `${maxTxt}. Não há variante mais difícil aqui: faz a ida em 4 s e uma pausa de 2 s esticado.` };
        changes.push(`↑ ${e.exercise}: ida em 4 s + pausa esticado`);
      }
    } else if (anyBelow && core && !lib.weighted) {
      // Sem peso para baixar: mantém e tenta chegar ao mínimo
      st.next = w;
      st.hint = { type: 'warn', text: `Ficaste abaixo de ${e.repMin} ${u}. Mantém a variante e tenta chegar lá; se 2 vezes seguidas não der, usa «Trocar exercício».` };
    } else if (allMax && bwEx) {
      // Pull-ups/dips no máximo do intervalo: caneleiras a subir aos poucos e, sem mais peso, descida lenta/pausa
      st.below = 0;
      const step = ankleStepUp(w);
      if (step === undefined) {
        st.next = w;
        st.hint = { type: 'up', text: `Passaste as ${e.repMax} reps em todas as séries. Põe caneleiras (diz no separador Plano que caneleiras tens) ou faz a descida em 4 s.` };
        changes.push(`↑ ${e.exercise}: caneleiras ou descida lenta`);
      } else if (step) {
        st.next = step.kg; st.slow = false;
        st.hint = { type: 'up', text: `Passaste as ${e.repMax} reps em todas as séries. Sobe para ${fmtKg(step.kg)} kg de peso extra: ${comboStr(step)}. Regista ${fmtKg(step.kg)} kg no peso.` };
        changes.push(`↑ ${e.exercise}: +${fmtKg(step.kg)} kg, ${comboStr(step)}`);
      } else {
        st.next = w; st.slow = true;
        st.hint = { type: 'up', text: `Passaste as ${e.repMax} reps em todas as séries${w > 0 ? ` com ${fmtKg(w)} kg de caneleiras` : ''} e já não dá para pôr mais peso: faz a descida em 4 s ou uma pausa de 1–2 s em cima.` };
        changes.push(`↑ ${e.exercise}: descida lenta (4 s) ou pausa em cima`);
      }
    } else if (allMax) {
      const step = easy ? inc * 2 : inc;
      st.next = round05(w + step); st.below = 0;
      st.hint = easy
        ? { type: 'up', text: `Máximo de reps e ainda sobrava (RIR acima de ${tgt.rir}). Sobe mais: ${fmtKg(st.next)} kg (+${fmtKg(step)}).` }
        : { type: 'up', text: `Chegaste ao máximo (${e.repMax} ${u}) em todas as séries. Sobe para ${fmtKg(st.next)} kg.` };
      changes.push(`↑ ${e.exercise}: ${fmtKg(st.next)} kg${easy ? ' (subida maior)' : ''}`);
    } else if ((failedLow || anyBelow) && badDay && !fatigued) {
      // Check-in mau (sono/dores/energia): não conta como falha
      st.next = w;
      st.hint = { type: 'warn', text: `Ficaste abaixo de ${e.repMin} ${u} num dia de check-in mau (sono, dores ou energia). Não conta como falha: mantém ${fmtKg(w)} kg.` };
    } else if ((failedLow || anyBelow) && fatigued) {
      // Descida explicada pela fadiga do contexto: não conta como falha, não baixa 10%
      st.next = w;
      st.hint = { type: 'warn', text: caliTired && !(refPrior !== null && e.prior - refPrior >= CTX_GAP)
        ? `Ficaste abaixo de ${e.repMin} ${u}, mas hoje fizeste calistenia antes que cansa ${mus} (${fmtKg(e.cali)} séries). É fadiga da calistenia: não conta como falha.`
        : `Ficaste abaixo de ${e.repMin} ${u}, mas hoje vinhas com mais trabalho de ${mus} antes (${fmtKg(e.prior)} séries; da última vez ${fmtKg(refPrior ?? 0)}). É fadiga do contexto: não conta como falha.` };
    } else if (failedLow) {
      st.next = w;
      st.hint = { type: 'warn', text: `Chegaste à falha (RIR 0) abaixo de ${e.repMin} reps. Mantém ${fmtKg(w)} kg e tenta ganhar repetições.` };
    } else if (anyBelow) {
      st.below = (st.below || 0) + 1;
      if (st.below >= 2) {
        st.next = round05(w * 0.9); st.below = 0;
        st.hint = { type: 'down', text: `Abaixo de ${e.repMin} ${u} duas vezes seguidas. Peso baixado 10% para ${fmtKg(st.next)} kg.` };
        changes.push(`↓ ${e.exercise}: ${fmtKg(st.next)} kg`);
      } else {
        st.next = w;
        st.hint = { type: 'warn', text: `Ficaste abaixo de ${e.repMin} ${u}. Se voltar a acontecer, o peso baixa 10%.` };
      }
    } else { st.next = w; st.below = 0; st.hint = null; }
    st.ctx = { prior: e.prior, pos: e.pos }; // contexto da sugestão guardada
    e.next = st.next;                         // sugestão que saiu desta sessão (para comparar contextos)
  }

  for (const [name, p] of Object.entries(prog)) p.a = clone(db.exercises[name]);
  for (const x of cali) {
    const stt = caliStatus(x.key);
    if (stt.ready && stt.next && !stt.blocked) changes.push(`↑ ${x.title}: meta cumprida 2 vezes seguidas, sobe para ${stt.next.name}`);
    else if (stt.noPosture && stt.next) changes.push(`${x.title}: tempo cumprido 2 vezes seguidas, mas só sobe com a postura marcada nas duas (${stt.lvl.posture})`);
  }
  const session = {
    ...(draft.checkin ? { checkin: { ...draft.checkin, bad: badDay, adjusted } } : {}),
    ...(deloadDay ? { deload: true } : {}),
    ...(overrideOf(draft.dow, draft.date) ? { changed: overrideOf(draft.dow, draft.date).why } : {}),
    id: uid(), date: draft.date, dow: draft.dow, dayName: DAY_NAMES[draft.dow],
    plan: planIndex(draft.date) + 1, week: weekInPlan(draft.date), entries, changes, prs,
    ...(cali.length ? { cali } : {}),
    warmup: (draft.warmup || []).filter(Boolean).length,
    stretch: (draft.stretch || []).filter(Boolean).length,
    routineNames: [...((getPlan(planIndex(draft.date)).warmup || {})[draft.dow] || []), ...((getPlan(planIndex(draft.date)).stretch || {})[draft.dow] || [])],
    cardio: draft.cardio && draft.cardio.done ? { machine: draft.cardio.machine, min: num(draft.cardio.min) || 0 } : null,
    prog,
  };
  db.sessions.push(session);
  db.sessions.sort((a, b) => a.date.localeCompare(b.date));
  if (draft.bad) setSessionBad(session, draft.bad); // marcado durante o treino: não conta
  delete db.drafts[draftKey(draft.date, draft.dow)];
  save();
  return session;
}

function autoFinishOldDrafts() {
  const today = todayIso();
  for (const [key, d] of Object.entries(db.drafts)) {
    if (d.date >= today) continue;
    if ((d.entries.some((e) => e.sets.some((s) => s.done)) || Object.values(d.cali || {}).some((c) => c.sets.some((x) => x.done))) && !isRestDay(d.dow)) finishWorkout(d);
    delete db.drafts[key];
  }
  save();
}

// ---------------------------------------------------------------------
// 5. Interface: estado, toast, cabeçalho
// ---------------------------------------------------------------------
// ui.dow = tipo de treino à vista (1–5; 6/0 = descanso); ui.sel diz em que dia da semana está
// (o domingo pode ter um Push). Sem ui.sel para esse treino, é o dia normal dele.
const ui = { tab: 'treino', dow: dowOf(todayIso()), sel: null, progExercise: null, progMetric: 'peso', flip: {} };
function selectDay(day, dow = dowOf(dateOfDow(day))) { ui.sel = { day, dow }; ui.dow = dow; }
const selectToday = () => selectDay(agora().getDay());
const selDay = () => (ui.sel && ui.sel.dow === ui.dow ? ui.sel.day : ui.dow);
const $ = (sel) => document.querySelector(sel);

function toast(msg) {
  const t = $('#toast');
  t.textContent = msg; t.classList.add('show');
  clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('show'), 2600);
}

function setHeader(title, sub, showPlan = true) {
  $('#titulo').textContent = title;
  $('#subtitulo').textContent = sub || '';
  const pi = $('#planinfo');
  if (!showPlan) { pi.innerHTML = ''; return; }
  const idx = planIndex(), w = weekInPlan();
  const next = planStart(idx + 1);
  const streak = weekStreak();
  pi.innerHTML = `<span class="hl">Plano ${idx + 1} · Semana ${w} de ${planWeeks(idx)}</span>
    <span>${next === addDays(isoDate(mondayOf(agora())), 7) ? 'Plano novo na segunda' : 'Novo plano a ' + fmtDate(next)}</span>
    ${streak ? `<span>🔥 ${streak} ${streak === 1 ? 'semana seguida' : 'semanas seguidas'}</span>` : ''}`;
}

function render() {
  for (const v of ['treino', 'noite', 'progresso', 'plano']) $(`#view-${v}`).hidden = ui.tab !== v;
  document.querySelectorAll('.tabbar button').forEach((b) => b.classList.toggle('active', b.dataset.tab === ui.tab));
  if (ui.tab === 'treino') renderTreino();
  if (ui.tab === 'progresso') renderProgresso();
  if (ui.tab === 'plano') renderPlano();
  if (ui.tab === 'noite') renderNoite();
}

// ---------------------------------------------------------------------
// 6. Figura do corpo (SVG) com os músculos do dia em destaque
//    p = principal (vermelho laca), s = secundário (sakura)
// ---------------------------------------------------------------------
function bodySvg(prim, sec) {
  const c = (m) => `m${prim.has(m) ? ' p' : sec.has(m) ? ' s' : ''}`;
  const both = (m, l, r) => `<path class="${c(m)}" d="${l}"/><path class="${c(m)}" d="${r}"/>`;
  const ell = (m, x, y, rx, ry, rot = 0) => `<ellipse class="${c(m)}" cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" transform="rotate(${rot} ${x} ${y})"/>`;
  const pair = (m, x, y, rx, ry, rot = 0) => ell(m, x, y, rx, ry, rot) + ell(m, 100 - x, y, rx, ry, -rot);
  const base = `
    <circle class="base" cx="50" cy="15" r="10"/>
    <rect class="base" x="45" y="24" width="10" height="8" rx="3"/>
    <path class="base" d="M30 34 Q50 28 70 34 L72 60 Q70 92 64 98 L36 98 Q30 92 28 60 Z"/>
    <path class="base" d="M36 96 L64 96 L66 112 L52 116 L48 116 L34 112 Z"/>
    <circle class="base" cx="20" cy="100" r="4"/><circle class="base" cx="80" cy="100" r="4"/>
    <ellipse class="base" cx="41" cy="148" rx="5" ry="5"/><ellipse class="base" cx="59" cy="148" rx="5" ry="5"/>
    <ellipse class="base" cx="40" cy="194" rx="6" ry="3"/><ellipse class="base" cx="60" cy="194" rx="6" ry="3"/>`;
  const front = base +
    pair('shoulders', 29, 41, 8, 7) +
    both('chest', 'M49 36 L37 37 Q29 45 33 55 Q41 60 49 57 Z', 'M51 36 L63 37 Q71 45 67 55 Q59 60 51 57 Z') +
    pair('biceps', 25, 60, 5, 10, 8) +
    pair('forearms', 21, 82, 4.5, 12, 8) +
    `<rect class="${c('abs')}" x="43" y="59" width="14" height="32" rx="5"/>` +
    both('obliques', 'M41 60 Q34 72 37 90 L42 91 L42 60 Z', 'M59 60 Q66 72 63 90 L58 91 L58 60 Z') +
    pair('abductors', 32, 103, 4, 8) +
    pair('quads', 41, 124, 7.5, 21) +
    pair('adductors', 47.5, 112, 2.6, 11) +
    pair('calves', 40, 170, 5, 16);
  const back = base +
    `<path class="${c('traps')}" d="M50 26 L37 37 L50 45 L63 37 Z"/>` +
    pair('rear', 29, 41, 8, 7) +
    `<path class="${c('upperback')}" d="M42 45 L58 45 L56 60 L44 60 Z"/>` +
    both('lats', 'M41 46 Q31 50 33 70 L45 82 L43 61 Z', 'M59 46 Q69 50 67 70 L55 82 L57 61 Z') +
    `<rect class="${c('lowerback')}" x="44" y="63" width="12" height="24" rx="4"/>` +
    pair('triceps', 25, 60, 5, 10, 8) +
    pair('forearms', 21, 82, 4.5, 12, 8) +
    pair('glutes', 43, 102, 8, 9) +
    pair('hamstrings', 41, 129, 7, 18) +
    pair('calves', 40, 167, 6, 14);
  return `<svg class="body-svg" viewBox="0 0 210 202" role="img" aria-label="Músculos trabalhados hoje">
    <g>${front}</g><g transform="translate(110 0)">${back}</g></svg>`;
}

function dayMuscles(slots) {
  const prim = new Set(), sec = new Set();
  for (const s of slots) {
    const ex = LIB[s.name]; if (!ex) continue;
    ex.muscles.forEach((m) => prim.add(m));
    ex.sec.forEach((m) => sec.add(m));
  }
  prim.forEach((m) => sec.delete(m));
  return { prim, sec };
}

function estimateMinutes(slots) {
  const r = db.settings.rest;
  const secs = slots.reduce((t, s) => t + s.sets * (40 + (r[s.role] || 90)) + (s.drop ? 60 : 0), 0) + slots.length * 45;
  return Math.round(secs / 60) + 7; // + ~3–4 min de aquecimento + ~3–4 min de alongamentos (cardio não conta)
}

// =====================================================================
// SEPARADOR "TREINO"
// =====================================================================
// Avisos no topo do Treino: semana leve, balanço do plano e treino de ontem por fazer
function planBanners(isToday) {
  const out = [];
  if (isDeload()) {
    out.push(`<div class="card plan-banner"><b>🌿 Semana leve</b> até ${fmtDate(db.deload.end, true)}: menos 1 série por exercício e pesos −10%.
      <div class="row" style="margin-top:8px"><button class="btn btn-sm" data-action="deload-stop">Terminar semana leve</button></div></div>`);
  } else if (deloadSuggested()) {
    out.push(`<div class="card plan-banner warn"><b>Rendimento a descer</b> em 2 treinos seguidos (3 ou mais exercícios abaixo da vez anterior). Sugestão: uma <b>semana mais leve</b>, com menos 1 série por exercício e pesos −10%. É só uma sugestão.
      <div class="row" style="margin-top:8px"><button class="btn btn-sm btn-primary" data-action="deload-start">Fazer semana leve</button><button class="btn btn-sm" data-action="deload-no">Agora não</button></div></div>`);
  }
  const bi = balanceDue();
  if (bi !== null) out.push(`<div class="card plan-banner"><b>📊 Balanço do plano ${bi + 1}</b>: o que subiu, o que estagnou e o que muda no próximo plano.
      <div class="row" style="margin-top:8px"><button class="btn btn-sm btn-primary" data-action="balance" data-idx="${bi}">Ver balanço</button></div></div>`);
  const m = isToday ? missedYesterday() : null;
  if (m) out.push(`<div class="card plan-banner"><b>Ontem (${DIAS[weekdayOf(m.iso)]} · ${DAY_NAMES[m.dow]}) ficou por fazer.</b> O que fazes hoje?
      <div class="day-grid" style="margin-top:8px">
        <button class="btn btn-sm" data-action="missed" data-c="ontem">Treino de ontem</button>
        <button class="btn btn-sm" data-action="missed" data-c="hoje">Treino de hoje</button>
        <button class="btn btn-sm btn-primary" data-action="missed" data-c="juntar">Juntar os dois (curto)</button>
      </div></div>`);
  return out.join('');
}
// Balanço já visto? db.balanceSeen[idx] = data em que foi aberto (true em dados antigos).
// Quem o abriu a meio volta a ter o aviso no último dia do plano, com os números finais.
function balanceWasSeen(idx) {
  const seen = (db.balanceSeen || {})[idx], last = addDays(planStart(idx + 1), -1);
  return seen === true || (!!seen && (seen >= last || todayIso() < last));
}
// Balanço a mostrar: o plano acabou (ou está na última semana, de sexta em diante) e ainda não foi visto
function balanceDue() {
  const idx = planIndex(), w = weekInPlan(), wd = agora().getDay();
  if (w === planWeeks(idx) && (wd >= 5 || wd === 0) && !balanceWasSeen(idx) && db.sessions.some((x) => x.plan === idx + 1)) return idx;
  if (idx > 0 && !balanceWasSeen(idx - 1) && db.sessions.some((x) => x.plan === idx)) return idx - 1;
  return null;
}
function overrideNote(dow, iso) {
  const o = overrideOf(dow, iso);
  if (!o) return '';
  if (o.why === 'juntar') return `<div class="hint hint-ctx">Versão curta de ${DAY_NAMES[o.from]} + ${DAY_NAMES[dow]} (os exercícios principais dos dois, menos 1 série). <button class="link" data-action="unjoin">Desfazer</button></div>`;
  return `<div class="hint hint-ctx">Semana reorganizada (dia sem ginásio): entra ${o.added.map((a) => `${esc(a.name)} (de ${DIAS[a.from]})`).join(', ')}.</div>`;
}
// Período sem ginásio em texto: «20 dez → 27 dez (8 dias)»
function offRunText(r) {
  return r.start === r.end ? fmtDate(r.start, true) : `${fmtDate(r.start, true)} → ${fmtDate(r.end, true)} (${r.len} dias)`;
}
const offRunNote = (r) => (r.long
  ? `Mais de ${OFF_PAUSE_DAYS} dias seguidos: o plano pausa (as semanas sem ginásio de segunda a sexta não contam para as 4 semanas).`
  : `Até ${OFF_PAUSE_DAYS} dias: não conta como falhado e o plano segue normalmente.`);
// Formulário «vários dias sem ginásio» (De / Até)
function offRangeForm(from, id = 'off') {
  return `<div class="row off-range"><label class="small">De <input type="date" id="${id}-from" value="${from}"></label>
    <label class="small">Até <input type="date" id="${id}-to" value="${from}"></label>
    <button class="btn btn-sm btn-primary" data-action="off-range" data-id="${id}">Marcar</button></div>`;
}
// TREINO EM CASA: o dia «Sem ginásio», no tipo de dia do plano
function homeCard(dow, iso) {
  const run = offRunOf(iso);
  const done = homeDone(iso);
  const runTxt = run ? `<p class="small muted" style="margin:6px 0 0">Sem ginásio: ${offRunText(run)}. ${offRunNote(run)}</p>` : '';
  const back = `<div class="row" style="margin-top:8px;flex-wrap:wrap">
      <button class="btn btn-sm" data-action="off-day" data-iso="${iso}">Afinal vou ao ginásio</button>
      ${run && run.days.length > 1 ? `<button class="btn btn-sm btn-ghost" data-action="off-run-del" data-iso="${iso}">Tirar o período todo</button>` : ''}</div>`;
  const keys = homeKeys(dow);
  const prim = new Set(), sec = new Set();
  for (const k of keys) { HOME_EX[k].muscles.forEach((m) => prim.add(m)); (HOME_EX[k].sec || []).forEach((m) => sec.add(m)); }
  prim.forEach((m) => sec.delete(m));
  if (done) {
    const UP = { target: 'meta sobe', level: 'nível seguinte 🌸', max: 'último nível no máximo 🌸', posture: 'fica neste nível até marcares a postura' };
    const rows = done.items.map((it) => {
      const ex = HOME_EX[it.key], lvl = ex.levels[it.level], p = homeProg(it.key), nl = ex.levels[p.level];
      const next = `${esc(nl.name)} ${nl.sets} × ${p.target} ${homeUnit(nl)}`;
      return `<li><b>${esc(it.prev || lvl.name)}</b>: ${it.sets.join(', ')} ${homeUnit(lvl)}${it.met ? ' ✓' : ''}<br><span class="small muted">${it.up ? `${UP[it.up]} · ` : ''}próxima vez: ${next}</span></li>`;
    }).join('');
    return `<div class="card home-card home-done"><div class="row"><h2 style="margin:0">🏠 Treino em casa feito</h2><span class="spacer"></span><span class="tag">${esc(DAY_NAMES[dow])}</span></div>
      <ul class="pr-list" style="text-align:left">${rows}</ul>
      <p class="small muted" style="margin:4px 0 0">Progressão à parte do ginásio: não mexe nos teus pesos. A rotina da noite é a mesma de sempre.</p>
      <div class="row" style="margin-top:8px"><button class="btn btn-sm" data-action="home-undo" data-iso="${iso}">Desfazer e editar</button><button class="btn btn-sm btn-ghost" data-tab="noite">🌙 Rotina da noite</button></div>
      ${runTxt}</div>`;
  }
  const d = homeDraft(iso, dow);
  const warm = homeWarmup(dow).map((m, i) => `<div class="routine ${d.warm[i] ? 'done' : ''}">
      <button class="tick" data-action="home-warm" data-iso="${iso}" data-i="${i}" aria-label="Marcar como feito">✓</button>
      <div class="routine-txt"><b>${esc(m.name)}</b> <span class="dose">${esc(m.dose)}</span><p>${esc(m.desc)}</p></div></div>`).join('');
  const blocks = keys.map((k) => homeBlock(k, homeState(iso, dow, k), iso)).join('');
  return `<div class="card home-card"><div class="row"><h2 style="margin:0">🏠 Treino em casa · ${esc(DAY_NAMES[dow])}</h2><span class="spacer"></span><span class="tag">≈${homeMinutes(dow)} min</span></div>
      <div class="today-card" style="margin-top:8px">${bodySvg(prim, sec)}<div><p class="small" style="margin:0">Dia sem ginásio: treino em casa <b>opcional</b>, só com o peso do corpo e coisas de casa (cadeiras, mesa robusta, porta, toalha, mochila com livros, cama, degrau). Descanso ~${HOME_REST} s entre séries.</p>
      <p class="small muted" style="margin:6px 0 0">Cada exercício tem a sua meta. Todas as séries na meta → da próxima vez a meta sobe; no máximo do nível passas para uma variante mais difícil ou mais lenta. Não mexe nos pesos do ginásio.</p></div></div>
      ${runTxt}${back}</div>
    <div class="card routine-card"><div class="row"><h2 style="margin:0">Aquecimento</h2><span class="spacer"></span><span class="tag">~3 min · sem material</span></div>${warm}</div>
    ${blocks}
    <button class="btn btn-primary btn-block" data-action="home-finish" data-iso="${iso}">Terminar treino em casa</button>
    <p class="small muted" style="text-align:center">A rotina da noite é a mesma de sempre (separador Noite).</p>`;
}
// Escolher o treino de uma data (qualquer dia, de hoje em diante)
const dayTypeButtons = (iso, dow) => [1, 2, 3, 4, 5].map((t) =>
  `<button class="btn btn-sm ${t === dow ? 'btn-primary' : ''}" data-action="day-type" data-iso="${iso}" data-t="${t}" aria-pressed="${t === dow}">${DAY_NAMES[t]}</button>`).join('');
function dayPicker(iso, dow) {
  const wd = weekdayOf(iso), today = iso === todayIso(), when = today ? 'hoje' : DIAS[wd].toLowerCase();
  if (iso < todayIso()) return '';
  if (trainedOn(iso) || homeStarted(iso) || homeDone(iso) || (today && Object.values(db.drafts).some((d) => d.date === iso && draftStarted(d)))) return '';
  const changed = dowOf(iso) !== wd;
  const types = `<div class="row day-types">${dayTypeButtons(iso, dow)}${changed ? `<button class="btn btn-sm btn-ghost" data-action="day-type" data-iso="${iso}" data-t="${wd}">${isRestDay(wd) ? 'Descanso' : 'Treino normal'}</button>` : ''}</div>`;
  // Dia normal: fechado, para não ocupar o ecrã; dia com treino escolhido: aberto
  return changed
    ? `<div class="card day-picker"><b>Treino de ${when}: ${DAY_NAMES[dow]}</b> <span class="small muted">Podes trocar:</span>${types}</div>`
    : `<details class="card day-picker"><summary>🔀 Fazer outro treino ${today ? 'hoje' : `na ${when}`}</summary>${types}</details>`;
}
// Próximos 8 dias, com o treino de cada um (dá para trocar)
function nextDaysCard() {
  const next = planStart(planIndex() + 1);
  const rows = Array.from({ length: 8 }, (_, k) => addDays(todayIso(), k)).map((d) => {
    const ses = db.sessions.filter((x) => x.date === d), rest = isRestDay(weekdayOf(d)), cur = dowOf(d);
    const opts = [...(rest ? [weekdayOf(d)] : []), 1, 2, 3, 4, 5];
    const going = Object.values(db.drafts).find((x) => x.date === d && draftStarted(x)); // já começado: não troca
    return `<div class="next-day"><span>${fmtDate(d, true)}</span>
      ${ses.length ? `<b>${ses.map((x) => esc(x.dayName || DAY_NAMES[x.dow])).join(' + ')} ✓</b>` : going ? `<b>${DAY_NAMES[going.dow]} (a meio)</b>`
        : `<select data-daytype="${d}" aria-label="Treino de ${fmtDate(d, true)}">${opts.map((t) => `<option value="${t}" ${t === cur ? 'selected' : ''}>${DAY_NAMES[t]}</option>`).join('')}</select>`}
      ${isOff(d) ? '<span class="tag">Sem ginásio</span>' : ''}${d === next ? `<span class="tag">Começa o plano ${planIndex() + 2}</span>` : ''}</div>`;
  }).join('');
  return `<div class="card" data-next-days><h2>Próximos dias</h2>
    <p class="small muted" style="margin-top:0">Podes trocar o treino de cada dia. Se esse treino já estava noutro dia da semana, os dois trocam entre si. Nos dias sem ginásio, o treino em casa é opcional.</p>${rows}</div>`;
}
// «Mantive a postura»: só aparece nos níveis que a pedem (L-sit)
function postureRow(lvl, st, action, data) {
  if (!lvl.posture) return '';
  return `<button class="posture-row ${st.posture ? 'on' : ''}" data-action="${action}" ${data} aria-pressed="${!!st.posture}"><span class="box">✓</span><span><b>Mantive a postura</b> em todas as séries<br><span class="small muted">${esc(lvl.posture)}. Sem isto não sobes de nível.</span></span></button>`;
}
// Um exercício do treino em casa: nível, variante, meta de hoje, séries a registar
function homeBlock(key, st, iso) {
  const ex = HOME_EX[key], lvl = ex.levels[st.level], n = ex.levels.length, unit = homeUnit(lvl), hold = lvl.unit === 's';
  const data = `data-key="${key}" data-iso="${iso}"`;
  const rows = st.sets.map((x, j) => `<div class="set cali-set home-set ${x.done ? 'done' : ''}" data-home="${key}" data-iso="${iso}" data-j="${j}">
      <span class="n">${j + 1}</span>
      <div class="inp"><input type="text" inputmode="numeric" data-home-v value="${esc(x.v)}" placeholder="${st.target}" aria-label="${hold ? 'Segundos' : 'Repetições'} série ${j + 1}"><span>${unit}</span></div>
      ${hold ? `<button class="btn btn-sm play" data-action="home-timer" ${data} data-j="${j}">▶ ${st.target} s</button>` : '<span></span>'}
      <button class="check" data-action="home-tick" ${data} data-j="${j}" aria-label="Marcar série ${j + 1} como feita">✓</button>
    </div>`).join('');
  const last = homeLast(key, iso);
  const lastTxt = last ? `<p class="small muted" style="margin:4px 0 0">Última vez (${fmtDate(last.date)}${last.prev ? `, ${esc(last.prev)}` : last.level !== st.level ? `, ${esc(ex.levels[last.level].name)}` : ''}): ${last.sets.join(', ')} ${homeUnit(ex.levels[last.level])}${last.met ? ' · meta cumprida ✓' : ''}</p>` : '';
  const nxt = ex.levels[st.level + 1];
  const goal = st.target < lvl.max
    ? `Meta de hoje: ${lvl.sets} × ${st.target} ${unit}${lvl.side ? ' por lado' : ''}. Todas na meta → próxima vez ${Math.min(lvl.max, st.target + homeStep(lvl))}+.`
    : nxt ? `Meta de hoje: ${lvl.sets} × ${st.target} ${unit}${lvl.side ? ' por lado' : ''} (máximo deste nível). Todas na meta${lvl.posture ? ' e postura marcada' : ''} → próxima vez: ${esc(nxt.name)}.`
      : `Último nível: ${lvl.sets} × ${st.target} ${unit}${lvl.side ? ' por lado' : ''}. Continua a fazer as reps mais limpas e controladas.`;
  return `<div class="card cali home-ex" data-home-block="${key}">
    <div class="row cali-head"><span class="tag">${esc(ex.title)}</span><span class="small muted">nível ${lvlNo(ex.levels, st.level)}/${lvlTop(ex.levels)}</span><span class="spacer"></span>
      <button class="btn btn-sm btn-ghost" data-action="home-level" ${data} data-to="${st.level - 1}" ${st.level ? '' : 'disabled'} aria-label="Nível anterior">◀</button>
      <button class="btn btn-sm btn-ghost" data-action="home-level" ${data} data-to="${st.level + 1}" ${st.level < n - 1 ? '' : 'disabled'} aria-label="Nível seguinte">▶</button></div>
    <h3 style="margin:6px 0 2px">${esc(lvl.name)} <span class="dose">${lvl.sets} × ${lvl.min}–${lvl.max} ${unit}${lvl.side ? ' por lado' : ''}</span>${lvl.tempo ? ` <span class="tag tag-tempo">tempo ${lvl.tempo}</span>` : ''}</h3>
    <p class="small" style="margin:0 0 4px">${esc(lvl.desc)}</p>
    <p class="small muted" style="margin:0 0 6px">${goal} ${esc(ex.where)}.</p>
    ${ex.wrists ? '<p class="small muted" style="margin:0 0 6px">Aquece bem os pulsos antes (1 min).</p>' : ''}
    ${rows}${nxt ? postureRow(lvl, st, 'home-posture', data) : ''}${lastTxt}
  </div>`;
}
// Botão «Dia mau» (no treino, no ecrã de treino concluído e no histórico).
// id = 'draft' (treino em curso) ou o id da sessão guardada.
function badDayBox(id, cur) {
  const open = ui.badPick === id;
  const keys = badKeys(cur);
  cur = keys.length ? keys : null;
  const head = cur
    ? `<div class="bad-tag"><span>😕 <b>Dia mau</b> · ${keys.map((k) => `${badReason(k).icon} ${esc(badReason(k).label)}`).join(' · ')}</span><button class="link" data-action="bad-open" data-id="${esc(id)}">mudar</button></div>
       <p class="small muted" style="margin:4px 0 0">Fica no histórico, mas não conta para a progressão: não baixa pesos, não conta como falhado, não entra nos recordes nem na «última vez». A próxima sugestão usa a última sessão normal.</p>`
    : `<button class="btn btn-sm bad-btn" data-action="bad-open" data-id="${esc(id)}">😕 Dia mau</button>`;
  const pick = open ? `<div class="bad-pick"><p class="small" style="margin:8px 0 6px">${cur ? 'Motivos (podes escolher vários):' : 'Porquê? Podes escolher vários. A sessão fica guardada com esta etiqueta e não conta para a progressão.'}</p>
      <div class="chips" style="margin:0">${BAD_REASONS.map((x) => `<button class="chip ${keys.includes(x.k) ? 'active' : ''}" aria-pressed="${keys.includes(x.k)}" data-action="bad-toggle" data-id="${esc(id)}" data-k="${x.k}">${keys.includes(x.k) ? '✓ ' : ''}${x.icon} ${esc(x.label)}</button>`).join('')}</div>
      <div class="row" style="margin-top:6px">${cur ? `<button class="btn btn-sm btn-primary" data-action="bad-open" data-id="">Feito</button><button class="btn btn-sm" data-action="bad-set" data-id="${esc(id)}" data-k="">Afinal foi um dia normal</button>` : '<button class="link" data-action="bad-open" data-id="">cancelar</button>'}</div></div>` : '';
  return `<div class="bad-box ${cur ? 'is-bad' : ''}" data-bad-box="${esc(id)}">${head}${pick}</div>`;
}

// Check-in antes do treino: 3 perguntas rápidas
function checkinCard(draft) {
  const c = draft.checkin || {};
  if (!checkinDone(c)) {
    return `<div class="card checkin"><h3 style="margin:0 0 6px">Como estás hoje?</h3>
      ${CHECKIN.map((q) => `<div class="ck-row"><span>${q.label}</span><div class="seg">${q.opts.map((o, v) =>
        `<button class="${c[q.k] === v ? 'active' : ''}" data-action="checkin" data-k="${q.k}" data-v="${v}">${o}</button>`).join('')}</div></div>`).join('')}
    </div>`;
  }
  const txt = CHECKIN.map((q) => `${q.label.split(' ')[0]} ${q.opts[c[q.k]].toLowerCase()}`).join(' · ');
  const bad = checkinBad(c);
  let extra = '';
  if (bad && draft.adjust === undefined) {
    extra = `<p style="margin:8px 0 0">Hoje o corpo não está no melhor. Sugestão: <b>treino ajustado</b>, com menos 1 série por exercício e RIR +1 (pára mais longe da falha), <b>sem baixar o peso</b>.</p>
      <div class="row" style="margin-top:8px"><button class="btn btn-sm btn-primary" data-action="adjust" data-v="1">Aceitar</button><button class="btn btn-sm" data-action="adjust" data-v="0">Ignorar</button></div>`;
  } else if (draft.adjust) {
    extra = '<p style="margin:6px 0 0"><b>Treino ajustado:</b> menos 1 série por exercício e RIR +1, mesmo peso. <button class="link" data-action="adjust" data-v="0">Voltar ao normal</button></p>';
  } else if (bad) {
    extra = '<p class="small muted" style="margin:6px 0 0">Treino normal. Se ficares abaixo das reps hoje, não conta como falha.</p>';
  }
  return `<div class="card checkin ${bad ? 'bad' : ''}"><div class="row"><span class="small">Check-in: ${txt}</span><span class="spacer"></span><button class="link" data-action="checkin-reset">mudar</button></div>${extra}</div>`;
}

function renderTreino() {
  const iso = todayIso();
  const todayDow = agora().getDay();
  const dow = ui.dow, day = selDay(), isToday = day === todayDow, dayIso = dateOfDow(day);
  const view = $('#view-treino');
  const name = DAY_NAMES[dow] || 'Descanso';

  setHeader(isToday ? `Hoje · ${name}` : `${DIAS[day]} · ${name}`, `${DIAS[todayDow]}, ${fmtDate(iso)}`);

  const chips = ORDEM_DIAS.map((d) => {
    const date = dateOfDow(d), t = dowOf(date);
    const cls = ['chip', d === day && 'active', d === todayDow && 'today', isRestDay(t) && 'rest'].filter(Boolean).join(' ');
    return `<button class="${cls}" data-action="pick-day" data-dow="${d}">${DIAS_CURTOS[d]}${' · ' + (isRestDay(t) ? 'Desc.' : DAY_NAMES[t])}${isOff(date) ? ' 🏠' : ''}</button>`;
  }).join('');

  // Treinos propostos ou trocados nos próximos dias: mostra-os também aqui
  const upcoming = Object.keys(db.dayPlan || {}).some((d) => d > iso) ? nextDaysCard() : '';
  if (isRestDay(dow)) {
    const off = isOff(dayIso), when = isToday ? 'hoje' : `no ${DIAS[day].toLowerCase()}`;
    view.innerHTML = `<div class="chips">${chips}</div>${planBanners(isToday)}
      <div class="card rest-box"><div class="big">🌸</div><h2>Dia de descanso${off ? ' · sem ginásio' : ''}</h2>
        <p class="muted">Os músculos crescem enquanto recuperam. Aproveita.</p>
        ${dayIso < iso ? '' : `<p class="small muted">${off ? `Se te apetecer treinar em casa ${when} (opcional), escolhe:` : `Queres treinar ${when}? Escolhe o treino do plano:`}</p>
        <div class="row day-types">${dayTypeButtons(dayIso, dow)}</div>
        ${off ? `<div class="row day-types" style="margin-top:8px"><button class="btn btn-sm btn-ghost" data-action="off-day" data-iso="${dayIso}">Afinal há ginásio</button></div>` : ''}`}</div>
      ${upcoming}
      <button class="btn btn-block" data-tab="noite">🌙 Rotina da noite</button>`;
    return;
  }

  const banners = planBanners(isToday && dow === dowOf(iso)) + dayPicker(dayIso, dow);
  if (isOff(dayIso)) {
    setHeader(`${isToday ? 'Hoje' : DIAS[day]} · Treino em casa`, `${DIAS[todayDow]}, ${fmtDate(iso)}`);
    view.innerHTML = `<div class="chips">${chips}</div>${banners}${homeCard(dow, dayIso)}${upcoming}`; return;
  }
  const slots = daySlots(dow, iso);
  const { prim, sec } = dayMuscles(slots);
  const totalSets = slots.reduce((t, s) => t + s.sets, 0) + caliSetsOf(dow);
  const todayCard = `
    <div class="card today-card">
      ${bodySvg(prim, sec)}
      <div>
        <div class="today-stats">
          <div><b>${slots.length}</b>exercícios</div><div><b>${totalSets}</b>séries</div><div><b>≈${estimateMinutes(slots) + (caliOfDay(dow).length ? caliMinutes(dow) : 0)}</b>min</div>
        </div>
        <div class="muscle-list">
          ${[...prim].map((m) => `<span class="tag p">${MUSCLE_PT[m] || m}</span>`).join('')}
          ${[...sec].map((m) => `<span class="tag s">${MUSCLE_PT[m] || m}</span>`).join('')}
        </div>
      </div>
    </div>`;

  const doneToday = db.sessions.find((s) => s.date === iso && s.dow === dow);
  if (doneToday && !db.drafts[draftKey(iso, dow)]) {
    view.innerHTML = `<div class="chips">${chips}</div>${banners}${summaryCard(doneToday)}
      <button class="btn btn-primary btn-block" data-action="summary">📋 Resumo do dia</button>
      <button class="btn btn-block" data-action="redo">Registar este treino outra vez</button>${upcoming}`;
    return;
  }

  const draft = getDraft(iso, dow);
  const plan = getPlan(planIndex(iso));
  const pressAt = caliPressPos(dow, slots); // dips na barra: logo a seguir ao 1.º press de peito
  view.innerHTML = `<div class="chips">${chips}</div>${banners}${overrideNote(dow, iso)}${checkinCard(draft)}<div class="card bad-card">${badDayBox('draft', draft.bad)}</div>${todayCard}
    <button class="btn btn-block sum-open" data-action="summary">📋 Resumo do dia</button>
    ${warmupCard(plan.warmup[dow] || [], draft)}
    ${caliCard(dow, draft, 'start')}
    ${slots.map((slot, i) => exerciseCard(slot, draft.entries[i], i === firstStrengthIndex(slots) ? draft : null, { draft, slots })
      + (i + 1 === pressAt ? caliCard(dow, draft, 'press') : '')).join('')}
    ${caliCard(dow, draft, 'end')}
    ${stretchCard(plan.stretch[dow] || [], draft)}
    ${CARDIO_DAYS.includes(dow) ? cardioCard(draft) : ''}
    <button class="btn btn-primary btn-block" data-action="finish">Terminar treino</button>
    ${draftStarted(draft) ? '' : `<div class="card off-ask"><b>Sem ginásio?</b> <span class="small muted">Férias, viagem, ginásio fechado: nesses dias há um treino em casa, sem material.</span>
      <div class="row" style="margin-top:8px;flex-wrap:wrap"><button class="btn btn-sm" data-action="off-day" data-iso="${dayIso}">🏠 Sem ginásio ${isToday ? 'hoje' : `${isRestDay(day) ? 'no' : 'na'} ${DIAS[day].toLowerCase()}`}</button>
      <button class="btn btn-sm btn-ghost" data-action="off-range-open">🧳 Vários dias…</button></div>
      ${ui.offRange ? offRangeForm(dayIso, 'offd') : ''}</div>`}
    ${upcoming}
    <p class="small muted" style="text-align:center">Tudo o que escreves fica guardado automaticamente.</p>`;
}

// =====================================================================
// ROTINA DA NOITE (todos os dias, em casa, antes de dormir): ~20–23 min, sem limite.
// Torácica e anca fixas; 2 de posteriores/compressão; flexores da anca e peito/postura
// mudam de noite para noite (sorteio com "semente" = data, sem guardar).
// =====================================================================
const dateOfDow = (dow) => addDays(isoDate(mondayOf(agora())), (dow + 6) % 7); // dia desta semana (Seg–Dom)
function seeded(seed) { let x = (seed * 2654435761) >>> 0 || 1; return () => { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; return x / 4294967296; }; }
const dayNum = (iso) => Math.round(parseDate(iso).getTime() / 864e5);
// avoid = nomes a evitar se houver alternativa (noite anterior);
// gym = nomes já feitos/planeados no ginásio nesse dia: nunca se repetem.
const nightNames = (x) => [x.name, ...(x.same || [])];
function pickNight(day, avoid = new Set(), gym = new Set()) {
  const rnd = seeded(day + 7919);
  const inGym = (x) => nightNames(x).some((n) => gym.has(n));
  const order = (list) => list.map((x) => [rnd(), x]).sort((a, b) => a[0] - b[0]).map((p) => p[1])
    .sort((a, b) => avoid.has(a.name) - avoid.has(b.name));
  const extra = order(NIGHT_ROUTINE.filter((x) => x.cat === 'outra' && !inGym(x)));
  const out = NIGHT_PLAN.flatMap((cat) => {
    const list = NIGHT_ROUTINE.filter((x) => x.cat === cat);
    if (list.every((x) => x.fixed)) return list;
    const [lo, hi] = cat === 'postura' ? NIGHT_POSTURE : cat === 'posteriores' ? NIGHT_HAMS : [1, 1];
    const got = order(list.filter((x) => !inGym(x))).slice(0, hi);
    // Zona toda feita no ginásio → outra zona em falta
    while (got.length < lo && extra.length) got.push(extra.shift());
    return got;
  });
  return out;
}
// Nomes do aquecimento e dos alongamentos do ginásio num dia: os do treino
// planeado (se não foi marcado "sem ginásio") e os de treinos feitos/começados.
function gymRoutineNames(iso) {
  const names = new Set();
  const dows = new Set();
  const wd = dowOf(iso);
  if (!isRestDay(wd) && !(db.off || []).includes(iso)) dows.add(wd);
  for (const d of Object.values(db.drafts || {})) if (d.date === iso && draftStarted(d)) dows.add(d.dow);
  for (const s of db.sessions || []) if (s.date === iso) {
    dows.add(s.dow);
    for (const n of s.routineNames || []) names.add(n);
  }
  const idx = planIndex(iso);
  const plan = idx >= 0 && idx <= planIndex() + 1 ? (db.plans[idx] || (idx === planIndex() ? getPlan(idx) : null)) : null;
  if (plan) for (const dow of dows) for (const n of [...((plan.warmup || {})[dow] || []), ...((plan.stretch || {})[dow] || [])]) names.add(n);
  return names;
}
function nightRoutine(iso) {
  const st = (db.night || {})[iso];
  if (st && st.names && st.names.length) { // já começada: a lista fica fixa
    const list = st.names.map((n) => NIGHT_ROUTINE.find((x) => nightNames(x).includes(n))); // aceita nomes antigos (same)
    if (list.every(Boolean)) return list;
  }
  const day = dayNum(iso), y = addDays(iso, -1);
  const yesterday = new Set(pickNight(day - 1, new Set(pickNight(day - 2).map((x) => x.name)), gymRoutineNames(y)).map((x) => x.name));
  return pickNight(day, yesterday, gymRoutineNames(iso)); // nunca igual à noite anterior nem ao ginásio
}
const nightSecs = (list) => list.reduce((t, x) => t + x.secs + 15, 0); // + ~15 s para mudar de exercício
const nightMins = (list) => Math.round(nightSecs(list) / 60);
const nightState = (iso) => ((db.night ||= {})[iso] ||= { done: [] });
// Ao marcar/saltar o 1.º, guarda a lista para não mudar a meio da noite
function nightLock(iso) { const st = nightState(iso); st.skip ||= []; if (!st.names) st.names = nightRoutine(iso).map((x) => x.name); return st; }
function nightCard(iso) {
  const list = nightRoutine(iso), st = nightState(iso), skip = st.skip || [];
  const done = list.filter((_, i) => st.done[i]).length;
  const skipped = list.filter((_, i) => !st.done[i] && skip[i]).length;
  const gym = gymRoutineNames(iso).size > 0;
  const CAT = { toracica: 'Torácica', anca: 'Anca', flexores: 'Flexores da anca', posteriores: 'Posteriores', peito: 'Peito e ombros', dorsais: 'Dorsais', postura: 'Postura', core: 'Core', outra: 'Outra zona' };
  const items = list.map((x, i) => {
    const sk = !st.done[i] && skip[i];
    const btn = sk ? '' : `<button class="btn btn-sm play" data-action="night-timer" data-iso="${iso}" data-i="${i}" data-secs="${x.secs}" data-side="${x.side ? 1 : 0}">▶ ${fmtSec(x.secs)}</button>`;
    const skipBtn = st.done[i] ? '' : `<button class="btn btn-sm skip-btn" data-action="night-skip" data-iso="${iso}" data-i="${i}">${sk ? 'Desfazer' : 'Saltar'}</button>`;
    return `<div class="routine ${st.done[i] ? 'done' : ''} ${sk ? 'skipped' : ''}">
      <button class="tick" data-action="night-tick" data-iso="${iso}" data-i="${i}" aria-label="Marcar como feito">✓</button>
      <div class="routine-txt"><span class="tag">${CAT[x.cat]}</span> <b>${esc(x.name)}</b> <span class="dose">${sk ? 'saltado' : esc(x.dose)}</span>${sk ? '' : `<p>${esc(x.desc)}</p>`}</div><div class="routine-btns">${btn}${skipBtn}</div>
    </div>`;
  }).join('');
  const end = done === list.length ? ' · 🌸 rotina completa, bom descanso!' : done + skipped === list.length ? ' · rotina terminada, bom descanso!' : '';
  return `<div class="card routine-card night-card">
      <div class="row"><h2 style="margin:0">🌙 Rotina da noite</h2><span class="spacer"></span><span class="tag">~${nightMins(list)} min · em casa</span></div>
      <p class="small muted" style="margin:4px 0 6px">Todos os dias, antes de dormir, separada do treino. Torácica, anca e 2 de posteriores/compressão (para o L-sit) todas as noites; flexores da anca, peito/ombros, dorsais e 3 de postura (costas e ombros) variam de dia para dia, sem nada que arredonde as costas${gym ? ', sem repetir o aquecimento nem os alongamentos do ginásio de hoje' : ''}. Movimentos calmos, alongamentos de 30–45 s, nada intenso.</p>
      <p class="small"><b>${done}/${list.length}</b> feitos${skipped ? ` · ${skipped} ${skipped === 1 ? 'saltado' : 'saltados'}` : ''}${end}</p>
      ${items}
    </div>`;
}
function renderNoite() {
  const iso = todayIso();
  setHeader('Rotina da noite', `${DIAS[agora().getDay()]}, ${fmtDate(iso)}`);
  const wd = agora().getDay();
  const hs = CALI_BY.hs.days.includes(wd) ? handstandCard(iso) : '';
  $('#view-noite').innerHTML = `${hs}${nightCard(iso)}${mobilityCard()}${flexDue() ? flexCard() : ''}`;
}

// Dias com mobilidade: aquecimento/alongamentos nos treinos, rotina da noite
// (ou a antiga rotina de casa do fim de semana)
function mobilityDates() {
  const set = new Set();
  for (const s of db.sessions) if ((s.warmup || 0) + (s.stretch || 0) > 0) set.add(s.date);
  for (const d of Object.values(db.drafts)) if ([...(d.warmup || []), ...(d.stretch || [])].some(Boolean)) set.add(d.date);
  for (const [iso, h] of Object.entries(db.home || {})) if ((h.done || []).some(Boolean)) set.add(iso);
  for (const [iso, h] of Object.entries(db.night || {})) if ((h.done || []).some(Boolean)) set.add(iso);
  return set;
}
function mobilityCard() {
  const dates = mobilityDates();
  const mon = isoDate(mondayOf(agora()));
  const week = (start) => Array.from({ length: 7 }, (_, k) => addDays(start, k));
  const thisWeek = week(mon), n = thisWeek.filter((d) => dates.has(d)).length;
  const dots = thisWeek.map((d, k) => `<span class="mob-dot ${dates.has(d) ? 'on' : ''} ${d === todayIso() ? 'today' : ''}">${DIAS_CURTOS[(k + 1) % 7][0]}</span>`).join('');
  const past = [1, 2, 3, 4, 5].map((w) => {
    const start = addDays(mon, -7 * w), c = week(start).filter((d) => dates.has(d)).length;
    return `<div class="mob-row"><span class="small muted">${fmtDate(start)}</span><span class="vol-bar"><span class="vol-fill ${c >= 7 ? '' : 'warn'}" style="width:${(c / 7) * 100}%"></span></span><b class="small">${c}/7</b></div>`;
  }).join('');
  return `<div class="card" id="mobilidade">
    <div class="row"><h2 style="margin:0">Mobilidade</h2><span class="spacer"></span><b>${n}/7</b><span class="small muted">&nbsp;esta semana</span></div>
    <p class="small muted" style="margin:4px 0 8px">Objetivo: 7 dias. Conta um dia quando fazes a rotina da noite, ou o aquecimento ou os alongamentos no treino.</p>
    <div class="mob-dots">${dots}</div>
    ${past}
  </div>`;
}

// Teste de flexibilidade (1 vez por mês)
const flexLast = () => (db.flex || []).slice(-1)[0];
const flexDue = () => { const l = flexLast(); return !l || addDays(l.date, FLEX_TEST.everyDays) <= todayIso(); };
function flexCard() {
  const list = db.flex || [], due = flexDue(), first = list[0], last = flexLast();
  const cmStr = (n) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${kgStr(Math.abs(n))} cm`;
  const hist = [...list].reverse().map((x) => `<div class="row small"><span class="muted">${fmtDate(x.date)}</span><span class="spacer"></span><b>${cmStr(x.cm)}</b><button class="btn btn-sm btn-ghost" data-action="flex-del" data-date="${x.date}" aria-label="Apagar">✕</button></div>`).join('');
  return `<div class="card ${due ? 'flex-due' : ''}" id="flexibilidade">
    <h2>${due ? '📏 Teste de flexibilidade do mês' : '📏 Flexibilidade'}</h2>
    <p class="small"><b>${FLEX_TEST.name}.</b> ${FLEX_TEST.desc}</p>
    ${due ? '' : `<p class="small muted">Próximo teste a ${fmtDate(addDays(last.date, FLEX_TEST.everyDays))}.</p>`}
    ${first && last && list.length > 1 ? `<p class="small">Desde o 1.º teste: <b>${cmStr(Math.round((last.cm - first.cm) * 10) / 10)}</b></p>` : ''}
    <div class="row">
      <div class="inp" style="flex:1"><input type="text" inputmode="decimal" id="flex-cm" placeholder="ex. -12" aria-label="Distância em cm"><span class="unit">cm</span></div>
      <button class="btn btn-primary" data-action="flex-add">Guardar</button>
    </div>
    ${hist}
  </div>`;
}

// Bloco de uma progressão de calistenia: nível, descrição, séries a registar
// (reps ou segundos), meta para subir e sugestão de subir de nível.
// ctx = 'gym' (rascunho do treino) ou 'home' (db.night[iso], fim de semana)
function caliBlock(key, st, ctx, iso) {
  const stt = caliStatus(key), c = stt.c, lvl = caliLvl(key, st.level), n = c.levels.length;
  const unit = caliUnit(lvl), hold = lvl.unit === 's';
  const data = `data-key="${key}" data-ctx="${ctx}" data-iso="${iso}"`;
  const rows = st.sets.map((x, j) => `<div class="set cali-set ${x.done ? 'done' : ''}" data-cali="${key}" data-ctx="${ctx}" data-iso="${iso}" data-j="${j}">
      <span class="n">${j + 1}</span>
      <div class="inp"><input type="text" inputmode="numeric" data-cali-v value="${esc(x.v)}" placeholder="${lvl.target}" aria-label="${hold ? 'Segundos' : 'Repetições'} série ${j + 1}"><span>${unit}</span></div>
      ${hold ? `<button class="btn btn-sm play" data-action="cali-timer" ${data} data-j="${j}">▶ ${lvl.target} s</button>` : '<span></span>'}
      <button class="check" data-action="cali-tick" ${data} data-j="${j}" aria-label="Marcar série ${j + 1} como feita">✓</button>
    </div>`).join('');
  const last = stt.last ? `<p class="small muted" style="margin:4px 0 0">Última vez (${fmtDate(stt.last.date)}${stt.last.prev ? `, ${esc(stt.last.prev)}` : stt.last.level !== stt.level ? `, nível ${lvlNo(c.levels, stt.last.level)}` : ''}): ${stt.last.sets.join(', ')} ${unit}${stt.last.met ? ' · meta cumprida ✓' : ''}${stt.last.posture ? ' · postura ✓' : ''}</p>` : '';
  let hint = '';
  if (stt.ready && stt.next && !stt.blocked) hint = `<div class="hint hint-up">Cumpriste a meta em 2 sessões seguidas. Sobe para o nível ${lvlNo(c.levels, stt.level + 1)}: <b>${esc(stt.next.name)}</b> (${caliDose(stt.next)}).<br><button class="btn btn-sm btn-soft" style="margin-top:8px" data-action="cali-level" ${data} data-to="${stt.level + 1}">Subir para o nível ${lvlNo(c.levels, stt.level + 1)}</button></div>`;
  else if (stt.noPosture && stt.next) hint = `<div class="hint hint-ctx">Cumpriste o tempo 2 vezes seguidas, mas falta a postura marcada nas duas (${esc(lvl.posture)}). Fica neste nível até a manteres.</div>`;
  else if (stt.ready && stt.blocked) hint = `<div class="hint hint-ctx">Meta cumprida 2 vezes seguidas. O nível seguinte (${esc(stt.next.name)}) só quando ${esc(stt.blocked.title.toLowerCase())} também estiver no último nível (${esc(stt.blocked.levels[stt.blocked.levels.length - 1].name)}). Até lá, mantém e faz as reps mais limpas.</div>`;
  else if (stt.ready && !stt.next) hint = `<div class="hint hint-up">Meta do último nível cumprida 2 vezes seguidas 🌸 Continua: ${hold ? 'acrescenta 5 s por série aos poucos' : 'acrescenta 1 rep por série aos poucos'}.</div>`;
  const goal = stt.next ? `Meta para subir: ${lvl.sets} × ${lvl.target} ${unit} em 2 sessões seguidas${lvl.posture ? ', com a postura marcada' : ''}` : `Último nível: meta ${lvl.sets} × ${lvl.target} ${unit}`;
  return `<div class="cali" data-cali-block="${key}">
    <div class="row cali-head"><span class="tag">${esc(c.title)}</span><span class="small muted">nível ${lvlNo(c.levels, st.level)}/${lvlTop(c.levels)}</span><span class="spacer"></span>
      <button class="btn btn-sm btn-ghost" data-action="cali-level" ${data} data-to="${st.level - 1}" ${st.level ? '' : 'disabled'} aria-label="Nível anterior">◀</button>
      <button class="btn btn-sm btn-ghost" data-action="cali-level" ${data} data-to="${st.level + 1}" ${st.level < n - 1 ? '' : 'disabled'} aria-label="Nível seguinte">▶</button></div>
    <h3 style="margin:6px 0 2px">${esc(lvl.name)} <span class="dose">${caliDose(lvl)}</span></h3>
    <p class="small" style="margin:0 0 4px">${esc(lvl.desc)}</p>
    <p class="small muted" style="margin:0 0 6px">${goal}. ${esc(c.where)}.</p>
    ${hint}${rows}${stt.next ? postureRow(lvl, st, 'cali-posture', data) : ''}${last}
  </div>`;
}
// Série de aproximação da calistenia (dips): à parte, não conta no histórico nem na meta
function caliRamp(c, draft) {
  if (!c.ramp) return '';
  const done = !!(draft.caliRamp || {})[c.key];
  return `<div class="ramp">
    <div class="ramp-h"><b>Série de aproximação</b> · à parte, não conta no histórico</div>
    <div class="ramp-row ${done ? 'done' : ''}">
      <span class="ramp-pct">1 ×</span><span class="ramp-w">${esc(c.ramp.name)} × ${esc(c.ramp.reps)}</span>
      <button class="check" data-action="cali-ramp" data-key="${c.key}" aria-label="Marcar aproximação">✓</button>
    </div>
  </div>`;
}
// Fadiga: hoje vem depois de mais trabalho do mesmo músculo do que da última vez
function caliCtxNote(c, draft) {
  const last = caliStatus(c.key).last;
  if (!last) return '';
  const prior = caliBefore(c, draft.entries.map((e) => e.exercise), (j) => draft.entries[j].sets.length), ref = last.prior || 0;
  if (prior - ref < CTX_GAP) return '';
  return `<div class="hint hint-ctx">Hoje vem depois de mais trabalho de ${(MUSCLE_PT[c.muscles[0]] || '').toLowerCase()} (${fmtKg(prior)} séries antes; da última vez ${fmtKg(ref)}). É normal fazeres menos reps do que da última vez.</div>`;
}
function caliCard(dow, draft, at = 'start') {
  const list = caliOfDayAt(dow, at);
  if (!list.length) return '';
  const sets = list.reduce((t, c) => t + caliLvl(c.key).sets, 0);
  const txt = at === 'press'
    ? `Logo a seguir ao 1.º press de peito, já quente: é a 2.ª pressão de hoje. Conta no volume semanal e os pesos sugeridos a seguir já têm em conta este cansaço. Descanso ~${CALI_REST} s entre séries.`
    : at === 'end'
    ? `No fim, depois do último exercício e antes dos alongamentos: assim o core e os flexores da anca chegam frescos ${dow === 5 ? 'ao agachamento' : 'aos exercícios de pernas'}. É o core de hoje e conta no volume semanal. Descanso ~${CALI_REST} s entre séries.`
    : `Logo depois do aquecimento, antes do treino. Conta no volume semanal e os pesos sugeridos a seguir já têm em conta este cansaço. Descanso ~${CALI_REST} s entre séries.`;
  return `<div class="card routine-card cali-card cali-${at}"><div class="row"><h2 style="margin:0">🤸 Calistenia${at === 'end' ? ' · no fim' : at === 'press' ? ' · 2.ª pressão' : ''}</h2><span class="spacer"></span><span class="tag">${sets} séries · ~${caliMinutes(dow, at)} min</span></div>
    <p class="small muted" style="margin:4px 0 6px">${txt}</p>
    ${at === 'press' ? list.map((c) => caliRamp(c, draft) + caliCtxNote(c, draft)).join('') : ''}
    ${list.map((c) => caliBlock(c.key, caliState(draft, c.key), 'gym', draft.date)).join('<hr class="cali-hr">')}
  </div>`;
}
function caliMinutes(dow, at = null) {
  const secs = (at ? caliOfDayAt(dow, at) : caliOfDay(dow)).reduce((t, c) => { const l = caliLvl(c.key); return t + l.sets * ((l.unit === 's' ? l.target : 20) + CALI_REST) + (c.ramp ? 30 + CALI_REST : 0); }, 0);
  return Math.max(1, Math.round(secs / 60));
}
// Fim de semana (separador Noite): pino contra a parede, ~10 min antes da rotina da noite
function handstandCard(iso) {
  const st = nightState(iso);
  const hs = caliState(st, 'hs');
  return `<div class="card routine-card cali-card">
    <div class="row"><h2 style="margin:0">🤸 Pino contra a parede</h2><span class="spacer"></span><span class="tag">~10 min · fim de semana</span></div>
    <p class="small muted" style="margin:4px 0 6px">Antes da rotina da noite. Primeiro 1 min de pulsos; depois o nível em que estás. Descanso ~${CALI_REST} s entre séries.</p>
    <div class="routine ${st.wrist ? 'done' : ''}">
      <button class="tick" data-action="wrist-tick" data-iso="${iso}" aria-label="Marcar como feito">✓</button>
      <div class="routine-txt"><b>${esc(WRIST_WARMUP.name)}</b> <span class="dose">${WRIST_WARMUP.dose}</span><p>${esc(WRIST_WARMUP.desc)}</p></div>
      <div class="routine-btns"><button class="btn btn-sm play" data-action="wrist-timer" data-iso="${iso}">▶ ${fmtSec(WRIST_WARMUP.secs)}</button></div>
    </div>
    ${caliBlock('hs', hs, 'home', iso)}
  </div>`;
}
// Registo da calistenia (treino ou casa) + atualização do histórico de casa
function caliHolder(ctx, iso) { return ctx === 'home' ? nightState(iso) : getDraft(iso, ui.dow); }
function caliSaveHome(iso) {
  const st = nightState(iso), hs = st.cali && st.cali.hs;
  if (hs) caliRecord('hs', iso, hs.level, caliVals(hs), hs.posture);
}

function routineItem(kind, i, done, title, dose, desc, extra = '') {
  return `<div class="routine ${done ? 'done' : ''}">
    <button class="tick" data-action="tick" data-kind="${kind}" data-i="${i}" aria-label="Marcar como feito">✓</button>
    <div class="routine-txt"><b>${esc(title)}</b> <span class="dose">${esc(dose)}</span><p>${esc(desc)}</p></div>${extra}
  </div>`;
}

function warmupCard(names, draft) {
  if (!names.length) return '';
  const items = names.map((n, i) => {
    const m = Object.values(WARMUP).flat().find((x) => x.name === n) || { name: n, dose: '', desc: '' };
    return routineItem('warmup', i, draft.warmup[i], m.name, m.dose, m.desc);
  }).join('');
  return `<div class="card routine-card"><div class="row"><h2 style="margin:0">Aquecimento</h2><span class="spacer"></span><span class="tag">${WARMUP_MIN} · de pé</span></div>
    <p class="small muted" style="margin:4px 0 6px">3 exercícios rápidos para os músculos de hoje, sem deitar no chão. Depois, as séries de aproximação no 1.º exercício de força.</p>${items}</div>`;
}

function stretchCard(names, draft) {
  if (!names.length) return '';
  const items = names.map((n, i) => {
    const x = STRETCHES.find((y) => y.name === n) || { name: n, side: false, desc: '' };
    const btn = `<button class="btn btn-sm play" data-action="stretch-timer" data-i="${i}" data-side="${x.side ? 1 : 0}">▶ ${x.side ? `2×${STRETCH_SECS} s` : `${STRETCH_SECS} s`}</button>`;
    return routineItem('stretch', i, draft.stretch[i], x.name, x.side ? `${STRETCH_SECS} s por lado` : `${STRETCH_SECS} s`, x.desc, btn);
  }).join('');
  return `<div class="card routine-card"><div class="row"><h2 style="margin:0">Alongamentos</h2><span class="spacer"></span><span class="tag">3–4 min · estáticos</span></div>
    <p class="small muted" style="margin:4px 0 6px">Só os músculos que treinaste hoje; o resto fica para a rotina da noite. Respira fundo e não forces até doer.</p>${items}</div>`;
}

function cardioCard(draft) {
  const c = draft.cardio;
  return `<div class="card routine-card cardio ${c.done ? 'done' : ''}">
    <div class="row"><h2 style="margin:0">Cardio leve</h2><span class="spacer"></span><span class="tag">opcional</span></div>
    <p class="small muted" style="margin:6px 0 10px">10–15 min a intensidade moderada: consegues falar, mas não cantar. Não conta para a duração do treino.</p>
    <div class="chips" style="margin:0 0 8px">${CARDIO_MACHINES.map((m) => `<button class="chip ${m === c.machine ? 'active' : ''}" data-action="cardio-machine" data-m="${esc(m)}">${esc(m)}</button>`).join('')}</div>
    <div class="row">
      <div class="inp" style="flex:1;position:relative"><input type="text" inputmode="numeric" data-cardio="min" value="${esc(c.min)}" aria-label="Minutos"><span class="unit">min</span></div>
      <button class="btn ${c.done ? 'btn-primary' : ''}" data-action="cardio-done">${c.done ? '✓ Feito' : 'Marcar como feito'}</button>
    </div>
  </div>`;
}

function summaryCard(s) {
  const n = s.entries.length;
  const prog = s.bad ? '<p class="small muted">Dia mau: os pesos para a próxima vez ficam como estavam antes deste treino.</p>' : `
      ${s.prs && s.prs.length ? `<ul class="pr-list">${s.prs.map((p) => `<li>🏆 <b>Recorde!</b> ${esc(p)}</li>`).join('')}</ul>` : ''}
      ${s.changes && s.changes.length ? `<ul class="pr-list">${s.changes.map((c) => `<li>${esc(c)}</li>`).join('')}</ul>` : '<p class="small muted">Sem alterações de peso para a próxima vez.</p>'}`;
  return `<div class="banner banner-done ${s.bad ? 'banner-bad' : ''}">
      <h2>🌸 Treino concluído</h2>
      <p style="margin:0">${n} ${n === 1 ? 'exercício' : 'exercícios'} · ${s.entries.reduce((t, e) => t + e.sets.length, 0)} séries</p>
      ${prog}
      ${badDayBox(s.id, s.bad)}
      <p class="small muted" style="margin:8px 0 0">Aquecimento ${s.warmup || 0} feitos · Alongamentos ${s.stretch || 0} feitos${s.cardio ? ` · Cardio: ${esc(s.cardio.machine)}, ${s.cardio.min} min` : ''}</p>
    </div>
    <div class="card">${sessionDetails(s, true)}</div>`;
}

// Bloco das séries de aproximação (à parte, não contam)
function rampBlock(slot, entry, draft) {
  const w = num(entry.sets[0].w) ?? num(String((db.exercises[slot.name] || {}).next ?? ''));
  const list = rampSets(slot.name, w);
  const bw = isBodyweight(slot.name);
  const rows = list.map((x, k) => `<div class="ramp-row ${draft.ramp[k] ? 'done' : ''}">
      <span class="ramp-pct">${esc(x.label)}</span>
      <span class="ramp-w">${x.w === null ? `${esc(x.label)} do peso de trabalho` : bw && !x.w ? 'peso do corpo' : `${fmtKg(x.w)} kg`} × ${x.r}</span>
      <button class="check" data-action="ramp-tick" data-k="${k}" aria-label="Marcar aproximação ${k + 1}">✓</button>
    </div>`).join('');
  return `<div class="ramp" data-ramp="${slot.id}">
    <div class="ramp-h"><b>Séries de aproximação</b> · à parte, não contam no histórico</div>
    ${rows}
    <p class="small muted" style="margin:4px 0 0">Descanso curto (~1 min), sem chegar perto da falha.</p>
  </div>`;
}
function refreshRamp(card, slot, entry) {
  const el = card && card.querySelector('.ramp');
  if (!el) return;
  const draft = getDraft(todayIso(), ui.dow);
  el.outerHTML = rampBlock(slot, entry, draft);
}

function exerciseCard(slot, entry, rampDraft = null, day = null) {
  const ex = LIB[slot.name] || { equip: '', type: '', muscles: [] };
  const st = db.exercises[slot.name] || {};
  const last = lastPerformance(slot.name);
  const rest = db.settings.rest[slot.role] || 90;
  const frame = ui.flip[slot.name] ? 1 : 0;
  const allDone = entry.sets.every((s) => s.done);
  const note = db.notes[slot.name] || '';
  const hasPlates = ex.equip === 'Barra' || ex.equip === 'Smith';
  const tgt = ROLES[slot.role];
  const hold = !!ex.hold; // por tempo: segundos, sem RIR

  const rows = entry.sets.map((s, j) => {
    const ls = last && last.sets[j];
    return `<div class="set ${s.done ? 'done' : ''}" data-slot="${slot.id}" data-set="${j}">
      <span class="n">${j + 1}</span>
      <div class="inp"><input type="text" inputmode="decimal" data-field="w" value="${esc(s.w)}" placeholder="${ls ? kgStr(ls.w) : '0'}" aria-label="Peso série ${j + 1}"><span>kg</span></div>
      <div class="inp"><input type="text" inputmode="numeric" data-field="r" value="${esc(s.r)}" placeholder="${ls ? ls.r : slot.repMax}" aria-label="${hold ? 'Segundos' : 'Repetições'} série ${j + 1}"><span>${repUnit(slot.name)}</span></div>
      <button class="check" data-action="toggle-set" aria-label="Marcar série ${j + 1} como feita">✓</button>
      ${hold ? '' : `<div class="rir-row"><span>RIR</span>${RIR_VALUES.map((v) => `<button class="rir-b ${s.rir === v ? 'on' : ''}" data-action="rir" data-v="${v}">${rirStr(v)}</button>`).join('')}</div>`}
      ${ls ? `<div class="last">Última vez: ${hold ? `${ls.r} s${ls.w > 0 ? ` com ${fmtKg(ls.w)} kg` : ''}` : `${fmtKg(ls.w)} kg × ${ls.r}`}${hasRir(ls.rir) ? ` · RIR ${rirStr(ls.rir)}` : ''}</div>` : ''}
    </div>`;
  }).join('') + (entry.drops ? dropRows(slot, entry, last) : '');

  return `<article class="card ex ${allDone ? 'complete' : ''}" data-card="${slot.id}">
    <div class="ex-top">
      ${ex.img ? `<button class="thumb" data-action="flip-img" data-name="${esc(slot.name)}" aria-label="Ver posição inicial/final"><img src="${imgUrl(ex, frame)}" alt="" loading="lazy" onerror="this.parentNode.style.display='none'"></button>` : ''}
      <div class="ex-info">
        <div class="badges"><span class="role ${ROLES[slot.role].cls}">${ROLES[slot.role].label}</span>${hold ? '<span class="tag tag-rir">Por tempo</span>' : `<span class="tag tag-rir">RIR ${rirText(slot.role, entry.rirPlus || 0)}</span>`}${entry.drops ? '<span class="tag tag-drop">Dropset</span>' : ''}${ex.equip ? `<span class="tag">${ex.equip}</span>` : ''}</div>
        <h3>${esc(slot.name)}</h3>
        <p class="ex-meta">${slot.sets} × ${slot.repMin}–${slot.repMax} ${repUnit(slot.name)} · descanso ${fmtSec(rest)}${last ? '' : ' · primeira vez'}${entry.drops ? '<br>Última série + dropset' : slot.role === 'volume' ? '<br>Última série perto da falha' : ''}</p>
      </div>
    </div>
    ${tempoBlock(slot.name, slot.role)}
    ${st.hint ? `<div class="hint hint-${st.hint.type}">${esc(st.hint.text)}${st.hint.next && LIB[st.hint.next] ? `<br><button class="btn btn-sm btn-soft" style="margin-top:8px" data-action="core-next" data-name="${esc(slot.name)}">Mudar para ${esc(st.hint.next)}</button>` : ''}</div>` : ''}
    ${ex.weighted ? '<div class="hint hint-ctx">Peso = kg da anilha nas costas (começa com 5–10 kg).</div>' : ''}
    ${entry.ctxNote ? `<div class="hint hint-ctx">${esc(entry.ctxNote)}</div>` : ''}
    ${entry.deloadNote ? '<div class="hint hint-ctx">Semana leve: peso −10% e menos 1 série.</div>' : ''}
    ${isBodyweight(slot.name) && num(entry.sets[0].w) > 0 ? `<div class="hint hint-ctx">Peso = peso extra das caneleiras (${fmtKg(num(entry.sets[0].w))} kg).</div>` : ''}
    ${st.slow && isBodyweight(slot.name) ? '<div class="hint hint-up">Sem mais peso para pôr: descida em 4 s ou pausa de 1–2 s em cima em todas as reps.</div>' : ''}
    ${machineUnknown(slot.name) ? machineAsk(slot) : ''}
    ${slot.drop && !entry.drops && day ? dropAwayNote(slot, day) : ''}
    ${entry.dropFrom ? `<div class="drop-note">Dropset de hoje <b>passou para aqui</b> (em vez de ${esc(entry.dropFrom)}).</div>` : ''}
    ${rampDraft ? rampBlock(slot, entry, rampDraft) : ''}
    ${rows}
    <div class="ex-tools">
      <button class="btn" data-action="toggle-notes">📝 Notas${note ? ' •' : ''}</button>
      ${hasPlates ? `<button class="btn" data-action="plates" data-name="${esc(slot.name)}">Discos</button>` : ''}
      <button class="btn" data-action="swap-ex" data-dow="${ui.dow}" data-id="${slot.id}">🔄 Trocar exercício</button>
      ${slot.drop || entry.drops ? `<button class="btn btn-ghost" data-action="no-drop" data-name="${esc(slot.name)}">↘✕ Sem dropset aqui</button>` : ''}
      <button class="btn btn-ghost" data-action="pain-ex" data-name="${esc(slot.name)}">🤕 Dói-me</button>
      <button class="btn btn-ghost" data-action="exclude-ex" data-name="${esc(slot.name)}">🚫 Não tenho isto no ginásio</button>
    </div>
    <textarea class="notes" data-note="${esc(slot.name)}" placeholder="Ex.: banco na posição 4, pega média…" ${note ? '' : 'hidden'}>${esc(note)}</textarea>
    ${DROP_EQUIP.includes(ex.equip) ? `<label class="minw small muted">Peso mínimo ${ex.equip === 'Halteres' ? 'dos halteres' : 'da máquina/polia'}
      <span class="inp inp-sm"><input type="text" inputmode="decimal" data-minw="${esc(slot.name)}" value="${kgStr(minWeight(slot.name))}" aria-label="Peso mínimo do equipamento"><span class="unit">kg</span></span></label>` : ''}
    ${machineType(slot.name) && isMachine(slot.name) ? `<label class="minw small muted">Tipo de máquina
      <select data-machine="${esc(slot.name)}">
        <option value="pino" ${machineType(slot.name) === 'pino' ? 'selected' : ''}>de pino (pilha)</option>
        <option value="discos" ${machineType(slot.name) === 'discos' ? 'selected' : ''}>de discos</option>
      </select></label>` : ''}
  </article>`;
}

// Pergunta feita uma vez por exercício em máquina (depois muda-se no fundo do cartão)
function machineAsk(slot) {
  const n = esc(slot.name);
  return `<div class="hint hint-ctx machine-ask">Esta máquina é <b>de pino</b> (pilha de pesos) ou <b>de discos</b>?${slot.drop ? ' Serve para calcular os pesos do dropset.' : ''}
      <div class="row" style="margin-top:8px"><button class="btn btn-sm btn-soft" data-action="machine" data-v="pino" data-name="${n}">De pino</button>
      <button class="btn btn-sm btn-soft" data-action="machine" data-v="discos" data-name="${n}">De discos</button></div></div>`;
}
// Dropset do plano que hoje não fica neste exercício: porquê e para onde foi
function dropAwayNote(slot, { draft, slots }) {
  const to = (draft.entries || []).find((e) => e.dropFrom === slot.name);
  const why = !hasWeightHistory(slot.name) ? 'é a 1.ª vez neste exercício (ainda não há pesos teus para calcular os drops)'
    : !dropIsLast(slots, slot) ? 'vem a seguir outro exercício do mesmo músculo'
    : !dropPossible(slot.name) ? `com −25% ficava abaixo do peso mínimo (${fmtKg(minWeight(slot.name))} kg)`
    : 'hoje não dá aqui';
  return `<div class="drop-note">Dropset hoje não fica aqui: ${why}. ${to ? `Passou para <b>${esc(to.exercise)}</b>.` : 'Faz a última série normal.'}</div>`;
}
// Pesos sugeridos dos drops: a partir do peso da última série (escrito,
// ou o sugerido) e do 1.º drop para o 2.º.
function dropSuggestions(slot, entry, last) {
  const ls = entry.sets[entry.sets.length - 1];
  const lastPh = last && last.sets[entry.sets.length - 1] ? last.sets[entry.sets.length - 1].w : null;
  const base = num(ls.w) ?? lastPh;
  const d1 = dropWeight(slot.name, base);
  const d2 = dropWeight(slot.name, num(entry.drops[0].w) ?? d1);
  return [d1, d2];
}
// Sem 2.º drop: depois do 1.º já estás no peso mínimo do equipamento
function onlyOneDrop(slot, entry, last) {
  const [d1, d2] = dropSuggestions(slot, entry, last);
  return !!(num(entry.drops[0].w) ?? d1) && d2 === null && !entry.drops[1].done;
}
const oneDropNote = (slot) => `Só 1 drop: ${fmtKg(minWeight(slot.name))} kg é o mais leve que há${(LIB[slot.name] || {}).equip === 'Halteres' ? ' em halteres' : ' nesta máquina/polia'}.`;
// Texto por baixo de cada drop: −25% ou, em máquinas de discos, o disco a tirar de cada lado
function dropLabels(slot, entry, last) {
  const tail = [', até perto da falha', ''], pre = ['Drop 1 · ', 'Drop 2 · opcional, '];
  const sug = dropSuggestions(slot, entry, last);
  const ls = entry.sets[entry.sets.length - 1];
  const from = [num(ls.w) ?? (last && last.sets[entry.sets.length - 1] ? last.sets[entry.sets.length - 1].w : null), num(entry.drops[0].w) ?? sug[0]];
  return pre.map((t, k) => t + (isPlateMachine(slot.name) && sug[k] ? `tira ${fmtKg((from[k] - sug[k]) / 2)} kg de cada lado` : sug[k] && isLightDb(slot.name, from[k]) ? `halter mais leve (${fmtKg(sug[k])} kg)` : k ? 'mais −25%' : '−25%') + tail[k]);
}
function dropRows(slot, entry, last) {
  const sug = dropSuggestions(slot, entry, last);
  const ls = entry.sets[entry.sets.length - 1];
  const base = num(ls.w) ?? (last && last.sets[entry.sets.length - 1] ? last.sets[entry.sets.length - 1].w : null);
  if (base && sug[0] === null) {
    return `<div class="drop-note">Hoje <b>sem dropset</b>: ${fmtKg(base)} kg − 25% fica abaixo do peso mínimo do equipamento (${fmtKg(minWeight(slot.name))} kg). Faz a última série normal, perto da falha.</div>`;
  }
  const labels = dropLabels(slot, entry, last), one = onlyOneDrop(slot, entry, last);
  const rows = entry.drops.map((d, k) => {
    const ld = last && last.drops && last.drops[k];
    return `<div class="set drop ${d.done ? 'done' : ''}" data-slot="${slot.id}" data-drop="${k}" ${k && one ? 'hidden' : ''}>
      <span class="n">↘</span>
      <div class="inp"><input type="text" inputmode="decimal" data-field="w" value="${esc(d.w)}" placeholder="${sug[k] ? kgStr(sug[k]) : '0'}" aria-label="Peso drop ${k + 1}"><span>kg</span></div>
      <div class="inp"><input type="text" inputmode="numeric" data-field="r" value="${esc(d.r)}" placeholder="${ld ? ld.r : ''}" aria-label="Repetições drop ${k + 1}"><span>reps</span></div>
      <button class="check" data-action="toggle-drop" aria-label="Marcar drop ${k + 1} como feito">✓</button>
      <div class="last"><span data-drop-label>${labels[k]}</span>${ld ? ` · última vez ${fmtKg(ld.w)} kg × ${ld.r}` : ''}</div>
    </div>`;
  }).join('');
  return `<div class="drop-note"><b>Dropset</b> na última série: logo a seguir, sem descanso${one ? '' : ' entre os drops'}, só o tempo de mudar o peso.${isPlateMachine(slot.name) ? '<br>💡 Prepara os discos mais pequenos por fora para tirar rápido.' : ''}</div>${rows}<div class="drop-note" data-one-drop ${one ? '' : 'hidden'}>${oneDropNote(slot)}</div>`;
}
// Atualiza os pesos sugeridos dos drops quando mudas o peso
function refreshDropHints(card, slot, entry) {
  if (!entry.drops || !card) return;
  const sug = dropSuggestions(slot, entry, lastPerformance(slot.name)), labels = dropLabels(slot, entry, lastPerformance(slot.name));
  sug.forEach((w, k) => { const inp = card.querySelector(`.set[data-drop="${k}"] [data-field="w"]`); if (inp) inp.placeholder = w ? kgStr(w) : '0';
    const lb = card.querySelector(`.set[data-drop="${k}"] [data-drop-label]`); if (lb) lb.textContent = labels[k]; });
  const one = onlyOneDrop(slot, entry, lastPerformance(slot.name));
  const second = card.querySelector('.set[data-drop="1"]'), note = card.querySelector('[data-one-drop]');
  if (second) second.hidden = one;
  if (note) note.hidden = !one;
}

// =====================================================================
// SEPARADOR "PROGRESSO"
// =====================================================================
function balanceListCard() {
  const idxs = Object.keys(db.plans).map(Number).filter((k) => db.sessions.some((x) => x.plan === k + 1)).sort((a, b) => b - a);
  if (!idxs.length) return '';
  return `<div class="card"><h2>📊 Balanço dos planos</h2><div class="day-grid">${idxs.map((k) =>
    `<button class="btn btn-sm" data-action="balance" data-idx="${k}">Plano ${k + 1}${k === planIndex() ? ' (atual)' : ''}</button>`).join('')}</div></div>`;
}
function renderProgresso() {
  setHeader('Progresso', `${db.sessions.length} treinos registados`);
  const view = $('#view-progresso');
  if (!db.sessions.length) {
    view.innerHTML = `${mobilityCard()}${flexCard()}${bodyweightCard()}<div class="card rest-box"><div class="big">📈</div><h2>Ainda sem treinos</h2><p class="muted">Termina o primeiro treino e o teu progresso aparece aqui.</p></div>`;
    return;
  }
  // Gráfico e recordes só com as sessões normais (os dias maus ficam só no histórico)
  const normal = db.sessions.filter((s) => !s.bad);
  const names = [...new Set(normal.flatMap((s) => s.entries.map((e) => e.exercise)))].sort((a, b) => a.localeCompare(b));
  if (!names.includes(ui.progExercise)) ui.progExercise = names[0];

  const points = [];
  let runBest = -1;
  for (const s of normal) {
    const e = s.entries.find((x) => x.exercise === ui.progExercise);
    if (!e) continue;
    const y = ui.progMetric === 'peso'
      ? Math.max(...e.sets.map((x) => x.w))
      : Math.round(Math.max(...e.sets.map((x) => x.w * (1 + x.r / 30))) * 10) / 10;
    points.push({ date: s.date, y, pr: runBest >= 0 && y > runBest });
    runBest = Math.max(runBest, y);
  }
  const allPrs = normal.flatMap((s) => (s.prs || []).map((p) => ({ date: s.date, p }))).reverse();
  const totalSets = db.sessions.reduce((t, s) => t + s.entries.reduce((a, e) => a + e.sets.length, 0), 0);

  view.innerHTML = `
    <div class="card">
      <div class="stats" style="margin-top:0">
        <div class="stat"><b>🔥 ${weekStreak()}</b><span>semanas seguidas</span></div>
        <div class="stat"><b>${db.sessions.length}</b><span>treinos</span></div>
        <div class="stat"><b>${totalSets}</b><span>séries</span></div>
      </div>
    </div>
    ${balanceListCard()}
    ${flexDue() ? flexCard() : ''}
    ${mobilityCard()}
    ${flexDue() ? '' : flexCard()}
    ${bodyweightCard()}
    ${points.length ? `<div class="card">
      <label class="field">Exercício
        <select data-action="prog-exercise">${names.map((n) => `<option ${n === ui.progExercise ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>
      </label>
      <div class="seg" style="margin-bottom:8px">
        <button data-action="prog-metric" data-metric="peso" class="${ui.progMetric === 'peso' ? 'active' : ''}">Peso máximo</button>
        <button data-action="prog-metric" data-metric="1rm" class="${ui.progMetric === '1rm' ? 'active' : ''}">1RM estimado</button>
      </div>
      ${chartSvg(points)}
      <div class="stats">
        <div class="stat"><b>${fmtKg(Math.max(...points.map((p) => p.y)))} kg</b><span>Recorde</span></div>
        <div class="stat"><b>${fmtKg(points[points.length - 1].y)} kg</b><span>Último</span></div>
        <div class="stat"><b>${points.length}</b><span>Treinos</span></div>
      </div>
    </div>` : ''}
    ${allPrs.length ? `<div class="card"><h2>🏆 Recordes pessoais</h2><ul class="pr-list" style="margin:0">${allPrs.slice(0, 10).map((x) => `<li><span class="muted">${fmtDate(x.date)}</span> · ${esc(x.p)}</li>`).join('')}</ul></div>` : ''}
    <div class="card"><h2>Histórico de treinos</h2>${[...db.sessions].reverse().map((s) => sessionDetails(s)).join('')}</div>`;
}

// ---------------------------------------------------------------------
// PESO CORPORAL: registo, gráfico com média semanal e ritmo por mês
// ---------------------------------------------------------------------
const MONTHS_LONG = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const avg = (a) => a.reduce((t, x) => t + x, 0) / a.length;

function weeklyAverages(bw) {
  const weeks = {};
  for (const e of bw) (weeks[isoDate(mondayOf(parseDate(e.date)))] ||= []).push(e.kg);
  return Object.keys(weeks).sort().map((wk) => ({ date: addDays(wk, 3), kg: avg(weeks[wk]) }));
}

// Ritmo em kg/mês: reta de regressão sobre os registos dos últimos 35 dias
function monthlyRate(bw) {
  const last = bw.length ? bw[bw.length - 1].date : null;
  if (!last) return null;
  const pts = bw.filter((e) => (parseDate(last) - parseDate(e.date)) / 864e5 <= 35);
  if (pts.length < 3) return null;
  const xs = pts.map((e) => parseDate(e.date) / 864e5), ys = pts.map((e) => e.kg);
  if (Math.max(...xs) - Math.min(...xs) < 14) return null;
  const mx = avg(xs), my = avg(ys);
  const slope = xs.reduce((t, x, i) => t + (x - mx) * (ys[i] - my), 0) / xs.reduce((t, x) => t + (x - mx) ** 2, 0);
  return slope * 30.4;
}

function bodyweightCard() {
  const bw = db.bodyweight;
  const form = `<div class="bw-form">
      <div class="inp"><input id="bw-kg" type="text" inputmode="decimal" placeholder="ex. 75,4" aria-label="Peso corporal"><span class="unit">kg</span></div>
      <input id="bw-date" type="date" value="${todayIso()}" aria-label="Data">
      <button class="btn btn-primary" data-action="bw-add">Registar</button>
    </div>
    <p class="small muted" style="margin:6px 0 0">Pesa-te 1–2 vezes por semana, de manhã, antes de comer.</p>`;
  if (!bw.length) return `<div class="card"><h2>Peso corporal</h2>${form}</div>`;

  const weekly = weeklyAverages(bw);
  const rate = monthlyRate(bw);
  // Média de cada mês e diferença para o mês anterior
  const months = {};
  for (const e of bw) (months[e.date.slice(0, 7)] ||= []).push(e.kg);
  const mkeys = Object.keys(months).sort();
  const mrows = mkeys.slice(-4).map((k) => {
    const i = mkeys.indexOf(k), a = avg(months[k]);
    const d = i > 0 ? a - avg(months[mkeys[i - 1]]) : null;
    return `<li><span>${MONTHS_LONG[Number(k.slice(5)) - 1]}</span><b>${fmtKg(Math.round(a * 10) / 10)} kg</b><span class="muted">${d === null ? '' : (d >= 0 ? '+' : '') + fmtKg(Math.round(d * 10) / 10) + ' kg'}</span></li>`;
  }).reverse().join('');

  let note = '';
  if (rate !== null && rate > 1.5) note = 'Estás a subir mais depressa do que +0,5–1 kg por mês. Pode ser mais gordura do que músculo; talvez valha a pena comer um pouco menos.';
  else if (rate !== null && rate < 0) note = 'O peso está a descer. Para ganhar massa, o objetivo é cerca de +0,5–1 kg por mês; talvez precises de comer um pouco mais.';

  const recent = [...bw].reverse().slice(0, 5).map((e) =>
    `<li><span class="muted">${fmtDate(e.date, true)}</span><b>${fmtKg(e.kg)} kg</b><button class="btn-x" data-action="bw-del" data-date="${e.date}" aria-label="Apagar">✕</button></li>`).join('');

  return `<div class="card">
    <h2>Peso corporal</h2>
    ${form}
    ${bwChart(bw, weekly)}
    <div class="stats">
      <div class="stat"><b>${fmtKg(bw[bw.length - 1].kg)} kg</b><span>Último</span></div>
      <div class="stat"><b>${fmtKg(Math.round(weekly[weekly.length - 1].kg * 10) / 10)} kg</b><span>Média da semana</span></div>
      <div class="stat"><b>${rate === null ? '—' : (rate >= 0 ? '+' : '') + fmtKg(Math.round(rate * 10) / 10)}</b><span>kg / mês</span></div>
    </div>
    ${note ? `<p class="note-soft">${note}</p>` : ''}
    <ul class="bw-list">${mrows}</ul>
    <details class="hist"><summary class="small">Últimos registos</summary><ul class="bw-list">${recent}</ul></details>
  </div>`;
}

function bwChart(bw, weekly) {
  const W = 340, H = 160, L = 34, R = 10, T = 12, B = 24;
  const t = (iso) => parseDate(iso).getTime();
  const all = bw.map((e) => e.kg);
  let min = Math.min(...all), max = Math.max(...all);
  if (max - min < 2) { const m = (max + min) / 2; min = m - 1; max = m + 1; }
  const pad = (max - min) * 0.15; min -= pad; max += pad;
  let t0 = t(bw[0].date), t1 = t(bw[bw.length - 1].date);
  if (t1 === t0) { t0 -= 3 * 864e5; t1 += 3 * 864e5; }
  const x = (iso) => L + ((t(iso) - t0) / (t1 - t0)) * (W - L - R);
  const y = (v) => T + (H - T - B) * (1 - (v - min) / (max - min));
  let grid = '';
  for (let k = 0; k <= 3; k++) {
    const v = min + ((max - min) * k) / 3;
    grid += `<line class="grid" x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}"/><text class="axis" x="${L - 6}" y="${y(v) + 4}" text-anchor="end">${fmtKg(Math.round(v * 10) / 10)}</text>`;
  }
  const dots = bw.map((e) => `<circle class="bw-dot" cx="${x(e.date)}" cy="${y(e.kg)}" r="3"><title>${fmtDate(e.date)}: ${fmtKg(e.kg)} kg</title></circle>`).join('');
  const wk = weekly.filter((w) => t(w.date) >= t0 && t(w.date) <= t1);
  const wline = wk.length > 1 ? `<polyline class="line" points="${wk.map((w) => `${x(w.date)},${y(w.kg)}`).join(' ')}"/>` : '';
  const labels = `<text class="axis" x="${L}" y="${H - 6}">${fmtDate(bw[0].date)}</text><text class="axis" x="${W - R}" y="${H - 6}" text-anchor="end">${fmtDate(bw[bw.length - 1].date)}</text>`;
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Gráfico do peso corporal">${grid}${dots}${wline}${labels}</svg>
    <p class="legend"><span class="lg-dot"></span>registos <span class="lg-line"></span>média semanal</p>`;
}

function chartSvg(points) {
  const W = 340, H = 180, L = 34, R = 10, T = 12, B = 26;
  let min = Math.min(...points.map((p) => p.y)), max = Math.max(...points.map((p) => p.y));
  if (min === max) { min -= 5; max += 5; }
  const py = (max - min) * 0.12; min = Math.max(0, min - py); max += py;
  const x = (i) => L + (points.length === 1 ? (W - L - R) / 2 : (i * (W - L - R)) / (points.length - 1));
  const y = (v) => T + (H - T - B) * (1 - (v - min) / (max - min));
  let grid = '';
  for (let k = 0; k <= 3; k++) {
    const v = min + ((max - min) * k) / 3;
    grid += `<line class="grid" x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}"/><text class="axis" x="${L - 6}" y="${y(v) + 4}" text-anchor="end">${Math.round(v)}</text>`;
  }
  const line = points.map((p, i) => `${x(i)},${y(p.y)}`).join(' ');
  const area = `${x(0)},${H - B} ${line} ${x(points.length - 1)},${H - B}`;
  const dots = points.map((p, i) => `<circle class="dot ${p.pr ? 'pr' : ''}" cx="${x(i)}" cy="${y(p.y)}" r="${p.pr ? 5 : 4}"><title>${fmtDate(p.date)}: ${fmtKg(p.y)} kg</title></circle>`).join('');
  const labels = `<text class="axis" x="${L}" y="${H - 6}">${fmtDate(points[0].date)}</text>` +
    (points.length > 1 ? `<text class="axis" x="${W - R}" y="${H - 6}" text-anchor="end">${fmtDate(points[points.length - 1].date)}</text>` : '');
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Gráfico de progresso">
    <defs><linearGradient id="grad" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#b8202b" stop-opacity=".18"/><stop offset="1" stop-color="#b8202b" stop-opacity="0"/></linearGradient></defs>
    ${grid}${points.length > 1 ? `<polygon class="area" points="${area}"/>` : ''}<polyline class="line" points="${line}"/>${dots}${labels}</svg>`;
}

function sessionDetails(s, open = false) {
  const items = s.entries.map((e) => `<li><b>${esc(e.exercise)}</b>: ${e.sets.map((x) => `${fmtKg(x.w)}×${x.r}${hasRir(x.rir) ? ` @${rirStr(x.rir)}` : ''}`).join(', ')}${e.drops && e.drops.length ? ` <span class="drop-hist">↘ drop ${e.drops.map((x) => `${fmtKg(x.w)}×${x.r}`).join(' → ')}</span>` : ''}</li>`).join('')
    + (s.cardio ? `<li>Cardio: ${esc(s.cardio.machine)}, ${s.cardio.min} min</li>` : '');
  return `<details class="hist ${s.bad ? 'hist-bad' : ''}" ${open || ui.histOpen === s.id ? 'open' : ''} data-hist="${s.id}">
    <summary><b>${fmtDate(s.date, true)}</b> <span>${esc(s.dayName || DIAS[s.dow])}</span>${s.plan ? ` <span class="tag">Plano ${s.plan}</span>` : ''}${s.bad ? ` <span class="tag bad">😕 ${esc(badLabels(s.bad).join(', '))}</span>` : s.prs && s.prs.length ? ' 🏆' : ''}</summary>
    <ul>${items}</ul>
    ${open ? '' : `${badDayBox(s.id, s.bad)}<button class="btn btn-sm btn-danger" data-action="delete-session" data-id="${s.id}">Apagar este treino</button>`}
  </details>`;
}

// =====================================================================
// SEPARADOR "PLANO"
// =====================================================================
function libraryOptions(selected) {
  const groups = {};
  for (const e of LIBRARY.filter((x) => usable(x) || x.name === selected)) (groups[MUSCLE_PT[e.muscles[0]] || 'Outros'] ||= []).push(e);
  return Object.keys(groups).sort((a, b) => a.localeCompare(b)).map((g) =>
    `<optgroup label="${g}">${groups[g].map((e) => `<option ${e.name === selected ? 'selected' : ''}>${esc(e.name)}</option>`).join('')}</optgroup>`).join('');
}

// Lista dos exercícios excluídos ("Não tenho isto no ginásio"), com opção de voltar a incluir
// Resumo do volume semanal por grupo muscular (alvo 10–20 séries)
function volumeCard(plan) {
  const v = weeklyVolume(plan);
  const rows = Object.entries(v).map(([g, n]) => {
    const ok = n >= volMin(g) && n <= VOL_MAX;
    const pct = Math.min(100, (n / 24) * 100);
    return `<div class="vol-row"><span class="vol-name">${g}</span>
      <span class="vol-bar"><span class="vol-target" style="left:${(volMin(g) / 24) * 100}%;width:${((VOL_MAX - volMin(g)) / 24) * 100}%"></span><span class="vol-fill ${ok ? '' : 'warn'}" style="width:${pct}%"></span></span>
      <span class="vol-n ${ok ? '' : 'warn'}">${kgStr(n)}${ok ? '' : ' ⚠️'}</span></div>`;
  }).join('');
  return `<div class="card" id="volume">
    <h2>Séries por músculo (semana)</h2>
    <p class="small muted" style="margin-top:0">Alvo: ${VOL_MIN}–${VOL_MAX} séries por semana (gémeos e core: ${VOL_MIN_OF.Gémeos}–${VOL_MAX}, só nos dias de pernas; glúteos sem mínimo, trabalhados pelos agachamentos e curls), na zona sombreada. Músculos secundários dos compostos contam meia série.</p>
    ${rows}
  </div>`;
}

function offDaysCard(plan) {
  const runs = offRuns().filter((r) => r.end >= addDays(todayIso(), -7));
  const boost = plan.boost ? Object.entries(plan.boost).map(([g, n]) => `${g} +${n}`).join(', ') : '';
  return `<div class="card" id="sem-ginasio">
    <h2>Dias sem ginásio</h2>
    <p class="small muted" style="margin-top:0">Férias, viagem, ginásio fechado… Nesses dias, em vez do treino normal, há um <b>treino em casa</b> (~30–40 min, sem material) do mesmo tipo de dia. Não contam como falhados. Até ${OFF_PAUSE_DAYS} dias seguidos não mexem no plano de 4 semanas; mais do que isso, o plano pausa.</p>
    ${offRangeForm(todayIso(), 'off')}
    ${runs.length ? `<ul class="pr-list">${runs.map((r) => `<li>${offRunText(r)} ${r.long ? '<span class="tag">plano pausa</span>' : ''} <button class="link" data-action="off-run-del" data-iso="${r.start}">tirar</button></li>`).join('')}</ul>` : ''}
    ${boost || (plan.swappedStagnant || []).length ? `<p class="small" style="margin:10px 0 0"><b>Do balanço do plano anterior:</b> ${boost ? `mais séries para ${boost}.` : ''} ${(plan.swappedStagnant || []).length ? `Trocados (estagnaste): ${plan.swappedStagnant.map(esc).join(', ')}.` : ''}</p>` : ''}
  </div>`;
}
function excludedCard() {
  const list = (db.excluded || []).filter((n) => LIB[n]).sort((a, b) => a.localeCompare(b));
  const items = list.map((n) => {
    const e = LIB[n];
    const why = (db.excludedWhy || {})[n] === 'dor' ? '🤕 Dói' : '🚫 Não há no ginásio';
    return `<div class="lib-item"><img src="${imgUrl(e)}" alt="" loading="lazy"><div><b>${esc(n)}</b><br><span class="muted small">${why} · ${e.muscles.map((m) => MUSCLE_PT[m] || m).join(', ')} · ${e.equip}</span></div>
      <button class="btn btn-sm" data-action="include-ex" data-name="${esc(n)}">Voltar a incluir</button></div>`;
  }).join('');
  return `<div class="card" id="excluidos">
    <h2>Exercícios excluídos (${list.length})</h2>
    <p class="small muted" style="margin-top:0">${list.length
      ? 'Não entram em nenhum plano. Se voltares a incluir um, pode aparecer no próximo plano (ou se gerares outro); os pesos antigos ficam guardados.'
      : 'Nenhum. Num exercício, carrega em «🤕 Dói-me» ou «🚫 Não tenho isto no ginásio» para o excluir e trocar logo por outro.'}</p>
    ${items}
  </div>`;
}

function renderPlano() {
  const idx = planIndex();
  const plan = getPlan(idx);
  const s = db.settings;
  setHeader('Plano', 'Edita o plano, as definições e o backup');
  const view = $('#view-plano');

  const days = [1, 2, 3, 4, 5].map((d) => {
    const slots = plan.days[d];
    const sets = slots.reduce((t, x) => t + x.sets, 0);
    const caliLine = (at) => (!caliOfDayAt(d, at).length ? '' : `<p class="small cali-plan">🤸 ${at === 'end' ? 'No fim do treino (antes dos alongamentos)' : at === 'press' ? 'Logo a seguir ao 1.º press de peito (2.ª pressão)' : 'Antes do treino'}: ${caliOfDayAt(d, at).map((c) => `<b>${esc(c.title)}</b> (nível ${lvlNo(c.levels, caliLevel(c.key))}: ${esc(caliLvl(c.key).name)}, ${caliDose(caliLvl(c.key))})`).join(' · ')} · +${caliOfDayAt(d, at).reduce((t, c) => t + caliLvl(c.key).sets, 0)} séries, ~${caliMinutes(d, at)} min</p>`);
    const pressAt = caliPressPos(d, slots);
    const items = slots.map((slot, i) => `
      <details class="ex-edit">
        <summary><span class="role ${ROLES[slot.role].cls}">${ROLES[slot.role].label[0]}</span><span class="nm">${esc(slot.name)}</span>${slot.drop ? '<span class="tag tag-drop">↘</span>' : ''}<span class="tag">${slot.sets}×${slot.repMin}–${slot.repMax}</span></summary>
        <label class="field">Exercício<select data-edit="name" data-dow="${d}" data-i="${i}">${libraryOptions(slot.name)}</select></label>
        <label class="field">Tipo<select data-edit="role" data-dow="${d}" data-i="${i}">
          ${Object.entries(ROLES).map(([k, r]) => `<option value="${k}" ${k === slot.role ? 'selected' : ''}>${r.label}</option>`).join('')}</select></label>
        <div class="grid3">
          <label class="field">Séries<input type="number" inputmode="numeric" min="1" data-edit="sets" data-dow="${d}" data-i="${i}" value="${slot.sets}"></label>
          <label class="field">Reps mín.<input type="number" inputmode="numeric" min="1" data-edit="repMin" data-dow="${d}" data-i="${i}" value="${slot.repMin}"></label>
          <label class="field">Reps máx.<input type="number" inputmode="numeric" min="1" data-edit="repMax" data-dow="${d}" data-i="${i}" value="${slot.repMax}"></label>
        </div>
        ${(() => { const day = dropDayOk(slot.name, d), can = day && canDropset(slot.name, slot.role, true), last = dropIsLast(slots, slot);
          return `<label class="checkline ${can && last ? '' : 'muted'}"><input type="checkbox" data-edit="drop" data-dow="${d}" data-i="${i}" ${slot.drop ? 'checked' : ''} ${can && last ? '' : 'disabled'}> Dropset na última série${!day ? (d === 2 ? ' (à terça só no leg curl e nos gémeos)' : ' (à sexta só na leg extension e nos gémeos)') : !can ? ' (só máquinas, polias e halteres; não em força)' : !last ? ' (só no último exercício deste músculo no treino)' : ''}</label>`; })()}
        <div class="row">
          <button class="btn btn-sm" data-action="move-ex" data-dir="-1" data-dow="${d}" data-i="${i}">↑</button>
          <button class="btn btn-sm" data-action="move-ex" data-dir="1" data-dow="${d}" data-i="${i}">↓</button>
          <span class="spacer"></span>
          <button class="btn btn-sm" data-action="swap-ex" data-dow="${d}" data-id="${slot.id}">🔄 Trocar</button>
          <button class="btn btn-sm" data-action="pain-ex" data-name="${esc(slot.name)}">🤕 Dói-me</button>
          <button class="btn btn-sm" data-action="exclude-ex" data-name="${esc(slot.name)}">🚫 Não tenho</button>
          <button class="btn btn-sm btn-danger" data-action="delete-ex" data-dow="${d}" data-i="${i}">Apagar</button>
        </div>
      </details>${i + 1 === pressAt ? caliLine('press') : ''}`).join('');
    return `<div class="card">
      <div class="row"><h2 style="margin:0">${DIAS[d]} · ${DAY_NAMES[d]}</h2><span class="spacer"></span><span class="small muted">${slots.length} ex. · ${sets} séries · ≈${estimateMinutes(slots)} min</span></div>
      ${caliLine('start')}${caliLine('end')}
      ${items}
      <button class="btn btn-sm" style="margin-top:10px" data-action="add-ex" data-dow="${d}">+ Adicionar exercício</button>
    </div>`;
  }).join('');

  const lib = LIBRARY.filter(usable).map((e) => `<div class="lib-item"><img src="${imgUrl(e)}" alt="" loading="lazy"><div><b>${esc(e.name)}</b><br><span class="muted small">${e.muscles.map((m) => MUSCLE_PT[m] || m).join(', ')} · ${e.equip} · ${e.type}</span></div></div>`).join('');

  view.innerHTML = `
    <div class="card">
      <h2>Plano ${idx + 1}</h2>
      <p class="small muted" style="margin-top:0">De ${fmtDate(planStart(idx))} a ${fmtDate(addDays(planStart(idx + 1), -1))}. A cada 4 semanas é gerado um plano novo, sem repetir os exercícios do anterior. Os pesos de cada exercício ficam guardados para quando ele voltar.</p>
      <button class="btn btn-soft" data-action="regen">↻ Gerar outro plano</button>
      <div class="next-plan"><label class="field" for="next-plan">Início do plano ${idx + 2} (segunda-feira)</label>
        <div class="row"><input type="date" id="next-plan" value="${planStart(idx + 1)}" min="${addDays(isoDate(mondayOf(agora())), 7)}"><button class="btn btn-sm btn-primary" data-action="next-plan">Mudar</button></div>
        <p class="small muted">O plano ${idx + 1} dura até ao domingo anterior. O histórico e os pesos ficam iguais.${(db.planStarts || {})[idx + 1] ? ' <button class="link" data-action="next-plan-auto">Voltar às 4 semanas</button>' : ''}</p></div>
    </div>
    ${nextDaysCard()}
    ${days}
    <div class="card">
      <h2>Definições</h2>
      <label class="field">Início do plano 1 (Segunda-feira)<input type="date" data-setting="startDate" value="${s.startDate}"></label>
      <div class="grid3">
        <label class="field">Subir (kg)<input type="text" inputmode="decimal" data-setting="increment" value="${kgStr(s.increment)}"></label>
        <label class="field">Barra (kg)<input type="text" inputmode="decimal" data-setting="barWeight" value="${kgStr(s.barWeight)}"></label>
        <label class="field">Smith (kg)<input type="text" inputmode="decimal" data-setting="smithWeight" value="${kgStr(s.smithWeight)}"></label>
      </div>
      <div class="grid3">
        <label class="field">Força (s)<input type="number" inputmode="numeric" data-setting="rest.forca" value="${s.rest.forca}"></label>
        <label class="field">Hipertrofia (s)<input type="number" inputmode="numeric" data-setting="rest.hiper" value="${s.rest.hiper}"></label>
        <label class="field">Volume (s)<input type="number" inputmode="numeric" data-setting="rest.volume" value="${s.rest.volume}"></label>
      </div>
      <label class="checkline"><input type="checkbox" data-setting="sound" ${s.sound ? 'checked' : ''}> Som no fim do descanso</label>
      <label class="field">Caneleiras que tens (kg) · pull-ups e dips<input type="text" data-setting="ankles" value="${Array.isArray(s.ankles) ? (s.ankles.length ? esc(ankleStr(s.ankles).replace(' kg', '').replace(' a ', '-')) : '0') : ''}" placeholder="ex. 1-6 (0 = não tenho)"></label>

    </div>
    <div class="card">
      <details class="lib"><summary><h2 style="margin:0">Biblioteca (${LIBRARY.filter(usable).length} exercícios)</h2></summary>
        <p class="small muted">Imagens: free-exercise-db (domínio público).</p>${lib}</details>
    </div>
    ${volumeCard(plan)}
    ${offDaysCard(plan)}
    ${excludedCard()}
    <div class="card">
      <h2>Backup</h2>
      <p class="small muted">Os dados ficam só neste telemóvel. Exporta um backup de vez em quando (por exemplo para o iCloud Drive).</p>
      <div class="row"><button class="btn btn-primary" data-action="export">Exportar backup</button><button class="btn" data-action="import">Importar backup</button></div>
    </div>`;
}

// =====================================================================
// TEMPORIZADOR DE DESCANSO
// Usa a hora de fim (e não um contador), por isso continua certo mesmo
// que o ecrã se apague ou mudes de app.
// =====================================================================
const timer = { end: 0, total: 0, label: '', iv: null, rang: false, mid: false, midRang: false, onDone: null };
let audioCtx = null;
function unlockAudio() {
  try {
    audioCtx ||= new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === 'suspended') audioCtx.resume();
  } catch (e) { /* sem som */ }
}
function beep(short = false) {
  if (navigator.vibrate) navigator.vibrate(short ? 150 : [200, 100, 200]);
  if (!db.settings.sound || !audioCtx) return;
  (short ? [0] : [0, 0.25, 0.5]).forEach((t, i) => {
    const o = audioCtx.createOscillator(), g = audioCtx.createGain();
    o.type = 'sine'; o.frequency.value = i === 2 ? 1046 : 784;
    g.gain.setValueAtTime(0.0001, audioCtx.currentTime + t);
    g.gain.exponentialRampToValueAtTime(0.35, audioCtx.currentTime + t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + t + 0.22);
    o.connect(g).connect(audioCtx.destination);
    o.start(audioCtx.currentTime + t); o.stop(audioCtx.currentTime + t + 0.25);
  });
}
function startTimer(seconds, label, opts = {}) {
  timer.total = seconds; timer.end = Date.now() + seconds * 1000; timer.label = label; timer.rang = false;
  timer.mid = !!opts.mid; timer.midRang = false; timer.onDone = opts.onDone || null;
  $('#timer').hidden = false; $('#timer').classList.remove('finished');
  clearInterval(timer.iv); timer.iv = setInterval(tickTimer, 250); tickTimer();
}
function tickTimer() {
  const left = Math.max(0, (timer.end - Date.now()) / 1000);
  $('#timer-left').textContent = fmtSec(Math.ceil(left));
  if (timer.mid && !timer.midRang && left <= timer.total / 2) { timer.midRang = true; beep(true); timer.label = 'Troca de lado'; }
  $('#timer-label').textContent = left > 0 ? timer.label : 'Vamos lá!';
  $('#timer-arc').style.strokeDashoffset = String(97.4 * (1 - left / timer.total));
  if (left <= 0 && !timer.rang) {
    timer.rang = true; beep(); $('#timer').classList.add('finished');
    if (timer.onDone) { const f = timer.onDone; timer.onDone = null; f(); }
    setTimeout(() => { if (timer.rang) stopTimer(); }, 6000);
  }
}
function stopTimer() { clearInterval(timer.iv); timer.iv = null; $('#timer').hidden = true; }
$('#timer').addEventListener('click', (ev) => {
  const b = ev.target.closest('[data-timer]'); if (!b) return;
  if (b.dataset.timer === 'stop') return stopTimer();
  const d = b.dataset.timer === 'plus' ? 15 : -15;
  timer.end += d * 1000; timer.total = Math.max(timer.total + d, 15); timer.rang = false;
  $('#timer').classList.remove('finished'); if (!timer.iv) timer.iv = setInterval(tickTimer, 250);
  tickTimer();
});

// =====================================================================
// PÉTALAS DE CEREJEIRA (ao terminar o treino)
// =====================================================================
function petals(count = 36) {
  const box = $('#petals');
  const svg = '<svg viewBox="0 0 20 20"><path d="M10 1 C15 4 18 10 11 19 L10 16.5 L9 19 C2 10 5 4 10 1 Z" fill="#f2b8c6"/><path d="M10 4 L10 14" stroke="#e79aae" stroke-width=".8"/></svg>';
  for (let i = 0; i < count; i++) {
    const p = document.createElement('div');
    p.className = 'petal';
    const size = 10 + Math.random() * 12, dur = 4 + Math.random() * 3.5;
    p.style.cssText = `left:${Math.random() * 100}vw;width:${size}px;height:${size}px;animation-duration:${dur}s;animation-delay:${Math.random() * 1.6}s;opacity:${0.6 + Math.random() * 0.4}`;
    p.innerHTML = svg;
    p.firstChild.style.animationDuration = `${1 + Math.random() * 1.5}s`;
    box.appendChild(p);
    setTimeout(() => p.remove(), (dur + 2) * 1000);
  }
}

// =====================================================================
// CALCULADORA DE DISCOS
// =====================================================================
const PLATES = [25, 20, 15, 10, 5, 2.5, 1.25];
const PLATE_COLORS = { 25: '#b8202b', 20: '#2f5d9e', 15: '#c9a227', 10: '#3d8b57', 5: '#6b6b6b', 2.5: '#9a9a9a', 1.25: '#bdbdbd' };
function plateBreakdown(total, bar) {
  let side = (total - bar) / 2;
  const out = [];
  if (side <= 0) return { out, rest: 0 };
  for (const p of PLATES) while (side >= p - 1e-9) { out.push(p); side -= p; }
  return { out, rest: Math.round(side * 100) / 100 };
}
// =====================================================================
// RESUMO DO DIA: ecrã compacto (cabe num print do iPhone) + texto simples
// para copiar ou partilhar. Antes do treino: o plano com pesos sugeridos.
// Depois de terminar: o que foi feito (peso × reps @RIR), recordes e notas.
// =====================================================================
const setStr = (x) => `${fmtKg(x.w)}×${x.r}${hasRir(x.rir) ? ` @${rirStr(x.rir)}` : ''}`;
function daySummary(dow, iso = todayIso()) {
  const plan = getPlan(planIndex(iso));
  const head = { day: DIAS[trainedOn(iso) || dowOf(iso) === dow ? weekdayOf(iso) : dow], name: DAY_NAMES[dow], date: fmtDate(iso), plan: plan.n, week: weekInPlan(iso) };
  const done = db.sessions.find((x) => x.date === iso && x.dow === dow);
  if (done && !db.drafts[draftKey(iso, dow)]) {
    const rows = done.entries.map((e) => ({
      name: e.exercise,
      text: e.sets.map(setStr).join(', ')
        + (e.drops && e.drops.length ? ` ↘ ${e.drops.map((x) => `${fmtKg(x.w)}×${x.r}`).join(' → ')}` : '')
        + (e.warm && e.warm.length ? ` (aquec. ${e.warm.map((x) => `${fmtKg(x.w)}×${x.r}`).join(', ')})` : ''),
    }));
    const notes = done.entries.filter((e) => (db.notes[e.exercise] || '').trim()).map((e) => ({ name: e.exercise, text: db.notes[e.exercise].trim() }));
    const caliRow = (k) => ({ name: `${k.title}: ${k.name}`, text: `${k.sets.join(', ')} ${k.unit === 's' ? 's' : 'reps'}${k.met ? ' (meta ✓)' : ''}${k.posture ? ' (postura ✓)' : ''}` });
    const atEnd = (k) => CALI_BY[k.key] && caliAt(CALI_BY[k.key]) === 'end';
    // Dips a seguir ao press (after); os registos antigos, de antes do treino, não têm after
    for (const k of (done.cali || []).filter((x) => x.after)) rows.splice(k.after, 0, caliRow(k));
    rows.unshift(...(done.cali || []).filter((k) => !atEnd(k) && !k.after).map(caliRow));
    rows.push(...(done.cali || []).filter(atEnd).map(caliRow));
    const bad = done.bad ? badText(done.bad) : null;
    return { ...head, done: true, rows, prs: bad ? [] : done.prs || [], changes: bad ? [] : done.changes || [], notes, bad };
  }
  const slots = daySlots(dow, iso);
  const draft = getDraft(iso, dow);
  const rows = slots.map((slot, i) => {
    const en = draft.entries[i] || { sets: [] };
    const w = num((en.sets[0] || {}).w);
    const bw = isBodyweight(slot.name);
    const kg = bw ? (w > 0 ? `corpo +${fmtKg(w)} kg` : 'peso do corpo') : w ? `${fmtKg(w)} kg` : '1.ª vez';
    return { name: slot.name, target: `${slot.sets}×${slot.repMin}–${slot.repMax}${repUnit(slot.name) === 's' ? ' s' : ''}`, kg, rir: isHold(slot.name) ? 'por tempo' : `RIR ${rirText(slot.role, en.rirPlus || 0)}`, drop: !!en.drops };
  });
  const caliRow = (c) => { const l = caliLvl(c.key); return { name: `${c.title}: ${l.name}`, target: `${l.sets}×${l.target}${l.unit === 's' ? ' s' : ''}`, kg: 'peso do corpo', rir: `calistenia, nível ${lvlNo(c.levels, caliLevel(c.key))}${caliAt(c) === 'end' ? ', no fim' : caliAt(c) === 'press' ? ', 2.ª pressão' : ''}`, drop: false }; };
  const pressRows = caliOfDayAt(dow, 'press').map((c) => ({ ...caliRow(c), rir: `${caliRow(c).rir}${c.ramp ? `, antes 1 aproximação de ${c.ramp.reps}` : ''}` }));
  if (pressRows.length) rows.splice(caliPressPos(dow, slots), 0, ...pressRows);
  rows.unshift(...caliOfDayAt(dow, 'start').map(caliRow));
  rows.push(...caliOfDayAt(dow, 'end').map(caliRow));
  return { ...head, done: false, rows, bad: draft.bad ? badText(draft.bad) : null };
}
function summaryText(sm) {
  const lines = [`${sm.day} · ${sm.name} · ${sm.date} · Plano ${sm.plan}, semana ${sm.week}${sm.done ? ' · feito' : ' · plano'}`];
  if (sm.bad) lines.push(`Dia mau (${sm.bad.toLowerCase()}): não conta para a progressão`);
  if (sm.done) {
    sm.rows.forEach((r) => lines.push(`${r.name}: ${r.text}`));
    if (sm.prs.length) lines.push(`Recordes: ${sm.prs.join('; ')}`);
    if (sm.changes.length) lines.push(`Próxima vez: ${sm.changes.join('; ')}`);
    sm.notes.forEach((n) => lines.push(`Nota ${n.name}: ${n.text.replace(/\s+/g, ' ')}`));
  } else {
    sm.rows.forEach((r) => lines.push(`${r.name}: ${r.target} · ${r.kg} · ${r.rir}${r.drop ? ' · dropset na última' : ''}`));
  }
  return lines.join('\n');
}
function openSummary(dow) {
  const sm = daySummary(dow);
  const rows = sm.done
    ? sm.rows.map((r) => `<li><b>${esc(r.name)}</b><span>${esc(r.text)}</span></li>`).join('')
    : sm.rows.map((r) => `<li><b>${esc(r.name)}</b><span>${esc(r.target)} · <strong>${esc(r.kg)}</strong> · ${esc(r.rir)}${r.drop ? ' · ↘ drop' : ''}</span></li>`).join('');
  const extra = sm.done ? `
      ${sm.prs.length ? `<div class="sum-sec">🏆 ${sm.prs.map(esc).join('<br>🏆 ')}</div>` : ''}
      ${sm.changes.length ? `<div class="sum-sec">${sm.changes.map(esc).join('<br>')}</div>` : ''}
      ${sm.notes.length ? `<div class="sum-sec">📝 ${sm.notes.map((n) => `<b>${esc(n.name)}:</b> ${esc(n.text)}`).join('<br>📝 ')}</div>` : ''}` : '';
  $('#modal-body').innerHTML = `
    <div class="summary">
      <div class="row"><div><h2 style="margin:0">${esc(sm.day)} · ${esc(sm.name)}</h2>
        <p class="small muted" style="margin:2px 0 0">${esc(sm.date)} · Plano ${sm.plan}, semana ${sm.week} · ${sm.done ? 'feito ✓' : 'plano de hoje'}${sm.bad ? ` · 😕 dia mau (${esc(sm.bad.toLowerCase())})` : ''}</p></div>
        <span class="spacer"></span><button class="btn btn-sm" data-close>Fechar</button></div>
      <ol class="sum-list">${rows}</ol>
      ${extra}
      <div class="row sum-btns">
        <button class="btn btn-primary" data-action="sum-copy">Copiar texto</button>
        <button class="btn" data-action="sum-share">Partilhar</button>
      </div>
    </div>`;
  $('#modal-body').dataset.text = summaryText(sm);
  $('#modal').hidden = false;
}
async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch (e) { /* tenta o método antigo */ }
  const t = Object.assign(document.createElement('textarea'), { value: text });
  t.setAttribute('readonly', ''); t.style.position = 'fixed'; t.style.opacity = '0';
  document.body.appendChild(t); t.select(); t.setSelectionRange(0, text.length);
  let ok = false; try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
  t.remove();
  return ok;
}

// Ecrã de balanço do plano (também com «Copiar texto»)
function openBalance(idx) {
  const b = planBalance(idx);
  if (!b) return toast('Sem dados deste plano');
  db.balanceSeen = { ...(db.balanceSeen || {}), [idx]: todayIso() }; save();
  const pr = balancePriorities(b);
  const mus = b.muscles.filter((m) => m.planned || m.done).map((m) => {
    const pct = m.planned ? Math.min(100, Math.round((m.done / m.planned) * 100)) : 100;
    return `<div class="bal-m"><span>${m.g}</span><div class="bal-bar"><i style="width:${pct}%"></i></div><span class="small">${fmtKg(m.done)}/${fmtKg(m.planned)}</span></div>`;
  }).join('');
  $('#modal-body').innerHTML = `
    <div class="summary balance">
      <div class="row"><div><h2 style="margin:0">Balanço do plano ${b.n}</h2>
        <p class="small muted" style="margin:2px 0 0">${fmtDate(b.start)} – ${fmtDate(addDays(b.end, -1))} · ${b.weeks} ${b.weeks === 1 ? 'semana' : 'semanas'}${b.finished ? '' : ' (até hoje)'}</p></div>
        <span class="spacer"></span><button class="btn btn-sm" data-close>Fechar</button></div>
      <div class="stats" style="margin:10px 0 4px">
        <div class="stat"><b>${b.workouts.done}/${b.workouts.planned}</b><span>treinos${b.workouts.home ? ` · +${b.workouts.home} em casa` : ''}</span></div>
        <div class="stat"><b>${b.body ? `${b.body.diff >= 0 ? '+' : ''}${fmtKg(b.body.diff)} kg` : '—'}</b><span>peso corporal</span></div>
        <div class="stat"><b>${b.mobility.days}/${b.mobility.of}</b><span>dias mobilidade</span></div>
      </div>
      <div class="sum-sec bal-bad"><b>😕 Dias maus</b> <span class="muted small">não contam para a progressão</span><br>${b.bad.n
        ? `${b.bad.n} ${b.bad.n === 1 ? 'treino' : 'treinos'}: ${b.bad.why.map((r) => `${r.icon} ${esc(r.label.toLowerCase())} ×${r.n}`).join(' · ')}`
        : '<span class="muted">Nenhum.</span>'}</div>
      <div class="sum-sec"><b>📈 Subi</b><br>${b.up.length ? b.up.map((u) => `${esc(u.name)}: ${u.dw > 0 ? `+${fmtKg(u.dw)} kg` : `+${u.dr} reps`} <span class="muted">(${fmtKg(u.from)} → ${fmtKg(u.to)} kg)</span>`).join('<br>') : '<span class="muted">Ainda nada.</span>'}</div>
      <div class="sum-sec"><b>➖ Estagnei</b><br>${b.flat.length ? b.flat.map((f) => `${esc(f.name)} <span class="muted">(${fmtKg(f.w)} kg, ${f.times}×)</span>`).join('<br>') : '<span class="muted">Nada.</span>'}</div>
      <div class="sum-sec"><b>Séries por músculo</b> <span class="muted small">feitas / planeadas</span>${mus}</div>
      ${pr.groups.length || pr.stagnant.length ? `<div class="sum-sec"><b>No próximo plano</b><br>${pr.groups.length ? `Mais séries para ${pr.groups.join(', ')}.` : ''} ${pr.stagnant.length ? `Troca ${pr.stagnant.map(esc).join(', ')}.` : ''}</div>` : ''}
      <div class="row sum-btns"><button class="btn btn-primary" data-action="sum-copy">Copiar texto</button><button class="btn" data-action="sum-share">Partilhar</button></div>
    </div>`;
  $('#modal-body').dataset.text = balanceText(b);
  $('#modal').hidden = false;
}

function openPlates(name) {
  const ex = LIB[name] || {};
  const bar = ex.equip === 'Smith' ? num(db.settings.smithWeight) ?? 15 : num(db.settings.barWeight) ?? 20;
  const card = document.querySelector(`[data-action="plates"][data-name="${CSS.escape(name)}"]`)?.closest('.card');
  const first = card ? num(card.querySelector('[data-field="w"]').value) : null;
  $('#modal-body').innerHTML = `
    <div class="row"><h2 style="margin:0">Discos · ${esc(name)}</h2><span class="spacer"></span><button class="btn btn-sm" data-close>Fechar</button></div>
    <div class="grid2" style="margin-top:14px">
      <label class="field">Peso total (kg)<input id="pl-total" type="text" inputmode="decimal" value="${first ? kgStr(first) : ''}" placeholder="ex. 60"></label>
      <label class="field">Barra (kg)<input id="pl-bar" type="text" inputmode="decimal" value="${kgStr(bar)}"></label>
    </div>
    <div id="pl-out"></div>`;
  $('#modal').hidden = false;
  const upd = () => {
    const total = num($('#pl-total').value), b = num($('#pl-bar').value) ?? 0;
    if (!total) { $('#pl-out').innerHTML = '<p class="muted plate-list">Escreve o peso total.</p>'; return; }
    const { out, rest } = plateBreakdown(total, b);
    const plates = out.map((p) => `<div class="plate" style="background:${PLATE_COLORS[p]};height:${40 + p * 2.6}px"><span>${fmtKg(p)}</span></div>`).join('');
    $('#pl-out').innerHTML = `
      <div class="bar-visual">${[...out].reverse().map((p) => `<div class="plate" style="background:${PLATE_COLORS[p]};height:${40 + p * 2.6}px"><span>${fmtKg(p)}</span></div>`).join('')}<div class="collar"></div><div class="shaft"></div><div class="collar"></div>${plates}</div>
      <p class="plate-list">${out.length ? `<b>Em cada lado:</b> ${out.map(fmtKg).join(' + ')} kg` : 'Só a barra.'}${rest ? `<br><span class="muted">Faltam ${fmtKg(rest * 2)} kg que não dá para fazer com discos.</span>` : ''}</p>`;
  };
  $('#pl-total').addEventListener('input', upd); $('#pl-bar').addEventListener('input', upd); upd();
}
$('#modal').addEventListener('click', async (ev) => {
  if (ev.target.id === 'modal' || ev.target.closest('[data-close]')) { $('#modal').hidden = true; return; }
  const a = ev.target.closest('[data-action]'); if (!a) return;
  const text = $('#modal-body').dataset.text || '';
  if (a.dataset.action === 'sum-copy') toast((await copyText(text)) ? 'Resumo copiado 📋' : '⚠️ Não foi possível copiar');
  if (a.dataset.action === 'sum-share') {
    if (navigator.share) {
      try { await navigator.share({ title: 'Resumo do treino', text }); } catch (e) { if (e.name !== 'AbortError') toast('⚠️ Não foi possível partilhar'); }
    } else toast((await copyText(text)) ? 'Partilhar não está disponível aqui: resumo copiado 📋' : '⚠️ Não foi possível partilhar');
  }
});

// =====================================================================
// EVENTOS
// =====================================================================
document.querySelector('.tabbar').addEventListener('click', (ev) => {
  const b = ev.target.closest('button[data-tab]'); if (!b) return;
  ui.tab = b.dataset.tab; render(); window.scrollTo(0, 0);
});

// Troca o treino de uma data (botões do Treino e lista «Próximos dias»)
function changeDayType(iso, type) {
  const other = setDayType(iso, type);
  if (ui.tab === 'treino' && dateOfDow(weekdayOf(iso)) === iso && selDay() === weekdayOf(iso)) selectDay(weekdayOf(iso));
  else selectToday();
  render();
  toast(other ? `Trocados: ${fmtDate(iso, true)} ${DAY_NAMES[type]}, ${fmtDate(other, true)} ${DAY_NAMES[dowOf(other)]}` : `${fmtDate(iso, true)}: ${DAY_NAMES[type]}`);
}
const main = document.querySelector('main');
main.addEventListener('click', (ev) => {
  const tabBtn = ev.target.closest('button[data-tab]');
  if (tabBtn) { ui.tab = tabBtn.dataset.tab; render(); window.scrollTo(0, 0); return; }
  const el = ev.target.closest('[data-action]'); if (!el) return;
  const a = el.dataset.action, iso = todayIso();

  if (a === 'pick-day') { selectDay(Number(el.dataset.dow)); render(); window.scrollTo(0, 0); }
  if (a === 'day-type') { changeDayType(el.dataset.iso, Number(el.dataset.t)); window.scrollTo(0, 0); return; }
  if (a === 'next-plan') {
    const v = $('#next-plan').value, idx = planIndex();
    if (!v) return toast('Escolhe uma data');
    const mon = isoDate(mondayOf(parseDate(v)));
    if (mon <= todayIso()) return toast('Tem de ser a partir da próxima segunda-feira');
    setPlanStart(idx + 1, mon); render();
    toast(`Plano ${idx + 2} começa a ${fmtDate(mon, true)}`); return;
  }
  if (a === 'next-plan-auto') {
    const idx = planIndex(), chosen = db.planStarts[idx + 1];
    setPlanStart(idx + 1, null);
    if (planIndex() !== idx) { // as 4 semanas já passaram: mudava de plano já hoje, a meio da semana
      setPlanStart(idx + 1, chosen);
      return toast('As 4 semanas já passaram: escolhe antes uma data');
    }
    render(); toast(`Plano ${idx + 2} começa a ${fmtDate(planStart(idx + 1), true)}`); return;
  }

  if (a === 'toggle-set') {
    unlockAudio();
    const row = el.closest('.set');
    const entry = getDraft(iso, ui.dow).entries.find((e) => e.slotId === row.dataset.slot);
    const slot = daySlots(ui.dow).find((s) => s.id === row.dataset.slot);
    const s = entry.sets[Number(row.dataset.set)];
    s.done = !s.done;
    if (s.done) {
      for (const f of ['r', 'w']) {
        const inp = row.querySelector(`[data-field="${f}"]`);
        if (s[f] === '' && inp.placeholder) { s[f] = inp.placeholder; inp.value = s[f]; }
      }
      const isLast = entry.sets.every((x) => x.done);
      const lastRow = Number(row.dataset.set) === entry.sets.length - 1;
      if (entry.drops && lastRow && !entry.drops[0].done) { stopTimer(); toast('↘ Dropset: baixa o peso e continua já, sem descanso'); }
      else startTimer(db.settings.rest[slot.role] || 90, isLast ? 'Próx. exercício' : `Descanso ${ROLES[slot.role].label.toLowerCase()}`);
    }
    row.classList.toggle('done', s.done);
    el.closest('.card').classList.toggle('complete', entry.sets.every((x) => x.done));
    save();
  }

  if (a === 'toggle-drop') {
    unlockAudio();
    const row = el.closest('.set');
    const entry = getDraft(iso, ui.dow).entries.find((e) => e.slotId === row.dataset.slot);
    const slot = daySlots(ui.dow).find((s) => s.id === row.dataset.slot);
    const k = Number(row.dataset.drop), d = entry.drops[k];
    d.done = !d.done;
    if (d.done) {
      for (const f of ['r', 'w']) {
        const inp = row.querySelector(`[data-field="${f}"]`);
        if (d[f] === '' && inp.placeholder) { d[f] = inp.placeholder; inp.value = d[f]; }
      }
      // Entre drops não há descanso; só depois do último drop vem o descanso para o próximo exercício
      if (k === entry.drops.length - 1 || onlyOneDrop(slot, entry, lastPerformance(slot.name))) startTimer(db.settings.rest[slot.role] || 90, 'Próx. exercício');
      else { stopTimer(); toast('↘ Agora o 2.º drop (opcional): muda o peso e vai'); }
    }
    row.classList.toggle('done', d.done);
    if (k === 0) refreshDropHints(row.closest('.card'), slot, entry);
    save();
  }

  if (a === 'summary') { openSummary(ui.dow); return; }
  if (a === 'bad-open') {
    const id = el.dataset.id;
    ui.badPick = ui.badPick === id ? null : id || null;
    if (id && id !== 'draft') ui.histOpen = id;
    render(); return;
  }
  // bad-toggle: liga/desliga um motivo (fica aberto para escolher mais); bad-set com k vazio: dia normal
  if (a === 'bad-set' || a === 'bad-toggle') {
    const id = el.dataset.id, k = el.dataset.k || null;
    const ses = id === 'draft' ? null : db.sessions.find((x) => x.id === id);
    if (id !== 'draft' && !ses) return;
    const holder = ses || getDraft(iso, ui.dow);
    let keys = badKeys(holder.bad);
    if (a === 'bad-set') keys = k ? [k] : [];
    else keys = keys.includes(k) ? keys.filter((x) => x !== k) : [...keys, k];
    keys = BAD_REASONS.map((r) => r.k).filter((x) => keys.includes(x)); // ordem da lista
    ui.badPick = a === 'bad-toggle' ? id : null;
    if (ses) { ui.histOpen = id; setSessionBad(ses, keys); } else { if (keys.length) holder.bad = keys; else delete holder.bad; save(); }
    render();
    toast(keys.length ? `😕 Dia mau (${badText(keys)}): não conta para a progressão` : 'Dia normal: conta outra vez');
    return;
  }
  if (a === 'checkin') {
    const d = getDraft(iso, ui.dow);
    d.checkin = { ...(d.checkin || {}), [el.dataset.k]: Number(el.dataset.v) };
    if (checkinDone(d.checkin) && !checkinBad(d.checkin) && d.adjust) d.adjust = false;
    save(); render(); return;
  }
  if (a === 'checkin-reset') { const d = getDraft(iso, ui.dow); d.checkin = {}; delete d.adjust; save(); render(); return; }
  if (a === 'adjust') {
    const d = getDraft(iso, ui.dow); d.adjust = el.dataset.v === '1';
    save(); render(); toast(d.adjust ? 'Treino ajustado: −1 série, RIR +1' : 'Treino normal'); return;
  }
  if (a === 'missed') {
    const c = el.dataset.c, m = chooseMissed(c);
    if (c === 'ontem' && m) selectDay(agora().getDay(), m.dow);
    render(); window.scrollTo(0, 0);
    toast(c === 'juntar' ? 'Versão curta dos dois treinos ✨' : c === 'ontem' ? `Treino de ontem: ${DAY_NAMES[m ? m.dow : ui.dow]}` : 'Treino de hoje');
    return;
  }
  if (a === 'unjoin') { delete db.overrides[ovKey(iso, ui.dow)]; for (const k of Object.keys(db.drafts)) if (db.drafts[k].date === iso && db.drafts[k].dow === ui.dow && !draftStarted(db.drafts[k])) delete db.drafts[k]; save(); render(); return; }
  if (a === 'off-day') {
    const d = el.dataset.iso, was = isOff(d);
    if (was && homeStarted(d) && !confirm('Já começaste o treino em casa. Voltar ao treino do ginásio neste dia?')) return;
    toggleOffDay(d);
    render(); window.scrollTo(0, 0);
    toast(was ? 'Dia de ginásio outra vez' : 'Sem ginásio: treino em casa 🏠');
    return;
  }
  if (a === 'off-range-open') { ui.offRange = !ui.offRange; render(); return; }
  if (a === 'off-range') {
    const id = el.dataset.id, from = $(`#${id}-from`).value, to = $(`#${id}-to`).value || from;
    if (!from) return toast('Escolhe a data de início');
    if (to < from) return toast('A data final é antes da inicial');
    if (Math.round((parseDate(to) - parseDate(from)) / 864e5) + 1 > OFF_MAX_RANGE) return toast(`No máximo ${OFF_MAX_RANGE} dias de cada vez`);
    setOffRange(from, to, true);
    ui.offRange = false;
    const r = offRunOf(from);
    render();
    toast(r && r.long ? `Sem ginásio ${r.len} dias: o plano pausa 🧳` : 'Sem ginásio marcado: treino em casa 🏠');
    return;
  }
  if (a === 'off-run-del') {
    const r = offRunOf(el.dataset.iso);
    if (r) { for (const d of r.days) if (isOff(d)) toggleOffDay(d); }
    render(); toast('Dias sem ginásio tirados'); return;
  }
  if (a === 'home-warm') {
    const d = homeDraft(el.dataset.iso, ui.dow), i = Number(el.dataset.i);
    d.warm[i] = !d.warm[i]; el.closest('.routine').classList.toggle('done', d.warm[i]); save(); return;
  }
  if (a === 'home-tick' || a === 'home-timer') {
    unlockAudio();
    const { key } = el.dataset, iso2 = el.dataset.iso, j = Number(el.dataset.j);
    const st = homeState(iso2, ui.dow, key), lvl = HOME_EX[key].levels[st.level], x = st.sets[j];
    const done = (val) => { x.done = true; if (x.v === '' || val !== undefined) x.v = String(val ?? st.target); save(); render(); };
    if (a === 'home-timer') {
      startTimer(st.target, `${lvl.name} · série ${j + 1}`, { onDone: () => { done(x.v === '' ? st.target : undefined); startTimer(HOME_REST, 'Descanso'); } });
      return;
    }
    if (x.done) { x.done = false; save(); render(); return; }
    done();
    startTimer(st.sets.some((y) => !y.done) ? HOME_REST : 90, st.sets.some((y) => !y.done) ? 'Descanso' : 'Próx. exercício');
    return;
  }
  if (a === 'home-level') {
    const { key } = el.dataset, ex = HOME_EX[key], to = Number(el.dataset.to);
    if (to < 0 || to >= ex.levels.length) return;
    if (to > homeProg(key).level && !homePostureOk(key, el.dataset.iso)) { toast(POSTURE_ERR(ex.levels[homeProg(key).level])); return; }
    db.homeProg[key] = { level: to, target: ex.levels[to].min };
    const d = (db.homeDraft || {})[el.dataset.iso];
    if (d && d.items[key] && !d.items[key].sets.some((y) => y.done)) delete d.items[key];
    else if (d && d.items[key]) d.items[key] = { level: to, target: ex.levels[to].min, sets: d.items[key].sets.map((y) => ({ ...y })) };
    save(); render(); toast(`${ex.title}: ${ex.levels[to].name}`); return;
  }
  if (a === 'home-posture') {
    const st = homeState(el.dataset.iso, ui.dow, el.dataset.key);
    st.posture = !st.posture; save(); render(); return;
  }
  if (a === 'home-finish') {
    const e = homeFinish(el.dataset.iso, ui.dow);
    if (!e) return toast('Marca pelo menos uma série ✓');
    render(); window.scrollTo(0, 0);
    const ups = e.items.filter((x) => x.up === 'level').length;
    toast(ups ? `Treino em casa feito 🌸 ${ups} ${ups > 1 ? 'exercícios sobem' : 'exercício sobe'} de nível` : 'Treino em casa feito 🌸');
    return;
  }
  if (a === 'home-undo') { homeUndo(el.dataset.iso); render(); return; }
  if (a === 'deload-start') { startDeload(); render(); toast('Semana leve: −1 série e −10% 🌿'); return; }
  if (a === 'deload-no') { db.deloadDismissed = (db.sessions[db.sessions.length - 1] || {}).date || todayIso(); save(); render(); return; }
  if (a === 'deload-stop') { db.deload = { ...db.deload, end: addDays(todayIso(), -1) }; for (const k of Object.keys(db.drafts)) if (!draftStarted(db.drafts[k])) delete db.drafts[k]; save(); render(); return; }
  if (a === 'balance') { openBalance(Number(el.dataset.idx)); return; }
  if (a === 'off-del') { toggleOffDay(el.dataset.iso); render(); return; }
  if (a === 'ramp-tick') {
    const d = getDraft(iso, ui.dow), k = Number(el.dataset.k);
    d.ramp[k] = !d.ramp[k];
    el.closest('.ramp-row').classList.toggle('done', d.ramp[k]);
    if (d.ramp[k]) startTimer(60, 'Aproximação');
    save();
  }
  if (a === 'rir') {
    const row = el.closest('.set');
    const entry = getDraft(iso, ui.dow).entries.find((e) => e.slotId === row.dataset.slot);
    const s = entry.sets[Number(row.dataset.set)];
    const v = Number(el.dataset.v);
    s.rir = s.rir === v ? null : v; // tocar outra vez apaga
    row.querySelectorAll('.rir-b').forEach((b) => b.classList.toggle('on', Number(b.dataset.v) === s.rir));
    save();
  }
  if (a === 'cali-tick' || a === 'cali-timer') {
    unlockAudio();
    const { key, ctx } = el.dataset, iso2 = el.dataset.iso, j = Number(el.dataset.j);
    const holder = caliHolder(ctx, iso2), st = caliState(holder, key), lvl = caliLvl(key, st.level), x = st.sets[j];
    const done = (val) => {
      x.done = true; if (x.v === '' || val !== undefined) x.v = String(val ?? lvl.target);
      if (ctx === 'home') caliSaveHome(iso2);
      save(); render();
    };
    if (a === 'cali-timer') {
      startTimer(lvl.target, `${lvl.name} · série ${j + 1}`, { onDone: () => { done(x.v === '' ? lvl.target : undefined); startTimer(CALI_REST, 'Descanso calistenia'); } });
      return;
    }
    if (x.done) { x.done = false; if (ctx === 'home') caliSaveHome(iso2); save(); render(); return; }
    done();
    if (st.sets.some((y) => !y.done)) startTimer(CALI_REST, 'Descanso calistenia');
    else if (ctx === 'gym') startTimer(90, 'Próx. exercício');
    return;
  }
  if (a === 'cali-ramp') {
    const d = getDraft(iso, ui.dow), key = el.dataset.key;
    (d.caliRamp ||= {})[key] = !d.caliRamp[key];
    if (d.caliRamp[key]) { unlockAudio(); startTimer(CALI_REST, 'Descanso aproximação'); }
    save(); render(); return;
  }
  if (a === 'cali-posture') {
    const { key, ctx } = el.dataset, st = caliState(caliHolder(ctx, el.dataset.iso), key);
    st.posture = !st.posture;
    if (ctx === 'home') caliSaveHome(el.dataset.iso);
    save(); render(); return;
  }
  if (a === 'cali-level') {
    const { key, ctx } = el.dataset, iso2 = el.dataset.iso, to = Number(el.dataset.to);
    const holder = caliHolder(ctx, iso2);
    // Sugestão já ganha em 2 sessões seguidas: não depende das séries de hoje
    const err = caliSetLevel(key, to, caliStatus(key).ready ? null : (holder.cali || {})[key]);
    if (err) { toast(err); return; }
    if (holder.cali && holder.cali[key] && !holder.cali[key].sets.some((y) => y.done)) delete holder.cali[key];
    else if (holder.cali && holder.cali[key]) { holder.cali[key] = { level: caliLevel(key), sets: [] }; if (ctx === 'home') caliSaveHome(iso2); }
    save(); render();
    toast(`${CALI_BY[key].title}: nível ${lvlNo(CALI_BY[key].levels, caliLevel(key))} · ${caliLvl(key).name}`);
    return;
  }
  if (a === 'wrist-tick') { const st = nightState(el.dataset.iso); st.wrist = !st.wrist; save(); render(); return; }
  if (a === 'wrist-timer') {
    unlockAudio();
    const iso2 = el.dataset.iso;
    startTimer(WRIST_WARMUP.secs, 'Pulsos', { onDone: () => { nightState(iso2).wrist = true; save(); if (ui.tab === 'noite') render(); } });
    return;
  }
  if (a === 'night-tick') {
    const st = nightLock(el.dataset.iso), i = Number(el.dataset.i);
    st.done[i] = !st.done[i]; st.skip[i] = false; save(); render();
    return;
  }
  if (a === 'night-skip') { // passa à frente sem contar como feito
    const st = nightLock(el.dataset.iso), i = Number(el.dataset.i);
    st.skip[i] = !st.skip[i]; st.done[i] = false; save(); render();
    return;
  }
  if (a === 'night-timer') {
    unlockAudio();
    const iso2 = el.dataset.iso, i = Number(el.dataset.i), side = el.dataset.side === '1';
    startTimer(Number(el.dataset.secs), side ? 'Noite · lado 1' : 'Rotina da noite', {
      mid: side, onDone: () => { const st = nightLock(iso2); st.done[i] = true; st.skip[i] = false; save(); if (ui.tab === 'noite') render(); },
    });
    return;
  }
  if (a === 'flex-add') {
    const cm = num($('#flex-cm').value.replace('−', '-'));
    if (cm === null || Math.abs(cm) > 60) { toast('Escreve a distância em cm (ex. -12 ou 5)'); return; }
    db.flex = (db.flex || []).filter((x) => x.date !== todayIso());
    db.flex.push({ date: todayIso(), cm }); db.flex.sort((x, y) => x.date.localeCompare(y.date));
    save(); render(); toast('Teste guardado 📏');
    return;
  }
  if (a === 'flex-del') { db.flex = (db.flex || []).filter((x) => x.date !== el.dataset.date); save(); render(); return; }
  if (a === 'tick') {
    const d = getDraft(iso, ui.dow), k = el.dataset.kind, i = Number(el.dataset.i);
    d[k][i] = !d[k][i];
    el.closest('.routine').classList.toggle('done', d[k][i]);
    save();
  }
  if (a === 'stretch-timer') {
    unlockAudio();
    const i = Number(el.dataset.i), side = el.dataset.side === '1';
    const item = el.closest('.routine'), dow = ui.dow; // o dia em que começou, mesmo que mudes de dia entretanto
    startTimer(side ? STRETCH_SECS * 2 : STRETCH_SECS, side ? 'Alongamento · lado 1' : 'Alongamento', {
      mid: side,
      onDone: () => { const d = getDraft(iso, dow); d.stretch[i] = true; item.classList.add('done'); save(); },
    });
  }
  if (a === 'cardio-machine') { getDraft(iso, ui.dow).cardio.machine = el.dataset.m; save(); render(); }
  if (a === 'cardio-done') { const c = getDraft(iso, ui.dow).cardio; c.done = !c.done; save(); render(); }
  if (a === 'bw-add') {
    const kg = num($('#bw-kg').value), date = $('#bw-date').value || todayIso();
    if (!kg || kg < 30 || kg > 300) { toast('Escreve um peso válido'); return; }
    db.bodyweight = db.bodyweight.filter((e) => e.date !== date); // um registo por dia
    db.bodyweight.push({ date, kg });
    db.bodyweight.sort((a, b) => a.date.localeCompare(b.date));
    save(); render(); toast('Peso registado');
  }
  if (a === 'bw-del') { db.bodyweight = db.bodyweight.filter((e) => e.date !== el.dataset.date); save(); render(); }

  if (a === 'flip-img') {
    const n = el.dataset.name; ui.flip[n] = !ui.flip[n];
    el.querySelector('img').src = imgUrl(LIB[n], ui.flip[n] ? 1 : 0);
  }
  if (a === 'toggle-notes') { const t = el.closest('.card').querySelector('.notes'); t.hidden = !t.hidden; if (!t.hidden) t.focus(); }
  if (a === 'plates') openPlates(el.dataset.name);
  if (a === 'exclude-ex') {
    const n = el.dataset.name;
    if (!confirm(`Não tens «${n}» no ginásio?\n\nVai ser excluído para sempre e trocado já por outro exercício para o mesmo músculo, com as mesmas séries e reps. Podes voltar a incluí-lo no separador Plano.`)) return;
    const r = excludeExercise(n);
    if (!r.ok) return toast('⚠️ Não há outro exercício para esta vaga que cumpra as regras');
    render();
    toast(r.swaps.length ? `Trocado por ${r.swaps.map((x) => x.name).join(', ')}` : `${n} excluído`);
    return;
  }
  if (a === 'machine') {
    setMachine(el.dataset.name, el.dataset.v);
    render();
    toast(el.dataset.v === 'pino' ? 'Guardado: máquina de pino' : 'Guardado: máquina de discos');
    return;
  }
  if (a === 'no-drop') {
    const n = el.dataset.name;
    if (!confirm(`Sem dropset em «${n}»?\n\nFica desligado para sempre neste exercício e o dropset passa para outro exercício do treino onde seja possível.`)) return;
    const moved = disableDrop(n);
    render();
    toast(moved.length && moved[0] ? `Dropset passou para ${moved[0]}` : 'Dropset desligado');
    return;
  }
  if (a === 'pain-ex') {
    const n = el.dataset.name;
    if (!confirm(`«${n}» dói-te?\n\nVai ser excluído e trocado já por uma alternativa para o mesmo músculo, com menos carga na lombar e nas articulações (máquina ou polia sempre que possível), e os planos novos evitam exercícios parecidos. Podes voltar a incluí-lo no separador Plano.`)) return;
    const r = excludeExercise(n, 'dor');
    if (!r.ok) return toast('⚠️ Não há alternativa para esta vaga que cumpra as regras');
    render();
    toast(r.swaps.length ? `Trocado por ${r.swaps.map((x) => x.name).join(', ')}` : `${n} excluído`);
    return;
  }
  if (a === 'core-next') {
    const r = coreNext(el.dataset.name);
    if (!r.ok) return toast(`⚠️ ${r.why}`);
    save(); render(); toast(`${el.dataset.name} → ${r.name}`);
    return;
  }
  if (a === 'swap-ex') {
    const idx = planIndex(), dow = Number(el.dataset.dow);
    const i = (db.plans[idx].days[dow] || []).findIndex((s) => s.id === el.dataset.id);
    if (i < 0) return;
    const old = db.plans[idx].days[dow][i].name;
    const ex = replaceSlot(idx, dow, i);
    if (!ex) return toast('⚠️ Não há outro exercício para esta vaga que cumpra as regras');
    save(); render(); toast(`${old} → ${ex.name}`);
    return;
  }
  if (a === 'include-ex') { includeExercise(el.dataset.name); render(); toast(`${el.dataset.name} voltou à biblioteca`); return; }

  if (a === 'finish') {
    const draft = getDraft(iso, ui.dow);
    // Séries que parecem aquecimento: pergunta e, se sim, não contam
    for (const x of suspectWarmups(draft)) {
      const yes = confirm(`${x.entry.exercise}, série ${x.j + 1}: ${fmtKg(num(x.set.w) ?? 0)} kg × ${num(x.set.r) ?? 0}${hasRir(x.set.rir) ? ` (RIR ${rirStr(x.set.rir)})` : ''}.\n${x.why[0].toUpperCase() + x.why.slice(1)}.\n\nFoi uma série de aquecimento? OK = sim, não conta no histórico nem na progressão.`);
      x.set[yes ? 'warm' : 'notWarm'] = true;
    }
    // Pull-ups/dips no máximo: pergunta uma vez que caneleiras tem
    if (!ankleList() && bodyweightMaxed(draft)) {
      const v = prompt('Passaste o máximo de reps num exercício de peso corporal (pull-ups/dips).\n\nQue caneleiras tens (kg de cada uma)? Ex.: «1-6» para 1, 2, 3, 4, 5 e 6 kg, ou «2,5 5». Escreve 0 se não tiveres.\nPodes mudar isto no separador Plano.', '1-6');
      if (v !== null) db.settings.ankles = parseAnkles(v);
    }
    save();
    const session = finishWorkout(draft);
    if (!session) { toast('Marca pelo menos uma série como feita ✓'); return; }
    stopTimer(); petals(session.prs.length ? 60 : 36);
    toast(session.prs.length ? `🏆 ${session.prs.length} ${session.prs.length === 1 ? 'recorde novo' : 'recordes novos'}!` : 'Treino guardado 🌸');
    render(); window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  if (a === 'redo') { getDraft(iso, ui.dow); save(); render(); }
  if (a === 'prog-metric') { ui.progMetric = el.dataset.metric; render(); }
  if (a === 'delete-session') {
    if (!confirm('Apagar este treino do histórico?')) return;
    const gone = db.sessions.find((s) => s.id === el.dataset.id);
    for (const k of (gone && gone.cali) || []) caliRecord(k.key, gone.date, k.level, []); // sai também do registo da calistenia
    db.sessions = db.sessions.filter((s) => s.id !== el.dataset.id); save(); render(); toast('Treino apagado');
  }

  // --- Editor do plano ---
  const idx = planIndex(), dow = Number(el.dataset.dow), i = Number(el.dataset.i);
  const clearDrafts = (d) => { for (const k of Object.keys(db.drafts)) if (d === undefined || db.drafts[k].dow === d) delete db.drafts[k]; };
  if (a === 'regen') {
    if (!confirm('Gerar outro plano para estas 4 semanas? O plano atual é substituído (o histórico mantém-se).')) return;
    db.plans[idx] = generatePlan(idx, planNames(db.plans[idx]));
    clearDrafts(); save(); render(); toast('Plano novo gerado ✨');
  }
  if (a === 'add-ex') {
    const used = new Set(planNames(db.plans[idx]));
    const ok = (e) => usable(e) && !dayProblems(dow, [...db.plans[idx].days[dow], { name: e.name, role: 'volume', sets: 3 }]).length;
    const ex = LIBRARY.find((e) => !used.has(e.name) && ok(e)) || LIBRARY.find(ok);
    if (!ex) return toast('Não dá para acrescentar: passava das 18 séries ou quebrava as regras');
    db.plans[idx].days[dow].push({ id: uid(), name: ex.name, role: 'volume', sets: 3, repMin: 12, repMax: 15 });
    clearDrafts(dow); save(); render();
    const list = [...document.querySelectorAll('details.ex-edit')].filter((d) => d.querySelector(`[data-dow="${dow}"]`));
    const added = list.pop(); if (added) { added.open = true; added.scrollIntoView({ block: 'center' }); }
  }
  if (a === 'delete-ex') {
    const errs = dayProblems(dow, db.plans[idx].days[dow].filter((_, j) => j !== i));
    if (errs.length) return toast(`⚠️ Não dá: ${errs[0]}`);
    if (!confirm('Apagar este exercício do plano?')) return;
    db.plans[idx].days[dow].splice(i, 1); clearDrafts(dow); save(); render();
  }
  if (a === 'move-ex') {
    const list = db.plans[idx].days[dow], j = i + Number(el.dataset.dir);
    if (j < 0 || j >= list.length) return;
    const trial = [...list]; [trial[i], trial[j]] = [trial[j], trial[i]];
    const errs = dayProblems(dow, trial);
    if (errs.length) return toast(`⚠️ Não dá: ${errs[0]}`);
    [list[i], list[j]] = [list[j], list[i]]; clearDrafts(dow); save(); render();
  }
  if (a === 'export') exportBackup();
  if (a === 'import') $('#ficheiro-import').click();
});

main.addEventListener('input', (ev) => {
  const inp = ev.target;
  if (inp.dataset.note !== undefined) { db.notes[inp.dataset.note] = inp.value; save(); return; }
  if (inp.dataset.cardio) { getDraft(todayIso(), ui.dow).cardio.min = inp.value.trim(); save(); return; }
  if (inp.dataset.homeV !== undefined) {
    const row = inp.closest('.home-set');
    homeState(row.dataset.iso, ui.dow, row.dataset.home).sets[Number(row.dataset.j)].v = inp.value.trim();
    save(); return;
  }
  if (inp.dataset.caliV !== undefined) {
    const row = inp.closest('.cali-set'), ctx = row.dataset.ctx, iso2 = row.dataset.iso;
    const st = caliState(caliHolder(ctx, iso2), row.dataset.cali);
    st.sets[Number(row.dataset.j)].v = inp.value.trim();
    if (ctx === 'home') caliSaveHome(iso2);
    save(); return;
  }
  if (!inp.dataset.field) return;
  const row = inp.closest('.set');
  const entry = getDraft(todayIso(), ui.dow).entries.find((e) => e.slotId === row.dataset.slot);
  const slot = daySlots(ui.dow).find((s) => s.id === row.dataset.slot);
  if (row.dataset.drop !== undefined) { // linha de drop
    entry.drops[Number(row.dataset.drop)][inp.dataset.field] = inp.value.trim();
    if (inp.dataset.field === 'w') refreshDropHints(row.closest('.card'), slot, entry);
    save(); return;
  }
  const j = Number(row.dataset.set);
  entry.sets[j][inp.dataset.field] = inp.value.trim();
  if (inp.dataset.field === 'w') { // copia o peso para as séries seguintes por fazer
    const card = row.closest('.card');
    for (let k = j + 1; k < entry.sets.length; k++) {
      if (entry.sets[k].done) continue;
      entry.sets[k].w = inp.value.trim();
      card.querySelector(`.set[data-set="${k}"] [data-field="w"]`).value = inp.value.trim();
    }
    refreshDropHints(card, slot, entry);
    if (j === 0) refreshRamp(card, slot, entry);
  }
  save();
});

main.addEventListener('change', (ev) => {
  const el = ev.target;
  if (el.dataset.action === 'prog-exercise') { ui.progExercise = el.value; render(); return; }
  if (el.dataset.machine !== undefined) {
    setMachine(el.dataset.machine, el.value);
    render(); toast(el.value === 'pino' ? 'Máquina de pino' : 'Máquina de discos');
    return;
  }
  if (el.dataset.minw !== undefined) {
    const v = num(el.value);
    if (v === null || v < 0 || v > 50) { el.value = kgStr(minWeight(el.dataset.minw)); return toast('Escreve o peso mínimo em kg'); }
    db.minW = { ...(db.minW || {}), [el.dataset.minw]: v };
    save(); render(); toast(`Peso mínimo: ${fmtKg(v)} kg`);
    return;
  }

  if (el.dataset.daytype) { changeDayType(el.dataset.daytype, Number(el.value)); return; }

  if (el.dataset.setting) {
    const k = el.dataset.setting;
    if (k === 'startDate') { if (el.value) {
      db.settings.startDate = isoDate(mondayOf(parseDate(el.value)));
      for (const i of Object.keys(db.planStarts || {})) if (db.planStarts[i] <= db.settings.startDate) delete db.planStarts[i];
    } db.drafts = {}; }
    else if (k === 'sound') db.settings.sound = el.checked;
    else if (k === 'ankles') db.settings.ankles = el.value.trim() === '' ? null : parseAnkles(el.value);
    else if (k.startsWith('rest.')) db.settings.rest[k.slice(5)] = Math.max(10, parseInt(el.value, 10) || 60);
    else db.settings[k] = num(el.value) ?? db.settings[k];
    save(); render(); toast('Definições guardadas');
    return;
  }

  if (el.dataset.edit) {
    const idx = planIndex(), dow = Number(el.dataset.dow), i = Number(el.dataset.i), k = el.dataset.edit;
    const slot = db.plans[idx].days[dow][i];
    if (k === 'name' || k === 'role') {
      if (k === 'name' && BANNED.test(el.value)) { el.value = slot.name; return toast('Esse exercício não é permitido'); }
      const trial = sortDay(db.plans[idx].days[dow].map((s, j) => (j === i ? { ...s, [k]: el.value } : s))); // a ordem refaz-se sozinha
      const errs = dayProblems(dow, trial);
      const otherDay = k === 'name' && [1, 2, 3, 4, 5].find((d) => d !== dow && (db.plans[idx].days[d] || []).some((s) => s.name === el.value));
      if (otherDay) errs.unshift(`${el.value} já está em ${DIAS[otherDay]}`);
      if (errs.length) { el.value = slot[k]; return toast(`⚠️ Não dá: ${errs[0]}`); }
      slot[k] = el.value;
    }
    else if (k === 'drop') slot.drop = el.checked && dropIsLast(db.plans[idx].days[dow], slot);
    else if (k === 'sets') {
      const v = Math.max(1, parseInt(el.value, 10) || 1);
      const errs = dayProblems(dow, db.plans[idx].days[dow].map((s, j) => (j === i ? { ...s, sets: v } : s)));
      if (errs.length) { el.value = slot.sets; return toast(`⚠️ Não dá: ${errs[0]}`); }
      slot.sets = v;
    }
    else slot[k] = Math.max(1, parseInt(el.value, 10) || 1);
    if (slot.drop && !(canDropset(slot.name, slot.role, true) && dropDayOk(slot.name, dow))) slot.drop = false; // nunca em barra/força
    if (!slot.drop) delete slot.drop;
    if (slot.repMin > slot.repMax) [slot.repMin, slot.repMax] = [slot.repMax, slot.repMin];
    if (k === 'name' || k === 'role') { // nova ordem (empurrar ↔ puxar) e dropset só no último do músculo
      db.plans[idx].days[dow] = sortDay(db.plans[idx].days[dow]);
      fixDrops(db.plans[idx], db.plans[idx - 1], [dow]);
      if (k === 'name' && isCalves(el.value)) addCalfDrop(db.plans[idx], dow);
    }
    for (const key of Object.keys(db.drafts)) if (db.drafts[key].dow === dow) delete db.drafts[key];
    save();
    if (k === 'name' || k === 'role') {
      render(); restoreOpenEditor(dow, db.plans[idx].days[dow].indexOf(slot)); toast('Guardado');
      return;
    }
    el.closest('details').querySelector('summary').innerHTML =
      `<span class="role ${ROLES[slot.role].cls}">${ROLES[slot.role].label[0]}</span><span class="nm">${esc(slot.name)}</span>${slot.drop ? '<span class="tag tag-drop">↘</span>' : ''}<span class="tag">${slot.sets}×${slot.repMin}–${slot.repMax}</span>`;
    toast('Guardado');
  }
});

// Depois de redesenhar o separador Plano, volta a abrir o exercício que estava a ser editado
function restoreOpenEditor(dow, i) {
  const sel = document.querySelector(`details.ex-edit [data-edit="name"][data-dow="${dow}"][data-i="${i}"]`);
  if (sel) { const d = sel.closest('details'); d.open = true; d.scrollIntoView({ block: 'center' }); }
}

// ---------------------------------------------------------------------
// Backup
// ---------------------------------------------------------------------
async function exportBackup() {
  const name = `treino-backup-${todayIso()}.json`;
  const file = new File([JSON.stringify(db, null, 2)], name, { type: 'application/json' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: 'Backup do treino' }); return; }
    catch (e) { if (e.name === 'AbortError') return; }
  }
  const url = URL.createObjectURL(file);
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  toast('Backup exportado');
}
// Substitui os dados pelos do backup. Se alguma coisa falhar, ficam os que cá estavam.
function importData(data) {
  const before = db;
  const reset = () => { weeksCache = { key: '', set: new Set(), cal: null }; offLongCache = { key: null, set: new Set() }; };
  try {
    db = upgradeData(data); reset(); stopTimer();
    Object.assign(ui, { progExercise: null, badPick: null, histOpen: null, offRange: false });
    selectToday();
    autoFinishOldDrafts();
    render(); save();
    return true;
  } catch (e) {
    console.warn('Importação falhou', e);
    db = before; reset(); save(); render();
    return false;
  }
}
$('#ficheiro-import').addEventListener('change', async (ev) => {
  const f = ev.target.files[0]; ev.target.value = '';
  if (!f) return;
  try {
    const data = JSON.parse(await f.text());
    if (!Array.isArray(data.sessions)) throw new Error('formato');
    if (!confirm(`Importar backup com ${data.sessions.length} treinos? Os dados atuais serão substituídos.`)) return;
    if (!importData(data)) throw new Error('dados');
    toast('Backup importado ✅');
  } catch (e) { toast('Ficheiro inválido'); }
});

// ---------------------------------------------------------------------
// Arranque
// ---------------------------------------------------------------------
autoFinishOldDrafts();
selectToday();
render();
if (db.migratedFromV1 === todayIso() && !sessionStorage.getItem('migr')) {
  sessionStorage.setItem('migr', '1');
  toast(`Dados antigos migrados: ${db.sessions.length} ${db.sessions.length === 1 ? 'treino' : 'treinos'} ✅`);
}

let lastDay = todayIso();
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  if (timer.iv) tickTimer();
  if (todayIso() !== lastDay) { lastDay = todayIso(); selectToday(); autoFinishOldDrafts(); render(); }
});
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
if ('serviceWorker' in navigator) {
  // Quando uma versão nova do service worker assume o controlo, recarrega uma vez
  // para correr logo o código novo (antes ficava a versão antiga até à abertura seguinte).
  const hadController = !!navigator.serviceWorker.controller;
  let reloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController || reloaded) return;
    reloaded = true; location.reload();
  });
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' })
    .then((reg) => reg.update()).catch((e) => console.warn('SW falhou', e)));
}
