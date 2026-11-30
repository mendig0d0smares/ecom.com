const conn = require('../db/conn')
const { Pedido, ItemPedido, Produto, Estoque, Entrega, Usuario, Categoria } = require('../models/rel')

module.exports = class PedidoController {
    // POST /pedidos
    static async cadastrar(req, res) {
        const t = await conn.transaction()
        try {
            const idUsuario = req.usuario?.codUsuario || req.body.idUsuario
            const { itens, entrega, valorFrete = 0 } = req.body

            if (!idUsuario || !itens || !Array.isArray(itens) || itens.length === 0) {
                await t.rollback()
                return res.status(400).json({ message: 'Usuário e itens do pedido são obrigatórios!' })
            }

            const usuarioExiste = await Usuario.findByPk(idUsuario, { transaction: t })
            if (!usuarioExiste) {
                await t.rollback()
                return res.status(404).json({ message: 'Usuário não encontrado!' })
            }

            let valorSubtotal = 0
            const itensPreparados = []

            for (const item of itens) {
                const produto = await Produto.findByPk(item.idProduto, {
                    include: [{ model: Estoque, as: 'estoqueProduto' }],
                    transaction: t
                })

                if (!produto) {
                    await t.rollback()
                    return res.status(404).json({ message: `Produto ID ${item.idProduto} não encontrado!` })
                }

                const estoque = produto.estoqueProduto
                if (!estoque || estoque.quantidade_atual <= 0 || estoque.quantidade_atual < item.quantidade) {
                    await t.rollback()
                    return res.status(400).json({
                        message: `Estoque insuficiente para o produto "${produto.nome}". Disponível: ${estoque ? estoque.quantidade_atual : 0}`
                    })
                }

                await estoque.update(
                    { quantidade_atual: estoque.quantidade_atual - item.quantidade },
                    { transaction: t }
                )

                const precoUnitario = parseFloat(produto.preco)
                const valorTotalItem = precoUnitario * item.quantidade
                valorSubtotal += valorTotalItem

                itensPreparados.push({
                    idProduto: produto.codProduto,
                    quantidade: item.quantidade,
                    precoUnitario,
                    valorTotalItem
                })
            }

            const valorTotal = valorSubtotal + parseFloat(valorFrete)

            const pedido = await Pedido.create({
                idUsuario,
                valorSubtotal,
                valorFrete,
                valorTotal,
                status: 'PENDENTE_PAGAMENTO'
            }, { transaction: t })

            for (const item of itensPreparados) {
                await ItemPedido.create({
                    idPedido: pedido.codPedido,
                    ...item
                }, { transaction: t })
            }

            if (entrega) {
                await Entrega.create({
                    idPedido: pedido.codPedido,
                    cep: entrega.cep,
                    logradouro: entrega.logradouro,
                    complemento: entrega.complemento || null,
                    bairro: entrega.bairro,
                    localidade: entrega.localidade,
                    uf: entrega.uf,
                    numero: entrega.numero
                }, { transaction: t })
            }

            await t.commit()
            return res.status(201).json({ message: 'Pedido finalizado com sucesso!', pedido })
        } catch (err) {
            await t.rollback()
            return res.status(500).json({ message: 'Erro ao finalizar pedido.', error: err.message })
        }
    }

    // GET /pedidos
    static async listar(req, res) {
        try {
            const pedidos = await Pedido.findAll({
                include: [
                    { model: Usuario, as: 'usuarioPedido', attributes: ['codUsuario', 'nome', 'email'] },
                    { model: ItemPedido, as: 'itensPedido', include: [{ model: Produto, as: 'produtoItem' }] },
                    { model: Entrega, as: 'entregaPedido' }
                ]
            })
            return res.status(200).json(pedidos)
        } catch (err) {
            return res.status(500).json({ message: 'Erro ao listar pedidos.', error: err.message })
        }
    }

    // GET /pedidos/meus-pedidos
    static async meusPedidos(req, res) {
        try {
            const pedidos = await Pedido.findAll({
                where: { idUsuario: req.usuario.codUsuario },
                include: [
                    { model: ItemPedido, as: 'itensPedido', include: [{ model: Produto, as: 'produtoItem' }] },
                    { model: Entrega, as: 'entregaPedido' }
                ],
                order: [['dataPedido', 'DESC']]
            })
            return res.status(200).json(pedidos)
        } catch (err) {
            return res.status(500).json({ message: 'Erro ao buscar seus pedidos.', error: err.message })
        }
    }

    // GET /pedidos/:id
    static async buscarPorId(req, res) {
        try {
            const pedido = await Pedido.findByPk(req.params.id, {
                include: [
                    { model: Usuario, as: 'usuarioPedido', attributes: ['codUsuario', 'nome', 'email'] },
                    { model: ItemPedido, as: 'itensPedido', include: [{ model: Produto, as: 'produtoItem' }] },
                    { model: Entrega, as: 'entregaPedido' }
                ]
            })
            if (!pedido) return res.status(404).json({ message: 'Pedido não encontrado!' })
            return res.status(200).json(pedido)
        } catch (err) {
            return res.status(500).json({ message: 'Erro ao buscar pedido.', error: err.message })
        }
    }

    // PUT /pedidos/:id
    static async atualizar(req, res) {
        try {
            const { status, valorSubtotal, valorFrete, valorTotal } = req.body
            const pedido = await Pedido.findByPk(req.params.id)
            if (!pedido) return res.status(404).json({ message: 'Pedido não encontrado!' })

            if (!status) return res.status(400).json({ message: 'O status é obrigatório!' })

            await pedido.update({ status, valorSubtotal, valorFrete, valorTotal })
            return res.status(200).json({ message: 'Pedido atualizado com sucesso!', pedido })
        } catch (err) {
            return res.status(500).json({ message: 'Erro ao atualizar pedido.', error: err.message })
        }
    }

    // PATCH /pedidos/:id
    static async atualizarParcial(req, res) {
        try {
            const pedido = await Pedido.findByPk(req.params.id)
            if (!pedido) return res.status(404).json({ message: 'Pedido não encontrado!' })

            await pedido.update(req.body)
            return res.status(200).json({ message: 'Pedido atualizado parcialmente!', pedido })
        } catch (err) {
            return res.status(500).json({ message: 'Erro ao atualizar pedido.', error: err.message })
        }
    }

    // DELETE /pedidos/:id
    static async deletar(req, res) {
        try {
            const pedido = await Pedido.findByPk(req.params.id)
            if (!pedido) return res.status(404).json({ message: 'Pedido não encontrado!' })

            await pedido.destroy()
            return res.status(200).json({ message: 'Pedido removido com sucesso!' })
        } catch (err) {
            return res.status(500).json({ message: 'Erro ao remover pedido.', error: err.message })
        }
    }

    // GET /relatorios/vendas
    static async relatorioVendas(req, res) {
        try {
            const itens = await ItemPedido.findAll({
                include: [{
                    model: Produto,
                    as: 'produtoItem',
                    include: [{ model: Categoria, as: 'categoriaProduto' }]
                }]
            })

            const vendasPorCategoria = {}
            for (const item of itens) {
                const nomeCategoria = item.produtoItem?.categoriaProduto?.nome || 'Sem Categoria'
                if (!vendasPorCategoria[nomeCategoria]) {
                    vendasPorCategoria[nomeCategoria] = { quantidade: 0, faturamento: 0 }
                }
                vendasPorCategoria[nomeCategoria].quantidade += item.quantidade
                vendasPorCategoria[nomeCategoria].faturamento += parseFloat(item.valorTotalItem)
            }

            return res.status(200).json(vendasPorCategoria)
        } catch (err) {
            return res.status(500).json({ message: 'Erro ao gerar relatório de vendas.', error: err.message })
        }
    }
}