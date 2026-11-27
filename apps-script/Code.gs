/**
 * RutinApp - Backend en Google Apps Script
 * Guarda el progreso en la hoja de cálculo "DataRutinapp" (este script debe estar
 * vinculado a esa hoja: Extensiones > Apps Script).
 *
 * Pestañas que crea automáticamente: Perfil, Ejercicios, Registros, Peso.
 * La app envía todos sus datos; el script los fusiona (gana la edición más reciente,
 * campo updatedAt) y devuelve el resultado completo.
 */

// 1) CAMBIA ESTE TOKEN por una frase larga y secreta. Debe ser igual al que pongas en la app.
const TOKEN = 'CAMBIA-ESTE-TOKEN';

// Esquema: [encabezado en la hoja, clave en el JSON, tipo]
// Tipos: s = texto, n = número, b = booleano, a = lista de números (se guarda como "1,2,3")
// En "Ejercicios", la columna dias usa 0 = lunes ... 6 = domingo.
const SCHEMAS = {
  Perfil: [
    ['nombre', 'name', 's'], ['nivel', 'level', 's'], ['sexo', 'sex', 's'], ['edad', 'age', 'n'],
    ['peso_kg', 'weight', 'n'], ['estatura_cm', 'height', 'n'], ['imc', 'bmi', 'n'], ['updatedAt', 'updatedAt', 'n'],
  ],
  Ejercicios: [
    ['id', 'id', 's'], ['nombre', 'name', 's'], ['musculo', 'muscle', 's'], ['equipo', 'equip', 's'], ['tipo', 'type', 's'],
    ['series', 'sets', 'n'], ['reps_min', 'repMin', 'n'], ['reps_max', 'repMax', 'n'], ['segundos', 'seconds', 'n'],
    ['minutos', 'minutes', 'n'], ['modo', 'mode', 's'], ['peso_kg', 'weight', 'n'], ['incremento_kg', 'step', 'n'],
    ['peso_por', 'per', 's'], ['met', 'met', 'n'], ['impacto', 'impact', 'b'], ['dias', 'days', 'a'], ['orden', 'order', 'n'],
    ['activo', 'active', 'b'], ['eliminado', 'deleted', 'b'], ['personalizado', 'custom', 'b'], ['updatedAt', 'updatedAt', 'n'],
  ],
  Registros: [
    ['key', 'key', 's'], ['fecha', 'date', 's'], ['ejercicioId', 'exId', 's'], ['ejercicio', 'exName', 's'],
    ['hecho', 'done', 'b'], ['peso_kg', 'kg', 'n'], ['series', 'sets', 'n'], ['reps_total', 'reps', 'n'],
    ['valores_por_serie', 'repsList', 'a'], ['segundos', 'seconds', 'n'], ['minutos', 'minutes', 'n'], ['kcal', 'kcal', 'n'],
    ['plan', 'plan', 'n'], ['updatedAt', 'updatedAt', 'n'],
  ],
  Peso: [
    ['fecha', 'date', 's'], ['peso_kg', 'weight', 'n'], ['imc', 'bmi', 'n'], ['updatedAt', 'updatedAt', 'n'],
  ],
};

/** Ejecútala UNA vez desde el editor para crear las pestañas y autorizar permisos. */
function setup() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  Object.keys(SCHEMAS).forEach((n) => getSheet_(ss, n));
  SpreadsheetApp.flush();
}

function doGet() {
  return json_({ ok: true, msg: 'RutinApp API activa' });
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    const req = JSON.parse(e.postData.contents);
    if (req.token !== TOKEN) return json_({ ok: false, error: 'Token inválido' });
    if (req.action === 'ping') return json_({ ok: true });
    if (req.action === 'sync') return json_({ ok: true, data: sync_(req.data || {}) });
    return json_({ ok: false, error: 'Acción desconocida' });
  } catch (err) {
    return json_({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function sync_(d) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  return {
    exercises: mergeTable_(ss, 'Ejercicios', d.exercises || [], 'id'),
    logs: mergeTable_(ss, 'Registros', d.logs || [], 'key'),
    weights: mergeTable_(ss, 'Peso', d.weights || [], 'date'),
    profile: mergeProfile_(ss, d.profile),
  };
}

// Crea la pestaña si falta. Si sus encabezados son de una versión anterior, la limpia:
// la app vuelve a enviar todos sus datos en la siguiente sincronización.
function getSheet_(ss, name) {
  let sh = ss.getSheetByName(name);
  const schema = SCHEMAS[name];
  const headers = schema.map((c) => c[0]);
  if (!sh) sh = ss.insertSheet(name);
  const current = sh.getLastColumn() ? sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(String) : [];
  const same = current.length === headers.length && current.every((h, i) => h === headers[i]);
  if (!same) {
    sh.clear();
    if (sh.getMaxColumns() < headers.length) sh.insertColumnsAfter(sh.getMaxColumns(), headers.length - sh.getMaxColumns());
  }
  sh.getRange(1, 1, 1, headers.length).setNumberFormat('@').setValues([headers]).setFontWeight('bold').setBackground('#ecfccb');
  sh.setFrozenRows(1);
  return sh;
}

function conv_(v, type) {
  if (type === 'n') return Number(v) || 0;
  if (type === 'b') return v === true || v === 'true' || v === 'TRUE' || v === 1 || v === '1';
  if (type === 'a') {
    if (Array.isArray(v)) return v.map(Number).filter((x) => !isNaN(x));
    if (v === '' || v === null || v === undefined) return [];
    return String(v).split(',').map((x) => Number(x)).filter((x) => !isNaN(x));
  }
  return v === null || v === undefined ? '' : String(v);
}

function toCell_(v, type) {
  return type === 'a' ? v.join(',') : String(v);
}

function normalize_(obj, schema) {
  const o = {};
  schema.forEach((c) => { o[c[1]] = conv_(obj[c[1]], c[2]); });
  return o;
}

function readRows_(sh, schema) {
  const last = sh.getLastRow();
  if (last < 2) return [];
  const vals = sh.getRange(2, 1, last - 1, schema.length).getValues();
  return vals.filter((r) => String(r[0]) !== '').map((r) => {
    const o = {};
    schema.forEach((c, i) => { o[c[1]] = conv_(r[i], c[2]); });
    return o;
  });
}

function writeRows_(sh, schema, rows) {
  const last = sh.getLastRow();
  if (last > 1) sh.getRange(2, 1, last - 1, schema.length).clearContent();
  if (!rows.length) return;
  const rng = sh.getRange(2, 1, rows.length, schema.length);
  rng.setNumberFormat('@'); // todo como texto: evita que Sheets convierta fechas ("2026-11-27") o booleanos
  rng.setValues(rows.map((r) => schema.map((c) => toCell_(r[c[1]], c[2]))));
}

function mergeTable_(ss, name, incoming, keyField) {
  const schema = SCHEMAS[name];
  const sh = getSheet_(ss, name);
  const map = {};
  readRows_(sh, schema).forEach((r) => { map[r[keyField]] = r; });
  incoming.forEach((r) => {
    const n = normalize_(r, schema);
    if (!n[keyField]) return;
    const cur = map[n[keyField]];
    if (!cur || n.updatedAt >= cur.updatedAt) map[n[keyField]] = n;
  });
  const rows = Object.keys(map).map((k) => map[k]);
  if (name === 'Registros') rows.sort((a, b) => (a.date + a.key).localeCompare(b.date + b.key));
  if (name === 'Peso') rows.sort((a, b) => a.date.localeCompare(b.date));
  if (name === 'Ejercicios') rows.sort((a, b) => ((a.days[0] === undefined ? 9 : a.days[0]) - (b.days[0] === undefined ? 9 : b.days[0])) || (a.order - b.order));
  writeRows_(sh, schema, rows);
  return rows;
}

function mergeProfile_(ss, incoming) {
  const schema = SCHEMAS.Perfil;
  const sh = getSheet_(ss, 'Perfil');
  const rows = readRows_(sh, schema);
  const cur = rows.length ? rows[0] : null;
  if (incoming && incoming.name) {
    const n = normalize_(incoming, schema);
    if (!cur || n.updatedAt >= cur.updatedAt) {
      writeRows_(sh, schema, [n]);
      return n;
    }
  }
  return cur;
}
