/* RutinApp - interfaz y sincronización */
(() => {
  'use strict';
  const L = RutinLogic;
  const KEY = 'rutinapp.v2';
  const $ = (s, r = document) => r.querySelector(s);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const now = () => Date.now();
  const today = () => L.ymd();

  // ---------- Estado ----------
  function defaultState() {
    return {
      profile: null,
      exercises: L.DEFAULTS.map((d) => L.normEx({ ...d, deleted: false, custom: false, updatedAt: 0 })),
      logs: {},
      weights: [],
      settings: { url: '', token: '', lastSync: 0, seen: [] },
    };
  }
  function load() {
    const d = defaultState();
    try {
      let r = JSON.parse(localStorage.getItem(KEY));
      if (!r) { // migración desde la versión anterior (conserva perfil, historial y ajustes)
        const old = JSON.parse(localStorage.getItem('rutinapp.v1'));
        if (old) r = { profile: old.profile, logs: old.logs, weights: old.weights, settings: old.settings };
      }
      if (r) {
        return { ...d, ...r, exercises: r.exercises ? r.exercises.map(L.normEx) : d.exercises, logs: r.logs || {}, weights: r.weights || [],
          settings: { ...d.settings, ...(r.settings || {}) } };
      }
    } catch (e) { /* estado corrupto: se reinicia */ }
    return d;
  }
  // Migración: sábado y domingo pasan a descanso (el cardio de fin de semana se reubica)
  function migrate(st) {
    if ((st.rev || 0) >= 3) return;
    const c = st.exercises.find((e) => e.id === 'ex_cardio_const');
    if (c && !c.deleted) { c.deleted = true; c.active = false; c.updatedAt = now(); }
    const i = st.exercises.find((e) => e.id === 'ex_cardio_int');
    if (i) { i.days = [0]; i.minutes = 15; i.order = 9; i.updatedAt = now(); }
    st.rev = 3;
  }
  let S = load();
  let view = S.profile ? 'hoy' : 'perfil';
  let viewDate = today();
  let lastToday = today();
  let syncTimer = null, syncing = false, syncMsg = '';
  let deferredInstall = null;

  const save = () => localStorage.setItem(KEY, JSON.stringify(S));
  migrate(S); save();
  function touch() { save(); scheduleSync(); }
  const scheduled = (date) => L.scheduledFor(S, date);
  const logKey = (date, id) => `${date}|${id}`;
  const getLog = (date, id) => S.logs[logKey(date, id)];
  const isDone = (date, id) => !!(getLog(date, id) && getLog(date, id).done);
  const bmiNow = () => (S.profile ? L.bmi(S.profile.weight, S.profile.height) : 0);
  const exById = (id) => S.exercises.find((e) => e.id === id);

  // ---------- Registro de ejercicios ----------
  function prefill(ex, date) {
    const t = L.target(ex, S.profile);
    if (t.cardio) return { minutes: t.minutes, kg: 0, list: [] };
    const last = L.lastLog(S.logs, ex.id, date);
    const base = ex.type === 'time' ? t.seconds : t.repMin || 1;
    const list = Array.from({ length: t.sets }, (_, i) => (last && last.repsList && last.repsList[i]) || base);
    return { kg: ex.weight || 0, list, minutes: 0 };
  }

  function saveLog(ex, date, input) {
    const v = L.logValues(ex, S.profile, input);
    const k = logKey(date, ex.id);
    S.logs[k] = { key: k, date, exId: ex.id, exName: ex.name, done: true, sets: v.sets, reps: v.reps, repsList: v.repsList,
      kg: L.isLoaded(ex) ? Number(input.kg) || 0 : 0, seconds: v.seconds, minutes: v.minutes, kcal: v.kcal,
      plan: Math.max(1, scheduled(date).length), updatedAt: now() };
    const newest = Object.values(S.logs).filter((l) => l.exId === ex.id && l.done && l.key !== k).every((l) => l.date <= date);
    if (L.isLoaded(ex) && newest && input.kg > 0 && input.kg !== ex.weight) { ex.weight = Number(input.kg); ex.updatedAt = now(); }
    touch(); closeModal(); render(); celebrate();
  }

  function quickLog(id) {
    const ex = exById(id);
    if (!ex) return;
    if (viewDate > today()) return toast('Aún no puedes registrar días futuros');
    const cur = getLog(viewDate, id);
    if (cur && cur.done) { S.logs[cur.key] = { ...cur, done: false, updatedAt: now() }; touch(); render(); return; }
    const p = prefill(ex, viewDate);
    saveLog(ex, viewDate, { kg: p.kg, repsList: p.list, minutes: p.minutes });
  }

  function celebrate() {
    const list = L.achievements(S, today());
    const fresh = list.filter((a) => a.unlocked && !S.settings.seen.includes(`${a.id}@${a.period}`));
    if (!fresh.length) return;
    fresh.forEach((a) => S.settings.seen.push(`${a.id}@${a.period}`));
    S.settings.seen = S.settings.seen.slice(-400);
    save();
    fresh.slice(0, 3).forEach((a, i) => setTimeout(() => toast(`${a.icon} ¡Logro desbloqueado! ${a.title}`), i * 700));
    confetti();
  }
  function silentSeen() {
    L.achievements(S, today()).filter((a) => a.unlocked).forEach((a) => {
      const k = `${a.id}@${a.period}`;
      if (!S.settings.seen.includes(k)) S.settings.seen.push(k);
    });
    S.settings.seen = S.settings.seen.slice(-400);
    save();
  }

  function upsertWeight(date, weight) {
    const w = { date, weight: Number(weight), updatedAt: now() };
    const i = S.weights.findIndex((x) => x.date === date);
    if (i >= 0) S.weights[i] = w; else S.weights.push(w);
    S.weights.sort((a, b) => a.date.localeCompare(b.date));
  }

  // ---------- UI helpers ----------
  function toast(msg) {
    const el = document.createElement('div');
    el.className = 'toast'; el.textContent = msg;
    $('#toastRoot').appendChild(el);
    setTimeout(() => el.remove(), 3600);
  }
  function confetti() {
    const c = $('#confetti'), ctx = c.getContext('2d');
    c.width = innerWidth; c.height = innerHeight;
    const colors = ['#a3e635', '#bef264', '#f97316', '#fb923c', '#facc15', '#ffffff'];
    const ps = Array.from({ length: 130 }, () => ({ x: c.width / 2, y: c.height * 0.35, vx: (Math.random() - 0.5) * 14, vy: Math.random() * -13 - 3,
      s: 4 + Math.random() * 6, r: Math.random() * 6, vr: (Math.random() - 0.5) * 0.4, col: colors[(Math.random() * colors.length) | 0] }));
    let f = 0;
    (function tick() {
      ctx.clearRect(0, 0, c.width, c.height);
      ps.forEach((p) => { p.vy += 0.32; p.x += p.vx; p.y += p.vy; p.r += p.vr;
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.fillStyle = p.col; ctx.fillRect(-p.s / 2, -p.s / 2, p.s, p.s * 0.6); ctx.restore(); });
      if (++f < 120) requestAnimationFrame(tick); else ctx.clearRect(0, 0, c.width, c.height);
    })();
  }
  function modal(html) {
    $('#modalRoot').innerHTML = `<div class="backdrop" data-act="closeModal"><div class="sheet">${html}</div></div>`;
  }
  const closeModal = () => { $('#modalRoot').innerHTML = ''; };

  // ---------- Vistas ----------
  function ring(pct, label, sub) {
    const r = 46, c = 2 * Math.PI * r;
    return `<div class="ring"><svg width="110" height="110" viewBox="0 0 110 110"><circle cx="55" cy="55" r="${r}" fill="none" stroke="var(--line)" stroke-width="10"/>
      <circle cx="55" cy="55" r="${r}" fill="none" stroke="var(--brand-2)" stroke-width="10" stroke-linecap="round" stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - pct)}"/></svg>
      <div class="ring-txt"><div>${label}<small>${sub}</small></div></div></div>`;
  }

  function weekStrip(days) {
    const ws = L.weekStart(today());
    return `<div class="weekstrip">${Array.from({ length: 7 }, (_, i) => {
      const d = L.addDays(ws, i), v = days[d];
      const cls = [d === viewDate ? 'sel' : '', d === today() ? 'is-today' : '', v ? (L.isFull(v) ? 'full' : 'part') : ''].join(' ');
      return `<button class="dayb ${cls}" data-act="day" data-date="${d}"><span>${L.DAY_SHORT[i]}</span><b>${Number(d.slice(8))}</b><i></i></button>`;
    }).join('')}</div>`;
  }

  function viewHoy() {
    const date = viewDate, act = scheduled(date), days = L.buildDays(S.logs);
    const td = days[date] || { done: 0, minutes: 0, kcal: 0 };
    const doneCount = act.filter((e) => isDone(date, e.id)).length;
    const pct = act.length ? doneCount / act.length : 0;
    const st = L.streaks(days, today(), L.restDays(S));
    const lv = L.LEVELS[S.profile.level];
    const idx = L.dayIndex(date);
    const planKcal = act.reduce((s, e) => s + L.target(e, S.profile).kcal, 0);
    const planMin = Math.round(act.reduce((s, e) => s + L.target(e, S.profile).minutes, 0));
    const fecha = L.parseYmd(date).toLocaleDateString('es', { day: 'numeric', month: 'long' });
    const hasStrength = act.some((e) => e.equip !== 'cardio');
    const dailies = date === today() && act.length ? L.achievements(S, date).filter((a) => a.scope === 'd') : [];

    return `
    <section class="card hero">
      <h1>Hola, ${esc(S.profile.name || 'campeón')} 👋</h1>
      <p class="muted">${date === today() ? 'Hoy' : 'Viendo'} · ${L.DAY_NAMES[idx]} ${esc(fecha)}</p>
      <div class="chips"><span class="chip">${lv.emoji} ${lv.label}</span><span class="chip fire">🔥 Racha: ${st.cur} ${st.cur === 1 ? 'día' : 'días'}</span><span class="chip">🏅 Mejor: ${st.best}</span></div>
    </section>

    ${weekStrip(days)}

    <section class="card ring-wrap">
      ${ring(pct, `${doneCount}/${act.length}`, 'ejercicios')}
      <div class="grid2">
        <div class="stat"><b>${Math.round(td.minutes)}</b><span>min hechos</span></div>
        <div class="stat fire"><b>${Math.round(td.kcal)}</b><span>kcal hechas</span></div>
        <div class="stat"><b>${planMin}</b><span>min plan</span></div>
        <div class="stat"><b>${planKcal}</b><span>kcal plan</span></div>
      </div>
    </section>

    <section class="card coach"><p>${esc(L.coachMessage(S, date))}</p></section>

    <section class="card">
      <h2>${L.DAY_NAMES[idx]} · ${esc(L.DAY_LABELS[idx])}</h2>
      ${hasStrength ? '<p class="muted" style="margin:-4px 0 10px">Calentamiento: 10 min de elíptica-bici suave antes de empezar.</p>' : ''}
      ${act.length ? act.map((e) => exRow(e, date)).join('') : '<p class="muted">Día de descanso 😴 Recupera, hidrátate y duerme bien; un paseo suave también suma. Si quieres entrenar hoy, agrega ejercicios a este día desde la pestaña Ejercicios.</p>'}
      ${act.length ? '<p class="muted" style="margin-top:6px">Toca el círculo para marcar “igual que la última vez”, o toca el ejercicio para anotar peso y repeticiones.</p>' : ''}
    </section>

    ${dailies.length ? `<section class="card"><h2>Logros de hoy</h2>${dailies.map(achRow).join('')}</section>` : ''}
    <section class="card"><p class="quote">“${esc(L.quoteOfDay(today()))}”</p></section>`;
  }

  function exRow(e, date) {
    const t = L.target(e, S.profile), d = isDone(date, e.id), lg = getLog(date, e.id);
    const sg = L.suggestion(e, S.logs, date);
    const detail = d && lg && lg.repsList && lg.repsList.length && !t.cardio
      ? `Hecho: ${lg.kg ? lg.kg + ' kg → ' : ''}${lg.repsList.join(', ')}${e.type === 'time' ? ' s' : ''}` : '';
    return `<div class="ex ${d ? 'done' : ''}">
      <button class="check" data-act="quick" data-id="${esc(e.id)}" aria-label="Marcar">✓</button>
      <div class="info" data-act="open" data-id="${esc(e.id)}">
        <div class="name">${esc(e.name)}</div>
        <div class="meta">${esc(L.describe(e, S.profile))}</div>
        ${detail ? `<div class="meta ok-text">${esc(detail)}</div>` : ''}
        ${sg.ready && !d ? `<span class="badge up">⬆ Sube a ${sg.next} kg</span>` : ''}
      </div>
      <div class="kcal">${t.minutes} min<br>${t.kcal} kcal</div></div>`;
  }

  function achRow(a) {
    const cur = a.unit === 'kcal' || a.unit === 'min' ? Math.round(a.cur) : a.cur;
    return `<div class="ach ${a.unlocked ? 'unlocked' : ''}"><div class="ico">${a.icon}</div>
      <div><div class="t"><span>${esc(a.title)}</span><small>${a.unlocked ? '✔ Logrado' : `${cur}/${a.goal} ${esc(a.unit)}`}</small></div>
      <div class="muted">${esc(a.desc)}</div><div class="bar" style="margin-top:6px"><i style="width:${Math.round(a.pct * 100)}%"></i></div></div></div>`;
  }

  function guideHtml(ex) {
    const g = L.guide(ex);
    return `<div class="guide"><img src="${g.src}" alt="Guía de ${esc(ex.name)}" loading="lazy">
      ${g.tips.length ? `<ol class="tips">${g.tips.map((t) => `<li>${esc(t)}</li>`).join('')}</ol>` : ''}</div>`;
  }

  // ---- Temporizador de descanso (cuenta atrás flotante, sigue visible al cerrar la ventana) ----
  let restEnd = 0, restTotal = 0, restTick = null;
  function beep() {
    try {
      const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
      const ctx = new C();
      [0, .25, .5].forEach((t) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = 880; o.connect(g); g.connect(ctx.destination);
        g.gain.setValueAtTime(.25, ctx.currentTime + t); g.gain.exponentialRampToValueAtTime(.001, ctx.currentTime + t + .2); o.start(ctx.currentTime + t); o.stop(ctx.currentTime + t + .22); });
    } catch (e) { /* sin audio */ }
    try { navigator.vibrate && navigator.vibrate([200, 100, 200, 100, 300]); } catch (e) { /* sin vibración */ }
  }
  function restRender() {
    const root = $('#timerRoot'); if (!root) return;
    if (!restEnd) { root.hidden = true; root.innerHTML = ''; return; }
    const left = Math.max(0, Math.ceil((restEnd - Date.now()) / 1000));
    const m = Math.floor(left / 60), s = String(left % 60).padStart(2, '0');
    root.hidden = false;
    root.innerHTML = `<div class="timer ${left === 0 ? 'done' : ''}"><div class="t-main"><small>${left === 0 ? '¡Descanso terminado!' : 'Descanso'}</small><b>${m}:${s}</b></div>
      <div class="t-bar"><i style="width:${restTotal ? Math.max(0, Math.min(100, (left / restTotal) * 100)) : 0}%"></i></div>
      <div class="t-btns"><button class="btn small secondary" data-act="restAdd" data-s="-15">−15 s</button><button class="btn small secondary" data-act="restAdd" data-s="15">+15 s</button><button class="btn small" data-act="restStop">${left === 0 ? 'Cerrar' : 'Saltar'}</button></div></div>`;
    if (left === 0 && restTick) { clearInterval(restTick); restTick = null; beep(); }
  }
  function restStart(sec) {
    sec = Math.max(5, Number(sec) || 60);
    restTotal = sec; restEnd = Date.now() + sec * 1000;
    if (restTick) clearInterval(restTick);
    restTick = setInterval(restRender, 250); restRender();
  }
  function restAdd(d) {
    if (!restEnd) return;
    restEnd += d * 1000; restTotal = Math.max(restTotal, Math.ceil((restEnd - Date.now()) / 1000));
    if (!restTick) restTick = setInterval(restRender, 250);
    restRender();
  }
  function restStop() { restEnd = 0; if (restTick) { clearInterval(restTick); restTick = null; } restRender(); }

  // Ventana para registrar peso y repeticiones (o minutos de cardio)
  function logModal(id) {
    const ex = exById(id);
    if (!ex) return;
    if (viewDate > today()) return toast('Aún no puedes registrar días futuros');
    const date = viewDate, t = L.target(ex, S.profile), cur = getLog(date, id), done = !!(cur && cur.done);
    const p = prefill(ex, date), sg = L.suggestion(ex, S.logs, date), lv = L.LEVELS[S.profile.level];
    const loaded = L.isLoaded(ex);
    const vals = done ? { kg: cur.kg, list: cur.repsList || [], minutes: cur.minutes } : p;
    let body;
    if (t.cardio) {
      body = `<label class="field">Minutos<input name="minutes" type="number" min="1" max="240" value="${esc(vals.minutes || p.minutes)}" required></label>
        <p class="note">${ex.mode === 'intervalos' ? 'Intervalos: 30 s fuerte y 90 s suave. Solo un día de intervalos a la semana.' : 'Ritmo en el que todavía puedas hablar con frases cortas.'}</p>`;
    } else {
      body = `${loaded ? `<label class="field">Peso (kg)<input name="kg" type="number" inputmode="decimal" min="0" step="0.5" value="${esc(vals.kg || ex.weight)}"></label>` : ''}
        <div><div class="lbl">${ex.type === 'time' ? 'Segundos' : 'Repeticiones'} por serie</div>
        <div class="setgrid">${Array.from({ length: t.sets }, (_, i) => `<label class="field"><span>Serie ${i + 1}</span><input name="r${i}" type="number" inputmode="numeric" min="0" max="999" value="${esc(vals.list[i] ?? '')}"></label>`).join('')}</div></div>`;
    }
    const last = sg.last;
    modal(`<h2 style="margin-bottom:8px">${esc(ex.name)}</h2>
      ${guideHtml(ex)}
      <p class="muted" style="margin-bottom:10px">Meta: ${esc(L.describe(ex, S.profile))}${loaded ? ` · Próximo: ${sg.next} kg` : ''}${t.cardio ? '' : ` · Descanso ${t.rest} s · Deja ${lv.rir} ${lv.rir === 1 ? 'repetición' : 'repeticiones'} en reserva`}</p>
      ${last && !t.cardio ? `<p class="muted" style="margin-bottom:10px">Última vez (${last.date.slice(5)}): ${last.kg ? last.kg + ' kg → ' : ''}${esc((last.repsList || []).join(', '))}${ex.type === 'time' ? ' s' : ''}</p>` : ''}
      ${sg.ready ? `<div class="note up" style="margin-bottom:12px">⬆ Completaste todas las series en ${ex.repMax} repeticiones en tus últimas ${sg.needed} sesiones. ¡Prueba con ${sg.next} kg! <button type="button" class="btn small" data-act="useNext" data-kg="${sg.next}" style="margin-left:6px">Usar ${sg.next} kg</button></div>` : ''}
      <form class="form" data-form="log" data-id="${esc(id)}" data-date="${date}">
        ${body}
        ${t.cardio ? '' : `<button type="button" class="btn secondary block" data-act="restStart" data-s="${t.rest}">⏱ Iniciar descanso de ${t.rest} s</button>`}
        <div class="${done ? 'grid3' : 'grid2'}"><button type="button" class="btn secondary" data-act="closeModal">Cancelar</button>
          ${done ? `<button type="button" class="btn secondary" data-act="unlog" data-id="${esc(id)}">Desmarcar</button>` : ''}<button class="btn">Guardar</button></div>
      </form>`);
  }

  function exerciseModal(id) {
    const e = exById(id) || L.normEx({ id: '', name: '', muscle: 'Pecho', equip: 'mancuernas', type: 'reps', sets: 3, repMin: 8, repMax: 12, seconds: 30, minutes: 20, mode: 'constante',
      weight: 6, step: 1, per: '', met: 5, impact: false, days: [] });
    const met = L.INTENSITIES.reduce((a, b) => (Math.abs(b.met - e.met) < Math.abs(a.met - e.met) ? b : a));
    const opt = (v, cur, label) => `<option value="${v}" ${String(v) === String(cur) ? 'selected' : ''}>${label}</option>`;
    modal(`<h2 style="margin-bottom:12px">${id ? 'Editar' : 'Nuevo'} ejercicio</h2>
      ${id ? guideHtml(e) : ''}
      <form class="form" data-form="exercise" data-id="${esc(id || '')}" data-equip="${e.equip}" data-type="${e.type}">
        <label class="field">Nombre<input name="name" value="${esc(e.name)}" required maxlength="60"></label>
        <div class="grid2">
          <label class="field">Equipo<select name="equip">${Object.entries(L.EQUIPS).map(([k, v]) => opt(k, e.equip, v)).join('')}</select></label>
          <label class="field not-cardio">Grupo muscular<select name="muscle">${L.MUSCLES.map((m) => opt(m, e.muscle, m)).join('')}</select></label>
          <label class="field not-cardio">Se mide en<select name="type">${opt('reps', e.type, 'Repeticiones')}${opt('time', e.type, 'Tiempo (segundos)')}</select></label>
          <label class="field not-cardio">Series<input name="sets" type="number" min="1" max="10" value="${e.sets}"></label>
          <label class="field only-reps not-cardio">Reps mínimas<input name="repMin" type="number" min="1" max="100" value="${e.repMin}"></label>
          <label class="field only-reps not-cardio">Reps máximas<input name="repMax" type="number" min="1" max="100" value="${e.repMax}"></label>
          <label class="field only-time not-cardio">Segundos por serie<input name="seconds" type="number" min="5" max="600" value="${e.seconds || 30}"></label>
          <label class="field only-cardio">Minutos<input name="minutes" type="number" min="5" max="240" value="${e.minutes || 20}"></label>
          <label class="field only-cardio">Modo<select name="mode">${opt('constante', e.mode, 'Ritmo constante')}${opt('intervalos', e.mode, 'Intervalos')}</select></label>
          <label class="field only-loaded">Peso actual (kg)<input name="weight" type="number" min="0" step="0.5" value="${e.weight}"></label>
          <label class="field only-loaded">Incremento (kg)<input name="step" type="number" min="0" step="0.5" value="${e.step || 1}"></label>
          <label class="field only-loaded">El peso es<select name="per">${opt('', e.per, 'Total')}${opt('mano', e.per, 'Por mano')}${opt('pierna', e.per, 'Por pierna')}</select></label>
          <label class="field not-cardio">Intensidad<select name="met">${L.INTENSITIES.map((i) => opt(i.met, met.met, i.label)).join('')}</select></label>
          <label class="field not-cardio">Impacto articular<select name="impact">${opt('0', e.impact ? 1 : 0, 'Bajo')}${opt('1', e.impact ? 1 : 0, 'Alto (saltos)')}</select></label>
        </div>
        <div><div class="lbl">Días de la semana</div>
          <div class="daychecks">${L.DAY_SHORT.map((s, i) => `<label class="dc"><input type="checkbox" name="d${i}" ${e.days.includes(i) ? 'checked' : ''}><span>${s}</span></label>`).join('')}</div></div>
        <div class="grid2"><button type="button" class="btn secondary" data-act="closeModal">Cancelar</button><button class="btn">Guardar</button></div>
      </form>`);
  }

  function viewEjercicios() {
    const list = S.exercises.filter((e) => !e.deleted);
    const deleted = S.exercises.filter((e) => e.deleted && !e.custom);
    const row = (e) => `<div class="ex ${e.active ? '' : 'off'}">
      <label class="switch"><input type="checkbox" data-act="activate" data-id="${esc(e.id)}" ${e.active ? 'checked' : ''}><i></i></label>
      <span class="info" data-act="editEx" data-id="${esc(e.id)}" style="cursor:pointer"><div class="name">${esc(e.name)}</div><div class="meta">${esc(e.muscle)} · ${esc(L.describe(e, S.profile))}</div></span>
      <button class="icon-btn" title="Eliminar" data-act="delEx" data-id="${esc(e.id)}">🗑️</button></div>`;
    const sections = L.DAY_NAMES.map((n, i) => {
      const items = list.filter((e) => e.days.includes(i)).sort((a, b) => a.order - b.order);
      return items.length ? `<section class="card"><h2>${n} · ${esc(L.DAY_LABELS[i])}</h2>${items.map(row).join('')}</section>` : '';
    }).join('');
    const free = list.filter((e) => !e.days.length);
    return `
    <section class="card">
      <div class="row between"><h2 style="margin:0">Mi rutina semanal</h2><button class="btn small" data-act="addEx">＋ Nuevo</button></div>
      <p class="muted" style="margin-top:6px">Activa o desactiva ejercicios, toca uno para editar su peso, series y días. Los ejercicios con peso usan lo que configures; el peso corporal y el cardio se ajustan a tu nivel (${L.LEVELS[S.profile.level].label}).</p>
    </section>
    ${sections}
    ${free.length ? `<section class="card"><h2>Sin día asignado</h2>${free.map(row).join('')}</section>` : ''}
    ${deleted.length ? `<section class="card"><h2>Eliminados</h2><p class="muted" style="margin-bottom:10px">Ejercicios predeterminados que quitaste.</p>
      <button class="btn secondary block" data-act="restoreDefaults">Restaurar ${deleted.length} predeterminado(s)</button></section>` : ''}`;
  }

  function viewLogros() {
    const list = L.achievements(S, today());
    const total = list.filter((a) => a.unlocked).length;
    const sec = (scope, title, sub) => `<section class="card"><h2>${title}</h2><p class="muted" style="margin:-4px 0 6px">${sub}</p>${list.filter((a) => a.scope === scope).map(achRow).join('')}</section>`;
    const st = L.streaks(L.buildDays(S.logs), today(), L.restDays(S));
    return `
    <section class="card hero"><h1>🏆 ${total} de ${list.length} logros</h1><p class="muted">Racha actual: ${st.cur} días · Mejor racha: ${st.best} días</p></section>
    ${sec('d', '☀️ Diarios', 'Se reinician cada día')}
    ${sec('w', '📆 Semanales', 'De lunes a domingo')}
    ${sec('m', '🗓️ Mensuales', 'Se reinician cada mes')}
    ${sec('s', '🔥 Rachas', 'Días consecutivos entrenando')}
    ${sec('t', '🌟 Totales', 'Tu historial completo')}`;
  }

  function barChart(vals, labels) {
    const W = 320, H = 130, max = Math.max(1, ...vals), bw = 28, gap = (W - bw * vals.length) / (vals.length + 1);
    return `<svg class="chart" viewBox="0 0 ${W} ${H}">${vals.map((v, i) => {
      const h = Math.round((v / max) * 80), x = gap + i * (bw + gap), y = 95 - h;
      return `<rect x="${x}" y="${y}" width="${bw}" height="${h}" rx="6" fill="${v ? 'var(--brand-2)' : 'var(--line)'}"/>
        <text x="${x + bw / 2}" y="${y - 4}" text-anchor="middle">${v ? Math.round(v) : ''}</text>
        <text x="${x + bw / 2}" y="112" text-anchor="middle">${labels[i]}</text>`;
    }).join('')}</svg>`;
  }
  function lineChart(points) {
    if (points.length < 2) return '<p class="muted">Registra tu peso en al menos dos fechas para ver la gráfica.</p>';
    const W = 320, H = 130, vs = points.map((p) => p.weight), min = Math.min(...vs) - 1, max = Math.max(...vs) + 1;
    const xy = points.map((p, i) => [20 + (i * (W - 40)) / (points.length - 1), 100 - ((p.weight - min) / (max - min)) * 80]);
    return `<svg class="chart" viewBox="0 0 ${W} ${H}"><polyline fill="none" stroke="var(--brand)" stroke-width="3" stroke-linejoin="round" points="${xy.map((p) => p.join(',')).join(' ')}"/>
      ${xy.map((p, i) => `<circle cx="${p[0]}" cy="${p[1]}" r="4" fill="var(--brand-2)"/>${i === 0 || i === xy.length - 1 || points.length <= 6 ? `<text x="${p[0]}" y="${p[1] - 8}" text-anchor="middle">${points[i].weight}</text>` : ''}`).join('')}
      <text x="20" y="122">${points[0].date.slice(5)}</text><text x="${W - 20}" y="122" text-anchor="end">${points[points.length - 1].date.slice(5)}</text></svg>`;
  }

  function viewProgreso() {
    const date = today(), days = L.buildDays(S.logs), wk = L.weekStart(date), mo = date.slice(0, 7);
    const W = L.sumDays(days, (d) => d >= wk && d <= date), M = L.sumDays(days, (d) => d.startsWith(mo)), T = L.sumDays(days, () => true);
    const st = L.streaks(days, date);
    const last7 = Array.from({ length: 7 }, (_, i) => L.addDays(date, i - 6));
    const dn = ['D', 'L', 'M', 'M', 'J', 'V', 'S'];
    const first = mo + '-01', offset = (L.parseYmd(first).getDay() + 6) % 7, nd = L.daysInMonth(first);
    let cal = ['L', 'M', 'M', 'J', 'V', 'S', 'D'].map((x) => `<div class="h">${x}</div>`).join('') + '<div></div>'.repeat(offset);
    for (let i = 1; i <= nd; i++) {
      const d = `${mo}-${L.pad(i)}`, v = days[d];
      cal += `<div class="d ${v ? (L.isFull(v) ? 'full' : 'part') : ''} ${d === date ? 'today' : ''}">${i}</div>`;
    }
    const gains = L.strengthGains(S.logs).slice(0, 6);
    const b = bmiNow(), cat = L.bmiCategory(b), rng = L.healthyRange(S.profile.height), bmr = L.bmr(S.profile);
    return `
    <section class="card"><h2>Calorías de los últimos 7 días</h2>${barChart(last7.map((d) => (days[d] ? days[d].kcal : 0)), last7.map((d) => dn[L.parseYmd(d).getDay()]))}</section>
    <section class="card"><h2>💪 Tu fuerza</h2>
      ${gains.length ? gains.map((g) => `<div class="row between" style="padding:6px 0;border-bottom:1px solid var(--line)"><span>${esc(g.name)}</span><b class="fire-text">${g.from} → ${g.to} kg <small>(+${g.delta})</small></b></div>`).join('')
        : '<p class="muted">Cuando subas el peso en un ejercicio, tu avance aparece aquí.</p>'}</section>
    <section class="card"><h2>Resumen</h2><div class="grid3">
      <div class="stat"><b>${W.active}</b><span>días semana</span></div><div class="stat"><b>${M.active}</b><span>días mes</span></div><div class="stat"><b>${T.active}</b><span>días total</span></div>
      <div class="stat fire"><b>${W.kcal}</b><span>kcal semana</span></div><div class="stat fire"><b>${M.kcal}</b><span>kcal mes</span></div><div class="stat"><b>${T.done}</b><span>ejercicios</span></div></div>
      <p class="muted" style="margin-top:10px">Mejor racha: ${st.best} días · Minutos esta semana: ${W.minutes}</p></section>
    <section class="card"><h2>Calendario del mes</h2><div class="cal">${cal}</div>
      <p class="muted" style="margin-top:8px">Lima sólido: rutina completa · Lima suave: parcial</p></section>
    <section class="card"><h2>Peso corporal</h2>${lineChart(S.weights.slice(-12))}
      <form class="row" style="margin-top:10px" data-form="weight"><label class="field" style="flex:1"><input name="w" type="number" step="0.1" min="20" max="400" placeholder="Peso de hoy (kg)" required></label><button class="btn">Registrar</button></form></section>
    <section class="card"><h2>IMC y salud</h2>
      <div class="row between"><div><div style="font-size:2rem;font-weight:800">${b || '—'}</div><div class="tone-${cat.tone}" style="font-weight:700">${cat.label}</div></div>
      <div class="muted" style="text-align:right">${S.profile.weight} kg · ${S.profile.height} cm</div></div>
      ${rng ? `<p class="muted" style="margin-top:8px">Rango de peso saludable para tu estatura: ${rng.min}–${rng.max} kg.</p>` : ''}
      ${bmr ? `<p class="muted">Gasto basal estimado: ~${bmr} kcal/día en reposo.</p>` : ''}
      <p class="note" style="margin-top:10px">El IMC es solo una referencia: no distingue músculo de grasa. Consulta a un profesional de la salud ante cualquier duda.</p></section>`;
  }

  function viewPerfil() {
    const p = S.profile || { name: '', level: 'principiante', sex: 'mujer', age: '', weight: '', height: '' };
    const set = S.settings;
    const b = L.bmi(p.weight, p.height), cat = L.bmiCategory(b);
    return `
    ${S.profile ? '' : '<section class="card hero"><h1>¡Bienvenido a RutinApp! 💪</h1><p class="muted">Cuéntanos sobre ti para ajustar la intensidad de tus rutinas.</p></section>'}
    <section class="card"><h2>Tu perfil</h2>
      <form class="form" data-form="profile">
        <label class="field">Nombre<input name="name" value="${esc(p.name)}" required maxlength="40"></label>
        <div class="grid2">
          <label class="field">Sexo<select name="sex">${['mujer', 'hombre', 'otro'].map((s) => `<option value="${s}" ${p.sex === s ? 'selected' : ''}>${s[0].toUpperCase() + s.slice(1)}</option>`).join('')}</select></label>
          <label class="field">Edad<input name="age" type="number" min="12" max="100" value="${esc(p.age)}" required></label>
          <label class="field">Peso (kg)<input name="weight" type="number" step="0.1" min="25" max="300" value="${esc(p.weight)}" required></label>
          <label class="field">Estatura (cm)<input name="height" type="number" min="100" max="230" value="${esc(p.height)}" required></label>
        </div>
        ${b ? `<div class="note">Tu IMC actual: <b>${b}</b> · <span class="tone-${cat.tone}">${cat.label}</span></div>` : ''}
        <div><div class="lbl">Nivel de condición física</div>
          <div class="level-opts">${Object.entries(L.LEVELS).map(([k, v]) => `<label class="level-opt ${p.level === k ? 'sel' : ''}"><input type="radio" name="level" value="${k}" ${p.level === k ? 'checked' : ''}>
            <span><b>${v.emoji} ${v.label}</b><div class="muted">${v.desc}</div></span></label>`).join('')}</div>
          <p class="muted" style="margin-top:6px">El nivel ajusta el cardio, los ejercicios de peso corporal, el descanso, las repeticiones en reserva y tus metas de logros. El peso de las pesas lo defines tú.</p></div>
        <button class="btn block">${S.profile ? 'Guardar cambios' : 'Empezar'}</button>
      </form></section>

    ${S.profile ? `
    <section class="card"><h2>☁️ Sincronizar con Google Sheets</h2>
      <p class="muted" style="margin-bottom:10px">Guarda tu progreso en la hoja <b>DataRutinapp</b> mediante Google Apps Script. La URL y el token se guardan solo en este dispositivo.</p>
      <form class="form" data-form="sync">
        <label class="field">URL de la aplicación web (termina en /exec)<input name="url" type="url" value="${esc(set.url)}" placeholder="https://script.google.com/macros/s/.../exec"></label>
        <label class="field">Token secreto<input name="token" type="password" value="${esc(set.token)}" autocomplete="off"></label>
        <div class="grid2"><button class="btn secondary" name="op" value="save">Guardar</button><button class="btn" name="op" value="sync">Sincronizar ahora</button></div>
      </form>
      <p class="muted" style="margin-top:8px">${syncMsg ? esc(syncMsg) : set.lastSync ? 'Última sincronización: ' + new Date(set.lastSync).toLocaleString('es') : 'Aún sin sincronizar.'}</p></section>

    <section class="card"><h2>Datos</h2><div class="form">
      ${deferredInstall ? '<button class="btn block" data-act="install">📲 Instalar app en este dispositivo</button>' : ''}
      <button class="btn secondary block" data-act="export">Exportar copia (JSON)</button>
      <button class="btn secondary block" data-act="import">Importar copia (JSON)</button>
      <button class="btn danger block" data-act="reset">Borrar datos de este dispositivo</button></div></section>` : ''}`;
  }

  const VIEWS = { hoy: viewHoy, ejercicios: viewEjercicios, logros: viewLogros, progreso: viewProgreso, perfil: viewPerfil };
  function render() {
    if (!S.profile && view !== 'perfil') view = 'perfil';
    $('#view').innerHTML = VIEWS[view]();
    document.querySelectorAll('#tabbar button').forEach((b) => b.classList.toggle('active', b.dataset.tab === view));
    const badge = $('#syncBadge');
    badge.hidden = !S.settings.url;
    badge.textContent = syncing ? '⏳ Sincronizando…' : '☁️ Sincronizado';
  }
  function go(v) { view = v; render(); scrollTo(0, 0); }

  // ---------- Sincronización con Apps Script ----------
  function scheduleSync() {
    if (!S.settings.url || !S.settings.token) return;
    clearTimeout(syncTimer);
    syncTimer = setTimeout(() => syncNow(false), 2500);
  }
  function pack() {
    return {
      profile: S.profile ? { ...S.profile, bmi: bmiNow() } : null,
      exercises: S.exercises,
      logs: Object.values(S.logs).map((l) => ({ repsList: [], kg: 0, seconds: 0, ...l })),
      weights: S.weights.map((w) => ({ ...w, bmi: S.profile ? L.bmi(w.weight, S.profile.height) : 0 })),
    };
  }
  async function syncNow(manual) {
    if (syncing) return;
    if (!S.settings.url || !S.settings.token) { if (manual) toast('Configura la URL y el token primero'); return; }
    if (!navigator.onLine) { syncMsg = 'Sin conexión. Se sincronizará más tarde.'; if (view === 'perfil') render(); return; }
    syncing = true; render();
    try {
      const res = await fetch(S.settings.url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action: 'sync', token: S.settings.token, data: pack() }) });
      const j = await res.json();
      if (!j.ok) throw new Error(j.error || 'Error desconocido');
      const d = j.data || {};
      S.exercises = L.mergeByKey(S.exercises, (d.exercises || []).map(L.normEx), 'id').map(L.normEx);
      const merged = L.mergeByKey(Object.values(S.logs), d.logs || [], 'key');
      S.logs = Object.fromEntries(merged.map((l) => [l.key, l]));
      S.weights = L.mergeByKey(S.weights, d.weights, 'date').sort((a, b) => a.date.localeCompare(b.date));
      if (d.profile && (!S.profile || (d.profile.updatedAt || 0) > (S.profile.updatedAt || 0))) S.profile = d.profile;
      S.settings.lastSync = now();
      syncMsg = '';
      save();
      silentSeen();
      if (manual) toast('☁️ Sincronizado con Google Sheets');
    } catch (err) {
      syncMsg = 'Error al sincronizar: ' + err.message;
      if (manual) toast('No se pudo sincronizar. Revisa URL y token.');
    } finally {
      syncing = false; render();
    }
  }

  // ---------- Eventos ----------
  document.addEventListener('click', (ev) => {
    const tab = ev.target.closest('#tabbar button');
    if (tab) return go(tab.dataset.tab);
    const el = ev.target.closest('[data-act]');
    if (!el) return;
    const id = el.dataset.id;
    switch (el.dataset.act) {
      case 'restStart': restStart(el.dataset.s); break;
      case 'restAdd': restAdd(Number(el.dataset.s)); break;
      case 'restStop': restStop(); break;
      case 'day': viewDate = el.dataset.date; render(); break;
      case 'quick': quickLog(id); break;
      case 'open': logModal(id); break;
      case 'useNext': { const i = $('#modalRoot input[name="kg"]'); if (i) i.value = el.dataset.kg; break; }
      case 'unlog': {
        const cur = getLog(viewDate, id);
        if (cur) { S.logs[cur.key] = { ...cur, done: false, updatedAt: now() }; touch(); }
        closeModal(); render(); break; }
      case 'addEx': exerciseModal(); break;
      case 'editEx': exerciseModal(id); break;
      case 'closeModal': if (ev.target === el || el.tagName === 'BUTTON') closeModal(); break;
      case 'delEx': {
        const ex = exById(id);
        if (ex && confirm(`¿Eliminar "${ex.name}" de tus ejercicios?`)) { ex.deleted = true; ex.active = false; ex.updatedAt = now(); touch(); render(); }
        break; }
      case 'restoreDefaults':
        S.exercises.forEach((e) => { if (e.deleted && !e.custom) { e.deleted = false; e.updatedAt = now(); } });
        touch(); render(); break;
      case 'install': if (deferredInstall) { deferredInstall.prompt(); deferredInstall = null; render(); } break;
      case 'export': {
        const blob = new Blob([JSON.stringify(S, null, 2)], { type: 'application/json' });
        const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `rutinapp-${today()}.json`; a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 2000); break; }
      case 'import': {
        const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'application/json';
        inp.onchange = async () => { try { const r = JSON.parse(await inp.files[0].text()); if (!r.exercises || !r.logs) throw 0;
          const d = defaultState(); S = { ...d, ...r, exercises: r.exercises.map(L.normEx), settings: { ...d.settings, ...(r.settings || {}) } }; save(); toast('Copia importada'); go(S.profile ? 'hoy' : 'perfil'); } catch (e) { toast('Archivo no válido'); } };
        inp.click(); break; }
      case 'reset':
        if (confirm('Se borrarán todos los datos de ESTE dispositivo (la hoja de Google no se toca). ¿Continuar?')) { localStorage.removeItem(KEY); S = defaultState(); viewDate = today(); go('perfil'); }
        break;
    }
  });

  document.addEventListener('change', (ev) => {
    const el = ev.target;
    if (el.dataset && el.dataset.act === 'activate') {
      const ex = exById(el.dataset.id);
      if (ex) { ex.active = el.checked; ex.updatedAt = now(); touch(); render(); }
    }
    if (el.name === 'level') document.querySelectorAll('.level-opt').forEach((o) => o.classList.toggle('sel', o.querySelector('input').checked));
    if ((el.name === 'equip' || el.name === 'type') && el.form && el.form.dataset.form === 'exercise') el.form.dataset[el.name] = el.value;
  });

  document.addEventListener('submit', (ev) => {
    const f = ev.target.closest('form[data-form]');
    if (!f) return;
    ev.preventDefault();
    const fd = new FormData(f), kind = f.dataset.form;
    if (kind === 'profile') {
      const first = !S.profile;
      const p = { name: fd.get('name').trim(), sex: fd.get('sex'), age: Number(fd.get('age')), weight: Number(fd.get('weight')),
        height: Number(fd.get('height')), level: fd.get('level') || 'principiante', updatedAt: now() };
      const weightChanged = !S.profile || S.profile.weight !== p.weight;
      S.profile = p;
      if (weightChanged) upsertWeight(today(), p.weight);
      touch();
      if (first) { silentSeen(); toast('¡Perfil creado! A entrenar 💪'); go('hoy'); } else { toast('Perfil actualizado'); render(); }
    } else if (kind === 'weight') {
      const w = Number(fd.get('w'));
      if (!w) return;
      upsertWeight(today(), w);
      S.profile = { ...S.profile, weight: w, updatedAt: now() };
      touch(); render(); toast('Peso registrado'); celebrate();
    } else if (kind === 'log') {
      const ex = exById(f.dataset.id), date = f.dataset.date;
      if (!ex) return;
      if (ex.equip === 'cardio') {
        const minutes = Number(fd.get('minutes'));
        if (!minutes) return toast('Anota los minutos');
        saveLog(ex, date, { minutes });
      } else {
        const list = Array.from({ length: L.target(ex, S.profile).sets }, (_, i) => Number(fd.get('r' + i)) || 0);
        if (!list.some((v) => v > 0)) return toast('Anota al menos una serie');
        saveLog(ex, date, { kg: Number(fd.get('kg')) || 0, repsList: list });
      }
    } else if (kind === 'exercise') {
      const id = f.dataset.id, equip = fd.get('equip'), cardio = equip === 'cardio', loaded = equip === 'barra' || equip === 'mancuernas';
      const type = cardio ? 'time' : fd.get('type');
      const mode = cardio ? fd.get('mode') : '';
      const repMin = Number(fd.get('repMin')) || 1, repMax = Math.max(repMin, Number(fd.get('repMax')) || repMin);
      const data = { name: fd.get('name').trim(), equip, type,
        muscle: cardio ? 'Cardio' : fd.get('muscle'), sets: cardio ? 1 : Math.max(1, Number(fd.get('sets')) || 3),
        repMin: type === 'reps' && !cardio ? repMin : 0, repMax: type === 'reps' && !cardio ? repMax : 0,
        seconds: type === 'time' && !cardio ? Number(fd.get('seconds')) || 30 : 0,
        minutes: cardio ? Number(fd.get('minutes')) || 20 : 0, mode,
        weight: loaded ? Number(fd.get('weight')) || 0 : 0, step: loaded ? Number(fd.get('step')) || 0 : 0, per: loaded ? fd.get('per') : '',
        met: cardio ? (mode === 'intervalos' ? 7 : 5) : Number(fd.get('met')) || 5, impact: !cardio && fd.get('impact') === '1',
        days: L.DAY_SHORT.map((_, i) => (fd.get('d' + i) ? i : -1)).filter((i) => i >= 0), updatedAt: now() };
      if (id) Object.assign(exById(id), data);
      else S.exercises.push(L.normEx({ id: 'c_' + now().toString(36) + Math.random().toString(36).slice(2, 5), ...data, order: 50, active: true, deleted: false, custom: true }));
      touch(); closeModal(); render(); toast('Ejercicio guardado');
    } else if (kind === 'sync') {
      S.settings.url = fd.get('url').trim(); S.settings.token = fd.get('token').trim();
      save();
      if (ev.submitter && ev.submitter.value === 'sync') syncNow(true); else { toast('Configuración guardada'); render(); }
    }
  });

  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferredInstall = e; if (view === 'perfil') render(); });
  window.addEventListener('online', () => scheduleSync());
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && today() !== lastToday) { lastToday = today(); viewDate = today(); render(); }
  });
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});

  // ---------- Inicio ----------
  render();
  if (S.profile) { silentSeen(); if (S.settings.url) syncNow(false); }
})();
