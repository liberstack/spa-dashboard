# SPA Dashboard

Dashboard de demonstração com clientes, produtos e pedidos, feito só com HTML, CSS e JavaScript puro (módulos ES). Não há build, framework nem backend: funciona em qualquer hospedagem estática, incluindo o GitHub Pages.

## Recursos

- Dashboard com receita, pedidos, clientes, ticket médio, receita dos últimos 6 meses, pedidos por status, produtos mais vendidos, estoque baixo e pedidos recentes.
- CRUD completo de clientes, produtos e pedidos (com itens e total calculado).
- Busca sem distinção de acentos, filtros, ordenação por coluna e paginação nas listagens.
- Regras de negócio: pedidos reservam estoque, cancelar devolve, e cliente ou produto com pedidos não pode ser excluído.
- Tema claro e escuro automático (`prefers-color-scheme`) e layout responsivo.
- Exportação dos dados em JSON e restauração para os dados originais.

## Como rodar

Módulos ES e `fetch` não funcionam abrindo o arquivo direto (`file://`). Use um servidor local:

```bash
python -m http.server
```

Depois abra `http://localhost:8000`. Também funciona com a extensão Live Server do VS Code.

## Estrutura

```
spa-dashboard/
├── src/
│   ├── data/
│   │   ├── clients.json
│   │   ├── orders.json
│   │   └── products.json
│   ├── pages/
│   │   ├── clients.js
│   │   ├── dashboard.js
│   │   ├── orders.js
│   │   └── products.js
│   ├── scripts/
│   │   ├── config.js
│   │   ├── crud.js
│   │   ├── main.js
│   │   ├── pages.js
│   │   └── router.js
│   └── styles/
│       └── style.css
├── .gitignore
└── index.html
```

| Arquivo | Responsabilidade |
|---|---|
| `main.js` | Ponto de entrada: carrega os dados, monta o layout, registra as páginas no router e inicia o app. |
| `config.js` | Configuração central: rotas, caminhos dos JSON, status de pedido, tamanho de página, limite de estoque baixo e campos dos formulários. |
| `crud.js` | Camada de dados: leitura, criação, edição, exclusão, validação, estoque, persistência e exportação. |
| `router.js` | Hash router (`#/clients`), sem configuração de servidor. |
| `pages.js` | Interface reutilizável: helper de DOM (sem `innerHTML`), formatadores pt-BR, tabela, modal, formulário, toast e listagem completa. |
| `pages/*.js` | Uma página por arquivo, exportando `title` e `render()`. |

## Como os dados funcionam

O projeto é 100% estático, e um site estático não consegue escrever em arquivos. Por isso:

1. Os JSON de `src/data/` são a base inicial (seed), somente leitura.
2. Toda alteração feita pela interface é salva no `localStorage` do navegador, que passa a ter prioridade sobre os arquivos.
3. Os dados são por navegador: quem abrir o site vê o seed, e as alterações dessa pessoa não aparecem para mais ninguém.

Dois botões na barra lateral fazem a ponte:

- **Exportar dados (JSON):** baixa `clients.json`, `orders.json` e `products.json` prontos para substituir os de `src/data/`.
- **Restaurar dados:** descarta o `localStorage` e volta ao conteúdo dos JSON.

Se você editar um JSON à mão e não vir a mudança, é o `localStorage` mandando. Use "Restaurar dados". Se mudar a estrutura dos JSON, aumente `STORAGE_VERSION` em `config.js` para descartar os dados antigos salvos.

### Garantias do CRUD

- `create` e `update` validam campos e referências (o cliente e os produtos do pedido precisam existir).
- Toda escrita é atômica: se a validação, o estoque ou o `localStorage` falhar, nada é alterado e a interface mostra a mensagem de erro.
- Pedidos ativos reservam estoque. Pedidos cancelados não reservam, e editar ou excluir um pedido devolve o que ele havia reservado. O estoque dos JSON de exemplo é tratado como o estoque atual.
- Ids nunca são reaproveitados, mesmo depois de excluir o último registro.
- Alterações feitas em outra aba são recarregadas automaticamente.
- Se o navegador bloquear o `localStorage`, o app continua funcionando só em memória e avisa na barra lateral.

## Personalização

A maior parte das mudanças cabe em `src/scripts/config.js`:

- nome do app, idioma e moeda (`APP`);
- rotas e menu (`ROUTES`);
- itens por página, limite de estoque baixo e quantidade de itens do dashboard;
- status de pedido, rótulos e cores (`ORDER_STATUS`);
- campos dos formulários (`SCHEMAS`).

Para adicionar uma página: crie o arquivo em `src/pages/` exportando `title` e `render()`, importe em `main.js` e inclua a rota em `ROUTES`.

## Deploy no GitHub Pages

1. Envie o projeto para um repositório no GitHub.
2. Em **Settings > Pages**, escolha a branch principal e a pasta raiz (`/`).
3. Acesse `https://<usuario>.github.io/<repositorio>/`.

Os caminhos dos dados usam `import.meta.url`, então funcionam em qualquer subpasta, e o hash router não precisa de configuração de servidor.

## Limitações

- Não há persistência compartilhada entre usuários nem entre dispositivos.
- Limpar os dados do navegador apaga as alterações.
- Duas abas editando ao mesmo tempo seguem a regra "última gravação vence".
- Para persistência real seria preciso um backend (por exemplo Supabase, Firebase ou Cloudflare Workers com D1 ou KV). A troca fica concentrada em `crud.js`, mas as funções passariam a ser assíncronas e os pontos de chamada nas páginas precisariam de `await`.