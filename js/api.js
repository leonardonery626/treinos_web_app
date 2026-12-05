// Chamadas à API do Google Apps Script.
//
// Cole aqui a URL do Web App publicado (termina em /exec). Ela não é segredo:
// o acesso é protegido pelo token, que fica só no seu aparelho (localStorage).
export const API_URL = 'https://script.google.com/macros/s/AKfycbzUKceRJ2j19yRpCAJ1WdaQWwAvrJYCrTvaIZYIpzkq-DY2N4D3jPANtvBjwO8DUxYP/exec';

const TOKEN_KEY = 'treinos.token';

// ?mock=1 na URL usa uma API simulada no próprio navegador (para testar sem a planilha).
export const isMock = new URLSearchParams(location.search).has('mock');

export class ApiError extends Error {
  constructor(message, code) {
    super(message);
    this.code = code; // 'unauthorized' | 'network' | 'http' | 'parse' | 'api'
  }
}

export const getToken = () => localStorage.getItem(TOKEN_KEY) || '';
export const setToken = t => localStorage.setItem(TOKEN_KEY, String(t).trim());
export const clearToken = () => localStorage.removeItem(TOKEN_KEY);

export function isConfigured() {
  return isMock || /^https:\/\/script\.google\.com\/.+\/exec$/.test(API_URL);
}

async function request(doFetch) {
  let res;
  try {
    res = await doFetch();
  } catch {
    throw new ApiError('Sem conexão com a API. Verifique a internet.', 'network');
  }
  if (!res.ok) throw new ApiError(`A API respondeu HTTP ${res.status}.`, 'http');
  let data;
  try {
    data = await res.json();
  } catch {
    throw new ApiError('Resposta inválida da API. Confira a URL e a implantação do Apps Script.', 'parse');
  }
  if (!data.ok) {
    if (data.error === 'unauthorized') throw new ApiError('Token inválido.', 'unauthorized');
    throw new ApiError(data.error || 'Erro desconhecido na API.', 'api');
  }
  return data;
}

function get(action, params = {}) {
  const url = new URL(API_URL);
  url.searchParams.set('action', action);
  url.searchParams.set('token', getToken());
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  return request(() => fetch(url, { redirect: 'follow' }));
}

// text/plain evita o preflight (OPTIONS), que o Apps Script não responde.
function post(action, payload) {
  return request(() => fetch(API_URL, {
    method: 'POST',
    redirect: 'follow',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ ...payload, action, token: getToken() })
  }));
}

const remote = {
  config: () => get('config'),
  last: treino => get('last', treino ? { treino } : {}),
  all: () => get('all'),
  save: (treino, itens) => post('save', { treino, itens }),
  update: (id, campos) => post('update', { id, ...campos }),
  remove: id => post('delete', { id })
};

const mockImpl = isMock ? import('./mock.js').then(m => m.createMockApi(getToken)) : null;

async function call(name, ...args) {
  const impl = mockImpl ? await mockImpl : remote;
  return impl[name](...args);
}

/** API usada pelo app. Todas as funções devolvem o JSON da resposta ou lançam ApiError. */
export const api = {
  /** { treinos: {A: [{id, ordem, nome, series_padrao, reps_alvo}]}, ordem_treinos, ultimo_treino } */
  config: () => call('config'),
  /** { last: { [exercicio_id]: registro } } — sem treino, devolve todos os exercícios */
  last: treino => call('last', treino),
  /** { registros: [...] } */
  all: () => call('all'),
  /** itens: [{exercicio_id, exercicio_nome, carga_max_kg, reps, obs}] → { salvos, data, timestamp } */
  save: (treino, itens) => call('save', treino, itens),
  /** campos: {carga_max_kg?, reps?, obs?, data?, treino?} → { registro } */
  update: (id, campos) => call('update', id, campos),
  remove: id => call('remove', id)
};
