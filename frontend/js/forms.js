/* =========================================================
   Formulários: validação de CPF, máscaras e ViaCEP
   ========================================================= */

/* ---------- CPF (validação matemática pela fórmula oficial) ---------- */
function validarCPF(cpf) {
    const limpo = String(cpf || '').replace(/\D/g, '');
    if (limpo.length !== 11 || /^(\d)\1+$/.test(limpo)) return false;

    let soma = 0;
    for (let i = 0; i < 9; i++) soma += parseInt(limpo[i], 10) * (10 - i);
    let resto = (soma * 10) % 11;
    if (resto === 10 || resto === 11) resto = 0;
    if (resto !== parseInt(limpo[9], 10)) return false;

    soma = 0;
    for (let i = 0; i < 10; i++) soma += parseInt(limpo[i], 10) * (11 - i);
    resto = (soma * 10) % 11;
    if (resto === 10 || resto === 11) resto = 0;
    return resto === parseInt(limpo[10], 10);
}

/* ---------- Máscaras ---------- */
const Mascaras = {
    cpf(v) {
        const d = v.replace(/\D/g, '').slice(0, 11);
        return d.replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})(\d{1,2})$/, '$1-$2');
    },
    telefone(v) {
        const d = v.replace(/\D/g, '').slice(0, 11);
        if (d.length <= 10) return d.replace(/(\d{2})(\d)/, '($1) $2').replace(/(\d{4})(\d)/, '$1-$2');
        return d.replace(/(\d{2})(\d)/, '($1) $2').replace(/(\d{5})(\d)/, '$1-$2');
    },
    cep(v) {
        const d = v.replace(/\D/g, '').slice(0, 8);
        return d.replace(/(\d{5})(\d)/, '$1-$2');
    }
};

// Aplica as máscaras nos inputs com data-mask="cpf|telefone|cep" dentro de "raiz"
function aplicarMascaras(raiz = document) {
    raiz.querySelectorAll('[data-mask]').forEach(input => {
        const tipo = input.dataset.mask;
        if (!Mascaras[tipo]) return;
        input.addEventListener('input', () => { input.value = Mascaras[tipo](input.value); });
        input.value = Mascaras[tipo](input.value);
    });
}

// Validação visual do CPF enquanto digita (campo com data-mask="cpf")
function ligarValidacaoCPF(input, dica) {
    const checar = () => {
        const v = input.value;
        if (!v) { input.classList.remove('invalid'); if (dica) { dica.textContent = ''; dica.className = 'hint'; } return; }
        if (v.replace(/\D/g, '').length < 11) { input.classList.remove('invalid'); if (dica) dica.textContent = ''; return; }
        const ok = validarCPF(v);
        input.classList.toggle('invalid', !ok);
        if (dica) { dica.textContent = ok ? 'CPF válido' : 'CPF inválido'; dica.className = 'hint ' + (ok ? 'ok' : 'err'); }
    };
    input.addEventListener('input', checar);
    input.addEventListener('blur', checar);
}

/* ---------- ViaCEP ---------- */
async function buscarCEP(cep) {
    const limpo = String(cep).replace(/\D/g, '');
    if (limpo.length !== 8) throw new Error('O CEP deve ter 8 dígitos.');
    let resposta;
    try {
        resposta = await fetch(`https://viacep.com.br/ws/${limpo}/json/`);
    } catch {
        throw new Error('Não foi possível consultar o ViaCEP. Preencha o endereço manualmente.');
    }
    if (!resposta.ok) throw new Error('CEP inválido.');
    const dados = await resposta.json();
    if (dados.erro) throw new Error('CEP não encontrado.');
    return dados;
}

/* ---------- Bloco de endereço reutilizável (cadastro, perfil, carrinho) ---------- */
function enderecoHTML() {
    return `
    <div class="form-grid cols-3">
      <div class="field">
        <label for="cep">CEP *</label>
        <input id="cep" name="cep" data-mask="cep" inputmode="numeric" autocomplete="postal-code" placeholder="00000-000" maxlength="9" required>
        <span class="hint" data-cep-status></span>
      </div>
      <div class="field span-2">
        <label for="logradouro">Rua / Logradouro *</label>
        <input id="logradouro" name="logradouro" maxlength="70" autocomplete="address-line1" required>
      </div>
      <div class="field">
        <label for="numero">Número *</label>
        <input id="numero" name="numero" maxlength="12" required>
      </div>
      <div class="field span-2">
        <label for="complemento">Complemento</label>
        <input id="complemento" name="complemento" maxlength="100">
      </div>
      <div class="field">
        <label for="bairro">Bairro *</label>
        <input id="bairro" name="bairro" maxlength="70" required>
      </div>
      <div class="field">
        <label for="localidade">Cidade *</label>
        <input id="localidade" name="localidade" maxlength="70" required>
      </div>
      <div class="field">
        <label for="uf">UF *</label>
        <input id="uf" name="uf" maxlength="2" style="text-transform:uppercase" required>
      </div>
    </div>`;
}

const CAMPOS_ENDERECO = ['cep', 'logradouro', 'complemento', 'bairro', 'localidade', 'uf', 'numero'];

// Liga o autocompletar: ao digitar o CEP completo consulta o ViaCEP e preenche rua, bairro, cidade e UF
function ligarEndereco(raiz) {
    const campo = (n) => raiz.querySelector(`[name="${n}"]`);
    const cep = campo('cep');
    const status = raiz.querySelector('[data-cep-status]');
    if (!cep) return;

    const travar = (travado) => {
        ['localidade', 'uf'].forEach(n => { if (campo(n)) campo(n).readOnly = travado; });
    };
    const dica = (txt, tipo = '') => { if (status) { status.textContent = txt; status.className = 'hint ' + tipo; } };

    async function consultar() {
        const limpo = cep.value.replace(/\D/g, '');
        if (limpo.length !== 8) { dica(''); return; }
        dica('Buscando endereço...');
        try {
            const d = await buscarCEP(limpo);
            campo('logradouro').value = d.logradouro || campo('logradouro').value;
            campo('bairro').value = d.bairro || campo('bairro').value;
            campo('localidade').value = d.localidade || '';
            campo('uf').value = (d.uf || '').toUpperCase();
            travar(true);
            dica('Endereço encontrado', 'ok');
            // avisa o carrinho para recalcular o frete
            campo('uf').dispatchEvent(new Event('input', { bubbles: true }));
            (d.logradouro ? campo('numero') : campo('logradouro')).focus();
        } catch (e) {
            travar(false); // permite digitar manualmente se a consulta falhar
            dica(e.message, 'err');
        }
    }

    cep.addEventListener('input', () => {
        if (cep.value.replace(/\D/g, '').length === 8) consultar();
        else { travar(false); dica(''); }
    });
}

function lerEndereco(raiz) {
    const dados = {};
    CAMPOS_ENDERECO.forEach(n => {
        const el = raiz.querySelector(`[name="${n}"]`);
        dados[n] = el ? el.value.trim() : '';
    });
    dados.uf = dados.uf.toUpperCase();
    return dados;
}

function preencherEndereco(raiz, dados) {
    CAMPOS_ENDERECO.forEach(n => {
        const el = raiz.querySelector(`[name="${n}"]`);
        if (el && dados && dados[n] != null) el.value = dados[n];
    });
    const cep = raiz.querySelector('[name="cep"]');
    if (cep) cep.value = Mascaras.cep(cep.value);
}

function enderecoCompleto(e) {
    return !!(e.cep && e.cep.replace(/\D/g, '').length === 8 && e.logradouro && e.bairro && e.localidade && e.uf.length === 2 && e.numero);
}
