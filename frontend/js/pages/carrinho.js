/* Carrinho (LocalStorage) + checkout. O pedido só é gravado no banco se o usuário estiver logado. */
const conteudo = document.getElementById('conteudo');
let blocoEnd = null;   // elemento do formulário de endereço (criado uma vez)
let enviando = false;

/* Sincroniza o carrinho com o catálogo atual (preço, estoque e disponibilidade) */
async function sincronizar() {
    let itens = Cart.items();
    if (!itens.length) return;
    try {
        const catalogo = await api('/produtos', { auth: false });
        const mapa = new Map(catalogo.map(p => [p.codProduto, p]));
        const avisos = [];
        itens = itens.filter(i => {
            const p = mapa.get(i.idProduto);
            if (!p || !p.ativo) { avisos.push(`"${i.nome}" não está mais disponível e foi removida.`); return false; }
            const est = Number(p.estoqueProduto?.quantidade_atual ?? 0);
            if (est <= 0) { avisos.push(`"${i.nome}" esgotou e foi removida do carrinho.`); return false; }
            i.preco = Number(p.preco);
            i.nome = p.nome;
            i.imagem_url = p.imagem_url;
            i.max = est;
            if (i.quantidade > est) { i.quantidade = est; avisos.push(`A quantidade de "${i.nome}" foi ajustada para ${est} (estoque disponível).`); }
            return true;
        });
        Cart.save(itens);
        avisos.forEach(a => UI.toast(a));
    } catch { /* sem conexão: mantém o que está salvo */ }
}

function linhaItem(i) {
    return `
    <div class="cart-item">
      ${imgHTML(i.imagem_url, i.nome)}
      <div>
        <strong>${esc(i.nome)}</strong>
        <div class="muted">${money(i.preco)} cada · ${i.max} em estoque</div>
        <div class="line">
          <div class="qty" role="group" aria-label="Quantidade de ${esc(i.nome)}">
            <button type="button" data-menos="${i.idProduto}" aria-label="Diminuir">−</button>
            <span>${i.quantidade}</span>
            <button type="button" data-mais="${i.idProduto}" aria-label="Aumentar">+</button>
          </div>
          <strong>${money(i.preco * i.quantidade)}</strong>
          <button type="button" class="btn btn-ghost btn-sm" data-remover="${i.idProduto}">Remover</button>
        </div>
      </div>
    </div>`;
}

function resumoHTML(r) {
    return `
      <div class="sum-row"><span>Subtotal (${r.qtd} moto${r.qtd > 1 ? 's' : ''})</span><span>${money(r.bruto)}</span></div>
      ${r.pct ? `<div class="sum-row discount"><span>Desconto (${r.pct}%)</span><span>− ${money(r.desconto)}</span></div>` : ''}
      <div class="sum-row"><span>Frete</span><span>${r.frete === null ? 'informe o CEP' : (r.frete === 0 ? 'Grátis' : money(r.frete))}</span></div>
      <div class="sum-row total"><span>Total</span><span>${money(r.total)}</span></div>
      ${r.pct < 10 ? `<p class="hint muted" style="margin-top:8px;font-size:.85rem">${r.pct === 0 ? 'Leve 2 motos e ganhe 5% de desconto; 3 ou mais, 10%.' : 'Leve 3 ou mais motos e ganhe 10% de desconto.'}</p>` : ''}`;
}

function atualizarResumo() {
    const el = document.getElementById('resumo');
    if (!el) return;
    const uf = blocoEnd ? lerEndereco(blocoEnd).uf : '';
    el.innerHTML = resumoHTML(Regras.calcular(Cart.items(), uf.length === 2 ? uf : ''));
}

async function render() {
    const itens = Cart.items();
    if (!itens.length) {
        UI.empty(conteudo, 'Seu carrinho está vazio', 'Escolha uma moto no catálogo para começar.',
            '<a class="btn" href="index.html#catalogo">Ver motos</a>');
        blocoEnd = null;
        return;
    }

    // Reconstrói a lista e o resumo; o formulário de endereço é preservado entre renders
    let lista = document.getElementById('lista-itens');
    if (!lista) {
        const logado = Auth.isLogged();
        conteudo.innerHTML = `
        <div class="cart-layout">
          <div>
            <div class="panel" id="lista-itens"></div>
            <div class="panel" id="painel-entrega">
              <h2>Endereço de entrega</h2>
              ${logado ? '' : '<div class="alert alert-info">Você pode montar o carrinho sem login, mas precisa entrar para finalizar o pedido.</div>'}
              <div id="bloco-endereco-cart"></div>
            </div>
          </div>
          <aside class="panel summary">
            <h2>Resumo do pedido</h2>
            <div id="resumo"></div>
            <div id="erro-checkout"></div>
            <button class="btn btn-block" id="btn-finalizar" style="margin-top:12px">${logado ? 'Finalizar pedido' : 'Entrar para finalizar'}</button>
            <button class="btn btn-ghost btn-block" id="btn-limpar" style="margin-top:8px">Esvaziar carrinho</button>
          </aside>
        </div>`;
        lista = document.getElementById('lista-itens');
        blocoEnd = document.getElementById('bloco-endereco-cart');
        blocoEnd.innerHTML = enderecoHTML();
        aplicarMascaras(blocoEnd);
        ligarEndereco(blocoEnd);
        blocoEnd.addEventListener('input', debounce(atualizarResumo, 100));

        // Preenche o endereço com o cadastro do cliente logado
        if (logado) {
            try {
                const perfil = await api('/usuarios/perfil');
                preencherEndereco(blocoEnd, perfil);
                const uf = blocoEnd.querySelector('[name="uf"]');
                const loc = blocoEnd.querySelector('[name="localidade"]');
                if (perfil.cep) { uf.readOnly = true; loc.readOnly = true; }
                atualizarResumo();
            } catch { /* segue com o formulário vazio */ }
        }
    }
    lista.innerHTML = itens.map(linhaItem).join('');
    atualizarResumo();
}

async function finalizar() {
    if (enviando) return;
    const erroBox = document.getElementById('erro-checkout');
    erroBox.innerHTML = '';

    if (!Auth.isLogged()) {
        location.href = 'login.html?next=carrinho.html';
        return;
    }

    const endereco = lerEndereco(blocoEnd);
    if (!enderecoCompleto(endereco)) {
        erroBox.innerHTML = '<div class="alert alert-err">Preencha o endereço de entrega completo (informe o CEP).</div>';
        document.getElementById('painel-entrega').scrollIntoView({ behavior: 'smooth' });
        return;
    }

    const itens = Cart.items();
    const r = Regras.calcular(itens, endereco.uf);
    if (!confirm(`Confirmar pedido de ${r.qtd} moto(s) no valor de ${money(r.total)}?`)) return;

    enviando = true;
    const btn = document.getElementById('btn-finalizar');
    btn.disabled = true;
    btn.textContent = 'Finalizando...';
    try {
        const resp = await api('/pedidos', {
            method: 'POST',
            body: {
                itens: itens.map(i => ({ idProduto: i.idProduto, quantidade: i.quantidade })),
                entrega: endereco
            }
        });
        Cart.clear();
        const p = resp.pedido;
        conteudo.innerHTML = `
        <div class="panel empty">
          <h2>Pedido #${esc(p.codPedido)} realizado!</h2>
          <p>Total: <strong>${money(p.valorTotal)}</strong> (frete ${Number(p.valorFrete) ? money(p.valorFrete) : 'grátis'}${Number(p.valorDesconto) ? `, desconto de ${money(p.valorDesconto)}` : ''}).</p>
          <p>O estoque foi atualizado e você pode acompanhar a entrega no seu histórico.</p>
          <a class="btn" href="pedidos.html">Ver meus pedidos</a>
        </div>`;
    } catch (err) {
        erroBox.innerHTML = `<div class="alert alert-err">${esc(err.message)}</div>`;
        if (err.status === 400) { await sincronizar(); document.getElementById('lista-itens').innerHTML = Cart.items().map(linhaItem).join(''); atualizarResumo(); }
        btn.disabled = false;
        btn.textContent = 'Finalizar pedido';
    } finally {
        enviando = false;
    }
}

conteudo.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const itens = Cart.items();
    const achar = (id) => itens.find(i => i.idProduto === Number(id));

    if (b.dataset.mais) { const i = achar(b.dataset.mais); Cart.setQty(i.idProduto, i.quantidade + 1); render(); }
    else if (b.dataset.menos) { const i = achar(b.dataset.menos); Cart.setQty(i.idProduto, i.quantidade - 1); render(); }
    else if (b.dataset.remover) { Cart.remove(Number(b.dataset.remover)); render(); }
    else if (b.id === 'btn-limpar') { if (confirm('Esvaziar o carrinho?')) { Cart.clear(); render(); } }
    else if (b.id === 'btn-finalizar') finalizar();
});

(async () => {
    UI.loading(conteudo, 'Atualizando carrinho...');
    await sincronizar();
    render();
})();
