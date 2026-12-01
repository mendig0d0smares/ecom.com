const conn = require('../db/conn')
const { Pedido, ItemPedido, Produto, Estoque, Entrega, Usuario, Categoria } = require('../models/rel')
const { percentualDesconto, calcularFrete, arredondar } = require('../utils/regras')
const { Op } = require('sequelize')

const STATUS_VALIDOS = ['PENDENTE_PAGAMENTO', 'PAGO', 'ENVIADO', 'ENTREGUE', 'CANCELADO']

// Erro de regra de negócio: interrompe a transação e responde com o status informado
class ErroNegocio extends Error {
    constructor(status, message) {
        super(message)
        this.status = status
    }
}

const INCLUDE_COMPLETO = [
    { model: Usuario, as: 'usuarioPedido', attributes: ['codUsuario', 'nome', 'email'] },
    { model: ItemPedido, as: 'itensPedido', include: [{ model: Produto, as: 'produtoItem' }] },
    { model: Entrega, as: 'entregaPedido' }
]

// Devolve ao estoque as quantidades de um pedido (usado no cancelamento)
async function devolverEstoque(idPedido, t) {
    const itens = await ItemPedido.findAll({ where: { idPedido }, transaction: t })
    for (const item of itens) {
        const estoque = await Estoque.findOne({
            where: { idProduto: item.idProduto },
            transaction: t,
            lock: t.LOCK.UPDATE
        })
        if (estoque) {
            await estoque.update(
                { quantidade_atual: (estoque.quantidade_atual ?? 0) + item.quantidade },
                { transaction: t }
            )
        }
    }
}

// Atualiza o pedido; se o status virar CANCELADO, o estoque é devolvido
async function alterarPedido(pedido, dados) {
    if (dados.status !== undefined && !STATUS_VALIDOS.includes(dados.status)) {
        throw new ErroNegocio(400, `Status inválido! Use: ${STATUS_VALIDOS.join(', ')}`)
    }

    const t = await conn.transaction()
    try {
        if (dados.status && dados.status !== pedido.status) {
            if (pedido.status === 'CANCELADO') {
                throw new ErroNegocio(409, 'Pedido cancelado não pode ser reaberto!')
            }
            if (dados.status === 'CANCELADO') {
                await devolverEstoque(pedido.codPedido, t)
            }
        }
        await pedido.update(dados, { transaction: t })
        await t.commit()
    } catch (err) {
        await t.rollback()
        throw err
    }
}

function responderErro(res, err, mensagemPadrao) {
    if (err instanceof ErroNegocio) {
        return res.status(err.status).json({ message: err.message })
    }
    return res.status(500).json({ message: mensagemPadrao, error: err.message })
}

module.exports = class PedidoController {
    // POST /pedidos  (checkout)
    // body: { itens: [{ idProduto, quantidade }], entrega: { cep, logradouro, complemento, bairro, localidade, uf, numero } }
    static async cadastrar(req, res) {
        const t = await conn.transaction()
        try {
            // O comprador é sempre o usuário do token (não aceita idUsuario no corpo)
            const idUsuario = req.usuario.codUsuario
            const { itens, entrega } = req.body

            if (!itens || !Array.isArray(itens) || itens.length === 0) {
                throw new ErroNegocio(400, 'Os itens do pedido são obrigatórios!')
            }

            if (!entrega || !entrega.cep || !entrega.logradouro || !entrega.bairro
                || !entrega.localidade || !entrega.uf || !entrega.numero) {
                throw new ErroNegocio(400, 'O endereço de entrega é obrigatório!')
            }

            const usuarioExiste = await Usuario.findByPk(idUsuario, { transaction: t })
            if (!usuarioExiste) throw new ErroNegocio(404, 'Usuário não encontrado!')

            // Valida e agrupa itens repetidos do mesmo produto
            const quantidades = new Map()
            for (const item of itens) {
                const qtd = Number(item.quantidade)
                if (!item.idProduto || !Number.isInteger(qtd) || qtd <= 0) {
                    throw new ErroNegocio(400, 'Cada item precisa de idProduto e quantidade inteira maior que zero!')
                }
                quantidades.set(item.idProduto, (quantidades.get(item.idProduto) || 0) + qtd)
            }

            let valorBruto = 0
            let quantidadeTotal = 0
            const itensPreparados = []

            for (const [idProduto, quantidade] of quantidades) {
                const produto = await Produto.findByPk(idProduto, { transaction: t })
                if (!produto) throw new ErroNegocio(404, `Produto ID ${idProduto} não encontrado!`)
                if (!produto.ativo) throw new ErroNegocio(400, `O produto "${produto.nome}" não está disponível!`)

                // Trava a linha do estoque para evitar vendas simultâneas acima do disponível
                const estoque = await Estoque.findOne({
                    where: { idProduto },
                    transaction: t,
                    lock: t.LOCK.UPDATE
                })

                const disponivel = estoque ? (estoque.quantidade_atual ?? 0) : 0
                if (!estoque || disponivel <= 0 || disponivel < quantidade) {
                    throw new ErroNegocio(
                        400,
                        `Estoque insuficiente para o produto "${produto.nome}". Disponível: ${disponivel}`
                    )
                }

                await estoque.update({ quantidade_atual: disponivel - quantidade }, { transaction: t })

                const precoUnitario = parseFloat(produto.preco)
                const valorTotalItem = arredondar(precoUnitario * quantidade)
                valorBruto += valorTotalItem
                quantidadeTotal += quantidade

                itensPreparados.push({ idProduto: produto.codProduto, quantidade, precoUnitario, valorTotalItem })
            }

            // Regras de desconto e frete (sempre calculadas no servidor)
            valorBruto = arredondar(valorBruto)
            const valorDesconto = arredondar(valorBruto * percentualDesconto(quantidadeTotal) / 100)
            const valorSubtotal = arredondar(valorBruto - valorDesconto)
            const valorFrete = calcularFrete(valorSubtotal, entrega.uf)
            const valorTotal = arredondar(valorSubtotal + valorFrete)

            const pedido = await Pedido.create({
                idUsuario,
                valorSubtotal,
                valorDesconto,
                valorFrete,
                valorTotal,
                status: 'PENDENTE_PAGAMENTO'
            }, { transaction: t })

            for (const item of itensPreparados) {
                await ItemPedido.create({ idPedido: pedido.codPedido, ...item }, { transaction: t })
            }

            await Entrega.create({
                idPedido: pedido.codPedido,
                cep: entrega.cep,
                logradouro: entrega.logradouro,
                complemento: entrega.complemento || null,
                bairro: entrega.bairro,
                localidade: entrega.localidade,
                uf: String(entrega.uf).toUpperCase(),
                numero: entrega.numero
            }, { transaction: t })

            await t.commit()
            return res.status(201).json({ message: 'Pedido finalizado com sucesso!', pedido })
        } catch (err) {
            await t.rollback()
            return responderErro(res, err, 'Erro ao finalizar pedido.')
        }
    }

    // GET /pedidos (admin)
    static async listar(req, res) {
        try {
            const pedidos = await Pedido.findAll({
                include: INCLUDE_COMPLETO,
                order: [['dataPedido', 'DESC']]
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

    // GET /pedidos/:id (dono do pedido ou admin)
    static async buscarPorId(req, res) {
        try {
            const pedido = await Pedido.findByPk(req.params.id, { include: INCLUDE_COMPLETO })
            if (!pedido) return res.status(404).json({ message: 'Pedido não encontrado!' })

            const admin = req.usuario?.tipo_usuario === 'ADMIN'
            if (!admin && pedido.idUsuario !== req.usuario.codUsuario) {
                return res.status(403).json({ message: 'Você só pode consultar os seus próprios pedidos!' })
            }

            return res.status(200).json(pedido)
        } catch (err) {
            return res.status(500).json({ message: 'Erro ao buscar pedido.', error: err.message })
        }
    }

    // PUT /pedidos/:id (admin)
    static async atualizar(req, res) {
        try {
            const { status, valorSubtotal, valorDesconto, valorFrete, valorTotal } = req.body
            const pedido = await Pedido.findByPk(req.params.id)
            if (!pedido) return res.status(404).json({ message: 'Pedido não encontrado!' })

            if (!status) return res.status(400).json({ message: 'O status é obrigatório!' })

            const dados = { status }
            if (valorSubtotal !== undefined) dados.valorSubtotal = valorSubtotal
            if (valorDesconto !== undefined) dados.valorDesconto = valorDesconto
            if (valorFrete !== undefined) dados.valorFrete = valorFrete
            if (valorTotal !== undefined) dados.valorTotal = valorTotal

            await alterarPedido(pedido, dados)
            return res.status(200).json({ message: 'Pedido atualizado com sucesso!', pedido })
        } catch (err) {
            return responderErro(res, err, 'Erro ao atualizar pedido.')
        }
    }

    // PATCH /pedidos/:id (admin)
    static async atualizarParcial(req, res) {
        try {
            const pedido = await Pedido.findByPk(req.params.id)
            if (!pedido) return res.status(404).json({ message: 'Pedido não encontrado!' })

            const permitidos = ['status', 'valorSubtotal', 'valorDesconto', 'valorFrete', 'valorTotal']
            const dados = {}
            for (const campo of permitidos) {
                if (req.body[campo] !== undefined) dados[campo] = req.body[campo]
            }
            if (Object.keys(dados).length === 0) {
                return res.status(400).json({ message: 'Nenhum campo válido informado para atualização!' })
            }

            await alterarPedido(pedido, dados)
            return res.status(200).json({ message: 'Pedido atualizado parcialmente!', pedido })
        } catch (err) {
            return responderErro(res, err, 'Erro ao atualizar pedido.')
        }
    }

    // DELETE /pedidos/:id (admin)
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

    // GET /relatorios/vendas  (vendas por categoria, ignora pedidos cancelados)
    static async relatorioVendas(req, res) {
        try {
            const itens = await ItemPedido.findAll({
                include: [
                    {
                        model: Pedido,
                        as: 'pedidoItem',
                        attributes: ['codPedido', 'status'],
                        where: { status: { [Op.ne]: 'CANCELADO' } }
                    },
                    {
                        model: Produto,
                        as: 'produtoItem',
                        include: [{ model: Categoria, as: 'categoriaProduto' }]
                    }
                ]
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
