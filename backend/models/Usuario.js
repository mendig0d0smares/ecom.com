const { DataTypes } = require('sequelize')
const db = require('../db/conn')
const { criptografar, descriptografar, hashCPF, formatarCPF } = require('../utils/cripto')

const Usuario = db.define('usuario', {
    codUsuario: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        autoIncrement: true
    },
    nome: {
        type: DataTypes.STRING(80),
        allowNull: false
    },
    email: {
        type: DataTypes.STRING(100),
        allowNull: false,
        unique: true
    },
    senha: {
        type: DataTypes.STRING(255), 
        allowNull: false 
    },
    telefone: {
        type: DataTypes.STRING(20),
        allowNull: false
    },
    // CPF guardado CRIPTOGRAFADO (AES-256-GCM). Ao ler, o valor volta descriptografado.
    cpf: {
        type: DataTypes.STRING(255),
        allowNull: false,
        set(valor) {
            this.setDataValue('cpf', criptografar(formatarCPF(valor)))
            this.setDataValue('cpfHash', hashCPF(valor))
        },
        get() {
            return descriptografar(this.getDataValue('cpf'))
        }
    },
    // Índice cego (HMAC do CPF): garante CPF único sem expor o número. Nunca é retornado pela API.
    cpfHash: {
        type: DataTypes.STRING(64),
        allowNull: false,
        unique: true,
        get() {
            return undefined
        }
    },
    identidade: {
        type: DataTypes.STRING(20),
        allowNull: true
    },
    cep: {
        type: DataTypes.STRING(9),
        allowNull: true
    },
    logradouro: {
        type: DataTypes.STRING(70),
        allowNull: true
    },
    complemento: {
        type: DataTypes.STRING(100),
        allowNull: true
    },
    bairro: {
        type: DataTypes.STRING(70),
        allowNull: true
    },
    localidade: {
        type: DataTypes.STRING(70),
        allowNull: true
    },
    uf: {
        type: DataTypes.STRING(2),
        allowNull: true
    },
    numero: {
        type: DataTypes.STRING(12),
        allowNull: true
    },
    tipo_usuario: {
        type: DataTypes.ENUM('CLIENTE', 'ADMIN'),
        allowNull: false,
        defaultValue: 'CLIENTE'
    }
}, {
    timestamps: false, 
    tableName: 'usuarios'
})

module.exports = Usuario