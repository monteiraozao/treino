// Robustez: backups (importar o que se exportou, versões antigas, ficheiro estragado),
// dados ilegíveis, planos novos com muitos exercícios excluídos (nunca bloqueia) e
// treinos/rotina que passam da meia-noite.
// Correr: node tests/robustez.test.js
const path = require('path');
const { chromium, devices } = require('playwright');
const APP = 'file://' + path.resolve(__dirname, '..', 'index.html');
let ok = true;
const check = (cond, msg) => { console.log(`${cond ? '✓' : '✗'} ${msg}`); if (!cond) ok = false; };

async function open(browser, at, store = null) {
  const ctx = await browser.newContext({ ...devices['iPhone 13'] });
  const page = await ctx.newPage();
  page.errors = []; page.on('pageerror', (e) => page.errors.push(e.message));
  page.on('dialog', (d) => d.accept());
  await page.clock.setFixedTime(new Date(at));
  await page.addInitScript((v) => {
    if (v && !sessionStorage.getItem('seed')) { for (const [k, x] of Object.entries(v)) localStorage.setItem(k, x); sessionStorage.setItem('seed', '1'); }
  }, store);
  await page.goto(APP);
  return page;
}
const toastOf = (page, re) => page.waitForFunction((r) => new RegExp(r).test(document.querySelector('#toast').textContent), re, { polling: 50 });
async function importFile(page, text, re) {
  await page.setInputFiles('#ficheiro-import', { name: 'backup.json', mimeType: 'application/json', buffer: Buffer.from(text) });
  await toastOf(page, re);
}

(async () => {
  const browser = await chromium.launch();
  try {
    // ---------------- 1. Backups ----------------
    let page = await open(browser, '2026-12-22T10:00:00');
    const backup = await page.evaluate(() => {
      getPlan(planIndex());
      db.sessions = [{ id: 'a', date: '2026-12-18', dow: 5, dayName: 'Legs', plan: 1, week: 1, entries: [], changes: [], prs: [] }];
      db.cali = { lsit: 2, hs: 3 }; db.caliLog = { lsit: [{ date: '2026-12-18', level: 2, sets: [10, 10, 10], met: true, posture: true }] };
      db.notes = { 'Hack Squat': 'pés altos' }; db.bodyweight = [{ date: '2026-12-20', kg: 75 }];
      db.excluded = ['Hack Squat']; db.excludedWhy = { 'Hack Squat': 'equip' }; db.machine = { 'Leg Press': 'discos' };
      db.night = { '2026-12-20': { done: [true] } }; db.settings.increment = 1.25;
      db.planStarts = { 1: '2027-01-18' }; db.dayPlan = { '2026-12-23': 4 }; db.off = ['2026-12-30'];
      save(); return JSON.stringify(db);
    });
    const KEYS = ['sessions', 'cali', 'caliLog', 'notes', 'bodyweight', 'excluded', 'machine', 'night', 'settings', 'planStarts', 'dayPlan', 'off'];
    const pickKeys = (o) => JSON.stringify(KEYS.map((k) => o[k]));
    page = await open(browser, '2026-12-22T10:00:00');
    await importFile(page, backup, 'Backup importado');
    let got = JSON.parse(await page.evaluate(() => localStorage.getItem('planoTreino.v2')));
    check(pickKeys(got) === pickKeys(JSON.parse(backup)), 'Importar um backup atual traz tudo: calistenia, notas, peso, excluídos, definições');
    check(JSON.stringify(Object.keys(got.plans)) === JSON.stringify(Object.keys(JSON.parse(backup).plans)), 'E mantém o plano');
    // Ficheiros maus: ficam os dados que cá estavam
    for (const [name, text] of [['ilegível', '{x'], ['sem treinos', '{}'], ['com treinos estragados', JSON.stringify({ version: 3, sessions: [null, { date: 5 }] })]]) {
      await page.evaluate(() => { document.querySelector('#toast').textContent = ''; });
      await importFile(page, text, 'Ficheiro inválido');
      const now = await page.evaluate(() => [JSON.stringify(db), localStorage.getItem('planoTreino.v2')]);
      check(now.every((x) => pickKeys(JSON.parse(x)) === pickKeys(got)), `Ficheiro ${name}: recusado e os dados ficam como estavam`);
    }
    // Backup da versão 2 (níveis antigos do L-sit) e da versão 1
    const v2 = JSON.parse(backup); v2.version = 2; delete v2.lsitSplit; v2.cali.lsit = 3;
    await importFile(page, JSON.stringify(v2), 'Backup importado');
    check(await page.evaluate(() => db.cali.lsit === 4 && db.version === 3 && db.notes['Hack Squat'] === 'pés altos'), 'Backup da versão 2: importado e atualizado');
    await importFile(page, JSON.stringify({ sessions: [{ id: 'v', date: '2026-11-20', dow: 5, entries: [{ exercise: 'Hack Squat', sets: [{ w: 60, r: 8 }] }] }], exercises: {}, settings: { increment: 5 } }), 'Backup importado');
    check(await page.evaluate(() => db.sessions.length === 1 && db.settings.increment === 5 && !!db.migratedFromV1), 'Backup da versão 1: continua a funcionar');
    check(!page.errors.length, `Sem erros na página ${page.errors.join(' | ')}`);
    // Dados guardados que não se conseguem ler: a app abre e fica uma cópia
    page = await open(browser, '2026-12-22T10:00:00', { 'planoTreino.v2': '{estragado' });
    check(await page.evaluate(() => localStorage.getItem('planoTreino.v2.recuperar')) === '{estragado' && !page.errors.length, 'Dados ilegíveis: a app abre e guarda uma cópia do que lá estava');

    // ---------------- 2. Planos com exercícios excluídos ----------------
    page = await open(browser, '2026-12-22T10:00:00');
    const g = await page.evaluate(() => {
      const r = { runs: 0, invalid: 0, excluded: 0, fresh: 0, total: 0 };
      for (let k = 0; k < 60; k++) {
        db = freshDb();
        const i = planIndex();
        for (let n = 0; n < 1 + (k % 15); n++) { const ns = planNames(getPlan(i)); excludeExercise(ns[Math.floor(Math.random() * ns.length)], n % 2 ? 'dor' : 'equip'); }
        const old = new Set(planNames(getPlan(i))), names = planNames(getPlan(i + 1));
        r.runs++;
        if (!planIsValid(db.plans[i + 1])) r.invalid++;
        if (names.some((n) => !usableName(n))) r.excluded++;
        r.total += names.length; r.fresh += names.filter((n) => !old.has(n)).length;
      }
      return r;
    });
    check(!g.invalid && !g.excluded, `Plano seguinte com 1–15 excluídos: ${g.runs} em ${g.runs} cumprem as regras, sem excluídos`);
    check(g.fresh / g.total > 0.5, `E continua a variar: ${Math.round((g.fresh / g.total) * 100)}% de exercícios novos`);
    // Caso extremo: quase tudo excluído. Já não dá para cumprir as regras, mas a app abre
    const x = await page.evaluate(() => {
      db = freshDb();
      db.excluded = LIBRARY.filter((e, i) => i % 5).map((e) => e.name);
      const p = getPlan(planIndex()), again = getPlan(planIndex());
      for (const t of ['treino', 'noite', 'progresso', 'plano']) { ui.tab = t; ui.dow = 2; render(); }
      return { days: [1, 2, 3, 4, 5].every((d) => p.days[d].length), lax: !!p.lax, stable: p === again };
    });
    check(x.days && x.lax && x.stable && !page.errors.length, 'Com 80% da biblioteca excluída a app continua a abrir, com o plano mais próximo das regras');

    // ---------------- 3. Passar da meia-noite ----------------
    page = await open(browser, '2026-12-22T23:50:00'); // terça à noite
    await page.click('.ex [data-action="toggle-set"] >> nth=0');
    await page.clock.setFixedTime(new Date('2026-12-23T00:10:00'));
    await page.click('.ex [data-action="toggle-set"] >> nth=1');
    await page.click('[data-action="finish"]');
    const m = await page.evaluate(() => ({ s: db.sessions.map((s) => [s.date, s.dow, s.entries.reduce((t, e) => t + e.sets.length + (e.warm || []).length, 0)]), drafts: Object.keys(db.drafts), night: todayIso() }));
    check(JSON.stringify(m.s) === '[["2026-12-22",2,2]]', `Treino que passa da meia-noite: 1 só sessão, na terça (${JSON.stringify(m.s)})`);
    check(m.night === '2026-12-22', 'Rotina da noite à meia-noite e meia: ainda conta para a terça');
    page = await open(browser, '2026-12-23T04:05:00');
    check(await page.evaluate(() => todayIso() === '2026-12-23' && ui.dow === 3), 'A partir das 4h já é o dia seguinte');

    // ---------------- 4. Temporizador do alongamento ----------------
    const st = await page.evaluate(() => {
      const real = startTimer; let cb; startTimer = (s, l, o) => { cb = o.onDone; };
      ui.dow = 3; render(); document.querySelector('[data-action="stretch-timer"]').click();
      ui.dow = 4; render(); cb(); startTimer = real;
      return [getDraft(todayIso(), 3).stretch.some(Boolean), getDraft(todayIso(), 4).stretch.some(Boolean)];
    });
    check(st[0] && !st[1], 'Mudar de dia com o temporizador a correr: marca o alongamento no dia certo');
    check(!page.errors.length, `Sem erros na página ${page.errors.join(' | ')}`);
  } finally {
    await browser.close();
  }
  console.log(ok ? '\n✅ PASSOU' : '\n❌ FALHOU');
  process.exit(ok ? 0 : 1);
})();
