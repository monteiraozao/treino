// Teste da progressão: dropsets só a partir da 2.ª vez, séries de aproximação,
// séries de aquecimento (perguntar e não contar), fadiga/ordem dos exercícios
// e peso corporal (caneleiras de vários pesos, depois descida lenta/pausa).
// Corre com:  node tests/progressao.test.js   (precisa do Playwright)
const path = require('path');
const { chromium } = require('playwright');

const APP = 'file://' + path.resolve(__dirname, '..', 'index.html');
let ok = true;
const check = (cond, msg) => { console.log(`${cond ? '✓' : '✗'} ${msg}`); if (!cond) ok = false; };

(async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    const errors = []; page.on('pageerror', (e) => errors.push(e.message));
    const dialogs = []; page.on('dialog', (d) => { dialogs.push(d.message()); d.type() === 'prompt' ? d.accept('1-6') : d.accept(); });
    await page.goto(APP);

    const r = await page.evaluate(() => {
      const out = {};
      const iso = todayIso(), idx = planIndex(iso);
      const plan = getPlan(idx);
      // Os dias de teste são pequenos (não cumprem as regras do gerador): não deixar refazer o plano
      getPlan = (i) => db.plans[i]; // eslint-disable-line no-global-assign
      const S = (name, role, sets, repMin, repMax, extra = {}) => ({ id: uid(), name, role, sets, repMin, repMax, ...extra });
      const session = (date, dow, entries) => ({ id: uid(), date, dow, dayName: DAY_NAMES[dow], plan: idx + 1, entries, changes: [], prs: [] });

      // --- 1. Dropset nunca na 1.ª vez ---
      plan.days[3] = [S('Bench Press', 'forca', 4, 5, 8), S('Chest Dip', 'hiper', 3, 8, 12), S('Rope Triceps Pushdown', 'volume', 3, 12, 15, { drop: true })];
      db.drafts = {}; db.sessions = []; db.exercises = {};
      let d = getDraft(iso, 3);
      out.dropFirst = !!d.entries[2].drops;
      db.sessions.push(session(addDays(iso, -7), 3, [{ exercise: 'Rope Triceps Pushdown', sets: [{ w: 30, r: 12 }, { w: 30, r: 12 }, { w: 30, r: 12 }], pos: 1, prior: 0, next: 30 }]));
      db.drafts = {};
      d = getDraft(iso, 3);
      out.dropSecond = !!d.entries[2].drops;
      out.dropW = dropSuggestions(plan.days[3][2], d.entries[2], lastPerformance('Rope Triceps Pushdown'))[0];

      // --- 2. Fadiga/contexto: pushdown da última vez no início (0 séries antes) a 30 kg ---
      db.exercises['Rope Triceps Pushdown'] = { next: 30, below: 0, ctx: { prior: 0, pos: 1 } };
      const names = plan.days[3].map((s) => s.name);
      out.prior = priorSets(names, 2, (j) => plan.days[3][j].sets); // supino 4 × ½ + dips 3 × ½ = 3,5
      out.sugLater = contextSuggestion('Rope Triceps Pushdown', out.prior);
      db.drafts = {};
      d = getDraft(iso, 3);
      out.draftW = d.entries[2].sets[0].w;
      out.ctxNote = d.entries[2].ctxNote || '';
      // Faz menos reps (fadiga explicada pelo contexto) → não conta como falha, não baixa 10%
      d.entries.forEach((e, i) => e.sets.forEach((s) => { s.done = true; s.w = i === 0 ? '60' : i === 1 ? '0' : '27,5'; s.r = i === 2 ? '9' : '8'; s.rir = 2; }));
      db.exercises['Rope Triceps Pushdown'].below = 1; // já tinha ficado abaixo uma vez
      let ses = finishWorkout(d);
      const st = db.exercises['Rope Triceps Pushdown'];
      out.fatigue = { below: st.below, next: st.next, hint: st.hint && st.hint.text, prior: ses.entries[2].prior, pos: ses.entries[2].pos };
      // Mais cedo no treino outra vez → o mesmo ou mais (o da sessão com contexto parecido: 30 kg)
      out.sugEarly = contextSuggestion('Rope Triceps Pushdown', 0);

      // --- 3. Séries de aproximação (calculadas, à parte) ---
      out.rampBench = rampSets('Bench Press', 80);
      out.rampLight = rampSets('Bench Press', 30); // perto da barra: menos séries, nunca abaixo da barra
      out.rampNone = rampSets('Incline Dumbbell Press', null);
      out.rampPull = rampSets('Pull-up', 0);

      // --- 4. Série que parece aquecimento ---
      db.sessions = []; db.exercises = {}; db.drafts = {};
      plan.days[3] = [S('Bench Press', 'forca', 4, 5, 8), S('Lever Pec Deck Fly', 'hiper', 3, 10, 15)];
      d = getDraft(iso, 3);
      const b = d.entries[0].sets;
      [[30, 8, 4], [50, 6, 2], [50, 6, 2], [50, 5, 1]].forEach(([w, r, rir], j) => Object.assign(b[j], { w: String(w), r: String(r), rir, done: true }));
      const f = d.entries[1].sets;
      [[20, 4, 4], [40, 12, 2], [40, 11, 1]].forEach(([w, r, rir], j) => Object.assign(f[j], { w: String(w), r: String(r), rir, done: true }));
      const sus = suspectWarmups(d);
      out.suspects = sus.map((x) => `${x.entry.exercise} #${x.j + 1}: ${x.why}`);
      sus.forEach((x) => { x.set.warm = true; });
      ses = finishWorkout(d);
      out.warmEntry = { sets: ses.entries[0].sets.map((s) => s.w), warm: (ses.entries[0].warm || []).map((s) => s.w), best: bestOf('Bench Press').w, next: db.exercises['Bench Press'].next };

      // --- 5. Peso corporal: máximo do intervalo em todas as séries ---
      const bw = (ankle, w) => {
        db.sessions = []; db.exercises = {}; db.drafts = {}; db.settings.ankles = ankle;
        plan.days[4] = [S('Pull-up', 'forca', 3, 5, 8)];
        const dd = getDraft(iso, 4);
        dd.entries[0].sets.forEach((s) => Object.assign(s, { w: String(w), r: '9', rir: 1, done: true }));
        const maxed = bodyweightMaxed(dd);
        finishWorkout(dd);
        const x = db.exercises['Pull-up'];
        return { maxed, next: x.next, slow: !!x.slow, hint: x.hint && x.hint.text };
      };
      const SET = parseAnkles('1-6');  // caneleiras de 1 a 6 kg, pode usar várias
      out.parse = { range: SET, list: parseAnkles('1,2,3'), dec: parseAnkles('2,5 5'), none: parseAnkles('0') };
      out.bw0 = bw(SET, 0);     // sem peso → 1 kg
      out.bw1 = bw(SET, 6);     // 6 kg → 7 kg (2 caneleiras)
      out.bw2 = bw(SET, 14);    // 14 kg → 15 kg (3 caneleiras)
      out.bwMax = bw(SET, 21);  // todas (21 kg) → já não dá mais peso
      out.bwNone = bw([], 0);   // não tem caneleiras
      out.bwUnknown = bw(null, 0);
      // Subir sempre aos poucos: passos entre totais possíveis
      const totals = ankleCombos(SET).map((c) => c.kg);
      out.steps = { max: Math.max(...totals.slice(1).map((x, i) => x - totals[i])), top: totals[totals.length - 1], n: totals.length };
      save();
      return out;
    });

    // 1. Dropsets
    check(!r.dropFirst, '1.ª vez num exercício: sem dropset');
    check(r.dropSecond && r.dropW === 20, `2.ª vez: dropset com o peso calculado (27,5 kg hoje → drop ${r.dropW} kg)`);
    // 2. Fadiga e ordem
    check(r.prior === 3.5, `séries de tríceps antes do pushdown (supino 4 + dips 3, secundário = ½): ${r.prior}`);
    check(r.sugLater.w === 27.5 && r.draftW === '27,5', `depois de mais trabalho: sugere 5% abaixo (30 → ${r.sugLater.w} kg; no treino ${r.draftW})`);
    console.log(`   «${r.ctxNote}»`);
    check(r.fatigue.below === 1 && r.fatigue.next === 27.5 && /fadiga do contexto/.test(r.fatigue.hint || ''),
      `menos reps com fadiga do contexto: não conta como falha (contador de falhas fica em ${r.fatigue.below}, próximo ${r.fatigue.next} kg, sem −10%)`);
    check(r.fatigue.prior === 3.5 && r.fatigue.pos === 3, `histórico guarda a posição (${r.fatigue.pos}.º) e as séries antes (${r.fatigue.prior})`);
    check(r.sugEarly.w === 30, `mais cedo no treino: o mesmo ou mais (sugere ${r.sugEarly.w} kg, como na sessão com contexto parecido)`);
    // 3. Aproximação
    const rb = r.rampBench.map((x) => `${x.w}×${x.r}`).join(', ');
    check(rb === '40×8, 55×5, 67.5×2', `aproximação para 80 kg no supino: ${rb}`);
    const rl = r.rampLight.map((x) => `${x.w}×${x.r}`).join(', ');
    check(r.rampLight.length >= 1 && r.rampLight.every((x) => x.w >= 20 && x.w < 30), `aproximação para 30 kg (barra 20 kg): ${rl}`);
    check(r.rampNone.length === 3 && r.rampNone.every((x) => x.w === null), 'sem peso conhecido: mostra só as percentagens');
    check(r.rampPull.length === 2, 'pull-ups: aproximação com o peso do corpo');
    // 4. Aquecimento
    console.log('   Suspeitas: ' + r.suspects.join(' · '));
    check(r.suspects.length === 2 && r.suspects[0].startsWith('Bench Press #1') && r.suspects[1].startsWith('Lever Pec Deck Fly #1'), 'deteta 30 kg vs 50 kg e RIR 4+ com poucas reps no início');
    check(r.warmEntry.sets.join() === '50,50,50' && r.warmEntry.warm.join() === '30' && r.warmEntry.best === 50,
      `aquecimento confirmado não conta: séries ${r.warmEntry.sets.join('/')} · à parte ${r.warmEntry.warm.join('/')} · melhor ${r.warmEntry.best} kg`);
    // 5. Peso corporal
    check(JSON.stringify(r.parse) === JSON.stringify({ range: [1, 2, 3, 4, 5, 6], list: [1, 2, 3], dec: [2.5, 5], none: [] }), `perceber as caneleiras: «1-6», «1,2,3», «2,5 5», «0» → ${JSON.stringify(r.parse)}`);
    check(r.bw0.maxed && r.bw0.next === 1 && /1 caneleira de 1 kg/.test(r.bw0.hint) && !r.bw0.slow, `pull-ups no máximo sem peso: +${r.bw0.next} kg («${r.bw0.hint}»)`);
    check(r.bw1.next === 7 && /2 caneleiras \(4 \+ 3 kg\)/.test(r.bw1.hint), `com 6 kg: sobe para ${r.bw1.next} kg (2 caneleiras equilibradas)`);
    check(r.bw2.next === 15 && /3 caneleiras/.test(r.bw2.hint), `com 14 kg: sobe para ${r.bw2.next} kg (várias caneleiras)`);
    check(r.steps.max === 1 && r.steps.top === 21, `sobe de 1 em 1 kg até ao total de todas (${r.steps.top} kg, ${r.steps.n} passos)`);
    check(r.bwMax.next === 21 && r.bwMax.slow && /4 s/.test(r.bwMax.hint) && /pausa/.test(r.bwMax.hint), 'com todas as caneleiras: descida de 4 s ou pausa em cima');
    check(r.bwNone.next === 0 && r.bwNone.slow, 'sem caneleiras: descida lenta logo');
    check(/caneleiras/.test(r.bwUnknown.hint) && /4 s/.test(r.bwUnknown.hint), 'peso das caneleiras ainda por saber: sugere as duas opções');

    // --- 6. No ecrã: aproximação só no 1.º exercício de força; perguntas ao terminar ---
    const ui1 = await page.evaluate(() => {
      const iso = todayIso(), plan = getPlan(planIndex(iso));
      const S = (name, role, sets, repMin, repMax) => ({ id: uid(), name, role, sets, repMin, repMax });
      plan.days[4] = [S('Pull-up', 'forca', 4, 5, 8), S('Barbell Row', 'forca', 4, 5, 8), S('Lever Seated Row', 'hiper', 3, 8, 12),
        S('Straight-Arm Pulldown', 'hiper', 3, 10, 15)];
      db.sessions = []; db.exercises = {}; db.drafts = {}; db.settings.ankles = null;
      save();
      ui.tab = 'treino'; ui.dow = 4; render();
      const d = getDraft(iso, 4);
      d.entries[0].sets.forEach((s) => Object.assign(s, { w: '0', r: '9', rir: 1, done: true }));
      d.entries[2].sets.forEach((s, j) => Object.assign(s, { w: j === 0 ? '20' : '50', r: '10', rir: 2, done: true }));
      save(); render();
      const cards = [...document.querySelectorAll('#view-treino .card.ex')];
      return { ramps: cards.map((c) => !!c.querySelector('.ramp')) };
    });
    check(ui1.ramps[0] && ui1.ramps.slice(1).every((x) => !x), `séries de aproximação só antes do 1.º exercício de força (${ui1.ramps.map((x) => (x ? 'sim' : 'não')).join(', ')})`);
    await page.click('[data-action="finish"]');
    await page.waitForTimeout(300);
    const after = await page.evaluate(() => ({ ankle: db.settings.ankles, pull: db.exercises['Pull-up'], row: db.sessions[0].entries.find((e) => e.exercise === 'Lever Seated Row') }));
    check(dialogs.some((m) => /aquecimento/.test(m)) && after.row.sets.length === 2 && after.row.warm.length === 1, 'ao terminar pergunta pelo aquecimento e, se sim, não conta');
    check(dialogs.filter((m) => /caneleira/.test(m)).length === 1 && JSON.stringify(after.ankle) === '[1,2,3,4,5,6]' && after.pull.next === 1, `pergunta uma vez que caneleiras tens, guarda (${JSON.stringify(after.ankle)}) e sugere +${after.pull.next} kg`);
    await page.screenshot({ path: path.resolve(__dirname, 'progressao.png'), fullPage: false });
    // Dados da versão anterior (peso de 1 caneleira, par fixo) → lista de caneleiras
    const p2 = await browser.newPage();
    await p2.addInitScript(() => { if (!sessionStorage.getItem('s')) { sessionStorage.setItem('s', '1'); localStorage.setItem('planoTreino.v2', JSON.stringify({ version: 3, settings: { ankleKg: 2.5 }, sessions: [], plans: {}, exercises: {}, drafts: {} })); } });
    await p2.goto(APP);
    const mig = await p2.evaluate(() => ({ ankles: db.settings.ankles, old: db.settings.ankleKg }));
    check(JSON.stringify(mig.ankles) === '[2.5,2.5]' && mig.old === undefined, `versão anterior (caneleira de 2,5 kg) → ${JSON.stringify(mig.ankles)}`);
    if (errors.length) { console.log('Erros na página:', errors); ok = false; }
  } finally {
    await browser.close();
  }
  console.log(ok ? '\n✅ PASSOU' : '\n❌ FALHOU');
  process.exit(ok ? 0 : 1);
})();
