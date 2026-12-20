// pages/dashboard.js — visão geral: indicadores, receita por mês, status, top produtos, estoque e pedidos recentes

import {
  ORDER_STATUS,
  REVENUE_EXCLUDED_STATUS,
  DASHBOARD_MONTHS,
  TOP_PRODUCTS,
  RECENT_ORDERS,
  LOW_STOCK_LIMIT,
} from '../scripts/config.js';
import * as crud from '../scripts/crud.js';
import { h, fmt, parseDate, dataTable, statusBadge, badge, pageHead, statCard, card } from '../scripts/pages.js';

export const title = 'Dashboard';

const sum = (list, fn) => list.reduce((t, x) => t + fn(x), 0);

// Receita dos últimos N meses, terminando no mês do pedido mais recente
// (se não houver pedidos, no mês atual).
function monthlySeries(orders, count) {
  const latest = orders.length ? parseDate([...orders].map((o) => o.date).sort().at(-1)) : new Date();
  const months = [];
  for (let i = count - 1; i >= 0; i--) {
    const d = new Date(latest.getFullYear(), latest.getMonth() - i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    months.push({ key, label: fmt.month(d), total: 0 });
  }
  for (const o of orders) {
    const m = months.find((x) => x.key === o.date.slice(0, 7));
    if (m) m.total += o.total;
  }
  return months;
}

function revenueChart(series) {
  const max = Math.max(...series.map((s) => s.total), 1);
  return h(
    'div',
    { class: 'bars', role: 'img', 'aria-label': 'Receita por mês: ' + series.map((s) => `${s.label} ${fmt.money(s.total)}`).join(', ') },
    series.map((s) =>
      h(
        'div',
        { class: 'bars__col', title: `${s.label}: ${fmt.money(s.total)}` },
        h('span', { class: 'bars__value' }, fmt.moneyCompact(s.total)),
        h('div', { class: 'bars__track' }, h('div', { class: 'bars__bar', style: `height:${((s.total / max) * 100).toFixed(1)}%` })),
        h('span', { class: 'bars__label' }, s.label)
      )
    )
  );
}

function statusBreakdown(orders) {
  return h(
    'ul',
    { class: 'breakdown' },
    Object.entries(ORDER_STATUS).map(([key, s]) => {
      const count = orders.filter((o) => o.status === key).length;
      const pct = orders.length ? (count / orders.length) * 100 : 0;
      return h(
        'li',
        null,
        h('div', { class: 'breakdown__row' }, h('span', null, s.label), h('span', { class: 'muted' }, `${fmt.number(count)} · ${pct.toFixed(0)}%`)),
        h('div', { class: 'meter' }, h('span', { class: `meter__fill meter__fill--${s.tone}`, style: `width:${pct.toFixed(1)}%` }))
      );
    })
  );
}

function topProducts(sold, products) {
  const stats = new Map();
  for (const o of sold) {
    for (const i of o.items) {
      const s = stats.get(i.productId) ?? { qty: 0, revenue: 0 };
      s.qty += i.qty;
      s.revenue += i.qty * i.price;
      stats.set(i.productId, s);
    }
  }
  const name = new Map(products.map((p) => [p.id, p.name]));
  const ranking = [...stats.entries()]
    .map(([id, s]) => ({ id, ...s }))
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, TOP_PRODUCTS);
  if (!ranking.length) return h('p', { class: 'muted pad' }, 'Ainda não há vendas.');
  const max = ranking[0].revenue || 1;
  return h(
    'ol',
    { class: 'rank' },
    ranking.map((r) =>
      h(
        'li',
        null,
        h('div', { class: 'rank__row' }, h('span', { class: 'rank__name' }, name.get(r.id) ?? `Produto #${r.id}`), h('strong', null, fmt.money(r.revenue))),
        h('div', { class: 'rank__row' }, h('span', { class: 'muted' }, `${fmt.number(r.qty)} un. vendidas`)),
        h('div', { class: 'meter' }, h('span', { class: 'meter__fill', style: `width:${((r.revenue / max) * 100).toFixed(1)}%` }))
      )
    )
  );
}

function lowStock(products) {
  const low = products.filter((p) => p.stock <= LOW_STOCK_LIMIT).sort((a, b) => a.stock - b.stock);
  if (!low.length) return h('p', { class: 'muted pad' }, 'Nenhum produto com estoque baixo.');
  return h(
    'ul',
    { class: 'plain-list' },
    low.map((p) =>
      h(
        'li',
        null,
        h('span', null, p.name, h('small', { class: 'muted' }, ` · ${p.sku}`)),
        p.stock <= 0 ? badge('Sem estoque', 'danger') : badge(`${p.stock} un.`, 'warn')
      )
    )
  );
}

export function render() {
  const clients = crud.all('clients');
  const products = crud.all('products');
  const orders = crud.all('orders');

  const sold = orders.filter((o) => !REVENUE_EXCLUDED_STATUS.includes(o.status));
  const revenue = sum(sold, (o) => o.total);
  const pending = orders.filter((o) => o.status === 'pending').length;
  const clientName = new Map(clients.map((c) => [c.id, c.name]));

  const recent = [...orders].sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id).slice(0, RECENT_ORDERS);

  return h(
    'section',
    { class: 'page' },
    pageHead('Dashboard', 'Resumo geral da operação.'),
    h(
      'div',
      { class: 'stats' },
      statCard({ label: 'Receita', value: fmt.money(revenue), hint: `${fmt.number(sold.length)} pedidos faturados` }),
      statCard({ label: 'Pedidos', value: fmt.number(orders.length), hint: `${fmt.number(pending)} pendente${pending === 1 ? '' : 's'}` }),
      statCard({ label: 'Clientes', value: fmt.number(clients.length) }),
      statCard({ label: 'Ticket médio', value: fmt.money(sold.length ? revenue / sold.length : 0) })
    ),
    h(
      'div',
      { class: 'grid-2' },
      card(`Receita nos últimos ${DASHBOARD_MONTHS} meses`, revenueChart(monthlySeries(sold, DASHBOARD_MONTHS))),
      card('Pedidos por status', statusBreakdown(orders))
    ),
    h(
      'div',
      { class: 'grid-2' },
      card('Produtos mais vendidos', topProducts(sold, products)),
      card('Estoque baixo', lowStock(products))
    ),
    card(
      'Pedidos recentes',
      dataTable({
        columns: [
          { key: 'id', label: 'Nº', render: (r) => `#${r.id}` },
          { key: 'clientId', label: 'Cliente', render: (r) => clientName.get(r.clientId) ?? `Cliente #${r.clientId}` },
          { key: 'date', label: 'Data', render: (r) => fmt.date(r.date) },
          { key: 'total', label: 'Total', align: 'right', render: (r) => fmt.money(r.total) },
          { key: 'status', label: 'Status', render: (r) => statusBadge(r.status) },
        ],
        rows: recent,
        empty: 'Nenhum pedido ainda.',
      }),
      { flush: true, action: h('a', { class: 'link', href: '#/orders' }, 'Ver todos') }
    )
  );
}
