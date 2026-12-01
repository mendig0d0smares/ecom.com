/* Histórico de compras do cliente logado e status da entrega */
if (requireLogin()) iniciar();

function cardPedido(p) {
    const itens = (p.itensPedido || []).map(i => `
        <li><span>${i.quantidade}× ${esc(i.produtoItem?.nome || 'Produto removido')}</span><span>${money(i.valorTotalItem)}</span></li>`).join('');
    const e = p.entregaPedido;
    const entrega = e ? `
        <div class="box">
          <strong>Entrega:</strong> ${UI.statusEntrega(e.statusEntrega)}<br>
          ${esc(e.logradouro)}, ${esc(e.numero)}${e.complemento ? ' – ' + esc(e.complemento) : ''}<br>
          ${esc(e.bairro)} · ${esc(e.localidade)}/${esc(e.uf)} · CEP ${esc(e.cep)}<br>
          ${e.dataEstimada ? `Previsão: <strong>${dataBR(e.dataEstimada)}</strong><br>` : ''}
          ${e.codigoRastreio ? `Rastreio: <strong>${esc(e.codigoRastreio)}</strong>` : '<span class="muted">Código de rastreio ainda não disponível</span>'}
        </div>` : '<div class="box muted">Sem dados de entrega.</div>';

    return `
    <article class="order">
      <div class="order-head">
        <div><strong>Pedido #${p.codPedido}</strong><br><span class="muted">${dataBR(p.dataPedido, true)}</span></div>
        <div>${UI.statusPedido(p.status)}</div>
      </div>
      <ul>${itens}</ul>
      <div class="order-foot">
        ${entrega}
        <div class="box">
          <div class="sum-row"><span>Subtotal</span><span>${money(p.valorSubtotal)}</span></div>
          ${Number(p.valorDesconto) ? `<div class="sum-row discount"><span>Desconto já aplicado</span><span>− ${money(p.valorDesconto)}</span></div>` : ''}
          <div class="sum-row"><span>Frete</span><span>${Number(p.valorFrete) ? money(p.valorFrete) : 'Grátis'}</span></div>
          <div class="sum-row total"><span>Total</span><span>${money(p.valorTotal)}</span></div>
        </div>
      </div>
    </article>`;
}

async function iniciar() {
    const lista = document.getElementById('lista');
    UI.loading(lista, 'Buscando seus pedidos...');
    try {
        const pedidos = await api('/pedidos/meus-pedidos');
        if (!pedidos.length) {
            UI.empty(lista, 'Você ainda não fez pedidos', 'Que tal conhecer nossas motos elétricas?',
                '<a class="btn" href="index.html#catalogo">Ver catálogo</a>');
            return;
        }
        lista.innerHTML = pedidos.map(cardPedido).join('');
    } catch (e) {
        UI.empty(lista, 'Não foi possível carregar os pedidos', e.message);
    }
}
