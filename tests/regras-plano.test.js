// Teste das regras do gerador de planos.
// Corre com:  node tests/regras-plano.test.js
// (precisa do Playwright; abre a app com file:// num Chromium sem janela)
//
// 1. Gera 200 planos e confirma, com um verificador INDEPENDENTE do da app,
//    que nenhum viola as regras dos compostos pesados, do equilíbrio de Push/
//    Pull/Upper, das 15–18 séries, de não repetir exercícios na semana, nem
//    tem exercícios excluídos.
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
  const EXCLUDED = /thrust|bridge|hip raise|walking lunge/i;
  const SQUAT = new Set(LIBRARY.filter((e) => e.type === 'Composto' && (e.groups.includes('squat_heavy') || e.groups.includes('quad_hyp'))).map((e) => e.name));
  const HINGE = new Set(LIBRARY.filter((e) => e.groups.includes('hinge')).map((e) => e.name));
  const legHeavy = (s) => (SQUAT.has(s.name) || HINGE.has(s.name)) && !['Peso corporal', 'Polia'].includes(L[s.name].equip);
  const trunkPattern = (e) => (e.groups.some((g) => g === 'press_heavy' || g === 'chest_hyp') ? 'supino'
    : e.groups.includes('shoulder_press') ? 'press ombros'
    : e.groups.some((g) => g === 'row_heavy' || g === 'row') ? 'remada'
    : e.groups.some((g) => g === 'vpull_heavy' || g === 'vpull') ? 'puxada' : null);
  const trunkHeavy = (s) => { const e = L[s.name]; return e.type === 'Composto' && trunkPattern(e) && (s.role === 'forca' || ['Barra', 'Smith'].includes(e.equip)); };

  const fails = [];
  const mains = { 2: {}, 5: {} };
  let sample = null;
  for (let k = 0; k < n; k++) {
    const plan = generatePlan(1 + (k % 3)); // vários índices: varia o "plano anterior"
    if (!sample) sample = Object.fromEntries([1, 2, 3, 4, 5].map((d) => [d, plan.days[d].map((s) => `${s.name} ${s.sets}×`)]));
    // Mesmo exercício em 2 dias da mesma semana
    const all = [1, 2, 3, 4, 5].flatMap((d) => plan.days[d].map((s) => s.name));
    const dup = all.filter((x, i) => all.indexOf(x) !== i);
    if (dup.length) fails.push(`plano ${k + 1}: repetido na semana → ${[...new Set(dup)].join(', ')}`);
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
      if (dow === 2) { if (!HINGE.has(names[0])) bad('principal de terça não é peso morto'); if (sq.length) bad('agachamento/leg press na terça'); mains[2][names[0]] = (mains[2][names[0]] || 0) + 1; }
      if (dow === 5) { if (!SQUAT.has(names[0])) bad('principal de sexta não é agachamento'); if (hi.length) bad('peso morto na sexta'); mains[5][names[0]] = (mains[5][names[0]] || 0) + 1; }
      // Séries por treino
      const total = day.reduce((t, s) => t + s.sets, 0);
      if (total < 15 || total > 18) bad(`${total} séries (fora de 15–18)`);
      // Equilíbrio dos dias de tronco
      const E = (s) => L[s.name];
      const pressComp = day.filter((s) => E(s).type === 'Composto' && (['supino', 'press ombros'].includes(trunkPattern(E(s))) || E(s).muscles[0] === 'triceps'));
      const pullComp = day.filter((s) => E(s).type === 'Composto' && ['remada', 'puxada'].includes(trunkPattern(E(s))));
      const tri = day.filter((s) => E(s).type === 'Isolamento' && E(s).muscles[0] === 'triceps');
      const bic = day.filter((s) => E(s).muscles[0] === 'biceps');
      if (dow === 1 || dow === 3 || dow === 4) {
        if (tri.length > 2 || (tri.length === 2 && tri.some((s) => s.sets > 2)) || (tri.length === 1 && tri[0].sets > 3)) bad('tríceps a mais');
        if (bic.length > 2) bad('mais de 2 de bíceps');
      }
      if (dow === 3) {
        if (pressComp.length > 2) bad('mais de 2 pressões compostas no Push');
        if (!day.some((s) => E(s).type === 'Isolamento' && E(s).muscles[0] === 'chest')) bad('Push sem isolamento de peito');
        if (!day.some((s) => E(s).groups.includes('lateral'))) bad('Push sem ombro lateral');
      }
      if (dow === 4) {
        if (pullComp.length > 2) bad('mais de 2 puxadas/remadas compostas no Pull');
        if (!day.some((s) => E(s).muscles[0] === 'rear')) bad('Pull sem deltoide posterior');
      }
      if (dow === 1) {
        if (!pressComp.includes(day[0])) bad('Upper: 1.º não é pressão composta');
        if (!pullComp.includes(day[1])) bad('Upper: 2.º não é puxada/remada composta');
        if (pressComp.length !== 1 || pullComp.length !== 1) bad('Upper: mais compostos além dos 2 principais');
        const side = (ms) => day.filter((s) => ms.includes(E(s).muscles[0])).reduce((t, s) => t + s.sets, 0);
        if (Math.abs(side(['chest', 'shoulders', 'triceps']) - side(['lats', 'upperback', 'rear', 'biceps'])) > 3) bad('Upper desequilibrado');
      }
      const th = day.filter(trunkHeavy);
      if (th.length > 2) bad('mais de 2 compostos pesados de tronco');
      const pats = th.map((s) => trunkPattern(L[s.name]));
      if (new Set(pats).size !== pats.length) bad('mesmo movimento pesado repetido');
    }
  }
  const libExcluded = LIBRARY.filter((e) => EXCLUDED.test(e.name)).map((e) => e.name);
  return { fails, mains, libExcluded, sample };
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
    console.log('Principal de terça (peso morto):', JSON.stringify(r.mains[2]));
    console.log('Principal de sexta (agachamento):', JSON.stringify(r.mains[5]));
    console.log('\nExemplo de plano gerado:');
    for (const d of [1, 2, 3, 4, 5]) console.log(`  ${['', 'Seg Upper', 'Ter Lower', 'Qua Push', 'Qui Pull', 'Sex Legs'][d]}: ${r.sample[d].join(' | ')}`);
    if (r.fails.length || r.libExcluded.length || errors.length) ok = false;

    // --- 2. Dados antigos → plano atual refeito, histórico intacto ---
    const old = await page.evaluate(() => {
      const d = freshDb();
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
    p2.on('pageerror', (e) => errors.push(e.message));
    await p2.addInitScript((v) => { if (!sessionStorage.getItem('seed')) { localStorage.setItem('planoTreino.v2', v); sessionStorage.setItem('seed', '1'); } }, old);
    await p2.goto(APP);
    const m = await p2.evaluate(() => {
      const stored = JSON.parse(localStorage.getItem('planoTreino.v2'));
      const p = stored.plans[0];
      return { version: stored.version, rules: p.rules, problems: planProblems(p), tue: p.days[2].map((s) => s.name), fri: p.days[5].map((s) => s.name),
        sessions: stored.sessions.length, weights: stored.exercises };
    });
    const migOk = m.version >= 3 && m.rules === 4 && !Object.keys(m.problems).length && m.sessions === 1
      && m.weights['Smith Machine Squat'].next === 62.5 && m.weights['Romanian Deadlift'].next === 80;
    console.log(`\nDados antigos (v2) → abertos: formato v${m.version}, regras v${m.rules}, problemas: ${Object.keys(m.problems).length}`);
    console.log('  Terça nova:', m.tue.join(' | '));
    console.log('  Sexta nova:', m.fri.join(' | '));
    console.log(`  Histórico: ${m.sessions} treino(s); pesos: ${JSON.stringify(m.weights)}`);
    if (!migOk) ok = false;
    if (errors.length) console.log('Erros na página:', errors);
  } finally {
    await browser.close();
  }
  console.log(ok ? '\n✅ PASSOU' : '\n❌ FALHOU');
  process.exit(ok ? 0 : 1);
})();
