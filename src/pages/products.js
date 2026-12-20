// pages/products.js — página de produtos (listagem + CRUD)

import { SCHEMAS, LOW_STOCK_LIMIT } from '../scripts/config.js';
import * as crud from '../scripts/crud.js';
import { fmt, badge, listView, entityForm, toast } from '../scripts/pages.js';

export const title = 'Produtos';

const stockCell = (r) => {
  if (r.stock <= 0) return badge('Sem estoque', 'danger');
  if (r.stock <= LOW_STOCK_LIMIT) return badge(`${r.stock} · baixo`, 'warn');
  return fmt.number(r.stock);
};

export function render() {
  const categories = [...new Set(crud.all('products').map((p) => p.category))].sort((a, b) => a.localeCompare(b, 'pt-BR'));

  const columns = [
    { key: 'sku', label: 'SKU', sortable: true },
    { key: 'name', label: 'Produto', sortable: true },
    { key: 'category', label: 'Categoria', sortable: true },
    { key: 'price', label: 'Preço', align: 'right', sortable: true, render: (r) => fmt.money(r.price) },
    { key: 'stock', label: 'Estoque', align: 'right', sortable: true, render: stockCell },
  ];

  // sugere as categorias já existentes no campo de categoria
  const fields = SCHEMAS.products.map((f) => (f.key === 'category' ? { ...f, datalist: categories } : f));

  function openForm(product) {
    const edit = Boolean(product);
    return entityForm({
      title: edit ? 'Editar produto' : 'Novo produto',
      fields,
      values: product ?? { stock: 0 },
      submitLabel: edit ? 'Salvar' : 'Cadastrar',
      onSubmit: (data) => {
        const duplicated = crud
          .all('products')
          .some((p) => p.id !== product?.id && p.sku.toLowerCase() === data.sku.toLowerCase());
        if (duplicated) throw new Error('Já existe um produto com este SKU.');
        if (edit) crud.update('products', product.id, data);
        else crud.create('products', data);
        toast(edit ? 'Produto atualizado.' : 'Produto cadastrado.', 'success');
      },
    });
  }

  return listView({
    collection: 'products',
    title,
    subtitle: 'Catálogo e controle de estoque.',
    columns,
    searchText: (r) => `${r.name} ${r.sku} ${r.category}`,
    searchPlaceholder: 'Buscar por nome, SKU ou categoria…',
    filters: [
      {
        key: 'category',
        label: 'Categoria',
        allLabel: 'Todas as categorias',
        options: categories.map((c) => ({ value: c, label: c })),
      },
    ],
    defaultSort: { key: 'name', dir: 'asc' },
    newLabel: 'Novo produto',
    onNew: () => openForm(),
    onEdit: openForm,
    rowLabel: (r) => `o produto “${r.name}”`,
  });
}
