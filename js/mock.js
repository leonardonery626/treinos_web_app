// API simulada (abrir o app com ?mock=1). Guarda tudo no localStorage deste navegador
// e gera ~10 semanas de histórico fictício para testar a tela e as análises.
// Qualquer token serve, exceto "errado" (simula token inválido).
import { ApiError } from './api.js';
import { todayISO, addDays } from './util.js';

const DB_KEY = 'treinos.mock.db';

const EXERCICIOS = [
  ['peck-deck', 'A', 1, 'Peck deck', 2, '8-12', 70],
  ['cadeira-extensora', 'A', 2, 'Cadeira extensora', 2, '8-12', 72.5],
  ['paralela-inclinado', 'A', 3, 'Paralela com o corpo inclinado', 2, '8-12', 0],
  ['elevacao-lateral-polia', 'A', 4, 'Elevação lateral na polia', 2, '8-12', 7.5],
  ['levantamento-terra', 'A', 5, 'Levantamento terra', 1, '3-6', 100],
  ['rosca-martelo', 'A', 6, 'Rosca martelo', 2, '8-12', 14],
  ['cadeira-adutora', 'A', 7, 'Cadeira adutora', 2, '8-12', 70],
  ['barra-livre', 'B', 1, 'Barra livre', 2, '8-12', 0],
  ['cadeira-flexora', 'B', 2, 'Cadeira flexora', 2, '8-12', 56],
  ['puxada-frente', 'B', 3, 'Puxada de cima para baixo, braço na frente', 2, '8-12', 66],
  ['triceps-polia', 'B', 4, 'Tríceps polia', 2, '8-12', 40],
  ['remada-alta-peito-apoiado', 'B', 5, 'Remada alta peito apoiado', 2, '8-12', 35],
  ['panturrilha', 'B', 6, 'Panturrilha', 2, '8-12', 80],
  ['desenvolvimento-maquina', 'C', 1, 'Desenvolvimento máquina', 2, '8-12', 45],
  ['cadeira-extensora', 'C', 2, 'Cadeira extensora', 2, '8-12', 72.5],
  ['supino-maquina-fechada', 'C', 3, 'Máquina supino pegada fechada', 2, '8-12', 60],
  ['elevacao-lateral-halteres', 'C', 4, 'Elevação lateral com halteres', 2, '8-12', 10],
  ['agachamento-livre', 'C', 5, 'Agachamento livre', 1, '6-10', 70],
  ['rosca-maquina', 'C', 6, 'Rosca máquina', 2, '8-12', 15],
  ['cadeira-adutora', 'C', 7, 'Cadeira adutora', 2, '8-12', 70],
  ['barra-livre', 'D', 1, 'Barra livre', 2, '8-12', 0],
  ['mesa-flexora', 'D', 2, 'Mesa flexora', 2, '8-12', 50],
  ['remada-baixa-fechada', 'D', 3, 'Remada baixa sentado pegada fechada', 2, '8-12', 70],
  ['triceps-polia-unilateral', 'D', 4, 'Tríceps polia unilateral', 2, '8-12', 20],
  ['remada-alta-peito-apoiado', 'D', 5, 'Remada alta peito apoiado', 1, '8-12', 35],
  ['panturrilha', 'D', 6, 'Panturrilha', 2, '8-12', 80]
];

let seq = 0;
const uid = () => `mock-${Date.now().toString(36)}-${(seq++).toString(36)}`;

function nowSP() {
  const p = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23'
  }).formatToParts(new Date()).reduce((a, x) => ((a[x.type] = x.value), a), {});
  return { data: `${p.year}-${p.month}-${p.day}`, timestamp: `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:${p.second}` };
}

function seed() {
  const exercicios = EXERCICIOS.map(([id, treino, ordem, nome, series_padrao, reps_alvo]) =>
    ({ id, treino, ordem, nome, series_padrao, reps_alvo, ativo: true }));
  const base = {};
  EXERCICIOS.forEach(e => { base[e[0]] = e[6]; });

  let rnd = 42;
  const rand = () => ((rnd = (rnd * 16807) % 2147483647) / 2147483647);

  const registros = [];
  const hoje = todayISO();
  const treinos = ['A', 'B', 'C', 'D'];
  let t = 0;
  // Treina seg/qua/sex (às vezes sáb) nas últimas 10 semanas, até ontem.
  for (let d = addDays(hoje, -70); d < hoje; d = addDays(d, 1)) {
    const dow = new Date(d + 'T00:00:00Z').getUTCDay();
    if (![1, 3, 5, 6].includes(dow) || (dow === 6 && rand() < 0.6) || rand() < 0.1) continue;
    const treino = treinos[t++ % 4];
    EXERCICIOS.filter(e => e[1] === treino).forEach(([id, , , nome, series]) => {
      if (id === 'rosca-martelo') return; // fica sem evolução de propósito
      if (rand() < 0.35 && base[id] > 0) base[id] += base[id] >= 40 ? 2.5 : 1;
      const reps = Array.from({ length: series }, (_, i) => 8 + Math.floor(rand() * 4) - i).join(', ');
      registros.push({
        id: uid(), timestamp: `${d}T19:${String(10 + registros.length % 50).padStart(2, '0')}:00`, data: d, treino,
        exercicio_id: id, exercicio_nome: nome, carga_max_kg: base[id] || (rand() < 0.3 ? 5 : null), reps,
        obs: rand() < 0.08 ? 'falhou na última' : ''
      });
    });
  }
  // Rosca martelo: recorde antigo e depois só cargas menores.
  const antigos = registros.filter(r => r.treino === 'A').map(r => r.data);
  [...new Set(antigos)].forEach((d, i) => {
    registros.push({
      id: uid(), timestamp: `${d}T19:59:00`, data: d, treino: 'A', exercicio_id: 'rosca-martelo',
      exercicio_nome: 'Rosca martelo', carga_max_kg: i === 1 ? 18 : 16, reps: i === 1 ? '10, 9' : '9, 8', obs: ''
    });
  });
  registros.sort((a, b) => (a.timestamp < b.timestamp ? -1 : 1));
  return { exercicios, registros };
}

function load() {
  const raw = localStorage.getItem(DB_KEY);
  if (raw) return JSON.parse(raw);
  const db = seed();
  localStorage.setItem(DB_KEY, JSON.stringify(db));
  return db;
}

const persist = db => localStorage.setItem(DB_KEY, JSON.stringify(db));
const delay = () => new Promise(r => setTimeout(r, 250 + Math.random() * 350));

function normReps(v) {
  const s = String(v ?? '').trim();
  if (!s) return '';
  const parts = s.split(/[\s,;/.]+/).filter(Boolean);
  if (!parts.every(p => /^\d+$/.test(p))) throw new ApiError(`Reps inválidas: "${s}"`, 'api');
  return parts.map(Number).join(', ');
}

function normCarga(v) {
  if (v == null || String(v).trim() === '') return null;
  const n = Number(String(v).replace(',', '.'));
  if (isNaN(n) || n < 0) throw new ApiError(`Carga inválida: ${v}`, 'api');
  return n;
}

export function createMockApi(getToken) {
  const db = load();
  async function guard(fn) {
    await delay();
    if (!getToken() || getToken() === 'errado') throw new ApiError('Token inválido.', 'unauthorized');
    const out = fn();
    persist(db);
    return JSON.parse(JSON.stringify({ ok: true, ...out }));
  }
  const ativos = () => db.exercicios.filter(e => e.ativo);

  return {
    config: () => guard(() => {
      const treinos = {};
      ativos().forEach(({ id, treino, ordem, nome, series_padrao, reps_alvo }) =>
        (treinos[treino] ||= []).push({ id, ordem, nome, series_padrao, reps_alvo }));
      Object.values(treinos).forEach(l => l.sort((a, b) => a.ordem - b.ordem));
      const ult = db.registros.reduce((u, r) => (!u || r.timestamp > u.timestamp ? r : u), null);
      return { treinos, ordem_treinos: Object.keys(treinos).sort(), ultimo_treino: ult ? { treino: ult.treino, data: ult.data } : null };
    }),
    last: treino => guard(() => {
      const ids = treino ? new Set(ativos().filter(e => e.treino === treino).map(e => e.id)) : null;
      const last = {};
      db.registros.forEach(r => {
        if (ids && !ids.has(r.exercicio_id)) return;
        if (!last[r.exercicio_id] || r.timestamp >= last[r.exercicio_id].timestamp) last[r.exercicio_id] = r;
      });
      return { last };
    }),
    all: () => guard(() => ({ registros: db.registros })),
    save: (treino, itens) => guard(() => {
      if (!itens?.length) throw new ApiError('Nenhum exercício para salvar.', 'api');
      const { data, timestamp } = nowSP();
      const nomes = Object.fromEntries(db.exercicios.map(e => [e.id, e.nome]));
      itens.forEach(it => db.registros.push({
        id: uid(), timestamp, data, treino, exercicio_id: it.exercicio_id,
        exercicio_nome: nomes[it.exercicio_id] || it.exercicio_nome, carga_max_kg: normCarga(it.carga_max_kg),
        reps: normReps(it.reps), obs: String(it.obs || '').trim()
      }));
      return { salvos: itens.length, data, timestamp };
    }),
    update: (id, campos) => guard(() => {
      const r = db.registros.find(x => x.id === id);
      if (!r) throw new ApiError('Registro não encontrado (talvez já tenha sido apagado).', 'api');
      if ('carga_max_kg' in campos) r.carga_max_kg = normCarga(campos.carga_max_kg);
      if ('reps' in campos) r.reps = normReps(campos.reps);
      if ('obs' in campos) r.obs = String(campos.obs || '').trim();
      if ('treino' in campos) r.treino = String(campos.treino).toUpperCase();
      if ('data' in campos) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(campos.data)) throw new ApiError('Data inválida (use AAAA-MM-DD).', 'api');
        r.data = campos.data;
      }
      return { registro: r };
    }),
    remove: id => guard(() => {
      const i = db.registros.findIndex(x => x.id === id);
      if (i < 0) throw new ApiError('Registro não encontrado (talvez já tenha sido apagado).', 'api');
      db.registros.splice(i, 1);
      return { apagado: id };
    })
  };
}
