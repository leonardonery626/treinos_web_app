// Aba Histórico: sessões recentes, com edição e exclusão de registros.
import { api } from './api.js';
import { store, getRegistros, refreshBase } from './store.js';
import { toast, handleError } from './ui.js';
import { renderTreino } from './treino.js';
import { fmtWeekday, fmtSet, parseCarga, parseReps, escapeHtml } from './util.js';

const $ = id => document.getElementById(id);
const POR_PAGINA = 15;
let limite = POR_PAGINA;
let editando = null;

export function initHistorico() {
  $('btn-hist-atualizar').addEventListener('click', () => renderHistorico(true));
  $('hist-lista').addEventListener('click', e => {
    if (e.target.closest('.mais')) { limite += POR_PAGINA; desenhar(store.registros); return; }
    const b = e.target.closest('.reg');
    if (b) abrirEdicao(b.dataset.id);
  });
  $('edit-salvar').addEventListener('click', salvarEdicao);
  $('edit-apagar').addEventListener('click', apagar);
}

export async function renderHistorico(force = false) {
  const el = $('hist-lista');
  if (!store.registros || force) el.innerHTML = '<p class="empty">Carregando…</p>';
  try {
    desenhar(await getRegistros(force));
  } catch (err) {
    handleError(err, 'Falha ao carregar o histórico.');
    el.innerHTML = '<p class="empty">Não foi possível carregar. Toque em Atualizar para tentar de novo.</p>';
  }
}

/** Agrupa por sessão (data + treino), mais recente primeiro. */
function sessoes(registros) {
  const map = new Map();
  registros.forEach(r => {
    const k = `${r.data}|${r.treino}`;
    if (!map.has(k)) map.set(k, { data: r.data, treino: r.treino, ts: r.timestamp, regs: [] });
    const s = map.get(k);
    s.regs.push(r);
    if (r.timestamp > s.ts) s.ts = r.timestamp;
  });
  return [...map.values()].sort((a, b) => (a.data === b.data ? (a.ts < b.ts ? 1 : -1) : a.data < b.data ? 1 : -1));
}

function desenhar(registros) {
  const el = $('hist-lista');
  if (!registros.length) {
    el.innerHTML = '<p class="empty">Nenhum registro ainda. Salve um treino na aba Treino.</p>';
    return;
  }
  const todas = sessoes(registros);
  el.innerHTML = todas.slice(0, limite).map(s => `
    <section class="sessao">
      <h3><span>${escapeHtml(fmtWeekday(s.data))}</span><b>Treino ${escapeHtml(s.treino)}</b></h3>
      <ul>${s.regs.map(r => `
        <li><button type="button" class="reg" data-id="${escapeHtml(r.id)}">
          <span class="nome">${escapeHtml(r.exercicio_nome)}${r.obs ? `<small>“${escapeHtml(r.obs)}”</small>` : ''}</span>
          <span class="valor">${escapeHtml(fmtSet(r.carga_max_kg, r.reps))}</span>
        </button></li>`).join('')}
      </ul>
    </section>`).join('')
    + (todas.length > limite ? '<button type="button" class="btn-secondary mais">Mostrar mais</button>' : '');
}

function abrirEdicao(id) {
  const r = store.registros.find(x => x.id === id);
  if (!r) return;
  editando = r;
  const f = $('form-edit');
  $('edit-titulo').textContent = r.exercicio_nome;
  const treinos = new Set([...(store.config?.ordem_treinos || []), r.treino]);
  f.treino.innerHTML = [...treinos].sort().map(t => `<option ${t === r.treino ? 'selected' : ''}>${escapeHtml(t)}</option>`).join('');
  f.data.value = r.data;
  f.carga.value = r.carga_max_kg == null ? '' : String(r.carga_max_kg).replace('.', ',');
  f.reps.value = r.reps;
  f.obs.value = r.obs;
  f.querySelectorAll('.field').forEach(x => x.classList.remove('invalid'));
  $('dlg-edit').showModal();
}

async function comBotao(btn, texto, fn) {
  const orig = btn.textContent;
  btn.disabled = true;
  btn.textContent = texto;
  try { await fn(); } finally { btn.disabled = false; btn.textContent = orig; }
}

async function salvarEdicao() {
  const f = $('form-edit');
  const carga = parseCarga(f.carga.value);
  const reps = parseReps(f.reps.value);
  let ok = true;
  if (Number.isNaN(carga)) { f.carga.closest('.field').classList.add('invalid'); ok = false; }
  if (reps === null) { f.reps.closest('.field').classList.add('invalid'); ok = false; }
  if (!f.data.value) { f.data.closest('.field').classList.add('invalid'); ok = false; }
  if (!ok) return toast('Corrija os campos em vermelho.', 'error');

  await comBotao($('edit-salvar'), 'Salvando…', async () => {
    try {
      const { registro } = await api.update(editando.id, {
        data: f.data.value, treino: f.treino.value, carga_max_kg: carga, reps: reps.join(', '), obs: f.obs.value.trim()
      });
      Object.assign(editando, registro);
      $('dlg-edit').close();
      toast('✓ Registro atualizado.', 'success');
      desenhar(store.registros);
      refreshBase().then(renderTreino).catch(() => {});
    } catch (err) {
      handleError(err, 'Não foi possível salvar a correção.');
    }
  });
}

async function apagar() {
  const r = editando;
  if (!confirm(`Apagar "${r.exercicio_nome}" de ${fmtWeekday(r.data)}? Não dá para desfazer.`)) return;
  await comBotao($('edit-apagar'), 'Apagando…', async () => {
    try {
      await api.remove(r.id);
      store.registros = store.registros.filter(x => x.id !== r.id);
      $('dlg-edit').close();
      toast('Registro apagado.', 'success');
      desenhar(store.registros);
      refreshBase().then(renderTreino).catch(() => {});
    } catch (err) {
      handleError(err, 'Não foi possível apagar.');
    }
  });
}
