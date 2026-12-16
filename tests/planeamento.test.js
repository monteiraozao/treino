// Teste do planeamento: check-in antes do treino, dias falhados (ontem/hoje/
// juntar), dias sem ginásio (semana reorganizada), pausa do contador do
// plano, alívio automático (semana leve) e balanço no fim do plano.
// Corre com:  node tests/planeamento.test.js   (precisa do Playwright)
const path = require('path');
const { chromium, devices } = require('playwright');

const APP = 'file://' + path.resolve(__dirname, '..', 'index.html');
let ok = true;
const check = (cond, msg) => { console.log(`${cond ? '✓' : '✗'} ${msg}`); if (!cond) ok = false; };

// Abre a app num dia fixo (hora local) com os dados dados (ou vazios)
async function open(browser, day, seed = null) {
  const ctx = await browser.newContext({ ...devices['iPhone 13'] });
  const page = await ctx.newPage();
  page.errors = []; page.on('pageerror', (e) => page.errors.push(e.message));
  page.on('dialog', (d) => d.accept());
  await page.clock.setFixedTime(new Date(`${day}T10:00:00`));
  await page.addInitScript((v) => {
    window.__copied = null;
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (t) => { window.__copied = t; } } });
    if (v && !sessionStorage.getItem('seed')) { localStorage.setItem('planoTreino.v2', v); sessionStorage.setItem('seed', '1'); }
  }, seed);
  await page.goto(APP);
  return page;
}
// Dados de base: plano a começar na segunda 14 dez 2026


(async () => {
  const browser = await chromium.launch();
  const pages = [];
  try {
    // ---------------- 1. CHECK-IN ----------------
    let page = await open(browser, '2026-12-16'); pages.push(page); // quarta: Push
    await page.evaluate(() => {
      const plan = getPlan(planIndex());
      // histórico: todos os exercícios do Push já feitos uma vez (pesos conhecidos)
      // (contexto da última vez já com os dips da calistenia antes: o check-in não mexe no peso)
      db.sessions = [{ id: 'a', date: '2026-12-09', dow: 3, dayName: 'Push', plan: 1, entries: plan.days[3].map((s, i) => ({ exercise: s.name, role: s.role, sets: [{ w: 40, r: s.repMax, rir: 2 }], pos: i + 1, prior: caliPrior(3, s.name), next: 40 })), changes: [], prs: [] }];
      db.exercises = Object.fromEntries(plan.days[3].map((s) => [s.name, { next: 40, below: 0, ctx: { prior: caliPrior(3, s.name), pos: 1 } }]));
      db.drafts = {}; save(); ui.dow = 3; render();
    });
    check(await page.locator('.checkin .ck-row').count() === 3, 'check-in: 3 perguntas (sono, dores, energia)');
    await page.click('[data-action="checkin"][data-k="sono"][data-v="0"]');
    await page.click('[data-action="checkin"][data-k="dores"][data-v="1"]');
    await page.click('[data-action="checkin"][data-k="energia"][data-v="0"]');
    check(await page.locator('[data-action="adjust"][data-v="1"]').count() === 1, 'dormi mal + energia baixa → sugere treino ajustado (aceitar/ignorar)');
    const before = await page.evaluate(() => getDraft(todayIso(), 3).entries.map((e) => e.sets.length));
    await page.click('[data-action="adjust"][data-v="1"]');
    const adj = await page.evaluate(() => {
      const d = getDraft(todayIso(), 3), slots = daySlots(3);
      return { sets: d.entries.map((e) => e.sets.length), plan: slots.map((s) => s.sets), w: d.entries.map((e) => e.sets[0].w),
        rir: [...document.querySelectorAll('.card.ex .tag-rir')].map((x) => x.textContent) };
    });
    check(adj.sets.every((n, i) => n === Math.max(1, adj.plan[i] - 1)), `ajustado: menos 1 série por exercício (${before.join('/')} → ${adj.sets.join('/')})`);
    check(adj.rir[0] === 'RIR 3' && adj.w[0] === '40', `RIR +1 (${adj.rir[0]}) e o mesmo peso (${adj.w[0]} kg)`);
    const ck = await page.evaluate(() => {
      const d = getDraft(todayIso(), 3);
      d.entries.forEach((e, i) => e.sets.forEach((s) => Object.assign(s, { w: '40', r: String(daySlots(3)[i].repMin - 2), rir: 1, done: true })));
      const ses = finishWorkout(d), n = ses.entries[0].exercise;
      return { checkin: ses.checkin, below: db.exercises[n].below, next: db.exercises[n].next, hint: db.exercises[n].hint.text };
    });
    check(ck.checkin && ck.checkin.bad && ck.checkin.adjusted && ck.checkin.sono === 0, `check-in guardado no histórico (${JSON.stringify(ck.checkin)})`);
    check(ck.below === 0 && ck.next === 40 && /check-in mau/.test(ck.hint), 'com check-in mau, menos reps não conta como «falhei»');

    // ---------------- 2. DIA FALHADO: ontem / hoje / juntar ----------------
    page = await open(browser, '2026-12-16'); pages.push(page);
    await page.evaluate(() => { getPlan(planIndex()); ui.dow = 3; render(); });
    const txt = await page.locator('.plan-banner').first().textContent();
    check(/Ontem \(Terça · Lower\) ficou por fazer/.test(txt), 'no dia seguinte pergunta: treino de ontem, de hoje ou juntar');
    await page.click('[data-action="missed"][data-c="juntar"]');
    const j = await page.evaluate(() => {
      const tue = basePlanSlots(2, '2026-12-15'), wed = basePlanSlots(3, '2026-12-16'), slots = daySlots(3);
      return { names: slots.map((s) => `${s.name} ${s.sets}×`), total: slots.reduce((t, s) => t + s.sets, 0),
        mains: slots.some((s) => s.name === tue[0].name) && slots.some((s) => s.name === wed[0].name), note: !!document.querySelector('.hint-ctx'), asked: db.missedAsk['2026-12-16'] };
    });
    check(j.mains && j.total <= 20 && j.total >= 10, `juntar: versão curta com os principais dos 2 dias (${j.total} séries): ${j.names.join(' | ')}`);
    check(j.asked === 'juntar' && (await page.locator('[data-action="missed"]').count()) === 0, 'pergunta só uma vez');
    page = await open(browser, '2026-12-16'); pages.push(page);
    await page.evaluate(() => { getPlan(planIndex()); ui.dow = 3; render(); });
    await page.click('[data-action="missed"][data-c="ontem"]');
    check(await page.evaluate(() => ui.dow === 2 && /Lower/.test(document.querySelector('#titulo').textContent)), '«treino de ontem» abre o Lower');

    // ---------------- 3. DIAS SEM GINÁSIO ----------------
    page = await open(browser, '2026-12-14'); pages.push(page); // segunda
    const off = await page.evaluate(() => {
      getPlan(planIndex());
      const tue = daySlots(2, '2026-12-15').map((s) => s.name);
      const moved = toggleOffDay('2026-12-15'); // terça sem ginásio (testes)
      const groupsWeek = new Set([1, 3, 4, 5].flatMap((d) => daySlots(d, addDays('2026-12-14', d - 1)).map((s) => mainGroup(s.name))));
      const lostBefore = [...new Set(tue.map(mainGroup))].filter((g) => !groupsWeek.has(g));
      const totals = [1, 3, 4, 5].map((d) => daySlots(d, addDays('2026-12-14', d - 1)).reduce((t, s) => t + s.sets, 0));
      const valid = [1, 3, 4, 5].every((d) => !dayProblems(d, daySlots(d, addDays('2026-12-14', d - 1))).some((e) => /gémeos e core|ordem|repetido|variações/.test(e)));
      ui.dow = 2; render();
      return { moved, lostBefore, totals, valid, card: document.querySelector('#view-treino .rest-box h2').textContent };
    });
    check(off.lostBefore.length === 0, `terça sem ginásio: nenhum músculo fica sem treino na semana (passam para outros dias se preciso) (${off.moved.map((m) => `${m.name} → ${['', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex'][m.to]}`).join(', ')})`);
    check(off.totals.every((t) => t <= 20) && off.valid, `os outros dias ficam com ≤ 20 séries e sem quebrar regras (${off.totals.join('/')})`);
    check(off.card === 'Sem ginásio', 'o dia aparece como «Sem ginásio»');
    const undo = await page.evaluate(() => { toggleOffDay('2026-12-15'); return Object.keys(db.overrides).length; });
    check(undo === 0, '«Afinal vou treinar» desfaz a reorganização');

    // ---------------- 4. PAUSA DO CONTADOR (semana inteira falhada) ----------------
    const pauseSeed = await (await open(browser, '2026-12-28')).evaluate(() => {
      const d = freshDb(); d.settings.startDate = '2026-12-07'; d.pauseFrom = '2026-12-07';
      d.sessions = [{ id: 'p1', date: '2026-12-08', dow: 2, dayName: 'Lower', plan: 1, entries: [], changes: [], prs: [] },
        { id: 'p2', date: '2026-12-22', dow: 2, dayName: 'Lower', plan: 1, entries: [], changes: [], prs: [] }]; // semana de 14 dez sem treinos
      return JSON.stringify(d);
    });
    page = await open(browser, '2026-12-28', pauseSeed); pages.push(page);
    const pz = await page.evaluate(() => ({ w: weekInPlan(), idx: planIndex(), next: planStart(1), head: document.querySelector('#planinfo').textContent.replace(/\s+/g, ' ') }));
    check(pz.w === 3 && pz.idx === 0 && pz.next === '2027-01-11', `semana falhada não conta: hoje é a semana ${pz.w} (não a 4), plano novo a ${pz.next}`);

    // ---------------- 5. ALÍVIO AUTOMÁTICO ----------------
    page = await open(browser, '2026-12-14'); pages.push(page);
    const dl = await page.evaluate(() => {
      const plan = getPlan(planIndex()), ex = plan.days[1].slice(0, 4);
      const ses = (id, date, w, r) => ({ id, date, dow: 1, dayName: 'Upper', plan: 1, changes: [], prs: [],
        entries: ex.map((s, i) => ({ exercise: s.name, role: s.role, sets: [{ w, r, rir: 2 }, { w, r, rir: 2 }], pos: i + 1, prior: 0 })) });
      db.sessions = [ses('d1', '2026-11-30', 50, 8), ses('d2', '2026-12-03', 50, 6), ses('d3', '2026-12-07', 47.5, 6)];
      db.exercises = Object.fromEntries(ex.map((s) => [s.name, { next: 50, below: 0 }]));
      db.drafts = {}; save(); ui.dow = 1; render();
      return { sug: deloadSuggested(), declines: [1, 2].map(sessionDeclines), banner: !!document.querySelector('[data-action="deload-start"]') };
    });
    check(dl.sug && dl.banner, `2 sessões seguidas com ${dl.declines.join(' e ')} exercícios a descer → sugere semana leve`);
    await page.click('[data-action="deload-start"]');
    const dl2 = await page.evaluate(() => {
      const d = getDraft(todayIso(), 1), slots = daySlots(1), e = d.entries[0];
      const r = { sets: e.sets.length, plan: slots[0].sets, w: e.sets[0].w };
      d.entries.forEach((en) => en.sets.forEach((s) => Object.assign(s, { r: '4', rir: 0, done: true })));
      const ses = finishWorkout(d);
      return { ...r, deload: ses.deload, next: db.exercises[slots[0].name].next, end: db.deload.end };
    });
    check(dl2.sets === dl2.plan - 1 && Math.abs(parseFloat(dl2.w.replace(',', '.')) - 45) <= 1, `semana leve: menos 1 série (${dl2.plan} → ${dl2.sets}) e peso −10% (50 → ${dl2.w} kg, arredondado ao equipamento)`);
    check(dl2.deload && dl2.next === 50, 'na semana leve a progressão não mexe (próximo peso continua 50 kg)');
    const dl3 = await page.evaluate(() => { db.deload = null; db.deloadDismissed = '2026-12-14'; return deloadSuggested(); });
    check(!dl3, '«Agora não»: não volta a sugerir até haver 2 sessões novas');

    // ---------------- 6. BALANÇO DO PLANO + gerador ----------------
    const balSeed = await (await open(browser, '2027-01-11')).evaluate(() => {
      const d = freshDb(); d.settings.startDate = '2026-12-14'; d.pauseFrom = '2026-12-14';
      return JSON.stringify(d);
    });
    page = await open(browser, '2027-01-11', balSeed); pages.push(page); // 1.º dia do plano 2
    const bal = await page.evaluate(() => {
      db.plans[0] = generatePlan(0);
      const p0 = db.plans[0];
      const up = p0.days[1][0].name, flat = p0.days[3][0].name, bic = p0.days[4].find((s) => isBiceps(LIB[s.name])).name;
      const S = (id, date, dow, ents) => ({ id, date, dow, dayName: DAY_NAMES[dow], plan: 1, changes: [], prs: [], entries: ents });
      const E = (name, w, r, n = 4) => ({ exercise: name, role: 'forca', sets: Array.from({ length: n }, () => ({ w, r, rir: 2 })) });
      db.sessions = [];
      ['2026-12-14', '2026-12-21', '2026-12-28', '2027-01-04'].forEach((mon, k) => {
        db.sessions.push(S('u' + k, mon, 1, [E(up, 60 + k * 2.5, 6)]));
        db.sessions.push(S('w' + k, addDays(mon, 2), 3, [E(flat, 50, 6)]));   // estagnado
        db.sessions.push(S('t' + k, addDays(mon, 3), 4, [E(bic, 12, 10, 1)])); // bíceps: só 1 série por semana
      });
      db.bodyweight = [{ date: '2026-12-15', kg: 70 }, { date: '2027-01-05', kg: 71 }];
      db.home = { '2026-12-19': { done: [true] }, '2026-12-20': { done: [true] } };
      save();
      const b = planBalance(0), pr = balancePriorities(b);
      const next = generatePlan(1);
      return { up, flat, b, pr, boost: next.boost, swapped: next.swappedStagnant, inNext: planNames(next).includes(flat), valid: planIsValid(next), due: balanceDue() };
    });
    const u = bal.b.up.find((x) => x.name === bal.up);
    check(u && u.dw === 7.5, `subi: ${bal.up} +${u && u.dw} kg`);
    check(bal.b.flat.some((f) => f.name === bal.flat), `estagnei: ${bal.flat}`);
    check(bal.b.workouts.done === 12 && bal.b.workouts.planned === 20, `treinos feitos vs planeados: ${bal.b.workouts.done}/${bal.b.workouts.planned}`);
    check(bal.b.body && bal.b.body.diff === 1 && bal.b.mobility.days === 2, `peso corporal +${bal.b.body && bal.b.body.diff} kg · mobilidade ${bal.b.mobility.days} dias`);
    const bm = bal.b.muscles.find((m) => m.g === 'Bíceps');
    check(bm && bm.perWeek < 10 && bal.pr.groups.includes('Bíceps'), `séries por músculo feitas vs planeadas (Bíceps ${bm.done}/${bm.planned}) → reforçar ${bal.pr.groups.join(', ')}`);
    check(bal.boost && bal.boost['Bíceps'] > 0 && bal.valid, `o plano seguinte dá mais séries aos músculos fracos (${JSON.stringify(bal.boost)}) e continua válido`);
    check(!bal.inNext && (bal.swapped || []).includes(bal.flat), `o plano seguinte troca o exercício estagnado (${bal.flat})`);
    check(bal.due === 0, 'no início do plano novo aparece o aviso do balanço do plano anterior');
    await page.evaluate(() => { ui.dow = 1; render(); });
    await page.click('[data-action="balance"]');
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.resolve(__dirname, 'balanco.png') });
    await page.click('[data-action="sum-copy"]');
    await page.waitForTimeout(200);
    const copied = await page.evaluate(() => window.__copied || '');
    check(/^Balanço do plano 1/.test(copied) && /Subi: /.test(copied) && /Estagnei: /.test(copied) && /Próximo plano: mais séries para/.test(copied), 'ecrã de balanço com «Copiar texto»');
    console.log('\n' + copied + '\n');

    for (const p of pages) if (p.errors.length) { console.log('Erros na página:', p.errors); ok = false; }
  } finally {
    await browser.close();
  }
  console.log(ok ? '✅ PASSOU' : '❌ FALHOU');
  process.exit(ok ? 0 : 1);
})();
