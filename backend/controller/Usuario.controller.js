const bcrypt = require('bcrypt')
const jwt = require('jsonwebtoken')
const { Op } = require('sequelize')
const { Usuario } = require('../models/rel')

function validarCPF(cpf) {
    if (!cpf) return false
    const limpo = cpf.replace(/[^\d]+/g, '')
    if (limpo.length !== 11 || /^(\d)\1+$/.test(limpo)) return false

    let soma = 0
    for (let i = 0; i < 9; i++) soma += parseInt(limpo.charAt(i)) * (10 - i)
    let resto = (soma * 10) % 11
    if (resto === 10 || resto === 11) resto = 0
    if (resto !== parseInt(limpo.charAt(9))) return false

    soma = 0
    for (let i = 0; i < 10; i++) soma += parseInt(limpo.charAt(i)) * (11 - i)
    resto = (soma * 10) % 11
    if (resto === 10 || resto === 11) resto = 0
    if (resto !== parseInt(limpo.charAt(10))) return false

    return true
}

module.exports = class UsuarioController {
    // POST /usuarios
    static async cadastrar(req, res) {
        try {
            const { nome, email, senha, telefone, cpf, identidade, tipo_usuario } = req.body

            if (!nome || !email || !senha || !telefone || !cpf) {
                return res.status(400).json({ message: 'Preencha todos os campos obrigatórios!' })
            }

            if (!validarCPF(cpf)) {
                return res.status(400).json({ message: 'CPF inválido!' })
            }

            const usuarioExistente = await Usuario.findOne({
                where: { [Op.or]: [{ email }, { cpf }] }
            })
            if (usuarioExistente) {
                return res.status(409).json({ message: 'E-mail ou CPF já cadastrado!' })
            }

            const salt = await bcrypt.genSalt(10)
            const senhaHash = await bcrypt.hash(senha, salt)

            const novoUsuario = await Usuario.create({
                nome,
                email,
                senha: senhaHash,
                telefone,
                cpf,
                identidade: identidade || null,
                tipo_usuario: tipo_usuario || 'CLIENTE'
            })

            const { senha: _, ...usuarioSemSenha } = novoUsuario.toJSON()
            return res.status(201).json({ message: 'Usuário cadastrado com sucesso!', usuario: usuarioSemSenha })
        } catch (err) {
            return res.status(500).json({ message: 'Erro ao cadastrar usuário.', error: err.message })
        }
    }

    // POST /login
    static async login(req, res) {
        try {
            const { email, senha } = req.body
            if (!email || !senha) {
                return res.status(400).json({ message: 'E-mail e senha são obrigatórios!' })
            }

            const usuario = await Usuario.findOne({ where: { email } })
            if (!usuario) {
                return res.status(404).json({ message: 'Usuário não encontrado!' })
            }

            const senhaValida = await bcrypt.compare(senha, usuario.senha)
            if (!senhaValida) {
                return res.status(401).json({ message: 'Senha incorreta!' })
            }

            const token = jwt.sign(
                { codUsuario: usuario.codUsuario, tipo_usuario: usuario.tipo_usuario },
                process.env.JWT_SECRET || 'segredo_jwt',
                { expiresIn: '8h' }
            )

            return res.status(200).json({
                message: 'Login realizado com sucesso!',
                token,
                usuario: {
                    codUsuario: usuario.codUsuario,
                    nome: usuario.nome,
                    email: usuario.email,
                    tipo_usuario: usuario.tipo_usuario
                }
            })
        } catch (err) {
            return res.status(500).json({ message: 'Erro ao realizar login.', error: err.message })
        }
    }

    // GET /usuarios
    static async listar(req, res) {
        try {
            const usuarios = await Usuario.findAll({ attributes: { exclude: ['senha'] } })
            return res.status(200).json(usuarios)
        } catch (err) {
            return res.status(500).json({ message: 'Erro ao listar usuários.', error: err.message })
        }
    }

    // GET /usuarios/perfil
    static async perfil(req, res) {
        try {
            const usuario = await Usuario.findByPk(req.usuario.codUsuario, {
                attributes: { exclude: ['senha'] }
            })
            if (!usuario) {
                return res.status(404).json({ message: 'Usuário não encontrado!' })
            }
            return res.status(200).json(usuario)
        } catch (err) {
            return res.status(500).json({ message: 'Erro ao buscar perfil.', error: err.message })
        }
    }

    // GET /usuarios/:id
    static async buscarPorId(req, res) {
        try {
            const usuario = await Usuario.findByPk(req.params.id, {
                attributes: { exclude: ['senha'] }
            })
            if (!usuario) {
                return res.status(404).json({ message: 'Usuário não encontrado!' })
            }
            return res.status(200).json(usuario)
        } catch (err) {
            return res.status(500).json({ message: 'Erro ao buscar usuário.', error: err.message })
        }
    }

    // GET /usuarios/buscar?nome=...
    static async buscarPorNome(req, res) {
        try {
            const { nome } = req.query
            if (!nome) return res.status(400).json({ message: 'Informe o nome para busca.' })

            const usuarios = await Usuario.findAll({
                where: { nome: { [Op.like]: `%${nome}%` } },
                attributes: { exclude: ['senha'] }
            })
            return res.status(200).json(usuarios)
        } catch (err) {
            return res.status(500).json({ message: 'Erro ao buscar usuários por nome.', error: err.message })
        }
    }

    // PUT /usuarios/:id
    static async atualizar(req, res) {
        try {
            const { id } = req.params
            const { nome, email, senha, telefone, cpf, identidade, tipo_usuario } = req.body

            const usuario = await Usuario.findByPk(id)
            if (!usuario) {
                return res.status(404).json({ message: 'Usuário não encontrado!' })
            }

            if (!nome || !email || !telefone || !cpf) {
                return res.status(400).json({ message: 'Preencha todos os campos obrigatórios!' })
            }

            if (!validarCPF(cpf)) {
                return res.status(400).json({ message: 'CPF inválido!' })
            }

            const dadosAtualizados = { nome, email, telefone, cpf, identidade, tipo_usuario }
            if (senha) {
                const salt = await bcrypt.genSalt(10)
                dadosAtualizados.senha = await bcrypt.hash(senha, salt)
            }

            await usuario.update(dadosAtualizados)
            const { senha: _, ...usuarioSemSenha } = usuario.toJSON()
            return res.status(200).json({ message: 'Usuário atualizado com sucesso!', usuario: usuarioSemSenha })
        } catch (err) {
            return res.status(500).json({ message: 'Erro ao atualizar usuário.', error: err.message })
        }
    }

    // PATCH /usuarios/:id
    static async atualizarParcial(req, res) {
        try {
            const { id } = req.params
            const dados = { ...req.body }

            const usuario = await Usuario.findByPk(id)
            if (!usuario) {
                return res.status(404).json({ message: 'Usuário não encontrado!' })
            }

            if (dados.cpf && !validarCPF(dados.cpf)) {
                return res.status(400).json({ message: 'CPF inválido!' })
            }

            if (dados.senha) {
                const salt = await bcrypt.genSalt(10)
                dados.senha = await bcrypt.hash(dados.senha, salt)
            }

            await usuario.update(dados)
            const { senha: _, ...usuarioSemSenha } = usuario.toJSON()
            return res.status(200).json({ message: 'Usuário atualizado parcialmente!', usuario: usuarioSemSenha })
        } catch (err) {
            return res.status(500).json({ message: 'Erro ao atualizar usuário.', error: err.message })
        }
    }

    // DELETE /usuarios/:id
    static async deletar(req, res) {
        try {
            const usuario = await Usuario.findByPk(req.params.id)
            if (!usuario) {
                return res.status(404).json({ message: 'Usuário não encontrado!' })
            }

            await usuario.destroy()
            return res.status(200).json({ message: 'Usuário removido com sucesso!' })
        } catch (err) {
            return res.status(500).json({ message: 'Erro ao remover usuário.', error: err.message })
        }
    }
}