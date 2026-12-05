// Avisos (toast), diálogo do token e tratamento central de erros.
import { getToken, setToken, clearToken } from './api.js';

const $ = id => document.getElementById(id);

let toastTimer;
export function toast(msg, type = 'info', ms = 3500) {
  const el = $('toast');
  el.textContent = msg;
  el.className = `toast ${type}`;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, ms);
}

const tokenListeners = [];
/** Chamado sempre que um token novo é salvo (para recarregar os dados). */
export function onToken(fn) { tokenListeners.push(fn); }

let dialogOpen = false;
/** Abre o diálogo do token. Sem token salvo, não deixa cancelar. */
export function askToken(message = 'Digite o token configurado nas Propriedades do script.') {
  if (dialogOpen) return;
  dialogOpen = true;
  const dlg = $('dlg-token');
  $('token-msg').textContent = message;
  $('token-input').value = '';
  $('token-cancel').hidden = !getToken();
  dlg.onkeydown = e => { if (e.key === 'Escape' && !getToken()) e.preventDefault(); };
  dlg.oncancel = e => { if (!getToken()) e.preventDefault(); };
  dlg.showModal();
  dlg.addEventListener('close', () => {
    dialogOpen = false;
    const valor = $('token-input').value.trim();
    if (dlg.returnValue === 'ok' && valor) {
      setToken(valor);
      tokenListeners.forEach(fn => fn());
    } else if (!getToken()) {
      askToken(message);
    }
  }, { once: true });
}

/** Mostra o erro. Token inválido apaga o token salvo e pede outro. */
export function handleError(err, contexto) {
  console.error(err);
  if (err && err.code === 'unauthorized') {
    clearToken();
    toast('Token inválido. Digite novamente.', 'error');
    askToken('O token salvo foi recusado pela API. Digite o token correto.');
    return;
  }
  const msg = err && err.message ? err.message : String(err);
  toast(contexto ? `${contexto} ${msg}` : msg, 'error', 7000);
}
