// =========================================================================
// REGRAS DE NEGÓCIO: DESCONTO E FRETE
// (o frontend espelha estas regras em frontend/js/regras.js apenas para
//  exibir a prévia; o valor oficial é sempre calculado aqui no backend)
// =========================================================================

// Desconto progressivo pela quantidade total de motos no pedido
//   1 unidade  -> 0%
//   2 unidades -> 5%
//   3+ unidades -> 10%
function percentualDesconto(quantidadeTotal) {
    if (quantidadeTotal >= 3) return 10
    if (quantidadeTotal >= 2) return 5
    return 0
}

// Frete grátis para compras (já com desconto) a partir de R$ 30.000,00.
// Caso contrário: R$ 150,00 para SC e R$ 300,00 para os demais estados.
const FRETE_GRATIS_A_PARTIR = 30000

function calcularFrete(subtotalComDesconto, uf) {
    if (subtotalComDesconto >= FRETE_GRATIS_A_PARTIR) return 0
    return String(uf || '').toUpperCase() === 'SC' ? 150 : 300
}

function arredondar(valor) {
    return Math.round((Number(valor) + Number.EPSILON) * 100) / 100
}

module.exports = { percentualDesconto, calcularFrete, arredondar, FRETE_GRATIS_A_PARTIR }
