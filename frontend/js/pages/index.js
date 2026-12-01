/* Vitrine: catálogo público com busca por nome, filtro por categoria e carrinho */
const elGrid = document.getElementById('catalogo-grid');
const elDestaques = document.getElementById('destaques');
const elInfo = document.getElementById('resultado-info');
const inpNome = document.getElementById('f-nome');
const selCategoria = document.getElementById('f-categoria');
const modal = document.getElementById('modal');
let produtosAtuais = [];

document.getElementById('hero-img').src = PLACEHOLDER;

function estoqueDe(p) {
    return Number(p.estoqueProduto?.quantidade_atual ?? 0);
}

function cardProduto(p) {
    const est = estoqueDe(p);
    const minimo = Number(p.estoqueProduto?.quantidade_minima ?? 0);
    const esgotado = est <= 0;
    const tag = esgotado
        ? '<span class="tag out">Esgotado</span>'
        : (est <= minimo ? `<span class="tag low">Últimas ${est} unidades</span>` : '');
    return `
    <article class="card ${esgotado ? 'is-out' : ''}">
      <div class="card-img">${imgHTML(p.imagem_url, p.nome)}${tag}</div>
      <div class="card-body">
        <span class="card-cat">${esc(p.categoriaProduto?.nome || 'Sem categoria')}</span>
        <h3 class="card-title">${esc(p.nome)}</h3>
        <div class="price">${money(p.preco)}</div>
        <div class="card-actions">
          <button class="btn btn-ghost btn-sm" data-detalhes="${p.codProduto}">Detalhes</button>
          <button class="btn btn-sm" data-add="${p.codProduto}">Adicionar</button>
        </div>
      </div>
    </article>`;
}

function render(lista, alvo, vazio) {
    if (!lista.length) {
        UI.empty(alvo, vazio || 'Nenhuma moto encontrada', 'Tente outro nome ou categoria.');
        return;
    }
    alvo.innerHTML = lista.map(cardProduto).join('');
}

async function carregarCategorias() {
    try {
        const categorias = await api('/categorias', { auth: false });
        categorias.forEach(c => {
            const o = document.createElement('option');
            o.value = c.codCategoria;
            o.textContent = c.nome;
            selCategoria.appendChild(o);
        });
    } catch (e) { UI.erro(e); }
}

// Consulta pública: /produtos (tudo) ou /produtos/buscar (com filtros)
async function carregarProdutos(inicial = false) {
    const nome = inpNome.value.trim();
    const cat = selCategoria.value;
    UI.loading(elGrid, 'Carregando motos...');
    try {
        let lista;
        if (nome || cat) {
            const q = new URLSearchParams();
            if (nome) q.set('nome', nome);
            if (cat) q.set('idCategoria', cat);
            lista = await api('/produtos/buscar?' + q.toString(), { auth: false });
        } else {
            lista = await api('/produtos', { auth: false });
        }
        produtosAtuais = lista.filter(p => p.ativo);
        render(produtosAtuais, elGrid);
        elInfo.textContent = `${produtosAtuais.length} moto(s) encontrada(s)`;

        if (inicial) {
            const emEstoque = produtosAtuais.filter(p => estoqueDe(p) > 0);
            const destaques = (emEstoque.length >= 3 ? emEstoque : produtosAtuais)
                .slice().sort((a, b) => Number(b.preco) - Number(a.preco)).slice(0, 3);
            if (destaques.length) render(destaques, elDestaques);
            else document.getElementById('destaques-sec').classList.add('hidden');
        }
    } catch (e) {
        UI.empty(elGrid, 'Não foi possível carregar as motos', e.message,
            '<button class="btn" onclick="carregarProdutos(true)">Tentar novamente</button>');
    }
}

function adicionar(id, qtd = 1) {
    const p = produtosAtuais.find(x => x.codProduto === Number(id));
    if (!p) return false;
    const ok = Cart.add({
        idProduto: p.codProduto, nome: p.nome, preco: p.preco,
        imagem_url: p.imagem_url, estoque: estoqueDe(p)
    }, qtd);
    if (ok) UI.toast(`${p.nome} adicionada ao carrinho`, 'ok');
    return ok;
}

function abrirDetalhes(id) {
    const p = produtosAtuais.find(x => x.codProduto === Number(id));
    if (!p) return;
    const est = estoqueDe(p);
    document.getElementById('modal-body').innerHTML = `
      <button class="dialog-close" type="button" aria-label="Fechar" data-fechar>&times;</button>
      <div class="dialog-img">${imgHTML(p.imagem_url, p.nome)}</div>
      <span class="card-cat">${esc(p.categoriaProduto?.nome || '')}</span>
      <h2>${esc(p.nome)}</h2>
      <p class="muted">${esc(p.descricao || 'Sem descrição cadastrada.')}</p>
      <p><span class="price">${money(p.preco)}</span></p>
      <p>${est > 0 ? `<span class="badge badge-ok">${est} em estoque</span>` : '<span class="badge badge-danger">Esgotado</span>'}</p>
      <div class="form-actions">
        <button class="btn" data-add="${p.codProduto}" data-fechar-apos>Adicionar ao carrinho</button>
        <button class="btn btn-ghost" data-fechar>Fechar</button>
      </div>`;
    modal.showModal();
}

document.addEventListener('click', (e) => {
    const add = e.target.closest('[data-add]');
    if (add) {
        const ok = adicionar(add.dataset.add);
        if (ok && add.hasAttribute('data-fechar-apos')) modal.close();
        return;
    }
    const det = e.target.closest('[data-detalhes]');
    if (det) return abrirDetalhes(det.dataset.detalhes);
    if (e.target.closest('[data-fechar]') || e.target === modal) modal.close();
});

inpNome.addEventListener('input', debounce(() => carregarProdutos()));
selCategoria.addEventListener('change', () => carregarProdutos());
document.getElementById('filtros').addEventListener('submit', (e) => { e.preventDefault(); carregarProdutos(); });
document.getElementById('limpar').addEventListener('click', () => {
    inpNome.value = '';
    selCategoria.value = '';
    carregarProdutos();
});

// A listagem carrega automaticamente ao abrir a tela
carregarCategorias();
carregarProdutos(true);
