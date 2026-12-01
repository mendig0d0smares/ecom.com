const { Op } = require('sequelize')
const { Estoque, Produto } = require('../models/rel')

module.exports = class EstoqueController {
    // POST /estoque
    static async cadastrar(req, res) {
        try {
            const { idProduto, quantidade_atual, quantidade_minima } = req.body

            if (!idProduto) return res.status(400).json({ message: 'idProduto é obrigatório!' })

            const produtoExiste = await Produto.findByPk(idProduto)
            if (!produtoExiste) return res.status(404).json({ message: 'Produto não encontrado!' })

            const estoqueExistente = await Estoque.findOne({ where: { idProduto } })
            if (estoqueExistente) {
                return res.status(409).json({ message: 'Este produto já possui registro de estoque!' })
            }

            const estoque = await Estoque.create({
                idProduto,
                quantidade_atual: quantidade_atual ?? 0,
                quantidade_minima: quantidade_minima ?? 0
            })
            return res.status(201).json({ message: 'Estoque criado com sucesso!', estoque })
        } catch (err) {
            return res.status(500).json({ message: 'Erro ao cadastrar estoque.', error: err.message })
        }
    }

    // GET /estoque
    static async listar(req, res) {
        try {
            const estoques = await Estoque.findAll({
                include: [{ model: Produto, as: 'produtoEstoque' }]
            })
            return res.status(200).json(estoques)
        } catch (err) {
            return res.status(500).json({ message: 'Erro ao listar estoques.', error: err.message })
        }
    }

    // GET /estoque/:id
    static async buscarPorId(req, res) {
        try {
            const estoque = await Estoque.findByPk(req.params.id, {
                include: [{ model: Produto, as: 'produtoEstoque' }]
            })
            if (!estoque) return res.status(404).json({ message: 'Estoque não encontrado!' })
            return res.status(200).json(estoque)
        } catch (err) {
            return res.status(500).json({ message: 'Erro ao buscar estoque.', error: err.message })
        }
    }

    // GET /estoque/buscar?nome=...
    static async buscarPorNomeProduto(req, res) {
        try {
            const { nome } = req.query
            if (!nome) return res.status(400).json({ message: 'Informe o nome do produto.' })

            const estoques = await Estoque.findAll({
                include: [{
                    model: Produto,
                    as: 'produtoEstoque',
                    where: { nome: { [Op.like]: `%${nome}%` } }
                }]
            })
            return res.status(200).json(estoques)
        } catch (err) {
            return res.status(500).json({ message: 'Erro ao buscar estoque por produto.', error: err.message })
        }
    }

    // PUT /estoque/:id
    static async atualizar(req, res) {
        try {
            const { quantidade_atual, quantidade_minima } = req.body
            const estoque = await Estoque.findByPk(req.params.id)
            if (!estoque) return res.status(404).json({ message: 'Estoque não encontrado!' })

            if (quantidade_atual === undefined || quantidade_minima === undefined) {
                return res.status(400).json({ message: 'quantidade_atual e quantidade_minima são obrigatórios!' })
            }

            await estoque.update({ quantidade_atual, quantidade_minima })
            return res.status(200).json({ message: 'Estoque atualizado com sucesso!', estoque })
        } catch (err) {
            return res.status(500).json({ message: 'Erro ao atualizar estoque.', error: err.message })
        }
    }

    // PATCH /estoque/:id
    static async atualizarParcial(req, res) {
        try {
            const estoque = await Estoque.findByPk(req.params.id)
            if (!estoque) return res.status(404).json({ message: 'Estoque não encontrado!' })

            await estoque.update(req.body)
            return res.status(200).json({ message: 'Estoque atualizado parcialmente!', estoque })
        } catch (err) {
            return res.status(500).json({ message: 'Erro ao atualizar estoque.', error: err.message })
        }
    }

    // DELETE /estoque/:id
    static async deletar(req, res) {
        try {
            const estoque = await Estoque.findByPk(req.params.id)
            if (!estoque) return res.status(404).json({ message: 'Estoque não encontrado!' })

            await estoque.destroy()
            return res.status(200).json({ message: 'Registro de estoque removido!' })
        } catch (err) {
            return res.status(500).json({ message: 'Erro ao remover estoque.', error: err.message })
        }
    }

    // POST /estoque/:id/movimentar  { tipo: 'ENTRADA' | 'SAIDA', quantidade }
    static async movimentar(req, res) {
        try {
            const { tipo, quantidade } = req.body
            const qtd = Number(quantidade)

            if (!['ENTRADA', 'SAIDA'].includes(tipo) || !Number.isInteger(qtd) || qtd <= 0) {
                return res.status(400).json({ message: "Informe tipo ('ENTRADA' ou 'SAIDA') e uma quantidade inteira maior que zero!" })
            }

            const estoque = await Estoque.findByPk(req.params.id)
            if (!estoque) return res.status(404).json({ message: 'Estoque não encontrado!' })

            const atual = estoque.quantidade_atual ?? 0
            if (tipo === 'SAIDA' && qtd > atual) {
                return res.status(400).json({ message: `Saída maior que o estoque atual (${atual})!` })
            }

            await estoque.update({ quantidade_atual: tipo === 'ENTRADA' ? atual + qtd : atual - qtd })
            return res.status(200).json({ message: `${tipo === 'ENTRADA' ? 'Entrada' : 'Saída'} registrada com sucesso!`, estoque })
        } catch (err) {
            return res.status(500).json({ message: 'Erro ao movimentar estoque.', error: err.message })
        }
    }

    // GET /relatorios/estoque
    static async relatorioEstoque(req, res) {
        try {
            const dados = await Estoque.findAll({
                include: [{ model: Produto, as: 'produtoEstoque', attributes: ['nome', 'preco'] }]
            })

            const relatorio = dados.map(item => ({
                produto: item.produtoEstoque?.nome || 'Desconhecido',
                quantidade_atual: item.quantidade_atual,
                quantidade_minima: item.quantidade_minima,
                abaixoDoMinimo: item.quantidade_atual <= item.quantidade_minima
            }))

            return res.status(200).json(relatorio)
        } catch (err) {
            return res.status(500).json({ message: 'Erro ao gerar relatório de estoque.', error: err.message })
        }
    }
}