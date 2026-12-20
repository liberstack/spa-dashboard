// router.js — hash router (#/rota). Funciona em qualquer hospedagem estática,
// inclusive GitHub Pages, sem configuração de servidor.

const routes = [];
const hooks = { notFound: () => {}, onError: console.error };
let started = false;

// route('/clients', handler) ou route('/clients/:id', handler)
export function route(path, handler) {
  const keys = [];
  const source = path.replace(/\/:([^/]+)/g, (_, key) => {
    keys.push(key);
    return '/([^/]+)';
  });
  routes.push({ path, keys, handler, pattern: new RegExp(`^${source}$`) });
}

function parseHash() {
  const raw = location.hash.slice(1) || '/'; // "#/clients?x=1" -> "/clients?x=1"
  const [pathPart, search = ''] = raw.split('?');
  let path = pathPart.startsWith('/') ? pathPart : `/${pathPart}`;
  if (path.length > 1) path = path.replace(/\/+$/, '');
  return { path, query: new URLSearchParams(search) };
}

export const currentPath = () => parseHash().path;

async function resolve(isRefresh) {
  const { path, query } = parseHash();
  for (const r of routes) {
    const match = path.match(r.pattern);
    if (!match) continue;
    const params = Object.fromEntries(r.keys.map((key, i) => [key, decodeURIComponent(match[i + 1])]));
    try {
      await r.handler({ path, params, query, refresh: isRefresh });
    } catch (err) {
      hooks.onError(err, path);
    }
    return;
  }
  hooks.notFound(path);
}

export function navigate(path) {
  const target = `#${path}`;
  if (location.hash === target) resolve(true);
  else location.hash = target;
}

// Re-renderiza a rota atual (ex.: depois de salvar ou excluir algo).
export function refresh() {
  return resolve(true);
}

export function start({ notFound, onError } = {}) {
  if (started) return;
  started = true;
  if (notFound) hooks.notFound = notFound;
  if (onError) hooks.onError = onError;
  window.addEventListener('hashchange', () => resolve(false));
  if (!location.hash) history.replaceState(null, '', '#/');
  resolve(false);
}
