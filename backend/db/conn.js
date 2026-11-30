require('dotenv').config() // Carrega as variáveis de ambiente
const { Sequelize } = require('sequelize')

const db = new Sequelize('db_ecom','root','senai',{
        host: 'localhost',
        port: 3306,
        dialect: 'mysql'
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