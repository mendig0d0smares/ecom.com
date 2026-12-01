const { Op } = require('sequelize')
const { Produto, Categoria, Estoque } = require('../models/rel')

module.exports = class ProdutoController {
    // POST /produtos
    static async cadastrar(req, res) {
        try {
            const { idCategoria, nome, descricao, preco, imagem_url, ativo } = req.body

            if (!idCategoria || !nome || preco === undefined) {
                return res.status(400).json({ message: 'Categoria, nome e preço são obrigatórios!' })
            }

            const categoriaExiste = await Categoria.findByPk(idCategoria)
            if (!categoriaExiste) {
                return res.status(404).json({ message: 'Categoria informada não existe!' })
            }

            const produto = await Produto.create({
                idCategoria,
                nome,
                descricao,
                preco,
                imagem_url,
                ativo: ativo !== undefined ? ativo : true
            })

            return res.status(201).json({ message: 'Produto cadastrado com sucesso!', produto })
        } catch (err) {
            return res.status(500).json({ message: 'Erro ao cadastrar produto.', error: err.message })
        }
    }

    // GET /produtos
    static async listar(req, res) {
        try {
            const produtos = await Produto.findAll({
                include: [
                    { model: Categoria, as: 'categoriaProduto' },
                    { model: Estoque, as: 'estoqueProduto' }
                ]
            })
            return res.status(200).json(produtos)
        } catch (err) {
            return res.status(500).json({ message: 'Erro ao listar produtos.', error: err.message })
        }
    }

    // GET /produtos/:id
    static async buscarPorId(req, res) {
        try {
            const produto = await Produto.findByPk(req.params.id, {
                include: [
                    { model: Categoria, as: 'categoriaProduto' },
                    { model: Estoque, as: 'estoqueProduto' }
                ]
            })
            if (!produto) return res.status(404).json({ message: 'Produto não encontrado!' })
            return res.status(200).json(produto)
        } catch (err) {
            return res.status(500).json({ message: 'Erro ao buscar produto.', error: err.message })
        }
    }

    // GET /produtos/buscar?nome=...&idCategoria=...
    static async buscarPorNome(req, res) {
        try {
            const { nome, idCategoria } = req.query
            const where = {}

            if (nome) where.nome = { [Op.like]: `%${nome}%` }
            if (idCategoria) where.idCategoria = idCategoria

            const produtos = await Produto.findAll({
                where,
                include: [
                    { model: Categoria, as: 'categoriaProduto' },
                    { model: Estoque, as: 'estoqueProduto' }
                ]
            })
            return res.status(200).json(produtos)
        } catch (err) {
            return res.status(500).json({ message: 'Erro ao buscar produtos.', error: err.message })
        }
    }

    // PUT /produtos/:id
    static async atualizar(req, res) {
        try {
            const { idCategoria, nome, descricao, preco, imagem_url, ativo } = req.body
            const produto = await Produto.findByPk(req.params.id)
            if (!produto) return res.status(404).json({ message: 'Produto não encontrado!' })

            if (!idCategoria || !nome || preco === undefined) {
                return res.status(400).json({ message: 'Categoria, nome e preço são obrigatórios!' })
            }

            const categoriaExiste = await Categoria.findByPk(idCategoria)
            if (!categoriaExiste) return res.status(404).json({ message: 'Categoria não encontrada!' })

            await produto.update({ idCategoria, nome, descricao, preco, imagem_url, ativo })
            return res.status(200).json({ message: 'Produto atualizado com sucesso!', produto })
        } catch (err) {
            return res.status(500).json({ message: 'Erro ao atualizar produto.', error: err.message })
        }
    }

    // PATCH /produtos/:id
    static async atualizarParcial(req, res) {
        try {
            const produto = await Produto.findByPk(req.params.id)
            if (!produto) return res.status(404).json({ message: 'Produto não encontrado!' })

            if (req.body.idCategoria) {
                const categoriaExiste = await Categoria.findByPk(req.body.idCategoria)
                if (!categoriaExiste) return res.status(404).json({ message: 'Categoria não encontrada!' })
            }

            await produto.update(req.body)
            return res.status(200).json({ message: 'Produto atualizado parcialmente!', produto })
        } catch (err) {
            return res.status(500).json({ message: 'Erro ao atualizar produto.', error: err.message })
        }
    }

    // DELETE /produtos/:id
    static async deletar(req, res) {
        try {
            const produto = await Produto.findByPk(req.params.id)
            if (!produto) return res.status(404).json({ message: 'Produto não encontrado!' })

            await produto.destroy()
            return res.status(200).json({ message: 'Produto removido com sucesso!' })
        } catch (err) {
            return res.status(500).json({ message: 'Erro ao remover produto.', error: err.message })
        }
    }
}