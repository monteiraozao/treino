// Teste do «Dia mau»: botão no treino, no ecrã de treino concluído e no histórico;
// escolha do motivo; a sessão fica no histórico com a etiqueta mas NÃO conta para a
// progressão (não baixa pesos, não conta como falhado), nem para os recordes, nem
// para a «última vez»; a sugestão seguinte usa a última sessão normal; o registo da
// calistenia também não conta; o balanço do plano mostra quantos dias maus e porquê.
// Corre com:  node tests/diamau.test.js   (precisa do Playwright)
const path = require('path');
const { chromium, devices } = require('playwright');

const APP = 'file://' + path.resolve(__dirname, '..', 'index.html');
let ok = true;
const check = (cond, msg) => { console.log(`${cond ? '✓' : '✗'} ${msg}`); if (!cond) ok = false; };

(async () => {
  const browser = await chromium.launch();
  try {
    const ctx = await browser.newContext({ ...devices['iPhone 13'] });
    const page = await ctx.newPage();
    const errors = []; page.on('pageerror', (e) => errors.push(e.message));
    page.on('dialog', (d) => d.accept());
    await page.clock.setFixedTime(new Date('2026-12-21T10:00:00')); // segunda, semana 2 do plano 1
    await page.goto(APP);
    await page.addStyleTag({ content: '#toast, #petals { display: none !important; }' }); // capturas sem avisos nem pétalas

    // Plano 1 a começar a 14 dez; ajuda para fazer um treino numa data qualquer
    const A = await page.evaluate(() => {
      db.settings.startDate = '2026-12-14'; db.plans = {}; db.sessions = []; db.exercises = {}; db.drafts = {}; db.cali = {}; db.caliLog = {};
      save();
      window.doDay = (iso, dow, f, bad) => {
        const d = getDraft(iso, dow), slots = daySlots(dow, iso);
        d.entries.forEach((e, i) => e.sets.forEach((s) => Object.assign(s, f(i, slots[i]), { done: true })));
        if (bad) d.bad = bad;
        return finishWorkout(d);
      };
      const slots = daySlots(1, '2026-12-14');
      // Segunda 14: normal, 1.º exercício 50 kg no máximo das reps → sobe para 52,5
      doDay('2026-12-14', 1, (i, s) => (i === 0 ? { w: '50', r: String(s.repMax), rir: 2 } : { w: '20', r: String(s.repMax), rir: 2 }));
      window.stA = JSON.parse(JSON.stringify(db.exercises));
      return { ex0: slots[0].name, ex1: slots[1].name, next: db.exercises[slots[0].name].next };
    });
    check(A.next === 52.5, `Sessão normal: ${A.ex0} sobe para 52,5 kg (${A.next})`);

    // ---------------- 1. No treino: botão «Dia mau» + motivo ----------------
    await page.evaluate(() => { ui.dow = 1; render(); });
    check(await page.locator('.bad-card [data-action="bad-open"]').count() === 1, 'Treino: botão «Dia mau»');
    await page.click('.bad-card [data-action="bad-open"]');
    const reasons = await page.$$eval('.bad-card [data-action="bad-toggle"]', (b) => b.map((x) => x.textContent.trim()));
    check(['Comi mal', 'Dormi mal', 'Álcool', 'Doente', 'Stress/cansaço', 'Outro'].every((r) => reasons.some((x) => x.includes(r))), `Motivos: ${reasons.join(' | ')}`);
    // Vários motivos: dormi mal + álcool (a escolha fica aberta para juntar mais)
    await page.click('.bad-card [data-action="bad-toggle"][data-k="sono"]');
    await page.click('.bad-card [data-action="bad-toggle"][data-k="alcool"]');
    await page.click('.bad-card [data-action="bad-toggle"][data-k="comida"]');
    await page.click('.bad-card [data-action="bad-toggle"][data-k="comida"]'); // tirar outra vez
    const multi = await page.evaluate(() => ({ bad: getDraft(todayIso(), 1).bad, active: [...document.querySelectorAll('.bad-card .chip.active')].map((x) => x.dataset.k) }));
    check(multi.bad.join() === 'sono,alcool' && multi.active.join() === 'sono,alcool', `Vários motivos ao mesmo tempo, liga/desliga (${multi.bad.join(', ')})`);
    await (await page.$('.bad-card')).screenshot({ path: path.resolve(__dirname, 'diamau-motivos.png') });
    await page.click('.bad-card [data-action="bad-open"][data-id=""]'); // Feito
    const tag = await page.evaluate(() => ({ bad: getDraft(todayIso(), 1).bad, txt: document.querySelector('.bad-card').textContent }));
    check(/Dia mau/.test(tag.txt) && /Dormi mal/.test(tag.txt) && /Álcool/.test(tag.txt), `Treino marcado: ${tag.txt.replace(/\s+/g, ' ').trim().slice(0, 80)}…`);
    await (await page.$('.bad-card')).screenshot({ path: path.resolve(__dirname, 'diamau-treino.png') });

    // Treino mau: 40 kg e reps abaixo do mínimo no 1.º; mais peso nos outros (seriam recordes)
    await page.evaluate(() => {
      const d = getDraft(todayIso(), 1), slots = daySlots(1);
      d.entries.forEach((e, i) => e.sets.forEach((s) => Object.assign(s, i === 0 ? { w: '40', r: String(slots[0].repMin - 2), rir: 0 } : { w: '25', r: String(slots[i].repMax), rir: 2 }, { done: true })));
      save(); render();
    });
    await page.click('[data-action="finish"]');
    const B = await page.evaluate((ex0) => {
      const s = db.sessions.find((x) => x.date === todayIso());
      const next = getDraft('2026-12-28', 1);
      return {
        bad: s.bad, same: JSON.stringify(db.exercises) === JSON.stringify(stA), last: lastPerformance(ex0).date, best: bestOf(ex0).w,
        sug: next.entries[0].sets[0].w, banner: document.querySelector('.banner-done').textContent, trophies: document.querySelectorAll('.banner-done .pr-list').length,
        txt: summaryText(daySummary(1)),
      };
    }, A.ex0);
    check(B.bad.join() === 'sono,alcool', 'Sessão guardada no histórico com as etiquetas (dormi mal, álcool)');
    check(B.same, 'Não conta para a progressão: pesos, «falhado» e sugestões ficam como depois da última sessão normal');
    check(B.last === '2026-12-14' && B.best === 50, `«Última vez» e recordes ignoram o dia mau (última ${B.last}, recorde ${B.best} kg)`);
    check(B.sug === '52,5', `Treino seguinte: sugestão a partir da última sessão normal (${B.sug} kg, não 40 kg nem −10%)`);
    check(/Dia mau/.test(B.banner) && !B.trophies && /ficam como estavam/.test(B.banner), 'Ecrã de treino concluído: etiqueta, sem recordes nem mudanças de peso');
    check(/Dia mau \(dormi mal, álcool\): não conta para a progressão/.test(B.txt), 'Resumo do dia (texto) diz que foi um dia mau');
    await (await page.$('.banner-done')).screenshot({ path: path.resolve(__dirname, 'diamau-concluido.png') });

    // ---------------- 2. No ecrã de treino concluído: mudar os motivos ----------------
    await page.click('.banner-done [data-action="bad-open"]');
    await page.click('.banner-done [data-action="bad-toggle"][data-k="stress"]');
    await page.click('.banner-done [data-action="bad-toggle"][data-k="alcool"]');
    const B2 = await page.evaluate(() => ({ bad: db.sessions.find((x) => x.date === todayIso()).bad, same: JSON.stringify(db.exercises) === JSON.stringify(stA) }));
    check(B2.bad.join() === 'sono,stress' && B2.same, `Treino concluído: motivos mudados (${B2.bad.join(', ')}), continua a não contar`);
    // Tirar o último motivo = dia normal; voltar a marcar
    await page.click('.banner-done [data-action="bad-toggle"][data-k="sono"]');
    await page.click('.banner-done [data-action="bad-toggle"][data-k="stress"]');
    const B3 = await page.evaluate(() => ({ bad: db.sessions.find((x) => x.date === todayIso()).bad, same: JSON.stringify(db.exercises) === JSON.stringify(stA) }));
    check(!B3.bad && !B3.same, 'Sem motivos nenhuns: volta a ser um dia normal (conta)');
    // (a escolha continua aberta)
    await page.click('.banner-done [data-action="bad-toggle"][data-k="sono"]');
    await page.click('.banner-done [data-action="bad-toggle"][data-k="stress"]');
    await page.click('.banner-done [data-action="bad-open"][data-id=""]'); // Feito
    check(await page.evaluate(() => JSON.stringify(db.exercises) === JSON.stringify(stA)), 'Marcado outra vez: deixa de contar');

    // ---------------- 3. No histórico, depois: marcar e desmarcar ----------------
    const C = await page.evaluate((ex0) => {
      // Segunda 28: 52,5 kg com reps abaixo do mínimo → 1.ª vez abaixo (below 1, aviso)
      const before = JSON.parse(JSON.stringify(db.exercises));
      const s = doDay('2026-12-28', 1, (i, sl) => (i === 0 ? { w: '52,5', r: String(sl.repMin - 1), rir: 1 } : { w: '20', r: String(sl.repMax), rir: 2 }));
      window.before28 = before; window.after28 = JSON.parse(JSON.stringify(db.exercises));
      return { id: s.id, below: db.exercises[ex0].below, hint: (db.exercises[ex0].hint || {}).type };
    }, A.ex0);
    check(C.below === 1 && C.hint === 'warn', 'Sessão normal com reps abaixo: conta como falhado (below 1)');
    await page.click('.tabbar button[data-tab="progresso"]');
    await page.click(`details[data-hist="${C.id}"] summary`);
    await page.click(`details[data-hist="${C.id}"] [data-action="bad-open"]`);
    await page.click(`details[data-hist="${C.id}"] [data-action="bad-toggle"][data-k="alcool"]`);
    const D = await page.evaluate((id) => ({
      same: JSON.stringify(db.exercises) === JSON.stringify(before28), open: document.querySelector(`details[data-hist="${id}"]`).open,
      tag: document.querySelector(`details[data-hist="${id}"] summary`).textContent,
    }), C.id);
    check(D.same, 'Marcado depois, no histórico: a falha deixa de contar (pesos e avisos voltam ao de antes)');
    check(D.open && /Álcool/.test(D.tag), `Histórico mostra a etiqueta (${D.tag.replace(/\s+/g, ' ').trim()})`);
    await (await page.$(`details[data-hist="${C.id}"]`)).screenshot({ path: path.resolve(__dirname, 'diamau-historico.png') });
    await page.click(`details[data-hist="${C.id}"] [data-action="bad-set"][data-k=""]`); // a escolha continua aberta
    const E = await page.evaluate((id) => ({ bad: db.sessions.find((x) => x.id === id).bad, same: JSON.stringify(db.exercises) === JSON.stringify(after28) }), C.id);
    check(!E.bad && E.same, '«Afinal foi um dia normal»: volta a contar (below 1 outra vez)');
    await page.evaluate((id) => setSessionBad(db.sessions.find((x) => x.id === id), 'alcool'), C.id);

    // ---------------- 4. Calistenia num dia mau ----------------
    const F = await page.evaluate(() => {
      const d = getDraft('2026-12-15', 2);
      caliState(d, 'lsit').sets.forEach((x) => { x.v = '20'; x.done = true; });
      const s = doDay('2026-12-15', 2, (i, sl) => ({ w: '30', r: String(sl.repMax), rir: 2 }), 'doente');
      return { bad: s.bad, cali: (s.cali || []).length, log: ((db.caliLog || {}).lsit || []).filter((x) => x.date === '2026-12-15').length };
    });
    check(String(F.bad) === 'doente' && F.cali === 1 && F.log === 0, 'Calistenia num dia mau: fica no histórico, mas não conta para subir de nível');

    // ---------------- 5. Treinos antigos (sem estado guardado) ----------------
    const G = await page.evaluate(() => {
      const ex = daySlots(3, '2026-12-16')[0].name;
      doDay('2026-12-16', 3, (i, sl) => ({ w: '30', r: String(sl.repMax), rir: 2 }));
      const n16 = db.exercises[ex].next;
      const s = doDay('2026-12-23', 3, (i, sl) => ({ w: '30', r: String(sl.repMin - 2), rir: 0 }));
      delete s.prog; // como um treino guardado antes desta função
      setSessionBad(s, 'outro');
      return { n16, next: db.exercises[ex].next, below: db.exercises[ex].below };
    });
    check(G.next === G.n16 && G.below === 0, `Treino antigo marcado: sugestão volta à última sessão normal (${G.next} kg)`);

    // ---------------- 6. Progresso e balanço do plano ----------------
    await page.evaluate(() => { ui.tab = 'progresso'; ui.progExercise = daySlots(1)[1].name; render(); });
    const H = await page.evaluate(() => ({ prs: (document.querySelector('.pr-list') || { textContent: '' }).textContent, recorde: [...document.querySelectorAll('.stat')].find((x) => /Recorde/.test(x.textContent)).textContent }));
    check(!/25 kg/.test(H.prs) && /20 kg/.test(H.recorde), `Progresso: recordes e gráfico sem os dias maus (${H.recorde.trim()})`);
    const I = await page.evaluate(() => { const b = planBalance(0); return { bad: b.bad, txt: balanceText(b) }; });
    check(I.bad.n === 4 && I.bad.why.map((r) => `${r.k}${r.n}`).join() === 'sono1,alcool1,doente1,stress1,outro1', `Balanço: ${I.bad.n} dias maus (${JSON.stringify(I.bad.why.map((r) => [r.label, r.n]))})`);
    check(/Dias maus: 4 \(dormi mal ×1, álcool ×1, doente ×1, stress\/cansaço ×1, outro ×1\)/.test(I.txt), `Balanço (texto): ${I.txt.split('\n').find((l) => /Dias maus/.test(l))}`);
    await page.evaluate(() => openBalance(0));
    const J = await page.textContent('#modal-body');
    check(/Dias maus/.test(J) && /4 treinos/.test(J), 'Ecrã do balanço mostra os dias maus e porquê');
    await (await page.$('#modal-body .balance')).screenshot({ path: path.resolve(__dirname, 'diamau-balanco.png') });
    check(!errors.length, `Sem erros na página ${errors.join(' | ')}`);
  } finally {
    await browser.close();
  }
  console.log(ok ? '\n✅ PASSOU' : '\n❌ FALHOU');
  process.exit(ok ? 0 : 1);
})();
