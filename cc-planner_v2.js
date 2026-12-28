/* Command center app v2 - Planner tab.
   A day timeline that shares data with the rest of the app:
   - your own planned items (collection "plan"), with repeats
   - appointments from the Appointments tab (collection "appts")
   - workouts you log in the Workouts tab (collection "data/users/me")
   - the grocery count from the Kitchen tab (collections "pantry" and "grocery")
   Everything stays on this phone through cc-store_v1.js. */
(() => {
  const $ = i => document.getElementById(i);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const pad = n => String(n).padStart(2, '0');
  const iso = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const pdate = s => { const [y, m, d] = String(s).split('-').map(Number); return new Date(y, (m || 1) - 1, d || 1); };
  const addDays = (s, n) => { const d = pdate(s); d.setDate(d.getDate() + n); return iso(d); };
  const today = () => iso(new Date());
  const toMin = t => { if (!t) return null; const [h, m] = t.split(':').map(Number); return h * 60 + (m || 0); };
  const fromMin = n => pad(Math.floor(n / 60) % 24) + ':' + pad(n % 60);
  const t12 = t => { if (!t) return ''; const [h, m] = t.split(':').map(Number); return ((h % 12) || 12) + ':' + pad(m) + (h < 12 ? ' AM' : ' PM'); };
  const dur = n => n >= 60 ? Math.floor(n / 60) + ' h' + (n % 60 ? ' ' + (n % 60) + ' min' : '') : n + ' min';
  const COLORS = { ora: 'Orange', tur: 'Turquoise', pur: 'Purple' };
  const KINDS = { task: 'Task', appt: 'Appointment', workout: 'Workout', errand: 'Grocery run' };
  const REPEATS = { none: 'Does not repeat', daily: 'Every day', weekdays: 'Weekdays', weekly: 'Every week' };

  const S = { plan: [], appts: [], wl: [], pantry: [], grocery: [] };
  let db = null, day = today(), editing = null, editingOcc = null;

  /* ---------- data ---------- */
  function occurs(p, d) {
    if (!p.date || d < p.date) return false;
    if (p.skip && p.skip[d]) return false;
    const r = p.repeat || 'none';
    if (r === 'none') return d === p.date;
    if (r === 'daily') return true;
    const wd = pdate(d).getDay();
    if (r === 'weekdays') return wd >= 1 && wd <= 5;
    if (r === 'weekly') return wd === pdate(p.date).getDay();
    return false;
  }
  const sessionsOn = d => S.wl.filter(x => x.kind === 'session' && x.payload && x.payload.date === d).map(x => x.payload);
  const toBuyCount = () => S.pantry.filter(p => p.low || p.out).length + S.grocery.filter(g => !g.done).length;

  function itemsFor(d) {
    const out = [];
    const logged = sessionsOn(d);
    for (const p of S.plan) {
      if (!occurs(p, d)) continue;
      const auto = p.kind === 'workout' && logged.length > 0;
      out.push({ src: 'plan', id: p.id, title: p.title || 'Untitled', start: p.start || '', mins: +p.mins || 30, color: p.color || 'ora',
        kind: p.kind || 'task', done: !!(p.done && p.done[d]) || auto, auto, notes: p.notes || '', repeat: p.repeat || 'none' });
    }
    for (const a of S.appts) {
      if (a.date !== d) continue;
      out.push({ src: 'appt', id: a.id, title: a.title || 'Appointment', start: a.time || '', mins: +a.mins || 30, color: 'tur',
        kind: 'appt', done: !!a.done, where: a.where || '', rem: !!a.rem });
    }
    for (const w of logged) {
      const t = w.submittedAt ? new Date(w.submittedAt) : null;
      const start = t && iso(t) === d ? pad(t.getHours()) + ':' + pad(t.getMinutes()) : '';
      out.push({ src: 'wl', id: w.id || '', title: (w.name || 'Workout') + ' logged', start: '', mins: 0, color: 'pur', kind: 'workout', done: true, loggedAt: start });
    }
    return out;
  }

  async function put(c, id, data, partial) {
    if (!db) return false;
    try { const ref = id ? db.collection(c).doc(id) : db.collection(c).doc(); partial ? await ref.update(data) : await ref.set(data); return true; }
    catch (e) { say('That did not save. Try again.'); return false; }
  }
  async function del(c, id) { if (db && id) { try { await db.collection(c).doc(id).delete(); } catch (e) { say('That did not delete.'); } } }
  function say(t) { const b = $('status'); if (!b) return; b.textContent = t || ''; b.hidden = !t; if (t) setTimeout(() => { if (b.textContent === t) b.hidden = true; }, 5000); }

  /* ---------- render ---------- */
  function render() {
    if (!$('pl-week')) return;
    const t = today();
    const sel = pdate(day);
    $('pl-sub').textContent = day === t ? 'Today, ' + sel.toLocaleDateString(undefined, { month: 'long', day: 'numeric' })
      : sel.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });

    // week strip, Sunday to Saturday
    const ws = addDays(day, -sel.getDay());
    let w = '';
    for (let i = 0; i < 7; i++) {
      const d = addDays(ws, i), dd = pdate(d), n = itemsFor(d).length;
      w += `<button type="button" class="wk${d === day ? ' on' : ''}${d === t ? ' now' : ''}" data-pact="day" data-d="${d}" aria-label="${esc(dd.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' }))}${n ? ', ' + n + ' planned' : ''}">
        <span>${dd.toLocaleDateString(undefined, { weekday: 'narrow' })}</span><b>${dd.getDate()}</b><i>${n ? '•'.repeat(Math.min(n, 3)) : ''}</i></button>`;
    }
    $('pl-week').innerHTML = w;
    $('pl-today').hidden = day === t;

    const items = itemsFor(day);
    const timed = items.filter(x => x.start).sort((a, b) => toMin(a.start) - toMin(b.start));
    const anytime = items.filter(x => !x.start);
    const total = items.length, done = items.filter(x => x.done).length;
    $('pl-prog').innerHTML = total ? `<div class="bar"><i style="width:${Math.round(done / total * 100)}%"></i></div><small>${done} of ${total} done</small>` : '';

    $('pl-any').innerHTML = anytime.map(row).join('') || '';
    $('pl-any-h').hidden = !anytime.length;

    let h = '', prevEnd = null;
    const nowMin = day === t ? new Date().getHours() * 60 + new Date().getMinutes() : null;
    let nowShown = nowMin === null;
    for (const x of timed) {
      const s = toMin(x.start);
      if (!nowShown && nowMin < s) { h += nowRow(nowMin); nowShown = true; }
      if (prevEnd !== null && s - prevEnd >= 15) h += `<div class="tl-free">${dur(s - prevEnd)} free</div>`;
      h += row(x);
      prevEnd = Math.max(prevEnd ?? 0, s + (x.mins || 0));
    }
    if (!nowShown && timed.length) h += nowRow(nowMin);
    $('pl-line').innerHTML = h || `<div class="empty">${anytime.length ? 'Nothing at a set time.' : 'Nothing planned. Tap Add to plan your day.'}</div>`;
    fillTile();
  }
  function nowRow(n) { return `<div class="tl-now"><span>Now · ${t12(fromMin(n))}</span></div>`; }
  function row(x) {
    const s = toMin(x.start), end = x.start && x.mins ? fromMin(s + x.mins) : '';
    const when = x.start ? t12(x.start) + (end ? '–' + t12(end) : '') + (x.mins ? ' · ' + dur(x.mins) : '') : (x.loggedAt ? 'Logged at ' + t12(x.loggedAt) : 'Anytime');
    const extra = x.kind === 'errand' ? (toBuyCount() ? toBuyCount() + ' on your grocery list' : 'Grocery list is empty') : x.kind === 'appt' ? (x.rem ? 'Reminder' : 'Appointment') + (x.where ? ' · ' + x.where : '')
      : x.kind === 'workout' ? (x.src === 'wl' ? 'From your workout log' : x.auto ? 'Done: workout logged today' : 'Opens your workout log') : (x.repeat && x.repeat !== 'none' ? REPEATS[x.repeat] : '');
    const tick = x.src === 'wl' || x.auto
      ? `<span class="tl-dot c-${x.color} on" aria-label="Done">✓</span>`
      : `<button type="button" class="tl-dot c-${x.color}${x.done ? ' on' : ''}" data-pact="done" data-src="${x.src}" data-id="${esc(x.id)}" aria-label="${x.done ? 'Done, tap to undo' : 'Mark done'}">${x.done ? '✓' : ''}</button>`;
    const open = x.src === 'appt' ? `data-act="edit-appt" data-id="${esc(x.id)}"` : x.src === 'wl' ? `data-go="workouts"` : `data-pact="edit" data-id="${esc(x.id)}"`;
    return `<div class="tl-row${x.done ? ' done' : ''}">
      <div class="tl-time">${x.start ? esc(t12(x.start)).replace(' ', '<br>') : ''}</div>
      <div class="tl-rail">${tick}</div>
      <div class="tl-card c-${x.color}" role="button" tabindex="0" ${open}><b>${esc(x.title)}</b><small>${esc([when, extra].filter(Boolean).join(' · '))}</small>
      ${x.kind === 'workout' && x.src === 'plan' && !x.done ? '<span class="tl-go" data-go="workouts">Start workout</span>' : ''}${x.kind === 'errand' ? '<span class="tl-go" data-pact="groc">Open grocery list</span>' : ''}</div></div>`;
  }

  /* Home tile, filled after the main app draws Home */
  function fillTile() {
    const el = $('tile-plan'); if (!el) return;
    const t = today(), items = itemsFor(t), left = items.filter(x => !x.done);
    const nowMin = new Date().getHours() * 60 + new Date().getMinutes();
    const next = left.filter(x => x.start).sort((a, b) => toMin(a.start) - toMin(b.start)).find(x => toMin(x.start) + (x.mins || 0) >= nowMin);
    el.innerHTML = items.length
      ? `<b>${left.length ? left.length + ' left today' : 'All done today'}</b><small>${next ? esc(next.title) + ' · ' + t12(next.start) : items.length + ' planned'}</small>`
      : '<b>Plan your day</b><small>Nothing planned yet</small>';
  }

  /* ---------- form ---------- */
  function openForm(p, occDate) {
    editing = p ? p.id : null; editingOcc = occDate || null;
    const f = $('pl-form'); f.reset();
    $('ps-t').textContent = p ? 'Edit plan' : 'Add to your day';
    f.elements.title.value = p ? p.title || '' : '';
    f.elements.date.value = p ? p.date : day;
    f.elements.start.value = p ? p.start || '' : '';
    f.elements.mins.value = String(p ? (+p.mins || 30) : 30);
    if (![...f.elements.mins.options].some(o => o.value === f.elements.mins.value)) f.elements.mins.value = '30';
    f.elements.kind.value = p ? p.kind || 'task' : 'task';
    f.elements.repeat.value = p ? p.repeat || 'none' : 'none';
    f.elements.notes.value = p ? p.notes || '' : '';
    for (const r of f.querySelectorAll('input[name=color]')) r.checked = r.value === (p ? p.color || 'ora' : 'ora');
    $('pl-del').hidden = !p;
    $('pl-skip').hidden = !(p && p.repeat && p.repeat !== 'none' && occDate);
    kindChanged();
    $('psheet').hidden = false;
    setTimeout(() => f.elements.title.focus(), 60);
  }
  function kindChanged() {
    const k = $('pl-form').elements.kind.value;
    $('pl-rep-wrap').hidden = k === 'appt';
    const n = k === 'appt' ? (editing ? 'This stays a planned item. To add an appointment, use the Appointments tab.' : 'Saves to your Appointments tab, and shows here on its day.')
      : k === 'workout' ? 'Ticks itself off when you log a workout that day.'
      : k === 'errand' ? 'Shows how many things are on your grocery list.' : '';
    $('pl-kind-note').textContent = n; $('pl-kind-note').hidden = !n;
  }
  function closeForm() { $('psheet').hidden = true; editing = null; editingOcc = null; }

  async function submit(e) {
    e.preventDefault();
    const f = $('pl-form'), v = k => (f.elements[k].value || '').trim();
    const title = v('title'); if (!title) return;
    const date = v('date') || day, start = v('start'), mins = parseInt(v('mins')) || 30;
    const kind = v('kind'), color = (f.querySelector('input[name=color]:checked') || {}).value || 'ora';
    let ok;
    if (kind === 'appt' && !editing) {
      ok = await put('appts', null, { title, date, time: start, who: '', where: '', notes: v('notes'), gid: '', mins, done: false });
    } else {
      const old = editing ? S.plan.find(p => p.id === editing) : null;
      ok = await put('plan', editing, { title, date, start, mins, color, kind: kind === 'appt' ? 'task' : kind, repeat: v('repeat') || 'none',
        notes: v('notes'), done: old && old.done || {}, skip: old && old.skip || {}, created: old && old.created || new Date().toISOString() });
    }
    if (ok) { day = date; closeForm(); render(); }
  }

  /* ---------- events ---------- */
  document.addEventListener('click', async e => {
    if (e.target.closest('[data-go]')) return;
    const el = e.target.closest('[data-pact]'); if (!el) return;
    const a = el.dataset.pact, id = el.dataset.id;
    if (a === 'day') { day = el.dataset.d; return render(); }
    if (a === 'prev') { day = addDays(day, -7); return render(); }
    if (a === 'next') { day = addDays(day, 7); return render(); }
    if (a === 'today') { day = today(); return render(); }
    if (a === 'add') return openForm(null);
    if (a === 'edit') { const p = S.plan.find(x => x.id === id); if (p) openForm(p, day); return; }
    if (a === 'close') return closeForm();
    if (a === 'groc') { e.stopPropagation(); location.hash = 'recipes'; setTimeout(() => document.querySelector('[data-act=kv][data-k=grocery]')?.click(), 50); return; }
    if (a === 'done') {
      if (el.dataset.src === 'appt') { const x = S.appts.find(q => q.id === id); if (x) await put('appts', id, { done: !x.done }, true); return; }
      const p = S.plan.find(q => q.id === id); if (!p) return;
      const d = { ...(p.done || {}) }; if (d[day]) delete d[day]; else d[day] = true;
      await put('plan', id, { ...p, id: undefined, done: d }); return;
    }
    if (a === 'del') { if (editing) await del('plan', editing); closeForm(); return; }
    if (a === 'skip') { const p = S.plan.find(q => q.id === editing); if (p && editingOcc) await put('plan', p.id, { ...p, id: undefined, skip: { ...(p.skip || {}), [editingOcc]: true } }); closeForm(); return; }
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('psheet').hidden) closeForm(); });

  function start() {
    $('pl-form').addEventListener('submit', submit);
    $('pl-form').elements.kind.addEventListener('change', kindChanged);
    $('psheet').addEventListener('click', e => { if (e.target.id === 'psheet') closeForm(); });
    render();
    setInterval(() => { if (!document.hidden) render(); }, 60000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) render(); });
    claude.use('db').then(d => {
      db = d; if (!d) return;
      const map = { plan: 'plan', appts: 'appts', pantry: 'pantry', grocery: 'grocery', wl: 'data/users/me' };
      for (const [k, path] of Object.entries(map))
        d.collection(path).onSnapshot(s => { S[k] = s.docs.map(x => ({ id: x.id, ...x.data() })); render(); });
    });
  }
  window.ccPlanner = { fillTile, render };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
