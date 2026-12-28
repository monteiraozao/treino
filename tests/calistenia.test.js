// Teste da calistenia: progressões por níveis (L-sit no fim do treino, muscle-up em 2 partes,
// pino ao fim de semana), registo de reps/tempo, sugestão de subir de nível
// ao cumprir a meta em 2 sessões seguidas, volume semanal e fadiga/contexto
// nos pesos dos exercícios seguintes.
// Corre com:  node tests/calistenia.test.js   (precisa do Playwright)
const path = require('path');
const { chromium, devices } = require('playwright');

const APP = 'file://' + path.resolve(__dirname, '..', 'index.html');
let ok = true;
const check = (cond, msg) => { console.log(`${cond ? '✓' : '✗'} ${msg}`); if (!cond) ok = false; };

// Abre a app num dia fixo (hora local)
async function open(browser, day) {
  const ctx = await browser.newContext({ ...devices['iPhone 13'] });
  const page = await ctx.newPage();
  page.errors = []; page.on('pageerror', (e) => page.errors.push(e.message));
  page.on('dialog', (d) => d.accept());
  await page.clock.setFixedTime(new Date(`${day}T10:00:00`));
  await page.goto(APP);
  return page;
}

(async () => {
  const browser = await chromium.launch();
  const pages = [];
  try {
    // ---------------- 1. Onde aparece e volume ----------------
    let page = await open(browser, '2026-12-15'); pages.push(page); // terça: Lower
    const a = await page.evaluate(() => {
      const plan = getPlan(planIndex());
      const days = Object.fromEntries([1, 2, 3, 4, 5].map((d) => [d, caliOfDay(d).map((c) => c.key)]));
      const withCali = weeklyVolume(plan);
      const noCali = Object.fromEntries(Object.keys(VOL_GROUPS).map((g) => [g, 0]));
      for (const d of [1, 2, 3, 4, 5]) for (const s of plan.days[d]) for (const [g, c] of Object.entries(exerciseVolume(s.name))) noCali[g] += c * s.sets;
      const diff = Object.fromEntries(Object.keys(withCali).map((g) => [g, withCali[g] - noCali[g]]).filter(([, v]) => v));
      ui.dow = 2; render();
      const cardOrder = () => [...document.querySelectorAll('#view-treino > .card, #view-treino > article')].map((c) => {
        const h = c.querySelector('h2') ? c.querySelector('h2').textContent : '';
        return c.classList.contains('cali-card') ? 'cali' : /Aquecimento/.test(h) ? 'aquec' : /Alongamentos/.test(h) ? 'along' : c.classList.contains('ex') ? 'ex' : 'outro';
      }).filter((x) => x !== 'outro').join(',').replace(/(ex,)+ex/, 'ex…');
      const tue = { order: cardOrder(), rows: document.querySelectorAll('.cali-card .cali-set').length, txt: document.querySelector('.cali-card').textContent };
      ui.dow = 5; render();
      const fri = { order: cardOrder(), txt: document.querySelector('.cali-card').textContent, core: plan.days[5].filter((s) => (exOf(s).groups || []).includes('core_stab')).map((s) => s.name),
        coreTue: plan.days[2].filter((s) => (exOf(s).groups || []).includes('core_stab')).length,
        prior: [2, 5].flatMap((d) => plan.days[d].map((s, i) => caliPrior(d, plan.days[d].map((x) => x.name), i))).reduce((t, x) => t + x, 0),
        planTxt: (() => { ui.tab = 'plano'; render(); const t = document.querySelector('#view-plano').textContent; ui.tab = 'treino'; render(); return t; })() };
      ui.dow = 1; render();
      const mon = !!document.querySelector('.cali-card');
      const vol = Object.entries(withCali).filter(([g, n]) => n > 20 || n < ({ Glúteos: 0, Gémeos: 6, Core: 6 }[g] ?? 10));
      return { days, diff, tue, fri, mon, vol, bic4: plan.days[4].filter((s) => isBiceps(exOf(s))).length, sets: [2, 3, 4, 5].map((d) => plan.days[d].reduce((t, s) => t + s.sets, 0) + caliSetsOf(d)) };
    });
    check(a.days[2].join() === 'lsit' && a.days[3].join() === 'mu_push' && a.days[4].join() === 'mu_pull' && a.days[5].join() === 'lsit' && !a.days[1].length,
      `L-sit ter/sex, muscle-up a empurrar qua, a puxar qui (${JSON.stringify(a.days)})`);
    check(a.tue.order === 'aquec,ex…,cali,along', `Terça: L-sit no FIM, depois do último exercício e antes dos alongamentos (${a.tue.order})`);
    check(a.fri.order === 'aquec,ex…,cali,along' && /no fim/.test(a.fri.txt) && /agachamento/.test(a.fri.txt), `Sexta: L-sit no fim, antes dos alongamentos (${a.fri.order})`);
    check(!a.fri.core.length && !a.fri.coreTue, `L-sit substitui o core: sem exercício de core na terça nem na sexta (${a.fri.core.join(', ')})`);
    check(a.fri.prior === 0, 'O L-sit (no fim) não conta na fadiga de nenhum exercício de terça/sexta');
    check(/No fim do treino \(antes dos alongamentos\): L-sit/.test(a.fri.planTxt) && /Logo a seguir ao 1.º press de peito \(2.ª pressão\): Muscle-up · empurrar/.test(a.fri.planTxt) && /Antes do treino: Muscle-up · puxar/.test(a.fri.planTxt), 'Separador Plano: L-sit «no fim do treino», dips «a seguir ao press», pull-ups explosivos «antes do treino»');
    check(a.tue.rows === 3 && /Suporte de braços esticados/.test(a.tue.txt) && /3 × 20 s/.test(a.tue.txt) && /Meta para subir/.test(a.tue.txt), 'Terça: L-sit nível 1, suporte de braços esticados 3 × 20 s, com meta para subir');
    check(!a.mon, 'Segunda: sem calistenia');
    check(a.diff.Core === 6 && a.diff.Peito === 3 && a.diff.Tríceps === 6 && a.diff.Costas === 3 && a.diff.Bíceps === 3, `Volume semanal conta a calistenia ${JSON.stringify(a.diff)}`);
    check(a.sets.every((n) => n >= 15 && n <= 21), `Séries com calistenia (ter/qua/qui/sex): ${a.sets.join(' / ')}`);
    check(!a.vol.length, `Volume semanal com calistenia dentro dos 10–20 por músculo ${JSON.stringify(a.vol)}`);
    check(a.bic4 === 1, 'Quinta: 1 só exercício de bíceps (o 2.º saiu para a calistenia)');

    // ---------------- 2. Registo e subir de nível (2 sessões seguidas) ----------------
    await page.evaluate(() => { ui.dow = 2; render(); });
    for (let j = 0; j < 3; j++) {
      await page.fill(`.cali-set[data-cali="lsit"][data-j="${j}"] input`, j === 2 ? '22' : '20');
      await page.click(`.cali-set[data-cali="lsit"][data-j="${j}"] [data-action="cali-tick"]`);
    }
    await page.click('[data-cali-block="lsit"] [data-action="cali-posture"]');
    await page.click('[data-action="finish"]');
    const b = await page.evaluate(() => {
      const s = db.sessions.find((x) => x.date === todayIso());
      const one = caliStatus('lsit');
      // 2.ª sessão seguida (sexta), também com a meta cumprida
      const d = getDraft('2026-12-18', 5);
      d.cali.lsit.sets.forEach((x) => { x.v = '20'; x.done = true; });
      d.cali.lsit.posture = true;
      const s2 = finishWorkout(d);
      return { cali: s && s.cali, oneReady: one.ready, two: caliStatus('lsit').ready, changes: s2.changes };
    });
    check(b.cali && b.cali[0].key === 'lsit' && b.cali[0].sets.join() === '20,20,22' && b.cali[0].met, `Fica no histórico: ${JSON.stringify(b.cali)}`);
    check(!b.oneReady && b.two, 'Meta cumprida 1 vez: ainda não; 2 sessões seguidas: sugere subir');
    check(b.changes.some((c) => /L-sit.*Tuck sit/.test(c)), `Resumo do treino avisa: ${b.changes.join('; ')}`);
    await page.evaluate(() => { ui.dow = 5; render(); }); // (a terça de hoje já está feita: vê na sexta)
    const hint = await page.textContent('[data-cali-block="lsit"] .hint-up');
    check(/Tuck sit/.test(hint), `Cartão sugere o nível seguinte: «${hint.trim()}»`);
    await page.click('[data-cali-block="lsit"] .hint-up [data-action="cali-level"]');
    const lvl = await page.evaluate(() => ({ level: caliLevel('lsit'), txt: document.querySelector('[data-cali-block="lsit"] h3').textContent, ready: caliStatus('lsit').ready }));
    check(lvl.level === 1 && /Tuck sit/.test(lvl.txt) && /3 × 15 s/.test(lvl.txt) && !lvl.ready, `Subiu para o nível 2: ${lvl.txt}`);
    // Falhar a meta numa das 2 → não sugere
    const c = await page.evaluate(() => {
      db.caliLog.lsit.push({ date: '2026-12-22', level: 1, sets: [15, 15, 15], met: true }, { date: '2026-12-25', level: 1, sets: [15, 12, 10], met: false });
      return caliStatus('lsit').ready;
    });
    check(!c, 'Meta falhada na última sessão: não sugere subir');

    // ---------------- 3. Muscle-up completo só com as 2 partes no último nível ----------------
    const m = await page.evaluate(() => {
      db.cali.mu_pull = 3; db.cali.mu_push = 0;
      db.caliLog.mu_pull = [{ date: '2026-12-04', level: 3, sets: [3, 3, 3], met: true }, { date: '2026-12-11', level: 3, sets: [3, 3, 4], met: true }];
      const st = caliStatus('mu_pull');
      const err = caliSetLevel('mu_pull', 4);
      const html = caliBlock('mu_pull', { level: 3, sets: [{ v: '', done: false }] }, 'gym', todayIso());
      db.cali.mu_push = 1;
      const st2 = caliStatus('mu_pull');
      const err2 = caliSetLevel('mu_pull', 4);
      const r = { blocked: !!st.blocked && st.ready, err, html: /só quando muscle-up · empurrar/.test(html), free: !st2.blocked && st2.ready, err2, now: caliLvl('mu_pull').name };
      db.cali = {}; db.caliLog = {};
      return r;
    });
    check(m.blocked && m.err && m.html, `Negativos cumpridos mas empurrar no nível 1: muscle-up bloqueado («${m.err}»)`);
    check(m.free && !m.err2 && m.now === 'Muscle-up completo', 'Com dips com transição (último nível de empurrar): muscle-up completo desbloqueado');
    check(!page.errors.length, `Sem erros na página ${page.errors.join(' | ')}`);

    // ---------------- 4. Fadiga: dips a seguir ao press, antes do fly e dos tríceps ----------------
    page = await open(browser, '2026-12-16'); pages.push(page); // quarta: Push
    const f = await page.evaluate(() => {
      const plan = getPlan(planIndex());
      // Da última vez sem calistenia antes (só o contexto do próprio treino), 40 kg em tudo
      const names = plan.days[3].map((s) => s.name), ref = (i) => priorSets(names, i, (j) => plan.days[3][j].sets);
      db.sessions = [{ id: 'a', date: '2026-12-09', dow: 3, dayName: 'Push', plan: 1, entries: plan.days[3].map((s, i) => ({ exercise: s.name, role: s.role, sets: [{ w: 40, r: s.repMax, rir: 2 }], pos: i + 1, prior: ref(i), next: 40 })), changes: [], prs: [] }];
      db.exercises = Object.fromEntries(plan.days[3].map((s, i) => [s.name, { next: 40, below: 0, ctx: { prior: ref(i), pos: i + 1 } }]));
      db.drafts = {}; save(); ui.dow = 3; render();
      const d = getDraft(todayIso(), 3), slots = daySlots(3);
      const press = 0, tri = slots.findIndex((s) => isTriOverhead(exOf(s))), lat = slots.findIndex((s) => isLateral(exOf(s)));
      const out = { pressW: d.entries[press].sets[0].w, pressNote: d.entries[press].ctxNote, triW: d.entries[tri].sets[0].w, latW: d.entries[lat].sets[0].w, flyW: d.entries[1].sets[0].w, flyNote: d.entries[1].ctxNote, flyName: slots[1].name, triName: slots[tri].name };
      // Faz os dips e o press com menos reps do que o mínimo: não conta como falha
      d.cali.mu_push.sets.forEach((x) => { x.v = '8'; x.done = true; });
      d.entries.forEach((e, i) => e.sets.forEach((s) => { s.w = '38'; s.r = i <= 1 ? String(slots[i].repMin - 1) : String(slots[i].repMax); s.rir = 1; s.done = true; }));
      const ses = finishWorkout(d);
      const st = db.exercises[slots[1].name];
      out.prior = ses.entries[press].prior; out.flyPrior = ses.entries[1].prior; out.caliPrior = ses.cali[0].prior; out.hint = st.hint; out.below = st.below; out.next = st.next;
      return out;
    });
    const kg = (x) => parseFloat(String(x).replace(',', '.'));
    check(f.pressW === '40' && !f.pressNote, `Press de peito, antes dos dips: mantém ${f.pressW} kg`);
    check(kg(f.flyW) >= 36 && kg(f.flyW) <= 38 && /da calistenia/.test(f.flyNote || ''), `${f.flyName} depois dos dips: ${f.flyW} kg em vez de 40 («${f.flyNote}»)`);
    check(kg(f.triW) >= 36 && kg(f.triW) <= 38, `${f.triName} (tríceps) também 5% abaixo: ${f.triW} kg`);
    check(f.latW === '40', `Elevação lateral (ombro só ½ nos dips): mantém ${f.latW} kg`);
    check(f.prior === 0 && f.flyPrior === 7 && f.caliPrior === 4 && f.hint && f.hint.type === 'warn' && /fadiga do contexto/.test(f.hint.text) && f.below === 0 && f.next === 38,
      `Menos reps depois dos dips não conta como falha: «${f.hint && f.hint.text}»`);
    // Resumo do dia com a calistenia
    const sm = await page.evaluate(() => { db.drafts = {}; db.sessions = db.sessions.filter((x) => x.date !== todayIso()); return summaryText(daySummary(3)); });
    check(/Muscle-up · empurrar: Dips na barra direita: 3×8/.test(sm), 'Resumo do dia inclui a calistenia');
    await page.evaluate(() => { db.drafts = {}; ui.dow = 3; render(); });
    await (await page.$('.cali-card')).screenshot({ path: path.resolve(__dirname, 'calistenia.png') });
    check(!page.errors.length, `Sem erros na página ${page.errors.join(' | ')}`);

    // ---------------- 4b. Quinta: pull-ups explosivos antes da puxada, remada e bíceps ----------------
    page = await open(browser, '2026-12-17'); pages.push(page); // quinta: Pull
    const q = await page.evaluate(() => {
      const plan = getPlan(planIndex()), slots = plan.days[4];
      // Histórico antigo SEM contexto guardado (como os treinos antes da calistenia)
      db.sessions = [{ id: 'q', date: '2026-12-10', dow: 4, dayName: 'Pull', plan: 1, entries: slots.map((s) => ({ exercise: s.name, role: s.role, sets: [{ w: 50, r: s.repMax, rir: 2 }] })), changes: [], prs: [] }];
      db.exercises = Object.fromEntries(slots.map((s) => [s.name, { next: 50, below: 0 }]));
      db.drafts = {}; save(); ui.dow = 4; render();
      const d = getDraft(todayIso(), 4);
      const first = d.entries[0], bi = d.entries[slots.findIndex((s) => isBiceps(exOf(s)))], rear = d.entries[slots.findIndex((s) => isRearDelt(exOf(s)))];
      const out = { order: [...document.querySelectorAll('#view-treino > .card, #view-treino > article')].map((c) => (c.classList.contains('cali-card') ? 'cali' : c.classList.contains('ex') ? 'ex' : /Aquecimento/.test(c.textContent) ? 'aquec' : '')).filter(Boolean).slice(0, 3).join(),
        first: first.sets[0].w, firstName: slots[0].name, note: first.ctxNote, bi: bi.sets[0].w, rear: rear.sets[0].w };
      d.cali.mu_pull.sets.forEach((x) => { x.v = '5'; x.done = true; });
      d.entries.forEach((e, i) => e.sets.forEach((x) => { x.w = '47,5'; x.r = String(slots[i].repMin - 1); x.rir = 1; x.done = true; }));
      const ses = finishWorkout(d);
      const st = db.exercises[slots[0].name], stb = db.exercises[bi.exercise];
      out.hint = st.hint && st.hint.text; out.below = st.below; out.next = st.next; out.biBelow = stb.below;
      out.cali = ses.entries[0].cali;
      return out;
    });
    check(q.order === 'aquec,cali,ex', `Quinta: pull-ups explosivos logo depois do aquecimento (${q.order})`);
    check(q.first === '47,5' && /da calistenia/.test(q.note || ''), `1.º composto (${q.firstName}) 5% abaixo mesmo sem contexto antigo: ${q.first} kg («${q.note}»)`);
    check(q.bi !== '50', `Bíceps também mais leve depois dos pull-ups explosivos (${q.bi} kg)`);
    check(q.rear === '50', `Deltoide posterior (não é cansado pelos pull-ups): mantém ${q.rear} kg`);
    check(q.cali === 3 && q.below === 0 && q.biBelow === 0 && q.next === 47.5 && /fadiga da calistenia/.test(q.hint || ''), `Menos reps depois da calistenia não conta como falha: «${q.hint}»`);
    // Plano em curso com as regras antigas (2 bíceps na quinta): só tira o 2.º, o resto fica igual
    const mg = await page.evaluate(() => {
      const idx = planIndex(), plan = db.plans[idx];
      plan.days[4].push({ id: uid(), name: 'Hammer Curl', role: 'volume', sets: 2, repMin: 12, repMax: 15, drop: true });
      plan.rules = 12; db.drafts = {}; save();
      const before = [1, 2, 3, 5].map((d) => plan.days[d].map((s) => s.name).join()).join('|');
      const p = getPlan(idx);
      return { rules: p.rules, same: before === [1, 2, 3, 5].map((d) => p.days[d].map((s) => s.name).join()).join('|'), hammer: p.days[4].some((s) => s.name === 'Hammer Curl'), valid: planIsValid(p), drops: p.days[4].filter((s) => s.drop).map((s) => s.name) };
    });
    check(mg.rules === 18 && mg.same && !mg.hammer && mg.valid, `Plano em curso: só sai o 2.º bíceps da quinta, o resto fica (dropsets na quinta: ${mg.drops.join(', ')})`);
    // Plano em curso com as regras 13 (core na sexta + L-sit antes): só sai o core da sexta
    const m13 = await page.evaluate(() => {
      const idx = planIndex(), plan = db.plans[idx];
      plan.days[5].push({ id: uid(), name: 'Dead Bug', role: 'volume', sets: 2, repMin: 8, repMax: 12 });
      plan.rules = 13; db.drafts = {}; save();
      const before = [1, 2, 3, 4].map((d) => plan.days[d].map((s) => s.name).join()).join('|');
      const fri = plan.days[5].filter((s) => s.name !== 'Dead Bug').map((s) => s.name).join();
      const bad = dayProblems(5, plan.days[5]);
      const p = getPlan(idx);
      return { rules: p.rules, bad, same: before === [1, 2, 3, 4].map((d) => p.days[d].map((s) => s.name).join()).join('|') && fri === p.days[5].map((s) => s.name).join(), valid: planIsValid(p) };
    });
    check(m13.rules === 18 && m13.same && m13.valid && m13.bad.some((x) => /core deste dia é o L-sit/.test(x)), `Plano em curso (regras 13): só sai o core da sexta, o resto fica igual («${m13.bad.join('; ')}»)`);
    check(!page.errors.length, `Sem erros na página ${page.errors.join(' | ')}`);

    // ---------------- 5. Fim de semana: pino contra a parede no separador Noite ----------------
    page = await open(browser, '2026-12-19'); pages.push(page); // sábado
    await page.click('.tabbar button[data-tab="noite"]');
    await page.waitForSelector('#view-noite .cali-card');
    const h = await page.evaluate(() => {
      const cards = [...document.querySelectorAll('#view-noite > .card')].map((c) => c.querySelector('h2').textContent);
      return { first: cards[0], second: cards[1], txt: document.querySelector('#view-noite .cali-card').textContent, mins: nightMins(nightRoutine(todayIso())) };
    });
    check(/Pino contra a parede/.test(h.first) && /Rotina da noite/.test(h.second), `Sábado: pino antes da rotina da noite (${h.first} → ${h.second})`);
    check(/Aquecimento de pulsos/.test(h.txt) && /Prancha com pés na parede/.test(h.txt) && /3 × 20–30 s/.test(h.txt), 'Pino: 1 min de pulsos + nível 1 (prancha com pés na parede 3 × 20–30 s)');
    check(h.mins >= 15 && h.mins <= 22, `Rotina da noite continua com ${h.mins} min`);
    await page.click('#view-noite [data-action="wrist-tick"]');
    for (let j = 0; j < 3; j++) {
      await page.fill(`.cali-set[data-cali="hs"][data-j="${j}"] input`, '30');
      await page.click(`.cali-set[data-cali="hs"][data-j="${j}"] [data-action="cali-tick"]`);
    }
    const hs = await page.evaluate(() => ({ log: db.caliLog.hs, wrist: db.night[todayIso()].wrist }));
    check(hs.wrist && hs.log.length === 1 && hs.log[0].met && hs.log[0].sets.join() === '30,30,30', `Pino registado: ${JSON.stringify(hs.log)}`);
    await (await page.$('#view-noite .cali-card')).screenshot({ path: path.resolve(__dirname, 'pino.png') });
    check(!page.errors.length, `Sem erros na página ${page.errors.join(' | ')}`);
    // Num dia de semana não aparece
    page = await open(browser, '2026-12-17'); pages.push(page);
    await page.click('.tabbar button[data-tab="noite"]');
    check(!(await page.$('#view-noite .cali-card')), 'Quinta: sem pino no separador Noite');
  } finally {
    await browser.close();
  }
  console.log(ok ? '\n✅ PASSOU' : '\n❌ FALHOU');
  process.exit(ok ? 0 : 1);
})();
