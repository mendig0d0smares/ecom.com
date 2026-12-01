require('dotenv').config()
const express = require('express')
const cors = require('cors')
const jwt = require('jsonwebtoken')
const conn = require('./db/conn')

// Importa os modelos com relacionamentos para garantir a sincronização correta
require('./models/rel')

// Importa os 7 controllers
const UsuarioController = require('./controller/Usuario.controller')
const CategoriaController = require('./controller/Categoria.controller')
const ProdutoController = require('./controller/Produto.controller')
const EstoqueController = require('./controller/Estoque.controller')
const PedidoController = require('./controller/Pedido.controller')
const ItemPedidoController = require('./controller/ItemPedido.controller')
const EntregaController = require('./controller/Entrega.controller')

const app = express()
const PORT = process.env.PORT || 3000

// Middlewares globais
app.use(cors())
app.use(express.json())
app.use(express.urlencoded({ extended: true }))

// =========================================================================
// MIDDLEWARES DE AUTENTICAÇÃO E AUTORIZAÇÃO (JWT)
// =========================================================================
function verificarToken(req, res, next) {
    const authHeader = req.headers['authorization']
    const token = authHeader && authHeader.split(' ')[1] // Formato: Bearer <TOKEN>

    if (!token) {
        return res.status(401).json({ message: 'Acesso negado! Token não fornecido.' })
    }

    try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET || 'segredo_jwt')
        req.usuario = decoded
        next()
    } catch (err) {
        return res.status(401).json({ message: 'Token inválido ou expirado!' })
    }
}

function verificarAdmin(req, res, next) {
    if (req.usuario?.tipo_usuario !== 'ADMIN') {
        return res.status(403).json({ message: 'Acesso restrito a administradores!' })
    }
    next()
}

// =========================================================================
// ROTA INICIAL (HEALTH CHECK)
// =========================================================================
app.get('/', (req, res) => {
    res.status(200).json({ message: 'API E-commerce Motos Elétricas ativa!' })
})

// =========================================================================
// ROTAS PÚBLICAS (SEM NECESSIDADE DE LOGIN)
// =========================================================================

// Autenticação e Cadastro de Cliente
app.post('/login', UsuarioController.login)
app.post('/usuarios', UsuarioController.cadastrar)

// Catálogo e Busca de Produtos (rotas específicas antes de /:id)
app.get('/produtos', ProdutoController.listar)
app.get('/produtos/buscar', ProdutoController.buscarPorNome)
app.get('/produtos/:id', ProdutoController.buscarPorId)

// Categorias
app.get('/categorias', CategoriaController.listar)
app.get('/categorias/buscar', CategoriaController.buscarPorNome)
app.get('/categorias/:id', CategoriaController.buscarPorId)

// =========================================================================
// ROTAS PRIVADAS (PROTEGIDAS POR JWT)
// =========================================================================

// --- Usuários & Perfil ---
app.get('/usuarios/perfil', verificarToken, UsuarioController.perfil)
app.get('/usuarios/buscar', verificarToken, verificarAdmin, UsuarioController.buscarPorNome)
app.get('/usuarios', verificarToken, verificarAdmin, UsuarioController.listar)
app.get('/usuarios/:id', verificarToken, UsuarioController.buscarPorId)
app.put('/usuarios/:id', verificarToken, UsuarioController.atualizar)
app.patch('/usuarios/:id', verificarToken, UsuarioController.atualizarParcial)
app.delete('/usuarios/:id', verificarToken, verificarAdmin, UsuarioController.deletar)

// --- Pedidos & Checkout ---
app.post('/pedidos', verificarToken, PedidoController.cadastrar)
app.get('/pedidos/meus-pedidos', verificarToken, PedidoController.meusPedidos)
app.get('/pedidos', verificarToken, verificarAdmin, PedidoController.listar)
app.get('/pedidos/:id', verificarToken, PedidoController.buscarPorId)
app.put('/pedidos/:id', verificarToken, verificarAdmin, PedidoController.atualizar)
app.patch('/pedidos/:id', verificarToken, verificarAdmin, PedidoController.atualizarParcial)
app.delete('/pedidos/:id', verificarToken, verificarAdmin, PedidoController.deletar)

// --- Itens do Pedido ---
app.post('/itens-pedido', verificarToken, verificarAdmin, ItemPedidoController.cadastrar)
app.get('/itens-pedido', verificarToken, verificarAdmin, ItemPedidoController.listar)
app.get('/itens-pedido/:id', verificarToken, verificarAdmin, ItemPedidoController.buscarPorId)
app.put('/itens-pedido/:id', verificarToken, verificarAdmin, ItemPedidoController.atualizar)
app.patch('/itens-pedido/:id', verificarToken, verificarAdmin, ItemPedidoController.atualizarParcial)
app.delete('/itens-pedido/:id', verificarToken, verificarAdmin, ItemPedidoController.deletar)

// --- Entregas ---
app.post('/entregas', verificarToken, verificarAdmin, EntregaController.cadastrar)
app.get('/entregas', verificarToken, verificarAdmin, EntregaController.listar)
app.get('/entregas/:id', verificarToken, verificarAdmin, EntregaController.buscarPorId)
app.put('/entregas/:id', verificarToken, verificarAdmin, EntregaController.atualizar)
app.patch('/entregas/:id', verificarToken, verificarAdmin, EntregaController.atualizarParcial)
app.delete('/entregas/:id', verificarToken, verificarAdmin, EntregaController.deletar)

// --- Gestão de Produtos (Admin) ---
app.post('/produtos', verificarToken, verificarAdmin, ProdutoController.cadastrar)
app.put('/produtos/:id', verificarToken, verificarAdmin, ProdutoController.atualizar)
app.patch('/produtos/:id', verificarToken, verificarAdmin, ProdutoController.atualizarParcial)
app.delete('/produtos/:id', verificarToken, verificarAdmin, ProdutoController.deletar)

// --- Gestão de Categorias (Admin) ---
app.post('/categorias', verificarToken, verificarAdmin, CategoriaController.cadastrar)
app.put('/categorias/:id', verificarToken, verificarAdmin, CategoriaController.atualizar)
app.patch('/categorias/:id', verificarToken, verificarAdmin, CategoriaController.atualizarParcial)
app.delete('/categorias/:id', verificarToken, verificarAdmin, CategoriaController.deletar)

// --- Gestão de Estoque (Admin) ---
app.post('/estoque', verificarToken, verificarAdmin, EstoqueController.cadastrar)
app.get('/estoque', verificarToken, verificarAdmin, EstoqueController.listar)
app.get('/estoque/buscar', verificarToken, verificarAdmin, EstoqueController.buscarPorNomeProduto)
app.get('/estoque/:id', verificarToken, verificarAdmin, EstoqueController.buscarPorId)
app.post('/estoque/:id/movimentar', verificarToken, verificarAdmin, EstoqueController.movimentar)
app.put('/estoque/:id', verificarToken, verificarAdmin, EstoqueController.atualizar)
app.patch('/estoque/:id', verificarToken, verificarAdmin, EstoqueController.atualizarParcial)
app.delete('/estoque/:id', verificarToken, verificarAdmin, EstoqueController.deletar)

// --- Relatórios Gerenciais (Admin - Chart.js) ---
app.get('/relatorios/vendas', verificarToken, verificarAdmin, PedidoController.relatorioVendas)
app.get('/relatorios/estoque', verificarToken, verificarAdmin, EstoqueController.relatorioEstoque)

// =========================================================================
// INICIALIZAÇÃO DO SERVIDOR E CONEXÃO COM BANCO
// =========================================================================
conn.sync()
    .then(() => {
        app.listen(PORT, () => {
            console.log(`Servidor rodando na porta ${PORT}`)
        })
    })
    .catch((err) => {
        console.error('Erro ao conectar/sincronizar com o banco de dados:', err)
    })