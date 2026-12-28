// Teste do Push (2026-12-28): dips na barra logo a seguir ao 1.º press de peito (2.ª pressão,
// com 1 série de aproximação), ombro lateral com no máximo 3 séries e dropset com halteres
// leves só até ao halter mais leve (5 → 2,5 kg, sem 2.º drop).
// Corre com:  node tests/push.test.js   (precisa do Playwright)
const path = require('path');
const { chromium, devices } = require('playwright');

const APP = 'file://' + path.resolve(__dirname, '..', 'index.html');
let ok = true;
const check = (cond, msg) => { console.log(`${cond ? '✓' : '✗'} ${msg}`); if (!cond) ok = false; };

(async () => {
  const browser = await chromium.launch();
  try {
    const page = await (await browser.newContext({ ...devices['iPhone 13'] })).newPage();
    const errors = []; page.on('pageerror', (e) => errors.push(e.message)); page.on('dialog', (d) => d.accept());
    await page.clock.setFixedTime(new Date('2026-12-16T10:00:00')); // quarta
    await page.goto(APP);

    // ---- 1. Plano em curso (regras 17): mesmos exercícios, lateral 4 → 3, a série passa para o fly ----
    const m = await page.evaluate(() => {
      const idx = planIndex(), plan = getPlan(idx);
      const S = (name, role, sets, a, b, drop) => ({ id: uid(), name, role, sets, repMin: a, repMax: b, ...(drop ? { drop: true } : {}) });
      const inc = chestAngle(exOf(mainChestOf(plan.days[1]))) === 'inclinado';
      const used = new Set([1, 2, 4, 5].flatMap((d) => plan.days[d].map((s) => s.name)));
      const free = (l) => l.find((n) => !used.has(n));
      plan.days[3] = [S(free(inc ? ['Bench Press', 'Smith Bench Press'] : ['Incline Bench Press', 'Smith Incline Bench Press']), 'forca', 4, 5, 8),
        S(free(inc ? ['Incline Cable Fly', 'Low-to-High Cable Fly'] : ['Cable Crossover', 'Cable Standing Fly']), 'hiper', 3, 10, 15),
        S('Lateral Raise', 'volume', 4, 12, 20, true),
        S(free(['Overhead Cable Triceps Extension', 'Dumbbell Overhead Triceps Extension']), 'volume', 3, 10, 15)];
      plan.rules = 17;
      const names = () => JSON.stringify([1, 2, 3, 4, 5].map((d) => db.plans[idx].days[d].map((s) => s.name)));
      const before = names();
      // Treino de hoje por começar, mas com os dips e o check-in já marcados: não se perdem
      db.drafts = { [draftKey(todayIso(), 3)]: { date: todayIso(), dow: 3, entries: [], checkin: { sono: 2 }, cali: { mu_push: { level: 0, sets: [{ v: '8', done: true }] } } } };
      save();
      const p = getPlan(idx), d = getDraft(todayIso(), 3);
      const out = { rules: p.rules, same: names() === before, valid: planIsValid(p), sets: p.days[3].map((s) => s.sets).join(), total: p.days[3].reduce((t, s) => t + s.sets, 0) + caliSetsOf(3),
        kept: d.checkin.sono === 2 && d.cali.mu_push.sets[0].done, four: dayProblems(3, p.days[3].map((s, i) => (i === 2 ? { ...s, sets: 4 } : s))),
        two: dayProblems(3, sortDay([...p.days[3], { id: 'x', name: 'Chest Dip', role: 'hiper', sets: 3, repMin: 8, repMax: 12 }])) };
      const v = [3, 4, 5].flatMap((d2) => TEMPLATES[d2]).concat(TEMPLATES[1], UPPER_SHOULDER).filter((t) => t.groups.includes('lateral') && t.sets > 3).length;
      out.tmpl = v; db.drafts = {}; save();
      return out;
    });
    check(m.rules === 18 && m.same && m.valid, 'Plano em curso: os mesmos exercícios, plano válido');
    check(m.sets === '4,4,3,3' && m.total === 17, `Lateral de 4 para 3 séries, a outra passa para o fly (${m.sets} + 3 de dips = ${m.total})`);
    check(m.kept, 'Treino por começar: check-in e dips já marcados mantêm-se');
    check(!m.tmpl && m.four.some((x) => /ombro lateral com no máximo 3/.test(x)), `4 séries de lateral não passam: «${m.four[0]}»`);
    check(m.two.some((x) => /2.ª pressão são os dips/.test(x)), 'Outro composto de peito além do press e dos dips: não passa');

    // ---- 2. Ecrã: press → dips (com aproximação) → fly → lateral → tríceps ----
    const s = await page.evaluate(() => {
      const slots = daySlots(3), iso = '2026-12-09';
      db.sessions = [{ id: 'a', date: iso, dow: 3, dayName: 'Push', plan: 1, changes: [], prs: [], entries: slots.map((x, i) => ({ exercise: x.name, role: x.role, sets: [{ w: x.name === 'Lateral Raise' ? 5 : 40, r: x.repMin, rir: 2 }], pos: i + 1, prior: i ? 99 : 3 })) }];
      db.exercises = Object.fromEntries(slots.map((x) => [x.name, { next: x.name === 'Lateral Raise' ? 5 : 40, below: 0 }]));
      db.caliLog = { mu_push: [{ date: iso, level: 0, sets: [8, 8, 8], met: true }] };
      db.drafts = {}; save(); ui.dow = 3; ui.tab = 'treino'; render();
      const els = [...document.querySelectorAll('#view-treino > .card.cali-card, #view-treino > article')];
      return { order: els.map((c) => (c.classList.contains('cali-card') ? 'dips' : c.querySelector('h3').textContent)), txt: els[1].textContent.replace(/\s+/g, ' '),
        press: getDraft(todayIso(), 3).entries[0].ctxNote || '', sum: summaryText(daySummary(3)).split('\n').slice(1) };
    });
    check(s.order[1] === 'dips' && s.order.length === 5, `Ordem no ecrã: ${s.order.join(' → ')}`);
    check(/2.ª pressão/.test(s.txt) && /Série de aproximação.*Flexões ou dips assistidos × 10–15/.test(s.txt), 'Cartão dos dips: 2.ª pressão, 1 série de aproximação de 10–15 flexões ou dips assistidos');
    check(/depois de mais trabalho de peito \(4 séries antes; da última vez 0\)/.test(s.txt), 'Dips: avisa que hoje vêm depois do press');
    check(/mais cedo no treino \(0 séries de peito antes; da última vez 3\)/.test(s.press), `Press: «${s.press}»`);
    check(/^Muscle-up · empurrar.*2.ª pressão/.test(s.sum[1]), `Resumo do dia: dips em 2.º («${s.sum[1]}»)`);
    await (await page.$('.cali-card')).screenshot({ path: path.resolve(__dirname, 'push-dips.png') });

    // ---- 3. Dropset com halteres de 5 kg: 1 drop até 2,5 kg, sem 2.º ----
    const lat = page.locator('article.ex', { has: page.locator('h3', { hasText: /^Lateral Raise$/ }) });
    const drops = lat.locator('.set.drop');
    check(await drops.nth(0).isVisible() && !(await drops.nth(1).isVisible()), 'Halteres de 5 kg: só aparece 1 drop');
    check(await drops.nth(0).locator('[data-field="w"]').getAttribute('placeholder') === '2,5' && /halter mais leve \(2,5 kg\)/.test(await drops.nth(0).textContent()) && await lat.locator('[data-one-drop]').isVisible(), 'Drop 1 = 2,5 kg, o halter mais leve');
    await lat.screenshot({ path: path.resolve(__dirname, 'push-lateral.png') });
    const last = lat.locator('.set:not(.drop) [data-field="w"]').last();
    await last.fill('10');
    check(await drops.nth(1).isVisible() && !(await lat.locator('[data-one-drop]').isVisible()), 'Com 10 kg o 2.º drop volta a aparecer');
    await drops.nth(0).locator('[data-field="w"]').fill('2,5');
    check(!(await drops.nth(1).isVisible()), '1.º drop já com 2,5 kg: o 2.º desaparece');
    await drops.nth(0).locator('[data-field="w"]').fill(''); await last.fill('5');
    await drops.nth(0).locator('[data-field="r"]').fill('12');
    await drops.nth(0).locator('[data-action="toggle-drop"]').click();
    check(/Próx. exercício/.test(await page.locator('#timer').textContent()) && await page.locator('#timer').isVisible(), 'Drop único feito: começa logo o descanso para o próximo exercício');
    const w = await page.evaluate(() => ({ db: [2.5, 3, 5, 10].map((x) => dropWeight('Lateral Raise', x)), cable: dropWeight('Cable Lateral Raise', 2.5) }));
    check(w.db.join() === [null, 2.5, 2.5, 8].join() && w.cable === null, `Drops de 2,5 / 3 / 5 / 10 kg: ${w.db.map((x) => x ?? 'nenhum').join(' / ')}`);

    // ---- 4. Terminar: aproximação à parte, ordem e fadiga no histórico ----
    await page.click('[data-action="cali-ramp"]');
    const f = await page.evaluate(() => {
      const d = getDraft(todayIso(), 3);
      const ramp = d.caliRamp.mu_push;
      d.cali.mu_push.sets.forEach((x) => { x.v = '8'; x.done = true; });
      d.entries.forEach((e, i) => e.sets.forEach((x) => Object.assign(x, { w: x.w || '40', r: String(daySlots(3)[i].repMin), rir: 2, done: true })));
      const ses = finishWorkout(d);
      return { ramp, cali: ses.cali[0], prior: ses.entries.map((e) => e.prior), drops: ses.entries.find((e) => e.exercise === 'Lateral Raise').drops, log: db.caliLog.mu_push.slice(-1)[0], sum: daySummary(3).rows.map((r) => r.name) };
    });
    check(f.ramp && f.cali.sets.length === 3 && f.cali.prior === 4 && f.log.prior === 4, 'Aproximação marcada e fora das séries; dips guardados com 4 séries de peito antes');
    check(f.prior[0] === 0 && f.prior[1] === 7 && [3.5, 5.5].includes(f.prior[2]), `Fadiga: press 0, fly 7 (4 press + 3 dips), lateral ½ do press e dos dips (e do fly, se usar o ombro) (${f.prior.join(' / ')})`);
    check(f.drops.length === 1 && f.drops[0].w === 2.5, 'Histórico: 1 drop com 2,5 kg');
    check(/^Muscle-up/.test(f.sum[1]), `Resumo do feito pela ordem do treino (${f.sum.join(' → ')})`);
    check(!errors.length, `Sem erros na página ${errors.join(' | ')}`);
  } finally { await browser.close(); }
  console.log(ok ? '\n✅ PASSOU' : '\n❌ FALHOU');
  process.exit(ok ? 0 : 1);
})();
