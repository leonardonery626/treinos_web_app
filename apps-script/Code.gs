/**
 * Treinos — API em Google Apps Script (planilha como banco de dados).
 *
 * Publicar como Web App (Executar como: eu / Acesso: qualquer pessoa).
 * Definir o token em Configurações do projeto → Propriedades do script → TOKEN.
 * Rodar setup() uma vez para criar as abas e popular os exercícios.
 *
 * GET  ?action=config&token=...            exercícios ativos por treino + último treino feito
 * GET  ?action=last&token=...[&treino=X]   último registro de cada exercício (do treino X, ou de todos)
 * GET  ?action=all&token=...               todos os registros
 * POST {token, action:"save",   treino, itens:[{exercicio_id, carga_max_kg, reps, obs}]}
 * POST {token, action:"update", id, carga_max_kg?, reps?, obs?, data?, treino?}
 * POST {token, action:"delete", id}
 *
 * Os POSTs chegam como text/plain (evita o preflight CORS) com o JSON no corpo.
 * A data e o horário de cada registro são definidos aqui, no momento do envio.
 */

var TZ = 'America/Sao_Paulo';
var SHEET_EXERCICIOS = 'Exercicios';
var SHEET_REGISTROS = 'Registros';

var COLS_EXERCICIOS = ['id', 'treino', 'ordem', 'nome', 'series_padrao', 'reps_alvo', 'ativo'];
var COLS_REGISTROS = ['id', 'timestamp', 'data', 'treino', 'exercicio_id', 'exercicio_nome', 'carga_max_kg', 'reps', 'obs'];

// Colunas gravadas como texto puro, para o Sheets não converter "8-12" em data
// nem "10,8" em número decimal.
var TEXT_COLS_EXERCICIOS = ['id', 'treino', 'nome', 'reps_alvo'];
var TEXT_COLS_REGISTROS = ['id', 'timestamp', 'data', 'treino', 'exercicio_id', 'exercicio_nome', 'reps', 'obs'];

// [id, treino, ordem, nome, series_padrao, reps_alvo]
// O mesmo movimento em treinos diferentes usa o mesmo id (o histórico é compartilhado).
var EXERCICIOS_INICIAIS = [
  ['peck-deck', 'A', 1, 'Peck deck', 2, '8-12'],
  ['cadeira-extensora', 'A', 2, 'Cadeira extensora', 2, '8-12'],
  ['paralela-inclinado', 'A', 3, 'Paralela com o corpo inclinado', 2, '8-12'],
  ['elevacao-lateral-polia', 'A', 4, 'Elevação lateral na polia', 2, '8-12'],
  ['levantamento-terra', 'A', 5, 'Levantamento terra', 1, '3-6'],
  ['rosca-martelo', 'A', 6, 'Rosca martelo', 2, '8-12'],
  ['cadeira-adutora', 'A', 7, 'Cadeira adutora', 2, '8-12'],

  ['barra-livre', 'B', 1, 'Barra livre', 2, '8-12'],
  ['cadeira-flexora', 'B', 2, 'Cadeira flexora', 2, '8-12'],
  ['puxada-frente', 'B', 3, 'Puxada de cima para baixo, braço na frente', 2, '8-12'],
  ['triceps-polia', 'B', 4, 'Tríceps polia', 2, '8-12'],
  ['remada-alta-peito-apoiado', 'B', 5, 'Remada alta peito apoiado', 2, '8-12'],
  ['panturrilha', 'B', 6, 'Panturrilha', 2, '8-12'],

  ['desenvolvimento-maquina', 'C', 1, 'Desenvolvimento máquina', 2, '8-12'],
  ['cadeira-extensora', 'C', 2, 'Cadeira extensora', 2, '8-12'],
  ['supino-maquina-fechada', 'C', 3, 'Máquina supino pegada fechada', 2, '8-12'],
  ['elevacao-lateral-halteres', 'C', 4, 'Elevação lateral com halteres', 2, '8-12'],
  ['agachamento-livre', 'C', 5, 'Agachamento livre', 1, '6-10'],
  ['rosca-maquina', 'C', 6, 'Rosca máquina', 2, '8-12'],
  ['cadeira-adutora', 'C', 7, 'Cadeira adutora', 2, '8-12'],

  ['barra-livre', 'D', 1, 'Barra livre', 2, '8-12'],
  ['mesa-flexora', 'D', 2, 'Mesa flexora', 2, '8-12'],
  ['remada-baixa-fechada', 'D', 3, 'Remada baixa sentado pegada fechada', 2, '8-12'],
  ['triceps-polia-unilateral', 'D', 4, 'Tríceps polia unilateral', 2, '8-12'],
  ['remada-alta-peito-apoiado', 'D', 5, 'Remada alta peito apoiado', 1, '8-12'],
  ['panturrilha', 'D', 6, 'Panturrilha', 2, '8-12']
];

/* ------------------------------------------------------------------ setup */

/** Cria as abas e os cabeçalhos e popula Exercicios se estiver vazia. Pode rodar mais de uma vez. */
function setup() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  ss.setSpreadsheetTimeZone(TZ);

  var ex = ensureSheet_(ss, SHEET_EXERCICIOS, COLS_EXERCICIOS, TEXT_COLS_EXERCICIOS);
  ensureSheet_(ss, SHEET_REGISTROS, COLS_REGISTROS, TEXT_COLS_REGISTROS);

  if (ex.getLastRow() < 2) {
    var rows = EXERCICIOS_INICIAIS.map(function (r) { return r.concat([true]); });
    ex.getRange(2, 1, rows.length, COLS_EXERCICIOS.length).setValues(rows);
  }

  var padrao = ss.getSheetByName('Página1') || ss.getSheetByName('Sheet1');
  if (padrao && padrao.getLastRow() === 0 && ss.getSheets().length > 2) ss.deleteSheet(padrao);

  if (!PropertiesService.getScriptProperties().getProperty('TOKEN')) {
    Logger.log('ATENÇÃO: defina a propriedade TOKEN em Configurações do projeto → Propriedades do script.');
  }
  Logger.log('Setup concluído.');
}

function ensureSheet_(ss, name, cols, textCols) {
  var sh = ss.getSheetByName(name) || ss.insertSheet(name);
  if (sh.getLastRow() === 0) {
    sh.getRange(1, 1, 1, cols.length).setValues([cols]).setFontWeight('bold');
    sh.setFrozenRows(1);
  }
  textCols.forEach(function (c) {
    sh.getRange(1, cols.indexOf(c) + 1, sh.getMaxRows(), 1).setNumberFormat('@');
  });
  return sh;
}

/* ------------------------------------------------------------- endpoints */

function doGet(e) {
  return handle_(function () {
    var p = (e && e.parameter) || {};
    checkToken_(p.token);
    switch (p.action) {
      case 'config': return getConfig_();
      case 'last': return getLast_(p.treino);
      case 'all': return { registros: readRegistros_() };
      case 'ping': return {};
      default: throw new Error('Ação GET inválida: ' + p.action);
    }
  });
}

function doPost(e) {
  return handle_(function () {
    var body;
    try {
      body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    } catch (err) {
      throw new Error('Corpo da requisição não é JSON válido.');
    }
    checkToken_(body.token);

    var lock = LockService.getScriptLock();
    lock.waitLock(20000);
    try {
      switch (body.action) {
        case 'save': return saveSession_(body);
        case 'update': return updateRegistro_(body);
        case 'delete': return deleteRegistro_(body.id);
        default: throw new Error('Ação POST inválida: ' + body.action);
      }
    } finally {
      lock.releaseLock();
    }
  });
}

function handle_(fn) {
  var out;
  try {
    out = fn() || {};
    out.ok = true;
  } catch (err) {
    out = { ok: false, error: String((err && err.message) || err) };
  }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

function checkToken_(token) {
  var expected = PropertiesService.getScriptProperties().getProperty('TOKEN');
  if (!expected) throw new Error('TOKEN não configurado no script.');
  if (!token || String(token) !== expected) throw new Error('unauthorized');
}

/* --------------------------------------------------------------- leitura */

function sheet_(name) {
  var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(name);
  if (!sh) throw new Error('Aba "' + name + '" não existe. Rode setup().');
  return sh;
}

function readTable_(name) {
  var values = sheet_(name).getDataRange().getValues();
  var header = values.shift() || [];
  return values
    .map(function (row, i) {
      var o = { _row: i + 2 };
      header.forEach(function (h, j) { o[h] = normalizeCell_(row[j]); });
      return o;
    })
    .filter(function (o) { return o.id !== '' && o.id != null; });
}

function normalizeCell_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, TZ, 'yyyy-MM-dd');
  return v;
}

function readExercicios_() {
  return readTable_(SHEET_EXERCICIOS).map(function (o) {
    return {
      id: String(o.id).trim(),
      treino: String(o.treino).trim().toUpperCase(),
      ordem: Number(o.ordem) || 0,
      nome: String(o.nome).trim(),
      series_padrao: Number(o.series_padrao) || 1,
      reps_alvo: String(o.reps_alvo),
      ativo: o.ativo === true || String(o.ativo).trim().toUpperCase() === 'TRUE'
    };
  });
}

function readRegistros_() {
  return readTable_(SHEET_REGISTROS).map(registroOut_);
}

function registroOut_(o) {
  return {
    id: String(o.id),
    timestamp: String(o.timestamp),
    data: String(o.data),
    treino: String(o.treino),
    exercicio_id: String(o.exercicio_id),
    exercicio_nome: String(o.exercicio_nome),
    carga_max_kg: o.carga_max_kg === '' || o.carga_max_kg == null ? null : Number(o.carga_max_kg),
    reps: String(o.reps == null ? '' : o.reps),
    obs: String(o.obs == null ? '' : o.obs)
  };
}

function getConfig_() {
  var treinos = {};
  readExercicios_().forEach(function (e) {
    if (!e.ativo) return;
    (treinos[e.treino] = treinos[e.treino] || []).push({
      id: e.id, ordem: e.ordem, nome: e.nome, series_padrao: e.series_padrao, reps_alvo: e.reps_alvo
    });
  });
  Object.keys(treinos).forEach(function (t) {
    treinos[t].sort(function (a, b) { return a.ordem - b.ordem; });
  });

  var ultimo = null;
  readRegistros_().forEach(function (r) {
    if (!ultimo || r.timestamp > ultimo.timestamp) ultimo = r;
  });

  return {
    treinos: treinos,
    ordem_treinos: Object.keys(treinos).sort(),
    ultimo_treino: ultimo ? { treino: ultimo.treino, data: ultimo.data } : null
  };
}

/** Último registro de cada exercício, independente do treino em que foi feito. */
function getLast_(treino) {
  var ids = null;
  if (treino) {
    ids = {};
    readExercicios_().forEach(function (e) {
      if (e.ativo && e.treino === String(treino).toUpperCase()) ids[e.id] = true;
    });
  }
  var last = {};
  readRegistros_().forEach(function (r) {
    if (ids && !ids[r.exercicio_id]) return;
    var cur = last[r.exercicio_id];
    if (!cur || r.timestamp >= cur.timestamp) last[r.exercicio_id] = r;
  });
  return { last: last };
}

/* --------------------------------------------------------------- escrita */

function saveSession_(body) {
  var treino = String(body.treino || '').trim().toUpperCase();
  if (!treino) throw new Error('Treino não informado.');
  var itens = body.itens || [];
  if (!itens.length) throw new Error('Nenhum exercício para salvar.');

  var nomes = {};
  readExercicios_().forEach(function (e) { nomes[e.id] = e.nome; });

  var now = new Date();
  var timestamp = Utilities.formatDate(now, TZ, "yyyy-MM-dd'T'HH:mm:ss");
  var data = Utilities.formatDate(now, TZ, 'yyyy-MM-dd');

  var rows = itens.map(function (it) {
    var exId = String(it.exercicio_id || '').trim();
    if (!exId) throw new Error('Item sem exercicio_id.');
    return [
      Utilities.getUuid(),
      timestamp,
      data,
      treino,
      exId,
      nomes[exId] || String(it.exercicio_nome || exId),
      parseCarga_(it.carga_max_kg),
      parseReps_(it.reps),
      String(it.obs || '').trim()
    ];
  });

  var sh = sheet_(SHEET_REGISTROS);
  var start = sh.getLastRow() + 1;
  var faltam = start + rows.length - 1 - sh.getMaxRows();
  if (faltam > 0) sh.insertRowsAfter(sh.getMaxRows(), faltam);
  // Linhas criadas depois do setup não herdam o formato texto.
  TEXT_COLS_REGISTROS.forEach(function (c) {
    sh.getRange(start, COLS_REGISTROS.indexOf(c) + 1, rows.length, 1).setNumberFormat('@');
  });
  sh.getRange(start, 1, rows.length, COLS_REGISTROS.length).setValues(rows);

  return { salvos: rows.length, data: data, timestamp: timestamp };
}

function updateRegistro_(body) {
  var reg = findRegistro_(body.id);
  var sh = sheet_(SHEET_REGISTROS);
  var range = sh.getRange(reg._row, 1, 1, COLS_REGISTROS.length);
  var row = range.getValues()[0].map(normalizeCell_);
  var col = function (name) { return COLS_REGISTROS.indexOf(name); };

  if ('carga_max_kg' in body) row[col('carga_max_kg')] = parseCarga_(body.carga_max_kg);
  if ('reps' in body) row[col('reps')] = parseReps_(body.reps);
  if ('obs' in body) row[col('obs')] = String(body.obs || '').trim();
  if ('treino' in body) {
    var t = String(body.treino || '').trim().toUpperCase();
    if (!t) throw new Error('Treino inválido.');
    row[col('treino')] = t;
  }
  if ('data' in body) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(body.data))) throw new Error('Data inválida (use AAAA-MM-DD).');
    row[col('data')] = String(body.data);
  }
  range.setValues([row]);

  var o = {};
  COLS_REGISTROS.forEach(function (c, i) { o[c] = row[i]; });
  return { registro: registroOut_(o) };
}

function deleteRegistro_(id) {
  var reg = findRegistro_(id);
  sheet_(SHEET_REGISTROS).deleteRow(reg._row);
  return { apagado: String(id) };
}

function findRegistro_(id) {
  if (!id) throw new Error('id não informado.');
  var found = readTable_(SHEET_REGISTROS).filter(function (r) { return String(r.id) === String(id); })[0];
  if (!found) throw new Error('Registro não encontrado (talvez já tenha sido apagado).');
  return found;
}

/* ------------------------------------------------------------ validação */

function parseCarga_(v) {
  if (v === null || v === undefined || String(v).trim() === '') return '';
  var n = Number(String(v).trim().replace(',', '.'));
  if (isNaN(n) || n < 0) throw new Error('Carga inválida: ' + v);
  return n;
}

/** Aceita "10, 8", "10 8", "10/8", "10.8" → "10, 8". */
function parseReps_(v) {
  var s = String(v === null || v === undefined ? '' : v).trim();
  if (!s) return '';
  return s.split(/[\s,;\/.]+/).filter(Boolean).map(function (p) {
    if (!/^\d+$/.test(p)) throw new Error('Reps inválidas: "' + s + '" (use números separados por vírgula).');
    return Number(p);
  }).join(', ');
}
