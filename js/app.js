import { store } from './store.js';
import { EXERCISES, MUSCLES, SINCE_OPTIONS, GOALS, exById, labelOf } from './data.js';
import { lineChart, barChart, donut } from './charts.js';
import { reminderDue, askPermission, notify, scheduleToday, downloadICS, todayISO, DAY_LABELS } from './reminders.js';

const $ = (s, el = document) => el.querySelector(s);
const app = $('#app');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const S = { user: null, workouts: [], draft: null, ob: null, progEx: null };

// ---------- Utilitaires ----------
const fmtDate = (iso, opts = { weekday: 'short', day: 'numeric', month: 'short' }) =>
  new Date(iso + 'T12:00:00').toLocaleDateString('fr-FR', opts);
const fmtSec = (s) => (s >= 60 ? `${Math.floor(s / 60)}min${String(s % 60).padStart(2, '0')}` : `${s}s`);
const setVal = (ex, set) => (exById(ex.exId).type === 'hold' ? +set.sec || 0 : +set.reps || 0);
const fmtSet = (ex, set) => {
  const hold = exById(ex.exId).type === 'hold';
  const v = hold ? fmtSec(+set.sec || 0) : `${+set.reps || 0}`;
  return set.kg ? `${v} +${set.kg}kg` : v;
};
const exName = (ex) => ex.customName || exById(ex.exId).name;

function weekStart(d) {
  const x = new Date(d); x.setHours(12, 0, 0, 0);
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
  return x.toISOString().slice(0, 10);
}

function streak(workouts) {
  // Semaines consécutives avec au moins une séance (plus parlant que des jours pour la calisthénie).
  const weeks = new Set(workouts.map((w) => weekStart(w.date + 'T12:00:00')));
  let n = 0; const d = new Date();
  if (!weeks.has(weekStart(d))) d.setDate(d.getDate() - 7);
  while (weeks.has(weekStart(d))) { n++; d.setDate(d.getDate() - 7); }
  return n;
}

function records(workouts) {
  const best = {};
  for (const w of workouts) for (const ex of w.exercises) {
    const key = ex.customName ? 'c:' + ex.customName : ex.exId;
    for (const s of ex.sets) {
      const v = setVal(ex, s);
      if (!best[key] || v > best[key].value) best[key] = { value: v, ex, set: s, date: w.date };
    }
  }
  return best;
}

function toast(msg) {
  const t = document.createElement('div');
  t.className = 'toast glass'; t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(() => t.classList.add('out'), 2200);
  setTimeout(() => t.remove(), 2700);
}

// ---------- Routeur ----------
const routes = { home: viewHome, log: viewLog, history: viewHistory, progress: viewProgress, profile: viewProfile };

async function render() {
  if (!S.user) return viewAuth();
  if (!S.user.profile) return viewOnboarding();
  const [name, arg] = location.hash.replace(/^#\/?/, '').split('/');
  const view = routes[name] || viewHome;
  app.innerHTML = shell(name in routes ? name : 'home', view(arg));
  app.querySelector('.screen')?.focus({ preventScroll: true });
}

function shell(active, content) {
  const tab = (id, icon, label) => `<a href="#/${id}" class="tab ${active === id ? 'on' : ''}" aria-label="${label}">${icon}<span>${label}</span></a>`;
  return `<main class="screen" tabindex="-1">${content}</main>
  <nav class="tabbar glass">
    ${tab('home', ICON.home, 'Accueil')}
    ${tab('history', ICON.list, 'Historique')}
    <a href="#/log" class="tab fab ${active === 'log' ? 'on' : ''}" aria-label="Noter une séance">${ICON.plus}</a>
    ${tab('progress', ICON.chart, 'Progrès')}
    ${tab('profile', ICON.user, 'Profil')}
  </nav>`;
}

// ---------- Auth ----------
function viewAuth(mode = 'login', err = '') {
  app.innerHTML = `
  <main class="screen auth">
    <div class="hero3d" aria-hidden="true">
      <div class="cube">${'<i></i>'.repeat(6)}</div>
      <div class="ring"></div>
    </div>
    <h1 class="logo">Neon<span>Cali</span></h1>
    <p class="muted center">Note tes séances. Vois ta progression. Ne lâche rien.</p>
    <form class="glass card form" id="authForm" data-mode="${mode}">
      <div class="seg">
        <button type="button" data-auth="login" class="${mode === 'login' ? 'on' : ''}">Connexion</button>
        <button type="button" data-auth="register" class="${mode === 'register' ? 'on' : ''}">Créer un compte</button>
      </div>
      ${mode === 'register' ? `<label>Prénom ou pseudo<input name="name" required autocomplete="nickname" maxlength="40"></label>` : ''}
      <label>Email<input name="email" type="email" required autocomplete="email"></label>
      <label>Mot de passe<input name="password" type="password" required minlength="6" autocomplete="${mode === 'login' ? 'current-password' : 'new-password'}"></label>
      ${err ? `<p class="err">${esc(err)}</p>` : ''}
      <button class="btn neon" type="submit">${mode === 'login' ? 'Se connecter' : 'Créer mon compte'}</button>
      ${store.mode === 'local' ? `<p class="tiny muted center">Mode local : le compte est enregistré sur cet appareil.</p>` : ''}
    </form>
  </main>`;
}

app.addEventListener('submit', async (e) => {
  if (e.target.id !== 'authForm') return;
  e.preventDefault();
  const f = new FormData(e.target);
  const mode = e.target.dataset.mode;
  try {
    const data = Object.fromEntries(f);
    S.user = mode === 'login' ? await store.login(data) : await store.register(data);
    await loadWorkouts();
    render();
  } catch (err) { viewAuth(mode, err.message); }
});

// ---------- Onboarding ----------
const OB_STEPS = ['since', 'goals', 'muscles', 'rhythm'];

function viewOnboarding() {
  S.ob ??= { step: 0, data: { since: '', goals: [], muscles: [], perWeek: 3, reminder: { enabled: true, time: '19:00', days: [1, 3, 5] } } };
  const { step, data } = S.ob;
  const key = OB_STEPS[step];
  const chips = (list, field, multi) => `<div class="chips">${list.map((o) => {
    const on = multi ? data[field].includes(o.id) : data[field] === o.id;
    return `<button type="button" class="chip ${on ? 'on' : ''}" data-ob="${field}" data-val="${o.id}" data-multi="${multi ? 1 : ''}">${esc(o.label)}</button>`;
  }).join('')}</div>`;
  let body = '';
  if (key === 'since') body = `<h2>Depuis combien de temps tu pratiques ?</h2>${chips(SINCE_OPTIONS, 'since', false)}`;
  if (key === 'goals') body = `<h2>Tes objectifs ?</h2><p class="muted">Plusieurs choix possibles.</p>${chips(GOALS, 'goals', true)}`;
  if (key === 'muscles') body = `<h2>Les muscles que tu veux cibler</h2><p class="muted">Plusieurs choix possibles.</p>${chips(MUSCLES, 'muscles', true)}`;
  if (key === 'rhythm') body = `<h2>Ton rythme</h2>
    <label>Séances par semaine visées <output id="pwOut">${data.perWeek}</output>
      <input type="range" min="1" max="7" value="${data.perWeek}" data-ob-range="perWeek"></label>
    <h3>Rappel pour noter tes séances</h3>
    ${reminderFields(data.reminder, 'ob')}`;
  const valid = key === 'since' ? !!data.since : key === 'goals' ? data.goals.length : key === 'muscles' ? data.muscles.length : true;
  app.innerHTML = `<main class="screen onboarding">
    <div class="progress-dots">${OB_STEPS.map((_, i) => `<i class="${i <= step ? 'on' : ''}"></i>`).join('')}</div>
    <p class="muted">Salut ${esc(S.user.name)} 👋 Quelques questions pour personnaliser l'app.</p>
    <section class="glass card">${body}</section>
    <div class="row">
      ${step > 0 ? `<button class="btn ghost" data-ob-nav="-1">Retour</button>` : '<span></span>'}
      <button class="btn neon" data-ob-nav="1" ${valid ? '' : 'disabled'}>${step === OB_STEPS.length - 1 ? "C'est parti" : 'Suivant'}</button>
    </div>
  </main>`;
}

function reminderFields(r, scope) {
  return `<label class="switch"><input type="checkbox" data-rem="enabled" data-scope="${scope}" ${r.enabled ? 'checked' : ''}><span></span> Activer le rappel</label>
  <div class="rem ${r.enabled ? '' : 'dim'}">
    <label>Heure<input type="time" value="${r.time}" data-rem="time" data-scope="${scope}"></label>
    <div class="days">${DAY_LABELS.map((l, i) => `<button type="button" class="day ${r.days.includes(i) ? 'on' : ''}" data-rem-day="${i}" data-scope="${scope}">${l}</button>`).join('')}</div>
  </div>`;
}

// ---------- Accueil ----------
function viewHome() {
  const p = S.user.profile;
  const w = S.workouts;
  const thisWeek = w.filter((x) => weekStart(x.date + 'T12:00:00') === weekStart(new Date())).length;
  const pct = Math.min(1, thisWeek / (p.perWeek || 3));
  const last = w[0];
  const due = reminderDue(p, w);
  const loggedToday = w.some((x) => x.date === todayISO());
  const recs = Object.values(records(w)).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 3);
  return `
  <header class="top"><div><p class="muted">${fmtDate(todayISO(), { weekday: 'long', day: 'numeric', month: 'long' })}</p><h1>Salut ${esc(S.user.name)}</h1></div>
    <div class="orb" aria-hidden="true"></div></header>
  ${due ? `<a href="#/log" class="glass card alert">${ICON.bell}<div><b>Tu n'as pas encore noté ta séance</b><p class="muted">Prends 30 secondes pour la noter maintenant.</p></div></a>` : ''}
  <section class="stats">
    <div class="glass card stat"><div class="ringprog" style="--p:${pct}"><b>${thisWeek}/${p.perWeek}</b></div><span>cette semaine</span></div>
    <div class="glass card stat"><b class="big neon-txt">${streak(w)}</b><span>semaines d'affilée</span></div>
    <div class="glass card stat"><b class="big neon-txt2">${w.length}</b><span>séances au total</span></div>
  </section>
  <a href="#/log" class="btn neon block">${loggedToday ? 'Ajouter une autre séance' : 'Noter la séance du jour'}</a>
  ${last ? `<h2 class="sec">Dernière séance</h2>${workoutCard(last)}` : `<div class="glass card center pad"><p>Aucune séance pour l'instant.</p><p class="muted">Note ta première séance pour lancer tes graphiques.</p></div>`}
  ${recs.length ? `<h2 class="sec">Records récents</h2><div class="glass card list">${recs.map((r) => `<div class="li"><span>${esc(exName(r.ex))}</span><b class="neon-txt">${fmtSet(r.ex, r.set)}</b></div>`).join('')}</div>` : ''}`;
}

function workoutCard(w) {
  const sets = w.exercises.reduce((s, e) => s + e.sets.length, 0);
  return `<a href="#/log/${w.id}" class="glass card workout">
    <div class="row"><b>${fmtDate(w.date)}</b><span class="muted">${w.exercises.length} exos · ${sets} séries${w.duration ? ` · ${w.duration} min` : ''}</span></div>
    <ul>${w.exercises.map((e) => `<li><span>${esc(exName(e))}</span><span class="muted">${e.sets.map((s) => fmtSet(e, s)).join(' · ')}</span></li>`).join('')}</ul>
    ${w.note ? `<p class="muted note">“${esc(w.note)}”</p>` : ''}
  </a>`;
}

// ---------- Saisie d'une séance ----------
function newDraft() { return { date: todayISO(), duration: '', note: '', exercises: [] }; }

function viewLog(id) {
  if (!S.draft || (S.draft.id || '') !== (id || '')) {
    const existing = id && S.workouts.find((w) => w.id === id);
    S.draft = existing ? structuredClone(existing) : newDraft();
  }
  const d = S.draft;
  const last = S.workouts.find((w) => w.id !== d.id);
  return `
  <header class="top"><h1>${d.id ? 'Modifier la séance' : 'Nouvelle séance'}</h1></header>
  <section class="glass card grid2">
    <label>Date<input type="date" value="${d.date}" max="${todayISO()}" data-d="date"></label>
    <label>Durée (min)<input type="number" inputmode="numeric" min="0" value="${d.duration || ''}" placeholder="45" data-d="duration"></label>
  </section>
  ${!d.id && !d.exercises.length && last ? `<button class="btn ghost block" data-act="copyLast">${ICON.repeat} Reprendre la séance du ${fmtDate(last.date)}</button>` : ''}
  <div id="exList">${d.exercises.map((ex, i) => exBlock(ex, i)).join('')}</div>
  <button class="btn ghost block" data-act="pick">${ICON.plus} Ajouter un exercice</button>
  <label class="glass card">Note (ressenti, conditions…)<textarea rows="2" data-d="note" placeholder="Bonne séance, grip fatigué…">${esc(d.note)}</textarea></label>
  <div class="row">
    ${d.id ? `<button class="btn danger" data-act="delete">Supprimer</button>` : '<span></span>'}
    <button class="btn neon" data-act="save" ${d.exercises.length ? '' : 'disabled'}>Enregistrer</button>
  </div>`;
}

function exBlock(ex, i) {
  const hold = exById(ex.exId).type === 'hold';
  return `<section class="glass card exblock">
    <div class="row"><h3>${esc(exName(ex))}</h3><button class="icon" data-act="rmEx" data-i="${i}" aria-label="Retirer">${ICON.x}</button></div>
    <div class="sets">
      <div class="sethead"><span>Série</span><span>${hold ? 'Secondes' : 'Reps'}</span><span>Lest kg</span><span></span></div>
      ${ex.sets.map((s, j) => `<div class="setrow">
        <span class="n">${j + 1}</span>
        <input type="number" inputmode="numeric" min="0" value="${hold ? s.sec ?? '' : s.reps ?? ''}" data-set="${hold ? 'sec' : 'reps'}" data-i="${i}" data-j="${j}" placeholder="0">
        <input type="number" inputmode="decimal" min="0" step="0.5" value="${s.kg ?? ''}" data-set="kg" data-i="${i}" data-j="${j}" placeholder="—">
        <button class="icon" data-act="rmSet" data-i="${i}" data-j="${j}" aria-label="Retirer la série">${ICON.x}</button>
      </div>`).join('')}
    </div>
    <button class="btn small ghost" data-act="addSet" data-i="${i}">+ Série</button>
  </section>`;
}

function openPicker(filter = '', muscle = '') {
  const close = () => $('.sheet-wrap')?.remove();
  close();
  const custom = S.user.profile.custom || [];
  const list = EXERCISES.filter((e) => (!muscle || e.muscles.includes(muscle)) && e.name.toLowerCase().includes(filter.toLowerCase()));
  const wrap = document.createElement('div');
  wrap.className = 'sheet-wrap';
  wrap.innerHTML = `<div class="sheet glass" role="dialog" aria-label="Choisir un exercice">
    <div class="row"><h2>Exercice</h2><button class="icon" data-close aria-label="Fermer">${ICON.x}</button></div>
    <input type="search" placeholder="Rechercher…" value="${esc(filter)}" id="pickSearch">
    <div class="chips scroll"><button class="chip ${!muscle ? 'on' : ''}" data-mus="">Tous</button>${MUSCLES.map((m) => `<button class="chip ${muscle === m.id ? 'on' : ''}" data-mus="${m.id}">${m.label}</button>`).join('')}</div>
    <div class="picklist">
      ${list.map((e) => `<button class="pick" data-pick="${e.id}"><span>${esc(e.name)}</span><small>${e.type === 'hold' ? 'temps' : 'reps'} · ${e.muscles.map((m) => labelOf(MUSCLES, m)).join(', ')}</small></button>`).join('')}
      ${custom.filter((c) => c.name.toLowerCase().includes(filter.toLowerCase())).map((c) => `<button class="pick" data-pick-custom="${esc(c.name)}" data-type="${c.type}"><span>${esc(c.name)}</span><small>perso · ${c.type === 'hold' ? 'temps' : 'reps'}</small></button>`).join('')}
    </div>
    <details class="custom"><summary>Créer un exercice perso</summary>
      <div class="row"><input id="customName" placeholder="Nom (ex. Human flag)" maxlength="40">
      <select id="customType"><option value="reps">Reps</option><option value="hold">Temps</option></select>
      <button class="btn small neon" data-add-custom>Ajouter</button></div>
    </details>
  </div>`;
  document.body.appendChild(wrap);
  const search = $('#pickSearch', wrap);
  if (filter) { search.focus(); search.setSelectionRange(filter.length, filter.length); }
  search.addEventListener('input', () => openPicker(search.value, muscle));
  wrap.addEventListener('click', async (e) => {
    const t = e.target.closest('button, .sheet-wrap');
    if (!t) return;
    if (t === wrap || t.hasAttribute('data-close')) return close();
    if (t.dataset.mus !== undefined) return openPicker(search.value, t.dataset.mus);
    const add = (ex) => { S.draft.exercises.push({ ...ex, sets: [{}] }); close(); render(); };
    if (t.dataset.pick) return add({ exId: t.dataset.pick });
    if (t.dataset.pickCustom) return add({ exId: t.dataset.type === 'hold' ? 'custom-hold' : 'custom-reps', customName: t.dataset.pickCustom });
    if (t.hasAttribute('data-add-custom')) {
      const name = $('#customName', wrap).value.trim();
      const type = $('#customType', wrap).value;
      if (!name) return;
      const prof = { ...S.user.profile, custom: [...custom.filter((c) => c.name !== name), { name, type }] };
      S.user = await store.saveProfile(S.user.id, prof);
      add({ exId: type === 'hold' ? 'custom-hold' : 'custom-reps', customName: name });
    }
  });
}

// ---------- Historique ----------
function viewHistory() {
  if (!S.workouts.length) return `<header class="top"><h1>Historique</h1></header><div class="glass card center pad"><p>Rien ici pour l'instant.</p><a class="btn neon" href="#/log">Noter une séance</a></div>`;
  const byMonth = {};
  for (const w of S.workouts) (byMonth[w.date.slice(0, 7)] ??= []).push(w);
  return `<header class="top"><h1>Historique</h1></header>
    ${heatmap()}
    ${Object.entries(byMonth).map(([m, ws]) => `<h2 class="sec">${new Date(m + '-15').toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })}</h2>${ws.map(workoutCard).join('')}`).join('')}`;
}

function heatmap() {
  // 12 dernières semaines, une case par jour.
  const days = new Set(S.workouts.map((w) => w.date));
  const end = new Date(); end.setHours(12);
  const start = new Date(weekStart(end) + 'T12:00:00'); start.setDate(start.getDate() - 7 * 11);
  let cells = '';
  for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
    const iso = d.toISOString().slice(0, 10);
    cells += `<i class="${days.has(iso) ? 'on' : ''}" title="${iso}"></i>`;
  }
  return `<section class="glass card"><p class="muted tiny">12 dernières semaines</p><div class="heat">${cells}</div></section>`;
}

// ---------- Progrès ----------
function viewProgress() {
  const w = [...S.workouts].reverse(); // ordre chronologique
  // Séances par semaine (8 dernières)
  const weeks = [];
  const d = new Date(); d.setDate(d.getDate() - 7 * 7);
  for (let i = 0; i < 8; i++, d.setDate(d.getDate() + 7)) {
    const ws = weekStart(d);
    weeks.push({ label: fmtDate(ws, { day: 'numeric', month: 'numeric' }), value: w.filter((x) => weekStart(x.date + 'T12:00:00') === ws).length });
  }
  // Exercices pratiqués
  const used = [];
  for (const x of w) for (const e of x.exercises) { const k = e.customName ? 'c:' + e.customName : e.exId; if (!used.find((u) => u.key === k)) used.push({ key: k, name: exName(e), ex: e }); }
  if (!S.progEx || !used.find((u) => u.key === S.progEx)) S.progEx = used[0]?.key;
  const sel = used.find((u) => u.key === S.progEx);
  let best = [], vol = [];
  const hold = sel && exById(sel.ex.exId).type === 'hold';
  if (sel) for (const x of w) {
    const exs = x.exercises.filter((e) => (e.customName ? 'c:' + e.customName : e.exId) === sel.key);
    if (!exs.length) continue;
    const vals = exs.flatMap((e) => e.sets.map((s) => setVal(e, s)));
    best.push({ label: fmtDate(x.date, { day: 'numeric', month: 'numeric' }), value: Math.max(...vals) });
    vol.push({ label: fmtDate(x.date, { day: 'numeric', month: 'numeric' }), value: vals.reduce((a, b) => a + b, 0) });
  }
  best = best.slice(-12); vol = vol.slice(-12);
  // Répartition musculaire (séries, 30 derniers jours)
  const since = new Date(); since.setDate(since.getDate() - 30);
  const mus = {};
  for (const x of w) if (new Date(x.date) >= since) for (const e of x.exercises) for (const m of exById(e.exId).muscles) mus[m] = (mus[m] || 0) + e.sets.length;
  const parts = Object.entries(mus).sort((a, b) => b[1] - a[1]).map(([k, v]) => ({ label: labelOf(MUSCLES, k), value: v }));
  const unit = hold ? 's' : ' reps';
  const target = S.user.profile.muscles || [];
  const neglected = target.filter((m) => !mus[m]).map((m) => labelOf(MUSCLES, m));

  return `<header class="top"><h1>Progrès</h1></header>
  <section class="glass card"><h2>Séances par semaine</h2>${barChart(weeks, { unit: ' séances' })}</section>
  <section class="glass card">
    <div class="row"><h2>Par exercice</h2></div>
    ${used.length ? `<select data-prog>${used.map((u) => `<option value="${esc(u.key)}" ${u.key === S.progEx ? 'selected' : ''}>${esc(u.name)}</option>`).join('')}</select>
    <p class="muted tiny">Meilleure série (${hold ? 'secondes' : 'reps'})</p>${lineChart(best, { unit })}
    <p class="muted tiny">Volume total de la séance (${hold ? 'secondes' : 'reps'})</p>${lineChart(vol, { color: '#b6ff00', unit })}` : lineChart([])}
  </section>
  <section class="glass card"><h2>Muscles travaillés <small class="muted">30 jours</small></h2>${donut(parts)}
    ${neglected.length && parts.length ? `<p class="hint">Tu voulais cibler <b>${neglected.join(', ')}</b> mais aucune série ce mois-ci.</p>` : ''}
  </section>`;
}

// ---------- Profil ----------
function viewProfile() {
  const p = S.user.profile;
  return `<header class="top"><h1>Profil</h1></header>
  <section class="glass card">
    <div class="row"><div><h2>${esc(S.user.name)}</h2><p class="muted tiny">${esc(S.user.email)}</p></div><div class="avatar">${esc(S.user.name.slice(0, 1).toUpperCase())}</div></div>
    <div class="list">
      <div class="li"><span>Pratique</span><b>${labelOf(SINCE_OPTIONS, p.since)}</b></div>
      <div class="li"><span>Objectifs</span><b>${p.goals.map((g) => labelOf(GOALS, g)).join(', ')}</b></div>
      <div class="li"><span>Muscles ciblés</span><b>${p.muscles.map((m) => labelOf(MUSCLES, m)).join(', ')}</b></div>
      <div class="li"><span>Séances / semaine</span><b>${p.perWeek}</b></div>
    </div>
    <button class="btn ghost block" data-act="redoOnboarding">Modifier mon profil</button>
  </section>
  <section class="glass card">
    <h2>Rappels</h2>
    ${reminderFields(p.reminder, 'profile')}
    <div class="stack">
      <button class="btn ghost block" data-act="notifPerm">${ICON.bell} Autoriser les notifications</button>
      <button class="btn ghost block" data-act="ics">${ICON.cal} Ajouter le rappel à mon calendrier</button>
      <p class="tiny muted">Sur iPhone, le rappel calendrier sonne même app fermée. Les notifications marchent quand l'app est installée sur l'écran d'accueil.</p>
    </div>
  </section>
  <section class="stack">
    <button class="btn ghost block" data-act="export">Exporter mes données (JSON)</button>
    <button class="btn danger block" data-act="logout">Se déconnecter</button>
    <p class="tiny muted center">Données : ${store.mode === 'local' ? 'sur cet appareil' : 'en ligne (Supabase)'}</p>
  </section>`;
}

// ---------- Événements ----------
app.addEventListener('click', async (e) => {
  const t = e.target.closest('button');
  if (!t) return;

  if (t.dataset.auth) return viewAuth(t.dataset.auth);

  // Onboarding
  if (t.dataset.ob) {
    const { ob: field, val, multi } = t.dataset;
    const data = S.ob.data;
    if (multi) data[field] = data[field].includes(val) ? data[field].filter((x) => x !== val) : [...data[field], val];
    else data[field] = val;
    return viewOnboarding();
  }
  if (t.dataset.obNav) {
    const dir = +t.dataset.obNav;
    if (dir > 0 && S.ob.step === OB_STEPS.length - 1) {
      const profile = { ...(S.user.profile || {}), ...S.ob.data };
      t.disabled = true; t.textContent = 'Enregistrement…';
      try { S.user = await store.saveProfile(S.user.id, profile); }
      catch (err) { toast('Erreur : ' + err.message); t.disabled = false; t.textContent = "C'est parti"; return; }
      S.ob = null;
      if (profile.reminder.enabled) askPermission();
      scheduleReminder();
      location.hash = '#/home';
      return render();
    }
    S.ob.step += dir;
    return viewOnboarding();
  }

  // Rappels (jours)
  if (t.dataset.remDay !== undefined) {
    const r = remTarget(t.dataset.scope);
    const day = +t.dataset.remDay;
    r.days = r.days.includes(day) ? r.days.filter((x) => x !== day) : [...r.days, day].sort();
    return saveReminder(t.dataset.scope);
  }

  const act = t.dataset.act;
  const d = S.draft;
  const i = +t.dataset.i, j = +t.dataset.j;
  switch (act) {
    case 'pick': return openPicker();
    case 'addSet': { const prev = d.exercises[i].sets.at(-1) || {}; d.exercises[i].sets.push({ ...prev }); return render(); }
    case 'rmSet': d.exercises[i].sets.splice(j, 1); if (!d.exercises[i].sets.length) d.exercises.splice(i, 1); return render();
    case 'rmEx': d.exercises.splice(i, 1); return render();
    case 'copyLast': { const last = S.workouts[0]; d.exercises = structuredClone(last.exercises); return render(); }
    case 'save': {
      d.exercises = d.exercises.map((ex) => ({ ...ex, sets: ex.sets.filter((s) => +s.reps || +s.sec) })).filter((ex) => ex.sets.length);
      if (!d.exercises.length) { toast('Ajoute au moins une série avec des reps ou un temps.'); return render(); }
      const saved = await store.saveWorkout(S.user.id, { ...d, duration: +d.duration || null });
      await loadWorkouts();
      const recBefore = records(S.workouts.filter((w) => w.id !== saved.id));
      const pr = saved.exercises.find((ex) => { const k = ex.customName ? 'c:' + ex.customName : ex.exId; const v = Math.max(...ex.sets.map((s) => setVal(ex, s))); return recBefore[k] && v > recBefore[k].value; });
      S.draft = null;
      toast(pr ? `Nouveau record sur ${exName(pr)} 🔥` : 'Séance enregistrée ✅');
      scheduleReminder();
      location.hash = '#/home';
      return;
    }
    case 'delete':
      // Double appui pour confirmer (confirm() est bloqué dans certaines vues web).
      if (!t.dataset.sure) { t.dataset.sure = '1'; t.textContent = 'Appuie encore pour supprimer'; return; }
      await store.deleteWorkout(S.user.id, d.id);
      S.draft = null; await loadWorkouts(); toast('Séance supprimée'); location.hash = '#/history'; return;
    case 'redoOnboarding': S.ob = { step: 0, data: structuredClone(S.user.profile) }; return viewOnboarding();
    case 'notifPerm': {
      const res = await askPermission();
      if (res === 'granted') notify('Notifications activées', 'Tu recevras un rappel pour noter tes séances.');
      else toast(res === 'unsupported' ? "Installe l'app sur l'écran d'accueil pour activer les notifications." : 'Notifications refusées. Active-les dans Réglages.');
      return;
    }
    case 'ics': return downloadICS(S.user.profile.reminder, location.origin + location.pathname);
    case 'export': {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([JSON.stringify({ user: S.user, workouts: S.workouts }, null, 2)], { type: 'application/json' }));
      a.download = `neoncali-${todayISO()}.json`; a.click(); return;
    }
    case 'logout': await store.logout(); S.user = null; S.workouts = []; location.hash = ''; return render();
  }
});

app.addEventListener('input', (e) => {
  const t = e.target;
  if (t.dataset.d) { S.draft[t.dataset.d] = t.value; return; }
  if (t.dataset.set) { S.draft.exercises[+t.dataset.i].sets[+t.dataset.j][t.dataset.set] = t.value === '' ? undefined : +t.value; return; }
  if (t.dataset.obRange) { S.ob.data[t.dataset.obRange] = +t.value; $('#pwOut').textContent = t.value; }
});

app.addEventListener('change', (e) => {
  const t = e.target;
  if (t.dataset.d === 'date') S.draft.date = t.value;
  if (t.dataset.prog !== undefined) { S.progEx = t.value; render(); }
  if (t.dataset.rem) {
    const r = remTarget(t.dataset.scope);
    r[t.dataset.rem] = t.type === 'checkbox' ? t.checked : t.value;
    if (t.dataset.rem === 'enabled' && t.checked) askPermission();
    saveReminder(t.dataset.scope);
  }
});

function remTarget(scope) { return scope === 'ob' ? S.ob.data.reminder : S.user.profile.reminder; }
async function saveReminder(scope) {
  if (scope === 'ob') return viewOnboarding();
  S.user = await store.saveProfile(S.user.id, S.user.profile);
  scheduleReminder();
  render();
}

function scheduleReminder() {
  if (S.user?.profile) scheduleToday(S.user.profile, () => S.workouts.some((w) => w.date === todayISO()));
}

async function loadWorkouts() { S.workouts = S.user ? await store.listWorkouts(S.user.id) : []; }

// ---------- Icônes ----------
const svg = (p) => `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
const ICON = {
  home: svg('<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"/>'),
  list: svg('<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>'),
  plus: svg('<path d="M12 5v14M5 12h14"/>'),
  chart: svg('<path d="M3 3v18h18"/><path d="M7 15l4-4 3 3 6-6"/>'),
  user: svg('<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>'),
  bell: svg('<path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.7 21a2 2 0 0 1-3.4 0"/>'),
  cal: svg('<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>'),
  x: svg('<path d="M18 6L6 18M6 6l12 12"/>'),
  repeat: svg('<path d="M17 1l4 4-4 4"/><path d="M3 11V9a4 4 0 0 1 4-4h14M7 23l-4-4 4-4"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/>'),
};

// ---------- Démarrage ----------
// Toute erreur non gérée (réseau, base de données…) s'affiche au lieu d'échouer en silence.
window.addEventListener('unhandledrejection', (e) => toast('Erreur : ' + (e.reason?.message || e.reason)));
window.addEventListener('hashchange', () => { $('.sheet-wrap')?.remove(); render(); });
document.addEventListener('visibilitychange', () => { if (!document.hidden && S.user) { scheduleReminder(); render(); } });

(async function boot() {
  if ('serviceWorker' in navigator) {
    // Quand une nouvelle version de l'app prend le relais, on recharge une fois pour l'utiliser.
    const hadController = !!navigator.serviceWorker.controller;
    let reloaded = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadController && !reloaded) { reloaded = true; location.reload(); } });
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then((r) => r.update()).catch(() => {});
  }
  try {
    await store.init();
    S.user = await store.currentUser();
    await loadWorkouts();
  } catch (err) { console.error(err); }
  scheduleReminder();
  if (S.user?.profile && reminderDue(S.user.profile, S.workouts)) notify('Séance du jour 💪', "Tu n'as pas encore noté ton entraînement.");
  render();
})();
