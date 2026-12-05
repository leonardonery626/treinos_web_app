// Ponto de entrada: abas, token e carregamento inicial.
import { getToken, isConfigured, isMock, API_URL } from './api.js';
import { store, loadCache, refreshBase } from './store.js';
import { askToken, onToken, handleError } from './ui.js';
import { initTreino, renderTreino } from './treino.js';

const $ = id => document.getElementById(id);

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

  $('btn-config').addEventListener('click', () =>
    askToken(getToken() ? 'Para trocar o token, digite o novo valor.' : undefined));
  onToken(carregarBase);

  if (!isConfigured()) {
    $('lista-exercicios').innerHTML = `<p class="empty">A URL da API não está configurada.<br>
      Edite <code>js/api.js</code> e cole a URL do Web App (termina em <code>/exec</code>).<br>
      Valor atual: <code>${API_URL.replace(/[<>&]/g, '')}</code><br><br>
      Para testar sem a planilha, abra com <a href="?mock=1">?mock=1</a>.</p>`;
    $('btn-salvar').hidden = true;
    return;
  }

  loadCache();
  renderTreino();
  if (!getToken()) askToken();
  else carregarBase();
}

start();
