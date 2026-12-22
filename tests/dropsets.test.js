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
      db.machine = Object.fromEntries(LIBRARY.filter((e) => e.equip === 'Máquina').map((e) => [e.name, 'pino']));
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
          const elig = dropEligible(sl, dw).filter((s) => hasWeightHistory(s.name));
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

    // ---- 6. Máquinas de pino ou de discos e dias de pernas ----
    const q = await page.evaluate(() => {
      const S = (name, role, sets, drop) => ({ id: uid(), name, role, sets, repMin: 8, repMax: 12, ...(drop ? { drop: true } : {}) });
      const iso = todayIso(), out = {};
      const drops = (dr) => dr.entries.filter((e) => e.drops && !LIB[e.exercise].groups.includes('calves')).map((e) => e.exercise);
      const card = (n) => [...document.querySelectorAll('#view-treino article.ex')].find((a) => a.querySelector('h3') && a.querySelector('h3').textContent === n);
      const calf = (n) => LIB[n].groups.includes('calves');
      const names = (p, d) => p.days[d].filter((s) => s.drop && !calf(s.name)).map((s) => s.name).join();
      const calfOk = (p, d) => p.days[d].every((s) => !calf(s.name) || !!s.drop === (LIB[s.name].equip !== 'Smith'));
      db.machine = {}; db.minW = {}; db.noDrop = []; db.exercises = {}; db.drafts = {}; db.overrides = {};

      // Plano em curso (regras 15) com os dropsets nos sítios antigos: só mudam os dropsets
      const idx = planIndex(), plan = getPlan(idx);
      const shape = (p) => JSON.stringify([1, 2, 3, 4, 5].map((d) => p.days[d].map((s) => [s.name, s.sets, s.role])));
      const before = shape(plan);
      for (const d of [2, 5]) plan.days[d].forEach((s) => { delete s.drop; });
      plan.days[2].find((s) => /Leg Extension/.test(s.name)).drop = true;
      plan.days[5].find((s) => /Leg Curl/.test(s.name)).drop = true;
      plan.rules = 15; save();
      const p2 = getPlan(idx);
      out.mig = { rules: p2.rules, same: shape(p2) === before, tue: names(p2, 2), fri: names(p2, 5), calf: calfOk(p2, 2) && calfOk(p2, 5),
        lastCurl: p2.days[2].filter((s) => /Leg Curl/.test(s.name)).pop().name };

      // Pergunta no cartão: sem resposta não há dropset; «de pino» mostra-o; «de discos» nunca
      const curl = out.mig.lastCurl;
      db.sessions = [{ id: 'h2', date: '2026-12-15', dow: 2, dayName: 'Lower', plan: 1, changes: [], prs: [],
        entries: p2.days[2].map((s) => ({ exercise: s.name, role: s.role, sets: [{ w: 40, r: 10, rir: 2 }] })) }];
      db.drafts = {};
      const tueIso = '2026-12-22';
      out.unknown = drops(getDraft(tueIso, 2));
      out.calves = LIBRARY.filter((e) => e.groups.includes('calves') && canDropset(e.name, 'volume')).map((e) => e.name);
      // Regras 16 → 17: um plano só com o dropset do leg curl/leg extension ganha o dos gémeos
      const c = 'Lever Seated Calf Raise', leg = (n) => [S('Lever Lying Leg Curl', 'forca', 4), S('Lever Seated Leg Curl', 'hiper', 3, true), S(n, 'volume', 3), S('45° Hyperextension', 'volume', 2)];
      const two = (n) => { const p = { days: { 2: leg(n) } }; addCalfDrop(p, 2); fixDrops(p, null, [2]); return p.days[2].filter((s) => s.drop).map((s) => s.name).join(); };
      out.two = two(c); out.smith = two('Smith Calf Raise');
      db.machine = { [c]: 'discos' }; out.calfKg = dropWeight(c, 40); out.twoDisc = two(c); db.machine = {};
      const el = document.createElement('div');
      const cardHtml = () => { const dr = getDraft(tueIso, 2), i = p2.days[2].findIndex((s) => s.name === curl); el.innerHTML = exerciseCard(p2.days[2][i], dr.entries[i], null, { draft: dr, slots: p2.days[2] }); return el; };
      out.ask = cardHtml().querySelectorAll('[data-action="machine"]').length;
      setMachine(curl, 'pino');
      out.pino = drops(getDraft(tueIso, 2));
      cardHtml(); out.askAfter = el.querySelectorAll('[data-action="machine"]').length; out.select = (el.querySelector('[data-machine]') || {}).value;
      setMachine(curl, 'discos');
      out.discos = drops(getDraft(tueIso, 2)); out.discosPlan = names(getPlan(idx), 2);
      cardHtml(); out.tip = /discos mais pequenos por fora/.test(el.textContent);
      out.labels = [...el.querySelectorAll('[data-drop-label]')].map((x) => x.textContent);
      out.kg = [...el.querySelectorAll('.set.drop [data-field="w"]')].map((x) => x.placeholder);
      out.plates = [100, 60, 40, 20, 10, 2.5].map((w) => dropWeight(curl, w));
      out.stored = JSON.parse(localStorage.getItem(STORAGE_KEY)).machine[curl];
      setMachine(curl, 'pino'); out.back = names(getPlan(idx), 2); out.pinKg = dropWeight(curl, 60);
      cardHtml(); out.tipPino = /discos mais pequenos por fora/.test(el.textContent);
      // 45° hyperextension a seguir ao leg curl: não bloqueia o dropset
      const hy = p2.days[2].map((s) => s.name);
      out.hyper = hy.indexOf('45° Hyperextension') > hy.indexOf(curl) && dropIsLast(p2.days[2], p2.days[2][hy.indexOf(curl)]);
      db.overrides = {}; db.drafts = {};

      // 200 planos em que metade das máquinas são de discos: dropset sempre no leg curl e na leg extension, e o 2.º nos gémeos
      const M = LIBRARY.filter((e) => e.equip === 'Máquina').map((e) => e.name);
      const bad = []; let tue = 0, fri = 0, disc = 0, calves = 0; const N = 200;
      for (let k = 0; k < N; k++) {
        db.machine = Object.fromEntries(M.map((n) => [n, Math.random() < 0.5 ? 'discos' : 'pino']));
        const p = generatePlan(1 + (k % 3));
        if (!planIsValid(p)) bad.push('plano inválido');
        for (const d of [1, 2, 3, 4, 5]) for (const s of p.days[d].filter((x) => x.drop)) {
          if (db.machine[s.name] === 'discos') disc++;
          if (calf(s.name)) { calves++; if (![2, 5].includes(d)) bad.push(`${DIAS[d]}: ${s.name}`); continue; }
          if (d === 2) { tue++; if (!/Leg Curl/.test(s.name)) bad.push(`terça: ${s.name}`); }
          if (d === 5) { fri++; if (!/Leg Extension/.test(s.name)) bad.push(`sexta: ${s.name}`); }
        }
        for (const d of [2, 5]) if (!calfOk(p, d)) bad.push(`${DIAS[d]}: gémeos errados`);
        if (!names(p, 2)) bad.push('terça sem dropset');
        if (!names(p, 5)) bad.push('sexta sem dropset');
      }
      out.gen = { bad: [...new Set(bad)].slice(0, 5), nbad: bad.length, tue, fri, disc, calves, N };
      db.machine = {}; save();
      return out;
    });
    check(q.mig.rules === 17 && q.mig.same, 'Plano em curso: mesmos exercícios, ordem e séries, só mudam os dropsets');
    check(q.mig.tue === q.mig.lastCurl, `Terça: dropset no último leg curl (${q.mig.tue})`);
    check(/Leg Extension/.test(q.mig.fri), `Sexta: dropset na leg extension (${q.mig.fri})`);
    check(q.ask === 2 && q.unknown.join() === q.mig.lastCurl, 'Máquina sem resposta: o cartão pergunta e o dropset já aparece');
    check(q.pino.join() === q.mig.lastCurl && q.askAfter === 0 && q.select === 'pino', '«De pino»: aparece o dropset, não volta a perguntar e dá para mudar no cartão');
    check(q.discos.join() === q.mig.lastCurl && q.discosPlan === q.mig.lastCurl && q.stored === 'discos', '«De discos»: fica guardado e o dropset mantém-se');
    check(q.tip && !q.tipPino, 'Dica dos discos mais pequenos por fora só nas máquinas de discos');
    check(q.kg.join() === '30,20' && /tira 5 kg de cada lado/.test(q.labels[0]) && /tira 5 kg de cada lado/.test(q.labels[1]), `40 kg em discos: ${q.kg.join(' → ')} kg (${q.labels.join(' | ')})`);
    check(JSON.stringify(q.plates) === '[80,40,30,15,7.5,null]' && q.pinKg === 45, `Discos inteiros: 100, 60, 40, 20, 10, 2,5 kg → ${JSON.stringify(q.plates)}; 60 kg de pino → ${q.pinKg}`);
    check(q.hyper, 'A 45° hyperextension a seguir ao leg curl não bloqueia o dropset');
    check(q.back === q.mig.lastCurl, 'Mudar outra vez para «de pino»: o dropset continua');
    check(q.mig.calf, 'Plano em curso: gémeos com dropset na terça e na sexta (menos no Smith)');
    check(q.calves.length === 3 && !q.calves.includes('Smith Calf Raise'), `Gémeos que podem ter dropset: ${q.calves.join(', ')}`);
    check(q.two === 'Lever Seated Leg Curl,Lever Seated Calf Raise' && q.twoDisc === q.two && q.smith === 'Lever Seated Leg Curl', `Terça: ${q.two} (também com a máquina de discos); com gémeos no Smith só o leg curl`);
    check(q.calfKg === 30, `Gémeos em máquina de discos: 40 → ${q.calfKg} kg (tira 5 kg de cada lado)`);
    check(!q.gen.nbad && q.gen.tue === q.gen.N && q.gen.fri === q.gen.N && q.gen.disc > 0, `${q.gen.N} planos com metade das máquinas de discos: terça ${q.gen.tue}, sexta ${q.gen.fri}, gémeos ${q.gen.calves} dropsets (${q.gen.disc} em máquinas de discos) ${q.gen.bad.join('; ')}`);
    check(!errors.length, `Sem erros na página ${errors.join(' | ')}`);
  } catch (e) {
    ok = false; console.error(e);
  } finally {
    await browser.close();
    console.log(ok ? '\n✅ PASSOU' : '\n❌ FALHOU');
    process.exit(ok ? 0 : 1);
  }
})();
