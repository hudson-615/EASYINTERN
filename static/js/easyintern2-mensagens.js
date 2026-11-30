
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
    const campo = compositor.querySelector('input');
    const enviar = compositor.querySelector('button');

    if (!busca || !lista || !vazio || !campo || !enviar)
        return;

    const base = '/api/social/chat';

    let conversas = [];
    let contatos = [];
    let atual = null;
    let ultimo = 0;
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

        if (!resposta.ok)
            throw new Error(
                typeof dados.detail === 'string'
                    ? dados.detail
                    : 'Nao foi possivel acessar o chat.'
            );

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

    busca.disabled = false;
    campo.maxLength = 2000;

    function ativo() {
        return secao.classList.contains('active') &&
               !painel.hidden &&
               document.visibilityState === 'visible';
    }

    function bloquearCampo(bloquear) {
        campo.disabled = bloquear;
        enviar.disabled = bloquear;
    }

    function fecharConversa() {
        geracao++;
        atual = null;
        ultimo = 0;
        tentativa = null;
        campo.value = '';
        mensagens.replaceChildren();
        mensagens.hidden = true;
        anteriores.hidden = true;
        cabecalho.hidden = true;
        vazio.hidden = false;
        bloquearCampo(true);
    }

    function desenharLista() {
        lista.replaceChildren();

        const termo = busca.value.toLowerCase().trim();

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

        const filtrados = [...registros.values()].filter(c =>
            String(c.participante_nome || '')
                .toLowerCase().includes(termo)
        );

        if (!filtrados.length) {
            lista.append(criar(
                'p', 'sc-status',
                'Nenhuma conexao disponivel.'
            ));
        }

        filtrados.forEach(c => {
            const botao = criar('button', 'sc-contact');
            botao.type = 'button';

            botao.append(
                criar('strong', '', c.participante_nome),
                criar('small', '',
                    c.nao_lidas > 0
                        ? `${c.nao_lidas} nao lidas`
                        : c.ultima_mensagem || 'Iniciar conversa'
                )
            );

            botao.setAttribute(
                'aria-pressed',
                String(Boolean(atual && atual.id_chat === c.id_chat))
            );

            botao.onclick = async () => {
                try {
                    await abrirContato(c);
                } catch (erro) {
                    aviso.textContent = erro.message;
                }
            };

            lista.append(botao);
        });
    }

    async function carregarLista() {
        const [a, b] = await Promise.all([
            api('/conversas?limite=100'),
            api('/disponiveis')
        ]);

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
    }

    async function abrirContato(c) {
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

        if (versao !== geracao) return;

        atual = {...c, id_chat: id};
        ultimo = 0;
        tentativa = null;
        campo.value = '';

        vazio.hidden = true;
        cabecalho.hidden = false;
        mensagens.hidden = false;
        anteriores.hidden = true;
        cabecalho.textContent = c.participante_nome || c.nome;

        mensagens.replaceChildren();

        try {
            await carregarMensagens(true);
        } catch (erro) {
            if (versao === geracao) fecharConversa();
            throw erro;
        }

        if (versao === geracao) {
            bloquearCampo(false);
            desenharLista();
        }
    }

    function balao(m) {
        const item = criar(
            'article',
            'sc-message' + (m.minha ? ' minha' : '')
        );

        item.dataset.id = String(m.id_mensagem);

        item.append(
            criar('div', '', m.conteudo),
            criar('small', '',
                String(m.enviada_em || '').replace('T', ' ')
            )
        );

        return item;
    }

    async function carregarMensagens(inicial = false) {
        if (!atual) return;

        const id = atual.id_chat;
        const versao = geracao;
        const rota = `/conversas/${id}/mensagens`;

        const dados = await api(
            rota + (inicial ? '' : `?depois_de=${ultimo}`)
        );

        if (versao !== geracao || atual?.id_chat !== id)
            return;

        if (inicial) {
            mensagens.replaceChildren();
            anteriores.hidden = !dados.tem_mais;
        }

        let novas = 0;

        (dados.items || []).forEach(m => {
            if (Number(m.id_mensagem) <= ultimo) return;

            mensagens.append(balao(m));
            ultimo = Number(m.id_mensagem);
            novas++;
        });

        if (inicial || novas)
            mensagens.scrollTop = mensagens.scrollHeight;

        if (ultimo && ativo()) {
            await api(
                `/conversas/${id}/leitura?ate_id=${ultimo}`,
                {method: 'PATCH'}
            );
        }
    }

    anteriores.onclick = async () => {
        if (!atual || !mensagens.firstElementChild) return;

        const id = atual.id_chat;
        const versao = geracao;
        const primeiro = mensagens.firstElementChild.dataset.id;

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

            mensagens.scrollTop +=
                mensagens.scrollHeight - altura;

            anteriores.hidden = !dados.tem_mais;
        } catch (erro) {
            aviso.textContent = erro.message;
        } finally {
            anteriores.disabled = false;
        }
    };

    async function enviarMensagem() {
        if (!atual || enviando || !campo.value.trim()) return;

        const id = atual.id_chat;
        const versao = geracao;
        const texto = campo.value.trim();

        if (!tentativa ||
            tentativa.id !== id ||
            tentativa.conteudo !== texto) {
            tentativa = {
                id,
                conteudo: texto,
                uuid_cliente: crypto.randomUUID()
            };
        }

        enviando = true;
        bloquearCampo(true);

        try {
            await api(`/conversas/${id}/mensagens`, {
                method: 'POST',
                body: JSON.stringify({
                    conteudo: tentativa.conteudo,
                    uuid_cliente: tentativa.uuid_cliente
                })
            });

            if (versao !== geracao) return;

            tentativa = null;
            campo.value = '';
            aviso.textContent = '';

            await carregarMensagens();
            await carregarLista();

        } catch (erro) {
            aviso.textContent = erro.message;
        } finally {
            enviando = false;
            if (atual) bloquearCampo(false);
        }
    }

    async function atualizar() {
        if (!ativo() || carregando || enviando) return;

        carregando = true;

        try {
            await carregarLista();
            if (atual) await carregarMensagens();
            aviso.textContent = '';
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

    aba.addEventListener('click', atualizar);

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

    setInterval(atualizar, 4000);
})();
