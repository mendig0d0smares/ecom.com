const { Entrega, Pedido } = require('../models/rel')

module.exports = class EntregaController {
    // POST /entregas
    static async cadastrar(req, res) {
        try {
            const {
                idPedido, cep, logradouro, complemento, bairro,
                localidade, uf, numero, dataEstimada, codigoRastreio, statusEntrega
            } = req.body

            if (!idPedido || !cep || !logradouro || !bairro || !localidade || !uf || !numero) {
                return res.status(400).json({ message: 'Preencha todos os campos obrigatórios de endereço!' })
            }

            const pedidoExiste = await Pedido.findByPk(idPedido)
            if (!pedidoExiste) return res.status(404).json({ message: 'Pedido não encontrado!' })

            const entregaExistente = await Entrega.findOne({ where: { idPedido } })
            if (entregaExistente) {
                return res.status(409).json({ message: 'Este pedido já possui uma entrega cadastrada!' })
            }

            const entrega = await Entrega.create({
                idPedido, cep, logradouro, complemento, bairro,
                localidade, uf, numero, dataEstimada, codigoRastreio, statusEntrega
            })

            return res.status(201).json({ message: 'Entrega cadastrada com sucesso!', entrega })
        } catch (err) {
            return res.status(500).json({ message: 'Erro ao cadastrar entrega.', error: err.message })
        }
    }

    // GET /entregas
    static async listar(req, res) {
        try {
            const entregas = await Entrega.findAll({
                include: [{ model: Pedido, as: 'pedidoEntrega' }]
            })
            return res.status(200).json(entregas)
        } catch (err) {
            return res.status(500).json({ message: 'Erro ao listar entregas.', error: err.message })
        }
    }

    // GET /entregas/:id
    static async buscarPorId(req, res) {
        try {
            const entrega = await Entrega.findByPk(req.params.id, {
                include: [{ model: Pedido, as: 'pedidoEntrega' }]
            })
            if (!entrega) return res.status(404).json({ message: 'Entrega não encontrada!' })
            return res.status(200).json(entrega)
        } catch (err) {
            return res.status(500).json({ message: 'Erro ao buscar entrega.', error: err.message })
        }
    }

    // PUT /entregas/:id
    static async atualizar(req, res) {
        try {
            const {
                cep, logradouro, complemento, bairro, localidade,
                uf, numero, dataEstimada, codigoRastreio, statusEntrega
            } = req.body

            const entrega = await Entrega.findByPk(req.params.id)
            if (!entrega) return res.status(404).json({ message: 'Entrega não encontrada!' })

            if (!cep || !logradouro || !bairro || !localidade || !uf || !numero || !statusEntrega) {
                return res.status(400).json({ message: 'Preencha todos os campos obrigatórios!' })
            }

            await entrega.update({
                cep, logradouro, complemento, bairro, localidade,
                uf, numero, dataEstimada, codigoRastreio, statusEntrega
            })

            return res.status(200).json({ message: 'Entrega atualizada com sucesso!', entrega })
        } catch (err) {
            return res.status(500).json({ message: 'Erro ao atualizar entrega.', error: err.message })
        }
    }

    // PATCH /entregas/:id
    static async atualizarParcial(req, res) {
        try {
            const entrega = await Entrega.findByPk(req.params.id)
            if (!entrega) return res.status(404).json({ message: 'Entrega não encontrada!' })

            await entrega.update(req.body)
            return res.status(200).json({ message: 'Entrega atualizada parcialmente!', entrega })
        } catch (err) {
            return res.status(500).json({ message: 'Erro ao atualizar entrega.', error: err.message })
        }
    }

    // DELETE /entregas/:id
    static async deletar(req, res) {
        try {
            const entrega = await Entrega.findByPk(req.params.id)
            if (!entrega) return res.status(404).json({ message: 'Entrega não encontrada!' })

            await entrega.destroy()
            return res.status(200).json({ message: 'Entrega removida com sucesso!' })
        } catch (err) {
            return res.status(500).json({ message: 'Erro ao remover entrega.', error: err.message })
        }
    }
}