// Teste dos exercícios excluídos ("Não tenho isto no ginásio").
// Corre com:  node tests/excluidos.test.js
// (precisa do Playwright; abre a app com file:// num Chromium sem janela)
//
// 1. A biblioteca já não tem máquinas pouco comuns (reverse hyper, GHD, belt squat…).
// 2. Um plano antigo com "Reverse Hyperextension" é corrigido ao abrir:
//    trocado por outro exercício de lombar, com as mesmas séries e reps.
// 3. Carregar no botão de um exercício no separador Treino exclui-o, troca-o
//    por outro do mesmo músculo e mesma zona de reps, e ele nunca mais entra
//    em planos gerados (100 planos).
// 4. O separador Plano mostra a lista e "Voltar a incluir" funciona.
const path = require('path');
const { chromium } = require('playwright');

const APP = 'file://' + path.resolve(__dirname, '..', 'index.html');
const UNCOMMON = /reverse hyper|glute ham|\bghd\b|belt squat|sled|tren[oó]|pendulum|chest supported t-bar|standing leg curl/i;

(async () => {
  const browser = await chromium.launch();
  let ok = true;
  const check = (cond, msg) => { console.log(`${cond ? '✓' : '✗'} ${msg}`); if (!cond) ok = false; };
  const errors = [];
  try {
    // --- 1 e 2: plano antigo com uma máquina que saiu da biblioteca ---
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('dialog', (d) => d.accept());
    await page.goto(APP);
    const lib = await page.evaluate((re) => LIBRARY.filter((e) => new RegExp(re, 'i').test(e.name)).map((e) => e.name), UNCOMMON.source);
    check(!lib.length, `Biblioteca sem máquinas pouco comuns (${lib.join(', ') || 'nenhuma'})`);

    const seed = await page.evaluate(() => {
      const d = freshDb();
      db = d; d.plans[0] = generatePlan(0);
      const i = d.plans[0].days[2].findIndex((s) => LIB[s.name].groups.includes('lowerback'));
      Object.assign(d.plans[0].days[2][i], { name: 'Reverse Hyperextension', sets: 3, repMin: 12, repMax: 15 });
      return { json: JSON.stringify(d), i };
    });
    await page.evaluate((v) => localStorage.setItem('planoTreino.v2', v), seed.json);
    await page.reload();
    const fixed = await page.evaluate((i) => { const s = getPlan(planIndex()).days[2][i]; return { name: s.name, muscle: LIB[s.name].muscles[0], reps: [s.sets, s.repMin, s.repMax] }; }, seed.i);
    check(fixed.name !== 'Reverse Hyperextension' && fixed.muscle === 'lowerback' && fixed.reps.join() === '3,12,15',
      `Plano antigo: Reverse Hyperextension → ${fixed.name} (${fixed.muscle}, ${fixed.reps[0]}×${fixed.reps[1]}–${fixed.reps[2]})`);

    // --- 3: botão no separador Treino ---
    await page.evaluate(() => { ui.tab = 'treino'; ui.dow = 1; render(); });
    const before = await page.evaluate(() => daySlots(1).map((s) => ({ name: s.name, role: s.role, sets: s.sets, repMin: s.repMin, repMax: s.repMax, muscle: LIB[s.name].muscles[0] })));
    const k = before.findIndex((s) => s.role === 'hiper') >= 0 ? before.findIndex((s) => s.role === 'hiper') : 1;
    const target = before[k];
    await page.locator('[data-action="exclude-ex"]').nth(k).click();
    const after = await page.evaluate((k) => {
      const s = daySlots(1)[k];
      const all = Object.keys(db.plans).filter((x) => Number(x) >= planIndex()).flatMap((x) => planNames(db.plans[x]));
      return { name: s.name, role: s.role, sets: s.sets, repMin: s.repMin, repMax: s.repMax, muscle: LIB[s.name].muscles[0], excluded: db.excluded, all,
        problems: planProblems(db.plans[planIndex()]), card: document.querySelectorAll('[data-card]')[k].querySelector('h3').textContent };
    }, k);
    check(after.excluded.includes(target.name), `«${target.name}» ficou nos excluídos`);
    check(after.name !== target.name && after.muscle === target.muscle, `Trocado por «${after.name}» (mesmo músculo: ${after.muscle})`);
    check(after.role === target.role && after.sets === target.sets && after.repMin === target.repMin && after.repMax === target.repMax,
      `Mesma vaga: ${after.role}, ${after.sets}×${after.repMin}–${after.repMax}`);
    check(!after.all.includes(target.name), 'Já não está em nenhum plano atual/futuro');
    check(!Object.keys(after.problems).length, 'Plano continua a cumprir as regras');
    check(after.card === after.name, 'O cartão no ecrã mostra o novo exercício');
    await page.screenshot({ path: path.resolve(__dirname, 'excluir-treino.png') });

    const gen = await page.evaluate((name) => {
      let hits = 0;
      for (let n = 0; n < 100; n++) if (planNames(generatePlan(1 + (n % 3))).includes(name)) hits++;
      return { hits };
    }, target.name);
    check(gen.hits === 0, `100 planos gerados: «${target.name}» apareceu ${gen.hits} vezes`);

    // --- 4: separador Plano ---
    await page.evaluate(() => { ui.tab = 'plano'; render(); });
    const plano = await page.evaluate((name) => {
      const card = document.querySelector('#excluidos');
      const inSelect = [...document.querySelectorAll('select[data-edit="name"] option')].some((o) => o.textContent === name);
      return { text: card.textContent, inSelect };
    }, target.name);
    check(plano.text.includes(target.name), 'Separador Plano mostra a lista de excluídos');
    check(!plano.inSelect, 'Excluído não aparece na escolha de exercícios do editor');
    await page.locator('#excluidos').scrollIntoViewIfNeeded();
    await page.screenshot({ path: path.resolve(__dirname, 'excluidos-plano.png') });
    await page.locator('[data-action="include-ex"]').first().click();
    const back = await page.evaluate(() => ({ excluded: db.excluded, text: document.querySelector('#excluidos').textContent }));
    check(!back.excluded.length && back.text.includes('Nenhum'), '«Voltar a incluir» tira-o da lista');

    // Vaga sem alternativa: exclui todos menos um da lombar e tenta excluir o último
    const none = await page.evaluate(() => {
      const idx = planIndex(), d = db.plans[idx].days[2], i = d.findIndex((s) => LIB[s.name].groups.includes('lowerback'));
      const name = d[i].name;
      // força a falta de alternativas: exclui todos os outros que podiam entrar
      const others = LIBRARY.filter((e) => e.name !== name && (e.muscles[0] === 'lowerback' || e.groups.includes('lowerback'))).map((e) => e.name);
      db.excluded = others;
      const r = excludeExercise(name);
      const res = { ok: r.ok, still: db.plans[idx].days[2][i].name === name, excluded: db.excluded.includes(name) };
      db.excluded = []; save();
      return res;
    });
    check(!none.ok && none.still && !none.excluded, 'Sem alternativa válida: não exclui e o plano fica igual');
  } finally {
    await browser.close();
  }
  if (errors.length) { console.log('Erros na página:', errors); ok = false; }
  console.log(ok ? '\n✅ PASSOU' : '\n❌ FALHOU');
  process.exit(ok ? 0 : 1);
})();
