// Teste dos dropsets que mudam de exercício (2026-12-21): quando um dropset não pode ficar
// num exercício (outro do mesmo músculo a seguir, peso mínimo, 1.ª vez…), passa para o
// último exercício desse grupo muscular no treino ou para outro exercício elegível. Cada
// treino fica com 1–2 dropsets e só fica sem nenhum se não houver nenhum elegível.
// Corre com:  node tests/dropsets.test.js   (precisa do Playwright)
const path = require('path');
const { chromium, devices } = require('playwright');

const APP = 'file://' + path.resolve(__dirname, '..', 'index.html');
let ok = true;
const check = (cond, msg) => { console.log(`${cond ? '✓' : '✗'} ${msg}`); if (!cond) ok = false; };

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ ...devices['iPhone 13'] });
  const page = await ctx.newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  page.on('dialog', (d) => d.accept());
  await page.clock.setFixedTime(new Date('2026-12-24T10:00:00')); // quinta: Pull
  await page.goto(APP);
  try {
    const r = await page.evaluate(() => {
      const S = (name, role, sets, drop) => ({ id: uid(), name, role, sets, repMin: 8, repMax: 12, ...(drop ? { drop: true } : {}) });
      const pullDay = () => sortDay([S('Cable Wide-Grip Lat Pulldown', 'forca', 4, true), S('Cable Seated Row', 'hiper', 3), S('Straight-Arm Pulldown', 'hiper', 3),
        S('Cable Rear Delt Fly', 'volume', 3), S('Cable Curl', 'volume', 3, true)]);
      const out = {};

      // ---- 1. No plano: a puxada (com remada a seguir) perde o dropset, que passa para o último de costas ----
      const plan = { days: { 4: pullDay() } };
      fixDrops(plan, null, [4]);
      out.plan = plan.days[4].filter((s) => s.drop).map((s) => s.name);

      // ---- 2. No treino de hoje: puxada sem dropset (remada a seguir) e curl na 1.ª vez ----
      const iso = todayIso(), dow = 4;
      const slots = pullDay();
      db.overrides = { [ovKey(iso, dow)]: { slots, why: 'juntar', from: 3 } };
      const hist = (names) => [{ id: 'h1', date: '2026-12-17', dow: 4, dayName: 'Pull', plan: 1, changes: [], prs: [],
        entries: names.map((n) => ({ exercise: n, role: 'hiper', sets: [{ w: 40, r: 10, rir: 2 }, { w: 40, r: 10, rir: 2 }] })) }];
      db.sessions = hist(['Cable Wide-Grip Lat Pulldown', 'Cable Seated Row', 'Straight-Arm Pulldown', 'Cable Rear Delt Fly']); // Cable Curl: 1.ª vez
      db.exercises = {}; db.drafts = {}; db.minW = {}; save();
      let d = getDraft(iso, dow);
      const drops = (dr) => dr.entries.filter((e) => e.drops).map((e) => `${e.exercise}${e.dropFrom ? ` (de ${e.dropFrom})` : ''}`);
      out.today = drops(d);
      ui.tab = 'treino'; ui.dow = dow; render();
      const card = (n) => [...document.querySelectorAll('#view-treino article.ex')].find((a) => a.querySelector('h3') && a.querySelector('h3').textContent === n);
      out.noteCurl = (card('Cable Curl') && card('Cable Curl').querySelector('.drop-note') || {}).textContent || '';
      out.notePull = (card('Cable Wide-Grip Lat Pulldown') && card('Cable Wide-Grip Lat Pulldown').querySelector('.drop-note') || {}).textContent || '';
      out.noteTo = (card('Straight-Arm Pulldown') && card('Straight-Arm Pulldown').querySelector('.drop-note') || {}).textContent || '';
      out.dropRows = card('Straight-Arm Pulldown') ? card('Straight-Arm Pulldown').querySelectorAll('.set.drop').length : 0;

      // ---- 3. Peso mínimo: −25% abaixo do mínimo no pullover → o dropset vai para outro elegível ----
      db.minW = { 'Straight-Arm Pulldown': 35 }; db.drafts = {}; save();
      out.minW = drops(getDraft(iso, dow));

      // ---- 4. Nenhum exercício elegível (barra e peso do corpo) → sem dropset, sem erros ----
      db.minW = {};
      const bare = sortDay([S('Pull-up', 'forca', 4, true), S('Barbell Row', 'hiper', 3), S('Barbell Curl', 'volume', 3, true)]);
      db.overrides = { [ovKey(iso, dow)]: { slots: bare, why: 'juntar', from: 3 } };
      db.sessions = hist(['Pull-up', 'Barbell Row', 'Barbell Curl']); db.drafts = {}; save();
      out.none = drops(getDraft(iso, dow));
      db.overrides = {}; db.drafts = {}; save();

      // ---- 5. Planos gerados, com histórico em todos os exercícios: 1–2 dropsets por treino ----
      const counts = {}; let bad = [], moved = 0, total = 0;
      for (let k = 0; k < 60; k++) {
        const p = generatePlan(1 + (k % 3));
        db.sessions = hist(planNames(p));
        for (const dw of [1, 2, 3, 4, 5]) {
          const sl = p.days[dw];
          // Metade das vezes: um exercício com dropset é novo (1.ª vez) → o dropset tem de mudar
          const first = k % 2 ? sl.find((s) => s.drop) : null;
          if (first) db.sessions[0].entries = db.sessions[0].entries.filter((e) => e.exercise !== first.name);
          const t = dropsToday(sl, dw);
          const elig = dropEligible(sl).filter((s) => hasWeightHistory(s.name));
          total++;
          counts[t.ids.size] = (counts[t.ids.size] || 0) + 1;
          if (!first && !t.ids.size) bad.push(`${DIAS[dw]} sem dropset com todos os exercícios já feitos`);
          if (elig.length && (t.ids.size < 1 || t.ids.size > 2)) bad.push(`${DIAS[dw]}: ${t.ids.size} dropsets`);
          if (first && t.ids.has(first.id)) bad.push(`${first.name} na 1.ª vez com dropset`);
          if (first && !Object.values(t.moved).includes(first.name) && elig.length > t.ids.size - 0 && sl.filter((s) => s.drop).length <= elig.length) bad.push(`dropset de ${first.name} não mudou (${DIAS[dw]})`);
          moved += Object.keys(t.moved).length;
          for (const s of sl.filter((x) => t.ids.has(x.id))) if (!dropIsLast(sl, s) || !hasWeightHistory(s.name)) bad.push(`dropset inválido em ${s.name}`);
          if (first) db.sessions = hist(planNames(p));
        }
      }
      out.gen = { counts, bad: bad.slice(0, 5), nbad: bad.length, moved, total };
      return out;
    });

    check(r.plan.join() === 'Straight-Arm Pulldown,Cable Curl', `Plano: dropset da puxada (remada a seguir) passa para o último de costas: ${r.plan.join(', ')}`);
    check(r.today.join(' | ') === 'Straight-Arm Pulldown (de Cable Wide-Grip Lat Pulldown) | Cable Rear Delt Fly (de Cable Curl)',
      `Hoje: 2 dropsets mantêm-se, noutros exercícios: ${r.today.join(' | ')}`);
    check(/1\.ª vez/.test(r.noteCurl) && /Cable Rear Delt Fly/.test(r.noteCurl), `Cartão do curl explica e diz para onde foi: «${r.noteCurl}»`);
    check(/mesmo músculo/.test(r.notePull) && /Straight-Arm Pulldown/.test(r.notePull), `Cartão da puxada: «${r.notePull}»`);
    check(/passou para aqui/.test(r.noteTo) && r.dropRows === 2, `Cartão do pullover na polia: «${r.noteTo}», ${r.dropRows} linhas de drop`);
    check(r.minW.length >= 1 && !r.minW.some((x) => /^Straight-Arm/.test(x)), `Peso mínimo: o dropset sai do pullover e fica noutro: ${r.minW.join(' | ')}`);
    check(!r.none.length, 'Sem nenhum exercício elegível: treino sem dropset');
    check(!r.gen.nbad, `${r.gen.total} treinos gerados: 1–2 dropsets em cada (${JSON.stringify(r.gen.counts)}), ${r.gen.moved} mudaram de exercício ${r.gen.bad.join('; ')}`);
    check(!errors.length, `Sem erros na página ${errors.join(' | ')}`);
  } catch (e) {
    ok = false; console.error(e);
  } finally {
    await browser.close();
    console.log(ok ? '\n✅ PASSOU' : '\n❌ FALHOU');
    process.exit(ok ? 0 : 1);
  }
})();
