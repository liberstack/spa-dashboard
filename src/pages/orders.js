// pages/orders.js — página de pedidos (listagem + CRUD com itens)

import { SCHEMAS, ORDER_STATUS, DEFAULT_ORDER_STATUS } from '../scripts/config.js';
import * as crud from '../scripts/crud.js';
import { h, fmt, fieldControl, readForm, openModal, listView, statusBadge, toast } from '../scripts/pages.js';

export const title = 'Pedidos';

const blankItem = () => ({ productId: '', qty: 1, price: '' });
const subtotal = (item) => (Number(item.qty) || 0) * (Number(item.price) || 0);

// Editor de itens do pedido: cada linha tem produto, quantidade, preço unitário e subtotal.
function itemsEditor(products, initialItems) {
  const items = initialItems.map((i) => ({ ...i }));
  const list = h('div', { class: 'items' });
  const totalEl = h('strong', null, fmt.money(0));
  const updateTotal = () => {
    totalEl.textContent = fmt.money(items.reduce((t, i) => t + subtotal(i), 0));
  };

  function row(item) {
    const sub = h('span', { class: 'item__sub' }, fmt.money(subtotal(item)));
    const refreshSub = () => {
      sub.textContent = fmt.money(subtotal(item));
      updateTotal();
    };

    const price = h('input', {
      type: 'number',
      class: 'input',
      min: 0,
      step: 0.01,
      required: true,
      'aria-label': 'Preço unitário',
      value: item.price,
      onInput: (e) => {
        item.price = e.target.value === '' ? '' : Number(e.target.value);
        refreshSub();
      },
    });
    const qty = h('input', {
      type: 'number',
      class: 'input',
      min: 1,
      step: 1,
      required: true,
      'aria-label': 'Quantidade',
      value: item.qty,
      onInput: (e) => {
        item.qty = e.target.value === '' ? '' : Number(e.target.value);
        refreshSub();
      },
    });
    const select = h(
      'select',
      {
        class: 'input',
        required: true,
        'aria-label': 'Produto',
        value: item.productId,
        onChange: (e) => {
          item.productId = e.target.value === '' ? '' : Number(e.target.value);
          const product = products.find((p) => p.id === item.productId);
          if (product) {
            item.price = product.price; // sugere o preço do cadastro; continua editável
            price.value = product.price;
          }
          refreshSub();
        },
      },
      h('option', { value: '' }, 'Produto…'),
      products.map((p) => h('option', { value: String(p.id) }, `${p.name} — ${fmt.money(p.price)}`))
    );
    const remove = h(
      'button',
      {
        type: 'button',
        class: 'btn btn--sm btn--danger-ghost item__remove',
        'aria-label': 'Remover item',
        onClick: () => {
          items.splice(items.indexOf(item), 1);
          if (!items.length) items.push(blankItem());
          draw();
        },
      },
      '✕'
    );
    return h('div', { class: 'item' }, select, qty, price, sub, remove);
  }

  function draw() {
    list.replaceChildren(
      h(
        'div',
        { class: 'items__head', 'aria-hidden': 'true' },
        h('span', null, 'Produto'),
        h('span', null, 'Qtd'),
        h('span', null, 'Preço un.'),
        h('span', { class: 'is-right' }, 'Subtotal'),
        h('span')
      ),
      ...items.map(row)
    );
    updateTotal();
  }
  draw();

  const node = h(
    'div',
    { class: 'field field--full' },
    h('span', { class: 'field__label' }, 'Itens do pedido'),
    list,
    h(
      'div',
      { class: 'items__foot' },
      h(
        'button',
        {
          type: 'button',
          class: 'btn btn--sm',
          onClick: () => {
            items.push(blankItem());
            draw();
          },
        },
        '+ Adicionar item'
      ),
      h('div', { class: 'items__total' }, 'Total ', totalEl)
    )
  );

  return { node, getItems: () => items.map((i) => ({ productId: i.productId, qty: i.qty, price: i.price })) };
}

function openOrderForm(order) {
  const clients = crud.all('clients');
  const products = crud.all('products');
  if (!clients.length || !products.length) {
    toast('Cadastre ao menos um cliente e um produto antes de criar pedidos.', 'error');
    return Promise.resolve(false);
  }

  const edit = Boolean(order);
  const fields = SCHEMAS.orders.map((f) =>
    f.key === 'clientId' ? { ...f, options: clients.map((c) => ({ value: c.id, label: c.name })) } : f
  );
  const values = order ?? { clientId: '', date: crud.today(), status: DEFAULT_ORDER_STATUS };
  const editor = itemsEditor(products, order?.items?.length ? order.items : [blankItem()]);

  return openModal({
    title: edit ? `Editar pedido #${order.id}` : 'Novo pedido',
    body: h('div', { class: 'form-grid' }, fields.map((f) => fieldControl(f, values[f.key])), editor.node),
    wide: true,
    submitLabel: edit ? 'Salvar' : 'Criar pedido',
    onSubmit: (form) => {
      const data = { ...readForm(form, fields), items: editor.getItems() };
      if (edit) crud.update('orders', order.id, data);
      else crud.create('orders', data);
      toast(edit ? 'Pedido atualizado.' : 'Pedido criado.', 'success');
    },
  });
}

export function render() {
  const clientName = new Map(crud.all('clients').map((c) => [c.id, c.name]));
  const nameOf = (id) => clientName.get(id) ?? `Cliente #${id}`;

  const columns = [
    { key: 'id', label: 'Nº', sortable: true, render: (r) => `#${r.id}` },
    { key: 'clientId', label: 'Cliente', sortable: true, sortValue: (r) => nameOf(r.clientId), render: (r) => nameOf(r.clientId) },
    { key: 'date', label: 'Data', sortable: true, render: (r) => fmt.date(r.date) },
    { key: 'items', label: 'Itens', align: 'right', sortable: true, sortValue: (r) => r.items.length, render: (r) => fmt.number(r.items.reduce((t, i) => t + i.qty, 0)) },
    { key: 'total', label: 'Total', align: 'right', sortable: true, render: (r) => fmt.money(r.total) },
    { key: 'status', label: 'Status', sortable: true, sortValue: (r) => ORDER_STATUS[r.status]?.label ?? r.status, render: (r) => statusBadge(r.status) },
  ];

  return listView({
    collection: 'orders',
    title,
    subtitle: 'Acompanhe e edite os pedidos.',
    columns,
    searchText: (r) => `#${r.id} ${nameOf(r.clientId)} ${ORDER_STATUS[r.status]?.label ?? r.status}`,
    searchPlaceholder: 'Buscar por nº, cliente ou status…',
    filters: [
      {
        key: 'status',
        label: 'Status',
        allLabel: 'Todos os status',
        options: Object.entries(ORDER_STATUS).map(([value, s]) => ({ value, label: s.label })),
      },
    ],
    defaultSort: { key: 'date', dir: 'desc' },
    newLabel: 'Novo pedido',
    onNew: () => openOrderForm(),
    onEdit: openOrderForm,
    rowLabel: (r) => `o pedido #${r.id}`,
  });
}
