// =========================================================================
// CRIPTOGRAFIA DE DADOS SENSÍVEIS (CPF)
//  - criptografar/descriptografar: AES-256-GCM (reversível, com IV aleatório)
//  - hashCPF: HMAC-SHA256 determinístico, usado apenas para garantir CPF único
//    e localizar duplicados sem precisar gravar o CPF em texto puro.
// A chave vem de CPF_SECRET (.env). Em produção ela é obrigatória e NÃO pode mudar,
// senão os CPFs já gravados deixam de ser legíveis.
// =========================================================================
require('dotenv').config()
const crypto = require('crypto')

if (!process.env.CPF_SECRET) {
    console.warn('[AVISO] CPF_SECRET não definido: usando chave de desenvolvimento. Defina CPF_SECRET em produção!')
}
const SEGREDO = process.env.CPF_SECRET || 'chave-de-desenvolvimento-troque-em-producao'
const CHAVE = crypto.scryptSync(SEGREDO, 'voltride-cpf', 32)
const PREFIXO = 'enc'

function criptografar(texto) {
    const iv = crypto.randomBytes(12)
    const cipher = crypto.createCipheriv('aes-256-gcm', CHAVE, iv)
    const dados = Buffer.concat([cipher.update(String(texto), 'utf8'), cipher.final()])
    const tag = cipher.getAuthTag()
    return [PREFIXO, iv.toString('hex'), tag.toString('hex'), dados.toString('hex')].join(':')
}

function descriptografar(valor) {
    if (!valor || !String(valor).startsWith(PREFIXO + ':')) return valor // valor antigo (sem criptografia)
    try {
        const [, iv, tag, dados] = String(valor).split(':')
        const decipher = crypto.createDecipheriv('aes-256-gcm', CHAVE, Buffer.from(iv, 'hex'))
        decipher.setAuthTag(Buffer.from(tag, 'hex'))
        return Buffer.concat([decipher.update(Buffer.from(dados, 'hex')), decipher.final()]).toString('utf8')
    } catch {
        return null // chave errada ou dado adulterado
    }
}

function hashCPF(cpf) {
    const limpo = String(cpf).replace(/\D/g, '')
    return crypto.createHmac('sha256', CHAVE).update(limpo).digest('hex')
}

function formatarCPF(cpf) {
    const l = String(cpf).replace(/\D/g, '')
    return `${l.slice(0, 3)}.${l.slice(3, 6)}.${l.slice(6, 9)}-${l.slice(9, 11)}`
}

module.exports = { criptografar, descriptografar, hashCPF, formatarCPF }
