// Popula o banco com um administrador, categorias, motos elétricas e estoque.
// Uso: npm run sync   (cria as tabelas)  ->  npm run seed
// É seguro rodar mais de uma vez: usa findOrCreate e não duplica registros.
require('dotenv').config()
const bcrypt = require('bcrypt')
const conn = require('./db/conn')
const { Usuario, Categoria, Produto, Estoque } = require('./models/rel')

const ADMIN = {
    nome: 'Administrador',
    email: 'admin@voltride.com',
    senha: 'Admin@123',
    telefone: '(48) 99999-0000',
    cpf: '529.982.247-25', // CPF válido (apenas para testes)
    cep: '88010-000',
    logradouro: 'Rua Felipe Schmidt',
    bairro: 'Centro',
    localidade: 'Florianópolis',
    uf: 'SC',
    numero: '100'
}

const CATEGORIAS = [
    { nome: 'Scooters Elétricas', descricao: 'Praticidade e conforto para o dia a dia na cidade.' },
    { nome: 'Motos Urbanas', descricao: 'Motos elétricas com autonomia e potência para deslocamentos diários.' },
    { nome: 'Motos Esportivas', descricao: 'Alta performance, aceleração instantânea e design arrojado.' },
    { nome: 'Off-Road', descricao: 'Motos elétricas para trilhas e terrenos acidentados.' }
]

// [categoria, nome, descricao, preco, estoque, estoqueMinimo]
const PRODUTOS = [
    ['Scooters Elétricas', 'Volt City 2000', 'Scooter urbana com motor de 2000W, autonomia de até 90 km e bateria removível de lítio.', 12990, 12, 3],
    ['Scooters Elétricas', 'Volt Lite 1200', 'Compacta e leve, ideal para trajetos curtos. Autonomia de 60 km e recarga completa em 4 horas.', 8990, 20, 5],
    ['Motos Urbanas', 'Zeta Commuter 3000', 'Motor de 3000W, velocidade máxima de 80 km/h, freios ABS e painel digital.', 18990, 8, 2],
    ['Motos Urbanas', 'Zeta Delivery 4000', 'Reforçada para entregas: baú integrado, autonomia de 120 km e bateria dupla.', 22900, 6, 2],
    ['Motos Esportivas', 'Raio GT 8000', 'Aceleração de 0 a 100 km/h em 3,9 s, autonomia de 180 km e modos de pilotagem.', 49900, 4, 1],
    ['Motos Esportivas', 'Raio Sport 6000', 'Esportiva de entrada com 6000W, suspensão ajustável e frenagem regenerativa.', 34900, 5, 1],
    ['Off-Road', 'Trilha X 5000', 'Suspensão de longo curso, pneus off-road e 5000W de potência para trilhas.', 27900, 3, 1],
    ['Off-Road', 'Trilha Mini 2500', 'Versão leve para iniciantes em trilhas, com bateria de troca rápida.', 15900, 0, 2] // sem estoque, para testar o bloqueio
]

async function seed() {
    try {
        await conn.sync()

        const [admin, criado] = await Usuario.findOrCreate({
            where: { email: ADMIN.email },
            defaults: { ...ADMIN, senha: await bcrypt.hash(ADMIN.senha, 10), tipo_usuario: 'ADMIN' }
        })
        console.log(criado ? `Admin criado: ${admin.email} / ${ADMIN.senha}` : 'Admin já existia.')

        const mapaCategorias = {}
        for (const c of CATEGORIAS) {
            const [cat] = await Categoria.findOrCreate({ where: { nome: c.nome }, defaults: c })
            mapaCategorias[c.nome] = cat.codCategoria
        }

        for (const [categoria, nome, descricao, preco, qtd, minimo] of PRODUTOS) {
            const [produto] = await Produto.findOrCreate({
                where: { nome },
                defaults: { idCategoria: mapaCategorias[categoria], nome, descricao, preco, ativo: true }
            })
            await Estoque.findOrCreate({
                where: { idProduto: produto.codProduto },
                defaults: { idProduto: produto.codProduto, quantidade_atual: qtd, quantidade_minima: minimo }
            })
        }

        console.log('Seed concluído: categorias, motos e estoque cadastrados.')
    } catch (err) {
        console.error('Erro ao executar o seed:', err)
    } finally {
        await conn.close()
    }
}

seed()
