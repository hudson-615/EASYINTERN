
(() => {
    const recrutadores = document.getElementById('em-recruiters');
    const rede = document.getElementById('em-network');

    const painelRecrutadores =
        document.getElementById('em-recruiter-panel');

    const painelRede =
        document.getElementById('em-network-panel');

    if (!recrutadores || !rede ||
        !painelRecrutadores || !painelRede) return;

    function alternar(social) {
        recrutadores.classList.toggle('active', !social);
        rede.classList.toggle('active', social);

        recrutadores.setAttribute(
            'aria-pressed', String(!social)
        );

        rede.setAttribute(
            'aria-pressed', String(social)
        );

        painelRecrutadores.hidden = social;
        painelRede.hidden = !social;
    }

    recrutadores.onclick = () => alternar(false);
    rede.onclick = () => alternar(true);

    alternar(false);
})();


// EI2-MESSAGES-NAVIGATION

(() => {
    const secao = document.getElementById('section-chat');
    if (!secao) return;

    let estavaAtiva = false;

    function atualizar() {
        const ativa = secao.classList.contains('active');

        if (ativa && !estavaAtiva) {
            requestAnimationFrame(() => {
                window.scrollTo(0, 0);

                for (
                    let el = secao.parentElement;
                    el;
                    el = el.parentElement
                ) {
                    el.scrollTop = 0;
                }
            });
        }

        estavaAtiva = ativa;
    }

    new MutationObserver(atualizar).observe(secao, {
        attributes: true,
        attributeFilter: ['class']
    });

    atualizar();
})();



// EI2-CHAT-OFFICIAL

(() => {
    const secao = document.getElementById('section-chat');
    if (!secao) return;

    const buscar = document.getElementById('ec-search-conversations');
    const lista = document.getElementById('chat-conversas');
    const mensagens = document.getElementById('chat-mensagens');

    const chat = document.getElementById('ec-tab-chat');
    const notificacoes = document.getElementById('ec-tab-notifications');
    const painelNotificacoes = document.getElementById('ec-notifications');

    const recrutadores = document.getElementById('em-recruiters');
    const rede = document.getElementById('em-network');
    const painelRecrutadores = document.getElementById('em-recruiter-panel');
    const painelRede = document.getElementById('em-network-panel');

    if (!buscar || !lista || !mensagens) return;

    const temAbas = Boolean(
        chat && notificacoes && painelNotificacoes &&
        recrutadores && rede && painelRecrutadores && painelRede
    );

    const tipos = secao.querySelector('.em-tabs');

    function alternarNotificacoes(ativo) {
        if (!temAbas) return;
        chat.classList.toggle('active', !ativo);
        notificacoes.classList.toggle('active', ativo);

        chat.setAttribute('aria-pressed', String(!ativo));
        notificacoes.setAttribute('aria-pressed', String(ativo));

        tipos.hidden = ativo;
        painelNotificacoes.hidden = !ativo;

        if (ativo) {
            painelRecrutadores.hidden = true;
            painelRede.hidden = true;
        } else {
            if (rede.getAttribute('aria-pressed') === 'true') {
                rede.click();
            } else {
                recrutadores.click();
            }
        }
    }

    chat?.addEventListener('click', () => alternarNotificacoes(false));
    notificacoes?.addEventListener('click', () => alternarNotificacoes(true));

    function normalizar(texto) {
        return texto.toLowerCase()
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '');
    }

    const feedback = document.createElement('p');
    feedback.id = 'ec-search-feedback';
    feedback.setAttribute('role', 'status');
    feedback.textContent = 'Nenhuma conversa encontrada.';
    feedback.hidden = true;
    lista.after(feedback);

    function filtrar() {
        const termo = normalizar(buscar.value.trim());
        const botoes = [...lista.querySelectorAll('.ei-chat-conversa')];

        let encontrados = 0;

        botoes.forEach(botao => {
            const nome = botao.querySelector('strong')?.textContent || '';

            const iniciais = nome.trim().split(/\s+/)
                .slice(0, 2)
                .map(p => p.charAt(0))
                .join('')
                .toUpperCase();

            botao.dataset.ecInitials = iniciais || '?';

            const visivel = normalizar(botao.textContent).includes(termo);

            botao.hidden = !visivel;

            if (visivel) encontrados++;
        });

        feedback.hidden = !termo || !botoes.length || encontrados > 0;
    }

    buscar.addEventListener('input', filtrar);

    function estadoVazio(elemento, icone, titulo, descricao) {
        const bloco = document.createElement('div');
        bloco.className = 'ec-empty';

        const simbolo = document.createElement('i');
        simbolo.className = 'bi ' + icone;
        simbolo.setAttribute('aria-hidden', 'true');

        const texto = document.createElement('strong');
        texto.textContent = titulo;

        const detalhes = document.createElement('p');
        detalhes.textContent = descricao;

        bloco.append(simbolo, texto, detalhes);
        elemento.replaceChildren(bloco);
    }

    function atualizarLista() {
        if (lista.textContent.trim() === 'Nenhuma conversa iniciada.') {
            estadoVazio(
                lista,
                'bi-chat-left-text',
                'Nenhuma conversa',
                temAbas ? 'Suas conversas com recrutadores aparecer\u00e3o aqui.' : 'Suas conversas com candidatos aparecer\u00e3o aqui.'
            );
        }

        filtrar();
    }

    function atualizarMensagens() {
        const texto = mensagens.textContent.trim();

        if (texto === 'Nenhuma conversa selecionada.') {
            estadoVazio(
                mensagens,
                'bi-chat-dots',
                'Selecione uma conversa',
                temAbas ? 'Acompanhe seus processos seletivos e converse com recrutadores.' : 'Acompanhe seus processos seletivos e converse com candidatos.'
            );
        } else if (texto === 'Nenhuma mensagem nesta conversa.') {
            estadoVazio(
                mensagens,
                'bi-chat-dots',
                'Nenhuma mensagem',
                'As mensagens desta conversa aparecer\u00e3o aqui.'
            );
        }
    }

    new MutationObserver(atualizarLista).observe(lista, {
        childList: true,
        subtree: true,
        characterData: true
    });

    new MutationObserver(atualizarMensagens).observe(mensagens, {
        childList: true,
        subtree: true,
        characterData: true
    });

    const enviar = document.getElementById('chat-enviar');

    if (enviar) {
        enviar.setAttribute('aria-label', 'Enviar mensagem');
        enviar.title = 'Enviar mensagem';
    }

    atualizarLista();
    atualizarMensagens();
    alternarNotificacoes(false);
})();



// EI2-CHAT-ENTER-SEND
(() => {
    const campo = document.getElementById('chat-conteudo');
    const enviar = document.getElementById('chat-enviar');

    if (!campo || !enviar) return;

    campo.addEventListener('keydown', event => {
        if (
            event.key !== 'Enter' ||
            event.shiftKey ||
            event.isComposing
        ) return;

        event.preventDefault();

        if (
            event.repeat ||
            campo.disabled ||
            enviar.disabled ||
            !campo.value.trim()
        ) return;

        enviar.click();
    });
})();

// EI2-CENTRAL-NOTIFICACOES
(() => {
    const $ = id => document.getElementById(id);

    const aba = $('ec-tab-notifications');
    const painel = $('ec-notifications');
    const lista = $('ec-notif-list');
    const lerTodas = $('ec-notif-read-all');
    const feedback = $('ec-notif-feedback');
    const mais = $('ec-notif-more');

    if (!aba || !painel || !lista ||
        !lerTodas || !feedback || !mais) return;

    const contador = document.createElement('span');
    contador.hidden = true;
    contador.style.marginLeft = '8px';
    contador.setAttribute('aria-live', 'polite');

    aba.append(contador);

    let pagina = 1;
    let carregando = false;
    let temProxima = false;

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
            headers: {
                Authorization: `Bearer ${token}`
            }
        });

        const dados = await resposta.json().catch(() => ({}));

        if (!resposta.ok) {
            throw new Error(
                typeof dados.detail === 'string'
                    ? dados.detail
                    : 'Nao foi possivel carregar as notificacoes.'
            );
        }

        return dados;
    }

    function mostrarContador(total) {
        contador.textContent =
            total > 99 ? '99+' : String(total);

        contador.hidden = total === 0;
        lerTodas.disabled = total === 0;
    }

    async function atualizarContador() {
        try {
            const dados = await api(
                '/api/notificacoes/contador'
            );

            mostrarContador(dados.nao_lidas);

        } catch {
            contador.hidden = true;
            lerTodas.disabled = true;
        }
    }

    function criarNotificacao(item) {
        const linha = document.createElement('div');
        linha.className = 'es-row';

        const detalhes = document.createElement('div');
        const titulo = document.createElement('strong');
        const texto = document.createElement('p');
        const data = document.createElement('small');

        const tipos = {
            SOLICITACAO_CONEXAO: 'Nova solicitação',
            CONEXAO_ACEITA: 'Conexão aceita',
            NOVA_MENSAGEM: 'Nova mensagem'
        };

        titulo.textContent =
            tipos[item.tipo_evento] || 'Notificação';

        const mensagens = {
            SOLICITACAO_CONEXAO: 'Voc\u00ea recebeu uma solicita\u00e7\u00e3o de conex\u00e3o.',
            CONEXAO_ACEITA: 'Sua solicita\u00e7\u00e3o de conex\u00e3o foi aceita.',
            NOVA_MENSAGEM: 'Voc\u00ea recebeu uma nova mensagem.'
        };

        texto.textContent =
            mensagens[item.tipo_evento] || item.mensagem;

        data.textContent = item.criado_em
            ? new Date(item.criado_em).toLocaleString('pt-BR')
            : '';

        detalhes.append(titulo, texto, data);
        linha.append(detalhes);

        if (!item.lida) {
            const botao = document.createElement('button');

            botao.type = 'button';
            botao.className = 'es-button';
            botao.textContent = 'Marcar como lida';

            botao.onclick = async () => {
                botao.disabled = true;

                try {
                    await api(
                        `/api/notificacoes/${item.id_notificacao}/leitura`,
                        { method: 'PATCH' }
                    );

                    botao.remove();
                    await atualizarContador();

                } catch (erro) {
                    feedback.textContent = erro.message;
                    botao.disabled = false;
                }
            };

            linha.append(botao);
        }

        return linha;
    }

    async function carregar(reiniciar = true) {
        if (carregando) return;

        carregando = true;
        mais.disabled = true;

        const destino = reiniciar ? 1 : pagina + 1;

        try {
            const dados = await api(
                `/api/notificacoes?pagina=${destino}&limite=30`
            );

            if (reiniciar) lista.replaceChildren();

            pagina = destino;
            temProxima = dados.tem_proxima;

            dados.items.forEach(item => {
                lista.append(criarNotificacao(item));
            });

            feedback.textContent =
                dados.total === 0
                    ? 'Nenhuma notificação disponível.'
                    : '';

            mostrarContador(dados.nao_lidas);
            mais.hidden = !temProxima;

        } catch (erro) {
            feedback.textContent = erro.message;

        } finally {
            carregando = false;
            mais.disabled = false;
        }
    }

    aba.addEventListener('click', () => carregar(true));

    mais.addEventListener('click', () => {
        if (temProxima) carregar(false);
    });

    lerTodas.addEventListener('click', async () => {
        lerTodas.disabled = true;

        try {
            await api('/api/notificacoes/ler-todas', {
                method: 'PATCH'
            });

            await carregar(true);

        } catch (erro) {
            feedback.textContent = erro.message;
            await atualizarContador();
        }
    });

    atualizarContador();

    setInterval(() => {
        if (!document.hidden) atualizarContador();
    }, 10000);

    window.addEventListener('focus', atualizarContador);
})();

// EI2-HEADER-NOTIFICATIONS-API
(() => {
    const botao = document.getElementById(
        'ei2-notification-toggle'
    );

    const lista = document.getElementById(
        'ei2-header-notification-list'
    );

    if (!botao || !lista) return;

    const contador = document.createElement('span');
    contador.hidden = true;
    contador.style.fontSize = '11px';
    contador.style.color = '#a855f7';
    contador.style.fontWeight = 'bold';

    botao.append(contador);

    async function api(url, method = 'GET') {
        const token =
            localStorage.getItem('easyintern_token') ||
            localStorage.getItem('ag_token');

        if (!token) throw new Error('Sessao indisponivel.');

        const resposta = await fetch(url, {
            method,
            cache: 'no-store',
            headers: {
                Authorization: `Bearer ${token}`
            }
        });

        if (!resposta.ok) {
            throw new Error('Notificacoes indisponiveis.');
        }

        return resposta.json();
    }

    function mostrarContador(total) {
        contador.hidden = total === 0;
        contador.textContent =
            total > 99 ? '99+' : String(total);
    }

    async function atualizarContador() {
        try {
            const dados = await api(
                '/api/notificacoes/contador'
            );

            mostrarContador(dados.nao_lidas);

        } catch {
            contador.hidden = true;
        }
    }

    async function carregar() {
        try {
            const dados = await api(
                '/api/notificacoes?limite=5'
            );

            lista.replaceChildren();

            mostrarContador(dados.nao_lidas);

            if (!dados.items.length) {
                lista.textContent =
                    'Nenhuma notific\u00e7\u00e3o dispon\u00edvel.';
                return;
            }

            const textos = {
                SOLICITACAO_CONEXAO:
                    'Voc\u00ea recebeu uma solicita\u00e7\u00e3o de conex\u00e3o.',
                CONEXAO_ACEITA:
                    'Sua solicita\u00e7\u00e3o de conex\u00e3o foi aceita.',
                NOVA_MENSAGEM:
                    'Voc\u00ea recebeu uma nova mensagem.'
            };

            dados.items.forEach(item => {
                const linha = document.createElement('div');
                linha.style.padding = '12px';
                linha.style.borderBottom =
                    '1px solid rgba(128,128,128,.2)';

                const texto = document.createElement('p');

                texto.textContent =
                    textos[item.tipo_evento] || item.mensagem;

                linha.append(texto);

                if (!item.lida) {
                    const ler = document.createElement('button');

                    ler.type = 'button';
                    ler.className = 'es-button';
                    ler.textContent = 'Marcar como lida';

                    ler.onclick = async () => {
                        ler.disabled = true;

                        try {
                            await api(
                                `/api/notificacoes/${item.id_notificacao}/leitura`,
                                'PATCH'
                            );

                            await carregar();

                        } catch {
                            ler.disabled = false;
                        }
                    };

                    linha.append(ler);
                }

                lista.append(linha);
            });

        } catch {
            lista.textContent =
                'N\u00e3o foi poss\u00edvel carregar as notifica\u00e7\u00f5es.';
        }
    }

    botao.addEventListener('click', () => {
        if (botao.getAttribute('aria-expanded') === 'true') {
            carregar();
        }
    });

    atualizarContador();

    setInterval(() => {
        if (!document.hidden) atualizarContador();
    }, 10000);
})();
