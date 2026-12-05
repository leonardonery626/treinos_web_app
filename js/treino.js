// Aba Treino: escolher o treino, lançar carga/reps/obs de cada exercício e salvar.
import { api } from './api.js';
import { store, refreshBase, invalidateRegistros } from './store.js';
import { toast, handleError } from './ui.js';
import { todayISO, fmtDate, fmtDay, fmtNum, fmtSet, parseCarga, parseReps, escapeHtml } from './util.js';

const DRAFTS_KEY = 'treinos.drafts';
const $ = id => document.getElementById(id);

let treinoAtual = null;
let salvando = false;
// Rascunhos por treino: { A: { atualizado, itens: { [exercicio_id]: {carga, reps, obs, pulado} } } }
let drafts = loadDrafts();

function loadDrafts() {
  try { return JSON.parse(localStorage.getItem(DRAFTS_KEY) || '{}'); } catch { return {}; }
}
function persistDrafts() { localStorage.setItem(DRAFTS_KEY, JSON.stringify(drafts)); }
const temRascunho = t => !!(drafts[t] && Object.keys(drafts[t].itens || {}).length);

export function sugerido() {
  const { ordem_treinos: ordem = [], ultimo_treino: ult } = store.config || {};
  if (!ordem.length) return null;
  if (!ult) return ordem[0];
  return ordem[(ordem.indexOf(ult.treino) + 1) % ordem.length];
}

export function initTreino() {
  $('seg-treino').addEventListener('click', e => {
    const b = e.target.closest('button[data-treino]');
    if (!b) return;
    treinoAtual = b.dataset.treino;
    renderTreino();
  });

  const lista = $('lista-exercicios');
  lista.addEventListener('input', e => {
    const card = e.target.closest('.ex-card');
    if (!card) return;
    e.target.closest('.field')?.classList.remove('invalid');
    guardarCard(card);
  });
  lista.addEventListener('click', e => {
    const b = e.target.closest('.btn-skip');
    if (!b) return;
    const card = b.closest('.ex-card');
    const pulado = card.classList.toggle('pulado');
    b.textContent = pulado ? 'Pulado' : 'Pular';
    b.setAttribute('aria-pressed', String(pulado));
    guardarCard(card);
  });

  $('btn-descartar').addEventListener('click', () => {
    if (!confirm(`Descartar o rascunho do treino ${treinoAtual}? Os campos voltam aos valores da última vez.`)) return;
    delete drafts[treinoAtual];
    persistDrafts();
    renderTreino();
  });

  $('btn-salvar').addEventListener('click', salvar);
}

function guardarCard(card) {
  const d = (drafts[treinoAtual] ||= { itens: {} });
  d.itens[card.dataset.id] = {
    carga: card.querySelector('[name=carga]').value,
    reps: card.querySelector('[name=reps]').value,
    obs: card.querySelector('[name=obs]').value,
    pulado: card.classList.contains('pulado')
  };
  d.atualizado = new Date().toISOString();
  persistDrafts();
  renderBanner();
}

export function renderTreino() {
  const hoje = todayISO();
  $('hoje').textContent = new Date(hoje + 'T12:00:00Z')
    .toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long', timeZone: 'UTC' });

  if (!store.config) {
    $('seg-treino').innerHTML = '';
    $('lista-exercicios').innerHTML = '<p class="empty">Carregando exercícios…</p>';
    $('btn-salvar').hidden = true;
    return;
  }
  const ordem = store.config.ordem_treinos;
  if (!ordem.length) {
    $('lista-exercicios').innerHTML = '<p class="empty">Nenhum exercício ativo na aba Exercicios da planilha.</p>';
    $('btn-salvar').hidden = true;
    return;
  }
  if (!treinoAtual || !ordem.includes(treinoAtual)) {
    // Treino com rascunho em andamento tem prioridade sobre a sugestão.
    treinoAtual = ordem.find(temRascunho) || sugerido();
  }
  $('btn-salvar').hidden = false;
  renderSeg();
  renderLista();
  renderBanner();
}

function renderSeg() {
  const sug = sugerido();
  $('seg-treino').innerHTML = store.config.ordem_treinos.map(t =>
    `<button type="button" data-treino="${escapeHtml(t)}" aria-pressed="${t === treinoAtual}"
      class="${t === sug ? 'sugerido' : ''}">${escapeHtml(t)}</button>`).join('');

  const ult = store.config.ultimo_treino;
  $('sugestao').textContent = ult
    ? `Sugerido: ${sug} · último foi o ${ult.treino} em ${fmtDate(ult.data)}`
    : `Sugerido: ${sug} (nenhum treino registrado ainda)`;
}

function renderLista() {
  const exs = store.config.treinos[treinoAtual] || [];
  const itensDraft = drafts[treinoAtual]?.itens || {};
  $('lista-exercicios').innerHTML = exs.map(ex => {
    const last = store.last[ex.id];
    const d = itensDraft[ex.id];
    const carga = d ? d.carga : (last && last.carga_max_kg != null ? fmtNum(last.carga_max_kg, 2) : '');
    const reps = d ? d.reps : (last?.reps || '');
    const obs = d ? d.obs : '';
    const pulado = !!d?.pulado;
    const ultima = last
      ? `Última vez (${fmtDay(last.data)}): <b>${escapeHtml(fmtSet(last.carga_max_kg, last.reps))}</b>
         ${last.obs ? `<div class="ultima-obs">“${escapeHtml(last.obs)}”</div>` : ''}`
      : 'Primeira vez — sem registro anterior';
    return `
      <article class="ex-card${pulado ? ' pulado' : ''}" data-id="${escapeHtml(ex.id)}" data-nome="${escapeHtml(ex.nome)}">
        <div class="ex-head">
          <div style="flex:1">
            <h3>${escapeHtml(ex.nome)}</h3>
            <div class="ex-alvo">${ex.series_padrao} × ${escapeHtml(ex.reps_alvo)}</div>
          </div>
          <button type="button" class="btn-skip" aria-pressed="${pulado}">${pulado ? 'Pulado' : 'Pular'}</button>
        </div>
        <div class="ultima">${ultima}</div>
        <div class="fields">
          <label class="field">Carga máx. (kg)
            <input name="carga" inputmode="decimal" autocomplete="off" enterkeyhint="next"
              placeholder="0" value="${escapeHtml(carga)}">
          </label>
          <label class="field">Reps das séries
            <input name="reps" inputmode="decimal" autocomplete="off" enterkeyhint="next"
              placeholder="ex.: 10, 8" value="${escapeHtml(reps)}">
          </label>
        </div>
        <label class="field obs">Obs
          <input name="obs" type="text" autocomplete="off" enterkeyhint="done"
            placeholder="opcional" value="${escapeHtml(obs)}">
        </label>
      </article>`;
  }).join('') || '<p class="empty">Nenhum exercício ativo neste treino.</p>';
}

function renderBanner() {
  const d = drafts[treinoAtual];
  const on = temRascunho(treinoAtual);
  $('draft-banner').hidden = !on;
  if (on) {
    const hora = d.atualizado ? new Date(d.atualizado).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '';
    $('draft-text').textContent = `Rascunho guardado no aparelho${hora ? ` (${hora})` : ''}`;
  }
}

async function salvar() {
  if (salvando) return;
  const itens = [];
  let erros = 0;

  document.querySelectorAll('#lista-exercicios .ex-card').forEach(card => {
    if (card.classList.contains('pulado')) return;
    const inCarga = card.querySelector('[name=carga]');
    const inReps = card.querySelector('[name=reps]');
    const obs = card.querySelector('[name=obs]').value.trim();
    if (!inCarga.value.trim() && !inReps.value.trim()) return; // vazio = não feito

    const carga = parseCarga(inCarga.value);
    const reps = parseReps(inReps.value);
    if (Number.isNaN(carga)) { inCarga.closest('.field').classList.add('invalid'); erros++; }
    if (reps === null) { inReps.closest('.field').classList.add('invalid'); erros++; }
    itens.push({
      exercicio_id: card.dataset.id,
      exercicio_nome: card.dataset.nome,
      carga_max_kg: carga,
      reps: reps ? reps.join(', ') : '',
      obs
    });
  });

  if (erros) {
    toast('Corrija os campos em vermelho. Reps: números separados por vírgula (ex.: 10, 8).', 'error', 6000);
    document.querySelector('.field.invalid input')?.focus();
    return;
  }
  if (!itens.length) {
    toast('Nada para salvar: preencha pelo menos um exercício.', 'error');
    return;
  }

  const btn = $('btn-salvar');
  salvando = true;
  btn.disabled = true;
  btn.textContent = 'Salvando…';
  const treino = treinoAtual;
  try {
    const r = await api.save(treino, itens);
    delete drafts[treino];
    persistDrafts();
    invalidateRegistros();
    toast(`✓ Treino ${treino} salvo: ${r.salvos} exercício${r.salvos > 1 ? 's' : ''}.`, 'success', 5000);
    try { await refreshBase(); } catch { /* o salvamento já deu certo */ }
    renderTreino();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  } catch (err) {
    handleError(err, 'Não foi possível salvar — o rascunho continua guardado.');
  } finally {
    salvando = false;
    btn.disabled = false;
    btn.textContent = 'Salvar treino';
  }
}
