// Teste da ordem dos exercícios e dos dropsets (2026-12-21):
//  1. Empurrar e puxar alternam (ex. press de peito → puxada → fly → remada → tríceps → bíceps),
//     com os compostos de cada músculo antes dos isolamentos desse músculo.
//  2. O dropset só pode estar no ÚLTIMO exercício desse músculo no treino.
//  3. Plano em curso (regras 14): os mesmos exercícios na nova ordem, sem refazer o plano;
//     um dropset que ficou antes de outro exercício do mesmo músculo passa para outro.
//  4. Fadiga/contexto: o peso sugerido segue a nova ordem.
// Corre com:  node tests/ordem.test.js   (precisa do Playwright)
const path = require('path');
const { chromium, devices } = require('playwright');

const APP = 'file://' + path.resolve(__dirname, '..', 'index.html');
let ok = true;
const check = (cond, msg) => { console.log(`${cond ? '✓' : '✗'} ${msg}`); if (!cond) ok = false; };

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
  try {
    const page = await open(browser, '2026-12-22'); // terça

    // ---------------- 1. Ordem ----------------
    const o = await page.evaluate(() => {
      const S = (name, role, sets = 3) => ({ id: uid(), name, role, sets, repMin: 8, repMax: 12 });
      // Upper na ordem antiga (remada logo a seguir à puxada, braços no fim)
      const upperOld = [S('Bench Press', 'forca', 4), S('Cable Wide-Grip Lat Pulldown', 'forca', 4), S('Cable Seated Row', 'hiper'),
        S('Lever Pec Deck Fly', 'hiper'), S('Cable Curl', 'volume', 2), S('Triceps Pushdown', 'volume', 2)];
      const upper = sortDay(upperOld).map((s) => s.name);
      // Terça com composto leve: o Bulgarian (composto) antes da leg extension (isolamento)
      const tue = sortDay([S('Lever Lying Leg Curl', 'forca', 4), S('Lever Seated Leg Curl', 'hiper'), S('Lever Leg Extension', 'hiper'),
        S('Bulgarian Split Squat', 'hiper'), S('45° Hyperextension', 'volume', 2)]).map((s) => s.name);
      const plan = getPlan(planIndex());
      const days = Object.fromEntries([1, 2, 3, 4, 5].map((d) => [d, plan.days[d].map((s) => s.name)]));
      const idem = [1, 2, 3, 4, 5].every((d) => sortDay(plan.days[d]).every((s, j) => s === plan.days[d][j]));
      const oldOrderBad = dayProblems(1, upperOld).filter((e) => /^ordem/.test(e));
      return { upper, tue, days, idem, oldOrderBad, valid: planIsValid(plan) };
    });
    check(o.upper.join(' → ') === 'Bench Press → Cable Wide-Grip Lat Pulldown → Lever Pec Deck Fly → Cable Seated Row → Triceps Pushdown → Cable Curl',
      `Upper alterna empurrar/puxar: ${o.upper.join(' → ')}`);
    check(o.tue.join(' → ') === 'Lever Lying Leg Curl → Bulgarian Split Squat → Lever Seated Leg Curl → Lever Leg Extension → 45° Hyperextension',
      `Terça: leg curl pesado 1.º, composto de quadríceps antes da leg extension, lombar no fim: ${o.tue.join(' → ')}`);
    check(o.oldOrderBad.length === 1, `A ordem antiga do Upper já não é aceite («${o.oldOrderBad[0]}»)`);
    check(o.idem && o.valid, 'Plano gerado: já está na ordem nova e é válido');
    console.log('  Plano:', Object.entries(o.days).map(([d, n]) => `${d}: ${n.join(' → ')}`).join('\n         '));

    // ---------------- 2. Dropset só no último exercício do músculo ----------------
    const d = await page.evaluate(() => {
      const S = (name, role, sets = 3) => ({ id: uid(), name, role, sets, repMin: 8, repMax: 12 });
      const pull = [S('Cable Wide-Grip Lat Pulldown', 'forca', 4), S('Cable Seated Row', 'hiper'), S('Lever Pec Deck Fly', 'hiper'), S('Triceps Pushdown', 'volume', 2), S('Cable Curl', 'volume', 2)];
      const tue = [S('Lever Lying Leg Curl', 'forca', 4), S('Lever Leg Extension', 'hiper'), S('Lever Seated Leg Curl', 'hiper'), S('45° Hyperextension', 'volume', 2)];
      const r = {
        pulldown: dropIsLast(pull, pull[0]), row: dropIsLast(pull, pull[1]), fly: dropIsLast(pull, pull[2]), curl: dropIsLast(pull, pull[4]),
        legCurl2: dropIsLast(tue, tue[2]), legCurl1: dropIsLast(tue, tue[0]),
      };
      // 200 planos gerados: nenhum dropset seguido de outro exercício do mesmo músculo
      let bad = [], total = 0, main = 0;
      for (let k = 0; k < 200; k++) {
        const p = generatePlan(1 + (k % 3));
        for (const dow of [1, 2, 3, 4, 5]) for (const s of p.days[dow].filter((x) => x.drop)) {
          total++; if (dropMain(s, dow) || isCalves(s.name)) main++;
          if (!dropIsLast(p.days[dow], s)) bad.push(`${s.name} (${DIAS[dow]})`);
        }
      }
      return { ...r, bad, total, main };
    });
    check(!d.pulldown && d.row, 'Puxada seguida de remada (costas outra vez): sem dropset; a remada, último de costas, pode');
    check(d.fly && d.curl, 'Fly seguido só de tríceps/bíceps e curl no fim: podem ter dropset');
    check(d.legCurl2 && !d.legCurl1, 'Terça: o último leg curl pode (a hiperextensão é lombar); o 1.º leg curl não');
    check(!d.bad.length, `200 planos: dropsets sempre no último exercício do músculo (${d.total} dropsets; ${d.bad.slice(0, 3).join(', ')})`);
    check(d.main / d.total > 0.97, `Dropsets no músculo principal do dia: ${d.main}/${d.total}`);

    // ---------------- 3. Plano em curso com as regras 14 ----------------
    const m = await page.evaluate(() => {
      const idx = planIndex(), plan = db.plans[idx];
      // Volta à ordem antiga (só pesado → leve, sem alternar) e põe um dropset na puxada do Pull (seguida de remada)
      const oldSort = (slots) => slots.map((s, j) => [orderKey(s), j, s]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map((x) => x[2]);
      for (const dw of [1, 2, 3, 4, 5]) plan.days[dw] = oldSort(plan.days[dw]);
      plan.days[4].forEach((s) => delete s.drop);
      plan.days[4][0].drop = true; // puxada/remada de força: depois vem a remada
      const firstPull = plan.days[4][0].name;
      plan.rules = 14; db.drafts = {}; save();
      const names = (p) => Object.fromEntries([1, 2, 3, 4, 5].map((dw) => [dw, p.days[dw].map((s) => s.name).sort().join()]));
      const before = names(plan), oldMon = plan.days[1].map((s) => s.name);
      const p = getPlan(idx);
      return {
        rules: p.rules, same: JSON.stringify(before) === JSON.stringify(names(p)), valid: planIsValid(p),
        oldMon, mon: p.days[1].map((s) => s.name),
        firstPull, pullDrops: p.days[4].filter((s) => s.drop).map((s) => s.name),
        allLast: [1, 2, 3, 4, 5].every((dw) => p.days[dw].filter((s) => s.drop).every((s) => dropIsLast(p.days[dw], s))),
      };
    });
    check(m.rules === 17 && m.same && m.valid, `Plano em curso: regras 17, os mesmos exercícios, válido (seg: ${m.oldMon.join(' → ')}  ⇒  ${m.mon.join(' → ')})`);
    check(!m.pullDrops.includes(m.firstPull) && m.pullDrops.length >= 1 && m.allLast, `Dropset da ${m.firstPull} (seguida de remada) passou para: ${m.pullDrops.join(', ')}`);

    // ---------------- 4. Fadiga/contexto com a nova ordem ----------------
    const c = await page.evaluate(() => {
      const S = (name, role, sets = 3) => ({ id: uid(), name, role, sets, repMin: 8, repMax: 12 });
      const day = sortDay([S('Lever Lying Leg Curl', 'forca', 4), S('Lever Seated Leg Curl', 'hiper'), S('Lever Leg Extension', 'hiper'),
        S('Bulgarian Split Squat', 'hiper'), S('45° Hyperextension', 'volume', 2)]);
      // Da última vez (ordem antiga): leg extension sem nada de quadríceps antes; Bulgarian depois de 3 séries de leg extension
      db.exercises['Lever Leg Extension'] = { next: 50, below: 0, ctx: { prior: 0, pos: 3 } };
      db.exercises['Bulgarian Split Squat'] = { next: 20, below: 0, ctx: { prior: 3, pos: 4 } };
      const names = day.map((s) => s.name);
      // Como no getDraft: séries dos mesmos músculos antes, na ordem de hoje
      const at = (n) => { const i = names.indexOf(n), prior = priorSets(names, i, (j) => day[j].sets), sg = contextSuggestion(n, prior, 0); return { prior, w: kgStr(sg.w), note: sg.note }; };
      return { order: names, ext: at('Lever Leg Extension'), bul: at('Bulgarian Split Squat') };
    });
    check(c.ext.prior === 3 && c.ext.w === '47,5' && /depois de mais trabalho/.test(c.ext.note || ''), `Leg extension agora depois do Bulgarian (3 séries de quadríceps antes): ${c.ext.w} kg («${c.ext.note}»)`);
    check(c.bul.prior === 0 && Number(String(c.bul.w).replace(',', '.')) >= 20 && /mais cedo/.test(c.bul.note || ''), `Bulgarian agora mais cedo (0 séries antes): ${c.bul.w} kg («${c.bul.note}»)`);

    check(!page.errors.length, `Sem erros na página ${page.errors.join(' | ')}`);
  } catch (e) {
    ok = false; console.error(e);
  } finally {
    await browser.close();
    console.log(ok ? '\n✅ PASSOU' : '\n❌ FALHOU');
    process.exit(ok ? 0 : 1);
  }
})();
