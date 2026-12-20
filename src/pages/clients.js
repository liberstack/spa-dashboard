// pages/clients.js — página de clientes (listagem + CRUD)

import { SCHEMAS, REVENUE_EXCLUDED_STATUS } from '../scripts/config.js';
import * as crud from '../scripts/crud.js';
import { fmt, listView, entityForm, toast } from '../scripts/pages.js';

export const title = 'Clientes';

export function render() {
  // pedidos e total gasto por cliente
  const byClient = new Map();
  for (const o of crud.all('orders')) {
    const s = byClient.get(o.clientId) ?? { orders: 0, spent: 0 };
    s.orders += 1;
    if (!REVENUE_EXCLUDED_STATUS.includes(o.status)) s.spent += o.total;
    byClient.set(o.clientId, s);
  }
  const statsOf = (id) => byClient.get(id) ?? { orders: 0, spent: 0 };

  const columns = [
    { key: 'name', label: 'Nome', sortable: true },
    { key: 'email', label: 'E-mail', sortable: true },
    { key: 'phone', label: 'Telefone' },
    { key: 'city', label: 'Cidade', sortable: true },
    { key: 'orders', label: 'Pedidos', align: 'right', sortable: true, sortValue: (r) => statsOf(r.id).orders, render: (r) => fmt.number(statsOf(r.id).orders) },
    { key: 'spent', label: 'Total gasto', align: 'right', sortable: true, sortValue: (r) => statsOf(r.id).spent, render: (r) => fmt.money(statsOf(r.id).spent) },
    { key: 'createdAt', label: 'Cliente desde', sortable: true, render: (r) => fmt.date(r.createdAt) },
  ];

  function openForm(client) {
    const edit = Boolean(client);
    return entityForm({
      title: edit ? 'Editar cliente' : 'Novo cliente',
      fields: SCHEMAS.clients,
      values: client ?? {},
      submitLabel: edit ? 'Salvar' : 'Cadastrar',
      onSubmit: (data) => {
        const duplicated = crud
          .all('clients')
          .some((c) => c.id !== client?.id && c.email.toLowerCase() === data.email.toLowerCase());
        if (duplicated) throw new Error('Já existe um cliente com este e-mail.');
        if (edit) crud.update('clients', client.id, data);
        else crud.create('clients', data);
        toast(edit ? 'Cliente atualizado.' : 'Cliente cadastrado.', 'success');
      },
    });
  }

  return listView({
    collection: 'clients',
    title,
    subtitle: 'Gerencie a base de clientes.',
    columns,
    searchText: (r) => `${r.name} ${r.email} ${r.phone ?? ''} ${r.city ?? ''}`,
    searchPlaceholder: 'Buscar por nome, e-mail ou cidade…',
    defaultSort: { key: 'name', dir: 'asc' },
    newLabel: 'Novo cliente',
    onNew: () => openForm(),
    onEdit: openForm,
    rowLabel: (r) => `o cliente “${r.name}”`,
  });
}
