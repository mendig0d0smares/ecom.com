const { ItemPedido, Pedido, Produto } = require('../models/rel')

module.exports = class ItemPedidoController {
    // POST /itens-pedido
    static async cadastrar(req, res) {
        try {
            const { idPedido, idProduto, quantidade } = req.body

            if (!idPedido || !idProduto || !quantidade) {
                return res.status(400).json({ message: 'idPedido, idProduto e quantidade são obrigatórios!' })
            }

            const pedido = await Pedido.findByPk(idPedido)
            if (!pedido) return res.status(404).json({ message: 'Pedido não encontrado!' })

            const produto = await Produto.findByPk(idProduto)
            if (!produto) return res.status(404).json({ message: 'Produto não encontrado!' })

            const precoUnitario = parseFloat(produto.preco)
            const valorTotalItem = precoUnitario * quantidade

            const item = await ItemPedido.create({
                idPedido,
                idProduto,
                quantidade,
                precoUnitario,
                valorTotalItem
            })

            return res.status(201).json({ message: 'Item adicionado ao pedido!', item })
        } catch (err) {
            return res.status(500).json({ message: 'Erro ao cadastrar item do pedido.', error: err.message })
        }
    }

    // GET /itens-pedido
    static async listar(req, res) {
        try {
            const itens = await ItemPedido.findAll({
                include: [
                    { model: Produto, as: 'produtoItem' },
                    { model: Pedido, as: 'pedidoItem' }
                ]
            })
            return res.status(200).json(itens)
        } catch (err) {
            return res.status(500).json({ message: 'Erro ao listar itens de pedido.', error: err.message })
        }
    }

    // GET /itens-pedido/:id
    static async buscarPorId(req, res) {
        try {
            const item = await ItemPedido.findByPk(req.params.id, {
                include: [{ model: Produto, as: 'produtoItem' }]
            })
            if (!item) return res.status(404).json({ message: 'Item de pedido não encontrado!' })
            return res.status(200).json(item)
        } catch (err) {
            return res.status(500).json({ message: 'Erro ao buscar item de pedido.', error: err.message })
        }
    }

    // PUT /itens-pedido/:id
    static async atualizar(req, res) {
        try {
            const { quantidade, precoUnitario } = req.body
            const item = await ItemPedido.findByPk(req.params.id)
            if (!item) return res.status(404).json({ message: 'Item de pedido não encontrado!' })

            if (!quantidade || !precoUnitario) {
                return res.status(400).json({ message: 'quantidade e precoUnitario são obrigatórios!' })
            }

            const valorTotalItem = parseFloat(precoUnitario) * quantidade
            await item.update({ quantidade, precoUnitario, valorTotalItem })
            return res.status(200).json({ message: 'Item atualizado!', item })
        } catch (err) {
            return res.status(500).json({ message: 'Erro ao atualizar item.', error: err.message })
        }
    }

    // PATCH /itens-pedido/:id
    static async atualizarParcial(req, res) {
        try {
            const item = await ItemPedido.findByPk(req.params.id)
            if (!item) return res.status(404).json({ message: 'Item de pedido não encontrado!' })

            const quantidade = req.body.quantidade ?? item.quantidade
            const precoUnitario = req.body.precoUnitario ?? item.precoUnitario
            const valorTotalItem = parseFloat(precoUnitario) * quantidade

            await item.update({ ...req.body, valorTotalItem })
            return res.status(200).json({ message: 'Item atualizado parcialmente!', item })
        } catch (err) {
            return res.status(500).json({ message: 'Erro ao atualizar item.', error: err.message })
        }
    }

    // DELETE /itens-pedido/:id
    static async deletar(req, res) {
        try {
            const item = await ItemPedido.findByPk(req.params.id)
            if (!item) return res.status(404).json({ message: 'Item de pedido não encontrado!' })

            await item.destroy()
            return res.status(200).json({ message: 'Item removido com sucesso!' })
        } catch (err) {
            return res.status(500).json({ message: 'Erro ao remover item.', error: err.message })
        }
    }
}