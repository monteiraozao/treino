// Teste: o Dumbbell Pullover sai e passa a pullover na polia, com as mesmas séries/reps.
// Corre com:  node tests/pullover.test.js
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
      const out = { gen: true, moved: [] };
      for (let k = 0; k < 30; k++) if (planNames(generatePlan(1)).includes('Dumbbell Pullover')) out.gen = false;
      // Plano em curso com o pullover de halter (como no telemóvel)
      for (let t = 0; t < 10; t++) {
        const idx = planIndex(), plan = getPlan(idx);
        const dow = 4, day = plan.days[dow];
        const i = day.findIndex((s) => (LIB[s.name].groups || []).includes('lat_iso'));
        if (i < 0) { out.noSlot = true; break; }
        day[i].name = 'Dumbbell Pullover';
        const before = { sets: day[i].sets, repMin: day[i].repMin, repMax: day[i].repMax };
        getPlan(idx);
        const s = plan.days[dow].find((x) => x.sets === before.sets && x.repMin === before.repMin && x.repMax === before.repMax && LIB[x.name] && LIB[x.name].groups.includes('lat_iso'));
        out.moved.push(s ? `${s.name} (${LIB[s.name].equip}) ${s.sets}×${s.repMin}–${s.repMax}` : 'nada');
      }
      return out;
    });
    check(r.gen, 'O gerador já não escolhe o Dumbbell Pullover');
    check(!r.noSlot && r.moved.every((m) => /Polia/.test(m)), `Plano em curso: Dumbbell Pullover → pullover na polia, mesmas séries/reps ${JSON.stringify([...new Set(r.moved)])}`);
  } finally { await browser.close(); }
  if (errors.length) { console.log('Erros:', errors); ok = false; }
  console.log(ok ? '\n✅ PASSOU' : '\n❌ FALHOU');
  process.exit(ok ? 0 : 1);
})();
