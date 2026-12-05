// Aba Análises: gráficos e tabelas calculados no navegador a partir de action=all.
import { getRegistros } from './store.js';
import { handleError } from './ui.js';
import { todayISO, fmtDate, fmtDay, fmtNum, escapeHtml } from './util.js';
import * as S from './stats.js';

const $ = id => document.getElementById(id);
const CHART_URL = 'https://cdn.jsdelivr.net/npm/chart.js@4.4.1/dist/chart.umd.min.js';
const X_KEY = 'treinos.semEvolucao.semanas';
const EX_KEY = 'treinos.analises.exercicio';
const N_SEMANAS = 12;
const CORES_TREINO = ['#60a5fa', '#f472b6', '#facc15', '#4ade80', '#c084fc', '#fb923c'];

let regs = [];
const charts = {};
let chartPromise;

function loadChart() {
  chartPromise ||= new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = CHART_URL;
    s.onload = () => {
      const C = window.Chart;
      C.defaults.color = '#9aa3b5';
      C.defaults.borderColor = 'rgba(255,255,255,.08)';
      C.defaults.font.family = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
      C.defaults.maintainAspectRatio = false;
      C.defaults.plugins.legend.labels.usePointStyle = true;
      C.defaults.plugins.legend.labels.boxHeight = 8;
      resolve(C);
    };
    s.onerror = () => { chartPromise = null; reject(new Error('Não foi possível carregar a biblioteca de gráficos (sem internet?).')); };
    document.head.append(s);
  });
  return chartPromise;
}

function desenharGrafico(nome, config) {
  charts[nome]?.destroy();
  charts[nome] = new window.Chart($(`ch-${nome}`), config);
}

export function initAnalises() {
  $('btn-an-atualizar').addEventListener('click', () => renderAnalises(true));
  $('sel-ex').addEventListener('change', () => {
    localStorage.setItem(EX_KEY, $('sel-ex').value);
    graficoEvolucao();
  });
  const x = $('x-semanas');
  x.value = localStorage.getItem(X_KEY) || 4;
  x.addEventListener('input', () => {
    if (Number(x.value) >= 1) { localStorage.setItem(X_KEY, x.value); listaSemEvolucao(); }
  });
}

export async function renderAnalises(force = false) {
  const conteudo = $('an-conteudo');
  const vazio = $('an-vazio');
  try {
    if (force || !regs.length) { vazio.hidden = false; vazio.textContent = 'Carregando…'; }
    const [registros] = await Promise.all([getRegistros(force), loadChart()]);
    regs = S.enrich(registros);
  } catch (err) {
    handleError(err, 'Falha ao carregar as análises.');
    vazio.hidden = false;
    vazio.textContent = 'Não foi possível carregar. Toque em Atualizar para tentar de novo.';
    return;
  }
  if (!regs.length) {
    conteudo.hidden = true;
    vazio.hidden = false;
    vazio.textContent = 'Ainda não há registros. Salve seu primeiro treino na aba Treino.';
    return;
  }
  vazio.hidden = true;
  conteudo.hidden = false;

  const hoje = todayISO();
  const semanas = S.ultimasSemanas(hoje, N_SEMANAS);
  resumo(semanas, hoje);
  seletorExercicio();
  graficoEvolucao();
  graficoVolume(semanas);
  graficoFrequencia(semanas, hoje);
  tabelaComparativo(hoje);
  listaSemEvolucao();
  tabelaRecordes();
}

function resumo(semanas, hoje) {
  const f = S.frequencia(regs, semanas, hoje);
  $('an-resumo').innerHTML = [
    [f.estaSemana, 'treinos nesta semana'],
    [f.sequencia, f.sequencia === 1 ? 'semana seguida' : 'semanas seguidas'],
    [f.totalSessoes, 'treinos no total']
  ].map(([v, l]) => `<div class="stat"><span class="v">${v}</span><span class="l">${l}</span></div>`).join('');
}

function seletorExercicio() {
  const sel = $('sel-ex');
  const salvo = sel.value || localStorage.getItem(EX_KEY);
  const lista = S.exercicios(regs);
  sel.innerHTML = lista.map(e => `<option value="${escapeHtml(e.id)}">${escapeHtml(e.nome)}</option>`).join('');
  if (lista.some(e => e.id === salvo)) sel.value = salvo;
}

function graficoEvolucao() {
  const serie = S.serieExercicio(regs, $('sel-ex').value);
  const temReps = serie.some(p => p.e1rm != null && p.carga != null && p.e1rm !== p.carga);
  $('ev-nota').textContent = serie.length
    ? `${serie.length} treino${serie.length > 1 ? 's' : ''} registrado${serie.length > 1 ? 's' : ''}` + (serie.every(p => p.carga == null) ? ' · só peso corporal (sem carga para o gráfico)' : '')
    : '';
  desenharGrafico('evolucao', {
    type: 'line',
    data: {
      labels: serie.map(p => fmtDay(p.data)),
      datasets: [
        { label: 'Carga máx. (kg)', data: serie.map(p => p.carga), borderColor: '#60a5fa', backgroundColor: '#60a5fa', tension: .25, spanGaps: true },
        ...(temReps ? [{ label: '1RM estimado (kg)', data: serie.map(p => p.e1rm && +p.e1rm.toFixed(1)), borderColor: '#f59e0b', backgroundColor: '#f59e0b', borderDash: [6, 4], tension: .25, spanGaps: true }] : [])
      ]
    },
    options: {
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: { position: 'bottom' },
        tooltip: { callbacks: { title: it => fmtDate(serie[it[0].dataIndex].data), label: c => `${c.dataset.label}: ${fmtNum(c.parsed.y, 1)}` } }
      },
      scales: { y: { beginAtZero: false } }
    }
  });
}

function graficoVolume(semanas) {
  const { porTreino, total } = S.volumeSemanal(regs, semanas);
  desenharGrafico('volume', {
    type: 'bar',
    data: {
      labels: semanas.map(fmtDay),
      datasets: Object.keys(porTreino).map((t, i) => ({
        label: `Treino ${t}`, data: porTreino[t], backgroundColor: CORES_TREINO[i % CORES_TREINO.length], borderRadius: 3
      }))
    },
    options: {
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: { position: 'bottom' },
        tooltip: {
          filter: c => c.parsed.y > 0,
          callbacks: {
            title: it => `Semana de ${fmtDay(semanas[it[0].dataIndex])}`,
            label: c => `${c.dataset.label}: ${fmtNum(c.parsed.y, 0)} kg`,
            footer: it => `Total: ${fmtNum(total[it[0].dataIndex], 0)} kg`
          }
        }
      },
      scales: { x: { stacked: true }, y: { stacked: true, ticks: { callback: v => fmtNum(v / 1000, 1) + ' t' } } }
    }
  });
}

function graficoFrequencia(semanas, hoje) {
  const f = S.frequencia(regs, semanas, hoje);
  desenharGrafico('freq', {
    type: 'bar',
    data: { labels: semanas.map(fmtDay), datasets: [{ label: 'Treinos', data: f.porSemana, backgroundColor: '#4ade80', borderRadius: 3 }] },
    options: {
      plugins: { legend: { display: false }, tooltip: { callbacks: { title: it => `Semana de ${fmtDay(semanas[it[0].dataIndex])}` } } },
      scales: { y: { beginAtZero: true, ticks: { stepSize: 1, precision: 0 } } }
    }
  });
}

function variacao(p) {
  if (p == null) return '<span class="muted">—</span>';
  const cls = p > 0.5 ? 'up' : p < -0.5 ? 'down' : 'muted';
  return `<span class="${cls}">${p > 0 ? '+' : ''}${fmtNum(p, 1)}%</span>`;
}

function tabelaComparativo(hoje) {
  const linhas = S.comparativo(regs, hoje);
  $('tb-comparativo').innerHTML = linhas.length ? `
    <table>
      <thead><tr><th>Exercício</th><th>Carga média</th><th>Reps médias</th></tr></thead>
      <tbody>${linhas.map(l => `
        <tr>
          <td>${escapeHtml(l.nome)}</td>
          <td>${l.cargaAtual == null ? '—' : fmtNum(l.cargaAtual, 1)}<br>${variacao(l.cargaPct)}</td>
          <td>${l.repsAtual == null ? '—' : fmtNum(l.repsAtual, 1)}<br>${variacao(l.repsPct)}</td>
        </tr>`).join('')}
      </tbody>
    </table>` : '<p class="hint">Sem registros nas últimas 8 semanas.</p>';
}

function listaSemEvolucao() {
  const x = Math.max(1, Number($('x-semanas').value) || 4);
  const lista = S.semEvolucao(regs, todayISO(), x);
  $('ul-sem-evolucao').innerHTML = lista.length
    ? lista.map(o => `<li><b>${escapeHtml(o.nome)}</b><span>recorde em ${fmtDate(o.dataPR)} · há ${Math.floor(o.diasSemPR / 7)} semanas</span></li>`).join('')
    : `<li class="ok">Nenhum exercício está há mais de ${x} semanas sem bater recorde. 💪</li>`;
}

function tabelaRecordes() {
  const linhas = S.recordes(regs);
  $('tb-recordes').innerHTML = `
    <table>
      <thead><tr><th>Exercício</th><th>Maior carga</th><th>Melhor 1RM est.</th></tr></thead>
      <tbody>${linhas.map(l => `
        <tr>
          <td>${escapeHtml(l.nome)}</td>
          <td>${l.carga == null ? '—' : `${fmtNum(l.carga, 2)} kg${l.reps ? ` × ${escapeHtml(l.reps)}` : ''}<br><small>${fmtDate(l.dataCarga)}</small>`}</td>
          <td>${l.e1rm == null ? '—' : `${fmtNum(l.e1rm, 1)} kg<br><small>${fmtDate(l.dataE1rm)}</small>`}</td>
        </tr>`).join('')}
      </tbody>
    </table>`;
}
