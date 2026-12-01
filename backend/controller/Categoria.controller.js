const { Op } = require('sequelize')
const { Categoria, Produto } = require('../models/rel')

module.exports = class CategoriaController {
    // POST /categorias
    static async cadastrar(req, res) {
        try {
            const { nome, descricao } = req.body
            if (!nome) return res.status(400).json({ message: 'O nome da categoria é obrigatório!' })

            const existente = await Categoria.findOne({ where: { nome } })
            if (existente) {
                return res.status(409).json({ message: 'Categoria já cadastrada!' })
            }

            const categoria = await Categoria.create({ nome, descricao })
            return res.status(201).json({ message: 'Categoria cadastrada com sucesso!', categoria })
        } catch (err) {
            return res.status(500).json({ message: 'Erro ao cadastrar categoria.', error: err.message })
        }
    }

    // GET /categorias
    static async listar(req, res) {
        try {
            const categorias = await Categoria.findAll()
            return res.status(200).json(categorias)
        } catch (err) {
            return res.status(500).json({ message: 'Erro ao listar categorias.', error: err.message })
        }
    }

    // GET /categorias/:id
    static async buscarPorId(req, res) {
        try {
            const categoria = await Categoria.findByPk(req.params.id, {
                include: [{ model: Produto, as: 'produtosCategoria' }]
            })
            if (!categoria) return res.status(404).json({ message: 'Categoria não encontrada!' })
            return res.status(200).json(categoria)
        } catch (err) {
            return res.status(500).json({ message: 'Erro ao buscar categoria.', error: err.message })
        }
    }

    // GET /categorias/buscar?nome=...
    static async buscarPorNome(req, res) {
        try {
            const { nome } = req.query
            if (!nome) return res.status(400).json({ message: 'Informe o nome da categoria.' })

            const categorias = await Categoria.findAll({
                where: { nome: { [Op.like]: `%${nome}%` } }
            })
            return res.status(200).json(categorias)
        } catch (err) {
            return res.status(500).json({ message: 'Erro ao buscar categorias.', error: err.message })
        }
    }

    // PUT /categorias/:id
    static async atualizar(req, res) {
        try {
            const { nome, descricao } = req.body
            const categoria = await Categoria.findByPk(req.params.id)
            if (!categoria) return res.status(404).json({ message: 'Categoria não encontrada!' })
            if (!nome) return res.status(400).json({ message: 'O nome é obrigatório!' })

            await categoria.update({ nome, descricao })
            return res.status(200).json({ message: 'Categoria atualizada!', categoria })
        } catch (err) {
            return res.status(500).json({ message: 'Erro ao atualizar categoria.', error: err.message })
        }
    }

    // PATCH /categorias/:id
    static async atualizarParcial(req, res) {
        try {
            const categoria = await Categoria.findByPk(req.params.id)
            if (!categoria) return res.status(404).json({ message: 'Categoria não encontrada!' })

            await categoria.update(req.body)
            return res.status(200).json({ message: 'Categoria atualizada parcialmente!', categoria })
        } catch (err) {
            return res.status(500).json({ message: 'Erro ao atualizar categoria.', error: err.message })
        }
    }

    // DELETE /categorias/:id
    static async deletar(req, res) {
        try {
            const categoria = await Categoria.findByPk(req.params.id)
            if (!categoria) return res.status(404).json({ message: 'Categoria não encontrada!' })

            await categoria.destroy()
            return res.status(200).json({ message: 'Categoria removida com sucesso!' })
        } catch (err) {
            return res.status(500).json({ message: 'Erro ao remover categoria (verifique se há produtos vinculados).', error: err.message })
        }
    }
}