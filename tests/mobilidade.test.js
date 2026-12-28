// Teste da mobilidade: aquecimento de pé, alongamentos, rotina da noite e Progresso.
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
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    page.on('pageerror', (e) => errors.push(e.message));
    await page.clock.setFixedTime(new Date('2026-12-16T10:00:00')); // quarta: à segunda, a noite marcada mais abaixo caía no próprio dia
    await page.goto(APP);
    const r = await page.evaluate(() => {
      const BAD_POSTURE = ['Abraço às costas', 'Postura da criança', 'Joelhos ao peito', 'Isquiotibiais sentado', 'Thread the needle', 'Ombro com braço cruzado', 'Borboleta'];
      const out = { pull: true, posture_ok: true, warm: true, stretch: true, night: true, fixed: true, changes: 0, sameAsYesterday: 0, posture: {}, postureN: {} };
      const want = {
        1: ['Deslocamentos de ombro com elástico', 'Rotação externa com elástico', 'Flexões escapulares na parede ou no banco'],
        4: ['Retrações escapulares na barra', 'Band pull-aparts', 'Rotações torácicas de pé'],
        5: ['Balanços de perna (frente e lado)', 'Agachamento com peso do corpo', 'Mobilidade de tornozelo de pé'],
      };
      want[3] = want[1]; want[2] = want[5];
      for (let k = 0; k < 20; k++) {
        const plan = generatePlan(1);
        for (const d of [1, 2, 3, 4, 5]) {
          if (plan.warmup[d].join() !== want[d].join()) out.warm = false;
          const { prim } = dayMuscles(plan.days[d]);
          const xs = plan.stretch[d].map((n) => STRETCHES.find((x) => x.name === n));
          const secs = xs.reduce((t, x) => t + stretchSecs(x), 0);
          if (!xs.length || secs > 240 || secs < 150 || !xs.every((x) => x.target.some((m) => prim.has(m)) || x.target.some((m) => ['forearms', 'glutes'].includes(m)))) { out.stretch = false; out.bad = [d, plan.stretch[d], secs]; }
          // Pull: nunca tríceps nem peito; dorsais, bíceps e deltoide posterior sempre
          if (d === 4) {
            const t = xs.flatMap((x) => x.target);
            if (t.includes('triceps') || t.includes('chest') || !['lats', 'biceps', 'rear'].every((m) => t.includes(m))) { out.pull = false; out.badPull = plan.stretch[d]; }
          }
          if (xs.some((x) => BAD_POSTURE.includes(x.name))) { out.posture_ok = false; out.badP = plan.stretch[d]; }
        }
      }
      const base = todayIso();
      out.mins = [];
      for (let d = 0; d < 30; d++) {
        const iso = addDays(base, d), list = nightRoutine(iso), prev = nightRoutine(addDays(iso, -1));
        const m = nightMins(list); out.mins.push(m);
        if (list.length !== 13 || m < 15 || m > 25) out.night = false;
        if (list.some((x) => BAD_POSTURE.includes(x.name))) { out.posture_ok = false; out.badP = list.filter((x) => BAD_POSTURE.includes(x.name)).map((x) => [x.name, x.cat, iso]); }
        const names = list.map((x) => x.name);
        if (!['Open books', 'Cat-cow', 'Rotação torácica com a mão na nuca', '90/90 de anca', 'Círculos de anca em quatro apoios'].every((n) => names.includes(n))) out.fixed = false;
        const cats = list.map((x) => x.cat).join();
        // (uma zona já toda feita no ginásio desse dia passa a 'outra', ver o teste mais abaixo)
        if (!/^toracica,toracica,toracica,anca,anca,posteriores,posteriores,(flexores|outra),(peito|outra),(dorsais|outra),postura,postura,postura$/.test(cats)) { out.fixed = false; out.badCats = [iso, cats]; }
        const HAMS = ['Pike stretch sentado', 'Elevações de pernas sentado', 'Posteriores deitado com toalha'];
        const hams = names.filter((n) => HAMS.includes(n));
        if (hams.length !== 2) out.badHams = [iso, hams];
        hams.forEach((n) => { (out.hams ||= {})[n] = (out.hams[n] || 0) + 1; });
        const post = list.filter((x) => x.cat === 'postura');
        out.postureN[post.length] = (out.postureN[post.length] || 0) + 1;
        if (d < 14) post.forEach((x) => { out.posture[x.name] = (out.posture[x.name] || 0) + 1; });
        if (post.some((x) => !x.secs || !x.desc)) out.fixed = false;
        if (names.join() === prev.map((x) => x.name).join()) out.sameAsYesterday++;
        if (d && names.join() !== nightRoutine(addDays(iso, -1)).map((x) => x.name).join()) out.changes++;
      }
      // Plano em curso com as rotinas antigas passa para as novas
      const p = getPlan(planIndex());
      p.routinesV = 2; p.warmup[1] = ['Open books', 'Wall slides', '90/90 de anca', 'Círculos de braços'];
      p.stretch[1] = ['Isquiotibiais sentado', 'Flexor da anca ajoelhado', 'Alongamento de peito na porta', 'Bíceps na parede', 'Cobra'];
      getPlan(planIndex());
      // alongamentos novos: todos da lista atual e 2,5–4 min (o nº de exercícios varia: 30 s ou 2×30 s cada)
      const newS = p.stretch[1].map((n) => STRETCHES.find((x) => x.name === n));
      const newSecs = newS.every(Boolean) ? newS.reduce((t, x) => t + stretchSecs(x), 0) : 0;
      out.migrated = p.warmup[1].join() === want[1].join() && newSecs >= 150 && newSecs <= 240 && p.routinesV === ROUTINES_VERSION;
      // Progresso: dias de mobilidade contam a rotina da noite
      const mon = isoDate(mondayOf(new Date()));
      db.night[mon] = { done: [true] };
      db.sessions.push({ id: 't', date: addDays(mon, 1), dow: 2, entries: [], warmup: 2, stretch: 0 });
      out.days = mobilityCard().match(/<b>(\d)\/7<\/b>/)[1];
      out.rir = /O que é o RIR/.test(document.body.innerHTML);
      // Dias de treino: a noite não repete o aquecimento nem os alongamentos do ginásio
      out.overlap = []; out.gymDays = 0;
      for (let d = -7; d < 28; d++) {
        const iso = addDays(base, d), gym = gymRoutineNames(iso);
        if (gym.size) out.gymDays++;
        const rep = nightRoutine(iso).filter((x) => nightNames(x).some((n) => gym.has(n)));
        if (rep.length) out.overlap.push([iso, rep.map((x) => x.name)]);
      }
      // Zona toda feita no ginásio → alternativa de outra zona
      const flex = new Set(NIGHT_ROUTINE.filter((x) => x.cat === 'flexores').map((x) => x.name));
      const alt = pickNight(dayNum(base), new Set(), flex);
      out.other = alt[7].cat === 'outra' && !alt.some((x) => flex.has(x.name));
      // Exemplo: peito na porta no ginásio → outro de peito/ombros à noite
      const door = pickNight(dayNum(base), new Set(), new Set(['Alongamento de peito na porta']));
      out.door = door[8].cat === 'peito' && door[8].name !== 'Alongamento de peito na porta';
      // Postura: band pull-aparts no aquecimento de Pull → à noite outros de postura
      const band = pickNight(dayNum(base), new Set(), new Set(['Band pull-aparts']));
      const all = Array.from({ length: 30 }, (_, k) => pickNight(dayNum(base) + k, new Set(), new Set(['Band pull-aparts'])));
      out.band = all.every((l) => !l.some((x) => x.name === 'Band pull-aparts') && l.filter((x) => x.cat === 'postura').length >= 2) && band.length >= 9;
      return out;
    });
    check(r.pull, `Pull: alonga dorsais, bíceps e deltoide posterior, nunca tríceps nem peito ${r.badPull ? JSON.stringify(r.badPull) : ''}`);
    check(r.posture_ok, `Postura curvada: nada que arredonde as costas ou afaste as omoplatas (ginásio e noite) ${r.badP ? JSON.stringify(r.badP) : ''}`);
    check(r.warm, 'Aquecimento: os 3 exercícios de pé de cada tipo de dia (Upper/Push, Pull, Lower/Legs)');
    check(r.stretch, `Alongamentos do fim: 2–4 min, só músculos trabalhados ${r.bad ? JSON.stringify(r.bad) : ''}`);
    check(r.night, `Rotina da noite: 13 exercícios, 15–25 min (${Math.min(...r.mins)}–${Math.max(...r.mins)} min)`);
    check(r.fixed, `Rotina da noite: torácica e anca fixas + 2 de posteriores/compressão, flexores, peito/ombros, dorsais e 3 de postura ${r.badCats ? JSON.stringify(r.badCats) : ''}`);
    check(!r.badHams && Object.keys(r.hams).length === 3, `Posteriores/compressão: 2 dos 3 todas as noites, a rodar ${JSON.stringify(r.badHams || r.hams)}`);
    check(Object.keys(r.posture).length === 9, `Postura: os 9 exercícios rodam em 2 semanas ${JSON.stringify(r.posture)}`);
    check(!r.postureN[2] && r.postureN[3] === 30, `Postura: 3 por noite (${JSON.stringify(r.postureN)})`);
    check(r.sameAsYesterday === 0 && r.changes === 29, 'Rotina da noite muda de dia para dia');
    check(r.migrated, 'Plano em curso passa para o aquecimento e alongamentos novos');
    check(r.days === '2', `Progresso conta a rotina da noite nos dias de mobilidade (${r.days}/7)`);
    check(!r.rir, 'Sem a explicação do RIR');
    check(r.gymDays > 0 && !r.overlap.length, `Noite sem repetir o ginásio do dia (${r.gymDays} dias de treino) ${JSON.stringify(r.overlap)}`);
    check(r.other, 'Zona toda feita no ginásio: a noite escolhe outra zona');
    check(r.door, 'Peito na porta no ginásio: à noite outro de peito/ombros');
    check(r.band, 'Band pull-aparts no aquecimento do dia: à noite outros exercícios de postura');

    // Separador Noite: marcar um exercício e ver o contador
    await page.click('.tabbar button[data-tab="noite"]');
    await page.waitForSelector('#view-noite .night-card .routine');
    const total = await page.evaluate(() => nightRoutine(todayIso()).length);
    const before = await page.textContent('#view-noite .night-card .small b');
    await page.click('#view-noite .night-card .routine .tick');
    const after = await page.textContent('#view-noite .night-card .small b');
    check(before === `0/${total}` && after === `1/${total}`, `Separador Noite: marcar feito (${before} → ${after})`);
    const names1 = await page.$$eval('#view-noite .night-card .routine b', (bs) => bs.map((b) => b.textContent).join());
    await page.click('#view-noite .night-card [data-action="night-skip"] >> nth=0');
    const sk = await page.evaluate(() => ({ txt: document.querySelector('#view-noite .night-card p.small:not(.muted)').textContent, cls: document.querySelectorAll('#view-noite .night-card .routine.skipped').length, st: db.night[todayIso()] }));
    check(new RegExp(`^1/${total} feitos · 1 saltado`).test(sk.txt) && sk.cls === 1 && !sk.st.done.filter(Boolean).includes(undefined) && sk.st.done.filter(Boolean).length === 1, `Saltar não conta como feito (${sk.txt})`);
    const names2 = await page.$$eval('#view-noite .night-card .routine b', (bs) => bs.map((b) => b.textContent).join());
    check(names1 === names2 && sk.st.names.join() === names1, 'Lista da noite fica fixa depois de começar');
    await (await page.$('#view-noite .night-card')).screenshot({ path: path.resolve(__dirname, 'noite.png') });
    // Fim de semana: descanso com botão para a rotina da noite
    await page.click('.tabbar button[data-tab="treino"]');
    await page.click('[data-action="pick-day"][data-dow="6"]');
    const rest = await page.$('#view-treino button[data-tab="noite"]');
    check(!!rest, 'Sábado/domingo: descanso com botão para a rotina da noite');
    await rest.click();
    check(!(await page.isHidden('#view-noite')), 'O botão abre o separador Noite');
    // Dia de treino: aquecimento com 3 exercícios
    await page.click('.tabbar button[data-tab="treino"]');
    await page.click('[data-action="pick-day"][data-dow="1"]');
    const n = await page.$$eval('#view-treino .routine-card', (cs) => cs.find((c) => /Aquecimento/.test(c.textContent)).querySelectorAll('.routine').length);
    check(n === 3, `Treino de segunda: aquecimento com ${n} exercícios`);
    const card = await page.$$('#view-treino .routine-card');
    await card[0].screenshot({ path: path.resolve(__dirname, 'aquecimento.png') });
  } finally { await browser.close(); }
  if (errors.length) { console.log('Erros:', errors); ok = false; }
  console.log(ok ? '\n✅ PASSOU' : '\n❌ FALHOU');
  process.exit(ok ? 0 : 1);
})();
