// Teste da mobilidade: aquecimento, alongamentos, rotina de casa e Progresso.
// Corre com:  node tests/mobilidade.test.js
const path = require('path');
const { chromium } = require('playwright');
const APP = 'file://' + path.resolve(__dirname, '..', 'index.html');

(async () => {
  const browser = await chromium.launch();
  let ok = true;
  const check = (c, m) => { console.log(`${c ? '✓' : '✗'} ${m}`); if (!c) ok = false; };
  const errors = [];
  try {
    const page = await browser.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(APP);
    const r = await page.evaluate(() => {
      const out = { warm: true, stretch: true, home: true, weeks: 0, sameSatSun: 0 };
      for (let k = 0; k < 50; k++) {
        const plan = generatePlan(1);
        for (const d of [1, 2, 3, 4, 5]) {
          const cats = plan.warmup[d].map((n) => MOBILITY.find((m) => m.name === n).cat).join();
          if (cats !== 'toracica,costas,anca,dia') out.warm = false;
          const keys = plan.stretch[d].map((n) => STRETCHES.find((x) => x.name === n).key || '-');
          const need = [1, 3, 4].includes(d) ? ['ham', 'hipflex', 'chest'] : ['ham', 'hipflex'];
          if (!need.every((x) => keys.includes(x)) || plan.stretch[d].length < 4) out.stretch = false;
        }
      }
      const base = isoDate(mondayOf(new Date()));
      for (let w = 0; w < 10; w++) {
        const sat = homeRoutine(addDays(base, 7 * w + 5)), sun = homeRoutine(addDays(base, 7 * w + 6));
        const next = homeRoutine(addDays(base, 7 * (w + 1) + 5));
        if (sat.length !== 8 || sun.length !== 8) out.home = false;
        const mins = sat.reduce((t, x) => t + x.secs + 20, 0) / 60;
        if (mins < 12 || mins > 18) out.home = false;
        if (sat.map((x) => x.name).join() !== next.map((x) => x.name).join()) out.weeks++;
        if (sat.map((x) => x.name).join() === sun.map((x) => x.name).join()) out.sameSatSun++;
      }
      // Progresso: dias de mobilidade e teste mensal
      db.home[addDays(base, 5)] = { done: [true] };
      db.sessions.push({ id: 't', date: base, dow: 1, entries: [], warmup: 2, stretch: 0 });
      out.days = mobilityCard().match(/<b>(\d)\/7<\/b>/)[1];
      out.dueBefore = flexDue();
      db.flex = [{ date: todayIso(), cm: -10 }];
      out.dueAfter = flexDue();
      db.flex = [{ date: addDays(todayIso(), -30), cm: -10 }];
      out.dueMonth = flexDue();
      out.rir = /O que é o RIR/.test(document.body.innerHTML);
      return out;
    });
    check(r.warm, 'Aquecimento: 1 torácica + 1 costas de cima + 1 anca + 1 do dia (50 planos)');
    check(r.stretch, 'Alongamentos: sempre posteriores e flexores da anca; peito/ombros nos dias de tronco');
    check(r.home, 'Mobilidade em casa: 8 exercícios, ~12–18 min');
    check(r.weeks === 10 && r.sameSatSun === 0, `Rotina muda de semana para semana (${r.weeks}/10) e sábado ≠ domingo`);
    check(r.days === '2', `Progresso conta os dias de mobilidade da semana (${r.days}/7)`);
    check(r.dueBefore && !r.dueAfter && r.dueMonth, 'Teste de flexibilidade sugerido 1 vez por mês');
    check(!r.rir, 'Sem a explicação do RIR');
  } finally { await browser.close(); }
  if (errors.length) { console.log('Erros:', errors); ok = false; }
  console.log(ok ? '\n✅ PASSOU' : '\n❌ FALHOU');
  process.exit(ok ? 0 : 1);
})();
