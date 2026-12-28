// Teste das regras do gerador de planos.
// Corre com:  node tests/regras-plano.test.js
// (precisa do Playwright; abre a app com file:// num Chromium sem janela)
//
// 1. Gera 200 planos e confirma, com um verificador INDEPENDENTE do da app,
//    que nenhum viola as regras dos compostos pesados, do equilíbrio de Push/
//    Pull/Upper (estrutura do Upper), das 15–18 séries, das séries por
//    exercício (≥3; 2 só em volume no fim), do ângulo do peito, dos braços
//    completos (parciais só como 2.º; tríceps acima da cabeça + pushdown na
//    semana), de não repetir exercícios na semana, nem tem excluídos.
//    Calistenia antes do treino (L-sit ter/sex, dips na barra qua a seguir ao press, pull-ups
//    explosivos qui) conta no volume e no mínimo de séries do dia; tira o
//    core da terça e da sexta (o L-sit, no fim do treino, substitui-o), o pushdown da quarta, o 2.º bíceps da quinta e a adução da sexta.
//    Dropsets pelo músculo principal do dia, nunca em variantes nem compostos pesados.
// 2. Simula dados antigos (formato v2, plano com agachamento + peso morto na
//    terça) e confirma que o plano atual é refeito ao abrir e que o histórico
//    e os pesos ficam iguais.
const path = require('path');
const { chromium } = require('playwright');

const N = 200;
const APP = 'file://' + path.resolve(__dirname, '..', 'index.html');

// Verificador independente: corre dentro da página, só usa LIBRARY.
function checkPlans(n) {
  const L = Object.fromEntries(LIBRARY.map((e) => [e.name, e]));
  // Excluídos: elevações de glúteos, walking lunges, dobradiça com carga (dor na lombar), leg press
  const EXCLUDED = /thrust|bridge|hip raise|glute kickback|cable kickback|walking lunge|deadlift|\brdl\b|stiff|good morning|leg press|standing (military|dumbbell|shoulder|barbell) press|push press|military press/i;
  // Variações do mesmo movimento (verificador próprio do teste)
  const FAM = [[/leg extension/i, 'ext'], [/lying leg curl/i, 'curl-d'], [/seated leg curl/i, 'curl-s'], [/standing leg curl/i, 'curl-p'],
    [/straight-arm/i, 'sa'], [/pulldown/i, 'pd'], [/pushdown/i, 'push'], [/overhead.*triceps|triceps.*overhead/i, 'oh'], [/hammer/i, 'ham'],
    [/preacher/i, 'pre'], [/lateral raise/i, 'lat'], [/rear delt|reverse.*fly|face pull/i, 'rear'], [/fly|crossover|pec deck/i, 'fly'], [/calf/i, 'calf'], [/squat/i, 'sq'], [/crunch/i, 'cr']];
  const fam = (n) => (FAM.find(([re]) => re.test(n)) || [])[1];
  const SQUAT = new Set(LIBRARY.filter((e) => e.type === 'Composto' && (e.groups.includes('squat_heavy') || e.groups.includes('quad_hyp'))).map((e) => e.name));
  const HINGE = new Set(LIBRARY.filter((e) => e.groups.includes('hinge')).map((e) => e.name));
  const legHeavy = (s) => (SQUAT.has(s.name) || HINGE.has(s.name)) && !['Peso corporal', 'Polia'].includes(L[s.name].equip);
  const trunkPattern = (e) => (e.groups.some((g) => g === 'press_heavy' || g === 'chest_hyp') ? 'supino'
    : e.groups.includes('shoulder_press') ? 'press ombros'
    : e.groups.some((g) => g === 'row_heavy' || g === 'row') ? 'remada'
    : e.groups.some((g) => g === 'vpull_heavy' || g === 'vpull') ? 'puxada' : null);
  const trunkHeavy = (s) => { const e = L[s.name]; return e.type === 'Composto' && trunkPattern(e) && s.role === 'forca'; }; // remada com barra de hipertrofia não é pesada

  const pressCompOf = (s) => L[s.name].type === 'Composto' && trunkPattern(L[s.name]);
  const fails = [];
  const coreSeen = {}, weekAngles = {}, pushShape = {};
  let monShoulder = 0;
  const mains = { 2: {}, 5: {} };
  let sample = null, sampleVol = null;
  const volStats = {};
  const upperRows = {}, pullRows = {};
  const dropStats = { 1: {}, 2: {}, 3: {}, 4: {}, 5: {} };
  let dropMachine = 0, dropTotal = 0;
  const angles = { 'inclinado→plano': 0, 'plano→inclinado': 0 };
  for (let k = 0; k < n; k++) {
    const plan = generatePlan(1 + (k % 3));
    // Peito na semana: principal de segunda e de quarta com ângulos diferentes
    const chestMain = (d) => plan.days[d].find((s) => L[s.name].type === 'Composto' && L[s.name].muscles[0] === 'chest');
    const ang = (s) => (/incline|low-to-high/i.test(s.name) ? 'inclinado' : 'plano');
    { const m = chestMain(1), w = chestMain(3);
      if (m && w) { weekAngles[`${ang(m)}→${ang(w)}`] = (weekAngles[`${ang(m)}→${ang(w)}`] || 0) + 1; if (ang(m) === ang(w)) fails.push(`plano ${k + 1}: peito ${m.name} (seg) e ${w.name} (qua) com o mesmo ângulo`); }
      else fails.push(`plano ${k + 1}: falta press de peito na segunda ou na quarta`); }
    // Press de ombros: só sentado com encosto
    for (const d of [1, 3]) for (const s of plan.days[d]) if (L[s.name].groups.includes('shoulder_press') && !/seated|arnold|smith overhead|lever shoulder|cable shoulder/i.test(s.name)) fails.push(`plano ${k + 1}: press de ombros não sentado (${s.name})`); // vários índices: varia o "plano anterior"
    if (!sample) sample = Object.fromEntries([1, 2, 3, 4, 5].map((d) => [d, plan.days[d].map((s) => `${s.name} ${s.sets}×`)]));
    // Volume semanal: 10–20 séries por grupo; secundários dos compostos = meia série
    const GROUPS = { Peito: ['chest'], Costas: ['lats', 'upperback', 'traps'], Ombros: ['shoulders', 'rear'], Bíceps: ['biceps'], Tríceps: ['triceps'],
      Quadríceps: ['quads'], Posteriores: ['hamstrings'], Glúteos: ['glutes', 'abductors'], Gémeos: ['calves'], Core: ['abs', 'obliques', 'lowerback'] };
    const vol = Object.fromEntries(Object.keys(GROUPS).map((g) => [g, 0]));
    for (const d of [1, 2, 3, 4, 5]) for (const s of plan.days[d]) {
      const e = L[s.name];
      for (const [g, ms] of Object.entries(GROUPS)) {
        if (e.muscles.some((m) => ms.includes(m))) vol[g] += s.sets;
        else if (e.type === 'Composto' && e.sec.some((m) => ms.includes(m))) vol[g] += s.sets / 2;
      }
    }
    // Calistenia (3 séries cada, verificador próprio): L-sit = core + ½ tríceps (ter, sex),
    // dips na barra = peito + tríceps + ½ ombros (qua), pull-ups explosivos = costas + bíceps (qui)
    for (const [g, c] of Object.entries({ Core: 6, Tríceps: 3 + 3, Peito: 3, Ombros: 1.5, Costas: 3, Bíceps: 3 })) vol[g] += c;
    for (const [g, n] of Object.entries(vol)) {
      volStats[g] ||= { min: 99, max: 0 }; volStats[g].min = Math.min(volStats[g].min, n); volStats[g].max = Math.max(volStats[g].max, n);
      const min = g === 'Glúteos' ? 0 : g === 'Gémeos' || g === 'Core' ? 6 : 10; // gémeos e core só nas pernas: 6; glúteos sem mínimo direto
      if (n < min || n > 20) fails.push(`plano ${k + 1}: ${g} com ${n} séries por semana`);
    }
    if (!sampleVol) sampleVol = vol;
    // Mesmo exercício em 2 dias da mesma semana
    const all = [1, 2, 3, 4, 5].flatMap((d) => plan.days[d].map((s) => s.name));
    const dup = all.filter((x, i) => all.indexOf(x) !== i);
    if (dup.length) fails.push(`plano ${k + 1}: repetido na semana → ${[...new Set(dup)].join(', ')}`);
    // Tríceps na semana: ≥1 acima da cabeça (cabeça longa) + ≥1 de empurrar para baixo/básico
    if (!all.some((x) => /overhead.*triceps|triceps.*overhead/i.test(x))) fails.push(`plano ${k + 1}: sem tríceps acima da cabeça na semana`);
    // (os dips na barra da calistenia de quarta fazem de tríceps de empurrar/básico)
    for (const dow of [1, 2, 3, 4, 5]) {
      const day = plan.days[dow], names = day.map((s) => s.name);
      const bad = (msg) => fails.push(`plano ${k + 1}, ${DIAS[dow]}: ${msg} → ${names.join(' | ')}`);
      if (names.some((x) => EXCLUDED.test(x))) bad('exercício excluído');
      if (names.some((x) => !L[x])) bad('exercício fora da biblioteca');
      const sq = day.filter((s) => SQUAT.has(s.name)), hi = day.filter((s) => HINGE.has(s.name));
      const lh = day.filter(legHeavy);
      if (lh.length > 1) bad('mais de 1 composto pesado de pernas');
      if (sq.filter(legHeavy).length > 1) bad('2 variações de agachamento');
      if (hi.filter(legHeavy).length > 1) bad('2 variações de peso morto');
      if (sq.length && hi.length) bad('agachamento e peso morto no mesmo dia');
      // O core da terça e da sexta é o L-sit, no fim do treino: nunca os dois
      if ((dow === 2 || dow === 5) && day.some((s) => L[s.name].groups.includes('core_stab'))) bad('core de estabilidade num dia de L-sit (o core é o L-sit)');
      if (dow === 5 && day.some((s) => ['abductors', 'adductors'].includes(L[s.name].muscles[0]))) bad('sexta com abdução/adução (saiu para a calistenia)');
      // Core: sem prancha normal nem variantes avançadas logo de início; por tempo 15–40 s, por reps 8–12
      for (const c of day.filter((s) => L[s.name].groups.includes('core_stab'))) {
        coreSeen[c.name] = (coreSeen[c.name] || 0) + 1;
        if (c.name === 'Prancha' || L[c.name].advanced) bad(`core fácil/avançado: ${c.name}`);
        const want = L[c.name].hold ? '15-40' : '8-12';
        if (`${c.repMin}-${c.repMax}` !== want) bad(`${c.name} com ${c.repMin}–${c.repMax} (devia ${want})`);
      }
      // Sem isolamentos de glúteos; abdução/adução: no máximo 1 por dia, 2–3 séries, sem dropset
      if (day.some((s) => L[s.name].muscles[0] === 'glutes' && L[s.name].type === 'Isolamento')) bad('isolamento de glúteos');
      const hip = day.filter((s) => ['abductors', 'adductors'].includes(L[s.name].muscles[0]));
      if (hip.length > 1) bad('abdução e adução no mesmo dia');
      if (hip.some((s) => s.sets < 2 || s.sets > 3)) bad('abdução/adução fora de 2–3 séries');
      if (hip.some((s) => s.drop)) bad('abdução/adução com dropset');
      if (dow === 2) {
        if (!/^Lever (Lying|Seated) Leg Curl$/.test(names[0]) || day[0].role !== 'forca' || day[0].sets !== 4) bad('principal de terça não é leg curl pesado deitado/sentado com 4 séries');
        const curls = names.filter((x) => /leg curl/i.test(x));
        const kind = (x) => (/lying/i.test(x) ? 'd' : /seated/i.test(x) ? 's' : 'p');
        if (curls.length !== 2 || kind(curls[0]) === kind(curls[1])) bad('terça sem 2.º leg curl de outro tipo');
        if (!day.some((s) => /leg extension/i.test(s.name) && s.sets === 3)) bad('terça sem leg extension de 3 séries');
        if (!names.includes('45° Hyperextension')) bad('terça sem 45° hyperextension');
        if (sq.some((s) => !L[s.name].light)) bad('agachamento pesado na terça');
        if (sq.length) bad('composto leve de quadríceps sem faltar volume');
        if (names.some((x) => /hyperextension/i.test(x) && L[x].equip !== 'Peso corporal')) bad('hiperextensão com carga');
        if (!day.some((s) => L[s.name].muscles[0] === 'quads' && L[s.name].equip === 'Máquina' && L[s.name].type === 'Isolamento')) bad('terça sem quadríceps leve em máquina');
        mains[2][names[0]] = (mains[2][names[0]] || 0) + 1;
      }
      // Gémeos e core só nos dias de pernas
      if (![2, 5].includes(dow) && day.some((s) => ['calves', 'abs', 'obliques'].includes(L[s.name].muscles[0]))) bad('gémeos/core fora dos dias de pernas');
      // Nunca 2 variações do mesmo movimento no mesmo dia
      const fs = names.map(fam).filter(Boolean);
      if (new Set(fs).size !== fs.length) bad('2 variações do mesmo movimento');
      // Dropsets: só máquina/polia/halteres, nunca força nem barra/Smith, peso −25% acima do mínimo
      for (const s of day.filter((x) => x.drop)) {
        const e = L[s.name];
        // força só em leg curl de máquina (isolamento) ou puxada na polia; nunca barra/Smith
        if (!['Máquina', 'Polia', 'Halteres'].includes(e.equip) || (s.role === 'forca' && !(e.equip !== 'Halteres' && (e.type === 'Isolamento' || /pulldown|High Row/i.test(s.name))))) bad(`dropset proibido em ${s.name}`);
      }
      if (dow === 5 && names.some((x) => /leg press/i.test(x))) bad('leg press na sexta');
      if (dow === 5) { if (!SQUAT.has(names[0])) bad('principal de sexta não é agachamento'); if (hi.length) bad('peso morto na sexta'); mains[5][names[0]] = (mains[5][names[0]] || 0) + 1; }
      // Ordem (2026-12-21): empurrar e puxar alternam; dentro de cada lado compostos pesados →
      // compostos → isolamentos grandes → pequenos; gémeos/lombar/core no fim
      const rank = (s) => { const e = L[s.name], m = e.muscles[0];
        if (m === 'abs' || m === 'obliques') return 5;
        if (legHeavy(s) || trunkHeavy(s)) return 0;
        if (m === 'lowerback') return 4;
        if (e.type === 'Composto' && (SQUAT.has(s.name) || HINGE.has(s.name) || trunkPattern(e))) return 1;
        return ['chest', 'lats', 'upperback', 'quads', 'hamstrings', 'glutes'].includes(m) ? 2 : 3; };
      const SIDE = { chest: 'E', shoulders: 'E', triceps: 'E', quads: 'E', lats: 'P', upperback: 'P', rear: 'P', biceps: 'P', traps: 'P', forearms: 'P', hamstrings: 'P' };
      const sideS = (s) => SIDE[L[s.name].muscles[0]] || '-';
      for (const sd of ['E', 'P']) {
        const ranks = day.filter((s) => sideS(s) === sd).map(rank);
        if (ranks.some((r, j) => j > 0 && r < ranks[j - 1])) bad('ordem errada dentro do empurrar/puxar');
      }
      const sides = day.map(sideS);
      const firstNeutral = sides.indexOf('-');
      if (firstNeutral >= 0 && sides.slice(firstNeutral).some((x) => x !== '-')) bad('gémeos/lombar/core antes de empurrar/puxar');
      // alterna: 2 do mesmo lado seguidos só quando o outro lado já acabou
      sides.forEach((x, j) => { if (j > 0 && x !== '-' && x === sides[j - 1] && sides.slice(j).includes(x === 'E' ? 'P' : 'E')) bad(`empurrar/puxar não alterna (${names[j - 1]} → ${names[j]})`); });
      // compostos de cada músculo antes dos isolamentos desse músculo
      day.forEach((s, j) => { if (L[s.name].type === 'Isolamento' && day.slice(j + 1).some((t) => L[t.name].type === 'Composto' && L[t.name].muscles[0] === L[s.name].muscles[0])) bad(`isolamento antes do composto do mesmo músculo (${s.name})`); });
      // Dropset só no ÚLTIMO exercício desse músculo (nenhum depois o trabalha, nem como secundário)
      day.forEach((s, j) => { if (s.drop) { const m = L[s.name].muscles[0]; const nxt = day.slice(j + 1).find((t) => L[t.name].muscles.includes(m) || (!['hamstrings', 'quads'].includes(m) && (L[t.name].sec || []).includes(m))); if (nxt) bad(`dropset em ${s.name} e depois ${nxt.name} (mesmo músculo)`); } });
      const firstSmall = day.findIndex((s) => ['triceps', 'biceps'].includes(L[s.name].muscles[0]));
      const lastPress = Math.max(...day.map((s, j) => (pressCompOf(s) ? j : -1)));
      if (firstSmall >= 0 && lastPress > firstSmall) bad('tríceps/bíceps antes de um composto');
      // Séries por treino
      const total = day.reduce((t, s) => t + s.sets, 0);
      const cali = { 2: 3, 3: 3, 4: 3, 5: 3 }[dow] || 0; // séries de calistenia antes do treino
      if (day.some((s) => L[s.name].groups.includes('lateral') && s.sets > 3)) bad('ombro lateral com mais de 3 séries');
      if (total + cali < 15 || total + (dow === 3 ? cali : 0) > 18) bad(`${total} + ${cali} séries (fora de 15–18)`);
      // Equilíbrio dos dias de tronco
      const E = (s) => L[s.name];
      const pressComp = day.filter((s) => E(s).type === 'Composto' && (['supino', 'press ombros'].includes(trunkPattern(E(s))) || E(s).muscles[0] === 'triceps'));
      const pullComp = day.filter((s) => E(s).type === 'Composto' && ['remada', 'puxada'].includes(trunkPattern(E(s))));
      const tri = day.filter((s) => E(s).type === 'Isolamento' && E(s).muscles[0] === 'triceps');
      const bic = day.filter((s) => E(s).muscles[0] === 'biceps');
      const TRI_OH = /overhead.*triceps|triceps.*overhead/i, TRI_PD = /pushdown|lying triceps|skull/i;
      const sp = day.filter((s) => E(s).groups.includes('shoulder_press'));
      if (dow === 3) {
        // Push: press de peito de força 4×5–8 → (dips na barra, 3) → fly 4×10–15 → lateral 3×12–20 → tríceps acima da cabeça 3
        const e0 = E(day[0]);
        if (e0.muscles[0] !== 'chest' || e0.type !== 'Composto' || day[0].role !== 'forca' || day[0].sets !== 4 || day[0].repMin !== 5 || day[0].repMax !== 8) bad('Push: 1.º não é press de peito de força 4×5–8');
        if (pressComp.length !== 1) bad('Push: mais de 1 pressão composta');
        if (sp.length) bad('Push com press de ombros');
        const fly = day.filter((s) => E(s).type === 'Isolamento' && E(s).muscles[0] === 'chest');
        if (fly.length !== 1 || fly[0].sets !== 4 || fly[0].repMin !== 10 || fly[0].repMax !== 15) bad('Push: fly de peito não é 4×10–15');
        const lat = day.filter((s) => E(s).groups.includes('lateral'));
        if (lat.length !== 1 || lat[0].sets !== 3 || lat[0].repMin !== 12 || lat[0].repMax !== 20) bad('Push: lateral não é 3×12–20');
        if (tri.length !== 1 || tri[0].sets !== 3 || !TRI_OH.test(tri[0].name)) bad('Push: tríceps não é 1 acima da cabeça de 3 séries');
        if (bic.length) bad('bíceps no Push');
        pushShape[day.length] = (pushShape[day.length] || 0) + 1;
      }
      if (dow === 1 && sp.length) {
        monShoulder++;
        if (sp.length > 1 || /incline/i.test(names[0])) bad('Upper: press de ombros sem press de peito plano');
      }
      if (dow === 4 && bic.length !== 1) bad('Pull: devia ter 1 bíceps (o 2.º saiu para os pull-ups explosivos)');
      // Dropsets: músculo principal do dia, nunca variantes/unilaterais nem compostos pesados
      const MAIN = { 1: ['chest', 'lats', 'upperback', 'biceps', 'triceps'], 2: ['hamstrings'], 3: ['chest', 'triceps', 'shoulders'], 4: ['lats', 'upperback', 'rear', 'biceps'], 5: ['quads'] }[dow];
      const VAR = /hammer|reverse.*curl|kickback|concentration|zottman|reverse-grip|single-|one-arm|one-leg/i;
      const drops = day.filter((s) => s.drop);
      if (!drops.length || drops.length > 2) bad(`${drops.length} dropsets`);
      // Pernas: terça no último leg curl, sexta na leg extension; 2.º dropset nos gémeos (menos no Smith)
      const LEG = { 2: /leg curl/i, 5: /leg extension/i }[dow];
      if (LEG) {
        const lastLeg = day.filter((s) => LEG.test(s.name)).pop();
        const calf = day.find((s) => E(s).muscles.includes('calves') && E(s).equip !== 'Smith');
        if (calf && !calf.drop) bad(`gémeos sem dropset (${calf.name})`);
        if (drops.length !== (calf ? 2 : 1) || !drops.includes(lastLeg)) bad(`dropset de pernas em ${drops.map((s) => s.name).join(', ')} e não em ${lastLeg && lastLeg.name}`);
      }
      for (const s of drops) {
        const e = E(s);
        if (VAR.test(s.name) && s.name !== 'Single-Leg Leg Extension') bad(`dropset numa variante (${s.name})`);
        if (!MAIN.includes(e.muscles[0]) && !(LEG && e.muscles[0] === 'calves')) bad(`dropset fora do músculo principal (${s.name})`);
        if (e.type === 'Composto' && s.role === 'forca' && !/pulldown/i.test(s.name) && !/High Row/.test(s.name)) bad(`dropset em composto pesado (${s.name})`);
        dropStats[dow][s.name] = (dropStats[dow][s.name] || 0) + 1;
        if (e.equip !== 'Halteres') dropMachine++;
        dropTotal++;
      }
      if (dow === 1 || dow === 4) {
        if (tri.length > 2 || (tri.length === 2 && tri.some((s) => s.sets > 2)) || (tri.length === 1 && tri[0].sets > 3)) bad('tríceps a mais');
        if (bic.length > 2) bad('mais de 2 de bíceps');
      }
      if (dow === 4) {
        for (const x of pullComp) if (/row/i.test(x.name)) pullRows[x.name] = (pullRows[x.name] || 0) + 1;
        if (pullComp.length > 2) bad('mais de 2 puxadas/remadas compostas no Pull');
        if (!day.some((s) => E(s).muscles[0] === 'rear')) bad('Pull sem deltoide posterior');
      }
      if (dow === 1) {
        // Upper: pressão de força → puxada VERTICAL de força → remada composta de hipertrofia → 2–3 isolamentos
        if (!pressComp.includes(day[0]) || day[0].role !== 'forca') bad('Upper: 1.º não é pressão de força');
        if (!/pull-?up|chin-?up|pulldown/i.test(names[1]) || day[1].role !== 'forca') bad('Upper: 2.º não é puxada vertical de força');
        // Depois: 1 remada composta de hipertrofia, alternada com o empurrar
        // (ex. press → puxada → fly → remada → tríceps → bíceps)
        const rows = day.slice(2).filter((s) => /row/i.test(s.name) && E(s).type === 'Composto' && s.role === 'hiper');
        if (rows.length !== 1) bad('Upper: sem 1 remada composta de hipertrofia');
        const r3 = rows[0] && E(rows[0]);
        upperRows[r3 ? r3.name : '?'] = (upperRows[r3 ? r3.name : '?'] || 0) + 1;
        if (pressComp.length !== 1 + sp.length || pullComp.length !== 2) bad('Upper: compostos a mais');
        const iso = day.slice(2).filter((s) => s !== rows[0] && !sp.includes(s));
        if (iso.length < 2 || iso.length > 3 || iso.some((s) => E(s).type !== 'Isolamento' || !['chest', 'shoulders', 'biceps', 'triceps'].includes(E(s).muscles[0]))) bad('Upper: não acaba com 2–3 isolamentos de peito/ombro/braços');
        const side = (ms) => day.filter((s) => ms.includes(E(s).muscles[0])).reduce((t, s) => t + s.sets, 0);
        if (Math.abs(side(['chest', 'shoulders', 'triceps']) - side(['lats', 'upperback', 'rear', 'biceps'])) > 3) bad('Upper desequilibrado');
      }
      // Séries: hipertrofia/força ≥3; 2 séries só em volume no fim; no máx. 2 exercícios de 2 séries
      day.forEach((s, j) => {
        if (s.role !== 'volume' && s.sets < 3) bad(`${s.name}: ${s.role} com ${s.sets} séries`);
        if (s.sets < 2) bad(`${s.name}: ${s.sets} série`);
        if (s.sets === 2 && day.slice(j + 1).some((x) => x.role !== 'volume')) bad(`${s.name}: 2 séries antes de um exercício que não é de volume`);
      });
      if (day.filter((s) => s.sets === 2).length > 2) bad('mais de 2 exercícios de 2 séries');
      // Ângulo do peito: pressão principal inclinada → isolamento plano/de cima para baixo, e vice-versa
      const inc = (n) => /incline|low-to-high/i.test(n);
      const mainChest = day.find((s) => E(s).type === 'Composto' && E(s).muscles[0] === 'chest');
      if (mainChest) for (const s of day.filter((x) => E(x).type === 'Isolamento' && E(x).muscles[0] === 'chest')) {
        if (inc(s.name) === inc(mainChest.name)) bad(`peito com o mesmo ângulo (${mainChest.name} + ${s.name})`);
        angles[inc(mainChest.name) ? 'inclinado→plano' : 'plano→inclinado']++;
      }
      // Braços: o 1.º exercício de cada músculo é completo (parciais só como 2.º)
      const PARTIAL = /reverse-grip.*pushdown|kickback|hammer|reverse.*curl|concentration|zottman/i;
      for (const m of ['biceps', 'triceps']) {
        const arm = day.filter((s) => E(s).muscles[0] === m && E(s).type === 'Isolamento');
        if (arm.length && PARTIAL.test(arm[0].name)) bad(`${m}: ${arm[0].name} (parcial) como 1.º/único exercício`);
        if (m === 'biceps' && arm.length && !/curl/i.test(arm[0].name)) bad('bíceps principal não é um curl');
      }
      const th = day.filter(trunkHeavy);
      if (th.length > 2) bad('mais de 2 compostos pesados de tronco');
      const pats = th.map((s) => trunkPattern(L[s.name]));
      if (new Set(pats).size !== pats.length) bad('mesmo movimento pesado repetido');
    }
  }
  const libExcluded = LIBRARY.filter((e) => EXCLUDED.test(e.name)).map((e) => e.name);
  // Dropset impossível: −25% abaixo do peso mínimo → não sugere
  db.exercises['Cable Curl'] = { next: 5 };       // 5 kg −25% = 3,75 → 2,5 (ainda ≥ 2,5): possível
  db.exercises['Cable Lateral Raise'] = { next: 2.5 }; // 2,5 −25% → abaixo de 2,5: impossível
  db.exercises['Lateral Raise'] = { next: 5 };     // halteres de 5 kg → drop com os de 2,5 kg (o mais leve): possível
  db.minW = { 'Cable Curl': 5 };                    // mínimo editado para 5 kg → impossível
  const dropMin = { cableCurl: canDropset('Cable Curl', 'volume'), cableLat: canDropset('Cable Lateral Raise', 'volume'), lat: canDropset('Lateral Raise', 'volume'),
    barbell: canDropset('Barbell Curl', 'volume'), forca: canDropset('Lever Lying Leg Curl', 'forca'), squat: canDropset('Hack Squat', 'forca'),
    hammer: canDropset('Cable Rope Hammer Curl', 'volume'), oneArm: canDropset('One-Arm Cable Triceps Extension', 'volume'), pulldown: canDropset('Cable Wide-Grip Lat Pulldown', 'forca') };
  db.minW = {}; db.exercises = {};
  // Terça com composto leve (só quando falta volume de quadríceps)
  const qd = generateDay(2, new Set(), new Set(), new Set(), new Set(), TUE_QUAD_LIGHT);
  const fri = generateDay(5, new Set(qd.map((s) => s.name)), new Set(), new Set());
  const quadLight = { names: qd.map((s) => s.name), light: qd.filter((s) => LIB[s.name].light).map((s) => s.name), problems: dayProblems(2, qd),
    notFriday: !fri.some((s) => qd.some((q) => q.name === s.name)), sets: qd.reduce((t, s) => t + s.sets, 0),
    trigger: needsQuadLight({ days: { 2: [], 5: [{ name: 'Lever Leg Extension', sets: 3 }] } }),
    noTrigger: !needsQuadLight({ days: { 2: [{ name: 'Single-Leg Leg Extension', sets: 3 }], 5: [{ name: 'Full Squat', sets: 4 }, { name: 'Lever Leg Extension', sets: 3 }] } }) };
  return { dropStats, dropMachine, dropTotal, fails, coreSeen, weekAngles, pushShape, monShoulder, mains, libExcluded, sample, sampleVol, volStats, dropMin, angles, upperRows, pullRows, quadLight };
}

(async () => {
  const browser = await chromium.launch();
  let ok = true;
  try {
    // --- 1. 200 planos ---
    const page = await browser.newPage();
    const errors = []; page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(APP);
    const r = await page.evaluate(checkPlans, N);
    console.log(`Planos gerados: ${N}`);
    console.log(`Violações: ${r.fails.length}`);
    r.fails.slice(0, 20).forEach((f) => console.log('  ✗ ' + f));
    console.log(`Exercícios excluídos ainda na biblioteca: ${r.libExcluded.length ? r.libExcluded.join(', ') : 'nenhum'}`);
    console.log('Principal de terça (leg curl pesado):', JSON.stringify(r.mains[2]));
    const ql = r.quadLight;
    const qlOk = ql.light.length === 1 && /Bulgarian|Goblet/.test(ql.light[0]) && !ql.problems.length && ql.notFriday && ql.sets + 3 >= 15 && ql.sets <= 18 && ql.trigger && ql.noTrigger;
    console.log(`Terça com composto leve (só se faltar quadríceps): ${ql.names.join(' | ')} → ${qlOk ? 'certo' : 'ERRADO ' + JSON.stringify(ql)}`);
    if (!qlOk) ok = false;
    const dm = r.dropMin;
    const dmOk = !dm.cableCurl && !dm.cableLat && dm.lat && !dm.barbell && dm.forca && !dm.squat && !dm.hammer && !dm.oneArm && dm.pulldown;
    console.log(`Dropset possível? polia 2,5 kg: ${dm.cableLat ? 'sim' : 'não'} · polia 5 kg com mínimo 5 kg: ${dm.cableCurl ? 'sim' : 'não'} · halteres 5 kg: ${dm.lat ? 'sim' : 'não'} · barra: ${dm.barbell ? 'sim' : 'não'} · leg curl pesado: ${dm.forca ? 'sim' : 'não'} · lat pulldown: ${dm.pulldown ? 'sim' : 'não'} · hack squat: ${dm.squat ? 'sim' : 'não'} · hammer: ${dm.hammer ? 'sim' : 'não'} · unilateral: ${dm.oneArm ? 'sim' : 'não'} → ${dmOk ? 'certo' : 'ERRADO'}`);
    if (!dmOk) ok = false;
    console.log(`Dropsets em máquina/polia: ${r.dropMachine}/${r.dropTotal}`);
    if (r.dropMachine / r.dropTotal < 0.8) { ok = false; console.log('  ✗ poucos dropsets em máquina/polia'); }
    for (const d of [2, 3, 4, 5]) console.log(`  ${['', '', 'Ter', 'Qua', 'Qui', 'Sex'][d]}: ${Object.entries(r.dropStats[d]).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([n, c]) => `${n} ${c}`).join(' · ')}`);
    console.log('Peito na semana (segunda→quarta):', JSON.stringify(r.weekAngles));
    console.log(`Push com 4 exercícios (+ dips): ${r.pushShape[4] || 0}/${N} · segunda com press de ombros (peito plano): ${r.monShoulder}`);
    if (!r.monShoulder) { ok = false; console.log('  ✗ o press de ombros nunca aparece na segunda'); }
    console.log('Core nos dias de pernas:', JSON.stringify(r.coreSeen));
    console.log('Principal de sexta (agachamento):', JSON.stringify(r.mains[5]));
    const barRows = (o) => Object.entries(o).filter(([n]) => /barbell|t-bar|pendlay|yates/i.test(n)).reduce((t, [, c]) => t + c, 0);
    console.log(`Remadas com barra/T-bar: Upper ${barRows(r.upperRows)}× · Pull ${barRows(r.pullRows)}× em ${N} planos`);
    if (!barRows(r.upperRows) || !barRows(r.pullRows)) { console.log('  ✗ remadas com barra não aparecem na segunda/quinta'); ok = false; }
    console.log('Ângulo do peito (pressão principal → isolamento):', JSON.stringify(r.angles));
    console.log('\nSéries por semana (mín.–máx. nos 200 planos; alvo 10–20, gémeos e core 6–20):');
    console.log('  ' + Object.entries(r.volStats).map(([g, x]) => `${g} ${x.min}–${x.max}`).join(' · '));
    console.log('\nExemplo de plano gerado:');
    for (const d of [1, 2, 3, 4, 5]) console.log(`  ${['', 'Seg Upper', 'Ter Lower', 'Qua Push', 'Qui Pull', 'Sex Legs'][d]}: ${r.sample[d].join(' | ')}`);
    if (r.fails.length || r.libExcluded.length || errors.length) ok = false;

    // --- 2. Dados antigos → plano atual refeito, histórico intacto ---
    const old = await page.evaluate(() => {
      const d = freshDb();
      d.settings.startDate = d.pauseFrom = '2026-12-14';
      d.version = 2;
      const S = (name, role = 'hiper') => ({ id: uid(), name, role, sets: 3, repMin: 8, repMax: 12 });
      d.plans[0] = { n: 1, start: d.settings.startDate, createdAt: d.settings.startDate, dropsets: true, rules: 2, days: {
        1: [S('Bench Press', 'forca'), S('Barbell Row', 'forca'), S('Standing Military Press')],
        2: [S('Smith Machine Squat', 'forca'), S('Smith Stiff-Legged Deadlift', 'forca'), S('Barbell Walking Lunge')],
        3: [S('Bench Press', 'forca'), S('Smith Bench Press')],
        4: [S('Pull-up', 'forca'), S('Cable Seated Row')],
        5: [S('Narrow Stance Hack Squat', 'forca'), S('Lever Leg Press'), S('Romanian Deadlift')],
      } };
      d.sessions = [{ id: 'h1', date: d.settings.startDate, dow: 2, dayName: 'Lower', plan: 1, entries: [{ exercise: 'Smith Machine Squat', sets: [{ w: 60, r: 8 }] }], changes: [], prs: [] }];
      d.exercises = { 'Smith Machine Squat': { next: 62.5 }, 'Romanian Deadlift': { next: 80 } };
      return JSON.stringify(d);
    });
    const ctx = await browser.newContext();
    const p2 = await ctx.newPage();
    await p2.clock.setFixedTime(new Date('2026-12-16T10:00:00')); // quarta: ao fim de semana o plano só é aberto (e refeito) quando se escolhe um treino
    p2.on('pageerror', (e) => errors.push(e.message));
    await p2.addInitScript((v) => { if (!sessionStorage.getItem('seed')) { localStorage.setItem('planoTreino.v2', v); sessionStorage.setItem('seed', '1'); } }, old);
    await p2.goto(APP);
    const m = await p2.evaluate(() => {
      const stored = JSON.parse(localStorage.getItem('planoTreino.v2'));
      const p = stored.plans[0];
      return { version: stored.version, rules: p.rules, problems: planProblems(p), tue: p.days[2].map((s) => s.name), fri: p.days[5].map((s) => s.name),
        sessions: stored.sessions.length, weights: stored.exercises };
    });
    const migOk = m.version >= 3 && m.rules >= 8 && !Object.keys(m.problems).length && m.sessions === 1
      && m.weights['Smith Machine Squat'].next === 62.5 && m.weights['Romanian Deadlift'].next === 80;
    console.log(`\nDados antigos (v2) → abertos: formato v${m.version}, regras v${m.rules}, problemas: ${Object.keys(m.problems).length}`);
    console.log('  Terça nova:', m.tue.join(' | '));
    console.log('  Sexta nova:', m.fri.join(' | '));
    console.log(`  Histórico: ${m.sessions} treino(s); pesos: ${JSON.stringify(m.weights)}`);
    if (!migOk) ok = false;

    // --- 3. «Trocar exercício» e «Dói-me» ---
    const t = await p2.evaluate(() => {
      const idx = planIndex(), plan = db.plans[idx];
      // Trocar: isolamento de peito do Push
      const i = plan.days[3].findIndex((s) => LIB[s.name].groups.includes('chest_iso'));
      const before = { ...plan.days[3][i] };
      const ex = replaceSlot(idx, 3, i);
      const after = plan.days[3].find((s) => s.id === before.id);
      const swap = { from: before.name, to: after.name, sameMuscle: LIB[after.name].muscles[0] === LIB[before.name].muscles[0],
        sameReps: after.sets === before.sets && after.repMin === before.repMin && after.repMax === before.repMax, valid: planIsValid(plan) && !!ex };
      // Dói-me: supino com barra como principal do Push
      const PAIN = 'Bench Press';
      for (const d of [1, 3]) if (plan.days[d][0].name === PAIN) plan.days[d][0].name = 'Lever Chest Press';
      plan.days[3][0].name = PAIN;
      const r = excludeExercise(PAIN, 'dor');
      const main = plan.days[3][0].name;
      const counts = {};
      for (let k = 0; k < 50; k++) { const p = generatePlan(idx + 1); for (const d of [1, 3]) { const m = p.days[d][0].name; counts[m] = (counts[m] || 0) + 1; } }
      const barbellPress = Object.keys(counts).filter((n) => LIB[n].equip === 'Barra');
      // "Sem dropset aqui": desliga e passa para outro exercício do treino
      const dDay = [1, 2, 3, 4, 5].find((d) => plan.days[d].some((s) => s.drop));
      const dName = plan.days[dDay].find((s) => s.drop).name;
      const moved = disableDrop(dName);
      const noDrop = { name: dName, moved: moved[0], off: !plan.days[dDay].find((s) => s.name === dName).drop, stillOne: plan.days[dDay].some((s) => s.drop) || !dropEligible(plan.days[dDay], dDay, true).length, // ou não havia outro possível,
        never: Array.from({ length: 30 }, () => generatePlan(idx + 1)).every((p) => !Object.values(p.days).flat().some((s) => s.name === dName && s.drop)) };
      return { swap, noDrop, pain: { ok: r.ok, main, equip: LIB[main].equip, press: isPressComp(LIB[main]), load: jointLoad(LIB[main]), before: jointLoad(LIB[PAIN]), valid: planIsValid(plan),
        listed: (db.excludedWhy || {})[PAIN], barbellPress, counts } };
    });
    const swapOk = t.swap.sameMuscle && t.swap.sameReps && t.swap.valid && t.swap.from !== t.swap.to;
    console.log(`\nTrocar exercício: ${t.swap.from} → ${t.swap.to} (mesmo músculo e reps: ${t.swap.sameMuscle && t.swap.sameReps ? 'sim' : 'NÃO'}, plano válido: ${t.swap.valid ? 'sim' : 'NÃO'})`);
    const painOk = t.pain.ok && t.pain.press && t.pain.equip !== 'Barra' && t.pain.load < t.pain.before && t.pain.valid && t.pain.listed === 'dor' && !t.pain.barbellPress.length;
    console.log(`Dói-me: Bench Press → ${t.pain.main} (${t.pain.equip}, carga ${t.pain.before} → ${t.pain.load}, plano válido: ${t.pain.valid ? 'sim' : 'NÃO'})`);
    console.log(`  50 planos novos: supinos com barra como principal → ${t.pain.barbellPress.length}`);
    const nd = t.noDrop, ndOk = nd.off && nd.stillOne && nd.never;
    console.log(`Sem dropset aqui: ${nd.name} → dropset passou para ${nd.moved || '(nenhum possível)'}; nunca mais com dropset em 30 planos: ${nd.never ? 'sim' : 'NÃO'}`);
    if (!swapOk || !painOk || !ndOk) ok = false;

    // --- 3b. Plano em curso com o Push antigo (press de ombros + 2 tríceps de 2): é refeito com a
    //         estrutura nova e o histórico e os pesos ficam iguais
    const fx = await p2.evaluate(() => {
      const idx = planIndex(), plan = db.plans[idx];
      const S = (name, role, sets, reps) => ({ id: uid(), name, role, sets, repMin: reps[0], repMax: reps[1] });
      plan.days[3] = [S('Smith Incline Bench Press', 'forca', 4, [5, 8]), S('Dumbbell Seated Shoulder Press', 'hiper', 3, [8, 12]), S('Lever Pec Deck Fly', 'hiper', 3, [10, 15]),
        S('Lateral Raise', 'volume', 3, [12, 15]), S('Triceps Pushdown', 'volume', 2, [12, 15]), S('Overhead Cable Triceps Extension', 'volume', 2, [12, 15])];
      plan.rules = 10; save();
      db.sessions.push({ id: 'smp', date: addDays(todayIso(), -2), dow: 3, dayName: 'Push', plan: idx + 1, entries: [{ exercise: 'Smith Incline Bench Press', sets: [{ w: 50, r: 8 }] }], changes: [], prs: [] });
      db.exercises['Smith Incline Bench Press'] = { next: 52.5 };
      const nSes = db.sessions.length;
      const p = getPlan(idx);
      return { rules: p.rules, wed: p.days[3].map((s) => `${s.name} ${s.sets}×${s.repMin}–${s.repMax}`), valid: planIsValid(p),
        noShoulder: !p.days[3].some((s) => LIB[s.name].groups.includes('shoulder_press')), hist: db.sessions.length === nSes && !!lastPerformance('Smith Incline Bench Press'),
        w: db.exercises['Smith Incline Bench Press'].next };
    });
    const fxOk = fx.rules === 18 && fx.valid && fx.noShoulder && fx.hist && fx.w === 52.5;
    console.log(`\nPlano em curso refeito (regras v${fx.rules}): quarta → ${fx.wed.join(' | ')}`);
    console.log(`  sem press de ombros: ${fx.noShoulder ? 'sim' : 'NÃO'} · plano válido: ${fx.valid ? 'sim' : 'NÃO'} · histórico e pesos iguais: ${fx.hist && fx.w === 52.5 ? 'sim' : 'NÃO'}`);
    if (!fxOk) { ok = false; console.log('  ✗', JSON.stringify(fx)); }

    // --- 4. Core por níveis: segundos sem RIR, variante seguinte ao passar o máximo ---
    const c = await p2.evaluate(() => {
      const idx = planIndex(), plan = db.plans[idx], iso = todayIso();
      const out = {};
      // Desde 2026-12-18 o plano não tem core (o L-sit substitui-o). A progressão do core
      // continua na app: testa-se com uma Prancha RKC posta à mão na sexta, como se a sexta
      // não tivesse L-sit (aí volta a ser preciso um exercício de core).
      CALI_BY.lsit.days = [2];
      plan.days[5].push({ id: uid(), name: 'Prancha RKC', role: 'volume', sets: 2, repMin: 8, repMax: 12 });
      const ci = (d) => plan.days[d].findIndex((s) => LIB[s.name].groups.includes('core_stab'));
      { const s = plan.days[5][ci(5)]; [s.repMin, s.repMax] = slotRange(s.name, [8, 12]); }
      save();
      const slot = plan.days[5][ci(5)];
      out.range = `${slot.repMin}-${slot.repMax}`;
      // Cartão: segundos, sem botões de RIR
      const d = getDraft(iso, 5);
      const entry = d.entries.find((e) => e.exercise === 'Prancha RKC');
      const html = exerciseCard(slot, entry);
      out.card = { unit: /<span>s<\/span>/.test(html), rir: /rir-b/.test(html), tag: /Por tempo/.test(html) };
      // Abaixo do máximo: sem sugestão de subir
      const run = (secs, w = '0') => {
        const dd = getDraft(iso, 5);
        dd.entries.forEach((e) => e.sets.forEach((s) => { s.w = e.exercise === slot.name ? w : '10'; s.r = e.exercise === slot.name ? String(secs) : '10'; s.done = true; }));
        finishWorkout(dd); delete db.drafts[draftKey(iso, 5)];
        return db.exercises[slot.name].hint;
      };
      const h1 = run(30);
      out.mid = !h1 || h1.type !== 'up';
      const h2 = run(40);
      out.max = h2 && h2.next === 'Prancha com peso' && /40 s/.test(h2.text) && db.exercises['Prancha RKC'].outgrown === true;
      out.cardBtn = /data-action="core-next"/.test(exerciseCard(slot, getDraft(iso, 5).entries.find((e) => e.exercise === slot.name)));
      const r = coreNext('Prancha RKC');
      out.switched = r.ok && slot.name === 'Prancha com peso' && slot.repMin === 15 && slot.repMax === 40;
      // Prancha com peso no máximo → +2,5 kg
      const h3 = run(40, '10');
      out.weighted = h3 && /12,5 kg/.test(h3.text) && db.exercises['Prancha com peso'].next === 12.5;
      // Ab wheel de joelhos no máximo → de pé fica desbloqueada; a RKC já não volta
      db.exercises['Ab Wheel (joelhos)'] = { outgrown: true };
      out.noRkc = !coreLevelOk(LIB['Prancha RKC']) && !coreLevelOk(LIB['Ab Wheel (joelhos)']);
      out.standing = coreLevelOk(LIB['Ab Wheel (de pé)']);
      CALI_BY.lsit.days = [2, 5];
      // Planos novos: nunca core de estabilidade (terça e sexta têm o L-sit no fim)
      const gen = Array.from({ length: 40 }, () => generatePlan(idx + 1));
      out.cores = [...new Set(gen.flatMap((p) => [1, 2, 3, 4, 5].flatMap((dd) => p.days[dd].filter((s) => LIB[s.name].groups.includes('core_stab')).map((s) => s.name))))];
      return out;
    });
    const cOk = c.range === '15-40' && c.card.unit && !c.card.rir && c.card.tag && c.mid && c.max && c.cardBtn && c.switched && c.weighted && c.noRkc && c.standing && !c.cores.length;
    console.log(`\nCore: Prancha RKC ${c.range} s · cartão em segundos sem RIR: ${c.card.unit && !c.card.rir ? 'sim' : 'NÃO'}`);
    console.log(`  40 s em todas → sugere Prancha com peso: ${c.max ? 'sim' : 'NÃO'} · botão «Mudar»: ${c.cardBtn ? 'sim' : 'NÃO'} · trocada no plano: ${c.switched ? 'sim' : 'NÃO'}`);
    console.log(`  Prancha com peso no máximo → +2,5 kg: ${c.weighted ? 'sim' : 'NÃO'} · variantes fáceis não voltam: ${c.noRkc ? 'sim' : 'NÃO'} · ab wheel de pé desbloqueada: ${c.standing ? 'sim' : 'NÃO'}`);
    console.log(`  Core de estabilidade em 40 planos novos (o L-sit substitui-o): ${c.cores.length ? c.cores.join(', ') : 'nenhum'}`);
    if (!cOk) { ok = false; console.log('  ✗', JSON.stringify(c)); }
    if (errors.length) console.log('Erros na página:', errors);
  } finally {
    await browser.close();
  }
  console.log(ok ? '\n✅ PASSOU' : '\n❌ FALHOU');
  process.exit(ok ? 0 : 1);
})();
