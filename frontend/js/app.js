/* =========================================================
   VoltRide – núcleo do frontend
   Config, autenticação (JWT), chamadas à API, carrinho
   (LocalStorage), regras de desconto/frete e helpers de UI.
   ========================================================= */

/* ---------- Configuração ---------- */
// Em produção, troque pela URL do backend no Railway (ou defina window.API_URL_OVERRIDE antes deste script).
const API_URL = window.API_URL_OVERRIDE
    || (['localhost', '127.0.0.1', ''].includes(location.hostname)
        ? 'http://localhost:3000'
        : 'https://SEU-BACKEND.up.railway.app');

/* ---------- Imagem padrão (quando o produto não tem foto) ---------- */
const PLACEHOLDER = 'data:image/svg+xml;utf8,' + encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300">' +
    '<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#e9f0f9"/><stop offset="1" stop-color="#cfdcec"/></linearGradient></defs>' +
    '<rect width="400" height="300" fill="url(#g)"/>' +
    '<ellipse cx="205" cy="246" rx="150" ry="9" fill="#0a1f3a" opacity=".12"/>' +
    '<path d="M84 196 C80 150 120 138 168 138 L236 138 L254 196 Z" fill="#0a1f3a"/>' +
    '<rect x="104" y="120" width="92" height="18" rx="9" fill="#12305a"/>' +
    '<path d="M240 196 L266 116 L250 108" fill="none" stroke="#0a1f3a" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/>' +
    '<path d="M266 116 L298 200" fill="none" stroke="#0a1f3a" stroke-width="8" stroke-linecap="round"/>' +
    '<path d="M268 112 L290 104" fill="none" stroke="#0a1f3a" stroke-width="9" stroke-linecap="round"/>' +
    '<g fill="#e9f0f9" stroke="#0a1f3a" stroke-width="11"><circle cx="112" cy="204" r="36"/><circle cx="302" cy="204" r="36"/></g>' +
    '<g fill="#0a1f3a"><circle cx="112" cy="204" r="9"/><circle cx="302" cy="204" r="9"/></g>' +
    '<path d="M174 150 l-14 22 h16 l-8 20 l28 -28 h-17 l9 -14z" fill="#38e8b4"/></svg>'
);

/* ---------- Helpers ---------- */
function esc(valor) {
    return String(valor ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function money(v) {
    return Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}
function dataBR(valor, comHora = false) {
    if (!valor) return '—';
    const d = new Date(valor);
    if (isNaN(d)) return '—';
    return comHora ? d.toLocaleString('pt-BR') : d.toLocaleDateString('pt-BR', { timeZone: 'UTC' });
}
function debounce(fn, ms = 350) {
    let t;
    return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), ms); };
}
function imgHTML(url, alt = '', classe = '') {
    return `<img ${classe ? `class="${classe}"` : ''} src="${esc(url || PLACEHOLDER)}" alt="${esc(alt)}" loading="lazy" onerror="this.onerror=null;this.src=PLACEHOLDER">`;
}
function paginaAtual() {
    return (location.pathname.split('/').pop() || 'index.html');
}

/* ---------- Autenticação (JWT guardado no navegador) ---------- */
const Auth = {
    token() { try { return localStorage.getItem('vr_token'); } catch { return null; } },
    user() { try { return JSON.parse(localStorage.getItem('vr_user')); } catch { return null; } },
    login(token, usuario) {
        localStorage.setItem('vr_token', token);
        localStorage.setItem('vr_user', JSON.stringify(usuario));
    },
    logout() {
        try { localStorage.removeItem('vr_token'); localStorage.removeItem('vr_user'); } catch { /* ignora */ }
    },
    expirado() {
        const t = this.token();
        if (!t) return true;
        try {
            const payload = JSON.parse(atob(t.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
            return payload.exp && payload.exp * 1000 < Date.now();
        } catch { return true; }
    },
    isLogged() {
        if (!this.token()) return false;
        if (this.expirado()) { this.logout(); return false; }
        return true;
    },
    isAdmin() { return this.isLogged() && this.user()?.tipo_usuario === 'ADMIN'; }
};

/* ---------- Chamadas à API ---------- */
class ApiError extends Error {
    constructor(message, status) { super(message); this.status = status; }
}

async function api(caminho, { method = 'GET', body, auth = true } = {}) {
    const headers = {};
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const temToken = auth && Auth.token();
    if (temToken) headers['Authorization'] = 'Bearer ' + Auth.token();

    let resposta;
    try {
        resposta = await fetch(API_URL + caminho, {
            method, headers,
            body: body !== undefined ? JSON.stringify(body) : undefined
        });
    } catch {
        throw new ApiError('Não foi possível conectar ao servidor. Tente novamente.', 0);
    }

    let dados = null;
    try { dados = await resposta.json(); } catch { /* resposta sem corpo */ }

    // Token inválido/expirado em rota privada -> volta para o login
    if (resposta.status === 401 && temToken) {
        Auth.logout();
        location.href = 'login.html?expirou=1&next=' + encodeURIComponent(paginaAtual());
        throw new ApiError('Sessão expirada. Faça login novamente.', 401);
    }
    if (!resposta.ok) {
        throw new ApiError((dados && dados.message) || 'Erro inesperado no servidor.', resposta.status);
    }
    return dados;
}

/* ---------- Regras de desconto e frete (espelho do backend: exibição da prévia) ---------- */
const Regras = {
    FRETE_GRATIS_A_PARTIR: 30000,
    percentualDesconto(qtd) { return qtd >= 3 ? 10 : qtd >= 2 ? 5 : 0; },
    frete(subtotal, uf) {
        if (subtotal >= this.FRETE_GRATIS_A_PARTIR) return 0;
        return String(uf || '').toUpperCase() === 'SC' ? 150 : 300;
    },
    calcular(itens, uf) {
        const qtd = itens.reduce((s, i) => s + i.quantidade, 0);
        const bruto = itens.reduce((s, i) => s + i.preco * i.quantidade, 0);
        const pct = this.percentualDesconto(qtd);
        const desconto = Math.round(bruto * pct) / 100;
        const subtotal = Math.round((bruto - desconto) * 100) / 100;
        const frete = uf ? this.frete(subtotal, uf) : null;
        return { qtd, bruto, pct, desconto, subtotal, frete, total: subtotal + (frete || 0) };
    }
};

/* ---------- Carrinho (LocalStorage) – funciona sem login ---------- */
const Cart = {
    KEY: 'vr_cart',
    items() {
        try { return JSON.parse(localStorage.getItem(this.KEY)) || []; } catch { return []; }
    },
    save(itens) {
        localStorage.setItem(this.KEY, JSON.stringify(itens));
        window.dispatchEvent(new Event('cart:changed'));
    },
    count() { return this.items().reduce((s, i) => s + i.quantidade, 0); },
    clear() { this.save([]); },
    remove(id) { this.save(this.items().filter(i => i.idProduto !== id)); },

    // Adiciona respeitando o estoque. Estoque 0 => alerta e bloqueia.
    add(produto, qtd = 1) {
        const estoque = Number(produto.estoque ?? 0);
        if (estoque <= 0) {
            alert(`Estoque esgotado: "${produto.nome}" não pode ser adicionado ao carrinho.`);
            return false;
        }
        const itens = this.items();
        const existente = itens.find(i => i.idProduto === produto.idProduto);
        const novaQtd = (existente ? existente.quantidade : 0) + qtd;
        if (novaQtd > estoque) {
            alert(`Só há ${estoque} unidade(s) de "${produto.nome}" em estoque.`);
            return false;
        }
        if (existente) {
            existente.quantidade = novaQtd;
            existente.max = estoque;
        } else {
            itens.push({
                idProduto: produto.idProduto, nome: produto.nome, preco: Number(produto.preco),
                imagem_url: produto.imagem_url || null, quantidade: qtd, max: estoque
            });
        }
        this.save(itens);
        return true;
    },
    setQty(id, qtd) {
        const itens = this.items();
        const item = itens.find(i => i.idProduto === id);
        if (!item) return;
        if (qtd <= 0) return this.remove(id);
        if (qtd > item.max) {
            alert(`Só há ${item.max} unidade(s) de "${item.nome}" em estoque.`);
            return;
        }
        item.quantidade = qtd;
        this.save(itens);
    }
};

/* ---------- Interface: toasts, badges, header/footer ---------- */
const UI = {
    toast(msg, tipo = '') {
        let box = document.getElementById('toasts');
        if (!box) { box = document.createElement('div'); box.id = 'toasts'; document.body.appendChild(box); }
        const el = document.createElement('div');
        el.className = 'toast ' + tipo;
        el.textContent = msg;
        box.appendChild(el);
        setTimeout(() => el.remove(), 4200);
    },
    loading(el, texto = 'Carregando...') {
        el.innerHTML = `<div class="loading"><div class="spinner"></div>${esc(texto)}</div>`;
    },
    empty(el, titulo, texto = '', acao = '') {
        el.innerHTML = `<div class="empty"><h3>${esc(titulo)}</h3><p>${esc(texto)}</p>${acao}</div>`;
    },
    statusPedido(s) {
        const m = {
            PENDENTE_PAGAMENTO: ['Pendente de pagamento', 'badge-warn'],
            PAGO: ['Pago', 'badge-info'],
            ENVIADO: ['Enviado', 'badge-info'],
            ENTREGUE: ['Entregue', 'badge-ok'],
            CANCELADO: ['Cancelado', 'badge-danger']
        }[s] || [s, ''];
        return `<span class="badge ${m[1]}">${esc(m[0])}</span>`;
    },
    statusEntrega(s) {
        const m = {
            EM_TRANSITO: ['Em trânsito', 'badge-info'],
            SAIU_PARA_ENTREGA: ['Saiu para entrega', 'badge-warn'],
            ENTREGUE: ['Entregue', 'badge-ok'],
            EXTRAVIADO: ['Extraviado', 'badge-danger']
        }[s] || [s, ''];
        return `<span class="badge ${m[1]}">${esc(m[0])}</span>`;
    },
    erro(err) {
        this.toast(err && err.message ? err.message : 'Ocorreu um erro.', 'err');
    }
};

function renderHeader() {
    const alvo = document.getElementById('site-header');
    if (!alvo) return;
    const pag = paginaAtual();
    const logado = Auth.isLogged();
    const user = Auth.user();
    const ativo = (arquivo) => (pag === arquivo ? 'active' : '');

    alvo.innerHTML = `
    <div class="topbar">
      <div class="container nav-inner">
        <a class="brand" href="index.html" aria-label="VoltRide – início">
          <svg viewBox="0 0 24 24" fill="#38e8b4" aria-hidden="true"><path d="M13 2 4 14h6l-1 8 9-12h-6z"/></svg>
          <span>Volt<em>Ride</em></span>
        </a>
        <button class="nav-toggle" type="button" aria-label="Abrir menu" aria-expanded="false" aria-controls="nav">☰</button>
        <nav class="nav" id="nav">
          <a href="index.html" class="${ativo('index.html')}">Início</a>
          <a href="index.html#catalogo">Motos</a>
          <a href="movimentacao.html" class="${ativo('movimentacao.html')}">Movimentação de Vendas</a>
          <a href="cadastro-produtos.html" class="${ativo('cadastro-produtos.html')}">Cadastro de Produtos</a>
          <a href="carrinho.html" class="cart-link ${ativo('carrinho.html')}">Carrinho <span class="count-badge" id="cart-count">0</span></a>
          ${logado ? `
          <details class="user-menu">
            <summary>Olá, ${esc((user?.nome || 'cliente').split(' ')[0])}</summary>
            <div class="menu-items">
              <a href="perfil.html">Meu perfil</a>
              <a href="pedidos.html">Meus pedidos</a>
              <a href="#" id="btn-logout">Sair</a>
            </div>
          </details>` : `
          <a href="login.html" class="${ativo('login.html')}">Entrar</a>
          <a href="cadastro.html" class="btn-nav ${ativo('cadastro.html')}">Criar conta</a>`}
        </nav>
      </div>
    </div>`;

    const toggle = alvo.querySelector('.nav-toggle');
    const nav = alvo.querySelector('#nav');
    toggle.addEventListener('click', () => {
        const aberto = nav.classList.toggle('open');
        toggle.setAttribute('aria-expanded', aberto);
    });
    const sair = alvo.querySelector('#btn-logout');
    if (sair) sair.addEventListener('click', (e) => {
        e.preventDefault();
        Auth.logout();
        location.href = 'index.html';
    });

    atualizarContadorCarrinho();
}

function atualizarContadorCarrinho() {
    const el = document.getElementById('cart-count');
    if (el) el.textContent = Cart.count();
}
window.addEventListener('cart:changed', atualizarContadorCarrinho);
window.addEventListener('storage', atualizarContadorCarrinho);

function renderFooter() {
    const alvo = document.getElementById('site-footer');
    if (!alvo) return;
    alvo.innerHTML = `<div class="container"><span>© ${new Date().getFullYear()} VoltRide – Motos Elétricas</span><span>Mobilidade limpa, silenciosa e econômica.</span></div>`;
}

/* ---------- Controle de rotas no frontend (públicas x privadas) ---------- */
function requireLogin() {
    if (Auth.isLogged()) return true;
    location.href = 'login.html?next=' + encodeURIComponent(paginaAtual());
    return false;
}

function requireAdmin() {
    if (!requireLogin()) return false;
    if (Auth.isAdmin()) return true;
    const main = document.querySelector('main');
    if (main) {
        main.innerHTML = `<div class="container section"><div class="panel empty">
            <h3>Acesso restrito</h3>
            <p>Esta área é exclusiva para administradores da loja.</p>
            <a class="btn" href="index.html">Voltar à vitrine</a></div></div>`;
    }
    return false;
}

document.addEventListener('DOMContentLoaded', () => {
    renderHeader();
    renderFooter();
});
