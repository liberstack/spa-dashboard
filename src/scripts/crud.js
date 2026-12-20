// crud.js — camada de dados.
// Os JSON de src/data/ são a base inicial (seed). Na primeira alteração feita pela interface,
// a coleção passa a ser salva no localStorage, que então tem prioridade sobre o arquivo.
// Para voltar ao que está nos JSON use reset(); para levar os dados editados de volta
// aos arquivos use exportAll().
//
// Garantias:
// - create/update validam campos e referências (cliente e produto precisam existir).
// - Toda escrita é atômica: se algo falha (validação, estoque, localStorage cheio ou bloqueado),
//   nada é alterado e a função lança Error com uma mensagem pronta para a interface.
// - Pedidos movimentam o estoque: pedido ativo reserva, cancelado (REVENUE_EXCLUDED_STATUS)
//   não reserva, e editar/excluir um pedido devolve o que ele havia reservado.
// - Ids nunca são reaproveitados, mesmo depois de excluir o último registro.
// - Alterações feitas em outra aba são recarregadas (evento "storage") e avisam onExternalChange().

import {
  COLLECTIONS,
  DATA_BASE,
  STORAGE_PREFIX,
  STORAGE_VERSION,
  ORDER_STATUS,
  REVENUE_EXCLUDED_STATUS,
} from "./config.js";

const cache = {};
const seqMem = {};
const listeners = [];
let storageOk = true;
let listening = false;

const storageKey = (name) => `${STORAGE_PREFIX}v${STORAGE_VERSION}:${name}`;
const seqKey = (name) => `${STORAGE_PREFIX}v${STORAGE_VERSION}:seq:${name}`;
const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
const fail = (message) => {
  throw new Error(message);
};

export function today() {
  const d = new Date();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${mm}-${dd}`;
}

// false quando o navegador bloqueia o localStorage (ex.: modo anônimo restrito):
// o app segue funcionando, mas só em memória.
export const storageAvailable = () => storageOk;

/* ---------- armazenamento ---------- */

function readStored(name) {
  try {
    const raw = localStorage.getItem(storageKey(name));
    const data = raw ? JSON.parse(raw) : null;
    return Array.isArray(data) ? data : null;
  } catch {
    return null;
  }
}

// Lança erro se não conseguir gravar (quota cheia, acesso bloqueado). Quem chama desfaz a alteração.
function persist(name) {
  if (!storageOk) return;
  try {
    localStorage.setItem(storageKey(name), JSON.stringify(cache[name]));
  } catch (err) {
    console.warn(
      `[crud] não foi possível salvar "${name}" no localStorage`,
      err,
    );
    throw new Error(
      "Não foi possível salvar no navegador (armazenamento cheio ou bloqueado). Nada foi alterado.",
    );
  }
}

async function fetchSeed(name) {
  const file = COLLECTIONS[name];
  const res = await fetch(new URL(file, DATA_BASE), { cache: "no-store" });
  if (!res.ok)
    throw new Error(`Falha ao carregar ${file} (HTTP ${res.status})`);
  const data = await res.json();
  if (!Array.isArray(data))
    throw new Error(`${file} deve conter um array JSON`);
  return data;
}

function probeStorage() {
  try {
    const key = `${STORAGE_PREFIX}probe`;
    localStorage.setItem(key, "1");
    localStorage.removeItem(key);
    storageOk = true;
  } catch {
    storageOk = false;
  }
}

export async function init() {
  probeStorage();
  await Promise.all(
    Object.keys(COLLECTIONS).map(async (name) => {
      cache[name] =
        (storageOk ? readStored(name) : null) ?? (await fetchSeed(name));
    }),
  );
  listenToOtherTabs();
}

/* ---------- várias abas ---------- */

// Chamada quando outra aba altera ou restaura os dados (a interface deve re-renderizar).
export function onExternalChange(fn) {
  listeners.push(fn);
}

let notifyTimer = null;
function notifyExternal() {
  clearTimeout(notifyTimer);
  notifyTimer = setTimeout(() => listeners.forEach((fn) => fn()), 60);
}

function listenToOtherTabs() {
  if (listening || typeof window === "undefined") return;
  listening = true;
  window.addEventListener("storage", (e) => {
    const names =
      e.key === null
        ? Object.keys(COLLECTIONS)
        : Object.keys(COLLECTIONS).filter((n) => storageKey(n) === e.key);
    if (!names.length) return;
    for (const name of names) {
      let stored = null;
      try {
        const data =
          e.key === null || !e.newValue ? null : JSON.parse(e.newValue);
        stored = Array.isArray(data) ? data : null;
      } catch {
        stored = null;
      }
      if (stored) {
        cache[name] = stored;
        notifyExternal();
      } else {
        // a outra aba restaurou os dados: volta ao seed
        fetchSeed(name)
          .then((seed) => {
            cache[name] = seed;
            notifyExternal();
          })
          .catch((err) =>
            console.warn(`[crud] não foi possível recarregar "${name}"`, err),
          );
      }
    }
  });
}

/* ---------- validação ---------- */

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const blank = (v) => String(v ?? "").trim() === "";
const isMoney = (n) => Number.isFinite(n) && n >= 0;
const isDate = (s) =>
  /^\d{4}-\d{2}-\d{2}$/.test(String(s)) &&
  !Number.isNaN(Date.parse(`${s}T00:00:00`));

// Recebe o registro já mesclado (antes de normalizar) e o id dele (null se for novo).
const VALIDATE = {
  clients(row, id) {
    if (blank(row.name)) fail("Informe o nome do cliente.");
    if (blank(row.email)) fail("Informe o e-mail do cliente.");
    const email = String(row.email).trim().toLowerCase();
    if (!EMAIL.test(email)) fail("E-mail inválido.");
    if (
      rowsOf("clients").some(
        (c) => c.id !== id && String(c.email).toLowerCase() === email,
      )
    ) {
      fail("Já existe um cliente com este e-mail.");
    }
  },
  products(row, id) {
    if (blank(row.name)) fail("Informe o nome do produto.");
    if (blank(row.sku)) fail("Informe o SKU.");
    if (blank(row.category)) fail("Informe a categoria.");
    if (!isMoney(Number(row.price)) || row.price === null || row.price === "")
      fail("Preço inválido.");
    const stock = Number(row.stock);
    if (
      row.stock === null ||
      row.stock === "" ||
      !Number.isInteger(stock) ||
      stock < 0
    ) {
      fail("Estoque deve ser um número inteiro maior ou igual a zero.");
    }
    const sku = String(row.sku).trim().toLowerCase();
    if (
      rowsOf("products").some(
        (p) => p.id !== id && String(p.sku).toLowerCase() === sku,
      )
    ) {
      fail("Já existe um produto com este SKU.");
    }
  },
  orders(row) {
    if (!rowsOf("clients").some((c) => c.id === Number(row.clientId)))
      fail("Cliente inexistente.");
    if (!ORDER_STATUS[row.status]) fail("Status de pedido inválido.");
    if (!isDate(row.date)) fail("Data inválida.");
    if (!Array.isArray(row.items) || !row.items.length)
      fail("O pedido precisa ter ao menos um item.");
    const products = rowsOf("products");
    row.items.forEach((item, n) => {
      const label = `Item ${n + 1}`;
      if (!products.some((p) => p.id === Number(item.productId)))
        fail(`${label}: produto inexistente.`);
      const qty = Number(item.qty);
      if (item.qty === "" || !Number.isInteger(qty) || qty < 1)
        fail(`${label}: quantidade deve ser um inteiro a partir de 1.`);
      if (
        item.price === "" ||
        item.price === null ||
        !isMoney(Number(item.price))
      )
        fail(`${label}: preço inválido.`);
    });
  },
};

/* ---------- regras por coleção ---------- */

// Normaliza cada registro antes de gravar (defaults, tipos, campos calculados).
const NORMALIZE = {
  clients: (row, isNew) => ({ ...(isNew && { createdAt: today() }), ...row }),
  products: (row) => ({
    ...row,
    price: round2(row.price),
    stock: Math.trunc(Number(row.stock)),
  }),
  orders: (row) => {
    const items = (row.items || []).map((i) => ({
      productId: Number(i.productId),
      qty: Number(i.qty),
      price: round2(i.price),
    }));
    return {
      ...row,
      clientId: Number(row.clientId),
      items,
      total: round2(items.reduce((t, i) => t + i.qty * i.price, 0)),
    };
  },
};

// Vínculos que impedem a exclusão (integridade referencial).
const RELATIONS = {
  clients: [
    {
      collection: "orders",
      label: "pedido(s)",
      uses: (o, id) => o.clientId === id,
    },
  ],
  products: [
    {
      collection: "orders",
      label: "pedido(s)",
      uses: (o, id) => o.items.some((i) => i.productId === id),
    },
  ],
};

/* ---------- estoque ---------- */

const holdsStock = (order) => !REVENUE_EXCLUDED_STATUS.includes(order.status);

function quantities(order) {
  const need = new Map();
  for (const i of order.items)
    need.set(i.productId, (need.get(i.productId) ?? 0) + i.qty);
  return need;
}

// Pedido ativo tira do estoque; falha se não houver o suficiente.
function reserve(order) {
  if (!holdsStock(order)) return;
  const products = rowsOf("products");
  const need = quantities(order);
  for (const [productId, qty] of need) {
    const p = products.find((x) => x.id === productId);
    if (p && p.stock < qty)
      fail(
        `Estoque insuficiente de “${p.name}”: disponível ${p.stock}, no pedido ${qty}.`,
      );
  }
  for (const [productId, qty] of need) {
    const p = products.find((x) => x.id === productId);
    if (p) p.stock -= qty;
  }
}

// Devolve ao estoque o que o pedido havia reservado.
function release(order) {
  if (!holdsStock(order)) return;
  const products = rowsOf("products");
  for (const [productId, qty] of quantities(order)) {
    const p = products.find((x) => x.id === productId);
    if (p) p.stock += qty;
  }
}

/* ---------- CRUD ---------- */

function rowsOf(name) {
  if (!cache[name]) throw new Error(`Coleção desconhecida: ${name}`);
  return cache[name];
}

const normalize = (name, row, isNew) =>
  NORMALIZE[name] ? NORMALIZE[name](row, isNew) : row;

// Pedidos mexem no estoque, então gravam as duas coleções juntas.
const involved = (name) =>
  name === "orders" ? ["orders", "products"] : [name];

// Executa fn e grava; se qualquer etapa falhar, restaura a memória e o que já tinha sido gravado.
function transaction(names, fn) {
  const backup = Object.fromEntries(
    names.map((n) => [n, structuredClone(rowsOf(n))]),
  );
  let applied = false;
  try {
    const result = fn();
    applied = true;
    names.forEach(persist);
    return result;
  } catch (err) {
    for (const n of names) cache[n] = backup[n];
    if (applied) {
      for (const n of names) {
        try {
          persist(n);
        } catch {
          /* já está falhando; a memória volta ao estado anterior de qualquer forma */
        }
      }
    }
    throw err;
  }
}

// Sequência por coleção que só cresce: excluir o último registro não libera o id dele.
function nextId(name) {
  const max = rowsOf(name).reduce((m, r) => Math.max(m, Number(r.id) || 0), 0);
  let stored = 0;
  if (storageOk) {
    try {
      stored = Number(localStorage.getItem(seqKey(name))) || 0;
    } catch {
      stored = 0;
    }
  }
  const id = Math.max(max, stored, seqMem[name] ?? 0) + 1;
  seqMem[name] = id;
  if (storageOk) {
    try {
      localStorage.setItem(seqKey(name), String(id));
    } catch {
      /* sem espaço: a sequência em memória cobre esta sessão */
    }
  }
  return id;
}

export function all(name) {
  return structuredClone(rowsOf(name));
}

export function get(name, id) {
  const row = rowsOf(name).find((r) => r.id === id);
  return row ? structuredClone(row) : null;
}

export function create(name, data) {
  rowsOf(name);
  if (VALIDATE[name]) VALIDATE[name]({ ...data }, null);
  return transaction(involved(name), () => {
    const row = normalize(name, { ...data, id: nextId(name) }, true);
    if (name === "orders") reserve(row);
    rowsOf(name).push(row);
    return structuredClone(row);
  });
}

export function update(name, id, patch) {
  const rows = rowsOf(name);
  const index = rows.findIndex((r) => r.id === id);
  if (index === -1)
    throw new Error(`Registro #${id} não encontrado em ${name}`);
  const merged = { ...rows[index], ...patch, id };
  if (VALIDATE[name]) VALIDATE[name](merged, id);
  return transaction(involved(name), () => {
    const current = rowsOf(name);
    const row = normalize(name, merged, false);
    if (name === "orders") {
      release(current[index]);
      reserve(row);
    }
    current[index] = row;
    return structuredClone(row);
  });
}

export function dependents(name, id) {
  return (RELATIONS[name] || [])
    .map((rel) => ({
      label: rel.label,
      count: rowsOf(rel.collection).filter((row) => rel.uses(row, id)).length,
    }))
    .filter((d) => d.count > 0);
}

export function remove(name, id) {
  const rows = rowsOf(name);
  const index = rows.findIndex((r) => r.id === id);
  if (index === -1)
    throw new Error(`Registro #${id} não encontrado em ${name}`);
  const deps = dependents(name, id);
  if (deps.length) {
    const list = deps.map((d) => `${d.count} ${d.label}`).join(", ");
    throw new Error(
      `Não é possível excluir: o registro está vinculado a ${list}.`,
    );
  }
  transaction(involved(name), () => {
    const current = rowsOf(name);
    if (name === "orders") release(current[index]);
    current.splice(index, 1);
  });
}

/* ---------- utilitários de dados ---------- */

// Descarta o que está no localStorage e recarrega os JSON de src/data/.
export async function reset() {
  const fresh = {};
  await Promise.all(
    Object.keys(COLLECTIONS).map(async (name) => {
      fresh[name] = await fetchSeed(name);
    }),
  );
  for (const name of Object.keys(COLLECTIONS)) {
    try {
      localStorage.removeItem(storageKey(name));
      localStorage.removeItem(seqKey(name));
    } catch {
      /* sem localStorage: segue só com a memória */
    }
    delete seqMem[name];
    cache[name] = fresh[name];
  }
}

// Conteúdo atual de cada coleção, pronto para substituir os arquivos de src/data/.
export function exportAll() {
  return Object.keys(COLLECTIONS).map((name) => ({
    filename: COLLECTIONS[name],
    content: JSON.stringify(cache[name], null, 2) + "\n",
  }));
}
