// pages.js — camada de UI: helper de DOM, layout, formatadores e componentes
// reutilizáveis (tabela, lista com busca/filtro/ordenação, modal, formulário, toast).
// Nenhum innerHTML: todo texto entra como text node, então não há risco de XSS.

import { APP, ROUTES, PAGE_SIZE, ORDER_STATUS } from "./config.js";
import * as crud from "./crud.js";
import { refresh } from "./router.js";

/* ---------- DOM ---------- */

function append(el, child) {
  if (child == null || child === false) return;
  if (Array.isArray(child)) child.forEach((c) => append(el, c));
  else
    el.append(
      child instanceof Node ? child : document.createTextNode(String(child)),
    );
}

// h('div', { class: 'x', onClick: fn }, 'texto', outroNode)
export function h(tag, attrs, ...children) {
  const el = document.createElement(tag);
  let value;
  for (const [key, val] of Object.entries(attrs || {})) {
    if (val === false || val == null) continue;
    if (key === "value") value = val;
    else if (key === "class") el.className = val;
    else if (key === "style") el.style.cssText = val;
    else if (key === "dataset") Object.assign(el.dataset, val);
    else if (key.startsWith("on") && typeof val === "function")
      el.addEventListener(key.slice(2).toLowerCase(), val);
    else if (val === true) el.setAttribute(key, "");
    else if (key in el && typeof val !== "object") {
      try {
        el[key] = val;
      } catch {
        el.setAttribute(key, val);
      }
    } else el.setAttribute(key, val);
  }
  children.forEach((c) => append(el, c));
  if (value !== undefined) el.value = value; // depois dos filhos, para <select> funcionar
  return el;
}

/* ---------- formatação ---------- */

const numberFmt = new Intl.NumberFormat(APP.locale);
const moneyFmt = new Intl.NumberFormat(APP.locale, {
  style: "currency",
  currency: APP.currency,
});
const moneyCompactFmt = new Intl.NumberFormat(APP.locale, {
  style: "currency",
  currency: APP.currency,
  notation: "compact",
  maximumFractionDigits: 1,
});
const dateFmt = new Intl.DateTimeFormat(APP.locale, {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});
const monthFmt = new Intl.DateTimeFormat(APP.locale, { month: "short" });

// "2026-12-19" -> Date local (evita o deslocamento de fuso do new Date('YYYY-MM-DD'))
export function parseDate(iso) {
  const [y, m, d] = String(iso).split("-").map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export const fmt = {
  number: (n) => numberFmt.format(n ?? 0),
  money: (n) => moneyFmt.format(n ?? 0),
  moneyCompact: (n) => moneyCompactFmt.format(n ?? 0),
  date: (iso) => (iso ? dateFmt.format(parseDate(iso)) : "—"),
  month: (date) => monthFmt.format(date).replace(".", ""),
};

// minúsculas e sem acento, para busca
export const norm = (s) =>
  String(s ?? "")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase();

/* ---------- peças pequenas ---------- */

export const badge = (text, tone = "neutral") =>
  h("span", { class: `badge badge--${tone}` }, text);

export function statusBadge(status) {
  const s = ORDER_STATUS[status];
  return badge(s ? s.label : status, s ? s.tone : "neutral");
}

export function pageHead(title, subtitle, action) {
  return h(
    "header",
    { class: "page__head" },
    h(
      "div",
      null,
      h("h1", null, title),
      subtitle ? h("p", { class: "muted" }, subtitle) : null,
    ),
    action,
  );
}

export function card(title, content, { action, flush } = {}) {
  return h(
    "section",
    { class: "card" + (flush ? " card--flush" : "") },
    title
      ? h("header", { class: "card__head" }, h("h2", null, title), action)
      : null,
    content,
  );
}

export function statCard({ label, value, hint }) {
  return h(
    "div",
    { class: "stat" },
    h("span", { class: "stat__label" }, label),
    h("strong", { class: "stat__value" }, value),
    hint ? h("span", { class: "stat__hint" }, hint) : null,
  );
}

/* ---------- toast ---------- */

export function toast(message, type = "info") {
  const box = document.getElementById("toasts");
  if (!box) return;
  const el = h(
    "div",
    { class: `toast toast--${type}`, role: "status" },
    message,
  );
  box.append(el);
  setTimeout(() => el.remove(), 3800);
}

/* ---------- modal e formulários ---------- */

// Resolve com true se salvou/confirmou, false se cancelou.
// onSubmit(form) pode lançar Error (mostra a mensagem no modal) ou retornar false (mantém aberto).
export function openModal({
  title,
  body,
  submitLabel = "Salvar",
  cancelLabel = "Cancelar",
  onSubmit,
  wide = false,
  danger = false,
  closeOnBackdrop = false,
}) {
  return new Promise((resolve) => {
    let saved = false;
    const error = h("p", { class: "form-error", role: "alert", hidden: true });
    const submitBtn = h(
      "button",
      {
        type: "submit",
        class: "btn " + (danger ? "btn--danger" : "btn--primary"),
      },
      submitLabel,
    );
    const form = h(
      "form",
      { class: "modal__form" },
      h("header", { class: "modal__header" }, h("h2", null, title)),
      h("div", { class: "modal__body" }, body, error),
      h(
        "footer",
        { class: "modal__footer" },
        h(
          "button",
          { type: "button", class: "btn", onClick: () => dialog.close() },
          cancelLabel,
        ),
        submitBtn,
      ),
    );
    const dialog = h(
      "dialog",
      { class: "modal" + (wide ? " modal--wide" : "") },
      form,
    );

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      error.hidden = true;
      submitBtn.disabled = true;
      try {
        const result = onSubmit ? await onSubmit(form) : true;
        if (result !== false) {
          saved = true;
          dialog.close();
        }
      } catch (err) {
        error.textContent = err.message || String(err);
        error.hidden = false;
      } finally {
        submitBtn.disabled = false;
      }
    });
    // clique no backdrop (alvo é o próprio <dialog>) só fecha onde isso foi pedido
    if (closeOnBackdrop)
      dialog.addEventListener(
        "click",
        (e) => e.target === dialog && dialog.close(),
      );
    dialog.addEventListener("close", () => {
      dialog.remove();
      resolve(saved);
    });

    document.body.append(dialog);
    dialog.showModal();
    dialog.querySelector("input, select, textarea")?.focus();
  });
}

export function confirmDialog(
  message,
  { title = "Confirmar", confirmLabel = "Excluir" } = {},
) {
  return openModal({
    title,
    body: h("p", null, message),
    submitLabel: confirmLabel,
    danger: true,
    closeOnBackdrop: true,
  });
}

// Campo de formulário a partir de uma definição de SCHEMAS (config.js)
export function fieldControl(f, value) {
  const id = `field-${f.key}`;
  const base = { id, name: f.key, required: !!f.required, class: "input" };
  let input;
  if (f.type === "select") {
    const options =
      typeof f.options === "function" ? f.options() : f.options || [];
    input = h(
      "select",
      { ...base, value: value ?? "" },
      h("option", { value: "" }, f.placeholder || "Selecione…"),
      options.map((o) => h("option", { value: String(o.value) }, o.label)),
    );
  } else {
    input = h("input", {
      ...base,
      type: f.type || "text",
      min: f.min,
      max: f.max,
      step: f.step,
      placeholder: f.placeholder,
      autocomplete: "off",
      value: value ?? "",
    });
  }
  const nodes = [
    h(
      "span",
      { class: "field__label" },
      f.label,
      f.required ? h("i", { class: "req", "aria-hidden": "true" }, " *") : null,
    ),
    input,
  ];
  if (f.datalist?.length) {
    const list = h(
      "datalist",
      { id: `${id}-list` },
      f.datalist.map((v) => h("option", { value: v })),
    );
    input.setAttribute("list", list.id);
    nodes.push(list);
  }
  if (f.hint) nodes.push(h("small", { class: "field__hint" }, f.hint));
  return h("label", { class: "field" + (f.full ? " field--full" : "") }, nodes);
}

// Lê os valores do formulário já convertidos (number / texto sem espaços nas pontas)
export function readForm(form, fields) {
  const out = {};
  for (const f of fields) {
    const raw = form.elements.namedItem(f.key).value;
    if (f.type === "number" || f.cast === "number")
      out[f.key] = raw === "" ? null : Number(raw);
    else out[f.key] = raw.trim();
  }
  return out;
}

export function entityForm({
  title,
  fields,
  values = {},
  submitLabel,
  onSubmit,
}) {
  const body = h(
    "div",
    { class: "form-grid" },
    fields.map((f) => fieldControl(f, values[f.key])),
  );
  return openModal({
    title,
    body,
    submitLabel,
    onSubmit: (form) => onSubmit(readForm(form, fields)),
  });
}

/* ---------- tabela e paginação ---------- */

function cellValue(col, row) {
  const v = col.render ? col.render(row) : row[col.key];
  return v == null || v === "" ? "—" : v;
}

// columns: [{ key, label, render?(row), sortable?, sortValue?(row), align? }]
// actions: [{ label, onClick(row), danger? }]
export function dataTable({
  columns,
  rows,
  actions = [],
  sort,
  onSort,
  empty = "Nenhum registro encontrado.",
}) {
  const head = h(
    "tr",
    null,
    columns.map((c) => {
      const th = h("th", {
        scope: "col",
        class: c.align ? `is-${c.align}` : null,
      });
      if (c.sortable && onSort) {
        const active = sort?.key === c.key;
        th.setAttribute(
          "aria-sort",
          active ? (sort.dir === "asc" ? "ascending" : "descending") : "none",
        );
        th.append(
          h(
            "button",
            { type: "button", class: "th-sort", onClick: () => onSort(c.key) },
            c.label,
            h(
              "span",
              { class: "th-sort__icon", "aria-hidden": "true" },
              active ? (sort.dir === "asc" ? "▲" : "▼") : "",
            ),
          ),
        );
      } else {
        th.append(c.label);
      }
      return th;
    }),
    actions.length
      ? h(
          "th",
          { scope: "col", class: "is-right" },
          h("span", { class: "sr-only" }, "Ações"),
        )
      : null,
  );

  const body = rows.length
    ? rows.map((row) =>
        h(
          "tr",
          null,
          columns.map((c) =>
            h(
              "td",
              { class: c.align ? `is-${c.align}` : null },
              cellValue(c, row),
            ),
          ),
          actions.length
            ? h(
                "td",
                { class: "is-right" },
                h(
                  "div",
                  { class: "cell-actions" },
                  actions.map((a) =>
                    h(
                      "button",
                      {
                        type: "button",
                        class:
                          "btn btn--sm" +
                          (a.danger ? " btn--danger-ghost" : ""),
                        onClick: () => a.onClick(row),
                      },
                      a.label,
                    ),
                  ),
                ),
              )
            : null,
        ),
      )
    : [
        h(
          "tr",
          null,
          h(
            "td",
            {
              class: "empty",
              colSpan: columns.length + (actions.length ? 1 : 0),
            },
            empty,
          ),
        ),
      ];

  return h(
    "div",
    { class: "table-wrap" },
    h(
      "table",
      { class: "table" },
      h("thead", null, head),
      h("tbody", null, body),
    ),
  );
}

export function pager({ page, pages, total, onPage }) {
  return h(
    "div",
    { class: "pager" },
    h(
      "span",
      { class: "muted" },
      `${fmt.number(total)} registro${total === 1 ? "" : "s"}`,
    ),
    pages > 1
      ? h(
          "div",
          { class: "pager__nav" },
          h(
            "button",
            {
              type: "button",
              class: "btn btn--sm",
              disabled: page <= 1,
              onClick: () => onPage(page - 1),
            },
            "‹ Anterior",
          ),
          h("span", { class: "muted" }, `Página ${page} de ${pages}`),
          h(
            "button",
            {
              type: "button",
              class: "btn btn--sm",
              disabled: page >= pages,
              onClick: () => onPage(page + 1),
            },
            "Próxima ›",
          ),
        )
      : null,
  );
}

/* ---------- listagem completa (busca + filtros + ordenação + paginação + CRUD) ---------- */

// Guarda busca/filtro/ordenação de cada coleção ao navegar e ao re-renderizar.
const listState = new Map();

export function listView({
  collection,
  title,
  subtitle,
  columns,
  searchText,
  searchPlaceholder = "Buscar…",
  filters = [],
  defaultSort,
  newLabel = "Novo",
  onNew,
  onEdit,
  rowLabel,
}) {
  const state = listState.get(collection) ?? {
    q: "",
    page: 1,
    sort: defaultSort ?? null,
    filters: {},
  };
  listState.set(collection, state);

  const filterDefs = filters.map((f) => ({
    ...f,
    options: typeof f.options === "function" ? f.options() : f.options,
  }));

  // descarta filtro salvo cujo valor não existe mais nas opções (ex.: categoria removida por edição)
  for (const f of filterDefs) {
    const v = state.filters[f.key];
    if (v && !f.options.some((o) => String(o.value) === v))
      state.filters[f.key] = "";
  }

  function compute() {
    let rows = crud.all(collection);
    const q = norm(state.q.trim());
    if (q) rows = rows.filter((r) => norm(searchText(r)).includes(q));
    for (const f of filterDefs) {
      const v = state.filters[f.key];
      if (v)
        rows = rows.filter((r) =>
          f.match ? f.match(r, v) : String(r[f.key]) === v,
        );
    }
    if (state.sort) {
      const col = columns.find((c) => c.key === state.sort.key);
      const val = (r) =>
        col?.sortValue ? col.sortValue(r) : r[state.sort.key];
      const dir = state.sort.dir === "asc" ? 1 : -1;
      rows.sort((a, b) => {
        const x = val(a);
        const y = val(b);
        if (typeof x === "number" && typeof y === "number")
          return (x - y) * dir;
        return (
          String(x ?? "").localeCompare(String(y ?? ""), APP.locale, {
            numeric: true,
          }) * dir
        );
      });
    }
    const total = rows.length;
    const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
    state.page = Math.min(Math.max(1, state.page), pages);
    const start = (state.page - 1) * PAGE_SIZE;
    return { total, pages, rows: rows.slice(start, start + PAGE_SIZE) };
  }

  async function create() {
    if (await onNew()) refresh();
  }
  async function edit(row) {
    if (await onEdit(row)) refresh();
  }
  async function removeRow(row) {
    const what = rowLabel ? rowLabel(row) : `o registro #${row.id}`;
    if (
      !(await confirmDialog(
        `Excluir ${what}? Esta ação não pode ser desfeita.`,
      ))
    )
      return;
    try {
      crud.remove(collection, row.id);
      toast("Registro excluído.", "success");
      refresh();
    } catch (err) {
      toast(err.message, "error");
    }
  }

  const box = h("div", { class: "card card--flush" });

  function draw() {
    const { rows, total, pages } = compute();
    const filtering = state.q || Object.values(state.filters).some(Boolean);
    box.replaceChildren(
      dataTable({
        columns,
        rows,
        sort: state.sort,
        onSort: (key) => {
          const sameAsc = state.sort?.key === key && state.sort.dir === "asc";
          state.sort = { key, dir: sameAsc ? "desc" : "asc" };
          draw();
        },
        actions: [
          { label: "Editar", onClick: edit },
          { label: "Excluir", danger: true, onClick: removeRow },
        ],
        empty: filtering
          ? "Nenhum resultado para a busca/filtros atuais."
          : "Nada cadastrado ainda.",
      }),
      pager({
        page: state.page,
        pages,
        total,
        onPage: (p) => {
          state.page = p;
          draw();
        },
      }),
    );
  }

  const search = h("input", {
    type: "search",
    class: "input input--search",
    placeholder: searchPlaceholder,
    "aria-label": "Buscar",
    value: state.q,
    onInput: (e) => {
      state.q = e.target.value;
      state.page = 1;
      draw();
    },
  });

  const filterEls = filterDefs.map((f) =>
    h(
      "select",
      {
        class: "input",
        "aria-label": f.label,
        value: state.filters[f.key] ?? "",
        onChange: (e) => {
          state.filters[f.key] = e.target.value;
          state.page = 1;
          draw();
        },
      },
      h("option", { value: "" }, f.allLabel ?? `${f.label}: todos`),
      f.options.map((o) => h("option", { value: String(o.value) }, o.label)),
    ),
  );

  const root = h(
    "section",
    { class: "page" },
    pageHead(
      title,
      subtitle,
      h(
        "button",
        { type: "button", class: "btn btn--primary", onClick: create },
        newLabel,
      ),
    ),
    h("div", { class: "toolbar" }, search, filterEls),
    box,
  );
  draw();
  return root;
}

/* ---------- shell (layout fixo) e montagem das páginas ---------- */

function download(filename, text) {
  const url = URL.createObjectURL(
    new Blob([text], { type: "application/json" }),
  );
  const a = h("a", { href: url, download: filename });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function exportData() {
  crud
    .exportAll()
    .forEach((file, i) =>
      setTimeout(() => download(file.filename, file.content), i * 250),
    );
  toast(
    "Arquivos JSON gerados: substitua os de src/data/ para tornar as alterações permanentes.",
    "success",
  );
}

async function resetData() {
  const ok = await confirmDialog(
    "Restaurar os dados dos arquivos JSON? As alterações salvas neste navegador serão perdidas.",
    {
      title: "Restaurar dados",
      confirmLabel: "Restaurar",
    },
  );
  if (!ok) return;
  try {
    await crud.reset();
    toast("Dados restaurados.", "success");
    refresh();
  } catch (err) {
    toast(err.message, "error");
  }
}

export function buildShell(root) {
  const nav = h(
    "nav",
    { class: "nav", "aria-label": "Principal" },
    ROUTES.map((r) =>
      h(
        "a",
        { class: "nav__link", href: `#${r.path}`, dataset: { path: r.path } },
        r.label,
      ),
    ),
  );
  root.replaceChildren(
    h(
      "div",
      { class: "layout" },
      h(
        "aside",
        { class: "sidebar" },
        h("a", { class: "brand", href: "#/" }, APP.name),
        nav,
        h(
          "div",
          { class: "sidebar__foot" },
          h(
            "button",
            {
              type: "button",
              class: "btn btn--sm btn--block",
              onClick: exportData,
            },
            "Exportar dados (JSON)",
          ),
          h(
            "button",
            {
              type: "button",
              class: "btn btn--sm btn--block",
              onClick: resetData,
            },
            "Restaurar dados",
          ),
          h(
            "p",
            { class: "hint" },
            crud.storageAvailable()
              ? "As alterações ficam salvas neste navegador (localStorage)."
              : "Armazenamento do navegador indisponível: as alterações valem só até recarregar a página.",
          ),
        ),
      ),
      h("main", { id: "view", class: "main", tabindex: "-1" }),
    ),
    h("div", { id: "toasts", class: "toasts", "aria-live": "polite" }),
  );
}

function setActiveNav(path) {
  document.querySelectorAll(".nav__link").forEach((a) => {
    const p = a.dataset.path;
    const active = p === path || (p !== "/" && path.startsWith(`${p}/`));
    a.classList.toggle("is-active", active);
    if (active) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  });
}

// ctx = { path, refresh } vindo do router
export function mount(title, node, ctx = {}) {
  const view = document.getElementById("view");
  view.replaceChildren(node);
  document.title = `${title} · ${APP.name}`;
  setActiveNav(ctx.path ?? "/");
  if (!ctx.refresh) {
    window.scrollTo(0, 0);
    view.focus({ preventScroll: true }); // leitor de tela e teclado percebem a troca de página
  }
}

export function notFoundView(path) {
  return h(
    "section",
    { class: "page" },
    pageHead(
      "Página não encontrada",
      `Não existe nenhuma página em “${path}”.`,
    ),
    h("a", { class: "btn btn--primary", href: "#/" }, "Voltar ao dashboard"),
  );
}

export function errorView(err) {
  return h(
    "section",
    { class: "page" },
    pageHead("Algo deu errado", "Não foi possível exibir esta página."),
    h("pre", { class: "error-box" }, err?.message || String(err)),
  );
}

export function bootErrorView(err) {
  return h(
    "div",
    { class: "boot boot--error" },
    h("h1", null, "Não foi possível iniciar o app"),
    h("p", null, err?.message || String(err)),
    h(
      "p",
      { class: "muted" },
      'Abra o projeto por um servidor local (ex.: Live Server ou "python -m http.server") e confira os arquivos em src/data/.',
    ),
  );
}
