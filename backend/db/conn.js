require('dotenv').config() // Carrega as variáveis de ambiente
const { Sequelize } = require('sequelize')

// No Railway basta definir MYSQL_URL (ou DATABASE_URL).
// Localmente, mantém os valores padrão do projeto (db_ecom / root / senai).
const url = process.env.MYSQL_URL || process.env.DATABASE_URL

const db = url
    ? new Sequelize(url, { dialect: 'mysql', logging: false })
    : new Sequelize(
        process.env.DB_NAME || 'db_ecom',
        process.env.DB_USER || 'root',
        process.env.DB_PASS || 'senai',
        {
            host: process.env.DB_HOST || 'localhost',
            port: process.env.DB_PORT || 3306,
            dialect: 'mysql',
            logging: false
        }
    )

db.authenticate()
.then(() => {
    console.log('Conexão realizada com sucesso!')
})
.catch((err) => {
    console.error('Erro ao conectar com banco de dados!', err)
})

module.exports = db
