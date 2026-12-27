// L-sit: nível intermédio «uma perna esticada, alternando», e só sobe de nível
// quem marcar «Mantive a postura» (ginásio e treino em casa). Dados antigos:
// quem estava no L-sit completo continua lá (índice 3 → 4).
// Correr: node tests/lsit.test.js
const path = require('path');
const { chromium, devices } = require('playwright');
const { servir, URL_APP: APP } = require('./servir');
let ok = true;
const check = (cond, msg) => { console.log(`${cond ? '✓' : '✗'} ${msg}`); if (!cond) ok = false; };

async function open(browser, day, seed = null) {
  const ctx = await browser.newContext({ ...devices['iPhone 13'] });
  await servir(ctx);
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
  try {
    // ---------------- 1. Níveis ----------------
    let page = await open(browser, '2026-12-22'); // terça: Lower
    const names = await page.evaluate(() => [CALI_BY.lsit.levels, HOME_EX.lsit.levels].map((ls) => ls.map((l) => l.name)));
    check(names.every((n) => n.length === 5 && n[3] === 'Uma perna esticada, alternando' && n[4] === 'L-sit'), `Nível intermédio antes do L-sit, no ginásio e em casa (${names[0].join(' → ')})`);

    // ---------------- 2. Ginásio: a seta e a sugestão precisam da postura ----------------
    await page.evaluate(() => { db.cali = { lsit: 3 }; ui.dow = 2; render(); });
    const B = '[data-cali-block="lsit"]';
    const up = () => page.click(`${B} .cali-head [data-action="cali-level"] >> nth=1`);
    const lvl = () => page.evaluate(() => caliLevel('lsit'));
    await up();
    check(await lvl() === 3, 'Seta ▶ sem postura marcada: não sobe');
    await page.click(`${B} [data-action="cali-posture"]`);
    await up();
    check(await lvl() === 3, 'Postura marcada mas nenhuma série feita: não sobe');
    await page.click(`${B} [data-action="cali-tick"][data-j="0"]`);
    await (await page.$('.cali-card')).screenshot({ path: path.resolve(__dirname, 'lsit.png') });
    await up();
    check(await lvl() === 4 && await page.evaluate(() => !document.querySelector('[data-cali-block="lsit"] .posture-row')), 'Com uma série feita e a postura marcada: sobe para o L-sit completo');
    const g = await page.evaluate(() => {
      const run = (p1, p2) => {
        db.sessions = []; db.drafts = {}; db.caliLog = {}; db.cali = { lsit: 3 };
        let s;
        for (const [iso, dow, p] of [['2026-12-15', 2, p1], ['2026-12-18', 5, p2]]) {
          const d = getDraft(iso, dow);
          d.cali.lsit.sets.forEach((x) => { x.v = '20'; x.done = true; }); d.cali.lsit.posture = p;
          s = finishWorkout(d);
        }
        const st = caliStatus('lsit');
        return { ready: st.ready, no: st.noPosture, changes: s.changes.join('; '), html: caliBlock('lsit', { level: 3, sets: [] }, 'gym', todayIso()), err: caliSetLevel('lsit', 4) };
      };
      const r = { none: run(false, false), one: run(true, false), both: run(true, true) };
      // «Dia mau» e desfazer: a postura volta com o registo
      const s = db.sessions[db.sessions.length - 1];
      db.cali.lsit = 3; badDayApply(s); badDayUndo(s);
      r.undo = caliStatus('lsit').ready;
      return r;
    });
    check(!g.none.ready && g.none.no && g.none.err && /falta a postura/.test(g.none.html) && /só sobe com a postura/.test(g.none.changes), `Tempo cumprido 2 vezes sem postura: não sobe e explica («${g.none.err}»)`);
    check(!g.one.ready && g.one.err, 'Postura só na 1.ª das 2 sessões: não sobe');
    check(g.both.ready && !g.both.err && /sobe para L-sit/.test(g.both.changes), 'Tempo e postura em 2 sessões seguidas: sugere o L-sit completo');
    check(g.undo, '«Dia mau» desfeito mantém a postura marcada');
    const other = await page.evaluate(() => { db.cali = {}; return [caliSetLevel('mu_pull', 1), caliSetLevel('hs', 3)]; });
    check(other.every((e) => e === null), 'Muscle-up e pino não pedem postura');

    // ---------------- 3. Treino em casa ----------------
    const h = await page.evaluate(() => {
      const L = HOME_EX.lsit.levels[3];
      db.off = [todayIso()]; db.homeLog = []; db.homeDraft = {};
      const run = (posture) => {
        db.homeProg = { lsit: { level: 3, target: L.max } }; db.homeDraft = {};
        const st = homeState(todayIso(), 2, 'lsit');
        st.sets.forEach((x) => { x.v = String(L.max); x.done = true; }); st.posture = posture;
        const e = homeFinish(todayIso(), 2);
        return { up: e.items[0].up, level: db.homeProg.lsit.level };
      };
      const no = run(false), yes = run(true);
      homeUndo(todayIso());
      const back = homeState(todayIso(), 2, 'lsit').posture;
      db.homeDraft = {}; db.homeLog = []; db.homeProg = { lsit: { level: 3, target: L.min } }; ui.dow = 2; render();
      return { no, yes, back };
    });
    check(h.no.up === 'posture' && h.no.level === 3, 'Em casa no máximo do nível sem postura: fica no nível');
    check(h.yes.up === 'level' && h.yes.level === 4 && h.back, 'Em casa com postura: sobe; «Desfazer» mantém a marca');
    const H = '[data-home-block="lsit"]', hUp = `${H} [data-action="home-level"] >> nth=1`;
    await page.click(hUp);
    check(await page.evaluate(() => homeProg('lsit').level) === 3, 'Em casa: seta ▶ sem postura não sobe');
    await page.click(`${H} [data-action="home-posture"]`);
    await page.click(`${H} [data-action="home-tick"][data-j="0"]`);
    await page.click(hUp);
    check(await page.evaluate(() => homeProg('lsit').level) === 4, 'Em casa: seta ▶ com postura marcada sobe');
    check(!page.errors.length, `Sem erros na página ${page.errors.join(' | ')}`);

    // ---------------- 4. Dados antigos ----------------
    const old = await page.evaluate(() => {
      const d = freshDb(); delete d.lsitSplit;
      d.cali = { lsit: 3, hs: 3 };
      d.caliLog = { lsit: [{ date: '2026-12-15', level: 2, sets: [10, 10, 10], met: true }, { date: '2026-12-18', level: 3, sets: [10, 10, 10], met: true }] };
      d.sessions = [{ id: 's', date: '2026-12-18', dow: 5, dayName: 'Legs', plan: 1, entries: [], changes: [], prs: [], cali: [{ key: 'lsit', title: 'L-sit', level: 3, name: 'L-sit', unit: 's', target: 10, sets: [10, 10, 10], met: true }] }];
      d.homeProg = { lsit: { level: 3, target: 10 } };
      d.homeLog = [{ id: 'h', date: '2026-12-16', dow: 2, items: [{ key: 'lsit', level: 3, target: 5, sets: [5, 5, 5], met: true }], before: { lsit: { level: 2, target: 10 } } }];
      return JSON.stringify(d);
    });
    page = await open(browser, '2026-12-22', old);
    const read = () => page.evaluate(() => ({ c: db.cali.lsit, hs: db.cali.hs, log: db.caliLog.lsit.map((x) => x.level).join(), s: db.sessions[0].cali[0].level, hp: db.homeProg.lsit.level, hl: db.homeLog[0].items[0].level, hb: db.homeLog[0].before.lsit.level }));
    const want = JSON.stringify({ c: 4, hs: 3, log: '2,4', s: 4, hp: 4, hl: 4, hb: 2 });
    check(JSON.stringify(await read()) === want, 'Dados antigos: quem estava no L-sit completo continua lá');
    await page.evaluate(() => save()); await page.reload();
    check(JSON.stringify(await read()) === want, 'A migração só corre uma vez');
    check(!page.errors.length, `Sem erros na página ${page.errors.join(' | ')}`);
  } finally {
    await browser.close();
  }
  console.log(ok ? '\n✅ PASSOU' : '\n❌ FALHOU');
  process.exit(ok ? 0 : 1);
})();
