// Estado compartilhado entre as abas, com cache local para abrir rápido (e sem sinal).
import { api, isMock } from './api.js';

const CACHE_KEY = isMock ? 'treinos.mock.cache' : 'treinos.cache';

export const store = {
  config: null,   // resposta de action=config
  last: {},       // { [exercicio_id]: último registro }
  registros: null // todos os registros (carregados sob demanda)
};

export function loadCache() {
  try {
    const c = JSON.parse(localStorage.getItem(CACHE_KEY) || 'null');
    if (c) { store.config = c.config; store.last = c.last || {}; }
  } catch { /* cache corrompido: ignora */ }
}

/** Busca config + últimos valores de todos os exercícios. */
export async function refreshBase() {
  const [config, last] = await Promise.all([api.config(), api.last()]);
  store.config = config;
  store.last = last.last || {};
  localStorage.setItem(CACHE_KEY, JSON.stringify({ config: store.config, last: store.last }));
}

export async function getRegistros(force = false) {
  if (!store.registros || force) store.registros = (await api.all()).registros || [];
  return store.registros;
}

export function invalidateRegistros() { store.registros = null; }
