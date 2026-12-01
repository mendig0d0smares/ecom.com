const form = document.getElementById('form-cadastro');
const aviso = document.getElementById('aviso');
const blocoEndereco = document.getElementById('bloco-endereco');

if (Auth.isLogged()) location.replace('index.html');

blocoEndereco.insertAdjacentHTML('beforeend', enderecoHTML());
aplicarMascaras(form);
ligarEndereco(blocoEndereco);
ligarValidacaoCPF(document.getElementById('cpf'), document.getElementById('cpf-dica'));

function erro(msg, campo) {
    aviso.innerHTML = `<div class="alert alert-err">${esc(msg)}</div>`;
    if (campo) campo.focus();
    window.scrollTo({ top: 0, behavior: 'smooth' });
}

form.addEventListener('submit', async (e) => {
    e.preventDefault();
    aviso.innerHTML = '';

    const v = (id) => document.getElementById(id).value.trim();
    const dados = {
        nome: v('nome'), email: v('email'), telefone: v('telefone'),
        cpf: v('cpf'), identidade: v('identidade'), senha: document.getElementById('senha').value
    };
    const endereco = lerEndereco(blocoEndereco);

    if (!dados.nome || !dados.email || !dados.telefone || !dados.cpf || !dados.senha) {
        return erro('Preencha todos os campos obrigatórios.');
    }
    if (!/^\S+@\S+\.\S+$/.test(dados.email)) return erro('Informe um e-mail válido.', document.getElementById('email'));
    if (dados.telefone.replace(/\D/g, '').length < 10) return erro('Informe um telefone válido com DDD.', document.getElementById('telefone'));
    if (!validarCPF(dados.cpf)) return erro('CPF inválido. Confira os números digitados.', document.getElementById('cpf'));
    if (dados.senha.length < 6) return erro('A senha deve ter pelo menos 6 caracteres.', document.getElementById('senha'));
    if (dados.senha !== document.getElementById('senha2').value) return erro('As senhas não conferem.', document.getElementById('senha2'));
    if (!enderecoCompleto(endereco)) return erro('Preencha o endereço completo (informe o CEP para autocompletar).', document.getElementById('cep'));

    const btn = document.getElementById('btn-cadastrar');
    btn.disabled = true;
    btn.textContent = 'Criando conta...';
    try {
        await api('/usuarios', { method: 'POST', body: { ...dados, ...endereco }, auth: false });
        location.href = 'login.html?cadastro=1';
    } catch (err) {
        erro(err.message);
        btn.disabled = false;
        btn.textContent = 'Criar conta';
    }
});
