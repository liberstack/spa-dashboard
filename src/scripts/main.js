// main.js — importador / ponto de entrada.
// Carrega dados, monta o layout, registra as páginas no router e inicia o app.

import { ROUTES } from "./config.js";
import * as crud from "./crud.js";
import { route, start, refresh } from "./router.js";
import {
  buildShell,
  mount,
  notFoundView,
  errorView,
  bootErrorView,
  toast,
} from "./pages.js";

import * as dashboard from "../pages/dashboard.js";
import * as clients from "../pages/clients.js";
import * as products from "../pages/products.js";
import * as orders from "../pages/orders.js";

// chave usada em ROUTES[].page (config.js) -> módulo da página ({ title, render })
const PAGES = { dashboard, clients, products, orders };

async function boot() {
  const root = document.getElementById("app");

  try {
    await crud.init();
  } catch (err) {
    console.error(err);
    root.replaceChildren(bootErrorView(err));
    return;
  }

  buildShell(root);

  for (const r of ROUTES) {
    const page = PAGES[r.page];
    route(r.path, (ctx) => mount(page.title, page.render(ctx), ctx));
  }

  start({
    notFound: (path) =>
      mount("Página não encontrada", notFoundView(path), {
        path,
        refresh: false,
      }),
    onError: (err, path) => {
      console.error(err);
      mount("Erro", errorView(err), { path, refresh: false });
    },
  });

  // outra aba alterou ou restaurou os dados: recarrega a tela atual
  crud.onExternalChange(() => {
    toast("Dados atualizados em outra aba.", "info");
    refresh();
  });
}

boot();
