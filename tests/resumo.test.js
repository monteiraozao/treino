// Teste do «Resumo do dia»: ecrã compacto (cabe num print do iPhone), texto
// simples com uma linha por exercício, «Copiar texto» e «Partilhar».
// Corre com:  node tests/resumo.test.js   (precisa do Playwright)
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
    // Partilhar e copiar: captura o texto (no iPhone abre a folha de partilha)
    await page.addInitScript(() => {
      window.__shared = null; window.__copied = null;
      navigator.share = async (d) => { window.__shared = d; };
      Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (t) => { window.__copied = t; } } });
    });
    await page.goto(APP);

    // Segunda (Upper) com histórico: pesos sugeridos e uma nota
    const n = await page.evaluate(() => {
      const iso = todayIso(), plan = getPlan(planIndex(iso));
      db.sessions = [{ id: 'h', date: addDays(iso, -7), dow: 1, dayName: 'Upper', plan: plan.n,
        entries: plan.days[1].map((s, i) => ({ exercise: s.name, sets: [{ w: i ? 30 : 80, r: 8, rir: 2 }], pos: i + 1, prior: 0, next: i ? 30 : 80 })), changes: [], prs: [] }];
      db.exercises = Object.fromEntries(plan.days[1].map((s, i) => [s.name, { next: i ? 30 : 80, ctx: { prior: 0, pos: 1 } }]));
      db.notes = { [plan.days[1][0].name]: 'banco na posição 4' };
      db.drafts = {}; save(); ui.tab = 'treino'; ui.dow = 1; render();
      return plan.days[1].length;
    });
    await page.click('[data-action="summary"]');
    await page.waitForTimeout(400);
    const before = await page.evaluate(() => {
      const sheet = document.querySelector('#modal-body').getBoundingClientRect();
      return { lines: document.querySelectorAll('.sum-list li').length, h: sheet.height, vh: innerHeight, text: document.querySelector('#modal-body').dataset.text };
    });
    await page.screenshot({ path: path.resolve(__dirname, 'resumo-plano.png') });
    check(before.lines === n, `antes do treino: ${before.lines} exercícios, um por linha`);
    check(before.h <= before.vh, `cabe num print (${Math.round(before.h)} px de ${before.vh} px)`);
    const tl = before.text.split('\n');
    check(tl.length === n + 1 && /Segunda · Upper .* Plano \d+, semana \d/.test(tl[0]), `texto: cabeçalho + ${tl.length - 1} linhas`);
    check(/× ?\d|\d+×\d+–\d+ · 80 kg · RIR 2/.test(tl[1]), `linha com séries × reps, peso sugerido e RIR: «${tl[1]}»`);
    await page.click('[data-action="sum-copy"]');
    await page.waitForTimeout(200);
    check(await page.evaluate(() => window.__copied) === before.text, 'Copiar texto copia o resumo');
    await page.click('[data-action="sum-share"]');
    await page.waitForTimeout(200);
    check(await page.evaluate(() => (window.__shared || {}).text) === before.text, 'Partilhar envia o mesmo texto (Web Share API)');
    console.log('\n' + before.text + '\n');

    // Depois de terminar: o que foi feito, recordes e notas
    await page.click('[data-close]');
    await page.evaluate(() => {
      const d = getDraft(todayIso(), 1);
      d.entries.forEach((e, i) => e.sets.forEach((s, j) => Object.assign(s, { w: i ? '30' : '82,5', r: String(8 - (j > 1 ? 1 : 0)), rir: 2, done: true })));
      save(); render();
    });
    await page.click('[data-action="finish"]');
    await page.waitForTimeout(500);
    await page.click('[data-action="summary"]');
    await page.waitForTimeout(400);
    const after = await page.evaluate(() => ({ text: document.querySelector('#modal-body').dataset.text, h: document.querySelector('#modal-body').getBoundingClientRect().height, vh: innerHeight }));
    await page.screenshot({ path: path.resolve(__dirname, 'resumo-feito.png') });
    const al = after.text.split('\n');
    check(/feito/.test(al[0]) && /82,5×8 @2/.test(al[1]), `depois: peso × reps @RIR de cada série («${al[1]}»)`);
    check(al.some((l) => /^Recordes: /.test(l)) && al.some((l) => /^Nota .*banco na posição 4/.test(l)), 'mostra recordes e notas');
    check(after.h <= after.vh, `cabe num print (${Math.round(after.h)} px de ${after.vh} px)`);
    console.log('\n' + after.text + '\n');
    if (errors.length) { console.log('Erros na página:', errors); ok = false; }
  } finally {
    await browser.close();
  }
  console.log(ok ? '✅ PASSOU' : '❌ FALHOU');
  process.exit(ok ? 0 : 1);
})();
