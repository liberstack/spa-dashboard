// config.js — configuração central do app.
// Nome, rotas, campos dos formulários, status de pedido e limites ficam aqui:
// a maioria das mudanças do dia a dia não precisa sair deste arquivo.

export const APP = {
  name: 'SPA Dashboard',
  locale: 'pt-BR',
  currency: 'BRL',
};

// Rotas do hash router (#/clients etc). `page` é a chave registrada em main.js.
export const ROUTES = [
  { path: '/', page: 'dashboard', label: 'Dashboard' },
  { path: '/clients', page: 'clients', label: 'Clientes' },
  { path: '/products', page: 'products', label: 'Produtos' },
  { path: '/orders', page: 'orders', label: 'Pedidos' },
];

// "Banco de dados": arquivos JSON em src/data/, lidos via fetch.
// new URL(..., import.meta.url) funciona em qualquer subpasta (ex.: github.io/repo/).
export const DATA_BASE = new URL('../data/', import.meta.url);
export const COLLECTIONS = {
  clients: 'clients.json',
  products: 'products.json',
  orders: 'orders.json',
};

// As alterações feitas na interface ficam no localStorage do navegador.
// Mudou a estrutura dos JSON? Aumente STORAGE_VERSION para descartar dados antigos salvos.
export const STORAGE_PREFIX = 'spa-dashboard:';
export const STORAGE_VERSION = 1;

// Listagens e dashboard
export const PAGE_SIZE = 8;
export const LOW_STOCK_LIMIT = 10;
export const DASHBOARD_MONTHS = 6;
export const TOP_PRODUCTS = 5;
export const RECENT_ORDERS = 5;

// Pedidos
export const ORDER_STATUS = {
  pending: { label: 'Pendente', tone: 'warn' },
  paid: { label: 'Pago', tone: 'info' },
  shipped: { label: 'Enviado', tone: 'info' },
  delivered: { label: 'Entregue', tone: 'ok' },
  canceled: { label: 'Cancelado', tone: 'danger' },
};
export const DEFAULT_ORDER_STATUS = 'pending';
// Status que não contam como receita (dashboard e "total gasto" do cliente)
export const REVENUE_EXCLUDED_STATUS = ['canceled'];

// Campos dos formulários (também usados para ler e converter os valores).
// type: text | email | tel | number | date | select
// cast: 'number' converte o valor de um select para número (ex.: ids)
// full: ocupa a linha inteira do formulário
export const SCHEMAS = {
  clients: [
    { key: 'name', label: 'Nome', type: 'text', required: true, full: true },
    { key: 'email', label: 'E-mail', type: 'email', required: true },
    { key: 'phone', label: 'Telefone', type: 'tel' },
    { key: 'city', label: 'Cidade', type: 'text', full: true },
  ],
  products: [
    { key: 'name', label: 'Nome', type: 'text', required: true, full: true },
    { key: 'sku', label: 'SKU', type: 'text', required: true },
    { key: 'category', label: 'Categoria', type: 'text', required: true },
    { key: 'price', label: 'Preço (R$)', type: 'number', required: true, min: 0, step: 0.01 },
    { key: 'stock', label: 'Estoque', type: 'number', required: true, min: 0, step: 1 },
  ],
  orders: [
    // as opções de clientId são injetadas em pages/orders.js
    { key: 'clientId', label: 'Cliente', type: 'select', cast: 'number', required: true, full: true },
    { key: 'date', label: 'Data', type: 'date', required: true },
    {
      key: 'status',
      label: 'Status',
      type: 'select',
      required: true,
      options: Object.entries(ORDER_STATUS).map(([value, s]) => ({ value, label: s.label })),
    },
  ],
};
