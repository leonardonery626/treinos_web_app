// Cálculos das análises — funções puras sobre a lista de registros.
import { parseReps, epley, volume, weekStart, addDays, diffDays } from './util.js';

/** Acrescenta campos derivados a cada registro. */
export function enrich(registros) {
  return registros.map(r => {
    const reps = parseReps(r.reps) || [];
    const carga = r.carga_max_kg == null ? null : Number(r.carga_max_kg);
    return { ...r, carga, repsArr: reps, e1rm: epley(carga, reps), vol: volume(carga, reps), semana: weekStart(r.data) };
  });
}

/** As últimas n semanas (segundas-feiras), da mais antiga até a atual. */
export function ultimasSemanas(hoje, n) {
  const atual = weekStart(hoje);
  return Array.from({ length: n }, (_, i) => addDays(atual, -7 * (n - 1 - i)));
}

/** Lista de exercícios presentes nos registros: [{id, nome}] pelo nome mais recente. */
export function exercicios(regs) {
  const m = new Map();
  [...regs].sort((a, b) => (a.timestamp < b.timestamp ? -1 : 1)).forEach(r => m.set(r.exercicio_id, r.exercicio_nome));
  return [...m].map(([id, nome]) => ({ id, nome })).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
}

/** Evolução de um exercício: melhor carga e melhor 1RM por dia. */
export function serieExercicio(regs, exId) {
  const porDia = new Map();
  regs.filter(r => r.exercicio_id === exId).forEach(r => {
    const d = porDia.get(r.data) || { data: r.data, carga: null, e1rm: null };
    if (r.carga != null && (d.carga == null || r.carga > d.carga)) d.carga = r.carga;
    if (r.e1rm != null && (d.e1rm == null || r.e1rm > d.e1rm)) d.e1rm = r.e1rm;
    porDia.set(r.data, d);
  });
  return [...porDia.values()].sort((a, b) => (a.data < b.data ? -1 : 1));
}

/** Volume (Σ carga × reps) por semana, total e por treino. */
export function volumeSemanal(regs, semanas) {
  const idx = new Map(semanas.map((s, i) => [s, i]));
  const treinos = [...new Set(regs.map(r => r.treino))].sort();
  const porTreino = Object.fromEntries(treinos.map(t => [t, semanas.map(() => 0)]));
  const total = semanas.map(() => 0);
  regs.forEach(r => {
    const i = idx.get(r.semana);
    if (i == null) return;
    porTreino[r.treino][i] += r.vol;
    total[i] += r.vol;
  });
  return { porTreino, total };
}

/** Sessões = pares únicos (data, treino). */
export function sessoes(regs) {
  const m = new Map();
  regs.forEach(r => m.set(`${r.data}|${r.treino}`, { data: r.data, treino: r.treino, semana: r.semana }));
  return [...m.values()];
}

/** Treinos por semana e sequência de semanas seguidas com pelo menos um treino. */
export function frequencia(regs, semanas, hoje) {
  const ses = sessoes(regs);
  const cont = new Map();
  ses.forEach(s => cont.set(s.semana, (cont.get(s.semana) || 0) + 1));
  const porSemana = semanas.map(s => cont.get(s) || 0);

  // A semana atual sem treino ainda não quebra a sequência.
  let w = weekStart(hoje);
  if (!cont.get(w)) w = addDays(w, -7);
  let sequencia = 0;
  while (cont.get(w)) { sequencia++; w = addDays(w, -7); }

  return { porSemana, estaSemana: cont.get(weekStart(hoje)) || 0, sequencia, totalSessoes: ses.length };
}

/** Recordes por exercício: maior carga e maior 1RM, com a data em que foram atingidos pela primeira vez. */
export function recordes(regs) {
  const m = new Map();
  [...regs].sort((a, b) => (a.data < b.data ? -1 : a.data > b.data ? 1 : 0)).forEach(r => {
    const o = m.get(r.exercicio_id) || { id: r.exercicio_id, nome: r.exercicio_nome, carga: null, dataCarga: null, e1rm: null, dataE1rm: null, reps: '', ultimaData: null };
    o.nome = r.exercicio_nome;
    if (r.carga != null && (o.carga == null || r.carga > o.carga)) { o.carga = r.carga; o.dataCarga = r.data; o.reps = r.reps; }
    if (r.e1rm != null && (o.e1rm == null || r.e1rm > o.e1rm + 1e-9)) { o.e1rm = r.e1rm; o.dataE1rm = r.data; }
    o.ultimaData = r.data;
    m.set(r.exercicio_id, o);
  });
  return [...m.values()].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
}

const media = xs => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
const pct = (antes, depois) => (antes == null || depois == null || antes === 0 ? null : ((depois - antes) / antes) * 100);

/**
 * Média de carga e de reps (por série) por exercício: últimas 4 semanas (28 dias até hoje)
 * comparadas às 4 anteriores.
 */
export function comparativo(regs, hoje, dias = 28) {
  const iniAtual = addDays(hoje, -(dias - 1));
  const iniAnt = addDays(iniAtual, -dias);
  const m = new Map();
  regs.forEach(r => {
    if (r.data < iniAnt || r.data > hoje) return;
    const o = m.get(r.exercicio_id) || { id: r.exercicio_id, nome: r.exercicio_nome, ant: { c: [], r: [] }, atu: { c: [], r: [] } };
    const p = r.data >= iniAtual ? o.atu : o.ant;
    if (r.carga != null) p.c.push(r.carga);
    p.r.push(...r.repsArr);
    m.set(r.exercicio_id, o);
  });
  return [...m.values()].map(o => {
    const cAnt = media(o.ant.c), cAtu = media(o.atu.c), rAnt = media(o.ant.r), rAtu = media(o.atu.r);
    return { id: o.id, nome: o.nome, cargaAnt: cAnt, cargaAtual: cAtu, cargaPct: pct(cAnt, cAtu), repsAnt: rAnt, repsAtual: rAtu, repsPct: pct(rAnt, rAtu) };
  }).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
}

/**
 * Exercícios ainda praticados (feitos nas últimas X semanas) cujo melhor 1RM estimado
 * (ou carga, quando não há reps) não melhora há mais de X semanas.
 */
export function semEvolucao(regs, hoje, xSemanas) {
  const limite = xSemanas * 7;
  return recordes(regs)
    .map(o => {
      const dataPR = o.dataE1rm || o.dataCarga;
      return { ...o, dataPR, diasSemPR: dataPR ? diffDays(dataPR, hoje) : null, diasDesdeUltimo: diffDays(o.ultimaData, hoje) };
    })
    .filter(o => o.dataPR && o.diasSemPR > limite && o.diasDesdeUltimo <= limite)
    .sort((a, b) => b.diasSemPR - a.diasSemPR);
}
