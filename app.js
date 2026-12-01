'use strict';
// =====================================================================
// Plano de Treino — toda a lógica da app.
//
// Ideia geral:
//   1. Todos os dados vivem num único objeto `db`, guardado no
//      localStorage do telemóvel (função save()).
//   2. Cada separador tem uma função render...() que gera o HTML a partir
//      do `db`. Quando algo muda, guardamos e voltamos a desenhar.
//   3. Os cliques e as escritas são apanhados por "event delegation":
//      um só listener no <main> que olha para os atributos data-*.
// =====================================================================

const STORAGE_KEY = 'planoTreino.v1';
const DIAS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
const DIAS_CURTOS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const ORDEM_DIAS = [1, 2, 3, 4, 5, 6, 0]; // a semana começa à Segunda

// ---------------------------------------------------------------------
// 1. Datas (sempre em hora local, no formato AAAA-MM-DD)
// ---------------------------------------------------------------------
const pad = (n) => String(n).padStart(2, '0');
const isoDate = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parseDate = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const todayIso = () => isoDate(new Date());

function mondayOf(date) {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); // recua até Segunda
  return d;
}
function fmtDate(iso, withWeekday = true) {
  const d = parseDate(iso);
  const opts = withWeekday ? { weekday: 'short', day: 'numeric', month: 'short' } : { day: 'numeric', month: 'short' };
  return d.toLocaleDateString('pt-PT', opts);
}

// ---------------------------------------------------------------------
// 2. Números (peso com vírgula, como em Portugal)
// ---------------------------------------------------------------------
const num = (v) => { const n = parseFloat(String(v).replace(',', '.')); return Number.isFinite(n) ? n : null; };
const round05 = (n) => Math.round(n * 2) / 2; // arredonda a 0,5 kg
const fmtKg = (n) => (n ?? 0).toLocaleString('pt-PT', { maximumFractionDigits: 2 });
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const clone = (o) => JSON.parse(JSON.stringify(o));

// ---------------------------------------------------------------------
// 3. Guardar e carregar dados (localStorage)
// ---------------------------------------------------------------------
function freshDb() {
  return {
    version: 1,
    plan: clone(DEFAULT_PLAN),
    settings: {
      startDate: isoDate(mondayOf(new Date())), // Segunda-feira da semana 1
      rotationWeeks: 2,  // alternativas rodam a cada 2 semanas
      deloadEvery: 8,    // semana leve a cada 8 semanas
      increment: 2.5,    // quanto subir o peso (kg)
    },
    exercises: {}, // estado por exercício/variante: { next, below, hint }
    sessions: [],  // treinos terminados
    drafts: {},    // treinos em curso (ainda não terminados)
  };
}

function load() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const d = JSON.parse(raw);
      const base = freshDb();
      return { ...base, ...d, settings: { ...base.settings, ...(d.settings || {}) } };
    }
  } catch (e) { console.warn('Não foi possível ler os dados', e); }
  return freshDb();
}

function save() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(db)); }
  catch (e) { toast('⚠️ Não foi possível guardar (memória cheia?)'); }
}

let db = load();

// ---------------------------------------------------------------------
// 4. Regras do plano: semana atual, rotação de variantes, semana leve
// ---------------------------------------------------------------------
// Número da semana desde o início do ciclo (0 = primeira semana)
function weekIndex(iso = todayIso()) {
  const diff = Math.round((mondayOf(parseDate(iso)) - parseDate(db.settings.startDate)) / 864e5);
  return Math.max(0, Math.floor(diff / 7));
}
// A semana 8, 16, 24... é leve
function isDeload(iso = todayIso()) {
  const every = Number(db.settings.deloadEvery) || 0;
  return every > 0 && (weekIndex(iso) + 1) % every === 0;
}
// Que variante usar hoje? Os fixos usam sempre a primeira.
function variantIndex(slot, iso = todayIso()) {
  if (slot.fixed || slot.variants.length < 2) return 0;
  const rw = Math.max(1, Number(db.settings.rotationWeeks) || 2);
  return Math.floor(weekIndex(iso) / rw) % slot.variants.length;
}
function weeksToRotation(iso = todayIso()) {
  const rw = Math.max(1, Number(db.settings.rotationWeeks) || 2);
  return rw - (weekIndex(iso) % rw);
}
function plannedSets(slot, iso) {
  return isDeload(iso) ? Math.max(1, slot.sets - 1) : slot.sets; // semana leve: menos 1 série
}
const isRestDay = (dow) => !db.plan.days[dow] || db.plan.days[dow].exercises.length === 0;

// Última vez que fiz este exercício (procura do treino mais recente para trás)
function lastPerformance(name) {
  for (let i = db.sessions.length - 1; i >= 0; i--) {
    const e = db.sessions[i].entries.find((x) => x.exercise === name);
    if (e) return { date: db.sessions[i].date, sets: e.sets };
  }
  return null;
}

// ---------------------------------------------------------------------
// 5. Treino em curso ("rascunho"). É guardado a cada toque, por isso
//    não se perde nada se a app fechar a meio do treino.
// ---------------------------------------------------------------------
const draftKey = (iso, dow) => `${iso}|${dow}`;

function getDraft(iso, dow) {
  const key = draftKey(iso, dow);
  const draft = db.drafts[key] || { date: iso, dow, entries: [] };
  const day = db.plan.days[dow];
  // Garante que há uma entrada por exercício do plano (o plano pode ter mudado)
  draft.entries = day.exercises.map((slot) => {
    const existing = draft.entries.find((e) => e.slotId === slot.id);
    if (existing) return existing;
    const name = slot.variants[variantIndex(slot, iso)];
    const st = db.exercises[name] || {};
    const last = lastPerformance(name);
    const startW = st.next ?? (last ? Math.max(...last.sets.map((s) => s.w || 0)) : '');
    return {
      slotId: slot.id,
      exercise: name,
      sets: Array.from({ length: plannedSets(slot, iso) }, () => ({ w: startW === '' ? '' : String(startW).replace('.', ','), r: '', done: false })),
    };
  });
  db.drafts[key] = draft;
  return draft;
}

// ---------------------------------------------------------------------
// 6. Terminar treino + PROGRESSÃO AUTOMÁTICA
//    - Máximo de reps em todas as séries  → sugere subir o peso
//    - Abaixo do mínimo 2 vezes seguidas  → baixa 10%
//    - Semana leve                         → não mexe na progressão
// ---------------------------------------------------------------------
function finishWorkout(draft) {
  const day = db.plan.days[draft.dow];
  const deload = isDeload(draft.date);
  const inc = num(db.settings.increment) || 2.5;
  const changes = [];

  const entries = [];
  for (const e of draft.entries) {
    const slot = day.exercises.find((s) => s.id === e.slotId);
    const sets = e.sets.filter((s) => s.done).map((s) => ({ w: num(s.w) ?? 0, r: num(s.r) ?? 0 }));
    if (!slot || sets.length === 0) continue; // exercício não feito: ignora
    entries.push({ slotId: e.slotId, exercise: e.exercise, repMin: slot.repMin, repMax: slot.repMax, planned: e.sets.length, sets });
  }
  if (entries.length === 0) return null;

  if (!deload) {
    for (const e of entries) {
      const st = (db.exercises[e.exercise] ||= { below: 0 });
      const w = Math.max(...e.sets.map((s) => s.w));
      const allMax = e.sets.length >= e.planned && e.sets.every((s) => s.r >= e.repMax);
      const anyBelow = e.sets.some((s) => s.r < e.repMin);

      if (allMax) {
        st.next = round05(w + inc);
        st.below = 0;
        st.hint = { type: 'up', text: `Chegaste ao máximo (${e.repMax} reps) em todas as séries. Sobe para ${fmtKg(st.next)} kg.` };
        changes.push(`⬆️ ${e.exercise}: sobe para ${fmtKg(st.next)} kg`);
      } else if (anyBelow) {
        st.below = (st.below || 0) + 1;
        if (st.below >= 2) {
          st.next = round05(w * 0.9);
          st.below = 0;
          st.hint = { type: 'down', text: `Abaixo de ${e.repMin} reps duas vezes seguidas. Peso baixado 10% para ${fmtKg(st.next)} kg.` };
          changes.push(`⬇️ ${e.exercise}: baixa para ${fmtKg(st.next)} kg`);
        } else {
          st.next = w;
          st.hint = { type: 'warn', text: `Ficaste abaixo de ${e.repMin} reps. Se voltar a acontecer, o peso baixa 10%.` };
        }
      } else {
        st.next = w;
        st.below = 0;
        st.hint = null;
      }
    }
  }

  const session = {
    id: uid(), date: draft.date, dow: draft.dow, dayName: day.name,
    week: weekIndex(draft.date) + 1, deload, entries, changes,
  };
  db.sessions.push(session);
  db.sessions.sort((a, b) => a.date.localeCompare(b.date));
  delete db.drafts[draftKey(draft.date, draft.dow)];
  save();
  return session;
}

// Rascunhos de dias anteriores com séries feitas são guardados automaticamente
// (para o caso de te esqueceres de carregar em "Terminar treino").
function autoFinishOldDrafts() {
  const today = todayIso();
  for (const [key, d] of Object.entries(db.drafts)) {
    if (d.date >= today) continue;
    if (d.entries.some((e) => e.sets.some((s) => s.done)) && db.plan.days[d.dow]) finishWorkout(d);
    delete db.drafts[key];
  }
  save();
}

// ---------------------------------------------------------------------
// 7. Estado da interface (não é guardado)
// ---------------------------------------------------------------------
const ui = {
  tab: 'treino',
  dow: new Date().getDay(), // abre logo no treino de hoje
  chooseOnRest: false,      // ao fim de semana: o utilizador escolheu um treino?
  progExercise: null,
  progMetric: 'peso',
};

const $ = (sel) => document.querySelector(sel);
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => t.classList.remove('show'), 2600);
}

function setHeader(title, sub) {
  $('#titulo').textContent = title;
  $('#subtitulo').textContent = sub || '';
}

function render() {
  for (const v of ['treino', 'progresso', 'plano']) $(`#view-${v}`).hidden = ui.tab !== v;
  document.querySelectorAll('.tabbar button').forEach((b) => b.classList.toggle('active', b.dataset.tab === ui.tab));
  if (ui.tab === 'treino') renderTreino();
  if (ui.tab === 'progresso') renderProgresso();
  if (ui.tab === 'plano') renderPlano();
}

// =====================================================================
// SEPARADOR "TREINO"
// =====================================================================
function renderTreino() {
  const iso = todayIso();
  const todayDow = new Date().getDay();
  const dow = ui.dow;
  const day = db.plan.days[dow];
  const week = weekIndex(iso) + 1;
  const deload = isDeload(iso);
  const view = $('#view-treino');

  setHeader(
    dow === todayDow ? `Hoje · ${day.name || 'Descanso'}` : `${DIAS[dow]} · ${day.name || 'Descanso'}`,
    `${DIAS[todayDow]}, ${fmtDate(iso, false)} · Semana ${week}${deload ? ' (leve)' : ''}`
  );

  // Seletor de dias (Seg ... Dom)
  const chips = ORDEM_DIAS.map((d) => {
    const cls = ['chip', d === dow ? 'active' : '', d === todayDow ? 'today' : '', isRestDay(d) ? 'rest' : ''].join(' ');
    return `<button class="${cls}" data-action="pick-day" data-dow="${d}">${DIAS_CURTOS[d]}${db.plan.days[d].name ? ' · ' + esc(db.plan.days[d].name) : ''}</button>`;
  }).join('');

  // Dia de descanso (fim de semana): mensagem + opção de escolher um treino
  if (isRestDay(dow)) {
    const options = ORDEM_DIAS.filter((d) => !isRestDay(d))
      .map((d) => `<button class="btn" data-action="pick-day" data-dow="${d}">${DIAS_CURTOS[d]} · ${esc(db.plan.days[d].name)}</button>`).join('');
    view.innerHTML = `
      <div class="chips">${chips}</div>
      <div class="card rest-box">
        <div class="big">😴</div>
        <h2>Dia de descanso</h2>
        <p class="muted">O descanso também faz parte do treino. Os músculos crescem quando recuperam.</p>
        <p class="small muted">Queres treinar na mesma? Escolhe um treino:</p>
        <div class="day-grid">${options}</div>
      </div>`;
    return;
  }

  // Já terminei este treino hoje? Mostra o resumo.
  const doneToday = db.sessions.find((s) => s.date === iso && s.dow === dow);
  if (doneToday && !db.drafts[draftKey(iso, dow)]) {
    view.innerHTML = `
      <div class="chips">${chips}</div>
      <div class="banner banner-done">
        <h2 style="margin:0 0 6px">✅ Treino concluído</h2>
        <p style="margin:0 0 8px">${doneToday.entries.length} ${doneToday.entries.length === 1 ? 'exercício registado' : 'exercícios registados'}${doneToday.deload ? ' (semana leve, sem progressão)' : ''}.</p>
        ${doneToday.changes.length ? `<p style="margin:0">${doneToday.changes.map(esc).join('<br>')}</p>` : '<p class="muted" style="margin:0">Sem alterações de peso desta vez.</p>'}
      </div>
      ${sessionDetails(doneToday, true)}
      <button class="btn btn-block" data-action="redo">Registar este treino outra vez</button>`;
    return;
  }

  const draft = getDraft(iso, dow);
  const cards = day.exercises.map((slot, i) => exerciseCard(slot, draft.entries[i], iso)).join('');

  view.innerHTML = `
    <div class="chips">${chips}</div>
    ${deload ? `<div class="banner banner-deload">🌙 <b>Semana leve</b> (semana ${week}). Menos uma série e o mesmo peso. Aproveita para recuperar.</div>` : ''}
    ${cards}
    <button class="btn btn-primary btn-block" data-action="finish">Terminar treino</button>
    <p class="small muted" style="text-align:center">Tudo o que escreves fica guardado automaticamente.</p>`;
}

function exerciseCard(slot, entry, iso) {
  const name = entry.exercise;
  const st = db.exercises[name] || {};
  const last = lastPerformance(name);
  const vi = variantIndex(slot, iso);

  let tag = '';
  if (slot.fixed) tag = '<span class="tag tag-accent">Fixo</span>';
  else if (slot.variants.length > 1) {
    const w = weeksToRotation(iso);
    tag = `<span class="tag">Variante ${vi + 1}/${slot.variants.length} · muda em ${w} sem.</span>`;
  }

  const lastTxt = last
    ? `Última (${fmtDate(last.date, false)}): ${last.sets.map((s) => `${fmtKg(s.w)}×${s.r}`).join(', ')}`
    : 'Primeira vez com esta variante';

  const hint = st.hint ? `<div class="hint hint-${st.hint.type}">${esc(st.hint.text)}</div>` : '';

  const rows = entry.sets.map((s, j) => {
    const lastR = last && last.sets[j] ? last.sets[j].r : slot.repMax;
    return `
      <div class="set ${s.done ? 'done' : ''}" data-slot="${slot.id}" data-set="${j}">
        <span class="n">${j + 1}</span>
        <div class="inp"><input type="text" inputmode="decimal" data-field="w" value="${esc(s.w)}" placeholder="0" aria-label="Peso série ${j + 1}"><span>kg</span></div>
        <div class="inp"><input type="text" inputmode="numeric" data-field="r" value="${esc(s.r)}" placeholder="${lastR}" aria-label="Repetições série ${j + 1}"><span>reps</span></div>
        <button class="check" data-action="toggle-set" aria-label="Marcar série ${j + 1} como feita">✓</button>
      </div>`;
  }).join('');

  return `
    <article class="card">
      <div class="ex-head"><h3>${esc(name)}</h3>${tag}</div>
      <p class="ex-meta">${entry.sets.length} × ${slot.repMin}–${slot.repMax} reps · ${esc(lastTxt)}</p>
      ${hint}
      ${rows}
    </article>`;
}

// =====================================================================
// SEPARADOR "PROGRESSO" — gráfico por exercício + histórico
// =====================================================================
function renderProgresso() {
  setHeader('Progresso', `${db.sessions.length} treinos registados`);
  const view = $('#view-progresso');

  if (db.sessions.length === 0) {
    view.innerHTML = `<div class="card rest-box"><div class="big">📈</div><h2>Ainda sem dados</h2>
      <p class="muted">Termina o primeiro treino e o teu progresso aparece aqui.</p></div>`;
    return;
  }

  // Lista de todos os exercícios com histórico
  const names = [...new Set(db.sessions.flatMap((s) => s.entries.map((e) => e.exercise)))].sort((a, b) => a.localeCompare(b));
  if (!names.includes(ui.progExercise)) ui.progExercise = names[0];

  // Pontos do gráfico: um por treino
  const points = [];
  for (const s of db.sessions) {
    const e = s.entries.find((x) => x.exercise === ui.progExercise);
    if (!e) continue;
    const top = Math.max(...e.sets.map((x) => x.w));
    const e1rm = Math.max(...e.sets.map((x) => x.w * (1 + x.r / 30))); // fórmula de Epley
    points.push({ date: s.date, y: ui.progMetric === 'peso' ? top : Math.round(e1rm * 10) / 10, deload: s.deload, sets: e.sets });
  }
  const best = Math.max(...points.map((p) => p.y));
  const lastP = points[points.length - 1];

  const histHtml = [...db.sessions].reverse().map((s) => sessionDetails(s)).join('');

  view.innerHTML = `
    <div class="card">
      <label class="field">Exercício
        <select data-action="prog-exercise">${names.map((n) => `<option ${n === ui.progExercise ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>
      </label>
      <div class="row" style="margin-bottom:8px">
        <div class="seg">
          <button data-action="prog-metric" data-metric="peso" class="${ui.progMetric === 'peso' ? 'active' : ''}">Peso máximo</button>
          <button data-action="prog-metric" data-metric="1rm" class="${ui.progMetric === '1rm' ? 'active' : ''}">1RM estimado</button>
        </div>
      </div>
      ${chartSvg(points)}
      <div class="stats">
        <div class="stat"><b>${fmtKg(best)} kg</b><span>Recorde</span></div>
        <div class="stat"><b>${fmtKg(lastP.y)} kg</b><span>Último</span></div>
        <div class="stat"><b>${points.length}</b><span>Treinos</span></div>
      </div>
    </div>
    <div class="card">
      <h2>Histórico de treinos</h2>
      ${histHtml}
    </div>`;
}

// Gráfico de linhas desenhado à mão em SVG (sem bibliotecas)
function chartSvg(points) {
  const W = 340, H = 180, L = 36, R = 10, T = 12, B = 26;
  if (points.length === 0) return '';
  let min = Math.min(...points.map((p) => p.y)), max = Math.max(...points.map((p) => p.y));
  if (min === max) { min -= 5; max += 5; }
  const padY = (max - min) * 0.1; min = Math.max(0, min - padY); max += padY;
  const x = (i) => L + (points.length === 1 ? (W - L - R) / 2 : (i * (W - L - R)) / (points.length - 1));
  const y = (v) => T + (H - T - B) * (1 - (v - min) / (max - min));

  let grid = '';
  for (let k = 0; k <= 3; k++) {
    const v = min + ((max - min) * k) / 3;
    grid += `<line class="grid" x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}"/>
             <text class="axis" x="${L - 6}" y="${y(v) + 4}" text-anchor="end">${Math.round(v)}</text>`;
  }
  const line = points.map((p, i) => `${x(i)},${y(p.y)}`).join(' ');
  const dots = points.map((p, i) => `<circle class="dot ${p.deload ? 'deload' : ''}" cx="${x(i)}" cy="${y(p.y)}" r="4"><title>${fmtDate(p.date)}: ${fmtKg(p.y)} kg</title></circle>`).join('');
  const first = points[0].date, last = points[points.length - 1].date;
  const labels = `<text class="axis" x="${L}" y="${H - 6}">${fmtDate(first, false)}</text>` +
    (points.length > 1 ? `<text class="axis" x="${W - R}" y="${H - 6}" text-anchor="end">${fmtDate(last, false)}</text>` : '');

  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Gráfico de progresso">${grid}<polyline class="line" points="${line}"/>${dots}${labels}</svg>`;
}

function sessionDetails(s, open = false) {
  const items = s.entries.map((e) => `<li><b>${esc(e.exercise)}</b>: ${e.sets.map((x) => `${fmtKg(x.w)}×${x.r}`).join(', ')}</li>`).join('');
  return `
    <details class="hist" ${open ? 'open' : ''}>
      <summary><b>${fmtDate(s.date)}</b> <span>${esc(s.dayName || DIAS[s.dow])}</span>${s.deload ? ' <span class="tag tag-warn">leve</span>' : ''}</summary>
      <ul>${items}</ul>
      ${open ? '' : `<button class="btn btn-sm btn-danger" data-action="delete-session" data-id="${s.id}">Apagar este treino</button>`}
    </details>`;
}

// =====================================================================
// SEPARADOR "PLANO" — editar exercícios, definições e backup
// =====================================================================
function renderPlano() {
  setHeader('Plano', 'Edita o teu plano, definições e backup');
  const s = db.settings;
  const view = $('#view-plano');

  const days = ORDEM_DIAS.map((d) => {
    const day = db.plan.days[d];
    const exs = day.exercises.map((slot, i) => `
      <details class="ex-edit">
        <summary>${esc(slot.variants[0] || 'Novo exercício')} <span class="tag">${slot.sets}×${slot.repMin}–${slot.repMax}${slot.fixed ? ' · fixo' : ''}</span></summary>
        <label class="field">Variantes (uma por linha; a primeira é a principal)
          <textarea rows="3" data-edit="variants" data-dow="${d}" data-i="${i}">${esc(slot.variants.join('\n'))}</textarea>
        </label>
        <div class="grid3">
          <label class="field">Séries<input type="number" inputmode="numeric" min="1" data-edit="sets" data-dow="${d}" data-i="${i}" value="${slot.sets}"></label>
          <label class="field">Reps mín.<input type="number" inputmode="numeric" min="1" data-edit="repMin" data-dow="${d}" data-i="${i}" value="${slot.repMin}"></label>
          <label class="field">Reps máx.<input type="number" inputmode="numeric" min="1" data-edit="repMax" data-dow="${d}" data-i="${i}" value="${slot.repMax}"></label>
        </div>
        <label class="checkline"><input type="checkbox" data-edit="fixed" data-dow="${d}" data-i="${i}" ${slot.fixed ? 'checked' : ''}> Exercício fixo (não roda)</label>
        <div class="row">
          <button class="btn btn-sm" data-action="move-ex" data-dir="-1" data-dow="${d}" data-i="${i}">↑</button>
          <button class="btn btn-sm" data-action="move-ex" data-dir="1" data-dow="${d}" data-i="${i}">↓</button>
          <span class="spacer"></span>
          <button class="btn btn-sm btn-danger" data-action="delete-ex" data-dow="${d}" data-i="${i}">Apagar</button>
        </div>
      </details>`).join('');
    return `
      <div class="card">
        <div class="row"><h2 style="margin:0">${DIAS[d]}</h2><span class="spacer"></span>
          <input style="width:55%" placeholder="Descanso" data-edit="dayName" data-dow="${d}" value="${esc(day.name)}" aria-label="Nome do treino de ${DIAS[d]}"></div>
        ${exs || '<p class="small muted">Sem exercícios: dia de descanso.</p>'}
        <button class="btn btn-sm" style="margin-top:8px" data-action="add-ex" data-dow="${d}">+ Adicionar exercício</button>
      </div>`;
  }).join('');

  view.innerHTML = `
    <div class="card">
      <h2>Definições</h2>
      <label class="field">Início do ciclo (Segunda-feira da semana 1)
        <input type="date" data-setting="startDate" value="${s.startDate}"></label>
      <div class="grid3">
        <label class="field">Rodar (semanas)<input type="number" inputmode="numeric" min="1" data-setting="rotationWeeks" value="${s.rotationWeeks}"></label>
        <label class="field">Leve a cada (sem.)<input type="number" inputmode="numeric" min="0" data-setting="deloadEvery" value="${s.deloadEvery}"></label>
        <label class="field">Subir (kg)<input type="text" inputmode="decimal" data-setting="increment" value="${fmtKg(s.increment)}"></label>
      </div>
      <p class="small muted" style="margin:0">Estás na semana ${weekIndex() + 1}${isDeload() ? ' (semana leve)' : ''}.</p>
    </div>
    ${days}
    <div class="card">
      <h2>Backup</h2>
      <p class="small muted">Os dados ficam só neste telemóvel. Exporta um backup de vez em quando (por exemplo para o iCloud Drive).</p>
      <div class="row">
        <button class="btn btn-primary" data-action="export">Exportar backup</button>
        <button class="btn" data-action="import">Importar backup</button>
      </div>
      <p class="small muted" style="margin-top:14px">Repor o plano original não apaga o histórico.</p>
      <button class="btn btn-sm btn-danger" data-action="reset-plan">Repor plano original</button>
    </div>`;
}

// =====================================================================
// EVENTOS (event delegation: um listener para tudo)
// =====================================================================
document.querySelector('.tabbar').addEventListener('click', (ev) => {
  const b = ev.target.closest('button[data-tab]');
  if (!b) return;
  ui.tab = b.dataset.tab;
  render();
  window.scrollTo(0, 0);
});

const main = document.querySelector('main');

main.addEventListener('click', (ev) => {
  const el = ev.target.closest('[data-action]');
  if (!el) return;
  const a = el.dataset.action;
  const iso = todayIso();

  if (a === 'pick-day') { ui.dow = Number(el.dataset.dow); render(); window.scrollTo(0, 0); }

  if (a === 'toggle-set') {
    const row = el.closest('.set');
    const entry = getDraft(iso, ui.dow).entries.find((e) => e.slotId === row.dataset.slot);
    const s = entry.sets[Number(row.dataset.set)];
    s.done = !s.done;
    // Se não escreveste as reps, assume o valor sugerido (placeholder)
    if (s.done && s.r === '') {
      const inp = row.querySelector('[data-field="r"]');
      s.r = inp.placeholder; inp.value = s.r;
    }
    row.classList.toggle('done', s.done);
    save();
  }

  if (a === 'finish') {
    const draft = getDraft(iso, ui.dow);
    const session = finishWorkout(draft);
    if (!session) { toast('Marca pelo menos uma série como feita ✓'); return; }
    toast('Treino guardado 💪');
    render(); window.scrollTo(0, 0);
  }

  if (a === 'redo') { getDraft(iso, ui.dow); save(); render(); }

  if (a === 'prog-metric') { ui.progMetric = el.dataset.metric; render(); }

  if (a === 'delete-session') {
    if (!confirm('Apagar este treino do histórico?')) return;
    db.sessions = db.sessions.filter((s) => s.id !== el.dataset.id);
    save(); render(); toast('Treino apagado');
  }

  // --- Editor do plano ---
  const dow = Number(el.dataset.dow), i = Number(el.dataset.i);
  if (a === 'add-ex') {
    db.plan.days[dow].exercises.push({ id: uid(), variants: ['Novo exercício'], sets: 3, repMin: 8, repMax: 12, fixed: false });
    save(); render();
    const all = document.querySelectorAll(`details.ex-edit`);
    const added = [...all].filter((d) => d.querySelector(`[data-dow="${dow}"]`)).pop();
    if (added) { added.open = true; added.scrollIntoView({ block: 'center' }); }
  }
  if (a === 'delete-ex') {
    if (!confirm('Apagar este exercício do plano? (o histórico mantém-se)')) return;
    db.plan.days[dow].exercises.splice(i, 1); save(); render();
  }
  if (a === 'move-ex') {
    const list = db.plan.days[dow].exercises, j = i + Number(el.dataset.dir);
    if (j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]]; save(); render();
  }
  if (a === 'reset-plan') {
    if (!confirm('Repor o plano original? As tuas alterações ao plano perdem-se.')) return;
    db.plan = clone(DEFAULT_PLAN); db.drafts = {}; save(); render(); toast('Plano reposto');
  }
  if (a === 'export') exportBackup();
  if (a === 'import') $('#ficheiro-import').click();
});

// Escrever nos campos de peso/reps do treino
main.addEventListener('input', (ev) => {
  const inp = ev.target;
  if (!inp.dataset.field) return;
  const row = inp.closest('.set');
  const entry = getDraft(todayIso(), ui.dow).entries.find((e) => e.slotId === row.dataset.slot);
  const j = Number(row.dataset.set);
  entry.sets[j][inp.dataset.field] = inp.value.trim();
  // Mudar o peso de uma série copia-o para as séries seguintes ainda por fazer
  if (inp.dataset.field === 'w') {
    const card = row.closest('.card');
    for (let k = j + 1; k < entry.sets.length; k++) {
      if (entry.sets[k].done) continue;
      entry.sets[k].w = inp.value.trim();
      card.querySelector(`.set[data-set="${k}"] [data-field="w"]`).value = inp.value.trim();
    }
  }
  save();
});

// Alterações no editor do plano e nas definições (evento "change" = ao sair do campo)
main.addEventListener('change', (ev) => {
  const el = ev.target;
  if (el.dataset.action === 'prog-exercise') { ui.progExercise = el.value; render(); return; }

  if (el.dataset.setting) {
    const k = el.dataset.setting;
    if (k === 'startDate') { if (el.value) db.settings.startDate = isoDate(mondayOf(parseDate(el.value))); }
    else if (k === 'increment') db.settings.increment = num(el.value) || 2.5;
    else db.settings[k] = Math.max(k === 'deloadEvery' ? 0 : 1, parseInt(el.value, 10) || 0);
    db.drafts = {}; // o plano da semana pode ter mudado
    save(); render(); toast('Definições guardadas');
    return;
  }

  if (el.dataset.edit) {
    const dow = Number(el.dataset.dow), i = Number(el.dataset.i), k = el.dataset.edit;
    if (k === 'dayName') { db.plan.days[dow].name = el.value.trim(); save(); toast('Guardado'); return; }
    const slot = db.plan.days[dow].exercises[i];
    if (k === 'variants') {
      const v = el.value.split('\n').map((x) => x.trim()).filter(Boolean);
      slot.variants = v.length ? v : ['Novo exercício'];
    } else if (k === 'fixed') slot.fixed = el.checked;
    else slot[k] = Math.max(1, parseInt(el.value, 10) || 1);
    if (slot.repMin > slot.repMax) [slot.repMin, slot.repMax] = [slot.repMax, slot.repMin];
    // Descarta rascunhos de hoje deste dia para refletirem o plano novo
    for (const key of Object.keys(db.drafts)) if (db.drafts[key].dow === dow) delete db.drafts[key];
    save();
    const summary = el.closest('details').querySelector('summary');
    summary.innerHTML = `${esc(slot.variants[0])} <span class="tag">${slot.sets}×${slot.repMin}–${slot.repMax}${slot.fixed ? ' · fixo' : ''}</span>`;
    toast('Guardado');
  }
});

// ---------------------------------------------------------------------
// 8. Backup: exportar e importar um ficheiro JSON
// ---------------------------------------------------------------------
async function exportBackup() {
  const json = JSON.stringify(db, null, 2);
  const name = `treino-backup-${todayIso()}.json`;
  const file = new File([json], name, { type: 'application/json' });
  // No iPhone, a folha "Partilhar" permite guardar em Ficheiros/iCloud Drive
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: 'Backup do treino' }); return; }
    catch (e) { if (e.name === 'AbortError') return; }
  }
  const url = URL.createObjectURL(file);
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  toast('Backup exportado');
}

$('#ficheiro-import').addEventListener('change', async (ev) => {
  const f = ev.target.files[0];
  ev.target.value = '';
  if (!f) return;
  try {
    const data = JSON.parse(await f.text());
    if (!data.plan || !Array.isArray(data.sessions)) throw new Error('formato');
    if (!confirm(`Importar backup com ${data.sessions.length} treinos? Os dados atuais serão substituídos.`)) return;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    db = load();
    render(); toast('Backup importado ✅');
  } catch (e) {
    toast('Ficheiro inválido');
  }
});

// ---------------------------------------------------------------------
// 9. Arranque
// ---------------------------------------------------------------------
autoFinishOldDrafts();
render();

// Se a app ficar aberta de um dia para o outro, volta ao treino do dia
let lastDay = todayIso();
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && todayIso() !== lastDay) {
    lastDay = todayIso();
    ui.dow = new Date().getDay();
    autoFinishOldDrafts();
    render();
  }
});

// Pede ao browser para não apagar os dados quando há pouco espaço
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});

// Regista o service worker (é ele que faz a app funcionar offline)
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch((e) => console.warn('SW falhou', e));
  });
}
