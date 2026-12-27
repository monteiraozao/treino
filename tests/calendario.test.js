// Teste do calendário: treino ao fim de semana, trocar o treino de um dia, início
// do próximo plano e o ajuste do Natal/Ano Novo de 2026 (migrateXmas26).
// Corre com:  node tests/calendario.test.js   (precisa do Playwright)
const path = require('path');
const { chromium, devices } = require('playwright');

const { servir, URL_APP: APP } = require('./servir');
let ok = true;
const check = (cond, msg) => { console.log(`${cond ? '✓' : '✗'} ${msg}`); if (!cond) ok = false; };

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const open = async (day, seed = null) => {
    const ctx = await browser.newContext({ ...devices['iPhone 13'] });
    await servir(ctx);
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('dialog', (d) => d.accept());
    await page.clock.setFixedTime(new Date(`${day}T10:00:00`));
    await page.addInitScript((v) => {
      if (v && !sessionStorage.getItem('seed')) { localStorage.setItem('planoTreino.v2', v); sessionStorage.setItem('seed', '1'); }
    }, seed);
    await page.goto(APP);
    return page;
  };
  const dump = (page) => page.evaluate(() => JSON.stringify(db));
  const title = (page) => page.textContent('#titulo');
  try {
    // Dados de antes desta versão: plano 1 desde 30 nov, treinos até terça 22 dez (falta Push, Pull, Legs)
    const oldSeed = await (await open('2026-12-22')).evaluate(() => {
      const d = freshDb();
      delete d.xmas26; delete d.planStarts; delete d.dayPlan;
      d.settings.startDate = d.pauseFrom = '2026-11-30';
      db = d; const plan = getPlan(0);
      d.sessions = [];
      for (let k = 0; k < 23; k++) {
        const iso = addDays('2026-11-30', k), dow = parseDate(iso).getDay();
        if (dow === 0 || dow === 6) continue;
        d.sessions.push({ id: 's' + k, date: iso, dow, dayName: DAY_NAMES[dow], plan: 1, week: Math.floor(k / 7) + 1, changes: [], prs: [],
          entries: plan.days[dow].map((s) => ({ exercise: s.name, role: s.role, sets: Array.from({ length: s.sets }, () => ({ w: 40, r: s.repMin, rir: 2 })) })) });
      }
      for (const s of Object.values(plan.days).flat()) d.exercises[s.name] = { next: 42.5, below: 0 };
      d.balanceSeen = { 0: true };
      return JSON.stringify(d);
    });
    const before = JSON.parse(oldSeed);

    // ---------------- 1. Natal/Ano Novo ----------------
    let page = await open('2026-12-27', oldSeed); // domingo
    const x = await page.evaluate(() => ({
      off: db.off, plan: db.dayPlan, sessions: db.sessions, ex: db.exercises, seen: db.balanceSeen,
      idx: ['2026-12-27', '2026-12-28', '2027-01-03', '2027-01-04', '2027-01-31', '2027-02-01'].map((d) => planIndex(d) + 1),
      week: [weekInPlan('2026-12-28'), planWeeks(0), weekInPlan('2027-01-04'), planWeeks(1)], start: planStart(1), end: planStart(2), bal: planBalance(0).workouts }));
    check(JSON.stringify(x.sessions) === JSON.stringify(before.sessions) && JSON.stringify(x.ex) === JSON.stringify(before.exercises), `histórico (${x.sessions.length} treinos) e pesos iguais`);
    check(x.idx.join() === '1,1,1,2,2,3' && x.start === '2027-01-04' && x.end === '2027-02-01', 'plano 1 até 3 jan, plano 2 de 4 jan a 31 jan (4 semanas)');
    check(x.week.join() === '5,5,1,4', 'semana de 28 dez = semana 5 de 5; 4 jan = semana 1 de 4');
    check(x.off.join() === '2026-12-23,2026-12-24,2026-12-25,2026-12-26,2026-12-30,2026-12-31,2027-01-01,2027-01-02,2027-01-03', '23–26 dez não contam; 30 dez – 3 jan sem ginásio');
    check(x.bal.planned === 18 && x.bal.done === 17 && !x.seen[0], `balanço: ${x.bal.done} de ${x.bal.planned} (os dias 23–25 não contam, só falta o Push de hoje) e volta a aparecer no fim do plano`);
    check(/Hoje · Push/.test(await title(page)) && await page.locator('#view-treino .card.ex').count() >= 4, `domingo 27: ${await title(page)}`);
    check(await page.locator('.day-picker [data-action="day-type"]').count() === 6, 'dá para trocar o treino de hoje');
    await page.screenshot({ path: path.resolve(__dirname, 'calendario-domingo.png') });

    // Trocar: Pull hoje → Push passa para segunda
    await page.click('.day-picker [data-t="4"]');
    check(await page.evaluate(() => dowOf('2026-12-27') === 4 && dowOf('2026-12-28') === 3 && ui.dow === 4), 'Pull no domingo → o Push passa para segunda');
    await page.click('.day-picker [data-t="3"]');
    check(await page.evaluate(() => dowOf('2026-12-27') === 3 && dowOf('2026-12-28') === 4), 'e volta atrás da mesma maneira');

    // Registar o Push no domingo
    await page.evaluate(() => { const d = getDraft(todayIso(), 3); d.entries.forEach((e) => e.sets.forEach((s) => Object.assign(s, { w: '40', r: '10', rir: 2, done: true }))); save(); render(); });
    await page.reload();
    check(/Hoje · Push/.test(await title(page)) && await page.locator('.day-picker').count() === 0, 'depois de recarregar continua no Push começado, já sem trocar');
    await page.click('[data-action="finish"]');
    const s = await page.evaluate(() => { const l = db.sessions[db.sessions.length - 1]; return { date: l.date, dow: l.dow, name: l.dayName, plan: l.plan, week: l.week, n: db.sessions.length, sum: daySummary(3).day }; });
    check(s.date === '2026-12-27' && s.dow === 3 && s.name === 'Push' && s.plan === 1 && s.week === 4 && s.n === 18, `registado: ${s.date} ${s.name}, plano ${s.plan}, semana ${s.week}`);
    check(s.sum === 'Domingo', 'o resumo diz Domingo');
    const after = await dump(page);

    // Segunda, terça, quarta e fim de semana
    page = await open('2026-12-28', after);
    check(/Hoje · Pull/.test(await title(page)) && await page.locator('[data-action="missed"]').count() === 0, 'segunda 28: Pull, sem aviso de treino falhado');
    const chips = await page.$$eval('#view-treino > .chips .chip', (c) => c.map((e) => e.textContent).join(' | '));
    check(chips === 'Seg · Pull | Ter · Legs | Qua · Push 🏠 | Qui · Pull 🏠 | Sex · Legs 🏠 | Sáb · Desc. 🏠 | Dom · Desc. 🏠', chips);
    await page.click('[data-action="pick-day"][data-dow="2"]');
    check(/Terça · Legs/.test(await title(page)), 'terça 29: Legs');
    await page.click('[data-action="pick-day"][data-dow="4"]');
    check(/Quinta · Treino em casa/.test(await title(page)) && await page.locator('.home-card').count() === 1, 'quinta 31: treino em casa, mesmo sendo também Pull');
    page = await open('2026-12-29', after);
    check(/Ontem \(Segunda · Pull\)/.test(await page.textContent('.plan-banner')), 'se faltar na segunda, terça pergunta pelo Pull');
    await page.click('[data-action="missed"][data-c="ontem"]');
    check(/Hoje · Pull/.test(await title(page)) && await page.locator('.card.ex').count() > 0, '«Treino de ontem» abre o Pull do ginásio (não o treino em casa de quinta)');
    page = await open('2026-12-30', after);
    check(/opcional/.test(await page.textContent('.home-card')), 'quarta 30: treino em casa opcional');
    await page.click('.tabbar [data-tab="noite"]');
    check(await page.locator('.night-card .routine').count() >= 8, 'a rotina da noite continua');
    page = await open('2027-01-02', after);
    check(/sem ginásio/.test(await page.textContent('.rest-box')), 'sábado 2: descanso, sem ginásio');
    await page.click('.rest-box [data-t="1"]');
    check(await page.locator('.home-card').count() === 1 && /Upper/.test(await page.textContent('.home-card h2')), 'sábado 2: se escolher Upper, é em casa');
    page = await open('2027-01-04', after);
    const p2 = await page.evaluate(() => { return { idx: planIndex(), start: db.plans[1].start, n: db.sessions.length }; });
    check(p2.idx === 1 && p2.start === '2027-01-04' && p2.n === 18 && /Hoje · Upper/.test(await title(page)), '4 jan: plano 2 novo, Upper, histórico intacto');

    // Um dia de 23–26 em que foi treinar não fica «sem ginásio»; só se aplica uma vez
    const went = JSON.parse(oldSeed); went.sessions.push({ ...went.sessions[2], id: 'w', date: '2026-12-23' });
    page = await open('2026-12-27', JSON.stringify(went));
    check(await page.evaluate(() => !isOff('2026-12-23') && isOff('2026-12-24')), 'dia 23 com treino feito não é marcado');
    await page.evaluate(() => { db.off = []; db.dayPlan = {}; setPlanStart(1, null); }); await page.reload();
    check(await page.evaluate(() => !db.off.length && !Object.keys(db.dayPlan).length && !db.planStarts[1]), 'o ajuste só se aplica uma vez (o que mudares fica)');
    // Plano 2 já gerado por abrir a app a 28 sem atualizar
    const late = JSON.parse(oldSeed); late.plans[1] = { ...late.plans[0], n: 2, start: '2026-12-28' };
    page = await open('2026-12-28', JSON.stringify(late));
    check(await page.evaluate(() => planIndex() === 0 && !db.plans[1]), 'plano 2 gerado cedo demais e sem treinos volta a ser gerado a 4 jan');

    // ---------------- 2. Fim de semana normal ----------------
    page = await open('2027-02-13'); // sábado, dados novos
    check(/Descanso/.test(await title(page)) && await page.locator('.rest-box [data-action="day-type"]').count() === 5, 'sábado normal: descanso, com os 5 treinos à escolha');
    await page.click('.rest-box [data-t="5"]');
    check(/Hoje · Legs/.test(await title(page)) && await page.locator('.card.ex').count() > 0, 'escolher Legs abre o treino');
    await page.reload();
    check(/Hoje · Legs/.test(await title(page)), 'a escolha fica guardada');
    await page.click('.day-picker [data-t="6"]');
    check(/Descanso/.test(await title(page)), '«Descanso» volta atrás');

    // ---------------- 3. Separador Plano: início do próximo plano e trocas ----------------
    page = await open('2027-02-10'); // quarta; plano 1 começou a 8 fev
    await page.click('.tabbar [data-tab="plano"]');
    const val = () => page.inputValue('#next-plan');
    check(await val() === '2027-03-08', 'por defeito: 4 semanas (8 mar)');
    await page.fill('#next-plan', '2027-03-17'); await page.click('[data-action="next-plan"]');
    check(await val() === '2027-03-15' && await page.evaluate(() => planWeeks(0) === 5 && planIndex('2027-03-14') === 0 && planIndex('2027-03-15') === 1), 'escolher 17 mar → segunda 15 mar, plano 1 com 5 semanas');
    await page.fill('#next-plan', '2027-02-11'); await page.click('[data-action="next-plan"]');
    check(await page.evaluate(() => db.planStarts[1]) === '2027-03-15', 'uma data desta semana é recusada');
    await page.fill('#next-plan', '2027-02-22'); await page.click('[data-action="next-plan"]');
    check(await page.evaluate(() => planWeeks(0) === 2 && planStart(2) === '2027-03-22'), 'também dá para antecipar (2 semanas) e o plano 3 conta 4 semanas a seguir');
    await page.click('[data-action="next-plan-auto"]');
    check(await val() === '2027-03-08', '«Voltar às 4 semanas»');
    await page.selectOption('#view-plano [data-daytype="2027-02-11"]', '5');
    check(await page.evaluate(() => dowOf('2027-02-11') === 5 && dowOf('2027-02-12') === 4 && dowOf('2027-02-18') === 4), 'Legs na quinta → Pull na sexta; a semana seguinte fica igual');
    page = await open('2026-12-27', oldSeed);
    await page.click('.tabbar [data-tab="plano"]');
    await page.screenshot({ path: path.resolve(__dirname, 'calendario-plano.png'), fullPage: false });
    await page.locator('#view-plano [data-next-days]').screenshot({ path: path.resolve(__dirname, 'calendario-dias.png') });
    check(!errors.length, `sem erros na página ${errors.join(' | ')}`);
  } catch (e) { console.error(e); ok = false; }
  await browser.close();
  console.log(ok ? '\n✅ PASSOU' : '\n❌ FALHOU');
  process.exit(ok ? 0 : 1);
})();
