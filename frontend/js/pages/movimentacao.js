/* Movimentação de Vendas (somente administrador): pedidos, status, entregas e 2 relatórios com Chart.js */
if (requireAdmin()) iniciar();

function iniciar() {
    const tbody = document.getElementById('tbody-pedidos');
    const dlg = document.getElementById('dlg-entrega');
    const formEntrega = document.getElementById('form-entrega');
    const STATUS = [
        ['PENDENTE_PAGAMENTO', 'Pendente de pagamento'], ['PAGO', 'Pago'], ['ENVIADO', 'Enviado'],
        ['ENTREGUE', 'Entregue'], ['CANCELADO', 'Cancelado']
    ];
    let pedidos = [];
    let entregaAtual = null;
    let graficos = {};

    /* ---------- KPIs ---------- */
    function renderKpis() {
        const validos = pedidos.filter(p => p.status !== 'CANCELADO');
        const faturamento = validos.reduce((s, p) => s + Number(p.valorTotal), 0);
        const motos = validos.reduce((s, p) => s + (p.itensPedido || []).reduce((a, i) => a + i.quantidade, 0), 0);
        const pendentes = pedidos.filter(p => p.status === 'PENDENTE_PAGAMENTO').length;
        document.getElementById('kpis').innerHTML = `
          <div class="kpi"><small>Pedidos</small><strong>${pedidos.length}</strong></div>
          <div class="kpi"><small>Faturamento</small><strong>${money(faturamento)}</strong></div>
          <div class="kpi"><small>Motos vendidas</small><strong>${motos}</strong></div>
          <div class="kpi"><small>Aguardando pagamento</small><strong>${pendentes}</strong></div>`;
    }

    /* ---------- Tabela de pedidos ---------- */
    function filtrados() {
        const busca = document.getElementById('f-busca').value.trim().toLowerCase();
        const status = document.getElementById('f-status').value;
        return pedidos.filter(p => {
            if (status && p.status !== status) return false;
            if (!busca) return true;
            const alvo = `${p.codPedido} ${p.usuarioPedido?.nome || ''} ${p.usuarioPedido?.email || ''}`.toLowerCase();
            return alvo.includes(busca);
        });
    }

    function renderPedidos() {
        const lista = filtrados();
        if (!lista.length) {
            tbody.innerHTML = '<tr><td colspan="7" class="muted" style="text-align:center;padding:24px">Nenhum pedido encontrado.</td></tr>';
            return;
        }
        tbody.innerHTML = lista.map(p => {
            const motos = (p.itensPedido || []).map(i => `${i.quantidade}× ${esc(i.produtoItem?.nome || '—')}`).join('<br>');
            const e = p.entregaPedido;
            return `
            <tr>
              <td data-label="Pedido"><strong>#${p.codPedido}</strong></td>
              <td data-label="Data">${dataBR(p.dataPedido, true)}</td>
              <td data-label="Cliente">${esc(p.usuarioPedido?.nome || '—')}<br><small class="muted">${esc(p.usuarioPedido?.email || '')}</small></td>
              <td data-label="Motos">${motos}</td>
              <td data-label="Total"><strong>${money(p.valorTotal)}</strong></td>
              <td data-label="Status">
                <select data-status="${p.codPedido}" aria-label="Status do pedido ${p.codPedido}" ${p.status === 'CANCELADO' ? 'disabled' : ''}>
                  ${STATUS.map(([v, t]) => `<option value="${v}" ${v === p.status ? 'selected' : ''}>${t}</option>`).join('')}
                </select>
              </td>
              <td data-label="Entrega">
                ${e ? `${UI.statusEntrega(e.statusEntrega)}<br><button class="btn btn-ghost btn-sm" data-entrega="${p.codPedido}" style="margin-top:4px">Gerenciar</button>` : '<span class="muted">—</span>'}
              </td>
            </tr>`;
        }).join('');
    }

    /* ---------- Gráficos ---------- */
    function desenhar(id, config) {
        if (graficos[id]) graficos[id].destroy();
        graficos[id] = new Chart(document.getElementById(id), config);
    }

    async function carregarGraficos() {
        if (typeof Chart === 'undefined') {
            ['vazio-vendas', 'vazio-estoque'].forEach(i => {
                const el = document.getElementById(i);
                el.style.display = 'block';
                el.textContent = 'Não foi possível carregar a biblioteca de gráficos (Chart.js). Verifique sua conexão.';
            });
            return;
        }
        Chart.defaults.font.family = 'Segoe UI, system-ui, sans-serif';

        try {
            const vendas = await api('/relatorios/vendas');
            const cats = Object.keys(vendas);
            const vazio = document.getElementById('vazio-vendas');
            vazio.style.display = cats.length ? 'none' : 'block';
            document.getElementById('grafico-vendas').parentElement.style.display = cats.length ? 'block' : 'none';
            if (cats.length) {
                desenhar('grafico-vendas', {
                    type: 'bar',
                    data: {
                        labels: cats,
                        datasets: [
                            { label: 'Faturamento (R$)', data: cats.map(c => vendas[c].faturamento), backgroundColor: '#00a878', borderRadius: 6, yAxisID: 'y' },
                            { label: 'Motos vendidas', data: cats.map(c => vendas[c].quantidade), type: 'line', borderColor: '#0a1f3a', backgroundColor: '#0a1f3a', tension: .3, yAxisID: 'y1' }
                        ]
                    },
                    options: {
                        responsive: true, maintainAspectRatio: false,
                        scales: {
                            y: { beginAtZero: true, ticks: { callback: v => 'R$ ' + Number(v).toLocaleString('pt-BR') } },
                            y1: { beginAtZero: true, position: 'right', grid: { drawOnChartArea: false }, ticks: { precision: 0 } }
                        },
                        plugins: { tooltip: { callbacks: { label: (c) => c.datasetIndex === 0 ? ' ' + money(c.parsed.y) : ' ' + c.parsed.y + ' moto(s)' } } }
                    }
                });
            }
        } catch (e) { UI.erro(e); }

        try {
            const estoque = await api('/relatorios/estoque');
            const vazio = document.getElementById('vazio-estoque');
            vazio.style.display = estoque.length ? 'none' : 'block';
            document.getElementById('grafico-estoque').parentElement.style.display = estoque.length ? 'block' : 'none';
            if (estoque.length) {
                desenhar('grafico-estoque', {
                    type: 'bar',
                    data: {
                        labels: estoque.map(x => x.produto),
                        datasets: [
                            { label: 'Estoque atual', data: estoque.map(x => x.quantidade_atual),
                              backgroundColor: estoque.map(x => x.abaixoDoMinimo ? '#c0392b' : '#00a878'), borderRadius: 6 },
                            { label: 'Estoque mínimo', data: estoque.map(x => x.quantidade_minima), backgroundColor: '#9fb3cc', borderRadius: 6 }
                        ]
                    },
                    options: {
                        responsive: true, maintainAspectRatio: false,
                        scales: { y: { beginAtZero: true, ticks: { precision: 0 } } },
                        plugins: { tooltip: { callbacks: { afterBody: (items) => {
                            const x = estoque[items[0].dataIndex];
                            return x.abaixoDoMinimo ? 'Atenção: abaixo do mínimo!' : '';
                        } } } }
                    }
                });
            }
        } catch (e) { UI.erro(e); }
    }

    /* ---------- Carga ---------- */
    async function carregar() {
        tbody.innerHTML = '<tr><td colspan="7"><div class="loading"><div class="spinner"></div>Carregando pedidos...</div></td></tr>';
        try {
            pedidos = await api('/pedidos');
            renderKpis();
            renderPedidos();
        } catch (e) {
            tbody.innerHTML = `<tr><td colspan="7" class="muted" style="text-align:center;padding:24px">${esc(e.message)}</td></tr>`;
        }
        carregarGraficos();
    }

    /* ---------- Eventos ---------- */
    document.getElementById('f-busca').addEventListener('input', debounce(renderPedidos, 200));
    document.getElementById('f-status').addEventListener('change', renderPedidos);
    document.getElementById('btn-atualizar').addEventListener('click', carregar);

    tbody.addEventListener('change', async (e) => {
        const sel = e.target.closest('[data-status]');
        if (!sel) return;
        const pedido = pedidos.find(p => p.codPedido === Number(sel.dataset.status));
        const novo = sel.value;
        if (novo === 'CANCELADO' && !confirm(`Cancelar o pedido #${pedido.codPedido}? As motos voltarão ao estoque e essa ação não pode ser desfeita.`)) {
            sel.value = pedido.status;
            return;
        }
        try {
            await api(`/pedidos/${pedido.codPedido}`, { method: 'PATCH', body: { status: novo } });
            UI.toast(`Pedido #${pedido.codPedido} atualizado`, 'ok');
            carregar();
        } catch (err) {
            sel.value = pedido.status;
            UI.erro(err);
        }
    });

    tbody.addEventListener('click', (e) => {
        const b = e.target.closest('[data-entrega]');
        if (!b) return;
        const pedido = pedidos.find(p => p.codPedido === Number(b.dataset.entrega));
        const ent = pedido?.entregaPedido;
        if (!ent) return;
        entregaAtual = ent;
        document.getElementById('entrega-titulo').textContent = `Entrega do pedido #${pedido.codPedido}`;
        document.getElementById('entrega-endereco').textContent =
            `${ent.logradouro}, ${ent.numero} – ${ent.bairro}, ${ent.localidade}/${ent.uf} – CEP ${ent.cep}`;
        document.getElementById('e-status').value = ent.statusEntrega;
        document.getElementById('e-rastreio').value = ent.codigoRastreio || '';
        document.getElementById('e-data').value = ent.dataEstimada || '';
        document.getElementById('entrega-erro').innerHTML = '';
        dlg.showModal();
    });

    dlg.addEventListener('click', (e) => { if (e.target === dlg || e.target.closest('[data-fechar]')) dlg.close(); });

    formEntrega.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (!entregaAtual) return;
        const body = {
            statusEntrega: document.getElementById('e-status').value,
            codigoRastreio: document.getElementById('e-rastreio').value.trim() || null,
            dataEstimada: document.getElementById('e-data').value || null
        };
        try {
            await api(`/entregas/${entregaAtual.codEntrega}`, { method: 'PATCH', body });
            dlg.close();
            UI.toast('Entrega atualizada', 'ok');
            carregar();
        } catch (err) {
            document.getElementById('entrega-erro').innerHTML = `<div class="alert alert-err">${esc(err.message)}</div>`;
        }
    });

    carregar();
}
