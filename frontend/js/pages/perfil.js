/* Perfil do usuário logado: consulta (GET /usuarios/perfil), atualização completa (PUT) e parcial (PATCH) */
if (requireLogin()) iniciar();

function iniciar() {
    const form = document.getElementById('form-perfil');
    const formSenha = document.getElementById('form-senha');
    const aviso = document.getElementById('aviso');
    const blocoEndereco = document.getElementById('bloco-endereco');
    let usuario = null;

    blocoEndereco.insertAdjacentHTML('beforeend', enderecoHTML());
    aplicarMascaras(document);
    ligarEndereco(blocoEndereco);
    ligarValidacaoCPF(document.getElementById('cpf'), document.getElementById('cpf-dica'));

    const v = (id) => document.getElementById(id).value.trim();
    const mostrar = (msg, tipo = 'err') => {
        aviso.innerHTML = `<div class="alert alert-${tipo}">${esc(msg)}</div>`;
        window.scrollTo({ top: 0, behavior: 'smooth' });
    };

    (async () => {
        try {
            usuario = await api('/usuarios/perfil');
            ['nome', 'email', 'telefone', 'cpf', 'identidade'].forEach(c => {
                document.getElementById(c).value = usuario[c] || '';
            });
            aplicarMascaras(form);
            preencherEndereco(blocoEndereco, usuario);
        } catch (e) {
            mostrar(e.message);
        }
    })();

    // PUT: envia o cadastro completo
    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        aviso.innerHTML = '';
        if (!usuario) return;

        const dados = { nome: v('nome'), email: v('email'), telefone: v('telefone'), cpf: v('cpf'), identidade: v('identidade') };
        const endereco = lerEndereco(blocoEndereco);

        if (!dados.nome || !dados.email || !dados.telefone || !dados.cpf) return mostrar('Preencha os campos obrigatórios.');
        if (!validarCPF(dados.cpf)) return mostrar('CPF inválido.');
        if (!enderecoCompleto(endereco)) return mostrar('Preencha o endereço completo.');

        const btn = document.getElementById('btn-salvar');
        btn.disabled = true;
        try {
            const r = await api(`/usuarios/${usuario.codUsuario}`, { method: 'PUT', body: { ...dados, ...endereco } });
            usuario = r.usuario;
            Auth.login(Auth.token(), { ...Auth.user(), nome: usuario.nome, email: usuario.email });
            renderHeader();
            mostrar('Dados atualizados com sucesso!', 'ok');
        } catch (err) {
            mostrar(err.message);
        } finally {
            btn.disabled = false;
        }
    });

    // PATCH: altera somente a senha
    formSenha.addEventListener('submit', async (e) => {
        e.preventDefault();
        aviso.innerHTML = '';
        const nova = document.getElementById('nova-senha').value;
        if (nova.length < 6) return mostrar('A nova senha deve ter pelo menos 6 caracteres.');
        if (nova !== document.getElementById('nova-senha2').value) return mostrar('As senhas não conferem.');
        try {
            await api(`/usuarios/${usuario.codUsuario}`, { method: 'PATCH', body: { senha: nova } });
            formSenha.reset();
            mostrar('Senha alterada com sucesso!', 'ok');
        } catch (err) {
            mostrar(err.message);
        }
    });
}
