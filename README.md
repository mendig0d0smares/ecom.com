# VoltRide – E-commerce de Motos Elétricas

Sistema com 7 entidades (Usuario, Produto, Categoria, Estoque, Pedido, ItemPedido, Entrega).
Backend: Node.js + Express + Sequelize (MySQL). Frontend: HTML, CSS e JS puro (Chart.js incluído em `frontend/js/vendor`).

## Estrutura

```
backend/    API REST (JWT + bcrypt)
frontend/   Site (páginas HTML + js/ + css/)
```

## Rodando localmente

### 1. Backend
```bash
cd backend
npm install
# MySQL local com o banco db_ecom criado (usuário root / senha senai – ajustável por variáveis, veja abaixo)
npm run sync      # cria as tabelas (apaga e recria – force: true)
npm run seed      # admin, categorias, motos e estoque de exemplo
npm start         # http://localhost:3000
```
Admin criado pelo seed: **admin@voltride.com** / **Admin@123**

> O `seed.js` é seguro para rodar de novo (não duplica registros).
> Se você já tinha o banco criado antes desta versão, rode `npm run sync` novamente: foram
> adicionadas as colunas de endereço em `usuarios` e `valorDesconto` em `pedidos`.

### 2. Frontend
Abra a pasta `frontend/` com um servidor estático (ex.: extensão Live Server do VS Code ou `npx serve frontend`).
Em `localhost` o site usa a API em `http://localhost:3000` automaticamente.

## Variáveis de ambiente (backend)

| Variável | Uso |
|---|---|
| `PORT` | porta da API (Railway define sozinho) |
| `JWT_SECRET` | **obrigatório em produção** – segredo do JWT |
| `MYSQL_URL` ou `DATABASE_URL` | conexão completa (Railway) |
| `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASS` | alternativa local (padrão: localhost / 3306 / db_ecom / root / senai) |

## Deploy

- **Railway (backend):** serviço Node apontando para a pasta `backend`, plugin MySQL, variáveis `MYSQL_URL` (referência ao MySQL) e `JWT_SECRET`. Start: `npm start`. Rode `npm run sync` e `npm run seed` uma vez (shell do Railway).
- **Vercel (frontend):** projeto apontando para a pasta `frontend` (sem build). Antes, edite a URL de produção em `frontend/js/app.js` (constante `API_URL`, trocando `https://SEU-BACKEND.up.railway.app`).

## Regras de negócio implementadas

- **Desconto:** 2 motos no pedido = 5%; 3 ou mais = 10% (sobre o valor total).
- **Frete:** grátis a partir de R$ 30.000 (já com desconto); senão R$ 150 para SC e R$ 300 para os demais estados.
- Valores sempre calculados no backend (`backend/utils/regras.js`); o frontend só mostra a prévia.
- **Estoque:** não adiciona ao carrinho se estiver zerado (alerta); ao finalizar o pedido o estoque é deduzido (em transação); ao cancelar um pedido o estoque volta.
- **CPF** validado pela fórmula oficial no frontend e no backend. **Endereço** autocompletado pelo ViaCEP.

## Telas

| Tela | Arquivo | Acesso |
|---|---|---|
| Vitrine + catálogo + busca/filtro | `index.html` | público |
| Login / Cadastro | `login.html`, `cadastro.html` | público |
| Carrinho + checkout | `carrinho.html` | carrinho público; finalizar exige login |
| Perfil | `perfil.html` | logado |
| Histórico de pedidos | `pedidos.html` | logado |
| Movimentação de Vendas + 2 gráficos | `movimentacao.html` | admin |
| Cadastro de Produtos / Categorias / Estoque | `cadastro-produtos.html` | admin |

## Testes de integração
`backend/rest_client.http` (extensão REST Client do VS Code), na ordem em que está escrito.
