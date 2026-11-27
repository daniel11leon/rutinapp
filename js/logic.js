/* RutinApp - lógica pura (sin DOM). Se puede probar con Node. */
const RutinLogic = (() => {
  // Nivel: afecta cardio, ejercicios de peso corporal, descansos y "repeticiones en reserva" (RIR).
  const LEVELS = {
    principiante: { label: 'Principiante', emoji: '🌱', desc: 'Estás empezando o retomando. Menos volumen, más descanso y más margen.', repMult: 0.6, setsDelta: -1, rest: 75, rir: 3, cardioMult: 0.75, goalMin: 20, goalKcal: 120, goalDays: 3 },
    medio:        { label: 'Medio',        emoji: '🔥', desc: 'Entrenas con regularidad. Carga estándar.',                            repMult: 1,   setsDelta: 0,  rest: 60, rir: 2, cardioMult: 1,    goalMin: 35, goalKcal: 200, goalDays: 4 },
    experto:      { label: 'Experto',      emoji: '🏆', desc: 'Tienes buena base. Más volumen, menos descanso y más cerca del límite.', repMult: 1.4, setsDelta: 1,  rest: 45, rir: 1, cardioMult: 1.25, goalMin: 50, goalKcal: 320, goalDays: 5 },
  };

  const MUSCLES = ['Pecho', 'Espalda', 'Hombro', 'Bíceps', 'Tríceps', 'Piernas', 'Glúteos', 'Core', 'Cardio', 'Movilidad'];
  const EQUIPS = { barra: 'Barra', mancuernas: 'Mancuernas', cuerpo: 'Peso corporal', cardio: 'Cardio (elíptica-bici)' };
  const INTENSITIES = [{ label: 'Baja', met: 3.5 }, { label: 'Media', met: 5 }, { label: 'Alta', met: 6.5 }, { label: 'Muy alta', met: 9 }];
  const DAY_NAMES = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
  const DAY_SHORT = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];
  const DAY_LABELS = ['Push · pecho, hombro, tríceps', 'Pull · espalda y bíceps', 'Piernas + cardio', 'Push · pecho, hombro, tríceps', 'Pull + core + cardio', 'Descanso 😴', 'Descanso 😴'];

  // ---------- Rutina base (en casa: barra, mancuernas, banco plano/inclinable, elíptica-bici) ----------
  const E = (id, name, muscle, equip, o) => ({
    id, name, muscle, equip, type: 'reps', sets: 3, repMin: 8, repMax: 12, seconds: 0, minutes: 0, mode: '',
    weight: 0, step: equip === 'barra' ? 2.5 : equip === 'mancuernas' ? 1 : 0, per: '', met: 5, impact: false,
    days: [], order: 0, active: true, ...o,
  });
  const DEFAULTS = [
    // Lunes - Push
    E('ex_banca', 'Press banca con barra', 'Pecho', 'barra', { sets: 4, weight: 20, days: [0], order: 1 }),
    E('ex_inc_mancuernas', 'Press inclinado con mancuernas', 'Pecho', 'mancuernas', { weight: 6, per: 'mano', days: [0], order: 2 }),
    E('ex_militar', 'Press militar con barra', 'Hombro', 'barra', { weight: 20, days: [0], order: 3 }),
    E('ex_laterales', 'Elevaciones laterales con mancuernas', 'Hombro', 'mancuernas', { repMin: 12, repMax: 15, weight: 6, per: 'mano', met: 3.5, days: [0], order: 4 }),
    E('ex_ext_triceps', 'Extensión de tríceps con mancuerna', 'Tríceps', 'mancuernas', { repMin: 12, repMax: 15, weight: 6, met: 3.5, days: [0], order: 5 }),
    // Martes - Pull
    E('ex_remo_barra', 'Remo con barra', 'Espalda', 'barra', { sets: 4, weight: 20, days: [1], order: 1 }),
    E('ex_remo_mano', 'Remo con mancuerna a una mano', 'Espalda', 'mancuernas', { weight: 6, per: 'mano', days: [1], order: 2 }),
    E('ex_pullover', 'Pullover con mancuerna', 'Espalda', 'mancuernas', { repMin: 10, repMax: 15, weight: 6, met: 3.5, days: [1], order: 3 }),
    E('ex_pajaros', 'Pájaros inclinado con mancuernas', 'Hombro', 'mancuernas', { repMin: 12, repMax: 15, weight: 4, per: 'mano', met: 3.5, days: [1], order: 4 }),
    E('ex_curl_barra', 'Curl de bíceps con barra', 'Bíceps', 'barra', { weight: 15, met: 3.5, days: [1], order: 5 }),
    E('ex_martillo', 'Curl martillo con mancuernas', 'Bíceps', 'mancuernas', { repMin: 10, repMax: 15, weight: 6, per: 'mano', met: 3.5, days: [1], order: 6 }),
    // Miércoles - Piernas
    E('ex_sentadilla', 'Sentadilla con barra', 'Piernas', 'barra', { sets: 4, weight: 20, met: 6, days: [2], order: 1 }),
    E('ex_pdr', 'Peso muerto rumano con barra', 'Piernas', 'barra', { weight: 20, days: [2], order: 2 }),
    E('ex_hip', 'Hip thrust con barra', 'Glúteos', 'barra', { repMin: 10, repMax: 15, weight: 20, days: [2], order: 3 }),
    E('ex_zancadas', 'Zancadas con mancuernas', 'Piernas', 'mancuernas', { repMin: 10, repMax: 12, weight: 6, per: 'pierna', days: [2], order: 4 }),
    E('ex_talones', 'Elevaciones de talón con barra', 'Piernas', 'barra', { sets: 4, repMin: 12, repMax: 15, weight: 20, met: 3.5, days: [2], order: 5 }),
    E('ex_plancha', 'Plancha', 'Core', 'cuerpo', { type: 'time', seconds: 30, repMin: 0, repMax: 0, met: 4, days: [2], order: 6 }),
    E('ex_cardio_suave', 'Elíptica-bici (20 min suave)', 'Cardio', 'cardio', { type: 'time', sets: 1, repMin: 0, repMax: 0, minutes: 20, mode: 'constante', met: 5, days: [2, 4], order: 9 }),
    // Jueves - Push
    E('ex_inc_barra', 'Press inclinado con barra', 'Pecho', 'barra', { sets: 4, weight: 20, days: [3], order: 1 }),
    E('ex_arnold', 'Press Arnold con mancuernas', 'Hombro', 'mancuernas', { weight: 6, per: 'mano', days: [3], order: 2 }),
    E('ex_fondos', 'Fondos entre sillas o banco', 'Tríceps', 'cuerpo', { repMin: 10, repMax: 15, met: 5, days: [3], order: 3 }),
    E('ex_cerrado', 'Press cerrado con barra', 'Tríceps', 'barra', { weight: 20, days: [3], order: 4 }),
    E('ex_patadas', 'Patadas de tríceps con mancuerna', 'Tríceps', 'mancuernas', { repMin: 12, repMax: 15, weight: 6, per: 'mano', met: 3.5, days: [3], order: 5 }),
    // Viernes - Pull + core
    E('ex_remo_inclinado', 'Remo inclinado con mancuernas', 'Espalda', 'mancuernas', { weight: 6, per: 'mano', days: [4], order: 1 }),
    E('ex_concentrado', 'Curl concentrado', 'Bíceps', 'mancuernas', { repMin: 10, repMax: 12, weight: 6, per: 'mano', met: 3.5, days: [4], order: 2 }),
    E('ex_curl_inverso', 'Curl inverso con barra', 'Bíceps', 'barra', { repMin: 10, repMax: 15, weight: 15, met: 3.5, days: [4], order: 3 }),
    E('ex_abs', 'Abdominales', 'Core', 'cuerpo', { repMin: 15, repMax: 20, met: 4, days: [4], order: 4 }),
    E('ex_piernas_elev', 'Elevación de piernas tumbado', 'Core', 'cuerpo', { repMin: 10, repMax: 15, met: 4, days: [4], order: 5 }),
    // Sábado y domingo: descanso
    E('ex_cardio_int', 'Elíptica-bici (intervalos 30 s fuerte / 90 s suave)', 'Cardio', 'cardio', { type: 'time', sets: 1, repMin: 0, repMax: 0, minutes: 15, mode: 'intervalos', met: 7, days: [0], order: 9 }),
    // Extras (sin día asignado)
    E('ex_flexiones', 'Flexiones', 'Pecho', 'cuerpo', { repMin: 8, repMax: 15, met: 8, active: false }),
    E('ex_estira', 'Estiramientos', 'Movilidad', 'cuerpo', { type: 'time', sets: 2, repMin: 0, repMax: 0, seconds: 30, met: 2.5, active: false }),
  ];

  const QUOTES = [
    'No tienes que ser perfecto, solo constante.',
    'Hoy es un buen día para superar al tú de ayer.',
    'Cada repetición cuenta, aunque hoy sea una sola.',
    'El cuerpo logra lo que la mente cree posible.',
    'La disciplina te lleva donde la motivación no alcanza.',
    'Empezar es la parte más difícil; ya lo estás haciendo.',
    'Pequeños avances diarios construyen grandes resultados.',
    'Tu yo del futuro te lo va a agradecer.',
    'Descansar también es parte del entrenamiento.',
    'No se trata de ser el mejor, sino de ser mejor que antes.',
    'Un entrenamiento corto vale más que uno que no haces.',
    'La fuerza se construye una serie a la vez.',
  ];

  // ---------- Fechas (siempre YYYY-MM-DD en hora local) ----------
  const pad = (n) => String(n).padStart(2, '0');
  const ymd = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const parseYmd = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
  const addDays = (s, n) => { const d = parseYmd(s); d.setDate(d.getDate() + n); return ymd(d); };
  const weekStart = (s) => { const d = parseYmd(s); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return ymd(d); };
  const daysInMonth = (s) => { const d = parseYmd(s); return new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate(); };
  const dayIndex = (s) => (parseYmd(s).getDay() + 6) % 7; // 0 = lunes

  // ---------- Salud ----------
  function bmi(weight, height) {
    const w = Number(weight), h = Number(height);
    if (!w || !h) return 0;
    return Math.round((w / Math.pow(h / 100, 2)) * 10) / 10;
  }
  function bmiCategory(v) {
    if (!v) return { label: '—', tone: 'neutral' };
    if (v < 18.5) return { label: 'Bajo peso', tone: 'warn' };
    if (v < 25) return { label: 'Peso normal', tone: 'ok' };
    if (v < 30) return { label: 'Sobrepeso', tone: 'warn' };
    return { label: 'Obesidad', tone: 'alert' };
  }
  function healthyRange(height) {
    const h2 = Math.pow(Number(height) / 100, 2);
    if (!h2) return null;
    return { min: Math.round(18.5 * h2 * 10) / 10, max: Math.round(24.9 * h2 * 10) / 10 };
  }
  // Mifflin-St Jeor (kcal/día en reposo)
  function bmr(p) {
    if (!p || !p.weight || !p.height || !p.age) return 0;
    const base = 10 * p.weight + 6.25 * p.height - 5 * p.age;
    const adj = p.sex === 'hombre' ? 5 : p.sex === 'mujer' ? -161 : -78;
    return Math.round(base + adj);
  }

  // ---------- Ejercicios ----------
  // Rellena campos que falten (datos antiguos o importados).
  function normEx(e) {
    const d = { equip: 'cuerpo', type: 'reps', sets: 3, repMin: e.reps || 8, repMax: e.reps || 12, seconds: 0, minutes: 0, mode: '',
      weight: 0, step: 0, per: '', met: 5, impact: false, days: [0, 1, 2, 3, 4, 5, 6], order: 99, active: true, deleted: false, custom: false, updatedAt: 0 };
    const o = { ...d, ...e };
    o.days = Array.isArray(o.days) ? o.days.map(Number).filter((x) => x >= 0 && x <= 6) : [];
    return o;
  }
  const isLoaded = (ex) => ex.equip === 'barra' || ex.equip === 'mancuernas';
  const round2 = (x) => Math.round(x * 100) / 100;

  function scheduledFor(S, dateStr) {
    const idx = dayIndex(dateStr);
    return S.exercises.filter((e) => e.active && !e.deleted && (e.days || []).includes(idx))
      .sort((a, b) => (a.order || 0) - (b.order || 0) || a.name.localeCompare(b.name));
  }

  // Objetivo de cada ejercicio. Los ejercicios con peso usan exactamente lo que configuraste;
  // peso corporal y cardio se ajustan al nivel (y al IMC en ejercicios de impacto).
  function target(ex, profile) {
    const lv = LEVELS[(profile && profile.level) || 'medio'];
    const w = (profile && profile.weight) || 70;
    const b = profile ? bmi(profile.weight, profile.height) : 0;

    if (ex.equip === 'cardio') {
      const minutes = Math.max(5, Math.round((ex.minutes * lv.cardioMult) / 5) * 5);
      return { cardio: true, sets: 1, repMin: 0, repMax: 0, seconds: 0, minutes, rest: 0,
        kcal: Math.round(((ex.met || 5) * w * minutes) / 60),
        label: `${minutes} min · ${ex.mode === 'intervalos' ? 'intervalos' : 'ritmo constante'}` };
    }
    const loaded = isLoaded(ex);
    let m = 1, sets = ex.sets;
    if (!loaded) {
      m = lv.repMult;
      if (ex.impact && b >= 30) m *= 0.8;
      sets = Math.max(2, ex.sets + lv.setsDelta);
    }
    let repMin = 0, repMax = 0, seconds = 0, activeMin, label;
    if (ex.type === 'time') {
      seconds = Math.max(15, Math.round((ex.seconds * m) / 5) * 5);
      activeMin = (sets * seconds) / 60;
      label = `${sets} × ${seconds} s`;
    } else {
      repMin = Math.max(loaded ? 1 : 5, Math.round(ex.repMin * m));
      repMax = Math.max(repMin, Math.round(ex.repMax * m));
      activeMin = ((sets * ((repMin + repMax) / 2) * 3) / 60) * (ex.per === 'pierna' ? 2 : 1);
      label = `${sets} × ${repMin === repMax ? repMin : `${repMin}-${repMax}`}`;
    }
    const restMin = (sets * lv.rest) / 60;
    return { cardio: false, sets, repMin, repMax, seconds, minutes: Math.max(1, Math.round((activeMin + restMin) * 10) / 10),
      rest: lv.rest, label, kcal: Math.max(1, Math.round((ex.met * w * activeMin) / 60 + (1.5 * w * restMin) / 60)) };
  }

  function describe(ex, profile) {
    const t = target(ex, profile);
    if (t.cardio) return t.label;
    let s = t.label + (ex.per === 'pierna' ? ' por pierna' : '');
    if (isLoaded(ex)) s += ` · ${ex.weight} kg${ex.per === 'mano' ? ' por mano' : ''}`;
    return s;
  }

  // Calcula minutos y kcal de lo que realmente hiciste.
  function logValues(ex, profile, input) {
    const lv = LEVELS[(profile && profile.level) || 'medio'];
    const w = (profile && profile.weight) || 70;
    if (ex.equip === 'cardio') {
      const minutes = Math.max(0, Number(input.minutes) || 0);
      return { sets: 1, reps: 0, seconds: 0, repsList: [], minutes, kcal: Math.round(((ex.met || 5) * w * minutes) / 60) };
    }
    const list = (input.repsList || []).map(Number).filter((v) => v > 0);
    const total = list.reduce((a, b) => a + b, 0);
    const isTime = ex.type === 'time';
    const active = isTime ? total / 60 : ((total * 3) / 60) * (ex.per === 'pierna' ? 2 : 1);
    const restMin = (list.length * lv.rest) / 60;
    return { sets: list.length, reps: isTime ? 0 : total, seconds: isTime ? total : 0, repsList: list,
      minutes: Math.max(0.5, Math.round((active + restMin) * 10) / 10),
      kcal: Math.max(1, Math.round((ex.met * w * active) / 60 + (1.5 * w * restMin) / 60)) };
  }

  // ---------- Progresión de peso (doble progresión) ----------
  function lastLog(logs, exId, beforeDate) {
    let best = null;
    for (const l of Object.values(logs || {})) {
      if (l.exId !== exId || !l.done || l.date >= beforeDate) continue;
      if (!best || l.date > best.date) best = l;
    }
    return best;
  }
  // Si en la última sesión completaste todas las series en el tope del rango con el peso actual, toca subir.
  function suggestion(ex, logs, date) {
    const last = lastLog(logs, ex.id, date);
    const next = round2((ex.weight || 0) + (ex.step || 0));
    let ready = false;
    if (isLoaded(ex) && ex.step > 0 && last && Array.isArray(last.repsList)) {
      ready = last.repsList.length >= ex.sets && last.repsList.every((r) => r >= ex.repMax) && (last.kg || 0) >= (ex.weight || 0);
    }
    return { last, next, ready };
  }
  // Veces que subiste el peso en un ejercicio (por fecha).
  function prEvents(logs) {
    const by = {};
    Object.values(logs || {}).forEach((l) => { if (l.done && l.kg > 0) (by[l.exId] = by[l.exId] || []).push(l); });
    const ev = [];
    for (const arr of Object.values(by)) {
      arr.sort((a, b) => a.date.localeCompare(b.date));
      let max = 0;
      for (const l of arr) {
        if (max > 0 && l.kg > max) ev.push({ date: l.date, exId: l.exId, exName: l.exName, from: max, to: l.kg });
        max = Math.max(max, l.kg);
      }
    }
    return ev;
  }
  // Primer peso registrado vs. el máximo, por ejercicio.
  function strengthGains(logs) {
    const by = {};
    Object.values(logs || {}).forEach((l) => { if (l.done && l.kg > 0) (by[l.exId] = by[l.exId] || []).push(l); });
    const out = [];
    for (const arr of Object.values(by)) {
      arr.sort((a, b) => a.date.localeCompare(b.date));
      const from = arr[0].kg, to = Math.max(...arr.map((l) => l.kg));
      if (to > from) out.push({ name: arr[0].exName, from, to, delta: round2(to - from) });
    }
    return out.sort((a, b) => b.delta - a.delta);
  }

  // ---------- Estadísticas ----------
  function buildDays(logs) {
    const m = {};
    for (const l of Object.values(logs || {})) {
      if (!l.done) continue;
      const d = m[l.date] || (m[l.date] = { done: 0, minutes: 0, kcal: 0, plan: 0 });
      d.done++; d.minutes += l.minutes || 0; d.kcal += l.kcal || 0; d.plan = Math.max(d.plan, l.plan || 0);
    }
    return m;
  }
  const isFull = (d) => !!d && d.plan > 0 && d.done >= d.plan;

  // Días de la semana (0 = lunes) sin ningún ejercicio programado: son de descanso y no cortan la racha.
  function restDays(S) {
    const set = new Set();
    for (let i = 0; i < 7; i++) if (!S.exercises.some((e) => e.active && !e.deleted && (e.days || []).includes(i))) set.add(i);
    return set.size === 7 ? new Set() : set;
  }
  function streaks(days, today, rest = new Set()) {
    const isRest = (d) => rest.has(dayIndex(d)) && !days[d];
    const dates = Object.keys(days).sort();
    let best = 0, run = 0, prev = null;
    for (const d of dates) {
      let consecutive = false;
      if (prev) { let x = addDays(prev, 1), n = 0; while (x < d && isRest(x) && n++ < 7) x = addDays(x, 1); consecutive = x === d; }
      run = consecutive ? run + 1 : 1;
      best = Math.max(best, run); prev = d;
    }
    let cur = 0, d = days[today] ? today : addDays(today, -1), guard = 0;
    while (guard++ < 4000) {
      while (isRest(d) && guard++ < 4000) d = addDays(d, -1);
      if (!days[d]) break;
      cur++; d = addDays(d, -1);
    }
    return { cur, best };
  }

  function sumDays(days, pred) {
    const r = { active: 0, full: 0, minutes: 0, kcal: 0, done: 0 };
    for (const [d, v] of Object.entries(days)) {
      if (!pred(d)) continue;
      r.active++; if (isFull(v)) r.full++;
      r.minutes += v.minutes; r.kcal += v.kcal; r.done += v.done;
    }
    r.minutes = Math.round(r.minutes); r.kcal = Math.round(r.kcal);
    return r;
  }

  // ---------- Logros ----------
  function achievements(S, today) {
    const lv = LEVELS[(S.profile && S.profile.level) || 'medio'];
    const days = buildDays(S.logs);
    const wk = weekStart(today), mo = today.slice(0, 7);
    const planNow = scheduledFor(S, today).length;
    const td = days[today] || { done: 0, minutes: 0, kcal: 0, plan: 0 };
    const W = sumDays(days, (d) => d >= wk && d <= today);
    const M = sumDays(days, (d) => d.startsWith(mo));
    const T = sumDays(days, () => true);
    const st = streaks(days, today, restDays(S));
    const weightsMonth = (S.weights || []).filter((w) => w.date.startsWith(mo)).length;
    const equipOf = Object.fromEntries(S.exercises.map((e) => [e.id, e.equip]));
    const cardioWeek = Object.values(S.logs || {}).filter((l) => l.done && l.date >= wk && l.date <= today && equipOf[l.exId] === 'cardio').length;
    const prs = prEvents(S.logs);
    const prMonth = prs.filter((p) => p.date.startsWith(mo)).length;
    const wDays = lv.goalDays, mDays = lv.goalDays * 4;

    const A = (id, scope, icon, title, desc, cur, goal, unit = '') => ({
      id, scope, icon, title, desc, cur, goal, unit,
      pct: goal ? Math.min(1, cur / goal) : 0,
      unlocked: goal > 0 && cur >= goal,
      period: scope === 'd' ? today : scope === 'w' ? wk : scope === 'm' ? mo : '',
    });

    return [
      A('d_first', 'd', '⚡', 'Arranque', 'Completa tu primer ejercicio de hoy', td.done, 1),
      A('d_full', 'd', '✅', 'Rutina completa', 'Termina todos los ejercicios de hoy', td.done, Math.max(1, planNow)),
      A('d_min', 'd', '⏱️', 'Tiempo activo', `Acumula ${lv.goalMin} minutos hoy`, Math.round(td.minutes), lv.goalMin, 'min'),
      A('d_kcal', 'd', '🔥', 'Quemacalorías', `Quema ${lv.goalKcal} kcal hoy`, Math.round(td.kcal), lv.goalKcal, 'kcal'),

      A('w_days', 'w', '📅', 'Constancia', `Entrena ${wDays} días esta semana`, W.active, wDays, 'días'),
      A('w_full', 'w', '🌟', 'Semana perfecta', `Completa la rutina ${Math.max(2, wDays - 1)} días`, W.full, Math.max(2, wDays - 1), 'días'),
      A('w_cardio', 'w', '🚴', 'Cardio al día', 'Haz 3 sesiones de elíptica-bici esta semana', cardioWeek, 3, 'sesiones'),
      A('w_min', 'w', '⏳', 'Maratón semanal', `Suma ${lv.goalMin * wDays} minutos`, W.minutes, lv.goalMin * wDays, 'min'),
      A('w_kcal', 'w', '💥', 'Fuego semanal', `Quema ${lv.goalKcal * wDays} kcal`, W.kcal, lv.goalKcal * wDays, 'kcal'),

      A('m_days', 'm', '🗓️', 'Hábito de hierro', `Entrena ${mDays} días este mes`, M.active, mDays, 'días'),
      A('m_full', 'm', '🏅', 'Mes dedicado', 'Completa la rutina 8 días este mes', M.full, 8, 'días'),
      A('m_pr', 'm', '📈', 'Más fuerte', 'Sube el peso en 3 ejercicios este mes', prMonth, 3, 'subidas'),
      A('m_kcal', 'm', '🌋', 'Volcán mensual', `Quema ${lv.goalKcal * mDays} kcal`, M.kcal, lv.goalKcal * mDays, 'kcal'),
      A('m_weight', 'm', '⚖️', 'Control de peso', 'Registra tu peso corporal 2 veces este mes', weightsMonth, 2, 'registros'),

      A('s_3', 's', '🥉', 'Racha de 3 días', '3 días de entrenamiento seguidos (el descanso no corta la racha)', st.best, 3, 'días'),
      A('s_7', 's', '🥈', 'Racha de 7 días', '7 días de entrenamiento seguidos', st.best, 7, 'días'),
      A('s_14', 's', '🥇', 'Racha de 14 días', '14 días de entrenamiento seguidos', st.best, 14, 'días'),
      A('s_30', 's', '👑', 'Racha de 30 días', '30 días de entrenamiento seguidos', st.best, 30, 'días'),
      A('t_1', 't', '🚀', 'Primer paso', 'Registra tu primer ejercicio', T.done, 1),
      A('t_50', 't', '💪', '50 ejercicios', 'Completa 50 ejercicios en total', T.done, 50),
      A('t_200', 't', '🦾', '200 ejercicios', 'Completa 200 ejercicios en total', T.done, 200),
      A('t_500', 't', '🦁', '500 ejercicios', 'Completa 500 ejercicios en total', T.done, 500),
      A('t_pr', 't', '🏋️', 'Fuerza en ascenso', 'Sube el peso 10 veces en total', prs.length, 10, 'subidas'),
      A('t_k1', 't', '🔥', '1.000 kcal', 'Quema 1.000 kcal acumuladas', T.kcal, 1000, 'kcal'),
      A('t_k10', 't', '☄️', '10.000 kcal', 'Quema 10.000 kcal acumuladas', T.kcal, 10000, 'kcal'),
    ];
  }

  // ---------- Motivación ----------
  function quoteOfDay(today) {
    const n = Number(today.replace(/-/g, '')) || 0;
    return QUOTES[n % QUOTES.length];
  }
  function coachMessage(S, date) {
    const days = buildDays(S.logs);
    const td = days[date] || { done: 0, plan: 0 };
    const plan = scheduledFor(S, date).length;
    const rest = restDays(S);
    const st = streaks(days, ymd(), rest);
    const lv = LEVELS[(S.profile && S.profile.level) || 'medio'];
    if (!plan) return rest.has(dayIndex(date)) ? 'Hoy toca descansar: es parte del plan. Hidrátate, come bien, duerme y, si quieres, camina un rato. 😴' : 'No tienes ejercicios programados este día. Agrega alguno desde Ejercicios.';
    if (td.done >= plan) return st.cur > 1 ? `¡Rutina completa! Llevas ${st.cur} días seguidos. 🔥` : '¡Rutina completa! Hidrátate, come proteína y descansa bien. 🎉';
    if (td.done === 0) return `Vamos con el primer ejercicio. En cada serie, termina con ${lv.rir} ${lv.rir === 1 ? 'repetición' : 'repeticiones'} en reserva.`;
    const left = plan - td.done;
    return `¡Buen ritmo! Te ${left === 1 ? 'falta 1 ejercicio' : `faltan ${left} ejercicios`} para cerrar el día.`;
  }

  // ---------- Fusión por updatedAt (última edición gana) ----------
  function mergeByKey(local, remote, key) {
    const map = new Map();
    for (const r of local || []) map.set(r[key], r);
    for (const r of remote || []) {
      const cur = map.get(r[key]);
      if (!cur || (r.updatedAt || 0) > (cur.updatedAt || 0)) map.set(r[key], r);
    }
    return [...map.values()];
  }

  // Guías visuales: imagen (img/ejercicios/<img>.svg) y consejos de técnica por ejercicio.
  const GUIDES = {
    "ex_banca": {
      "img": "banca",
      "tips": [
        "Escápulas juntas y abajo, pegadas al banco; pies firmes en el suelo.",
        "Baja la barra a la mitad del pecho con los codos a ~45–70° del tronco.",
        "Empuja sin rebotar y bloquea los codos arriba."
      ]
    },
    "ex_inc_mancuernas": {
      "img": "inc_mancuernas",
      "tips": [
        "Banco a ~30–45°; hombros atrás y abajo.",
        "Baja las mancuernas hasta la altura del pecho alto, codos a ~45–60°.",
        "Sube juntando ligeramente las mancuernas sin chocarlas."
      ]
    },
    "ex_militar": {
      "img": "militar",
      "tips": [
        "De pie, glúteos y abdomen firmes; barra a la altura de la clavícula.",
        "Empuja en línea recta moviendo la cabeza hacia atrás un instante.",
        "Termina con los brazos estirados sobre la cabeza sin arquear la espalda."
      ]
    },
    "ex_laterales": {
      "img": "laterales",
      "tips": [
        "Codos ligeramente flexionados, tronco quieto.",
        "Sube los brazos a los lados hasta la altura de los hombros.",
        "Baja lento (2–3 s); no uses impulso."
      ]
    },
    "ex_ext_triceps": {
      "img": "ext_triceps",
      "tips": [
        "Codos apuntando al techo y cerca de la cabeza.",
        "Baja la mancuerna detrás de la cabeza doblando solo el codo.",
        "Extiende del todo sin arquear la zona lumbar."
      ]
    },
    "ex_remo_barra": {
      "img": "remo_barra",
      "tips": [
        "Tronco inclinado (30–45°), espalda recta, rodillas flexionadas.",
        "Lleva la barra hacia el abdomen guiando con los codos.",
        "Junta los omóplatos arriba y baja controlando; sin tirones con el tronco."
      ]
    },
    "ex_remo_mano": {
      "img": "remo_mano",
      "tips": [
        "Apoya una mano y una rodilla en el banco, espalda plana.",
        "Sube la mancuerna hacia la cadera con el codo pegado.",
        "Baja estirando el brazo sin girar el tronco."
      ]
    },
    "ex_pullover": {
      "img": "pullover",
      "tips": [
        "Acostado, mancuerna sujeta con ambas manos sobre el pecho.",
        "Baja el brazo casi recto en arco detrás de la cabeza.",
        "Vuelve al punto de partida sin arquear la espalda baja."
      ]
    },
    "ex_pajaros": {
      "img": "pajaros",
      "tips": [
        "Torso inclinado o pecho apoyado en banco inclinado; espalda neutra.",
        "Abre los brazos a los lados con codos levemente flexionados.",
        "Junta los omóplatos y baja lento; peso ligero."
      ]
    },
    "ex_curl_barra": {
      "img": "curl_barra",
      "tips": [
        "Codos pegados al cuerpo y hombros quietos.",
        "Sube la barra hasta contraer el bíceps.",
        "Baja despacio hasta estirar casi del todo; sin balancear."
      ]
    },
    "ex_martillo": {
      "img": "martillo",
      "tips": [
        "Palmas mirándose (agarre neutro), codos pegados.",
        "Sube sin mover el hombro y contrae arriba.",
        "Baja controlando; trabaja bíceps y antebrazo."
      ]
    },
    "ex_sentadilla": {
      "img": "sentadilla",
      "tips": [
        "Barra sobre los trapecios, pies al ancho de hombros.",
        "Baja con la cadera atrás hasta el muslo paralelo, rodillas hacia los pies.",
        "Empuja el suelo y sube con la espalda recta."
      ]
    },
    "ex_pdr": {
      "img": "pdr",
      "tips": [
        "Rodillas ligeramente flexionadas y barra pegada a las piernas.",
        "Lleva la cadera atrás con la espalda recta hasta sentir los isquios.",
        "Sube empujando la cadera adelante y aprieta los glúteos."
      ]
    },
    "ex_hip": {
      "img": "hip",
      "tips": [
        "Parte alta de la espalda en el banco, pies al ancho de la cadera.",
        "Empuja con los talones hasta alinear rodillas, cadera y hombros.",
        "Aprieta los glúteos 1 s arriba y baja con control."
      ]
    },
    "ex_zancadas": {
      "img": "zancadas",
      "tips": [
        "Da un paso largo con el tronco erguido.",
        "Baja hasta ~90° en ambas rodillas, la delantera sobre el pie.",
        "Empuja con el pie delantero para volver."
      ]
    },
    "ex_talones": {
      "img": "talones",
      "tips": [
        "Pies al ancho de la cadera, apoyo en la parte delantera del pie.",
        "Sube lo más alto posible y pausa 1 s arriba.",
        "Baja lento hasta estirar la pantorrilla."
      ]
    },
    "ex_plancha": {
      "img": "plancha",
      "tips": [
        "Codos bajo los hombros, cuerpo en línea recta.",
        "Abdomen y glúteos apretados; sin hundir la cadera.",
        "Respira con calma y mira al suelo."
      ]
    },
    "ex_cardio_suave": {
      "img": "cardio",
      "tips": [
        "Postura erguida, hombros relajados.",
        "Ritmo en el que aún puedas hablar con frases cortas.",
        "Pedalea o empuja de forma continua y fluida."
      ]
    },
    "ex_cardio_int": {
      "img": "cardio",
      "tips": [
        "Calienta 2–3 min suave.",
        "Alterna 30 s fuerte y 90 s suave.",
        "Termina con 2 min muy suaves."
      ]
    },
    "ex_inc_barra": {
      "img": "inc_barra",
      "tips": [
        "Banco a ~30–45°; escápulas retraídas y pies firmes.",
        "Baja la barra a la parte alta del pecho sin rebotar.",
        "Empuja en línea y bloquea los codos arriba."
      ]
    },
    "ex_arnold": {
      "img": "arnold",
      "tips": [
        "Inicia con las palmas hacia ti a la altura del pecho.",
        "Al subir gira las palmas hacia delante.",
        "Termina con brazos estirados y baja girando de nuevo."
      ]
    },
    "ex_fondos": {
      "img": "fondos",
      "tips": [
        "Manos en el borde, dedos al frente, hombros lejos de las orejas.",
        "Baja doblando los codos hacia atrás hasta ~90°.",
        "Sube estirando los codos; pecho alto y espalda cerca del apoyo."
      ]
    },
    "ex_cerrado": {
      "img": "cerrado",
      "tips": [
        "Agarre al ancho de hombros, codos pegados al cuerpo.",
        "Baja la barra a la parte baja del pecho.",
        "Empuja enfocándote en los tríceps."
      ]
    },
    "ex_patadas": {
      "img": "patadas",
      "tips": [
        "Tronco inclinado, brazo pegado al torso.",
        "Estira el codo hacia atrás hasta quedar recto.",
        "Vuelve lento sin mover el hombro."
      ]
    },
    "ex_remo_inclinado": {
      "img": "remo_inclinado",
      "tips": [
        "Tronco inclinado, espalda neutra y core firme.",
        "Lleva las mancuernas hacia las caderas con los codos atrás.",
        "Baja con control sin balancear el tronco."
      ]
    },
    "ex_concentrado": {
      "img": "concentrado",
      "tips": [
        "Sentado, codo apoyado en la cara interna del muslo.",
        "Sube la mancuerna contrayendo el bíceps.",
        "Baja lento hasta casi estirar el brazo."
      ]
    },
    "ex_curl_inverso": {
      "img": "curl_inverso",
      "tips": [
        "Agarre pronado (palmas abajo), muñecas rectas.",
        "Sube con los codos pegados al cuerpo.",
        "Baja lento; trabaja antebrazo y bíceps."
      ]
    },
    "ex_abs": {
      "img": "abs",
      "tips": [
        "Espalda baja pegada al suelo, rodillas flexionadas.",
        "Eleva los hombros contrayendo el abdomen; no tires del cuello.",
        "Baja lento sin relajar del todo."
      ]
    },
    "ex_piernas_elev": {
      "img": "piernas_elev",
      "tips": [
        "Espalda baja pegada al suelo, manos a los lados.",
        "Sube las piernas casi rectas hasta la vertical.",
        "Baja despacio sin que la espalda se arquee."
      ]
    },
    "ex_flexiones": {
      "img": "flexiones",
      "tips": [
        "Manos bajo los hombros, cuerpo en línea recta.",
        "Baja hasta que el pecho casi toque el suelo.",
        "Empuja sin hundir la cadera."
      ]
    },
    "ex_estira": {
      "img": "estira",
      "tips": [
        "Movimiento suave, sin rebotes.",
        "Mantén cada posición 20–30 s y respira.",
        "Si duele, reduce el rango."
      ]
    }
  };
  const GENERIC_IMG = { barra: 'generico_barra', mancuernas: 'generico_mancuernas', cuerpo: 'generico_cuerpo', cardio: 'generico_cardio' };
  function guide(ex) {
    const g = GUIDES[ex.id];
    if (g) return { src: 'img/ejercicios/' + g.img + '.svg', tips: g.tips };
    return { src: 'img/ejercicios/' + (GENERIC_IMG[ex.equip] || 'generico_cuerpo') + '.svg', tips: [] };
  }

  return { LEVELS, MUSCLES, EQUIPS, INTENSITIES, DAY_NAMES, DAY_SHORT, DAY_LABELS, DEFAULTS, QUOTES,
    pad, ymd, parseYmd, addDays, weekStart, daysInMonth, dayIndex,
    bmi, bmiCategory, healthyRange, bmr, normEx, isLoaded, scheduledFor, target, describe, logValues,
    lastLog, suggestion, prEvents, strengthGains, buildDays, isFull, restDays, streaks, sumDays, achievements,
    quoteOfDay, coachMessage, mergeByKey, GUIDES, guide };
})();

if (typeof module !== 'undefined') module.exports = RutinLogic;
