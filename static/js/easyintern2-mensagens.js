function dataUtcV47(valor) {
        if (typeof valor !== "string") return new Date(NaN);
        const texto = valor.trim().replace(" ", "T");
        // MySQL returns UTC wall-clock values without an offset in production.
        const semFuso = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?$/.test(texto);
        return new Date(semFuso ? texto + "Z" : texto);
    }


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
        const mudouV53 = painelRecrutadores.hidden !== social || painelRede.hidden !== !social;
        for (const [botao, ativo] of [[recrutadores, !social], [rede, social]]) {
            if (botao.classList.contains('active') !== ativo) {
                botao.classList.toggle('active', ativo);
            }
            if (botao.getAttribute('aria-pressed') !== String(ativo)) {
                botao.setAttribute('aria-pressed', String(ativo));
            }
        }
        if (painelRecrutadores.hidden !== social) painelRecrutadores.hidden = social;
        if (painelRede.hidden !== !social) painelRede.hidden = !social;
        if (mudouV53) window.dispatchEvent(new CustomEvent('ei-chat-aba-v53', {detail:{social}}));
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
        if (!temAbas || ativo) return;

        chat.classList.add('active');
        chat.setAttribute('aria-pressed', 'true');
        notificacoes.classList.remove('active');
        notificacoes.setAttribute('aria-pressed', 'false');

        tipos.hidden = false;

        if (rede.getAttribute('aria-pressed') === 'true') {
            rede.click();
        } else {
            recrutadores.click();
        }
    }

    chat?.addEventListener('click', () => alternarNotificacoes(false));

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

            if (botao.dataset.ecInitials !== (iniciais || '?')) botao.dataset.ecInitials = iniciais || '?';

            const visivel = normalizar(botao.textContent).includes(termo);

            if (botao.hidden !== !visivel) botao.hidden = !visivel;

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
        if (lista.textContent.trim() === 'Carregando conversas...') {
            estadoVazio(
                lista,
                'bi-arrow-repeat',
                'Carregando conversas',
                'Buscando suas mensagens...'
            );
        }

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

    let listaAgendadaV53 = false;
    new MutationObserver(() => {
        if (listaAgendadaV53) return;
        listaAgendadaV53 = true;
        requestAnimationFrame(() => { listaAgendadaV53 = false; atualizarLista(); });
    }).observe(lista, {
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


// EI2-NOTIFICATIONS-FINAL

(() => {
    const $ = id => document.getElementById(id);

    const sino = $('ei2-notification-toggle');
    const painel = $('ei2-notification-panel');
    const listaHeader = $('ei2-header-notification-list');
    const aba = $('ec-tab-notifications');
    const listaCentral = $('ec-notif-list');
    const lerTodas = $('ec-notif-read-all');
    const mais = $('ec-notif-more');
    const feedback = $('ec-notif-feedback');

    if (!sino || !painel || !listaHeader || !aba ||
        !listaCentral || !lerTodas || !mais || !feedback) return;

    let pagina = 1;
    let temProxima = false;
    let atualizando = false;
    let carregando = false;

    const token = () =>
        localStorage.getItem('easyintern_token') ||
        localStorage.getItem('ag_token');

    function criar(tag, classe, texto = '') {
        const elemento = document.createElement(tag);
        elemento.className = classe;
        elemento.textContent = texto;
        return elemento;
    }

    async function api(url, method = 'GET') {
        const sessao = token();

        if (!sessao) throw new Error('Sessão indisponível.');

        const resposta = await fetch(url, {
            method,
            cache: 'no-store',
            headers: {
                Authorization: 'Bearer ' + sessao
            }
        });

        const dados = await resposta.json().catch(() => ({}));

        if (sessao !== token()) {
            throw new Error('Sessão alterada.');
        }

        if (!resposta.ok) {
            throw new Error(
                typeof dados.detail === 'string'
                ? dados.detail
                : 'Notificações indisponíveis.'
            );
        }

        return dados;
    }

    const badgeSino = criar('span', 'ei2-notif-badge');
    const badgeAba = criar('span', 'ei2-notif-tab-badge');
    const badgeRede = criar('span', 'ei2-notif-tab-badge');

    badgeSino.hidden = true;
    badgeAba.hidden = true;
    badgeRede.hidden = true;

    sino.append(badgeSino);
    aba.append(badgeAba);
    $('em-network')?.append(badgeRede);

    function badge(elemento, total) {
        total = Math.max(0, Number(total) || 0);

        const texto = total > 99 ? '99+' : String(total);
        const rotulo = `${total} não lidas`;
        if (elemento.textContent !== texto) elemento.textContent = texto;
        if (elemento.hidden !== (total === 0)) elemento.hidden = total === 0;
        if (elemento.getAttribute('aria-label') !== rotulo) elemento.setAttribute('aria-label', rotulo);
    }

    const lerHeader = criar(
        'button',
        'ei2-notif-action',
        'Marcar todas como lidas'
    );

    lerHeader.type = 'button';

    const verTodas = criar(
        'button',
        'ei2-notif-all',
        'Ver todas as notificações'
    );

    verTodas.type = 'button';

    const statusHeader = criar('p', 'ei2-notif-status');


    // EI2-NOTIFICATIONS-POLISH

    const topo = criar('div', 'ei2-notif-heading');
    const tituloPainel = painel.querySelector('h3');

    if (tituloPainel) {
        tituloPainel.before(topo);
        topo.append(tituloPainel, lerHeader);
    } else {
        listaHeader.before(lerHeader);
    }

    listaHeader.after(statusHeader, verTodas);

    function mostrarTotal(total) {
        badge(badgeSino, total);
        badge(badgeAba, total);
        const desabilitar = !Number(total);
        if (lerTodas.disabled !== desabilitar) lerTodas.disabled = desabilitar;
        if (lerHeader.disabled !== desabilitar) lerHeader.disabled = desabilitar;
    }

    let ultimaConsultaContadoresV48 = 0;
    let sessaoContadoresV48 = null;
    function atualizarContadoresPassivosV48() {
        const cred = token();
        if (!cred || document.hidden || atualizando) return;
        if (cred === sessaoContadoresV48 && Date.now() - ultimaConsultaContadoresV48 < 1500) return;
        return atualizarContadores();
    }

    async function atualizarContadores() {
        if (atualizando || document.hidden || !token()) return;

        atualizando = true;
        const sessao = token();
        sessaoContadoresV48 = sessao;
        ultimaConsultaContadoresV48 = Date.now();

        try {
            const resultados = await Promise.allSettled([
                api('/api/notificacoes/contador'),
                api('/api/social/chat/contador')
            ]);

            if (sessao !== token()) return;
            const geral = resultados[0];
            const social = resultados[1];

            if (geral.status === 'fulfilled') {
                mostrarTotal(geral.value.nao_lidas);
            }

            if (social.status === 'fulfilled') {
                const quantidade = social.value.nao_lidas;

                badge(badgeRede, quantidade);

                window.dispatchEvent(
                    new CustomEvent('ei2-social-unread', {
                        detail: quantidade
                    })
                );
            }
        } finally {
            atualizando = false;
        }
    }

    const tipos = {
        NOVA_MENSAGEM_SOCIAL: {
            titulo: 'Nova mensagem',
            icone: 'bi-chat-dots',
            texto: 'Uma conexão enviou uma mensagem.',
            acao: 'Abrir conversa'
        },
        NOVA_MENSAGEM: {
            titulo: 'Mensagem de recrutamento',
            icone: 'bi-briefcase',
            texto: 'Você recebeu uma nova mensagem.',
            acao: 'Abrir conversa'
        },
        SOLICITACAO_CONEXAO: {
            titulo: 'Nova solicitação',
            icone: 'bi-person-plus',
            texto: 'Você recebeu uma solicitação de conexão.',
            acao: 'Ver solicitações'
        },
        CONEXAO_ACEITA: {
            titulo: 'Conexão aceita',
            icone: 'bi-person-check',
            texto: 'Sua solicitação foi aceita.',
            acao: 'Ver conexões'
        }
    };

    function fecharSino() {
        painel.hidden = true;
        sino.setAttribute('aria-expanded', 'false');
    }

    function abrirCentral() {
        fecharSino();
        navigateTo('notificacoes');
    }

    async function abrirDestino(item) {
        if (item.tipo_evento === 'NOVA_MENSAGEM_SOCIAL') {
            if (!item.destino_chat || !item.destino_candidato) {
                throw new Error('Conversa indisponível.');
            }

            const dados = await api('/api/social/chat/disponiveis');

            const contato = dados.items.find(c =>
                Number(c.id_candidato) ===
                Number(item.destino_candidato)
            );

            if (!contato) {
                throw new Error('Conexão indisponível.');
            }

            $('nav-chat')?.click();

            window.dispatchEvent(
                new CustomEvent('ei2-social-chat', {
                    detail: {
                        id_chat: Number(item.destino_chat),
                        id_candidato: Number(contato.id_candidato),
                        participante_nome: contato.nome
                    }
                })
            );

        } else if (item.tipo_evento === 'NOVA_MENSAGEM') {
            if (!item.destino_chat ||
                !window.EasyInternChat?.abrirPorId) {
                throw new Error('Conversa indisponível.');
            }

            await window.EasyInternChat.abrirPorId(
                item.destino_chat
            );

        } else {
            const menu =
                document.getElementById('nav-pessoas');

            if (!menu) {
                throw new Error('Central de conexoes indisponivel.');
            }

            menu.click();

            const modo =
                item.tipo_evento === 'SOLICITACAO_CONEXAO'
                    ? 'requests'
                    : 'network';

            const root =
                document.getElementById('ei2-social-host')?.shadowRoot;

            const botao = root?.querySelector(
                '[data-mode="' + modo + '"]'
            );

            if (!botao) {
                throw new Error('Aba de conexoes indisponivel.');
            }

            botao.click();

        }

        fecharSino();
    }

    async function marcarLida(item) {
        if (Number(item.lida)) return;

        await api(
            `/api/notificacoes/${item.id_notificacao}/leitura`,
            'PATCH'
        );

        item.lida = true;

        await atualizarContadores();
    }

    function criarNotificacao(item) {
        const tipo = tipos[item.tipo_evento] || {
            titulo: 'Notificação',
            icone: 'bi-bell',
            texto: item.mensagem
        };

        const linha = criar('article', 'ei2-notif-item');

        linha.classList.toggle(
            'nao-lida',
            !Number(item.lida)
        );

        const icone = criar(
            'i',
            'bi ' + tipo.icone + ' ei2-notif-icon'
        );

        const detalhes = criar('div', 'ei2-notif-content');

        const titulo = criar('strong', '', tipo.titulo);
        const texto = criar('p', '', tipo.texto);

        const data = criar(
            'small', '',
            item.criado_em
            ? dataUtcV47(item.criado_em).toLocaleString('pt-BR')
            : ''
        );

        const acoes = criar('div', 'ei2-notif-actions');

        if (tipo.acao) {
            const abrir = criar(
                'button',
                'ei2-notif-action',
                tipo.acao
            );

            abrir.type = 'button';

            abrir.onclick = async () => {
                abrir.disabled = true;

                try {
                    await abrirDestino(item);
                    await marcarLida(item);

                    linha.classList.remove('nao-lida');
                    await atualizarContadores();

                } catch (erro) {
                    feedback.textContent = erro.message;
                    statusHeader.textContent = erro.message;

                } finally {
                    abrir.disabled = false;
                }
            };

            acoes.append(abrir);
        }

        if (!Number(item.lida)) {
            const ler = criar(
                'button',
                'ei2-notif-secondary',
                'Marcar como lida'
            );

            ler.type = 'button';

            ler.onclick = async () => {
                ler.disabled = true;

                try {
                    await marcarLida(item);
                    linha.classList.remove('nao-lida');
                    ler.remove();

                    if (!painel.hidden) await carregarHeader();

                } catch (erro) {
                    feedback.textContent = erro.message;
                    statusHeader.textContent = erro.message;
                    ler.disabled = false;
                }
            };

            acoes.append(ler);
        }

        detalhes.append(titulo, texto, data, acoes);
        linha.append(icone, detalhes);

        return linha;
    }

    function renderizar(lista, items, limpar = true) {
        if (limpar) lista.replaceChildren();

        if (!items.length && limpar) {

            const vazio = criar('div', 'ei2-notif-empty');
            const icone = criar(
                'i', 'bi bi-bell ei2-notif-empty-icon'
            );

            icone.setAttribute('aria-hidden', 'true');

            vazio.append(
                icone,
                criar('strong', '', lista === listaCentral ? 'Nenhuma notifica\u00e7\u00e3o por enquanto' : 'Tudo em dia!'),
                criar(
                    'p', '',
                    lista === listaCentral ? 'Quando houver novidades na sua rede profissional, elas aparecer\u00e3o aqui.' : 'Novas notifica\u00e7\u00f5es aparecer\u00e3o aqui.'
                )
            );

            lista.append(vazio);

            return;
        }

        items.forEach(item => {
            lista.append(criarNotificacao(item));
        });
    }

    let assinaturaHeaderV48 = null;
    let sessaoHeaderV48 = null;
    let versaoHeaderV48 = 0;
    async function carregarHeader() {
        const sessao = token();
        const versao = ++versaoHeaderV48;
        if (sessaoHeaderV48 !== sessao) {
            sessaoHeaderV48 = sessao;
            assinaturaHeaderV48 = null;
            listaHeader.replaceChildren();
        }
        if (!sessao) return;
        try {
            const dados = await api('/api/notificacoes?limite=5');
            if (sessao !== token() || versao !== versaoHeaderV48) return;
            mostrarTotal(dados.nao_lidas);
            const items = dados.items || [];
            const assinatura = JSON.stringify(items);
            if (assinatura !== assinaturaHeaderV48 || !listaHeader.hasChildNodes()) {
                renderizar(listaHeader, items);
                assinaturaHeaderV48 = assinatura;
            }
            if (statusHeader.textContent) statusHeader.textContent = '';
        } catch (erro) {
            if (sessao === token() && versao === versaoHeaderV48 && statusHeader.textContent !== erro.message)
                statusHeader.textContent = erro.message;
        }
    }
    window.addEventListener('storage', () => {
        if (sessaoHeaderV48 !== token()) {
            versaoHeaderV48++;
            assinaturaHeaderV48 = null;
            sessaoHeaderV48 = null;
            listaHeader.replaceChildren();
        }
    });

    async function carregarCentral(reiniciar = true) {
        if (carregando) return;

        carregando = true;
        mais.disabled = true;

        try {
            const destino = reiniciar ? 1 : pagina + 1;

            const dados = await api(
                `/api/notificacoes?pagina=${destino}&limite=30`
            );

            pagina = destino;
            temProxima = Boolean(dados.tem_proxima);

            renderizar(
                listaCentral,
                dados.items || [],
                reiniciar
            );

            mostrarTotal(dados.nao_lidas);

            mais.hidden = !temProxima;
            feedback.textContent = '';

        } catch (erro) {
            feedback.textContent = erro.message;

        } finally {
            carregando = false;
            mais.disabled = false;
        }
    }

    async function marcarTodas() {
        lerTodas.disabled = true;
        lerHeader.disabled = true;

        try {
            await api('/api/notificacoes/ler-todas', 'PATCH');

            await Promise.all([
                carregarHeader(),
                carregarCentral(true)
            ]);

        } catch (erro) {
            feedback.textContent = erro.message;
            statusHeader.textContent = erro.message;

        } finally {
            await atualizarContadores();
        }
    }

    sino.addEventListener('click', () => {
        if (sino.getAttribute('aria-expanded') === 'true') {
            carregarHeader();
        }
    });

    const central = $('section-notificacoes');

    if (central) {
        let estavaAtiva = false;

        function atualizarCentralVisivel() {
            const ativa = central.classList.contains('active');

            if (ativa && !estavaAtiva) {
                carregarCentral(true);
            }

            estavaAtiva = ativa;
        }

        const observador = new MutationObserver(atualizarCentralVisivel);

        observador.observe(central, {
            attributes: true,
            attributeFilter: ['class']
        });

        atualizarCentralVisivel();
    }

    mais.addEventListener('click', () => {
        if (temProxima) carregarCentral(false);
    });

    lerTodas.addEventListener('click', marcarTodas);
    lerHeader.addEventListener('click', marcarTodas);
    verTodas.addEventListener('click', abrirCentral);

    window.addEventListener('focus', atualizarContadoresPassivosV48);

    window.addEventListener('ei2-message-read', () => {
        atualizarContadores();

        if (!painel.hidden) carregarHeader();
    });

    atualizarContadores();

    setInterval(atualizarContadoresPassivosV48, 5000);

    setInterval(() => {
        if (!document.hidden && !painel.hidden) carregarHeader();
    }, 10000);
})();


// EI2-CHAT-SOCIAL-API

(() => {
    const painel = document.getElementById('em-network-panel');
    const secao = document.getElementById('section-chat');
    const aba = document.getElementById('em-network');

    if (!painel || !secao || !aba) return;

    const lateral = painel.querySelector('.em-sidebar');
    const principal = painel.querySelector('.em-conversation');
    const busca = lateral.querySelector('input');
    const lista = lateral.querySelector('.em-sidebar-empty');
    const vazio = principal.querySelector('.em-empty');
    const compositor = principal.querySelector('.em-composer');
    const campo = compositor.querySelector(
        'textarea, input:not([type="file"])'
    );
    const enviar = compositor.querySelector(
        'button[aria-label="Enviar mensagem"]'
    );

    if (!busca || !lista || !vazio || !campo || !enviar)
        return;

    const base = '/api/social/chat';

    let conversas = [];
    let contatos = [];
    let atual = null;
    let ultimo = 0;
    let ultimaLeituraConfirmada = 0;
    let sessaoLeituraConfirmada = null;
    const leiturasPendentesV56 = new Map();
    let carregando = false;
    let enviando = false;
    let geracao = 0;
    let tentativa = null;

    function criar(tag, classe, texto = '') {
        const el = document.createElement(tag);
        el.className = classe;
        el.textContent = texto;
        return el;
    }

    async function api(rota, op = {}) {
        const token =
            localStorage.getItem('easyintern_token') ||
            localStorage.getItem('ag_token');

        if (!token)
            throw new Error('Faca login novamente.');

        const resposta = await fetch(base + rota, {
            ...op,
            cache: 'no-store',
            headers: {
                Authorization: 'Bearer ' + token,
                'Content-Type': 'application/json',
                ...(op.headers || {})
            }
        });

        const dados = await resposta.json().catch(() => ({}));

        if (token !== (localStorage.getItem('easyintern_token') || localStorage.getItem('ag_token'))) {
            throw new Error('Sessao alterada.');
        }
        if (!resposta.ok) {
            const detalhe = dados.detail;

            const mensagem = typeof detalhe === 'string'
                ? detalhe
                : Array.isArray(detalhe)
                    ? [...new Set(detalhe
                        .map(item => item?.msg)
                        .filter(msg => typeof msg === 'string' && msg))]
                        .join('\n')
                    : '';

            throw new Error(
                mensagem || 'Nao foi possivel acessar o chat.'
            );
        }

        return dados;
    }

    const aviso = criar('p', 'sc-status');
    const cabecalho = criar('h2', 'sc-header');
    const mensagens = criar('div', 'sc-messages');
    const anteriores = criar('button', 'sc-contact', 'Mensagens anteriores');

    anteriores.type = 'button';
    anteriores.hidden = true;
    cabecalho.hidden = true;
    mensagens.hidden = true;

    vazio.after(cabecalho, aviso, anteriores, mensagens);

    vazio.querySelector('small')?.remove();

    lista.classList.remove('em-sidebar-empty');
    lista.classList.add('sc-list');

    // V43.01G - LIST RESET

    const estiloLista = {
        'display': 'flex',
        'flex-direction': 'column',
        'padding': '0px',
        'margin': '8px 0px',
        'gap': '0px',
        'justify-content': 'flex-start',
        'align-items': 'stretch',
        'width': '100%',
        'max-width': '100%',
        'min-width': '0px',
        'box-sizing': 'border-box',
        'overflow-x': 'hidden'
    };

    for (const [propriedade, valor] of
        Object.entries(estiloLista)) {

        lista.style.setProperty(
            propriedade, valor, 'important'
        );
    }



    /* V41.1 - SOCIAL CHAT PARITY */

    const linhaBusca = criar('div', 'mc-search-row');
    const caixaBusca = criar('div', 'ec-search');

    const iconeBusca = criar('i', 'bi bi-search');
    iconeBusca.setAttribute('aria-hidden', 'true');

    const atualizarLista = criar(
        'button', 'mc-social-refresh'
    );

    atualizarLista.type = 'button';
    atualizarLista.title = 'Atualizar conversas';

    atualizarLista.setAttribute(
        'aria-label', 'Atualizar conversas'
    );

    atualizarLista.append(
        criar('i', 'bi bi-arrow-clockwise')
    );

    busca.before(linhaBusca);
    caixaBusca.append(iconeBusca, busca);
    linhaBusca.append(caixaBusca, atualizarLista);

    atualizarLista.addEventListener('click', async () => {
        if (carregando) return;

        atualizarLista.disabled = true;

        try {
            await atualizar();
        } finally {
            atualizarLista.disabled = false;
        }
    });

    busca.disabled = false;
    campo.maxLength = 2000;

    function ativo() {
        return secao.classList.contains('active') &&
               !painel.hidden &&
               document.visibilityState === 'visible';
    }

    function bloquearCampo(bloquear) {
        compositor.hidden = !atual;
        campo.disabled = bloquear;
        enviar.disabled = bloquear || enviando;
    }

    function fecharConversa() {
        delete compositor.dataset.mcConversationId;
        compositor.mcLimparAnexo?.();
        geracao++;
        atual = null;
        ultimo = 0;
        ultimaLeituraConfirmada = 0;
        sessaoLeituraConfirmada = null;
        tentativa = null;
        mostrarFilaV47();
        campo.value = '';
        mensagens.replaceChildren();
        mensagens.hidden = true;
        anteriores.hidden = true;
        cabecalho.hidden = true;
        delete cabecalho.dataset.mcCandidateId;
        vazio.hidden = false;
        bloquearCampo(true);
    }


    function mcHorario(valor) {
        if (!valor) return "";

        const data = dataUtcV47(valor);

        if (Number.isNaN(data.getTime())) return "";

        return data.toDateString() === new Date().toDateString()
            ? data.toLocaleTimeString("pt-BR", {
                hour: "2-digit", minute: "2-digit"
            })
            : data.toLocaleDateString("pt-BR", {
                day: "2-digit", month: "short"
            });
    }

    // V51: preview follows the latest activity, without changing unread counts.
    // V52: ephemeral previews are scoped to the authenticated session.
    const confirmadasListaV52 = new Map();
    const chamadasListaV52 = new Map();
    let donoListaOtimistaV52 = null;
    function validarOtimismoV52() {
        const cred = credencialV47();
        if (cred !== donoListaOtimistaV52) {
            confirmadasListaV52.clear(); chamadasListaV52.clear();
            donoListaOtimistaV52 = cred;
        }
        return cred;
    }
    function redesenharV52() {
        if (!validarOtimismoV52()) return;
        assinaturaLista = null; desenharLista();
    }
    function confirmarListaV52(item, resultado) {
        if (!validarOtimismoV52() || donoFilaV47 !== donoListaOtimistaV52) return;
        const data = resultado?.enviada_em;
        if (!Number.isFinite(dataUtcV47(data).getTime())) return;
        const chave = String(item.id);
        confirmadasListaV52.delete(chave);
        confirmadasListaV52.set(chave, {texto: item.conteudo.slice(0,160), data});
        while (confirmadasListaV52.size > 100) confirmadasListaV52.delete(confirmadasListaV52.keys().next().value);
    }
    function atividadeV51(item) {
        const base = atividadeServidorV52(item);
        const cred = validarOtimismoV52();
        if (!cred) return base;
        const chave = String(item.id_chat);
        let melhor = base;
        const tempo = x => { const t = dataUtcV47(x?.data).getTime(); return Number.isFinite(t) ? t : -Infinity; };
        const chamada = chamadasListaV52.get(chave);
        if (chamada && String(item.ultima_chamada_id) === String(chamada.id)) chamadasListaV52.delete(chave);
        else if (chamada && tempo(chamada) > tempo(base)) melhor = chamada;
        const confirmada = donoFilaV47 === cred ? confirmadasListaV52.get(chave) : null;
        if (confirmada && tempo(confirmada) > tempo(melhor)) melhor = confirmada;
        // Pending actions remain visibly provisional; failed sends roll back the preview.
        for (const envio of donoFilaV47 === cred ? filaV47 : []) {
            if (String(envio.id) !== chave || envio.falhou || envio.confirmada) continue;
            const candidata = {texto: envio.conteudo.slice(0,160), data: new Date(envio.criado).toISOString(), pendente: true};
            if (tempo(candidata) >= tempo(melhor)) melhor = candidata;
        }
        return melhor;
    }
    window.addEventListener('storage', validarOtimismoV52);
    window.addEventListener('pagehide', () => { confirmadasListaV52.clear(); chamadasListaV52.clear(); });
    window.addEventListener('ei-atividade-chamada-v52', evento => {
        const {fase, chamada} = evento.detail || {};
        if (!validarOtimismoV52() || chamada?.modalidade !== 'social' || !Number.isSafeInteger(Number(chamada.id_chat))) return;
        const chave = String(chamada.id_chat);
        if (fase === 'falhou') {
            if (chamadasListaV52.get(chave)?.id === chamada.id_chamada) chamadasListaV52.delete(chave);
        } else {
            const tipo = chamada.tipo === 'video' ? 'Videochamada' : 'Chamada de voz';
            const status = {encerrada:'encerrada', recusada:'recusada', cancelada:'cancelada', expirada:'não atendida'}[chamada.status];
            if (!status) return;
            chamadasListaV52.set(chave, {id:chamada.id_chamada, texto:tipo+' '+status+(fase==='pendente'?' (confirmando)':''), data:chamada.encerrada_em || chamada.criada_em});
            while (chamadasListaV52.size > 100) chamadasListaV52.delete(chamadasListaV52.keys().next().value);
        }
        redesenharV52();
        if (fase !== 'pendente') void carregarLista().catch(() => {});
    });

    function atividadeServidorV52(item) {
        const mensagem = dataUtcV47(item.ultima_mensagem_em).getTime();
        const chamada = dataUtcV47(item.ultima_chamada_em).getTime();
        if (Number.isFinite(chamada) && (!Number.isFinite(mensagem) || chamada > mensagem)) {
            const tipo = item.ultima_chamada_tipo === 'video' ? 'Videochamada' : 'Chamada de voz';
            const status = item.ultima_chamada_status;
            const sufixo = status === 'expirada' ? (item.ultima_chamada_minha ? 'não atendida' : 'perdida') :
                status === 'recusada' ? 'recusada' : status === 'cancelada' ? 'cancelada' : status === 'encerrada' ? 'encerrada' : '';
            return {texto: tipo + (sufixo ? ' ' + sufixo : ''), data: item.ultima_chamada_em};
        }
        return {texto: item.ultima_mensagem, data: item.ultima_mensagem_em};
    }

    let assinaturaLista = null;
    function selecionarListaV48() {
        lista.querySelectorAll('button[data-mc-social-id]').forEach(botao => {
            const valor = String(Boolean(atual && String(atual.id_candidato) === botao.dataset.mcSocialId));
            if (botao.getAttribute('aria-pressed') !== valor) botao.setAttribute('aria-pressed', valor);
        });
    }
    function desenharLista() {
        const termo = busca.value.toLowerCase().trim();
        const assinatura = JSON.stringify([termo, new Date().toDateString(), conversas, contatos]);
        if (assinatura === assinaturaLista && lista.hasChildNodes()) {
            selecionarListaV48();
            return;
        }
        assinaturaLista = assinatura;
        const existentes = new Map([...lista.querySelectorAll(':scope > button[data-mc-social-id]')].map(b => [b.dataset.mcSocialId, b]));
        const desejados = [];
        const posicao = lista.scrollTop;

        const registros = new Map();

        contatos.forEach(c => {
            registros.set(Number(c.id_candidato), {
                ...c,
                participante_nome: c.nome
            });
        });

        conversas.forEach(c => {
            registros.set(Number(c.id_candidato), c);
        });
        if (atual?.id_chat && contatos.some(c => Number(c.id_candidato) === Number(atual.id_candidato))) {
            const existente = registros.get(Number(atual.id_candidato));
            if (!existente?.id_chat) registros.set(Number(atual.id_candidato), {...existente, ...atual});
        }

        // V43.01A - CONVERSATION ORDER

        function atividade(c) {
            const valor =
                atividadeV51(c).data || c.criado_em;

            if (!valor) return -Infinity;

            const data = dataUtcV47(valor).getTime();

            return Number.isFinite(data)
                ? data
                : -Infinity;
        }

        const filtrados = [...registros.values()]
            .filter(c =>
                String(c.participante_nome || '')
                    .toLowerCase().includes(termo)
            )
            .sort((a, b) => {
                const conversaA = Boolean(a.id_chat);
                const conversaB = Boolean(b.id_chat);

                if (conversaA !== conversaB)
                    return conversaA ? -1 : 1;

                const dataA = atividade(a);
                const dataB = atividade(b);

                if (dataA !== dataB)
                    return dataA > dataB ? -1 : 1;

                const diferenca =
                    Number(b.id_chat || 0) -
                    Number(a.id_chat || 0);

                if (diferenca) return diferenca;

                return String(a.participante_nome || '')
                    .localeCompare(
                        String(b.participante_nome || ''),
                        'pt-BR'
                    );
            });

        if (!filtrados.length) {
            const vazioLista = criar('div', 'mc-social-empty');

            const icone = criar('span', 'mc-social-empty-icon');
            icone.innerHTML =
                '<i class="bi bi-people" aria-hidden="true"></i>';

            vazioLista.append(
                icone,
                criar('strong', '', termo
                    ? 'Nenhum resultado encontrado'
                    : 'Sua rede come\u00e7a aqui'),
                criar('p', '', termo
                    ? 'Tente buscar por outro nome.'
                    : 'Conecte-se com estudantes para iniciar conversas.')
            );

            if (!termo) {
                const link = criar(
                    'a',
                    'mc-social-discover',
                    'Descobrir pessoas'
                );

                link.href = '/dashboard/candidato?secao=pessoas';
                vazioLista.append(link);
            }

            desejados.push(vazioLista);
        }

        filtrados.forEach(c => {
            const anterior = existentes.get(String(c.id_candidato || ''));
            const existente = anterior?.dataset.mcConversationId === String(c.id_chat || '') ? anterior : null;
            const botao = existente || criar('button', 'sc-contact ei-chat-conversa');
            botao.type = 'button';

            botao.dataset.mcUnread =
                String(c.nao_lidas || 0);
            botao.dataset.mcSocialId =
                String(c.id_candidato || '');
            botao.dataset.mcConversationId = String(c.id_chat || '');

            function atualizarCampo(tag, classe, texto) {
                let no = botao.querySelector(':scope > ' + tag + (classe ? '.' + classe : ''));
                if (!no) { no = criar(tag, classe); botao.append(no); }
                if (no.textContent !== texto) no.textContent = texto;
                return no;
            }
            atualizarCampo('strong', '', c.participante_nome || 'Contato');
            const atividade = atividadeV51(c);
            atualizarCampo('small', 'mc-preview', atividade.pendente ? 'Enviando: ' + atividade.texto : atividade.texto || 'Iniciar conversa');
            const hora = atualizarCampo('time', 'mc-list-time', mcHorario(atividade.data));
            if (hora.title !== (atividade.data || '')) hora.title = atividade.data || '';

            const selecionadoV51 = String(Boolean(atual && Number(atual.id_candidato) === Number(c.id_candidato)));
            if (botao.getAttribute('aria-pressed') !== selecionadoV51)
                botao.setAttribute('aria-pressed', selecionadoV51);

            if (!existente) prepararV47(botao, c.id_chat);
            botao.onclick = async () => {
                if (credencialV47() !== donoListaV48 || !botao.isConnected) return;
                if (atual && String(atual.id_candidato) === String(c.id_candidato) && (aberturaV47 === geracao || ultimo > 0)) return;
                try {
                    await abrirContato(c);
                } catch (erro) {
                    aviso.textContent = erro.message;
                }
            };


            // V37.1 - SOCIAL LIST PRESENCE

            const contatoPresenca = contatos.find(
                item => Number(item.id_candidato) ===
                    Number(c.id_candidato)
            );

            const estadoPresenca = contatoPresenca?.presenca;

            const rotulosPresenca = {
                online: 'Online',
                ausente: 'Ausente',
                offline: 'Offline'
            };

            if (Object.hasOwn(rotulosPresenca, estadoPresenca)) {
                const ponto = botao.querySelector(':scope > .mc-list-presence') || criar('span', 'mc-list-presence');

                if (ponto.dataset.estado !== estadoPresenca) ponto.dataset.estado = estadoPresenca;
                if (ponto.title !== rotulosPresenca[estadoPresenca]) ponto.title = rotulosPresenca[estadoPresenca];
                if (ponto.getAttribute('role') !== 'img') ponto.setAttribute('role', 'img');
                if (ponto.getAttribute('aria-label') !== ponto.title) ponto.setAttribute('aria-label', ponto.title);

                if (!ponto.parentNode) botao.append(ponto);
            } else {
                botao.querySelector(':scope > .mc-list-presence')?.remove();
            }

            desejados.push(botao);

        });
        const manter = new Set(desejados);
        for (const no of [...lista.childNodes]) if (!manter.has(no)) no.remove();
        let cursor = lista.firstChild;
        for (const no of desejados) {
            if (no !== cursor) lista.insertBefore(no, cursor);
            cursor = no.nextSibling;
        }
        lista.scrollTop = posicao;
    }

    let versaoLista = 0;
    let donoListaV48 = null, consultaListaV48 = null, listaProntaV48 = false;
    let ultimaListaV48 = 0;
    function validarListaV48() {
        const cred = credencialV47();
        if (cred !== donoListaV48) {
            donoListaV48 = cred;
            listaProntaV48 = false;
            ultimaListaV48 = 0;
            versaoLista++;
            consultaListaV48 = null;
            assinaturaLista = null;
            conversas = []; contatos = [];
            if (atual) fecharConversa();
            lista.replaceChildren();
        }
        return cred;
    }
    function carregarLista() {
        const cred = validarListaV48();
        if (!cred) return Promise.resolve();
        if (consultaListaV48) return consultaListaV48;
        const tarefa = consultarListaV48(cred).finally(() => {
            if (consultaListaV48 === tarefa) consultaListaV48 = null;
        });
        consultaListaV48 = tarefa;
        return tarefa;
    }
    async function consultarListaV48(cred) {
        const versao = ++versaoLista;
        const [a, b] = await Promise.all([
            api('/conversas?limite=100'),
            api('/disponiveis')
        ]);

        if (versao !== versaoLista || cred !== credencialV47()) return;
        conversas = a.items || [];
        contatos = b.items || [];

        if (atual &&
            !contatos.some(c =>
                Number(c.id_candidato) === Number(atual.id_candidato)
            )) {
            fecharConversa();
            aviso.textContent = 'Conexao indisponivel.';
        }

        desenharLista();
        listaProntaV48 = true;
        ultimaListaV48 = Date.now();
    }

    // V47.01: short-lived, session-scoped message previews (memory only).
    const cacheV47 = new Map();
    const consultasMensagensSocialV56 = new Map();
    // V53: bounded render cache, only for the same authenticated session.
    const nosV53 = new Map();
    function guardarNosV53(id, painel) {
        if (!id || !validarCacheV47()) return;
        const chave = String(id);
        const nos = [...painel.children].filter(no => no.matches('.sc-message[data-id]') && !no.querySelector('img, .mc-file-card, [data-v47-pending]')).slice(-50);
        nosV53.delete(chave);
        nosV53.set(chave, {hora:Date.now(), nos});
        while (nosV53.size > 8) nosV53.delete(nosV53.keys().next().value);
    }
    function recuperarNosV53(id, painel) {
        if (!validarCacheV47()) return false;
        const chave = String(id), entrada = nosV53.get(chave);
        nosV53.delete(chave);
        if (!entrada || Date.now()-entrada.hora > 60000) return false;
        painel.replaceChildren(...entrada.nos);
        return true;
    }

    const estadoConversaV47 = new Map();
    function salvarEstadoV47(id, campo, painel) {
        if (!id || !credencialV47() || credencialV47() !== donoCacheV47) return;
        const chave = String(id);
        estadoConversaV47.delete(chave);
        estadoConversaV47.set(chave, {texto: campo.value.slice(0, 10000),
            distancia: Math.max(0, painel.scrollHeight - painel.clientHeight - painel.scrollTop)});
        while (estadoConversaV47.size > 20) estadoConversaV47.delete(estadoConversaV47.keys().next().value);
    }
    function restaurarPosicaoV47(id, painel) {
        const estado = estadoConversaV47.get(String(id));
        if (estado && estado.distancia > 100)
            painel.scrollTop = Math.max(0, painel.scrollHeight - painel.clientHeight - estado.distancia);
    }

    let donoCacheV47 = null;
    const credencialV47 = () => localStorage.getItem('easyintern_token') || localStorage.getItem('ag_token');
    function validarCacheV47() {
        const credencial = credencialV47();
        if (credencial !== donoCacheV47) {
            cacheV47.clear();
            consultasMensagensSocialV56.clear();
            leiturasPendentesV56.clear();
            prefetchV47Ativo = false;
            prefetchV47Ultimo = 0;
            nosV53.clear();
            estadoConversaV47.clear();
            donoCacheV47 = credencial;
        }
        return credencial;
    }
    function lerCacheV47(id) {
        if (!validarCacheV47()) return null;
        const chave = String(id), entrada = cacheV47.get(chave);
        cacheV47.delete(chave);
        if (!entrada || Date.now() - entrada.hora > 60000) return null;
        cacheV47.set(chave, entrada);
        return entrada.dados;
    }
    function gravarCacheV47(id, dados, credencial) {
        if (!credencial || validarCacheV47() !== credencial) return;
        const chave = String(id);
        cacheV47.delete(chave);
        cacheV47.set(chave, {hora: Date.now(), dados: {
            ...dados, items: (dados.items || []).slice(-50).map(m => ({...m}))
        }});
        while (cacheV47.size > 8) cacheV47.delete(cacheV47.keys().next().value);
    }
    // V56: share speculative and selected-conversation requests by session and chat id.
    function consultarMensagensSocialV56(id, credencial = credencialV47()) {
        if (!id || !credencial || credencial !== credencialV47())
            return Promise.reject(new Error('Sessao alterada.'));
        const chave = String(credencial) + ':' + String(id);
        const existente = consultasMensagensSocialV56.get(chave);
        if (existente) return existente;
        const tarefa = api(`/conversas/${id}/mensagens?limite=50`)
            .then(dados => {
                if (credencial === credencialV47()) gravarCacheV47(id, dados, credencial);
                return dados;
            })
            .finally(() => {
                if (consultasMensagensSocialV56.get(chave) === tarefa)
                    consultasMensagensSocialV56.delete(chave);
            });
        consultasMensagensSocialV56.set(chave, tarefa);
        return tarefa;
    }
    // V47.02/V56: one speculative request at a time; the click reuses it.
    let prefetchV47Ativo = false;
    let prefetchV47Ultimo = 0;
    function prepararV47(botao, id) {
        if (!id) return;
        let timer = null;
        const cancelar = () => { clearTimeout(timer); timer = null; };
        const iniciar = () => {
            cancelar();
            if (!botao.isConnected || document.visibilityState !== 'visible' ||
                !(painel.getClientRects().length > 0 && !painel.hidden) || prefetchV47Ativo ||
                String(atual?.id_chat) === String(id) ||
                Date.now() - prefetchV47Ultimo < 750 || lerCacheV47(id)) return;
            const credencial = validarCacheV47();
            if (!credencial) return;
            prefetchV47Ativo = true;
            prefetchV47Ultimo = Date.now();
            void consultarMensagensSocialV56(id, credencial)
                .catch(() => {})
                .finally(() => { prefetchV47Ativo = false; });
        };
        const agendar = () => {
            cancelar();
            timer = setTimeout(iniciar, 90);
        };
        botao.addEventListener('pointerenter', agendar);
        botao.addEventListener('pointerleave', cancelar);
        botao.addEventListener('focus', agendar);
        botao.addEventListener('blur', cancelar);
        botao.addEventListener('click', cancelar);
    }

    window.addEventListener('storage', validarCacheV47);
    window.addEventListener('pagehide', () => {
        cacheV47.clear(); consultasMensagensSocialV56.clear();
        leiturasPendentesV56.clear();
        nosV53.clear(); estadoConversaV47.clear();
    });

    let aberturaV47 = null;
    let aberturaCoordenadaV54 = null;
    let previaExibidaV47 = null;
    let recentesV51 = [];
    let maisV51 = false;
    async function abrirContato(c) {
        if (atual && aberturaV47 !== geracao) {
            salvarEstadoV47(atual.id_chat, campo, mensagens);
            guardarNosV53(atual.id_chat, mensagens);
        }
        const credencial = validarCacheV47();
        const versao = ++geracao;
        bloquearCampo(true);
        aviso.textContent = '';

        let id = c.id_chat;

        if (!id) {
            const resposta = await api('/conversas', {
                method: 'POST',
                body: JSON.stringify({
                    id_candidato: Number(c.id_candidato)
                })
            });

            id = resposta.id_chat;
        }

        if (versao !== geracao || !credencial || credencial !== credencialV47()) return;

        compositor.mcLimparAnexo?.();
        atual = {...c, id_chat: id};
        compositor.dataset.mcConversationId = String(id);
        cabecalho.dataset.mcCandidateId =
            String(c.id_candidato || '');

        ultimo = 0;
        ultimaLeituraConfirmada = 0;
        sessaoLeituraConfirmada = null;
        tentativa = null;
        campo.value = estadoConversaV47.get(String(id))?.texto || '';

        vazio.hidden = true;
        cabecalho.hidden = false;
        mensagens.hidden = false;
        anteriores.hidden = true;
        // V42.1A - SOCIAL CONTACT IDENTITY

        const contatoReal = contatos.find(item =>
            Number(item.id_candidato) === Number(c.id_candidato)
        );

        const nomeReal =
            contatoReal?.nome ||
            contatoReal?.participante_nome ||
            c.participante_nome ||
            c.nome ||
            'Contato';

        atual.participante_nome = nomeReal;

        if (cabecalho.textContent !== nomeReal) cabecalho.textContent = nomeReal;
        selecionarListaV48();

        const previa = lerCacheV47(id);
        window.EasyInternDetalhesV54?.('social');
        const historicoV54 = window.EasyInternPrepararHistoricoV54?.('social');
        const anexosV54 = window.EasyInternPrepararAnexosV54?.('social');
        const exibirPreviaV54 = Boolean(previa);
        const coordenadaV54 = {versao, historico: historicoV54, anexos: anexosV54, exibirPrevia: exibirPreviaV54};
        aberturaCoordenadaV54 = coordenadaV54;
        previaExibidaV47 = exibirPreviaV54 ? {versao, items: previa.items || []} : null;
        recentesV51 = previa?.items || [];
        maisV51 = Boolean(previa?.tem_mais);
        mensagens.replaceChildren();
        if (exibirPreviaV54) {
            recuperarNosV53(id, mensagens);
            const existentesV53 = new Map([...mensagens.children].map(no => [no.dataset.id,no]));
            // Reuse only nodes whose content still matches the cached snapshot.
            const desejadosV53 = (previa.items || []).map(m => {
                const no = existentesV53.get(String(m.id_mensagem));
                return no && no.dataset.mcTimestamp === String(m.enviada_em || '') &&
                    no.firstElementChild?.textContent === String(m.conteudo || '') &&
                    no.classList.contains('minha') === Boolean(m.minha) ? no : balao(m);
            });
            if (window.EasyInternLinhaTempoV51) window.EasyInternLinhaTempoV51(mensagens,desejadosV53);
            else mensagens.replaceChildren(...desejadosV53);
            historicoV54?.concluir();
            anexosV54?.concluir();
            window.EasyInternFinalizarVisualV54?.('social');
            atualizarSeparadoresSocial();
            sincronizarLeituraSocial(previa);
            mensagens.scrollTop = mensagens.scrollHeight;
            restaurarPosicaoV47(id, mensagens);
        } else {
            mensagens.textContent = 'Carregando conversa...';
        }
        mostrarFilaV47();
        aberturaV47 = versao;
        try {
            await carregarMensagens(true);
        } catch (erro) {
            cacheV47.delete(String(id));
            nosV53.delete(String(id));
            estadoConversaV47.delete(String(id));
            if (versao === geracao) fecharConversa();
            throw erro;
        } finally {
            historicoV54?.cancelar();
            anexosV54?.cancelar();
            if (aberturaCoordenadaV54 === coordenadaV54) aberturaCoordenadaV54 = null;
            if (aberturaV47 === versao) aberturaV47 = null;
        }

        if (versao === geracao) {
            bloquearCampo(false);
            desenharLista();
        }
    }

    // V39.7 - SOCIAL READ INDICATORS

    function indicadorSocial(item, lida) {
        if (!item.classList.contains('minha')) return;

        const horario = item.querySelector(':scope > small');
        if (!horario) return;

        let indicador = horario.querySelector('.mc-read-receipt');

        if (!indicador) {
            indicador = document.createElement('i');
            horario.append(indicador);
        }

        const confirmada = lida ||
            indicador.classList.contains('mc-read-confirmed');

        const classe = confirmada
            ? 'bi bi-check2-all mc-read-receipt mc-read-confirmed'
            : 'bi bi-check2 mc-read-receipt';

        if (indicador.className !== classe)
            indicador.className = classe;

        const titulo = confirmada ? 'Mensagem lida' : 'Mensagem enviada';
        if (indicador.title !== titulo) indicador.title = titulo;
        if (indicador.getAttribute('role') !== 'img') indicador.setAttribute('role', 'img');
        if (indicador.getAttribute('aria-label') !== titulo) indicador.setAttribute('aria-label', titulo);
    }

    function sincronizarLeituraSocial(dados) {
        const limite = Number(dados.ultimo_lido_destinatario);

        if (!Number.isSafeInteger(limite) || limite <= 0)
            return;

        mensagens.querySelectorAll(
            '.sc-message.minha[data-id]'
        ).forEach(item => {
            const id = Number(item.dataset.id);

            if (Number.isSafeInteger(id) && id <= limite)
                indicadorSocial(item, true);
        });
    }

    // V42.17A - SOCIAL DATE SEPARATORS

    function dataSocial(valor) {
        if (!valor) return '';

        const data = dataUtcV47(valor);

        if (Number.isNaN(data.getTime())) return '';

        return data.toLocaleDateString('pt-BR');
    }

    function atualizarSeparadoresSocial() {
        if (window.EasyInternLinhaTempoV51) { window.EasyInternLinhaTempoV51(mensagens); return; }
        const hoje = new Date();
        const ontem = new Date();

        ontem.setDate(ontem.getDate() - 1);

        const diaHoje = hoje.toLocaleDateString('pt-BR');
        const diaOntem = ontem.toLocaleDateString('pt-BR');

        const anteriores = new Map([...mensagens.querySelectorAll(':scope > .mc-date[data-v48-dia]')].map(el => [el.dataset.v48Dia, el]));
        const manter = new Set();

        let ultimoDia = '';

        mensagens.querySelectorAll(':scope > .sc-message[data-id]')
            .forEach(item => {
                const dia = item.dataset.mcDate;

                if (!dia || dia === ultimoDia) return;

                ultimoDia = dia;

                const separador = anteriores.get(dia) || document.createElement('div');
                const etiqueta = separador.firstElementChild || document.createElement('span');
                separador.className = 'mc-date';
                separador.dataset.v48Dia = dia;
                const rotulo = dia === diaHoje ? 'Hoje' : dia === diaOntem ? 'Ontem' : dia;
                if (etiqueta.textContent !== rotulo) etiqueta.textContent = rotulo;
                if (!etiqueta.parentNode) separador.append(etiqueta);
                if (item.previousElementSibling !== separador) item.before(separador);
                manter.add(separador);
            });
        mensagens.querySelectorAll(':scope > .mc-date').forEach(el => { if (!manter.has(el)) el.remove(); });
    }

    function balao(m) {
        const recuperado = recuperarBalaoV47(m);
        if (recuperado) return recuperado;
        const item = criar(
            'article',
            'sc-message' + (m.minha ? ' minha' : '')
        );

        item.dataset.id = String(m.id_mensagem);
        item.dataset.mcDate = dataSocial(m.enviada_em);
        item.dataset.mcTimestamp =
            String(m.enviada_em || '');

        if (!m.minha) {
            item.dataset.mcSocialSender = String(
                atual?.participante_nome || atual?.nome || '?'
            ).trim().split(/\s+/).slice(0, 2)
             .map(p => p.charAt(0)).join('').toUpperCase();
        }

        item.append(
            criar('div', '', m.conteudo),
            criar('small', '',
                m.enviada_em && !Number.isNaN(dataUtcV47(m.enviada_em).getTime())
                    ? dataUtcV47(m.enviada_em).toLocaleString('pt-BR') : ''
            )
        );

        indicadorSocial(item, Boolean(m.lida_em));

        return item;
    }

    // V46.02: serialize reads for the same conversation generation.
    let consultaMensagens = null;
    function carregarMensagens(inicial = false, passivaV51 = false) {
        if (!atual || (!inicial && aberturaV47 === geracao)) return Promise.resolve();
        const versao = geracao;
        if (consultaMensagens?.versao === versao) {
            // Passive polling shares an active request; explicit post-send refreshes
            // retain their follow-up, so a message sent during a read is not lost.
            if (passivaV51) return consultaMensagens.promessa;
            return consultaMensagens.promessa.then(() => {
                if (geracao === versao) return carregarMensagens(inicial);
            });
        }
        const registro = {versao, promessa: null};
        consultaMensagens = registro;
        registro.promessa = consultarMensagens(inicial).finally(() => {
            if (consultaMensagens === registro) consultaMensagens = null;
        });
        return registro.promessa;
    }

    async function consultarMensagens(inicial = false) {
        if (!atual) return;

        const id = atual.id_chat;
        const versao = geracao;
        const rota = `/conversas/${id}/mensagens`;
        const credencial = credencialV47();

        const dados = inicial
            ? await consultarMensagensSocialV56(id, credencial)
            : await api(rota + `?depois_de=${ultimo}`);

        if (versao !== geracao || atual?.id_chat !== id || credencial !== credencialV47())
            return;

        const coordenadaV54 = inicial && aberturaCoordenadaV54?.versao === versao ? aberturaCoordenadaV54 : null;
        const pertoDoFim = mensagens.scrollHeight - mensagens.scrollTop - mensagens.clientHeight < 100;

        const preservarPrevia = inicial && previaExibidaV47?.versao === versao;
        const distanciaV51 = mensagens.scrollHeight - mensagens.clientHeight - mensagens.scrollTop;
        let novas = 0;
        if (inicial) {
            const anterioresV51 = new Map((preservarPrevia ? previaExibidaV47.items : []).map(m => [String(m.id_mensagem), m]));
            const nos = new Map([...mensagens.querySelectorAll(':scope > .sc-message[data-id]')].map(no => [no.dataset.id, no]));
            const desejados = [];
            for (const m of dados.items || []) {
                const chave = String(m.id_mensagem), anterior = anterioresV51.get(chave);
                let no = nos.get(chave);
                if (!no || !anterior || anterior.conteudo !== m.conteudo || anterior.enviada_em !== m.enviada_em || Boolean(anterior.minha) !== Boolean(m.minha)) {
                    no = balao(m);
                    novas++;
                } else indicadorSocial(no, Boolean(m.lida_em));
                desejados.push(no);
            }
            if (window.EasyInternLinhaTempoV51) window.EasyInternLinhaTempoV51(mensagens, desejados);
            else {
                const manter = new Set(desejados);
                for (const no of nos.values()) if (!manter.has(no)) no.remove();
                for (const no of desejados) if (!no.isConnected) mensagens.append(no);
            }
            if (!desejados.length && !mensagens.querySelector(':scope > .mc-call-history, :scope > [data-v47-pending]')) mensagens.replaceChildren();
            previaExibidaV47 = null;
            ultimo = Number((dados.items || []).at(-1)?.id_mensagem || 0);
            recentesV51 = (dados.items || []).slice(-50);
            maisV51 = Boolean(dados.tem_mais);
            anteriores.hidden = !dados.tem_mais;
        } else {
            for (const m of dados.items || []) {
                if (Number(m.id_mensagem) <= ultimo) continue;
                const no = balao(m);
                mensagens.insertBefore(no, mensagens.querySelector(':scope > [data-v47-pending]'));
                ultimo = Number(m.id_mensagem);
                novas++;
            }
            const unidos = new Map([...recentesV51, ...(dados.items || [])].map(m => [String(m.id_mensagem), m]));
            maisV51 = maisV51 || unidos.size > 50;
            recentesV51 = [...unidos.values()].sort((a,b) => Number(a.id_mensagem)-Number(b.id_mensagem)).slice(-50);
        }
        const lidoV51 = Number(dados.ultimo_lido_destinatario);
        if (Number.isSafeInteger(lidoV51) && lidoV51 > 0) recentesV51 = recentesV51.map(m => m.minha && Number(m.id_mensagem) <= lidoV51 ? {...m, lida_em: m.lida_em || true} : m);
        gravarCacheV47(id, {...dados, items: recentesV51, tem_mais: maisV51}, credencial);

        if (inicial || novas) {
            atualizarSeparadoresSocial();
        }

        sincronizarLeituraSocial(dados);
        if (coordenadaV54) {
            coordenadaV54.historico?.concluir();
            coordenadaV54.anexos?.concluir();
            window.EasyInternFinalizarVisualV54?.('social');
            if (!coordenadaV54.exibirPrevia) {
                try {
                    const preparo = coordenadaV54.anexos?.prepararImagens?.(dados.items);
                    if (preparo && typeof preparo.catch === 'function') void preparo.catch(() => {});
                } catch (_) {}
            }
        } else if (inicial) window.EasyInternHistoricoV53?.('social');
        mostrarFilaV47();

        if (inicial && !preservarPrevia) {
            mensagens.scrollTop = mensagens.scrollHeight;
            restaurarPosicaoV47(id, mensagens);
        } else if (inicial && preservarPrevia) {
            mensagens.scrollTop = pertoDoFim ? mensagens.scrollHeight : Math.max(0, mensagens.scrollHeight - mensagens.clientHeight - distanciaV51);
        } else if (!inicial && novas && pertoDoFim) {
            mensagens.scrollTop = mensagens.scrollHeight;
        }

        const sessaoLeitura =
            localStorage.getItem('easyintern_token') ||
            localStorage.getItem('ag_token');

        if (ultimo && ativo() &&
            (sessaoLeituraConfirmada !== sessaoLeitura ||
             ultimo > ultimaLeituraConfirmada)) {

            const ateId = ultimo;

            // Read receipt is secondary to painting the conversation; serialize per session/chat.
            const chaveLeituraV56 = String(sessaoLeitura) + ':' + String(id);
            if (!leiturasPendentesV56.has(chaveLeituraV56)) {
                const tarefaLeituraV56 = api(
                    `/conversas/${id}/leitura?ate_id=${ateId}`,
                    {method: 'PATCH'}
                ).then(() => {
                    const sessaoAtual =
                        localStorage.getItem('easyintern_token') ||
                        localStorage.getItem('ag_token');

                    if (versao === geracao &&
                        atual?.id_chat === id &&
                        sessaoAtual === sessaoLeitura) {
                        ultimaLeituraConfirmada = Math.max(
                            ultimaLeituraConfirmada, ateId
                        );
                        sessaoLeituraConfirmada = sessaoLeitura;
                    }
                    window.dispatchEvent(new Event('ei2-message-read'));
                }).catch(() => {}).finally(() => {
                    if (leiturasPendentesV56.get(chaveLeituraV56) === tarefaLeituraV56)
                        leiturasPendentesV56.delete(chaveLeituraV56);
                });
                leiturasPendentesV56.set(chaveLeituraV56, tarefaLeituraV56);
            }
        }
    }

    anteriores.onclick = async () => {
        if (!atual || !mensagens.firstElementChild || anteriores.disabled) return;

        const id = atual.id_chat;
        const versao = geracao;
        const primeiro = mensagens.querySelector(
            '.sc-message[data-id]'
        )?.dataset.id;

        if (!primeiro) return;

        anteriores.disabled = true;

        try {
            const dados = await api(
                `/conversas/${id}/mensagens?antes_de=${primeiro}`
            );

            if (versao !== geracao) return;

            const altura = mensagens.scrollHeight;

            mensagens.prepend(
                ...(dados.items || []).map(balao)
            );

            atualizarSeparadoresSocial();

            mensagens.scrollTop +=
                mensagens.scrollHeight - altura;

            anteriores.hidden = !dados.tem_mais;
        } catch (erro) {
            aviso.textContent = erro.message;
        } finally {
            anteriores.disabled = false;
        }
    };


    // V47.5B: bounded, session-scoped FIFO for text messages.
    let filaV47 = [], filaRodandoV47 = false, donoFilaV47 = null;
    // V47 Fix10: pending messages live inside the conversation, not above the composer.
    const confirmadasV47 = new Map();
    function limparFilaV47() {
        for (const item of [...filaV47, ...confirmadasV47.values()]) item.no?.remove();
        filaV47 = []; donoFilaV47 = null; confirmadasV47.clear(); confirmadasListaV52.clear();
    }
    function chaveConfirmadaV47(id, mid) { return String(id) + ':' + String(mid); }
    function recuperarBalaoV47(m) {
        if (donoFilaV47 !== credencialV47() || !m.minha) return null;
        const chave = chaveConfirmadaV47(atual?.id_chat, m.id_mensagem);
        const item = confirmadasV47.get(chave);
        if (!item) return null;
        confirmadasV47.delete(chave);
        const no = item.no;
        if (!no) return null;
        delete no.dataset.v47Pending;
        no.removeAttribute('aria-busy');
        no.firstElementChild.textContent = m.conteudo || '';
        const horario = no.querySelector('small');
        const data = dataUtcV47(m.enviada_em);
        horario.textContent = Number.isNaN(data.getTime()) ? '' : data.toLocaleString('pt-BR');
        no.dataset.id = String(m.id_mensagem);
        no.dataset.mcTimestamp = String(m.enviada_em || '');
        no.dataset.mcDate = dataSocial(m.enviada_em);
        indicadorSocial(no, Boolean(m.lida_em));
        return no;
    }
    function mostrarFilaV47(rolar = false) {
        const cred = credencialV47();
        if (donoFilaV47 !== cred) { limparFilaV47(); donoFilaV47 = cred; }
        const painel = mensagens;
        const id = atual?.id_chat;
        if (!painel) return;
        const desejados = [...confirmadasV47.values(), ...filaV47.filter(item => !item.confirmada)]
            .filter(item => cred && id != null && String(item.id) === String(id));
        const manter = new Set(desejados.map(item => item.uuid_cliente));
        for (const no of painel.querySelectorAll(':scope > [data-v47-pending]')) {
            if (!manter.has(no.dataset.v47Pending)) no.remove();
        }
        for (const item of desejados) {
            if (item.confirmada && [...painel.children].some(no => no.dataset.id === String(item.mid))) {
                item.no?.remove(); confirmadasV47.delete(chaveConfirmadaV47(item.id,item.mid)); continue;
            }
            if (!item.no) {
                const no = document.createElement('article'); no.className = 'sc-message minha';
                no.dataset.v47Pending = item.uuid_cliente;
                no.dataset.mcTimestamp = new Date(item.criado).toISOString();
                const texto = document.createElement('div'); texto.textContent = item.conteudo;
                const horario = document.createElement('small');
                horario.append(document.createTextNode(new Date(item.criado).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'}) + ' '));
                const estado = document.createElement('i'); estado.setAttribute('role','img'); horario.append(estado);
                const retry = document.createElement('button'); retry.type = 'button'; retry.textContent = 'Tentar novamente';
                retry.addEventListener('click', () => { if (donoFilaV47 !== credencialV47() || filaV47[0] !== item) return; item.falhou = false; mostrarFilaV47(); redesenharV52(); void processarFilaV47(); });
                horario.append(retry); no.append(texto,horario); item.no = no;
            }
            const no = item.no, estado = no.querySelector('i'), retry = no.querySelector('button');
            const rotulo = item.falhou ? 'Envio não confirmado' : item.confirmada ? 'Mensagem enviada' : 'Enviando';
            const classe = 'bi mc-read-receipt ' + (item.falhou ? 'bi-exclamation-circle' : item.confirmada ? 'bi-check2' : 'bi-clock');
            if (estado.className !== classe) estado.className = classe;
            if (estado.title !== rotulo) { estado.title = rotulo; estado.setAttribute('aria-label',rotulo); }
            if (retry.hidden !== !item.falhou) retry.hidden = !item.falhou;
            const ocupado = String(!item.falhou && !item.confirmada);
            if (no.getAttribute('aria-busy') !== ocupado) no.setAttribute('aria-busy', ocupado);
            if (no.parentNode !== painel) painel.append(no);
        }
        window.EasyInternLinhaTempoV51?.(painel);
        if (rolar) painel.scrollTop = painel.scrollHeight;
    }
    async function processarFilaV47() {
        if (filaRodandoV47) return;
        filaRodandoV47 = true;
        try {
            while (filaV47.length && !filaV47[0].falhou) {
                const item = filaV47[0], cred = donoFilaV47;
                if (!cred || cred !== credencialV47()) { limparFilaV47(); break; }
                let resultado;
                try { resultado = await api(`/conversas/${item.id}/mensagens`, {method:'POST',body:JSON.stringify({conteudo:item.conteudo,uuid_cliente:item.uuid_cliente})}); }
                catch (erro) {
                    if (cred === credencialV47() && filaV47[0] === item) { item.falhou = true; mostrarFilaV47(); redesenharV52(); }
                    break;
                }
                if (cred !== credencialV47() || filaV47[0] !== item) break;
                confirmarListaV52(item, resultado);
                item.confirmada = true;
                item.mid = resultado?.id_mensagem;
                if (Number.isSafeInteger(Number(item.mid)) && Number(item.mid) > 0)
                    confirmadasV47.set(chaveConfirmadaV47(item.id,item.mid),item);
                mostrarFilaV47(); redesenharV52();
                try { if (String(atual?.id_chat) === String(item.id)) await carregarMensagens(); await carregarLista(); } catch (_) { /* confirmed await api(`/conversas/${item.id}/mensagens`, {method:'POST',body:JSON.stringify({conteudo:item.conteudo,uuid_cliente:item.uuid_cliente})}); must not be retried because refresh failed */ }
                if (cred !== credencialV47() || filaV47[0] !== item) break;
                filaV47.shift(); mostrarFilaV47();
            }
        } finally {
            filaRodandoV47 = false;
            mostrarFilaV47();
            if (filaV47.length && !filaV47[0].falhou) void processarFilaV47();
        }
    }
    function enfileirarV47(id, conteudo) {
        mostrarFilaV47();
        if (!donoFilaV47 || filaV47.length >= 20 || confirmadasV47.size >= 100) return false;
        filaV47.push({id,conteudo,uuid_cliente:crypto.randomUUID(),falhou:false,criado:Date.now()});
        campo.value = '';
        mostrarFilaV47(true); redesenharV52(); void processarFilaV47(); return true;
    }
    window.addEventListener('storage', () => { if (donoFilaV47 !== credencialV47()) limparFilaV47(); });
    window.addEventListener('pagehide', limparFilaV47);
    new MutationObserver(() => mostrarFilaV47()).observe(compositor, {attributes:true,attributeFilter:['data-mc-conversation-id']});
    async function enviarMensagem() {
        if (!atual || enviando || aberturaV47 === geracao) return;
        aviso.textContent = '';

        if (
            compositor.dataset.mcAttachmentSelected === '1'
            && typeof compositor.mcEnviarAnexo === 'function'
        ) {
            if (filaV47.length || filaRodandoV47) { aviso.textContent = 'Conclua os envios de texto antes de enviar anexos.'; return; }
            const idAnexo = atual.id_chat;
            const versaoAnexo = geracao;

            const credencialAnexo =
                localStorage.getItem('easyintern_token')
                || localStorage.getItem('ag_token');

            enviando = true;

            try {
                const sucesso =
                    await compositor.mcEnviarAnexo(
                        idAnexo, credencialAnexo
                    );

                if (sucesso && versaoAnexo === geracao) {
                    await carregarMensagens();
                    await carregarLista();
                }

            } catch (erro) {
                if (versaoAnexo === geracao) {
                    aviso.textContent = erro.message;
                }

            } finally {
                enviando = false;

                if (atual) bloquearCampo(false);
            }

            return;
        }

        const texto = campo.value.trim();
        if (!texto) return;
        if (!enfileirarV47(atual.id_chat, texto)) aviso.textContent = 'Fila cheia ou sessão indisponível.';
    }

    async function atualizar(periodico = false) {
        if (!ativo() || carregando || enviando || !validarListaV48()) return;

        carregando = true;

        try {
            const consultarLista = periodico !== true || !listaProntaV48 || Date.now() - ultimaListaV48 >= 7500;
            await Promise.all([consultarLista ? carregarLista() : Promise.resolve(), atual ? carregarMensagens(false, true) : Promise.resolve()]);
            if (aviso.textContent) aviso.textContent = '';
        } catch (erro) {
            aviso.textContent = erro.message;
        } finally {
            carregando = false;
        }
    }

    busca.addEventListener('input', desenharLista);
    enviar.addEventListener('click', enviarMensagem);

    campo.addEventListener('keydown', e => {
        if (e.key === 'Enter' && !e.isComposing) {
            e.preventDefault();
            enviarMensagem();
        }
    });

    window.addEventListener('ei-chat-aba-v53', e => { if (e.detail?.social === true) void atualizar(true); });

    // V48.22: warm only the contact list after dashboard load.
    // Never creates a conversation, fetches messages or marks them as read.
    let timerListaV48 = null;
    function prepararListaV48() {
        const cred = validarListaV48();
        if (!cred || listaProntaV48 || consultaListaV48 || timerListaV48 !== null ||
            document.hidden) return;
        timerListaV48 = setTimeout(() => {
            timerListaV48 = null;
            if (cred !== credencialV47() || listaProntaV48 || consultaListaV48 ||
                document.hidden) return;
            void carregarLista().catch(() => {});
        }, 650);
    }
    new MutationObserver(prepararListaV48).observe(secao, {attributes:true, attributeFilter:['class']});
    window.addEventListener('storage', prepararListaV48);
    window.addEventListener('pagehide', () => { clearTimeout(timerListaV48); timerListaV48 = null; });
    if (document.readyState === 'complete') prepararListaV48();
    else window.addEventListener('load', prepararListaV48, {once: true});
    window.addEventListener('pageshow', prepararListaV48);
    document.addEventListener('visibilitychange', prepararListaV48);

    window.addEventListener('ei2-social-chat', async e => {
        document.getElementById('ec-tab-chat')?.click();
        aba.click();

        try {
            await abrirContato(e.detail);
            await carregarLista();
        } catch (erro) {
            aviso.textContent = erro.message;
        }
    });

    document.addEventListener('visibilitychange', () => {
        if (!document.hidden) atualizar(true);
    });
    setInterval(() => atualizar(true), 4000);
})();
