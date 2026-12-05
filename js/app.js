// Ponto de entrada: abas, token e carregamento inicial.
import { getToken, isConfigured, isMock, API_URL } from './api.js';
import { store, loadCache, refreshBase } from './store.js';
import { askToken, onToken, handleError } from './ui.js';
import { initTreino, renderTreino } from './treino.js';
import { initHistorico, renderHistorico } from './historico.js';
import { initAnalises, renderAnalises } from './analises.js';

const $ = id => document.getElementById(id);

const VIEWS = {
  treino: { titulo: 'Treino', render: () => renderTreino() },
  historico: { titulo: 'Histórico', render: () => renderHistorico() },
  analises: { titulo: 'Análises', render: () => renderAnalises() }
};
let configurado = false;

function mostrar() {
  const nome = location.hash.slice(1) in VIEWS ? location.hash.slice(1) : 'treino';
  for (const v of Object.keys(VIEWS)) $(`view-${v}`).hidden = v !== nome;
  document.querySelectorAll('.tabbar a').forEach(a => a.classList.toggle('active', a.dataset.view === nome));
  $('titulo').textContent = VIEWS[nome].titulo;
  window.scrollTo(0, 0);
  if (configurado && getToken()) VIEWS[nome].render();
}

async function carregarBase() {
  try {
    await refreshBase();
  } catch (err) {
    handleError(err, store.config ? 'Sem atualização (mostrando dados salvos).' : 'Falha ao carregar.');
  }
  renderTreino();
}

function start() {
  $('badge-mock').hidden = !isMock;
  initTreino();
  initHistorico();
  initAnalises();

  $('btn-config').addEventListener('click', () =>
    askToken(getToken() ? 'Para trocar o token, digite o novo valor.' : undefined));
  onToken(() => { carregarBase(); mostrar(); });
  window.addEventListener('hashchange', mostrar);

  if (!isConfigured()) {
    $('lista-exercicios').innerHTML = `<p class="empty">A URL da API não está configurada.<br>
      Edite <code>js/api.js</code> e cole a URL do Web App (termina em <code>/exec</code>).<br>
      Valor atual: <code>${API_URL.replace(/[<>&]/g, '')}</code><br><br>
      Para testar sem a planilha, abra com <a href="?mock=1">?mock=1</a>.</p>`;
    $('btn-salvar').hidden = true;
    location.hash = '';
    mostrar();
    return;
  }

  configurado = true;
  loadCache();
  mostrar();
  if (!getToken()) askToken();
  else carregarBase();
}

start();
