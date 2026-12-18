// Teste dos dias sem ginásio com TREINO EM CASA: marcar dias ou intervalos
// (Plano e aviso do dia), treino em casa por tipo de dia (sem material de
// ginásio, ~30–40 min), progressão própria (não mexe nos pesos do ginásio),
// rotina da noite igual, dias que não contam como falhados e pausa do plano
// só acima de 7 dias seguidos.
// Corre com:  node tests/casa.test.js   (precisa do Playwright)
const path = require('path');
const { chromium, devices } = require('playwright');

const APP = 'file://' + path.resolve(__dirname, '..', 'index.html');
let ok = true;
const check = (cond, msg) => { console.log(`${cond ? '✓' : '✗'} ${msg}`); if (!cond) ok = false; };

async function open(browser, day, seed = null) {
  const ctx = await browser.newContext({ ...devices['iPhone 13'] });
  const page = await ctx.newPage();
  page.errors = []; page.on('pageerror', (e) => page.errors.push(e.message));
  page.on('dialog', (d) => d.accept());
  await page.clock.setFixedTime(new Date(`${day}T10:00:00`));
  await page.addInitScript((v) => {
    if (v && !sessionStorage.getItem('seed')) { localStorage.setItem('planoTreino.v2', v); sessionStorage.setItem('seed', '1'); }
  }, seed);
  await page.goto(APP);
  return page;
}

(async () => {
  const browser = await chromium.launch();
  const pages = [];
  try {
    // ---------------- 1. Marcar hoje no aviso do dia → treino em casa ----------------
    let page = await open(browser, '2026-12-16'); pages.push(page); // quarta: Push
    await page.evaluate(() => { getPlan(planIndex()); ui.dow = 3; render(); });
    await page.click('[data-action="off-day"]');
    const t = await page.evaluate(() => ({
      head: document.querySelector('#titulo').textContent,
      h2: document.querySelector('.home-card h2').textContent,
      blocks: [...document.querySelectorAll('[data-home-block]')].map((b) => b.dataset.homeBlock),
      text: document.querySelector('#view-treino').textContent,
      off: db.off.slice(),
    }));
    check(t.off.includes('2026-12-16') && /Treino em casa/.test(t.head) && /Push/.test(t.h2), `«Sem ginásio hoje» no aviso do dia → ${t.h2}`);
    check(t.blocks.join(',') === 'pushup,dips,pike,diamond,handstand,hollow', `Push em casa: flexões, dips entre cadeiras, pike push-ups, diamante, pino, hollow (${t.blocks.join(', ')})`);

    // Todos os dias: só peso do corpo/casa, nada do ginásio, 30–40 min, tipo do dia
    const all = await page.evaluate(() => {
      const out = {};
      for (const d of [1, 2, 3, 4, 5]) {
        const txt = homeKeys(d).map((k) => { const e = HOME_EX[k]; return [e.title, e.where, ...e.levels.map((l) => l.name + ' ' + l.desc)].join(' '); }).join(' ');
        out[d] = { keys: homeKeys(d), min: homeMinutes(d), txt };
      }
      out.warm = Object.values(HOME_WARMUP).flat().map((x) => x.name + ' ' + x.desc).join(' ');
      return out;
    });
    const GYM = /caneleir|halter|máquina|polia|barra|elástico|kettlebell|disco|banco|rolo|bolas|hip thrust|glute bridge|ponte de glúteo|walking lunge|afundo a andar/i;
    const bad = [1, 2, 3, 4, 5].filter((d) => GYM.test(all[d].txt)).concat(GYM.test(all.warm) ? ['aquecimento'] : []);
    check(!bad.length, `sem material de ginásio, sem hip thrust/glute bridge/walking lunges ${bad.length ? `(falha: ${bad.join(', ')})` : ''}`);
    check([1, 2, 3, 4, 5].every((d) => all[d].min >= 28 && all[d].min <= 42), `duração ~30–40 min (${[1, 2, 3, 4, 5].map((d) => all[d].min).join('/')} min)`);
    const has = (d, ks) => ks.every((k) => all[d].keys.includes(k));
    check(has(4, ['tablerow', 'doorrow', 'bagrow', 'ytw']), 'Pull: remada invertida na mesa, toalha na porta, mochila, superman/Y-T-W');
    check(has(2, ['bulgarian', 'slowsquat', 'nordic', 'calf', 'lsit']) && has(5, ['slowsquat', 'stepup', 'nordic', 'calf', 'lsit']), 'Lower/Legs: Bulgarian, agachamento lento, step-ups, Nordic, gémeos, L-sit entre cadeiras');
    check(has(1, ['pushup', 'tablerow', 'pike', 'doorrow', 'dips']), 'Upper: mistura de Push e Pull');
    const slow = await page.evaluate(() => HOME_EX.slowsquat.levels[0].tempo);
    check(slow === '4-1-1', `agachamento lento com tempo ${slow}`);

    // ---------------- 2. Progressão própria ----------------
    const gymBefore = await page.evaluate(() => JSON.stringify(db.exercises));
    // Todas as séries das flexões na meta e uma série dos dips abaixo
    const p0 = await page.evaluate(() => ({ push: { ...homeProg('pushup') }, dips: { ...homeProg('dips') } }));
    for (let j = 0; j < 3; j++) await page.click(`[data-home="pushup"][data-j="${j}"] [data-action="home-tick"]`);
    await page.fill('[data-home="dips"][data-j="0"] input', String(p0.dips.target - 2));
    await page.click('[data-home="dips"][data-j="0"] [data-action="home-tick"]');
    await page.click('[data-action="home-finish"]');
    const p1 = await page.evaluate(() => ({ push: { ...homeProg('pushup') }, dips: { ...homeProg('dips') }, log: db.homeLog.length, done: !!document.querySelector('.home-done'), gym: JSON.stringify(db.exercises), sessions: db.sessions.length }));
    check(p1.done && p1.log === 1, 'terminar → «Treino em casa feito» guardado à parte');
    check(p1.push.target === p0.push.target + 1 && p1.push.level === p0.push.level, `flexões: todas na meta → meta sobe ${p0.push.target} → ${p1.push.target} reps`);
    check(p1.dips.target === p0.dips.target, 'dips abaixo da meta → meta igual');
    check(p1.gym === gymBefore && p1.sessions === 0, 'não mexe nos pesos do ginásio nem no histórico do ginásio');
    await page.click('[data-action="home-undo"]');
    const p2 = await page.evaluate(() => ({ push: { ...homeProg('pushup') }, log: db.homeLog.length, done: homeDraft('2026-12-16', 3).items.pushup.sets.filter((x) => x.done).length }));
    check(p2.push.target === p0.push.target && p2.log === 0 && p2.done === 3, '«Desfazer e editar» volta a meta ao que era e as séries ficam por terminar');
    // No máximo do nível → variante seguinte (mais difícil ou mais lenta)
    const lv = await page.evaluate(() => {
      const l0 = HOME_EX.pushup.levels[0];
      db.homeProg.pushup = { level: 0, target: l0.max };
      const r = homeAdvance('pushup', [l0.max, l0.max, l0.max]);
      const slowR = (() => { db.homeProg.slowsquat = { level: 0, target: 20 }; homeAdvance('slowsquat', [20, 20, 20]); return HOME_EX.slowsquat.levels[db.homeProg.slowsquat.level].tempo; })();
      const big = (() => { db.homeProg.calf = { level: 0, target: 15 }; homeAdvance('calf', [19, 19, 19]); return db.homeProg.calf.target; })();
      return { r, p: { ...db.homeProg.pushup }, name: HOME_EX.pushup.levels[db.homeProg.pushup.level].name, slowR, big };
    });
    check(lv.r === 'level' && lv.p.level === 1, `no máximo do nível → nível seguinte (${lv.name})`);
    check(lv.slowR === '5-2-1', `agachamento lento no máximo → tempo mais lento (${lv.slowR})`);
    check(lv.big === 19, `fez mais que a meta → meta passa ao que fizeste (15 → ${lv.big})`);
    const lsit = await page.evaluate(() => { db.cali = { lsit: 2 }; delete db.homeProg.lsit; return homeProg('lsit').level; });
    check(lsit === 2, 'L-sit entre cadeiras começa no nível da calistenia do ginásio');

    // ---------------- 3. Rotina da noite igual; não conta como falhado ----------------
    await page.evaluate(() => { ui.tab = 'noite'; render(); });
    const night = await page.locator('#view-noite .routine').count();
    check(night >= 8 && !page.errors.length, `rotina da noite continua igual (${night} exercícios)`);
    page = await open(browser, '2026-12-17'); pages.push(page); // quinta, ontem (qua) sem ginásio
    const miss = await page.evaluate(() => { getPlan(planIndex()); toggleOffDay('2026-12-16'); ui.dow = 4; render(); return { m: missedYesterday(), banner: document.querySelectorAll('[data-action="missed"]').length }; });
    check(!miss.m && miss.banner === 0, 'ontem sem ginásio → não pergunta pelo treino falhado');
    const miss2 = await page.evaluate(() => { toggleOffDay('2026-12-16'); toggleOffDay('2026-12-17'); return missedYesterday(); });
    check(!miss2, 'hoje sem ginásio → também não pergunta');

    // ---------------- 4. Intervalo de datas (aviso do dia e Plano) ----------------
    page = await open(browser, '2026-12-14'); pages.push(page); // segunda
    await page.evaluate(() => { getPlan(planIndex()); ui.dow = 1; render(); });
    await page.click('[data-action="off-range-open"]');
    await page.fill('#offd-from', '2026-12-21'); await page.fill('#offd-to', '2026-12-23');
    await page.click('[data-action="off-range"]');
    const r1 = await page.evaluate(() => db.off.slice());
    check(r1.join(',') === '2026-12-21,2026-12-22,2026-12-23', `«Vários dias…» no aviso do dia marca o intervalo (${r1.join(', ')})`);
    await page.evaluate(() => { ui.tab = 'plano'; render(); });
    await page.fill('#off-from', '2026-12-24'); await page.fill('#off-to', '2027-01-03');
    await page.click('#sem-ginasio [data-action="off-range"]');
    const pl = await page.evaluate(() => ({ items: [...document.querySelectorAll('#sem-ginasio li')].map((x) => x.textContent.replace(/\s+/g, ' ').trim()), runs: offRuns().map((r) => [r.start, r.end, r.len, r.long]) }));
    check(pl.runs.length === 1 && pl.runs[0][2] === 14 && pl.runs[0][3], `fim de semana pelo meio junta os períodos (21 dez → 3 jan, ${pl.runs[0] && pl.runs[0][2]} dias)`);
    check(pl.items.length === 1 && /plano pausa/.test(pl.items[0]), `Plano mostra o período e que o plano pausa: «${pl.items[0]}»`);
    await page.click('#sem-ginasio [data-action="off-run-del"]');
    check(await page.evaluate(() => db.off.length === 0), '«tirar» tira o período todo');

    // ---------------- 5. Contador do plano: até 7 dias não mexe; mais, pausa ----------------
    const seedOf = async (off) => (await open(browser, '2026-12-28')).evaluate((off) => {
      const d = freshDb(); d.settings.startDate = '2026-12-07'; d.pauseFrom = '2026-12-07'; d.off = off;
      d.sessions = [{ id: 'p1', date: '2026-12-08', dow: 2, dayName: 'Lower', plan: 1, entries: [], changes: [], prs: [] },
        { id: 'p2', date: '2026-12-22', dow: 2, dayName: 'Lower', plan: 1, entries: [], changes: [], prs: [] }];
      return JSON.stringify(d);
    }, off);
    const days = (a, n) => Array.from({ length: n }, (_, k) => { const d = new Date(a + 'T12:00:00'); d.setDate(d.getDate() + k); return d.toISOString().slice(0, 10); });
    page = await open(browser, '2026-12-28', await seedOf(days('2026-12-12', 7))); pages.push(page); // sáb 12 → sex 18: 7 dias
    const w7 = await page.evaluate(() => weekInPlan());
    check(w7 === 4, `7 dias sem ginásio (semana toda): não pausa, hoje é a semana ${w7} de 4`);
    page = await open(browser, '2026-12-28', await seedOf(days('2026-12-11', 9))); pages.push(page); // sex 11 → sáb 19: 9 dias
    const w9 = await page.evaluate(() => ({ w: weekInPlan(), next: planStart(1) }));
    check(w9.w === 3 && w9.next === '2027-01-11', `mais de 7 dias: o plano pausa (semana ${w9.w}, plano novo a ${w9.next})`);
    page = await open(browser, '2026-12-28', await seedOf([])); pages.push(page);
    check(await page.evaluate(() => weekInPlan()) === 3, 'semana falhada sem marcar «sem ginásio» continua a pausar como antes');

    const errs = pages.flatMap((p) => p.errors);
    check(!errs.length, `sem erros na página ${errs.length ? errs.join(' | ') : ''}`);
  } catch (e) { console.error(e); ok = false; }
  await browser.close();
  console.log(ok ? '\nTUDO OK' : '\nFALHOU');
  process.exit(ok ? 0 : 1);
})();
