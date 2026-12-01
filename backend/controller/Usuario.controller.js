const bcrypt = require('bcrypt')
const jwt = require('jsonwebtoken')
const { Op } = require('sequelize')
const { Usuario } = require('../models/rel')
const { hashCPF } = require('../utils/cripto')

const CAMPOS_ENDERECO = ['cep', 'logradouro', 'complemento', 'bairro', 'localidade', 'uf', 'numero']

function validarCPF(cpf) {
    if (!cpf) return false
    const limpo = String(cpf).replace(/[^\d]+/g, '')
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

// Padroniza o CPF como 000.000.000-00 (garante a unicidade independente da máscara enviada)
function formatarCPF(cpf) {
    const l = String(cpf).replace(/\D/g, '')
    return `${l.slice(0, 3)}.${l.slice(3, 6)}.${l.slice(6, 9)}-${l.slice(9, 11)}`
}

function ehAdmin(req) {
    return req.usuario?.tipo_usuario === 'ADMIN'
}

// Cliente só mexe nos próprios dados; administrador mexe em qualquer um
function podeAcessar(req, id) {
    return ehAdmin(req) || String(req.usuario?.codUsuario) === String(id)
}

// Verifica se já existe outro usuário com o mesmo e-mail ou CPF
async function buscarConflito(email, cpf, idIgnorar) {
    const condicoes = []
    if (email) condicoes.push({ email })
    if (cpf) condicoes.push({ cpfHash: hashCPF(cpf) })
    if (condicoes.length === 0) return null

    const where = { [Op.or]: condicoes }
    if (idIgnorar) where.codUsuario = { [Op.ne]: idIgnorar }
    return Usuario.findOne({ where })
}

function extrairEndereco(body) {
    const endereco = {}
    for (const campo of CAMPOS_ENDERECO) {
        if (body[campo] !== undefined) endereco[campo] = body[campo] === '' ? null : body[campo]
    }
    return endereco
}

module.exports = class UsuarioController {
    // POST /usuarios  (público: sempre cria CLIENTE)
    static async cadastrar(req, res) {
        try {
            const { nome, email, senha, telefone, cpf, identidade } = req.body

            if (!nome || !email || !senha || !telefone || !cpf) {
                return res.status(400).json({ message: 'Preencha todos os campos obrigatórios!' })
            }

            const { cep, logradouro, bairro, localidade, uf, numero } = req.body
            if (!cep || !logradouro || !bairro || !localidade || !uf || !numero) {
                return res.status(400).json({ message: 'O preenchimento do endereço é obrigatório!' })
            }

            if (String(senha).length < 6) {
                return res.status(400).json({ message: 'A senha deve ter pelo menos 6 caracteres!' })
            }

            if (!validarCPF(cpf)) {
                return res.status(400).json({ message: 'CPF inválido!' })
            }

            const cpfFormatado = formatarCPF(cpf)

            const usuarioExistente = await buscarConflito(email, cpfFormatado)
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
                cpf: cpfFormatado,
                identidade: identidade || null,
                ...extrairEndereco(req.body),
                // Segurança: o tipo nunca vem do corpo da requisição pública.
                // Administradores são criados pelo seed.js ou por outro ADMIN (PUT/PATCH).
                tipo_usuario: 'CLIENTE'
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
            // Mesma resposta para e-mail inexistente e senha errada (evita descobrir e-mails cadastrados)
            if (!usuario) {
                return res.status(401).json({ message: 'E-mail ou senha incorretos!' })
            }

            const senhaValida = await bcrypt.compare(senha, usuario.senha)
            if (!senhaValida) {
                return res.status(401).json({ message: 'E-mail ou senha incorretos!' })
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

    // GET /usuarios (admin)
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
            if (!podeAcessar(req, req.params.id)) {
                return res.status(403).json({ message: 'Você só pode acessar os seus próprios dados!' })
            }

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

    // GET /usuarios/buscar?nome=... (admin)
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

            if (!podeAcessar(req, id)) {
                return res.status(403).json({ message: 'Você só pode alterar os seus próprios dados!' })
            }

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

            const cpfFormatado = formatarCPF(cpf)
            const conflito = await buscarConflito(email, cpfFormatado, usuario.codUsuario)
            if (conflito) {
                return res.status(409).json({ message: 'E-mail ou CPF já pertence a outro usuário!' })
            }

            const dadosAtualizados = {
                nome, email, telefone,
                cpf: cpfFormatado,
                identidade: identidade || null,
                ...extrairEndereco(req.body)
            }

            // Somente ADMIN pode alterar o tipo de usuário
            if (tipo_usuario !== undefined && ehAdmin(req)) {
                dadosAtualizados.tipo_usuario = tipo_usuario
            }

            if (senha) {
                if (String(senha).length < 6) {
                    return res.status(400).json({ message: 'A senha deve ter pelo menos 6 caracteres!' })
                }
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

            if (!podeAcessar(req, id)) {
                return res.status(403).json({ message: 'Você só pode alterar os seus próprios dados!' })
            }

            const usuario = await Usuario.findByPk(id)
            if (!usuario) {
                return res.status(404).json({ message: 'Usuário não encontrado!' })
            }

            // Lista de campos permitidos (o resto é ignorado)
            const permitidos = ['nome', 'email', 'telefone', 'cpf', 'identidade', 'senha', ...CAMPOS_ENDERECO]
            if (ehAdmin(req)) permitidos.push('tipo_usuario')

            const dados = {}
            for (const campo of permitidos) {
                if (req.body[campo] !== undefined) dados[campo] = req.body[campo]
            }

            if (Object.keys(dados).length === 0) {
                return res.status(400).json({ message: 'Nenhum campo válido informado para atualização!' })
            }

            if (dados.cpf) {
                if (!validarCPF(dados.cpf)) {
                    return res.status(400).json({ message: 'CPF inválido!' })
                }
                dados.cpf = formatarCPF(dados.cpf)
            }

            if (dados.email || dados.cpf) {
                const conflito = await buscarConflito(dados.email, dados.cpf, usuario.codUsuario)
                if (conflito) {
                    return res.status(409).json({ message: 'E-mail ou CPF já pertence a outro usuário!' })
                }
            }

            if (dados.senha) {
                if (String(dados.senha).length < 6) {
                    return res.status(400).json({ message: 'A senha deve ter pelo menos 6 caracteres!' })
                }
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

    // DELETE /usuarios/:id (admin)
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
