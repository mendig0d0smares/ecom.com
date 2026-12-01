const form = document.getElementById('form-login');
const aviso = document.getElementById('aviso');
const params = new URLSearchParams(location.search);

// Só aceita redirecionar para páginas do próprio site (ex.: carrinho.html)
function destino() {
    const next = params.get('next') || '';
    return /^[a-z0-9\-]+\.html$/i.test(next) ? next : 'index.html';
}

if (Auth.isLogged()) location.replace(destino());

if (params.get('expirou')) aviso.innerHTML = '<div class="alert alert-info">Sua sessão expirou. Entre novamente.</div>';
if (params.get('cadastro')) aviso.innerHTML = '<div class="alert alert-ok">Cadastro realizado! Faça login para continuar.</div>';
if (params.get('next') && !params.get('expirou') && !params.get('cadastro')) {
    aviso.innerHTML = '<div class="alert alert-info">Faça login para acessar essa página.</div>';
}

form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = document.getElementById('email').value.trim();
    const senha = document.getElementById('senha').value;
    const btn = document.getElementById('btn-entrar');

    if (!email || !senha) {
        aviso.innerHTML = '<div class="alert alert-err">Informe e-mail e senha.</div>';
        return;
    }

    btn.disabled = true;
    btn.textContent = 'Entrando...';
    try {
        const r = await api('/login', { method: 'POST', body: { email, senha }, auth: false });
        Auth.login(r.token, r.usuario);
        location.href = destino();
    } catch (err) {
        aviso.innerHTML = `<div class="alert alert-err">${esc(err.message)}</div>`;
        btn.disabled = false;
        btn.textContent = 'Entrar';
    }
});
