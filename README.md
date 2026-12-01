# VoltRide – Contextualização e requisitos

# link do video : https://youtu.be/gKa7nX49uGo

# Contextualização do sistema

O VoltRide é um e-commerce de motos e scooters elétricas, desenvolvido como aplicação web com arquitetura cliente-servidor. O cliente navega pelo catálogo sem precisar de login, monta o carrinho e, para finalizar a compra, cria uma conta e informa o endereço de entrega. O sistema aplica automaticamente descontos por quantidade e calcula o frete conforme o estado e o valor da compra.

A loja é gerenciada por administradores. Eles cadastram motos, categorias e estoque, acompanham os pedidos, atualizam o status do pedido e da entrega, e consultam gráficos gerenciais de vendas por categoria e de estoque.

O backend é uma API REST em Node.js, Express e Sequelize, com banco MySQL e autenticação por JWT. O frontend usa HTML, CSS e JavaScript puro, com Chart.js para os gráficos. O banco tem 7 entidades: Usuário, Categoria, Produto, Estoque, Pedido, Item do Pedido e Entrega.

# Requisitos Funcionais
Cód.	Requisito
RF01	O sistema deve permitir o cadastro de clientes com nome, e-mail, senha, telefone, CPF, identidade e endereço completo.
RF02	O sistema deve permitir login com e-mail e senha, gerando um token JWT de sessão.
RF03	O sistema deve exibir o catálogo de motos, com foto, categoria, preço e disponibilidade, sem exigir login.
RF04	O sistema deve permitir buscar motos por nome e filtrar por categoria.
RF05	O sistema deve manter um carrinho de compras que permite adicionar, alterar a quantidade e remover itens, e que persiste no navegador.
RF06	O sistema deve preencher o endereço automaticamente a partir do CEP, consultando o ViaCEP.
RF07	O sistema deve permitir que o cliente logado finalize o pedido, gerando os itens e o registro de entrega.
RF08	O sistema deve permitir que o cliente consulte seu perfil, edite seus dados e veja o histórico de pedidos com o status da entrega.
RF09	O sistema deve permitir que o administrador cadastre, edite, ative/desative e exclua motos e categorias, e registre entradas e saídas de estoque.
RF10	O sistema deve permitir que o administrador acompanhe todos os pedidos, altere o status do pedido e da entrega (rastreio e data estimada) e visualize gráficos de vendas por categoria e de estoque atual × mínimo.

# Requisitos Não Funcionais
Cód.	Requisito
RNF01	Segurança de acesso: as rotas privadas devem exigir token JWT válido, com expiração de 8 horas.
RNF02	Segurança de senhas: as senhas devem ser armazenadas com hash bcrypt e nunca devem ser retornadas pela API.
RNF03	Controle de perfis: as rotas administrativas devem ser restritas ao perfil ADMIN, e o cliente só pode acessar seus próprios dados e pedidos.
RNF04	Responsividade: as telas devem se adaptar a celulares (390×844) e computadores (1366×768), sem rolagem horizontal.
RNF05	Usabilidade: o sistema deve ter menu de navegação fixo no topo, mensagens claras de erro e sucesso, máscaras de CPF, telefone e CEP e indicadores de carregamento.
RNF06	Integridade dos dados: o fechamento do pedido deve ocorrer em transação, de modo que uma falha desfaça todas as alterações, inclusive no estoque.
RNF07	Arquitetura: o código deve ser organizado em camadas (models, controllers, rotas e utilitários), com a API REST separada do frontend.
RNF08	Portabilidade: a configuração do banco e do segredo JWT deve vir de variáveis de ambiente, permitindo publicar o backend no Railway e o frontend no Vercel.
RNF09	Validação de entradas: o sistema deve validar os dados no frontend e no backend e escapar o conteúdo exibido, para evitar injeção de HTML.
RNF10	Testabilidade: as rotas da API devem poder ser verificadas por requisições de teste (arquivo rest_client.http).
# Regras de Negócio
Cód.	Regra
RN01	Pedido com 2 motos recebe 5% de desconto sobre o valor total. Com 3 ou mais motos, o desconto é de 10%.
RN02	O frete é grátis quando o valor da compra, já com desconto, for igual ou superior a R$ 30.000,00.
RN03	Abaixo de R$ 30.000,00, o frete é de R$ 150,00 para entregas em Santa Catarina (SC) e de R$ 300,00 para os demais estados.
RN04	Descontos, frete e totais são sempre calculados pelo servidor. O frontend só exibe uma prévia.
RN05	Produto com estoque zerado não pode ser adicionado ao carrinho nem comprado. A quantidade pedida também não pode exceder o estoque disponível.
RN06	Ao finalizar o pedido, o estoque de cada moto é abatido. Se o pedido for cancelado, as quantidades voltam ao estoque.
RN07	Um pedido cancelado não pode ser reaberto.
RN08	O CPF deve ser válido (cálculo dos dígitos verificadores) e único no sistema, assim como o e-mail.
RN09	O cadastro público cria sempre usuários do tipo CLIENTE. O perfil ADMIN só pode ser concedido por outro administrador.
RN10	Todo pedido exige endereço de entrega completo e o status inicial é "Pendente de pagamento". Produto que já tenha sido vendido não pode ser excluído, apenas desativado.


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
