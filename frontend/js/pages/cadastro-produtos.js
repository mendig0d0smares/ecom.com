/* Cadastro de Produtos (somente administrador): CRUD de motos, categorias e movimentação de estoque */
if (requireAdmin()) iniciar();

function iniciar() {
    const $ = (id) => document.getElementById(id);
    const tbody = $('tbody-produtos');
    const form = $('form-produto');
    const dlg = $('dlg-estoque');
    let produtos = [];
    let categorias = [];
    let editandoId = null;
    let estoqueProduto = null; // produto aberto no diálogo de estoque

    const estoqueDe = (p) => p.estoqueProduto || null;

    /* ---------- Categorias ---------- */
    async function carregarCategorias() {
        categorias = await api('/categorias', { auth: false });
        const opcoes = categorias.map(c => `<option value="${c.codCategoria}">${esc(c.nome)}</option>`).join('');
        $('p-categoria').innerHTML = '<option value="">Selecione...</option>' + opcoes;
        const atual = $('f-cat').value;
        $('f-cat').innerHTML = '<option value="">Todas</option>' + opcoes;
        $('f-cat').value = atual;

        $('lista-categorias').innerHTML = categorias.length
            ? categorias.map(c => `
                <li>
                  <span><strong>${esc(c.nome)}</strong>${c.descricao ? `<br><small class="muted">${esc(c.descricao)}</small>` : ''}</span>
                  <button class="btn btn-danger btn-sm" data-del-cat="${c.codCategoria}">Excluir</button>
                </li>`).join('')
            : '<li class="muted">Nenhuma categoria cadastrada.</li>';
    }

    $('form-categoria').addEventListener('submit', async (e) => {
        e.preventDefault();
        const nome = $('c-nome').value.trim();
        if (!nome) return UI.toast('Informe o nome da categoria.', 'err');
        try {
            await api('/categorias', { method: 'POST', body: { nome, descricao: $('c-desc').value.trim() || null } });
            e.target.reset();
            UI.toast('Categoria cadastrada', 'ok');
            carregarCategorias();
        } catch (err) { UI.erro(err); }
    });

    $('lista-categorias').addEventListener('click', async (e) => {
        const b = e.target.closest('[data-del-cat]');
        if (!b || !confirm('Excluir esta categoria?')) return;
        try {
            await api(`/categorias/${b.dataset.delCat}`, { method: 'DELETE' });
            UI.toast('Categoria removida', 'ok');
            carregarCategorias();
        } catch (err) { UI.erro(err); }
    });

    /* ---------- Produtos ---------- */
    function filtrados() {
        const busca = $('f-busca').value.trim().toLowerCase();
        const cat = $('f-cat').value;
        return produtos.filter(p =>
            (!busca || p.nome.toLowerCase().includes(busca)) &&
            (!cat || String(p.idCategoria) === cat));
    }

    function renderProdutos() {
        const lista = filtrados();
        if (!lista.length) {
            tbody.innerHTML = '<tr><td colspan="7" class="muted" style="text-align:center;padding:24px">Nenhuma moto encontrada.</td></tr>';
            return;
        }
        tbody.innerHTML = lista.map(p => {
            const est = estoqueDe(p);
            let badgeEstoque;
            if (!est) badgeEstoque = '<span class="badge badge-warn">Sem registro</span>';
            else if (est.quantidade_atual <= 0) badgeEstoque = '<span class="badge badge-danger">0 · esgotado</span>';
            else if (est.quantidade_atual <= est.quantidade_minima) badgeEstoque = `<span class="badge badge-warn">${est.quantidade_atual} · baixo</span>`;
            else badgeEstoque = `<span class="badge badge-ok">${est.quantidade_atual}</span>`;
            return `
            <tr>
              <td data-label="Foto">${imgHTML(p.imagem_url, p.nome, 'thumb')}</td>
              <td data-label="Moto"><strong>${esc(p.nome)}</strong></td>
              <td data-label="Categoria">${esc(p.categoriaProduto?.nome || '—')}</td>
              <td data-label="Preço">${money(p.preco)}</td>
              <td data-label="Estoque">${badgeEstoque}</td>
              <td data-label="Situação">${p.ativo ? '<span class="badge badge-ok">Ativo</span>' : '<span class="badge">Inativo</span>'}</td>
              <td class="actions-cell"><div class="row-actions">
                <button class="btn btn-ghost btn-sm" data-editar="${p.codProduto}">Editar</button>
                <button class="btn btn-ghost btn-sm" data-estoque="${p.codProduto}">Estoque</button>
                <button class="btn btn-ghost btn-sm" data-ativo="${p.codProduto}">${p.ativo ? 'Desativar' : 'Ativar'}</button>
                <button class="btn btn-danger btn-sm" data-excluir="${p.codProduto}">Excluir</button>
              </div></td>
            </tr>`;
        }).join('');
    }

    async function carregarProdutos() {
        tbody.innerHTML = '<tr><td colspan="7"><div class="loading"><div class="spinner"></div>Carregando motos...</div></td></tr>';
        try {
            produtos = await api('/produtos', { auth: false });
        } catch (e) {
            UI.erro(e);
            produtos = [];
        }
        renderProdutos();
    }

    /* ---------- Formulário ---------- */
    function abrirForm(produto) {
        editandoId = produto ? produto.codProduto : null;
        $('form-titulo').textContent = produto ? `Editar: ${produto.nome}` : 'Nova moto';
        $('p-nome').value = produto?.nome || '';
        $('p-categoria').value = produto?.idCategoria || '';
        $('p-preco').value = produto?.preco ?? '';
        $('p-imagem').value = produto?.imagem_url || '';
        $('p-descricao').value = produto?.descricao || '';
        $('p-ativo').checked = produto ? !!produto.ativo : true;
        // estoque inicial só na criação; depois usa o botão "Estoque"
        $('grp-estoque-ini').classList.toggle('hidden', !!produto);
        $('grp-estoque-min').classList.toggle('hidden', !!produto);
        $('p-estoque').value = 0;
        $('p-minimo').value = 0;
        $('erro-produto').innerHTML = '';
        form.classList.remove('hidden');
        form.scrollIntoView({ behavior: 'smooth', block: 'start' });
        $('p-nome').focus();
    }

    function fecharForm() {
        form.classList.add('hidden');
        editandoId = null;
    }

    $('btn-novo').addEventListener('click', () => abrirForm(null));
    $('btn-cancelar').addEventListener('click', fecharForm);

    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const erro = (m) => { $('erro-produto').innerHTML = `<div class="alert alert-err">${esc(m)}</div>`; };
        $('erro-produto').innerHTML = '';

        const dados = {
            idCategoria: Number($('p-categoria').value),
            nome: $('p-nome').value.trim(),
            descricao: $('p-descricao').value.trim() || null,
            preco: $('p-preco').value,
            imagem_url: $('p-imagem').value.trim() || null,
            ativo: $('p-ativo').checked
        };
        if (!dados.nome) return erro('Informe o nome da moto.');
        if (!dados.idCategoria) return erro('Selecione uma categoria.');
        if (dados.preco === '' || Number(dados.preco) < 0) return erro('Informe um preço válido.');

        const btn = $('btn-salvar-produto');
        btn.disabled = true;
        try {
            if (editandoId) {
                await api(`/produtos/${editandoId}`, { method: 'PUT', body: dados });
                UI.toast('Moto atualizada', 'ok');
            } else {
                const r = await api('/produtos', { method: 'POST', body: dados });
                const qtd = Math.max(0, parseInt($('p-estoque').value, 10) || 0);
                const min = Math.max(0, parseInt($('p-minimo').value, 10) || 0);
                await api('/estoque', {
                    method: 'POST',
                    body: { idProduto: r.produto.codProduto, quantidade_atual: qtd, quantidade_minima: min }
                });
                UI.toast('Moto cadastrada com estoque inicial', 'ok');
            }
            fecharForm();
            carregarProdutos();
        } catch (err) {
            erro(err.message);
        } finally {
            btn.disabled = false;
        }
    });

    /* ---------- Ações da tabela ---------- */
    tbody.addEventListener('click', async (e) => {
            const b = e.target.closest('button');
            if (!b) return;
            const achar = (id) => produtos.find(p => p.codProduto === Number(id));

            if (b.dataset.editar) abrirForm(achar(b.dataset.editar));
            else if (b.dataset.estoque) abrirEstoque(achar(b.dataset.estoque));
            else if (b.dataset.ativo) {
                const p = achar(b.dataset.ativo);
                try {
                    await api(`/produtos/${p.codProduto}`, { method: 'PATCH', body: { ativo: !p.ativo } });
                    UI.toast(p.ativo ? 'Moto desativada' : 'Moto ativada', 'ok');
                    carregarProdutos();
                } catch (err) { UI.erro(err); }
            } else if (b.dataset.excluir) {
                const p = achar(b.dataset.excluir);
                if (!confirm(`Excluir "${p.nome}"? Motos que já foram vendidas não podem ser excluídas (use "Desativar").`)) return;
                try {
                    await api(`/produtos/${p.codProduto}`, { method: 'DELETE' });
                    UI.toast('Moto removida', 'ok');
                    carregarProdutos();
                } catch (err) { UI.toast('Não foi possível excluir: a moto possui pedidos vinculados. Use "Desativar".', 'err'); }
            }
    });

    $('f-busca').addEventListener('input', debounce(renderProdutos, 200));
    $('f-cat').addEventListener('change', renderProdutos);

    /* ---------- Estoque ---------- */
    function abrirEstoque(p) {
        estoqueProduto = p;
        const est = estoqueDe(p);
        $('est-titulo').textContent = `Estoque: ${p.nome}`;
        $('est-erro').innerHTML = '';
        $('est-mov').classList.toggle('hidden', !est);
        $('est-novo').classList.toggle('hidden', !!est);
        $('est-resumo').textContent = est
            ? `Quantidade atual: ${est.quantidade_atual} · mínimo: ${est.quantidade_minima}`
            : 'Esta moto ainda não possui registro de estoque. Informe a quantidade inicial.';
        $('est-min').value = est ? est.quantidade_minima : 0;
        $('est-qtd').value = 1;
        $('est-ini').value = 0;
        $('est-salvar').textContent = est ? 'Registrar movimentação' : 'Criar estoque';
        dlg.showModal();
    }

    dlg.addEventListener('click', (e) => { if (e.target === dlg || e.target.closest('[data-fechar]')) dlg.close(); });

    $('form-estoque').addEventListener('submit', async (e) => {
        e.preventDefault();
        const p = estoqueProduto;
        const est = estoqueDe(p);
        const erro = (m) => { $('est-erro').innerHTML = `<div class="alert alert-err">${esc(m)}</div>`; };
        const minimo = Math.max(0, parseInt($('est-min').value, 10) || 0);

        try {
            if (!est) {
                await api('/estoque', {
                    method: 'POST',
                    body: { idProduto: p.codProduto, quantidade_atual: Math.max(0, parseInt($('est-ini').value, 10) || 0), quantidade_minima: minimo }
                });
            } else {
                const qtd = parseInt($('est-qtd').value, 10);
                if (!qtd || qtd < 1) return erro('Informe uma quantidade maior que zero.');
                if (minimo !== est.quantidade_minima) {
                    await api(`/estoque/${est.codEstoque}`, { method: 'PATCH', body: { quantidade_minima: minimo } });
                }
                await api(`/estoque/${est.codEstoque}/movimentar`, { method: 'POST', body: { tipo: $('est-tipo').value, quantidade: qtd } });
            }
            dlg.close();
            UI.toast('Estoque atualizado', 'ok');
            carregarProdutos();
        } catch (err) { erro(err.message); }
    });

    /* ---------- Início ---------- */
    (async () => {
        try { await carregarCategorias(); } catch (e) { UI.erro(e); }
        await carregarProdutos();
    })();
}
