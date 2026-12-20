// Pino: nível 3 dividido em 3a–3d (trocas de pé, toe pulls, pés a 2–5 cm, heel pulls),
// depois 4 (pino livre). Dados antigos passam para o 3a; registos do antigo
// nível 3 (tirar os pés da parede) não contam para subir. Meta 2 sessões seguidas.
// Correr: node tests/pino.test.js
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
async function doSets(page, v) {
  await page.click('.tabbar button[data-tab="noite"]');
  await page.waitForSelector('#view-noite .cali-card');
  for (let j = 0; j < 3; j++) {
    await page.fill(`.cali-set[data-cali="hs"][data-j="${j}"] input`, String(v));
    await page.click(`.cali-set[data-cali="hs"][data-j="${j}"] [data-action="cali-tick"]`);
  }
}

(async () => {
  const browser = await chromium.launch();
  try {
    // Dados antigos: nível 3 (índice 2) com a meta cumprida 2 vezes, casa no pino livre (índice 3)
    let page = await open(browser, '2026-12-19');
    const old = await page.evaluate(() => {
      const d = JSON.parse(JSON.stringify(db));
      delete d.hsSplit;
      d.cali = { hs: 2, lsit: 1 };
      d.caliLog = { hs: [{ date: '2026-12-12', level: 2, sets: [10, 10, 10], met: true }, { date: '2026-12-13', level: 2, sets: [10, 10, 10], met: true }] };
      d.homeProg = { handstand: { level: 3, target: 20 } };
      d.homeLog = [{ id: 'x', date: '2026-12-10', dow: 4, items: [{ key: 'handstand', level: 3, target: 20, sets: [20, 20, 20], met: true }], before: { handstand: { level: 3, target: 15 } } }];
      return JSON.stringify(d);
    });
    page = await open(browser, '2026-12-19', old);
    await page.click('.tabbar button[data-tab="noite"]');
    await page.waitForSelector('#view-noite .cali-card');
    const m = await page.evaluate(() => ({
      lvl: caliLevel('hs'), name: caliLvl('hs').name, st: caliStatus('hs'), log: db.caliLog.hs, home: db.homeProg.handstand,
      homeLog: db.homeLog[0].items[0].level, lsit: caliLevel('lsit'), flag: db.hsSplit,
      txt: document.querySelector('#view-noite .cali-card').textContent,
      levels: CALI_BY.hs.levels.map((l, i) => `${lvlNo(CALI_BY.hs.levels, i)} ${l.name} ${caliDose(l)}`),
    }));
    console.log('  ' + m.levels.join('\n  '));
    check(m.levels.length === 7 && /^3a Trocas de pé 3 × 10 reps/.test(m.levels[2]) && /^3b Toe pulls 3 × 5 reps/.test(m.levels[3])
      && /^3c .*2–5 cm.* 3 × 5–10 s/.test(m.levels[4]) && /^3d Heel pulls.* 3 × 2–5 s/.test(m.levels[5]) && /^4 Pino livre/.test(m.levels[6]), 'Níveis 1, 2, 3a–3d, 4');
    check(m.lvl === 2 && m.name === 'Trocas de pé' && m.flag === 1, `Recomeça no 3a (${m.name})`);
    check(/nível 3a\/4/.test(m.txt) && /Meta para subir: 3 × 10 reps em 2 sessões seguidas/.test(m.txt), 'Cartão mostra «nível 3a/4» e a meta para subir');
    check(!m.st.ready && m.log.every((x) => x.prev), 'Registos do antigo nível 3 não contam para subir');
    check(m.home.level === 2 && m.homeLog === 6, `Treino em casa: recomeça no 3a, histórico do pino livre passa ao índice 6 (${JSON.stringify(m.home)}, ${m.homeLog})`);
    check(m.lsit === 1, 'L-sit não mexe');
    check(!/▶ 10 s/.test(m.txt), 'Trocas de pé contam reps (sem cronómetro)');
    // Sábado e domingo com a meta → sugere subir para o 3b
    await doSets(page, 10);
    let seed2 = await page.evaluate(() => localStorage.getItem('planoTreino.v2'));
    page = await open(browser, '2026-12-20', seed2);
    await doSets(page, 10);
    const up = await page.evaluate(() => document.querySelector('#view-noite .cali-card').textContent);
    check(/Sobe para o nível 3b: Toe pulls \(3 × 5 reps\)/.test(up), 'Meta 2 sessões seguidas → «Sobe para o nível 3b: Toe pulls»');
    await page.click('#view-noite .hint-up [data-action="cali-level"]');
    const after = await page.evaluate(() => ({ lvl: caliLevel('hs'), txt: document.querySelector('#view-noite .cali-card').textContent }));
    check(after.lvl === 3 && /nível 3b\/4/.test(after.txt), 'Subiu para o 3b');
    // Dados novos (sem histórico): começa no nível 1
    page = await open(browser, '2026-12-19');
    check(await page.evaluate(() => caliLevel('hs') === 0 && db.hsSplit === 1), 'Instalação nova: começa no nível 1');
    await page.click('.tabbar button[data-tab="noite"]');
    await page.waitForSelector('#view-noite .cali-card');
    check(!page.errors.length, `Sem erros na página ${page.errors.join(' | ')}`);
  } finally {
    await browser.close();
  }
  console.log(ok ? '\n✅ PASSOU' : '\n❌ FALHOU');
  process.exit(ok ? 0 : 1);
})();
