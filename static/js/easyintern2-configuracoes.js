
(() => {
    const secao = document.getElementById('section-configuracoes');
    if (!secao) return;

    const temaOriginal = secao.querySelector('.settings-card');
    const dashboardOriginal = document.getElementById('card-editar-dashboards');
    const botaoTema = document.getElementById('btn-theme-toggle');

    const destinoTema = document.getElementById('es-theme-original');
    const destinoDashboard = document.getElementById('es-dashboard-original');

    if (!temaOriginal || !dashboardOriginal || !botaoTema ||
        !destinoTema || !destinoDashboard) {
        console.error('Estrutura de configuracoes incompleta.');
        return;
    }

    // Mover os elementos sem recriar seus eventos.
    destinoTema.append(temaOriginal);
    destinoDashboard.append(dashboardOriginal);

    const abas = [...secao.querySelectorAll('[data-es-tab]')];
    const paineis = [...secao.querySelectorAll('[data-es-panel]')];

    function abrirAba(nome) {
        abas.forEach(botao => {
            const ativo = botao.dataset.esTab === nome;
            if (botao.classList.contains('active') !== ativo) botao.classList.toggle('active', ativo);
            const pressionado = String(ativo);
            if (botao.getAttribute('aria-pressed') !== pressionado) botao.setAttribute('aria-pressed', pressionado);
        });

        paineis.forEach(painel => {
            painel.hidden = painel.dataset.esPanel !== nome;
        });
    }

    abas.forEach(botao => {
        botao.addEventListener('click', () => {
            abrirAba(botao.dataset.esTab);
        });
    });

    // Reutilizar a navegacao existente.
    secao.querySelectorAll('[data-es-go]').forEach(botao => {
        const destino = document.getElementById(botao.dataset.esGo);

        if (!destino) {
            botao.disabled = true;
            botao.title = 'Navegacao indisponivel';
            return;
        }

        botao.addEventListener('click', () => destino.click());
    });

    const temas = [...secao.querySelectorAll('[data-es-theme]')];

    function temaAtual() {
        return document.body.dataset.theme === 'dark'
            ? 'dark'
            : 'light';
    }

    function sincronizarTema() {
        const atual = temaAtual();

        temas.forEach(botao => {
            const ativo = botao.dataset.esTheme === atual;
            if (botao.classList.contains('active') !== ativo) botao.classList.toggle('active', ativo);
            const pressionado = String(ativo);
            if (botao.getAttribute('aria-pressed') !== pressionado) botao.setAttribute('aria-pressed', pressionado);
        });
    }

    temas.forEach(botao => {
        botao.addEventListener('click', () => {
            if (temaAtual() !== botao.dataset.esTheme) {
                botaoTema.click();
            }

            sincronizarTema();
        });
    });

    new MutationObserver(sincronizarTema).observe(document.body, {
        attributes: true,
        attributeFilter: ['data-theme']
    });

    abrirAba('conta');
    sincronizarTema();
})();



// EI2-SETTINGS-OFFICIAL-PROTOTYPE
(() => {
    const secao = document.getElementById(
        'section-configuracoes'
    );

    if (!secao) return;

    const menu = secao.querySelector('.es-menu');
    const content = secao.querySelector('.es-content');

    if (!menu || !content) return;

    const dados = [
        ['conta', 'Conta',
         'Dados de acesso e seguran\u00e7a',
         'bi-person'],

        ['privacidade', 'Privacidade',
         'Quem pode ver seu perfil e projetos',
         'bi-shield-check'],

        ['notificacoes', 'Notifica\u00e7\u00f5es',
         'E-mails e alertas da plataforma',
         'bi-bell'],

        ['acessibilidade', 'Acessibilidade',
         'Texto, contraste, cores e Libras',
         'bi-universal-access'],

        ['aparencia', 'Apar\u00eancia',
         'Tema claro ou escuro',
         'bi-palette'],

        ['dashboard', 'Dashboard',
         'Personaliza\u00e7\u00e3o do seu painel',
         'bi-grid']
    ];

    const anteriores = new Map(
        [...menu.querySelectorAll('[data-es-tab]')]
        .map(b => [b.dataset.esTab, b])
    );

    const voltar = document.createElement('button');

    voltar.type = 'button';
    voltar.className = 'es-back';
    voltar.innerHTML =
        '<i class="bi bi-arrow-left"></i> Voltar para configura\u00e7\u00f5es';

    content.before(voltar);

    // GAB-V16: devolver o foco ao controle que abriu o painel.
    let ultimoBotao = null;
    function mostrarMenu(restaurarFoco = false) {
        menu.hidden = false;
        content.hidden = true;
        voltar.hidden = true;
        const destino = ultimoBotao;
        ultimoBotao = null;
        if (restaurarFoco && destino && !destino.disabled &&
            destino.isConnected && destino.getClientRects().length) {
            destino.focus();
        }
    }

    dados.forEach(([id, nome, descricao, icone]) => {
        let botao = anteriores.get(id);

        if (!botao) {
            botao = document.createElement('button');
            botao.type = 'button';
            botao.disabled = true;
            botao.setAttribute('aria-disabled', 'true');
        }

        botao.classList.remove('active');

        botao.innerHTML = `
            <i class="bi ${icone}"></i>
            <span class="es-option-text">
                <strong>${nome}</strong>
                <small>${descricao}</small>
            </span>
            <i class="bi bi-chevron-right es-option-arrow"></i>
        `;

        menu.append(botao);

        if (!botao.disabled) {
            botao.addEventListener('click', () => {
                ultimoBotao = botao;
                menu.hidden = true;
                content.hidden = false;
                voltar.hidden = false;

                secao.scrollIntoView({
                    block: 'start'
                });
                voltar.focus({preventScroll: true});
            });
        }
    });

    voltar.addEventListener('click', () => mostrarMenu(true));

    new MutationObserver(() => {
        if (!secao.classList.contains('active')) {
            mostrarMenu();
        }
    }).observe(secao, {
        attributes: true,
        attributeFilter: ['class']
    });

    mostrarMenu();
})();

// EI2-NOTIFICACOES-PRIVACIDADE-API
(() => {
    const $ = id => document.getElementById(id);

    const campos = {
        solicitacoes_conexao: $('notif-solicitacoes'),
        conexoes_aceitas: $('notif-aceites'),
        mensagens: $('notif-mensagens')
    };

    const salvar = $('notif-salvar');
    const publico = $('privacidade-publico');
    const salvarPrivacidade = $('privacidade-salvar');

    // GAB-V10: a politica de privacidade nao pode bloquear notificacoes.
    const temNotificacoes = Boolean(salvar && $('notif-feedback') &&
        Object.values(campos).every(Boolean));
    const temPrivacidade = Boolean(publico && salvarPrivacidade &&
        $('privacidade-feedback'));
    if (!temNotificacoes && !temPrivacidade) return;
    let carregandoNotificacoes = false;

    async function api(url, options = {}) {
        const token =
            localStorage.getItem('easyintern_token') ||
            localStorage.getItem('ag_token');

        if (!token) {
            throw new Error('Sessao indisponivel.');
        }

        const resposta = await fetch(url, {
            ...options,
            cache: 'no-store',
            signal: AbortSignal.timeout(12000),
            headers: {
                Authorization: `Bearer ${token}`,
                'Content-Type': 'application/json'
            }
        });

        const dados = await resposta.json().catch(() => ({}));
        const sessaoAtual = localStorage.getItem('easyintern_token') ||
            localStorage.getItem('ag_token');
        if (token !== sessaoAtual) throw new Error('Sessao alterada. Entre novamente.');

        if (!resposta.ok) {
            throw new Error(
                typeof dados.detail === 'string'
                    ? dados.detail
                    : 'Nao foi possivel concluir a operacao.'
            );
        }

        return dados;
    }


    // MARCO - VIS-31 NOTIFICATION FEEDBACK

    function feedbackPreferencias(texto = '', estado = '') {
        const feedback = $('notif-feedback');

        if (!feedback) return;

        feedback.replaceChildren();
        feedback.hidden = !texto;

        if (!texto) {
            delete feedback.dataset.status;
            return;
        }

        feedback.dataset.status = estado;

        feedback.setAttribute('role', 'status');
        feedback.setAttribute('aria-live', 'polite');

        const icones = {
            success: 'bi-check-circle-fill',
            loading: 'bi-arrow-repeat',
            error: 'bi-exclamation-circle-fill'
        };

        const icone = document.createElement('i');
        icone.className = 'bi ' + (icones[estado] || 'bi-info-circle');
        icone.setAttribute('aria-hidden', 'true');

        const mensagem = document.createElement('span');
        mensagem.textContent = texto;

        feedback.append(icone, mensagem);
    }

    function bloquearPreferencias(bloquear) {
        Object.values(campos).forEach(
            campo => campo.disabled = bloquear
        );

        salvar.disabled = bloquear;
    }

    async function carregarPreferencias() {
        if (!temNotificacoes || carregandoNotificacoes) return;
        carregandoNotificacoes = true;
        bloquearPreferencias(true);
        feedbackPreferencias('Carregando prefer\u00eancias...', 'loading');

        try {
            const dados = await api(
                '/api/notificacoes/preferencias'
            );

            if (!Object.keys(campos).every(chave => typeof dados[chave] === 'boolean')) {
                throw new Error('Preferências indisponíveis. Abra Notificações novamente.');
            }
            Object.entries(campos).forEach(([chave, campo]) => {
                campo.checked = dados[chave];
            });

            feedbackPreferencias();
            bloquearPreferencias(false);

        } catch (erro) {
            feedbackPreferencias('N\u00e3o foi poss\u00edvel carregar. Volte e abra Notifica\u00e7\u00f5es novamente.', 'error');
        } finally {
            carregandoNotificacoes = false;
        }
    }

    if (temNotificacoes) salvar.addEventListener('click', async () => {
        if (carregandoNotificacoes || salvar.disabled) return;
        carregandoNotificacoes = true;
        const dados = Object.fromEntries(
            Object.entries(campos).map(
                ([chave, campo]) => [chave, campo.checked]
            )
        );

        bloquearPreferencias(true);

        feedbackPreferencias('Salvando prefer\u00eancias...', 'loading');

        try {
            await api('/api/notificacoes/preferencias', {
                method: 'PUT',
                body: JSON.stringify(dados)
            });

            feedbackPreferencias('Prefer\u00eancias salvas com sucesso.', 'success');

        } catch (erro) {
            feedbackPreferencias(erro.message, 'error');
        } finally {
            carregandoNotificacoes = false;
            bloquearPreferencias(false);
        }
    });

    async function carregarPrivacidade() {
        if (!temPrivacidade) return;
        publico.disabled = true;
        salvarPrivacidade.disabled = true;

        try {
            const dados = await api(
                '/api/social/meu-perfil/visibilidade'
            );

            publico.value = String(Boolean(dados.perfil_publico));

            $('privacidade-feedback').textContent = '';

            publico.disabled = false;
            salvarPrivacidade.disabled = false;

        } catch (erro) {
            $('privacidade-feedback').textContent =
                erro.message;
        }
    }

    if (temPrivacidade) salvarPrivacidade.addEventListener('click', async () => {
        publico.disabled = true;
        salvarPrivacidade.disabled = true;

        try {
            await api('/api/social/meu-perfil/visibilidade', {
                method: 'PATCH',
                body: JSON.stringify({
                    perfil_publico: publico.value === "true"
                })
            });

            $('privacidade-feedback').textContent =
                'Privacidade atualizada com sucesso.';

            document.dispatchEvent(
                new Event('easyintern:privacidade-alterada')
            );

        } catch (erro) {
            $('privacidade-feedback').textContent =
                erro.message;
        } finally {
            publico.disabled = false;
            salvarPrivacidade.disabled = false;
        }
    });

    document.querySelector('[data-es-tab="notificacoes"]')
        ?.addEventListener('click', carregarPreferencias);

    document.querySelector('[data-es-tab="privacidade"]')
        ?.addEventListener('click', carregarPrivacidade);

})();


// GABRIEL - EXTRA-G03
(() => {
    const campo = document.getElementById('ei-perfil-visibilidade');
    const status = document.getElementById('ei-perfil-visibilidade-status');
    if (!campo || !status) return;

    const url = '/api/social/meu-perfil/visibilidade';

    async function carregar() {
        campo.disabled = true;

        try {
            const dados = await apiFetch(url);
            campo.value = String(dados.perfil_publico);
            campo.disabled = false;
        } catch {
            status.textContent = 'Visibilidade indisponivel.';
        }
    }

    campo.addEventListener('change', async () => {
        campo.disabled = true;
        status.textContent = 'Salvando...';

        try {
            const dados = await apiFetch(
                url,
                {perfil_publico: campo.value === 'true'},
                'PATCH'
            );

            campo.value = String(dados.perfil_publico);

            const configuracao =
                document.getElementById('privacidade-publico');

            if (configuracao) configuracao.value = campo.value;

            document.dispatchEvent(
                new Event('easyintern:privacidade-alterada')
            );

            status.textContent = 'Visibilidade salva.';
        } catch {
            status.textContent = 'Falha ao salvar.';
            await carregar();
        } finally {
            campo.disabled = false;
        }
    });

    document.addEventListener(
        'easyintern:privacidade-alterada',
        carregar
    );

    carregar();
})();
