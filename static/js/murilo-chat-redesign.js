(() => {
    'use strict';

    const secao = document.getElementById('section-chat');
    if (!secao) return;

    const media = matchMedia('(max-width:1200px)');

    function criar(tag, classe, texto = '') {
        const el = document.createElement(tag);
        el.className = classe;
        el.textContent = texto;
        return el;
    }

    function iniciais(nome) {
        return String(nome || '?').trim().split(/\s+/)
            .slice(0,2).map(p => p.charAt(0))
            .join('').toUpperCase() || '?';
    }

    function escrever(el, texto) {
        if (el.textContent !== texto) el.textContent = texto;
    }

    const detalhesV54 = {};
    window.EasyInternDetalhesV54 = modalidade => detalhesV54[modalidade]?.();
    function montar(painel, social) {
        if (!painel || painel.querySelector('.mc-details')) return;

        const detalhes = criar('details', 'mc-details');
        detalhes.open = !media.matches;

        const resumo = criar('summary', '', 'Sobre a conversa');

        const perfil = criar('div', 'mc-profile');
        const avatar = criar('div', 'mc-profile-avatar', '?');
        const nome = criar('strong', 'mc-profile-name');
        const estado = criar('span', 'mc-profile-state');

        perfil.append(avatar, nome, estado);

        const contexto = criar('div', 'mc-info-block');
        const descricao = criar('p', '');

        contexto.append(
            criar('strong', '', social
                ? 'Rede profissional'
                : 'Vaga relacionada'),
            descricao
        );

        detalhes.append(resumo, perfil, contexto);

        painel.append(detalhes);

        media.addEventListener('change', () => {
            detalhes.open = !media.matches;
        });

        let card, vagaNome, vagaEmpresa;

        if (!social) {
            card = criar('div', 'mc-vacancy');
            card.hidden = true;

            card.innerHTML = `
                <div class="mc-vacancy-icon">
                    <i class="bi bi-briefcase" aria-hidden="true"></i>
                </div>
                <div>
                    <span class="mc-vacancy-label">Processo seletivo</span>
                    <strong class="mc-vacancy-name"></strong>
                    <div class="mc-vacancy-company"></div>
                </div>
            `;

            painel.querySelector('.ei-chat-header')?.after(card);

            vagaNome = card.querySelector('.mc-vacancy-name');
            vagaEmpresa = card.querySelector('.mc-vacancy-company');
        }

        function atualizar() {
            const lista = painel.querySelector(
                social ? '.sc-list' : '#chat-conversas'
            );

            const seletor = social
                ? '.sc-contact' : '.ei-chat-conversa';

            lista?.querySelectorAll(seletor).forEach(botao => {
                const valor = iniciais(botao.querySelector('strong')?.textContent);
                if (botao.dataset.ecInitials !== valor) botao.dataset.ecInitials = valor;
            });

            const selecionada = lista?.querySelector(
                seletor + '[aria-pressed="true"]'
            );

            const header = painel.querySelector(
                social ? '.sc-header' : '#chat-nome'
            );

            const form = painel.querySelector('#chat-form');

            const ativo = social
                ? Boolean(header && !header.hidden)
                : Boolean(selecionada && form && !form.hidden);

            const participante = ativo
                ? header?.textContent?.trim() || 'Conversa'
                : 'Nenhuma conversa selecionada';

            const vaga = selecionada
                ?.querySelector('small')?.textContent.trim() || '';

            escrever(nome, participante);
            escrever(avatar, ativo ? iniciais(participante) : '?');

            escrever(estado, !ativo ? '' : social
                ? 'Conex\u00e3o profissional'
                : painel.querySelector('#chat-status')?.textContent || '');

            escrever(descricao, !ativo
                ? 'Selecione uma conversa para ver os detalhes.'
                : social
                    ? 'Compartilhe experi\u00eancias profissionais.'
                    : vaga || 'Conversa vinculada ao processo seletivo.');

            const alvo = social ? header : header?.parentElement;

            if (alvo) {
                const valor = ativo ? iniciais(participante) : '?';
                if (alvo.dataset.mcInitials !== valor) alvo.dataset.mcInitials = valor;
            }

            if (card) {
                const ocultar = !ativo || !vaga;

                if (card.hidden !== ocultar)
                    card.hidden = ocultar;

                escrever(vagaNome, ativo ? vaga : '');
                escrever(vagaEmpresa, ativo ? participante : '');
            }
        }

        let agendado = false;

        const observer = new MutationObserver(registros => {
            if (agendado) return;

            const relevante = registros.some(r => {
                const alvo = r.target.nodeType === 1 ? r.target : r.target.parentElement;
                return alvo === painel || Boolean(alvo?.closest(
                    '.sc-list, #chat-conversas, .sc-header, .ei-chat-header, #chat-form'
                ));
            });

            if (!relevante) return;

            agendado = true;

            requestAnimationFrame(() => {
                agendado = false;
                atualizar();
            });
        });

        observer.observe(painel, {
            childList: true,
            subtree: true,
            characterData: true,
            attributes: true,
            attributeFilter: ['hidden', 'aria-pressed']
        });

        detalhesV54[social ? 'social' : 'empresa'] = atualizar;
        atualizar();
    }

    montar(secao.querySelector('.ei-chat-layout'), false);
    montar(secao.querySelector('#em-network-panel'), true);
})();

/* EASYINTERN - LIST V4 */

(() => {
    const secao = document.getElementById('section-chat');
    if (!secao) return;

    const candidato = Boolean(
        document.getElementById('em-recruiters')
    );

    function preparar(sidebar, social) {
        if (!sidebar) return;

        const titulo = sidebar.querySelector('h2');

        if (!titulo || sidebar.querySelector('.mc-list-heading'))
            return;

        const cabecalho = document.createElement('div');
        cabecalho.className = 'mc-list-heading';

        const contador = document.createElement('span');
        contador.className = 'mc-count';
        contador.textContent = '0';

        titulo.before(cabecalho);
        cabecalho.append(titulo, contador);

        titulo.textContent = social
            ? 'Conversas da rede'
            : candidato
                ? 'Conversas com recrutadores'
                : 'Conversas com candidatos';

        const busca = sidebar.querySelector('.ec-search');
        const refresh = sidebar.querySelector('#chat-atualizar');

        if (busca && refresh) {
            const linha = document.createElement('div');
            linha.className = 'mc-search-row';

            busca.before(linha);
            linha.append(busca, refresh);

            refresh.innerHTML =
                '<i class="bi bi-arrow-clockwise" aria-hidden="true"></i>';

            refresh.title = 'Atualizar conversas';
            refresh.setAttribute(
                'aria-label', 'Atualizar conversas'
            );
        }

        function atualizar() {
            const lista = sidebar.querySelector(
                social ? '.sc-list' : '#chat-conversas'
            );

            if (!lista) return;

            const botoes = lista.querySelectorAll(
                social ? '.sc-contact' : '.ei-chat-conversa'
            );

            const quantidade = String(botoes.length);

            if (contador.textContent !== quantidade)
                contador.textContent = quantidade;

            contador.title = 'Conversas carregadas';

            botoes.forEach(botao => {
                const detalhes = [...botao.querySelectorAll('small')];

                const texto = detalhes.map(
                    item => item.textContent
                ).join(' ');

                const resultado = texto.match(
                    /(\d+)\s+n(?:ao|\u00e3o)\s+lidas/i
                );

                const total = Number(botao.dataset.mcUnread || 0);

                let badge = botao.querySelector('.mc-unread');

                if (!total) {
                    badge?.remove();
                    return;
                }

                if (!badge) {
                    badge = document.createElement('span');
                    badge.className = 'mc-unread';
                    badge.setAttribute('aria-hidden', 'true');
                    botao.append(badge);
                }

                const valor = total > 99 ? '99+' : String(total);

                if (badge.textContent !== valor)
                    badge.textContent = valor;
            });
        }

        let agendado = false;

        new MutationObserver(() => {
            if (agendado) return;
            agendado = true;

            requestAnimationFrame(() => {
                agendado = false;
                atualizar();
            });
        }).observe(sidebar, {
            childList: true,
            subtree: true
        });

        atualizar();
    }

    preparar(secao.querySelector('.ei-chat-sidebar'), false);
    preparar(secao.querySelector('.em-sidebar'), true);
})();

/* PROTOTYPE V6 - WORKSPACE */

(() => {
    const secao = document.getElementById('section-chat');

    if (!secao) return;

    const media = matchMedia('(min-width:1201px)');

    function ajustarAltura() {
        if (!media.matches || !secao.classList.contains('active')) {
            return;
        }

        const paineis = secao.querySelectorAll(
            '.ei-chat-layout, #em-network-panel'
        );

        paineis.forEach(painel => {
            if (!painel.getClientRects().length) return;

            const topo = painel.getBoundingClientRect().top;
            const altura = Math.max(380,
                window.innerHeight - Math.max(0, topo) - 16
            );

            const valor = altura + 'px';
            if (painel.style.getPropertyValue('--mc-workspace-height') !== valor)
                painel.style.setProperty('--mc-workspace-height', valor);
        });
    }

    function formatarHorarios() {
        secao.querySelectorAll(
            '.ei-chat-mensagem > time, .sc-message > small'
        ).forEach(el => {
            const original = el.dataset.mcOriginalTime ||
                el.textContent.trim();

            const horario = original.match(
                /\b(\d{2}:\d{2})(?::\d{2})?\b/
            );

            if (!horario) return;

            if (el.dataset.mcOriginalTime !== original) el.dataset.mcOriginalTime = original;
            if (el.title !== original) el.title = original;

            let texto = el.querySelector('.mc-time-text');

            if (!texto) {
                texto = document.createElement('span');
                texto.className = 'mc-time-text';

                for (const no of [...el.childNodes]) {
                    if (no.nodeType === Node.TEXT_NODE)
                        no.remove();
                }

                el.prepend(texto);
            }

            if (texto.textContent !== horario[1])
                texto.textContent = horario[1];
        });
    }

    let agendado = false;
    let geometriaV54 = false;
    let horariosV54 = false;
    function agendarV54(geometria, horarios) {
        geometriaV54 ||= geometria;
        horariosV54 ||= horarios;
        if (agendado) return;
        agendado = true;
        requestAnimationFrame(() => {
            agendado = false;
            if (geometriaV54) ajustarAltura();
            if (horariosV54) formatarHorarios();
            geometriaV54 = horariosV54 = false;
        });
    }
    function atualizar() { agendarV54(true, true); }
    new MutationObserver(registros => {
        let geometria = false, horarios = false;
        for (const r of registros) {
            const alvo = r.target.nodeType === 1 ? r.target : r.target.parentElement;
            if (!alvo) continue;
            if (alvo.closest('#chat-mensagens, .sc-messages')) {
                if (r.type === 'childList') horarios = true;
            } else if (alvo === secao || alvo.matches('.ei-chat-layout, #em-network-panel, .em-tab') ||
                (r.type === 'childList' && [...r.addedNodes].some(no => no.nodeType === 1 && (no.matches('.ei-chat-layout, #em-network-panel, #chat-mensagens, .sc-messages') || no.querySelector('.ei-chat-layout, #em-network-panel, #chat-mensagens, .sc-messages'))))) {
                geometria = true; horarios = true;
            }
        }
        if (geometria || horarios) agendarV54(geometria, horarios);
    }).observe(secao, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['hidden', 'class']
    });

    window.addEventListener('resize', atualizar);
    window.addEventListener('load', atualizar);
    media.addEventListener('change', atualizar);

    atualizar();
})();

/* PROTOTYPE V8 - SOCIAL DETAILS */

(() => {
    const secao = document.getElementById('section-chat');
    if (!secao) return;

    const emojis = [
        0x1F600, 0x1F603, 0x1F604, 0x1F60A,
        0x1F609, 0x1F602, 0x1F60D, 0x1F914,
        0x1F44D, 0x1F44F, 0x1F64C, 0x1F91D,
        0x1F680, 0x1F389, 0x1F4BC, 0x1F4BB,
        0x2705, 0x2764, 0x2728, 0x1F4A1,
        0x1F4C5, 0x1F4CE, 0x1F4DA, 0x1F64F
    ];

    function instalarEmojis(form, campo) {
        if (!form || !campo ||
            form.querySelector('.mc-emoji-wrapper')) return;

        const wrapper = document.createElement('div');
        wrapper.className = 'mc-emoji-wrapper';

        const botao = document.createElement('button');

        botao.type = 'button';
        botao.className = 'mc-emoji-toggle';
        botao.title = 'Inserir emoji';
        botao.setAttribute('aria-label', 'Inserir emoji');
        botao.setAttribute('aria-expanded', 'false');

        botao.innerHTML =
            '<i class="bi bi-emoji-smile" aria-hidden="true"></i>';

        const painel = document.createElement('div');
        painel.className = 'mc-emoji-picker';
        painel.hidden = true;

        function fechar() {
            painel.hidden = true;
            botao.setAttribute('aria-expanded', 'false');
        }

        emojis.forEach(codigo => {
            const emoji = document.createElement('button');
            emoji.type = 'button';
            emoji.textContent = String.fromCodePoint(codigo);

            emoji.setAttribute(
                'aria-label', 'Inserir ' + emoji.textContent
            );

            emoji.addEventListener('click', () => {
                if (campo.disabled || campo.readOnly) {
                    fechar();
                    return;
                }

                const inicio = campo.selectionStart ??
                    campo.value.length;

                const fim = campo.selectionEnd ?? inicio;

                const novo = campo.value.slice(0, inicio) +
                    emoji.textContent + campo.value.slice(fim);

                if (campo.maxLength >= 0 &&
                    novo.length > campo.maxLength) return;

                campo.setRangeText(
                    emoji.textContent, inicio, fim, 'end'
                );

                campo.dispatchEvent(
                    new Event('input', {bubbles: true})
                );

                fechar();
                campo.focus();
            });

            painel.append(emoji);
        });

        botao.addEventListener('click', () => {
            if (campo.disabled || campo.readOnly) return;

            painel.hidden = !painel.hidden;

            botao.setAttribute(
                'aria-expanded', String(!painel.hidden)
            );
        });

        document.addEventListener('click', evento => {
            if (!wrapper.contains(evento.target)) fechar();
        });

        wrapper.addEventListener('keydown', evento => {
            if (evento.key === 'Escape') {
                fechar();
                botao.focus();
            }
        });

        wrapper.append(botao, painel);
        campo.after(wrapper);

        function sincronizar() {
            botao.disabled = campo.disabled || campo.readOnly;
            if (botao.disabled) fechar();
        }

        new MutationObserver(sincronizar).observe(campo, {
            attributes: true,
            attributeFilter: ['disabled', 'readonly']
        });

        sincronizar();
    }

    instalarEmojis(
        document.getElementById('chat-form'),
        document.getElementById('chat-conteudo')
    );

    const social = secao.querySelector('.em-composer');

    instalarEmojis(
        social,
        social?.querySelector('input')
    );

    const linksV54 = new WeakMap();
    window.EasyInternLinksV54 = modalidade => {
        const painel = secao.querySelector(modalidade === 'social' ? '#em-network-panel' : '.ei-chat-layout');
        linksV54.get(painel)?.();
    };
    function instalarLinks(painel, seletor) {
        if (!painel) return;

        const detalhes = painel.querySelector('.mc-details');
        const mensagens = painel.querySelector(seletor);

        if (!detalhes || !mensagens ||
            detalhes.querySelector('.mc-shared-links')) return;

        const bloco = document.createElement('div');
        bloco.className = 'mc-info-block mc-shared-links';

        const titulo = document.createElement('strong');
        const lista = document.createElement('div');

        lista.className = 'mc-link-list';

        bloco.append(titulo, lista);
        detalhes.append(bloco);

        let assinatura = null;

        function atualizar() {
            const links = new Set();

            const encontrados = mensagens.textContent.match(
                /https?:\/\/[^\s<>"']+/gi
            ) || [];

            for (const valor of encontrados) {
                try {
                    const url = new URL(
                        valor.replace(/[.,;!?]+$/, '')
                    );

                    if (!['https:', 'http:'].includes(url.protocol))
                        continue;

                    if (url.username || url.password) continue;

                    links.add(url.href);
                } catch (_) {}
            }

            const atual = JSON.stringify([...links]);

            if (atual === assinatura) return;
            assinatura = atual;

            titulo.textContent =
                'Links compartilhados (' + links.size + ')';

            lista.replaceChildren();

            if (!links.size) {
                const vazio = document.createElement('p');

                vazio.textContent =
                    'Nenhum link compartilhado.';

                lista.append(vazio);
                return;
            }

            for (const endereco of links) {
                const link = document.createElement('a');
                const url = new URL(endereco);

                link.className = 'mc-shared-link';
                link.href = endereco;
                link.target = '_blank';
                link.rel = 'noopener noreferrer';
                link.title = endereco;

                const icone = document.createElement('i');
                icone.className = 'bi bi-link-45deg';
                icone.setAttribute('aria-hidden', 'true');

                const texto = document.createElement('span');
                texto.textContent = url.hostname;

                const externo = document.createElement('i');
                externo.className = 'bi bi-box-arrow-up-right';
                externo.setAttribute('aria-hidden', 'true');

                link.append(icone, texto, externo);
                lista.append(link);
            }
        }

        linksV54.set(painel, atualizar);
        let agendadoV53 = false;
        new MutationObserver(() => {
            if (agendadoV53) return;
            agendadoV53 = true;
            requestAnimationFrame(() => { agendadoV53 = false; atualizar(); });
        }).observe(mensagens, {
            childList: true,
            subtree: true,
            characterData: true
        });

        atualizar();
    }

    function prepararLinks() {
        instalarLinks(
            secao.querySelector('.ei-chat-layout'),
            '#chat-mensagens'
        );

        instalarLinks(
            secao.querySelector('#em-network-panel'),
            '.sc-messages'
        );
    }

    prepararLinks();

    new MutationObserver(prepararLinks).observe(secao, {
        childList: true,
        subtree: true
    });
})();

/* PROTOTYPE V10 - VACANCY */

(() => {
    const secao = document.getElementById('section-chat');
    if (!secao) return;

    const card = secao.querySelector('.mc-vacancy');
    if (!card) return;

    const candidato = location.pathname.startsWith(
        '/dashboard/candidato'
    );

    const empresa = card.querySelector('.mc-vacancy-company');

    const meta = document.createElement('div');
    meta.className = 'mc-vacancy-meta';

    empresa.after(meta);

    const botao = document.createElement('button');
    botao.type = 'button';
    botao.className = 'mc-view-vacancy';
    botao.hidden = true;

    botao.innerHTML = `
        Ver vaga
        <i class="bi bi-box-arrow-up-right"
           aria-hidden="true"></i>
    `;

    card.append(botao);

    function selecionada() {
        return secao.querySelector(
            '.ei-chat-conversa[aria-pressed="true"]'
        );
    }

    function atualizar() {
        const conversa = selecionada();

        const valores = [
            conversa?.dataset.mcModalidade,
            conversa?.dataset.mcNivel
        ].filter(Boolean);

        const texto = valores.join(' \u00b7 ');

        if (meta.textContent !== texto)
            meta.textContent = texto;

        meta.hidden = !texto;

        botao.hidden = !candidato ||
            !conversa?.dataset.mcVagaId;
    }

    botao.addEventListener('click', async () => {
        const conversa = selecionada();
        const id = Number(conversa?.dataset.mcVagaId);

        if (!Number.isSafeInteger(id) || id <= 0)
            return;

        const token =
            localStorage.getItem('easyintern_token') ||
            localStorage.getItem('ag_token');

        if (!token) return;

        botao.disabled = true;

        try {
            const resposta = await fetch(
                '/dashboard/api/candidato/vagas/' + id,
                {
                    headers: {
                        Authorization: 'Bearer ' + token
                    },
                    cache: 'no-store'
                }
            );

            if (!resposta.ok)
                throw new Error('Vaga indisponivel.');

            const dados = await resposta.json();

            const vaga = dados.vaga || dados;

            if (typeof ei2AbrirDetalhesVaga !== 'function')
                throw new Error('Detalhes indisponiveis.');

            if (Number(vaga.id) !== id)
                throw new Error('Dados da vaga indisponiveis.');

            ei2AbrirDetalhesVaga(vaga, botao);

        } catch (_) {
            const aviso = document.getElementById('chat-aviso');

            if (aviso) {
                aviso.textContent =
                    'N\u00e3o foi poss\u00edvel abrir os detalhes da vaga.';
            }
        } finally {
            botao.disabled = false;
        }
    });

    const lista = document.getElementById('chat-conversas');

    if (lista) {
        new MutationObserver(atualizar).observe(lista, {
            childList: true,
            subtree: true,
            attributes: true,
            attributeFilter: ['aria-pressed']
        });
    }

    atualizar();
})();

/* PROTOTYPE V11 - PROFILE DETAILS */

(() => {
    const secao = document.getElementById('section-chat');
    if (!secao) return;

    const painel = secao.querySelector('.ei-chat-layout');
    if (!painel) return;

    const detalhes = painel.querySelector('.mc-details');
    const vaga = painel.querySelector('.mc-vacancy');
    const contexto = detalhes?.querySelector('.mc-info-block');

    if (!detalhes || !vaga || !contexto) return;

    const original = contexto.querySelector('p');

    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'mc-related-card';
    card.hidden = true;

    const icone = document.createElement('span');
    icone.className = 'mc-related-icon';
    icone.innerHTML =
        '<i class="bi bi-briefcase" aria-hidden="true"></i>';

    const corpo = document.createElement('span');
    corpo.className = 'mc-related-body';

    const titulo = document.createElement('strong');
    const meta = document.createElement('small');

    corpo.append(titulo, meta);

    const seta = document.createElement('i');
    seta.className = 'bi bi-chevron-right';
    seta.setAttribute('aria-hidden', 'true');

    card.append(icone, corpo, seta);
    contexto.append(card);

    card.addEventListener('click', () => {
        const botao = vaga.querySelector('.mc-view-vacancy');
        if (botao && !botao.hidden && !botao.disabled) {
            botao.click();
        }
    });

    function escrever(el, valor) {
        if (el.textContent !== valor) {
            el.textContent = valor;
        }
    }

    function atualizar() {
        const nome = vaga.querySelector('.mc-vacancy-name')
            ?.textContent.trim() || '';

        const informacoes = vaga.querySelector('.mc-vacancy-meta')
            ?.textContent.trim() || '';

        const botao = vaga.querySelector('.mc-view-vacancy');

        const mostrar = Boolean(
            nome && !vaga.hidden &&
            botao && !botao.hidden
        );

        card.hidden = !mostrar;

        if (original) original.hidden = mostrar;

        escrever(titulo, mostrar ? nome : '');
        escrever(meta, mostrar ? informacoes : '');

        card.disabled = Boolean(botao?.disabled);

        const avatar = detalhes.querySelector('.mc-profile-avatar')
            ?.textContent.trim() || '?';

        painel.querySelectorAll(
            '.ei-chat-mensagem:not(.minha)'
        ).forEach(mensagem => {
            mensagem.dataset.mcSender = avatar;
        });
    }

    const observer = new MutationObserver(atualizar);

    observer.observe(vaga, {
        childList: true,
        subtree: true,
        characterData: true,
        attributes: true,
        attributeFilter: ['hidden', 'disabled']
    });

    const mensagens = painel.querySelector('#chat-mensagens');

    if (mensagens) {
        observer.observe(mensagens, {
            childList: true,
            subtree: true
        });
    }

    atualizar();
})();

/* PROTOTYPE V12 - COMPANY PROFILE */

(() => {
    if (!location.pathname.startsWith('/dashboard/candidato'))
        return;

    const secao = document.getElementById('section-chat');
    const painel = secao?.querySelector('.ei-chat-layout');

    if (!painel) return;

    const detalhes = painel.querySelector('.mc-details');
    const perfil = detalhes?.querySelector('.mc-profile');
    const acoes = painel.querySelector('.ei-chat-acoes');

    if (!perfil || !acoes) return;

    const bloco = document.createElement('div');
    bloco.className = 'mc-company-about';
    bloco.hidden = true;

    const descricao = document.createElement('p');
    const setor = document.createElement('small');

    const verPerfil = document.createElement('button');
    verPerfil.type = 'button';
    verPerfil.className = 'mc-company-button';
    verPerfil.innerHTML =
        'Ver perfil da empresa <i class="bi bi-box-arrow-up-right"></i>';

    const verCabecalho = document.createElement('button');
    verCabecalho.type = 'button';
    verCabecalho.hidden = true;
    verCabecalho.className = 'mc-header-profile';
    verCabecalho.innerHTML =
        '<i class="bi bi-person"></i> Ver perfil';

    acoes.prepend(verCabecalho);

    bloco.append(descricao, setor, verPerfil);
    perfil.after(bloco);

    const modal = document.createElement('dialog');
    modal.className = 'mc-company-modal';

    modal.innerHTML = `
        <div class="mc-modal-header">
            <strong>Perfil da empresa</strong>
            <button type="button"
                    aria-label="Fechar"
                    class="mc-modal-close">
                <i class="bi bi-x-lg"></i>
            </button>
        </div>
        <div class="mc-modal-body">
            <div class="mc-modal-avatar"></div>
            <h2></h2>
            <small class="mc-modal-sector"></small>
            <p class="mc-modal-location"></p>
            <hr>
            <strong>Sobre a empresa</strong>
            <p class="mc-modal-description"></p>
        </div>
        <div class="mc-modal-footer">
            <button type="button" class="mc-company-button">
                Fechar
            </button>
        </div>
    `;

    secao.append(modal);

    modal.querySelector('.mc-modal-close')
        .addEventListener('click', () => modal.close());

    modal.querySelector('.mc-modal-footer button')
        .addEventListener('click', () => modal.close());

    const perfisV53 = new Map();
    let donoPerfisV53 = null;
    let atual = null;
    let imagem = null;
    let carregado = null;
    let controle = null;
    let geracao = 0;

    function token() {
        return localStorage.getItem('easyintern_token') ||
               localStorage.getItem('ag_token');
    }

    function limparFoto() {
        painel.querySelectorAll('.mc-real-photo')
            .forEach(el => {
                el.classList.remove('mc-real-photo');
                el.style.removeProperty('--mc-photo');
            });

        if (imagem) URL.revokeObjectURL(imagem);
        imagem = null;
    }

    function aplicarFoto(el) {
        if (!el || !imagem) return;

        el.style.setProperty(
            '--mc-photo', 'url("' + imagem + '")'
        );

        el.classList.add('mc-real-photo');
    }

    function pintarFotos() {
        aplicarFoto(painel.querySelector(
            '.ei-chat-conversa[aria-pressed="true"]'
        ));

        aplicarFoto(painel.querySelector(
            '.ei-chat-header > div:first-child'
        ));

        aplicarFoto(detalhes.querySelector(
            '.mc-profile-avatar'
        ));

        painel.querySelectorAll(
            '.ei-chat-mensagem:not(.minha)'
        ).forEach(aplicarFoto);
    }

    function abrirPerfil() {
        if (!carregado) return;

        modal.querySelector('h2').textContent =
            carregado.nome || 'Empresa';

        modal.querySelector('.mc-modal-sector').textContent =
            carregado.setor || '';

        modal.querySelector('.mc-modal-location').textContent =
            [carregado.cidade, carregado.uf]
                .filter(Boolean).join(' - ');

        modal.querySelector('.mc-modal-description').textContent =
            carregado.descricao ||
            'Nenhuma descri\u00e7\u00e3o cadastrada.';

        const avatar = modal.querySelector('.mc-modal-avatar');

        avatar.textContent = String(carregado.nome || '?')
            .trim().split(/\s+/).slice(0,2)
            .map(s => s.charAt(0)).join('').toUpperCase();

        avatar.classList.remove('mc-real-photo');
        avatar.style.removeProperty('--mc-photo');

        aplicarFoto(avatar);

        if (!modal.open) modal.showModal();
    }

    verPerfil.addEventListener('click', abrirPerfil);
    verCabecalho.addEventListener('click', abrirPerfil);

    async function atualizar() {
        const selecionada = painel.querySelector(
            '.ei-chat-conversa[aria-pressed="true"]'
        );

        const id = Number(selecionada?.dataset.mcChatId || 0);

        const cred = token();
        if (cred !== donoPerfisV53) { perfisV53.clear(); donoPerfisV53 = cred; atual = null; }
        if (id === atual) {
            if (imagem) pintarFotos();
            return;
        }

        atual = id;
        const versao = ++geracao;

        controle?.abort();
        controle = new AbortController();

        if (modal.open) modal.close();

        limparFoto();

        carregado = null;
        bloco.hidden = true;
        verCabecalho.hidden = true;

        if (!Number.isSafeInteger(id) || id <= 0 || !token())
            return;

        const exibirV53 = dados => {
            carregado = dados;
            escreverV53(descricao, dados.descricao || 'Nenhuma descrição cadastrada.');
            escreverV53(setor, [dados.setor, dados.cidade, dados.uf].filter(Boolean).join(' · '));
            bloco.hidden = false; verCabecalho.hidden = false;
        };
        const escreverV53 = (el, valor) => { if (el.textContent !== valor) el.textContent = valor; };
        const cache = perfisV53.get(id);
        if (cache && Date.now() - cache.hora < 60000) exibirV53(cache.dados);
        const opcoes = {
            headers: {Authorization: 'Bearer ' + cred},
            cache: 'no-store',
            signal: controle.signal
        };

        try {
            const base = '/api/chat/conversas/' + id;

            const resposta = await fetch(
                base + '/perfil-empresa', opcoes
            );

            if (!resposta.ok) {
                if (versao === geracao && cred === token() && [401,403,404,409].includes(resposta.status)) {
                    perfisV53.delete(id); carregado = null; bloco.hidden = true; verCabecalho.hidden = true;
                }
                return;
            }
            const dados = await resposta.json();
            if (versao !== geracao || cred !== token()) return;
            perfisV53.delete(id); perfisV53.set(id, {hora: Date.now(), dados});
            while (perfisV53.size > 8) perfisV53.delete(perfisV53.keys().next().value);
            exibirV53(dados);

            if (dados.tem_foto) {
                const foto = await fetch(
                    base + '/foto-empresa', opcoes
                );

                if (foto.ok) {
                    const blob = await foto.blob();

                    if (versao !== geracao || cred !== token()) return;

                    imagem = URL.createObjectURL(blob);
                    pintarFotos();
                }
            }
        } catch (erro) {
            if (erro.name !== 'AbortError')
                console.warn('Perfil da conversa indisponivel.');
        }
    }

    let agendado = false;

    new MutationObserver(() => {
        if (agendado) return;
        agendado = true;

        requestAnimationFrame(() => {
            agendado = false;
            atualizar();
        });
    }).observe(painel, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['aria-pressed']
    });

    window.EasyInternPerfilEmpresaV54 = atualizar;
    window.addEventListener('storage', atualizar);
    window.addEventListener('pagehide', () => {
        controle?.abort();
        geracao++; perfisV53.clear(); atual = null; carregado = null;
        limparFoto();
    });

    atualizar();
})();

/* PROTOTYPE V15 - MOBILE NAVIGATION */

(() => {
    const secao = document.getElementById('section-chat');
    if (!secao) return;

    const media = matchMedia('(max-width:760px)');

    function preparar(painel, social) {
        if (!painel || painel.dataset.mcMobileReady) return;

        const lista = painel.querySelector(
            social ? '.em-sidebar' : '.ei-chat-sidebar'
        );

        const conversa = painel.querySelector(
            social ? '.em-conversation' : '.ei-chat-principal'
        );

        const detalhes = painel.querySelector('.mc-details');

        if (!lista || !conversa || !detalhes) return;

        painel.dataset.mcMobileReady = 'true';

        function botao(icone, nome, classe) {
            const el = document.createElement('button');

            el.type = 'button';
            el.className = 'mc-mobile-button ' + classe;
            el.setAttribute('aria-label', nome);
            el.title = nome;

            const i = document.createElement('i');
            i.className = 'bi ' + icone;
            i.setAttribute('aria-hidden', 'true');

            el.append(i);
            return el;
        }

        const barra = document.createElement('div');
        barra.className = 'mc-mobile-toolbar';

        const voltar = botao(
            'bi-arrow-left',
            'Voltar para conversas',
            'mc-mobile-back'
        );

        const info = botao(
            'bi-info-circle',
            'Sobre a conversa',
            'mc-mobile-info'
        );

        const titulo = document.createElement('strong');
        titulo.textContent = 'Conversa';

        barra.append(voltar, titulo, info);
        conversa.prepend(barra);

        const voltarDetalhes = botao(
            'bi-arrow-left',
            'Voltar para mensagem',
            'mc-mobile-back-details'
        );

        detalhes.prepend(voltarDetalhes);

        function mudar(tela) {
            painel.dataset.mcMobileScreen = tela;

            if (!media.matches) return;

            secao.classList.toggle(
                'mc-mobile-conversation',
                tela !== 'list'
            );

            if (tela === 'details') {
                detalhes.open = true;
            }

            requestAnimationFrame(() => {
                painel.scrollIntoView({
                    block: 'start',
                    behavior: 'instant'
                });

                if (tela === 'chat') {
                    const mensagens = conversa.querySelector(
                        '#chat-mensagens, .sc-messages'
                    );

                    if (mensagens) {
                        mensagens.scrollTop =
                            mensagens.scrollHeight;
                    }
                }
            });
        }

        lista.addEventListener('click', evento => {
            const contato = evento.target.closest(
                social ? '.sc-contact' : '.ei-chat-conversa'
            );

            if (!contato || !media.matches) return;

            mudar('chat');
        });

        voltar.addEventListener('click', () => mudar('list'));

        info.addEventListener('click', () => mudar('details'));

        voltarDetalhes.addEventListener(
            'click', () => mudar('chat')
        );

        painel.dataset.mcMobileScreen = 'list';

        media.addEventListener('change', () => {
            secao.classList.remove('mc-mobile-conversation');
            painel.dataset.mcMobileScreen = 'list';
        });

        // Only a real tab transition resets mobile navigation; repeated clicks do not.
        window.addEventListener('ei-chat-aba-v53', () => {
            if (!media.matches) return;
            painel.dataset.mcMobileScreen = 'list';
            secao.classList.remove('mc-mobile-conversation');
        });
    }

    function iniciar() {
        preparar(
            secao.querySelector('.ei-chat-layout'),
            false
        );

        preparar(
            secao.querySelector('#em-network-panel'),
            true
        );
    }

    iniciar();

    new MutationObserver(iniciar).observe(secao, {
        childList: true,
        subtree: true
    });
})();

/* PROTOTYPE V18 - SMART SCROLL */

(() => {
    const secao = document.getElementById('section-chat');
    if (!secao) return;

    const instalados = new WeakSet();

    function preparar(painel) {
        if (!painel || instalados.has(painel)) return;

        const mensagens = painel.querySelector(
            '#chat-mensagens, .sc-messages'
        );

        if (!mensagens) return;

        instalados.add(painel);

        let acompanhar = true;
        let pendente = false;

        function irAoFinal() {
            if (pendente) return;
            pendente = true;

            requestAnimationFrame(() => {
                pendente = false;

                if (mensagens.getClientRects().length) {
                    mensagens.scrollTop =
                        mensagens.scrollHeight;
                }
            });
        }

        mensagens.addEventListener('scroll', () => {
            if (!mensagens.getClientRects().length) return;

            acompanhar =
                mensagens.scrollHeight -
                mensagens.scrollTop -
                mensagens.clientHeight < 100;
        }, {passive: true});

        painel.addEventListener('click', evento => {
            if (evento.target.closest(
                '.ei-chat-conversa, .sc-contact'
            )) {
                acompanhar = false;
                requestAnimationFrame(() => {
                    acompanhar = mensagens.scrollHeight - mensagens.scrollTop - mensagens.clientHeight < 100;
                });
            }
        });

        new MutationObserver(() => {
            if (acompanhar) irAoFinal();
        }).observe(mensagens, {
            childList: true,
            subtree: true
        });

        new MutationObserver(() => {
            if (painel.dataset.mcMobileScreen === 'chat') {
                acompanhar = true;
                irAoFinal();
            }
        }).observe(painel, {
            attributes: true,
            attributeFilter: ['data-mc-mobile-screen']
        });

        irAoFinal();
    }

    function iniciar() {
        preparar(secao.querySelector('.ei-chat-layout'));
        preparar(secao.querySelector('#em-network-panel'));
    }

    iniciar();

    new MutationObserver(iniciar).observe(secao, {
        childList: true,
        subtree: true
    });
})();

/* PROTOTYPE V21 - SOCIAL PROFILE */

(() => {
    const painel = document.getElementById('em-network-panel');
    if (!painel) return;

    const fotos = new Map();
    let sessao = null;
    let agendado = false;
    let ativos = 0;
    let suspenso = false;

    function token() {
        return localStorage.getItem('easyintern_token') ||
               localStorage.getItem('ag_token');
    }

    function limpar() {
        for (const registro of fotos.values()) {
            registro.controller?.abort();
            if (registro.url)
                URL.revokeObjectURL(registro.url);
        }

        fotos.clear();
        painel.querySelectorAll('.mc-social-photo').forEach(el => {
            el.classList.remove('mc-social-photo'); el.style.removeProperty('--mc-social-photo'); delete el.dataset.mcPhotoUrl;
        });
    }

    window.mcFotoSocialV47 = (idChat, credencial) => {
        if (!credencial || credencial !== token() || credencial !== sessao) return null;
        const contato = [...painel.querySelectorAll('.sc-contact[data-mc-social-id]')]
            .find(el => Number(el.dataset.mcConversationId) === Number(idChat));
        const registro = fotos.get(Number(contato?.dataset.mcSocialId));
        return registro?.blob && registro.expira > Date.now() ? registro.blob : null;
    };

    function aplicar(elemento, id) {
        if (!elemento) return;

        const url = fotos.get(id)?.url || null;
        const anterior = elemento.dataset.mcPhotoUrl || '';

        if (anterior === (url || '')) return;

        elemento.dataset.mcPhotoUrl = url || '';

        if (url) {
            elemento.style.setProperty(
                '--mc-social-photo',
                'url("' + url + '")'
            );

            elemento.classList.add('mc-social-photo');
        } else {
            elemento.style.removeProperty('--mc-social-photo');
            elemento.classList.remove('mc-social-photo');
        }
    }

    async function carregar(id) {
        if (!id || !sessao || ativos >= 2 || suspenso) return;
        const anterior = fotos.get(id);
        if (anterior?.controller || anterior?.expira > Date.now()) return;
        if (!anterior && fotos.size >= 40) {
            const descartavel = [...fotos].find(([, r]) => !r.controller);
            if (!descartavel) return;
            if (descartavel[1].url) URL.revokeObjectURL(descartavel[1].url);
            fotos.delete(descartavel[0]);
        }
        // Bound concurrent downloads and retry temporary failures.
        const controller = new AbortController();
        const registro = {url: anterior?.url || null, blob: anterior?.blob || null, controller, expira: Date.now() + 60000};
        ativos++;
        const timeout = setTimeout(() => controller.abort(), 10000);
        fotos.set(id, registro);

        const autenticacao = sessao;

        try {
            const resposta = await fetch(
                '/api/social/candidatos/' + id +
                '/imagens/perfil',
                {
                    headers: {
                        Authorization: 'Bearer ' + autenticacao
                    },
                    cache: 'no-store',
                    signal: controller.signal
                }
            );

            if (!resposta.ok) {
                registro.expira = Date.now() + (resposta.status === 404 ? 600000 : 60000);
                return;
            }

            const blob = await resposta.blob();

            if (autenticacao !== token() ||
                fotos.get(id) !== registro) return;

            if (!blob.type.startsWith('image/') || !blob.size || blob.size > 5242880) return;

            const url = URL.createObjectURL(blob);
            const foto = new Image(); foto.src = url;
            try { await foto.decode(); } catch (_) { URL.revokeObjectURL(url); return; }
            if (autenticacao !== token() || fotos.get(id) !== registro) { URL.revokeObjectURL(url); return; }
            const antiga = registro.url;
            registro.blob = blob;
            registro.url = url;
            if (antiga) URL.revokeObjectURL(antiga);
            registro.expira = Date.now() + 300000;
        } catch (_) {
            // Keep initials when the photo is unavailable.
        } finally {
            clearTimeout(timeout);
            if (registro.url && registro.url === anterior?.url) {
                URL.revokeObjectURL(registro.url); registro.url = null; registro.blob = null;
            }
            registro.controller = null;
            ativos--;
            agendar();
        }
    }

    function atualizar() {
        if (sessao !== token()) {
            limpar();
            sessao = token();
        }

        if (suspenso || painel.hidden || !painel.closest('#section-chat')?.classList.contains('active') || document.hidden) return;
        for (const [id, registro] of fotos) {
            if (!registro.controller && Date.now() >= registro.expira + 10000) {
                if (registro.url) URL.revokeObjectURL(registro.url);
                fotos.delete(id);
            }
        }

        const contatos = painel.querySelectorAll(
            '.sc-contact[data-mc-social-id]'
        );

        const selecionadoV53 = painel.querySelector('.sc-contact[data-mc-social-id][aria-pressed="true"]');
        carregar(Number(selecionadoV53?.dataset.mcSocialId || 0));
        contatos.forEach(contato => {
            const id = Number(contato.dataset.mcSocialId);

            if (!Number.isSafeInteger(id) || id <= 0)
                return;

            aplicar(contato, id);
            const rect = contato.getBoundingClientRect();
            const limite = contato.parentElement.getBoundingClientRect();
            if (rect.height && rect.bottom > Math.max(0, limite.top) &&
                rect.top < Math.min(window.innerHeight, limite.bottom)) carregar(id);
        });

        const selecionado = painel.querySelector(
            '.sc-contact[data-mc-social-id]' +
            '[aria-pressed="true"]'
        );

        const id = Number(
            selecionado?.dataset.mcSocialId || 0
        );

        const header = painel.querySelector('.sc-header');

        aplicar(
            painel.querySelector('.mc-profile-avatar'),
            id
        );

        aplicar(header, id);
        carregar(id);

        painel.querySelectorAll(
            '.sc-message:not(.minha)'
        ).forEach(el => aplicar(el, id));
    }

    window.EasyInternFotoSocialV54 = () => {
        if (sessao !== token()) { limpar(); sessao = token(); }
        const header = painel.querySelector('.sc-header');
        const selecionado = painel.querySelector('.sc-contact[aria-pressed="true"]');
        const id = Number(header?.dataset.mcCandidateId || 0);
        const registro = fotos.get(id);
        const seguro = Boolean(sessao && !suspenso && header && !header.hidden && id > 0 &&
            Number(selecionado?.dataset.mcSocialId) === id && registro?.url && registro.expira > Date.now());
        aplicar(header, seguro ? id : 0);
        aplicar(painel.querySelector('.mc-profile-avatar'), seguro ? id : 0);
        painel.querySelectorAll('.sc-message:not(.minha)').forEach(el => aplicar(el, seguro ? id : 0));
    };
    function agendar() {
        if (agendado) return;

        agendado = true;

        requestAnimationFrame(() => {
            agendado = false;
            atualizar();
        });
    }

    new MutationObserver(agendar).observe(painel, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['aria-pressed', 'hidden']
    });

    window.addEventListener('storage', agendar);

    painel.addEventListener('scroll', agendar, {capture: true, passive: true});
    document.addEventListener('visibilitychange', agendar);
    let timer = setInterval(agendar, 30000);
    window.addEventListener('pagehide', () => {
        suspenso = true;
        clearInterval(timer);
        limpar();
    });
    window.addEventListener('pageshow', evento => {
        if (evento.persisted) {
            suspenso = false;
            clearInterval(timer);
            timer = setInterval(agendar, 30000);
            agendar();
        }
    });

    atualizar();
})();


/* PROTOTYPE V22 - SOCIAL PROFILE ACCESS */

(() => {
    const secao = document.getElementById('section-chat');
    if (!secao) return;

    function preparar() {
        const painel = document.getElementById(
            'em-network-panel'
        );

        if (!painel) return;

        const header = painel.querySelector('.sc-header');
        const perfil = painel.querySelector('.mc-profile');

        if (!header || !perfil) return;

        function candidato() {
            if (header.hidden) return 0;

            const id = Number(
                header.dataset.mcCandidateId || 0
            );

            return Number.isSafeInteger(id) && id > 0
                ? id : 0;
        }

        function criarBotao(classe, texto) {
            const botao = document.createElement('button');
            botao.type = 'button';
            botao.className = classe;

            const icone = document.createElement('i');
            icone.className = 'bi bi-person';
            icone.setAttribute('aria-hidden', 'true');

            botao.append(icone, document.createTextNode(texto));

            botao.addEventListener('click', async () => {
                const id = candidato();

                if (!id) return;

                // V42.22D - DIRECT PROFILE ACCESS

                const evento = new CustomEvent(
                    'ei2-chat-open-profile',
                    {
                        cancelable: true,
                        detail: {
                            id_candidato: id
                        }
                    }
                );

                const recebido = !window.dispatchEvent(evento);

                if (!recebido) {
                    window.alert(
                        'Nao foi possivel abrir o perfil neste momento.'
                    );
                }
            });

            return botao;
        }

        let superior = painel.querySelector(
            '.mc-social-header-profile'
        );

        if (!superior) {
            superior = criarBotao(
                'mc-social-header-profile',
                'Ver perfil'
            );

            header.after(superior);
        }

        let lateral = painel.querySelector(
            '.mc-social-side-profile'
        );

        if (!lateral) {
            lateral = criarBotao(
                'mc-company-button mc-social-side-profile',
                'Ver perfil profissional'
            );

            perfil.after(lateral);
        }

        const mostrar = Boolean(candidato());

        superior.hidden = !mostrar;
        lateral.hidden = !mostrar;
    }

    let agendado = false;

    new MutationObserver(() => {
        if (agendado) return;
        agendado = true;

        requestAnimationFrame(() => {
            agendado = false;
            preparar();
        });
    }).observe(secao, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: [
            'hidden', 'data-mc-candidate-id'
        ]
    });

    preparar();
})();


/* PROTOTYPE V23 - ATTACHMENT PICKER */

(() => {
    const secao = document.getElementById('section-chat');
    if (!secao) return;

    const LIMITE = 5 * 1024 * 1024;

    function preparar(form, social) {
        if (!form || form.dataset.mcAttachmentReady)
            return;

        const campo = form.querySelector(
            'textarea, input:not([type="file"])'
        );

        const enviar = form.querySelector(
            social
                ? 'button[aria-label="Enviar mensagem"]'
                : '#chat-enviar'
        );

        if (!campo || !enviar) return;

        form.dataset.mcAttachmentReady = '1';

        const input = document.createElement('input');
        input.type = 'file';
        input.accept = '.png,.jpg,.jpeg,.webp,.pdf';
        input.hidden = true;

        const previa = document.createElement('div');
        previa.className = 'mc-attachment-preview';
        previa.hidden = true;

        const icone = document.createElement('i');
        icone.className = 'bi bi-file-earmark-text';

        const informacoes = document.createElement('div');
        const nome = document.createElement('strong');
        const tamanho = document.createElement('small');

        informacoes.append(nome, tamanho);

        const remover = document.createElement('button');
        remover.type = 'button';
        remover.className = 'mc-attachment-remove';
        remover.setAttribute('aria-label', 'Remover arquivo');
        remover.innerHTML = '<i class="bi bi-x-lg"></i>';

        const miniatura = document.createElement('img');
        miniatura.className = 'mc-attachment-thumbnail';
        miniatura.alt = 'Previa da imagem selecionada';
        miniatura.hidden = true;

        let mcPreviewUrl = null;

        function limparMiniatura() {
            if (mcPreviewUrl) {
                URL.revokeObjectURL(mcPreviewUrl);
                mcPreviewUrl = null;
            }

            miniatura.removeAttribute('src');
            miniatura.hidden = true;
            icone.hidden = false;
        }

        previa.append(
            miniatura, icone, informacoes, remover
        );

        const aviso = document.createElement('p');
        aviso.className = 'mc-attachment-warning';
        aviso.setAttribute('role', 'status');
        aviso.hidden = true;

        const mais = document.createElement('button');
        mais.type = 'button';
        mais.className = 'mc-attachment-plus';
        mais.title = 'Adicionar arquivo';
        mais.setAttribute('aria-label', 'Adicionar arquivo');
        mais.innerHTML = '<i class="bi bi-plus-lg"></i>';

        const clipe = document.createElement('button');
        clipe.type = 'button';
        clipe.className = 'mc-attachment-clip';
        clipe.title = 'Anexar arquivo';
        clipe.setAttribute('aria-label', 'Anexar arquivo');
        clipe.innerHTML = '<i class="bi bi-paperclip"></i>';

        const menu = document.createElement('div');
        menu.className = 'mc-attachment-menu';
        menu.hidden = true;

        function opcao(texto, classe, formatos) {
            const botao = document.createElement('button');
            botao.type = 'button';

            const simbolo = document.createElement('i');
            simbolo.className = classe;

            botao.append(
                simbolo,
                document.createTextNode(texto)
            );

            botao.onclick = () => {
                menu.hidden = true;

                if (campo.disabled || form.hidden) return;

                input.accept = formatos;
                input.click();
            };

            return botao;
        }

        menu.append(
            opcao(
                'Fotos e imagens',
                'bi bi-image',
                '.png,.jpg,.jpeg,.webp'
            ),
            opcao(
                'Documento PDF',
                'bi bi-file-earmark-pdf',
                '.pdf'
            )
        );

        let uuidArquivo = null;
        let arquivoEnviando = false;
        let geracaoArquivo = 0;
        let timerAvisoV47 = null;
        const campoObrigatorio = campo.required;

        function limparAvisoV47() {
            clearTimeout(timerAvisoV47);
            aviso.hidden = true;
            aviso.textContent = '';
        }

        function mostrarErroAnexoV47(texto) {
            limparAvisoV47();
            aviso.textContent = texto;
            aviso.hidden = false;
            timerAvisoV47 = setTimeout(limparAvisoV47, 6000);
        }

        function limpar() {
            limparAvisoV47();
            limparMiniatura();
            geracaoArquivo++;
            uuidArquivo = null;
            campo.required = campoObrigatorio;
            input.value = '';
            previa.hidden = true;
            aviso.hidden = true;
            menu.hidden = true;

            delete form.dataset.mcAttachmentSelected;
        }

        remover.onclick = limpar;

        window.addEventListener(
            'pagehide',
            limpar
        );

        mais.onclick = () => {
            if (campo.disabled || form.hidden) return;
            menu.hidden = !menu.hidden;
        };

        clipe.onclick = () => {
            if (campo.disabled || form.hidden) return;

            menu.hidden = true;
            input.accept = '.png,.jpg,.jpeg,.webp,.pdf';
            input.click();
        };

        input.onchange = () => {
            const arquivo = input.files[0];

            limparAvisoV47();

            if (!arquivo) {
                limpar();
                return;
            }

            const permitido =
                /\.(png|jpe?g|webp|pdf)$/i.test(arquivo.name);

            if (
                !permitido ||
                !arquivo.size ||
                arquivo.size > LIMITE
            ) {
                limpar();

                mostrarErroAnexoV47('Selecione uma imagem ou PDF de ate 5 MiB.');
                return;
            }

            limparMiniatura();

            if (/\.(png|jpe?g|webp)$/i.test(arquivo.name)) {
                mcPreviewUrl = URL.createObjectURL(arquivo);

                miniatura.src = mcPreviewUrl;
                miniatura.hidden = false;
                icone.hidden = true;

                miniatura.onerror = () => {
                    limparMiniatura();
                };
            }

            nome.textContent = arquivo.name;

            tamanho.textContent =
                (arquivo.size / 1024).toFixed(1) +
                ' KB - Pronto para enviar';

            icone.className =
                /\.(pdf)$/i.test(arquivo.name)
                    ? 'bi bi-file-earmark-pdf'
                    : 'bi bi-file-earmark-image';

            previa.hidden = false;

            form.dataset.mcAttachmentSelected = '1';
            uuidArquivo = crypto.randomUUID();
            campo.required = false;
        };

        campo.addEventListener('input', limparAvisoV47);
        form.mcLimparAnexo = limpar;

        form.mcEnviarAnexo = async function(id, credencial) {
            const arquivo = input.files[0];

            if (!arquivo || arquivoEnviando)
                return false;

            if (!Number.isSafeInteger(Number(id)) ||
                Number(id) <= 0 || !credencial) {
                throw new Error('Conversa indisponivel.');
            }

            const atual = geracaoArquivo;

            arquivoEnviando = true;

            mais.disabled = true;
            clipe.disabled = true;
            remover.disabled = true;
            input.disabled = true;

            limparAvisoV47();
            tamanho.textContent = 'Enviando arquivo...';

            const dados = new FormData();

            dados.append('arquivo', arquivo);
            dados.append('uuid_cliente', uuidArquivo);

            const base = social
                ? '/api/social/chat'
                : '/api/chat';

            try {
                const resposta = await fetch(
                    base + '/conversas/' +
                    Number(id) + '/anexos',
                    {
                        method: 'POST',
                        cache: 'no-store',
                        headers: {
                            Authorization:
                                'Bearer ' + credencial
                        },
                        body: dados
                    }
                );

                const resultado = await resposta.json()
                    .catch(() => ({}));

                if (!resposta.ok) {
                    throw new Error(
                        typeof resultado.detail === 'string'
                            ? resultado.detail
                            : 'Nao foi possivel enviar o arquivo.'
                    );
                }

                if (atual === geracaoArquivo) {
                    limpar();
                }

                return true;

            } catch (erro) {
                if (atual === geracaoArquivo) {
                    tamanho.textContent = 'Falha no envio - tente novamente';
                    mostrarErroAnexoV47(erro.message || 'Nao foi possivel enviar o arquivo.');
                }
                // The attachment component owns this error; do not duplicate it in the chat banner.
                return false;

            } finally {
                arquivoEnviando = false;

                const bloqueado =
                    campo.disabled || form.hidden;

                mais.disabled = bloqueado;
                clipe.disabled = bloqueado;
                remover.disabled = false;
                input.disabled = false;
            }
        };

        mais.dataset.mcAttachmentControl = '1';
        clipe.dataset.mcAttachmentControl = '1';

        form.prepend(mais);
        enviar.before(clipe);

        form.append(input, menu, previa, aviso);

        let ultimoBloqueio = null;

        function sincronizar() {
            const bloqueado = campo.disabled || form.hidden;

            if (ultimoBloqueio === bloqueado) return;

            ultimoBloqueio = bloqueado;

            if (mais.disabled !== bloqueado)
                mais.disabled = bloqueado;

            if (clipe.disabled !== bloqueado)
                clipe.disabled = bloqueado;

            if (bloqueado && !arquivoEnviando) limpar();
        }

        new MutationObserver(sincronizar).observe(form, {
            attributes: true,
            subtree: true,
            attributeFilter: ['disabled', 'hidden']
        });

        document.addEventListener('click', evento => {
            if (!form.contains(evento.target)) {
                menu.hidden = true;
            }
        });

        form.addEventListener('keydown', evento => {
            if (evento.key === 'Escape') {
                menu.hidden = true;
            }
        });

        sincronizar();
    }

    function atualizar() {
        preparar(
            secao.querySelector('#chat-form'),
            false
        );

        preparar(
            secao.querySelector(
                '#em-network-panel .em-composer'
            ),
            true
        );
    }

    let agendado = false;

    new MutationObserver(() => {
        if (agendado) return;

        agendado = true;

        requestAnimationFrame(() => {
            agendado = false;
            atualizar();
        });
    }).observe(secao, {
        childList: true,
        subtree: true
    });

    atualizar();
})();


/* PROTOTYPE V23.5 - ATTACHMENT HISTORY */

(() => {
    const secao = document.getElementById('section-chat');

    if (!secao) return;

    const estados = new WeakMap();

    function token() {
        return localStorage.getItem('easyintern_token')
            || localStorage.getItem('ag_token');
    }

    function criar(tag, classe, texto) {
        const el = document.createElement(tag);

        if (classe) el.className = classe;

        if (texto !== undefined)
            el.textContent = texto;

        return el;
    }

    function tamanho(bytes) {
        bytes = Number(bytes) || 0;

        return bytes >= 1048576
            ? (bytes / 1048576).toFixed(1) + ' MB'
            : (bytes / 1024).toFixed(1) + ' KB';
    }

    function estado(painel) {
        if (!estados.has(painel)) {
            estados.set(painel, {
                chave: '',
                assinatura: '',
                arquivos: [],
                controller: null,
                versao: 0,
                renderV48: null
            });
        }

        return estados.get(painel);
    }

    async function baixar(form, base, id, item) {
        const credencial = token();

        if (!credencial ||
            form.dataset.mcConversationId !== id)
            return;

        const resposta = await fetch(
            base + '/conversas/' + id +
            '/anexos/' + item.id_mensagem,
            {
                cache: 'no-store',
                headers: {
                    Authorization: 'Bearer ' + credencial
                }
            }
        );

        if (!resposta.ok)
            throw new Error('Arquivo indisponivel.');

        const blob = await resposta.blob();

        if (token() !== credencial ||
            form.dataset.mcConversationId !== id)
            return;

        const url = URL.createObjectURL(blob);
        const link = criar('a');

        link.href = url;
        link.download = item.nome_original;
        document.body.append(link);

        link.click();
        link.remove();

        setTimeout(() => URL.revokeObjectURL(url), 30000);
    }

    // V47: authenticated inline raster previews; documents keep download cards.
    const previewsV47 = new Map();
    // V53: short-lived authenticated memory cache; object URLs remain owned by previews.
    const blobsV53 = new Map(), metadadosV53 = new Map();
    let sessaoV53 = null;
    function validarV53() {
        const cred = token();
        if (cred !== sessaoV53) { blobsV53.clear(); metadadosV53.clear(); invalidarFotosV55(); sessaoV53 = cred; }
        return cred;
    }
    function lerV53(mapa, chave) {
        if (!validarV53()) return null;
        const entrada = mapa.get(chave);
        mapa.delete(chave);
        if (!entrada || entrada.expira <= Date.now()) return null;
        mapa.set(chave, entrada);
        return entrada.valor;
    }
    function guardarV53(mapa, chave, valor, cred) {
        if (!cred || validarV53() !== cred) return;
        mapa.delete(chave);
        mapa.set(chave, {valor, expira: Date.now() + 60000});
        while (mapa.size > (mapa === blobsV53 ? 12 : 8) ||
            (mapa === blobsV53 && [...mapa.values()].reduce((n,e)=>n+e.valor.size,0) > 24*1024*1024))
            mapa.delete(mapa.keys().next().value);
    }
    function invalidarV53(prefixo) {
        metadadosV53.delete(prefixo);
        invalidarFotosV55(prefixo);
        for (const k of blobsV53.keys()) if (k.startsWith(prefixo + '/')) blobsV53.delete(k);
    }
    window.addEventListener('storage', validarV53);
    window.addEventListener('pagehide', () => { blobsV53.clear(); metadadosV53.clear(); sessaoV53 = null; });

    // V55: one bounded queue for selected-conversation image bytes and decoding.
    let ativosV47 = 0;
    const filaV47 = [], prontasV55 = new Map(), pendentesV55 = new Map();
    const mimeV47 = /^(image\/(jpeg|png|webp|gif))$/i;
    const chaveFotoV55 = (base,id,item) => base + '/' + id + '/' + item.id_mensagem;
    function descartarFotoV55(a) { if (a?.url) URL.revokeObjectURL(a.url); }
    function podarFotosV55() {
        for (const [k,a] of prontasV55) if (a.expira <= Date.now() || a.sessao !== token()) { prontasV55.delete(k); descartarFotoV55(a); }
        const soma = prop => [...prontasV55.values()].reduce((n,a)=>n+a[prop],0);
        while (prontasV55.size > 8 || soma('bytes') > 16*1024*1024 || soma('pixels') > 8000000) {
            const k = prontasV55.keys().next().value; descartarFotoV55(prontasV55.get(k)); prontasV55.delete(k);
        }
    }
    function guardarFotoV55(a) {
        if (!a || a.revogada || a.sessao !== token() || a.expira <= Date.now() || a.pixels > 8000000) { descartarFotoV55(a); return; }
        const anterior = prontasV55.get(a.chave);
        if (anterior && anterior !== a) descartarFotoV55(anterior);
        prontasV55.delete(a.chave); prontasV55.set(a.chave,a); podarFotosV55();
    }
    function retirarFotoV55(chave) {
        podarFotosV55(); const a = prontasV55.get(chave); prontasV55.delete(chave); return a;
    }
    function invalidarFotosV55(prefixo = '') {
        const combina = k => !prefixo || k === prefixo || k.startsWith(prefixo+'/');
        for (const [k,a] of prontasV55) if (combina(k)) { prontasV55.delete(k); descartarFotoV55(a); }
        for (const [k,p] of pendentesV55) if (combina(k)) { p.controller.abort(); pendentesV55.delete(k); }
        for (const p of previewsV47.values()) if (combina(p.chave)) { p.revogado=true; if (p.asset) p.asset.revogada=true; }
    }
    function limparPreviewsV47() {
        for (const [botao,p] of previewsV47) {
            if (!botao.isConnected || token() !== p.sessao || p.form.dataset.mcConversationId !== p.id || p.revogado) {
                p.dialog?.close(); botao.querySelector('img')?.remove();
                previewsV47.delete(botao);
                if (p.asset) guardarFotoV55(p.asset);
                p.asset=null; p.url=null;
            }
        }
        for (const p of pendentesV55.values()) if (!p.valido()) p.controller.abort();
        podarFotosV55();
    }
    function executarPreviewsV47() {
        while (ativosV47 < 2 && filaV47.length) {
            const tarefa = filaV47.shift(); ativosV47++;
            tarefa().finally(()=>{ ativosV47--; executarPreviewsV47(); });
        }
    }
    function prepararFotoV55(form,base,id,item,antecipada=false) {
        const sessao = validarV53(), chave = chaveFotoV55(base,id,item);
        podarFotosV55();
        if (!sessao || !mimeV47.test(item.mime_type || '') || Number(item.tamanho_bytes) > 5242880) return Promise.resolve();
        if (prontasV55.has(chave)) return Promise.resolve();
        const existente = pendentesV55.get(chave); if (existente && !existente.controller.signal.aborted) return existente.promessa;
        const controller = new AbortController();
        const p = {controller, valido:()=>token()===sessao && form.dataset.mcConversationId===id && !controller.signal.aborted};
        let terminar; p.promessa = new Promise(resolve=>{terminar=resolve;}); pendentesV55.set(chave,p);
        filaV47.push(async()=>{
            let url; const timeout=setTimeout(()=>controller.abort(),10000);
            try {
                if (!p.valido()) return;
                let blob = lerV53(blobsV53,chave);
                if (!blob) {
                    const r=await fetch(base+'/conversas/'+id+'/anexos/'+item.id_mensagem,{cache:'no-store',signal:controller.signal,headers:{Authorization:'Bearer '+sessao}});
                    if (!r.ok || !p.valido()) return;
                    blob=await r.blob();
                }
                const mime=String(item.mime_type).toLowerCase();
                if (!p.valido() || !blob.size || blob.size>5242880 || (blob.type!=='application/octet-stream' && blob.type!==mime)) return;
                url=URL.createObjectURL(blob.slice(0,blob.size,mime));
                const img=new Image(); img.alt='Imagem enviada na conversa'; img.src=url;
                await img.decode();
                if (!p.valido() || !img.naturalWidth || !img.naturalHeight) return;
                guardarV53(blobsV53,chave,blob,sessao);
                // Large images may still be displayed, but are not retained after leaving the conversation.
                const asset={chave,sessao,url,img,bytes:blob.size,pixels:img.naturalWidth*img.naturalHeight,expira:Date.now()+60000};
                if (asset.pixels>8000000) { asset.naoReter=true; }
                // The active consumer can take an oversized image; do not evict it before consumption.
                if (asset.naoReter) { if(antecipada) return; p.grande=asset; } else guardarFotoV55(asset);
                url=null;
                setTimeout(podarFotosV55,61000);
            } catch (_) { /* preserve authenticated download fallback */ }
            finally {
                clearTimeout(timeout); if(url) URL.revokeObjectURL(url);
                if(pendentesV55.get(chave)===p) pendentesV55.delete(chave);
                terminar(p.grande);
            }
        }); executarPreviewsV47(); return p.promessa;
    }
    function dimensionarFotoV55(botao,img) {
        const w=img?.naturalWidth || 160, h=img?.naturalHeight || 120;
        const escala=Math.min(1,260/w,260/h);
        botao.style.setProperty('--mc-v55-w', Math.max(1,Math.round(w*escala))+'px');
        botao.style.setProperty('--mc-v55-ratio', w+' / '+h);
    }
    window.addEventListener('pagehide',()=>invalidarFotosV55());
    function fotoV47(botao, form, base, id, item) {
        const sessao = token(), chave = chaveFotoV55(base,id,item);
        const p = {sessao, form, id, item, chave, url:null, dialog:null, asset:null};
        previewsV47.set(botao,p);
        botao.classList.add('mc-photo-inline-v47','mc-photo-pending-v55');
        botao.setAttribute('aria-busy','true');
        botao.disabled=true;
        const pronto = prontasV55.get(chave);
        dimensionarFotoV55(botao,pronto?.sessao===sessao ? pronto.img : null);
        const valido = () => botao.isConnected && previewsV47.get(botao)===p && !p.revogado && token()===sessao && form.dataset.mcConversationId===id;
        void (async()=>{
            let previewProntoV48=false;
            try {
                if (!valido() || !sessao) return;
                let asset=retirarFotoV55(chave);
                if (!asset) {
                    const grande=await prepararFotoV55(form,base,id,item);
                    if (!valido()) { if(grande) descartarFotoV55(grande); return; }
                    asset=retirarFotoV55(chave) || grande;
                    if(!asset && valido() && lerV53(blobsV53,chave)) { const g=await prepararFotoV55(form,base,id,item); if(!valido()) { if(g) descartarFotoV55(g); return; } asset=retirarFotoV55(chave)||g; }
                }
                if (!asset || !valido() || asset.sessao!==sessao) { if(asset) descartarFotoV55(asset); return; }
                p.asset=asset; p.url=asset.url;
                const img=asset.img;
                const host=botao.closest('#chat-mensagens,.sc-messages');
                const medir=host && host.clientHeight>0;
                const perto=medir && host.scrollHeight-host.clientHeight-host.scrollTop<100;
                const limite=medir ? host.getBoundingClientRect().top : 0;
                const ancora=medir && !perto ? [...host.children].find(n=>n.getBoundingClientRect().bottom>limite) : null;
                const topo=ancora?.getBoundingClientRect().top;
                dimensionarFotoV55(botao,img);
                botao.classList.remove('mc-photo-pending-v55');
                botao.removeAttribute('aria-busy');
                botao.replaceChildren(img);
                if(perto) host.scrollTop=host.scrollHeight;
                else if(ancora?.isConnected && Number.isFinite(topo)) host.scrollTop+=ancora.getBoundingClientRect().top-topo;
                botao.title = 'Visualizar imagem';
                previewProntoV48 = true;
                botao.onclick = () => {
                    if (!valido() || p.dialog?.open) return;
                    const dialog = criar('dialog', 'mc-photo-dialog-v47');
                    p.dialog = dialog;
                    dialog.setAttribute('aria-label', 'Visualizar imagem');
                    const barra = criar('div', 'mc-photo-toolbar-v47');
                    const anterior = criar('button', '', 'Anterior');
                    const proxima = criar('button', '', 'Próxima');
                    const menos = criar('button', '', '−');
                    const mais = criar('button', '', '+');
                    const salvar = criar('button', '', 'Salvar imagem');
                    const fechar = criar('button', '', 'Fechar');
                    const status = criar('span', 'mc-photo-status-v47');
                    status.setAttribute('aria-live','polite');
                    menos.setAttribute('aria-label','Diminuir zoom');
                    mais.setAttribute('aria-label','Aumentar zoom');
                    for (const b of [anterior, proxima, menos, mais, salvar, fechar]) b.type='button';
                    const area = criar('div', 'mc-photo-stage-v47');
                    const ampliada = new Image();
                    ampliada.alt = 'Imagem enviada na conversa';
                    area.append(ampliada);
                    let atual = botao, zoom = 1;
                    const disponiveis = () => Array.from(document.querySelectorAll('.mc-photo-inline-v47')).filter(b => {
                        const q = previewsV47.get(b);
                        return q && q.url && b.querySelector('img')?.complete && b.isConnected && q.form === form && q.id === id && q.sessao === sessao;
                    });
                    function render() {
                        if (!valido()) { dialog.close(); return; }
                        const lista = disponiveis(), i = lista.indexOf(atual);
                        if (i < 0) { dialog.close(); return; }
                        ampliada.src = previewsV47.get(atual).url;
                        ampliada.style.width = '';
                        ampliada.style.maxWidth = zoom === 1 ? '100%' : 'none';
                        ampliada.style.maxHeight = zoom === 1 ? '68dvh' : 'none';
                        if (zoom !== 1) ampliada.style.width = Math.max(1, area.clientWidth * zoom) + 'px';
                        anterior.disabled = i === 0; proxima.disabled = i === lista.length - 1;
                        menos.disabled = zoom <= 1; mais.disabled = zoom >= 3;
                        status.textContent = `${i+1} / ${lista.length} · ${Math.round(zoom*100)}%`;
                    }
                    function mover(delta) { const lista = disponiveis(), next = lista[lista.indexOf(atual)+delta]; if (next) { atual=next; zoom=1; render(); area.scrollTop=area.scrollLeft=0; } }
                    anterior.onclick=()=>mover(-1); proxima.onclick=()=>mover(1);
                    menos.onclick=()=>{zoom=Math.max(1,zoom-.5);render();};
                    mais.onclick=()=>{zoom=Math.min(3,zoom+.5);render();};
                    salvar.onclick = async () => {
                        if (!valido() || !disponiveis().includes(atual)) return;
                        const q = previewsV47.get(atual);
                        salvar.disabled=true;
                        try { await baixar(form, base, id, q.item); }
                        catch (_) { status.textContent = 'Falha ao salvar. Tente novamente.'; }
                        finally { salvar.disabled=false; }
                    };
                    fechar.onclick = () => dialog.close();
                    dialog.addEventListener('keydown', e=>{ if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();mover(e.key==='ArrowLeft'?-1:1);} });
                    function iconeControle(b, classe, rotulo) {
                        const i = criar('i', 'bi ' + classe);
                        i.setAttribute('aria-hidden', 'true');
                        b.replaceChildren(i);
                        b.setAttribute('aria-label', rotulo);
                        b.title = rotulo;
                    }
                    iconeControle(anterior, 'bi-chevron-left', 'Imagem anterior');
                    iconeControle(proxima, 'bi-chevron-right', 'Próxima imagem');
                    iconeControle(menos, 'bi-zoom-out', 'Diminuir zoom');
                    iconeControle(mais, 'bi-zoom-in', 'Aumentar zoom');
                    iconeControle(salvar, 'bi-download', 'Salvar imagem');
                    iconeControle(fechar, 'bi-x-lg', 'Fechar');
                    anterior.classList.add('mc-photo-prev-v47');
                    proxima.classList.add('mc-photo-next-v47');
                    const corpo = criar('div', 'mc-photo-body-v47');
                    const rodape = criar('div', 'mc-photo-footer-v47');
                    barra.append(salvar, fechar);
                    corpo.append(anterior, area, proxima);
                    rodape.append(menos, status, mais);
                    dialog.append(barra, corpo, rodape);
                    dialog.addEventListener('click', e => {
                        if (e.target !== dialog) return;
                        const rect = dialog.getBoundingClientRect();
                        if (e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom) dialog.close();
                    });
                    dialog.addEventListener('close', () => { dialog.remove(); p.dialog = null; if(botao.isConnected && valido()) botao.focus(); }, {once:true});
                    document.body.append(dialog);
                    dialog.showModal(); render();
                };
            } catch (_) { /* Preserve authorized download fallback. */ }
            finally {
                botao.removeAttribute('aria-busy');
                botao.disabled=false;
                if (!previewProntoV48) {
                    botao.classList.remove('mc-photo-inline-v47','mc-photo-pending-v55');
                    botao.style.removeProperty('--mc-v55-w'); botao.style.removeProperty('--mc-v55-ratio');
                    if(p.asset) descartarFotoV55(p.asset); p.asset=null; p.url=null;
                }
            }
        })();
    }
    window.addEventListener('pagehide',()=>{
        for(const p of previewsV47.values()) { p.dialog?.close(); if(p.asset) descartarFotoV55(p.asset); p.asset=null; p.url=null; }
        previewsV47.clear();
    });

    function cartao(form, base, id, item) {
        const botao = criar(
            'button',
            'mc-file-card'
        );

        botao.type = 'button';

        const icone = criar(
            'i',
            item.mime_type.startsWith('image/')
                ? 'bi bi-file-earmark-image'
                : 'bi bi-file-earmark-pdf'
        );

        const dados = criar('span', 'mc-file-data');

        dados.append(
            criar('strong', '', item.nome_original),
            criar('small', '', tamanho(item.tamanho_bytes))
        );

        const download = criar('i', 'bi bi-download');

        botao.append(icone, dados, download);

        botao.title = 'Baixar ' + item.nome_original;

        botao.onclick = async () => {
            botao.disabled = true;

            try {
                await baixar(form, base, id, item);
            } catch (_) {
                if (botao.isConnected) {
                    botao.title = 'Arquivo indisponivel.';
                    dados.querySelector('small').textContent =
                        'Falha no download. Tente novamente.';
                }
            } finally {
                botao.disabled = false;
            }
        };

        return botao;
    }

    function renderizar(
        painel, form, base, id, blocos, arquivos
    ) {
        const mapa = new Map(
            arquivos.map(item => [
                String(item.id_mensagem), item
            ])
        );

        blocos.forEach(bloco => {
            const mensagem =
                bloco.dataset.mcMessageId ||
                bloco.dataset.id;

            const item = mapa.get(mensagem);
            const existente = bloco.querySelector('.mc-file-card');

            if (!item || existente) return;

            const texto = bloco.querySelector('div');

            if (!texto) return;

            texto.hidden = true;

            const card = cartao(form, base, id, item);
            bloco.insertBefore(card, bloco.firstChild);
            if (mimeV47.test(item.mime_type || "") && Number(item.tamanho_bytes) <= 5242880) fotoV47(card, form, base, id, item);
        });

        const detalhes = painel.querySelector('.mc-details');

        if (!detalhes) return;

        let area = detalhes.querySelector('.mc-shared-files');

        if (!area) {
            area = criar('div', 'mc-info-block mc-shared-files');
            detalhes.append(area);
        }

        const assinatura = JSON.stringify([
            id,
            arquivos.map(item => item.id_mensagem)
        ]);

        if (area.dataset.mcSignature === assinatura)
            return;

        area.dataset.mcSignature = assinatura;

        const titulo = criar(
            'strong',
            '',
            'Arquivos compartilhados (' +
                arquivos.length + ')'
        );

        area.replaceChildren(titulo);

        if (!arquivos.length) {
            area.append(
                criar('p', '', 'Nenhum arquivo compartilhado.')
            );
        } else {
            arquivos.forEach(item => {
                area.append(
                    cartao(form, base, id, item)
                );
            });
        }
    }

    function contextoAnexosV54(painel, social, preparando = false) {
        if (!painel) return null;
        const form = painel.querySelector(social ? '.em-composer' : '#chat-form');
        if (!form) return null;
        const s = estado(painel), credencial = token(), id = form.dataset.mcConversationId || '';
        const base = social ? '/api/social/chat' : '/api/chat';
        const chave = id && credencial ? id + ':' + credencial : '';
        if (s.chave !== chave) {
            limparPreviewsV47();
            s.controller?.abort();
            s.chave = chave; s.assinatura = ''; s.versao++;
            s.promessaV54 = null; s.aberturaV54 = null;
            const cache = chave ? lerV53(metadadosV53, base + '/' + id) : null;
            s.cacheV54 = cache !== null;
            s.arquivos = cache || []; s.renderV48 = null;
            painel.querySelector('.mc-shared-files')?.remove();
        }
        if (!chave || (!preparando && form.hidden) || painel.hidden) return null;
        const blocos = () => [...painel.querySelectorAll(social ? '.sc-message[data-id]' : '.ei-chat-mensagem[data-mc-message-id]')];
        const assinatura = () => id + '|' + blocos().map(b => b.dataset.mcMessageId || b.dataset.id).join(',');
        const valido = () => s.chave === chave && form.dataset.mcConversationId === id && token() === credencial;
        return {painel, form, s, credencial, id, base, blocos, assinatura, valido};
    }
    function pintarAnexosV54(ctx) {
        if (!ctx.valido() || ctx.s.aberturaV54 || !ctx.s.cacheV54) return;
        const {painel, form, base, id, s} = ctx, blocos = ctx.blocos();
        const anterior = s.renderV48, detalhes = painel.querySelector('.mc-details');
        const area = detalhes?.querySelector('.mc-shared-files') || null;
        if (anterior && anterior.arquivos === s.arquivos && anterior.detalhes === detalhes && anterior.area === area &&
            anterior.blocos.length === blocos.length && blocos.every((b,i) => b === anterior.blocos[i] && b.querySelector('.mc-file-card') === anterior.cards[i])) return;
        limparPreviewsV47();
        renderizar(painel, form, base, id, blocos, s.arquivos);
        s.renderV48 = {arquivos:s.arquivos, detalhes, area:detalhes?.querySelector('.mc-shared-files') || null,
            blocos, cards:blocos.map(b=>b.querySelector('.mc-file-card'))};
    }
    function consultarAnexosV54(ctx) {
        const {s, base, id, credencial, painel} = ctx;
        if (s.promessaV54) return s.promessaV54;
        const controller = new AbortController(), versao = ++s.versao;
        s.controller = controller;
        const valido = () => ctx.valido() && versao === s.versao;
        const removerObsoletos = () => {
            const ids = new Set(s.arquivos.map(a=>String(a.id_mensagem)));
            for (const bloco of ctx.blocos()) {
                if (ids.has(bloco.dataset.mcMessageId || bloco.dataset.id)) continue;
                const card = bloco.querySelector('.mc-file-card');
                if (card) { invalidarFotosV55(base+'/'+id+'/'+(bloco.dataset.mcMessageId || bloco.dataset.id)); card.remove(); const texto = bloco.querySelector('div'); if (texto) texto.hidden = false; }
            }
            limparPreviewsV47();
        };
        const timeout = setTimeout(() => controller.abort(), 10000);
        const promessa = fetch(base + '/conversas/' + id + '/anexos', {
            cache:'no-store', signal:controller.signal, headers:{Authorization:'Bearer '+credencial}
        }).then(async resposta => {
            if (!valido()) return;
            if (!resposta.ok) {
                if ([401,403,404,409].includes(resposta.status)) {
                    invalidarV53(base + '/' + id);
                    s.arquivos = []; s.cacheV54 = false; s.renderV48 = null;
                    removerObsoletos(); painel.querySelector('.mc-shared-files')?.remove();
                }
                return;
            }
            const dados = await resposta.json();
            if (!valido()) return;
            const novos = Array.isArray(dados.items) ? dados.items : [];
            const idsNovos = new Set(novos.map(a=>String(a.id_mensagem)));
            for (const a of s.arquivos) if (!idsNovos.has(String(a.id_mensagem))) {
                const chave=base+'/'+id+'/'+a.id_mensagem;
                invalidarFotosV55(chave); blobsV53.delete(chave);
            }
            s.arquivos = novos;
            s.cacheV54 = true;
            guardarV53(metadadosV53, base + '/' + id, s.arquivos, credencial);
            removerObsoletos();
            pintarAnexosV54(ctx);
        }).catch(()=>{}).finally(()=>{
            clearTimeout(timeout);
            if (s.promessaV54 === promessa) {
                s.promessaV54 = null;
                if (valido() && !s.aberturaV54) agendar();
            }
        });
        s.promessaV54 = promessa;
        return promessa;
    }
    window.EasyInternPrepararAnexosV54 = modalidade => {
        const social = modalidade === 'social';
        const ctx = contextoAnexosV54(secao.querySelector(social ? '#em-network-panel' : '.ei-chat-layout'), social, true);
        if (!ctx) return null;
        const {s} = ctx, ticket = {};
        s.aberturaV54 = ticket;
        const cache = s.cacheV54;
        const consulta = consultarAnexosV54(ctx);
        return {cache, pronta: cache ? Promise.resolve() : consulta,
            imagensProntas(items) {
                podarFotosV55();
                const ids=new Set((items||[]).map(m=>String(m.id_mensagem)));
                return s.arquivos.filter(a=>ids.has(String(a.id_mensagem)) && mimeV47.test(a.mime_type||'') && Number(a.tamanho_bytes)<=5242880)
                    .sort((a,b)=>Number(b.id_mensagem)-Number(a.id_mensagem)).slice(0,2)
                    .every(a=>prontasV55.has(chaveFotoV55(ctx.base,ctx.id,a)));
            },
            async prepararImagens(items) {
                if (!cache) await consulta;
                if (!ctx.valido() || s.aberturaV54!==ticket || !s.cacheV54) return;
                limparPreviewsV47();
                const ids=new Set((items||[]).map(m=>String(m.id_mensagem)));
                const fotos=s.arquivos.filter(a=>ids.has(String(a.id_mensagem)) && mimeV47.test(a.mime_type||'') && Number(a.tamanho_bytes)<=5242880)
                    .sort((a,b)=>Number(b.id_mensagem)-Number(a.id_mensagem)).slice(0,2);
                await Promise.allSettled(fotos.map(a=>prepararFotoV55(ctx.form,ctx.base,ctx.id,a,true)));
            },
            concluir() {
                if (s.aberturaV54 !== ticket) return;
                s.aberturaV54 = null;
                if (!ctx.valido()) return;
                s.assinatura = ctx.assinatura();
                pintarAnexosV54(ctx);
            }, cancelar() {
                if (s.aberturaV54 === ticket) s.aberturaV54 = null;
            }};
    };
    function atualizar(painel, social) {
        const ctx = contextoAnexosV54(painel, social);
        if (!ctx || ctx.s.aberturaV54) return;
        const {s} = ctx, assinatura = ctx.assinatura();
        pintarAnexosV54(ctx);
        if (s.assinatura === assinatura || s.promessaV54) return;
        s.assinatura = assinatura;
        consultarAnexosV54(ctx);
    }

    let agendado = false;

    function agendar() {
        if (agendado) return;

        agendado = true;

        requestAnimationFrame(() => {
            agendado = false;

            limparPreviewsV47();
            atualizar(
                secao.querySelector('.ei-chat-layout'),
                false
            );

            atualizar(
                secao.querySelector('#em-network-panel'),
                true
            );
        });
    }

    new MutationObserver(agendar).observe(secao, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: [
            'hidden', 'data-mc-conversation-id'
        ]
    });

    window.addEventListener('storage', agendar);

    agendar();
})();


/* PROTOTYPE V24 - LIVE PRESENCE */

(() => {
    const secao = document.getElementById('section-chat');

    if (!secao) return;

    const estados = new WeakMap();

    const rotulos = {
        online: 'Online',
        ausente: 'Ausente',
        offline: 'Offline',
        desconhecido: 'Presenca indisponivel'
    };

    function token() {
        return localStorage.getItem('easyintern_token')
            || localStorage.getItem('ag_token');
    }

    function visivel(elemento) {
        return elemento &&
            !elemento.hidden &&
            elemento.getClientRects().length > 0 &&
            document.visibilityState === 'visible';
    }

    function obterEstado(painel) {
        if (!estados.has(painel)) {
            estados.set(painel, {
                id: '',
                credencial: null,
                estado: 'desconhecido',
                ultimaConsulta: 0,
                controller: null
            });
        }

        return estados.get(painel);
    }

    function limparIndicadores(painel) {
        painel.querySelectorAll(
            '.mc-live-presence'
        ).forEach(el => el.remove());

        painel.querySelectorAll(
            '[data-mc-presence]'
        ).forEach(el => {
            delete el.dataset.mcPresence;
        });
    }

    function indicador(alvo, estado) {
        if (!alvo) return;

        let el = alvo.querySelector(
            ':scope > .mc-live-presence'
        );

        if (!el) {
            el = document.createElement('span');
            el.className = 'mc-live-presence';
            el.setAttribute('role', 'status');
            alvo.append(el);
        }

        if (el.dataset.estado !== estado) {
            el.dataset.estado = estado;
            el.textContent = rotulos[estado];
        }
    }

    function renderizar(painel, social, estado) {
        const perfil = painel.querySelector(
            '.mc-profile'
        );

        indicador(perfil, estado);

        if (perfil) {
            const estadoPerfil = perfil.querySelector(
                '.mc-profile-state'
            );

            if (estadoPerfil) {
                const aberto = !social &&
                    estadoPerfil.textContent.trim() === 'Aberto';

                if (estadoPerfil.hidden !== aberto)
                    estadoPerfil.hidden = aberto;
            }
        }

        const avatar = painel.querySelector(
            '.mc-profile-avatar'
        );

        if (avatar && avatar.dataset.mcPresence !== estado)
            avatar.dataset.mcPresence = estado;

        const header = painel.querySelector(
            social ? '.sc-header' : '#chat-nome'
        );

        if (header && !header.hidden) {
            if (header.dataset.mcPresence !== estado)
                header.dataset.mcPresence = estado;

            // V42.5 - SOCIAL HEADER PRESENCE

            const identidade = social
                ? header.closest('.mc-social-identity')
                : header.parentElement;

            if (identidade) {
                indicador(identidade, estado);
            }
        }

        const selecionado = painel.querySelector(
            social
                ? '.sc-contact[aria-pressed="true"]'
                : '.ei-chat-conversa[aria-pressed="true"]'
        );

        if (selecionado) {
            painel.querySelectorAll(
                '.sc-contact[data-mc-presence], ' +
                '.ei-chat-conversa[data-mc-presence]'
            ).forEach(el => {
                if (el !== selecionado)
                    delete el.dataset.mcPresence;
            });

            if (selecionado.dataset.mcPresence !== estado)
                selecionado.dataset.mcPresence = estado;
        }
    }

    async function atualizar(painel, social) {
        if (!painel) return;

        const form = painel.querySelector(
            social ? '.em-composer' : '#chat-form'
        );

        if (!form) return;

        const s = obterEstado(painel);
        const credencial = token();

        const id = form.dataset.mcConversationId || '';

        if (
            s.id !== id ||
            s.credencial !== credencial
        ) {
            s.controller?.abort();
            s.controller = null;

            s.id = id;
            s.credencial = credencial;
            s.estado = 'desconhecido';
            s.ultimaConsulta = 0;

            limparIndicadores(painel);
        }

        if (
            !credencial ||
            !id ||
            !visivel(secao) ||
            !visivel(painel) ||
            form.hidden
        ) {
            s.controller?.abort();
            s.controller = null;
            return;
        }

        if (!Number.isSafeInteger(Number(id)) ||
            Number(id) <= 0)
            return;

        renderizar(painel, social, s.estado);

        if (s.controller) return;

        if (Date.now() - s.ultimaConsulta < 30000)
            return;

        s.ultimaConsulta = Date.now();

        const controller = new AbortController();
        s.controller = controller;

        const base = social
            ? '/api/social/chat'
            : '/api/chat';

        try {
            const resposta = await fetch(
                base + '/conversas/' + id + '/presenca',
                {
                    cache: 'no-store',
                    signal: controller.signal,
                    headers: {
                        Authorization: 'Bearer ' + credencial
                    }
                }
            );

            if (!resposta.ok)
                throw new Error('Presenca indisponivel.');

            const dados = await resposta.json();

            if (
                s.controller !== controller ||
                token() !== credencial ||
                form.dataset.mcConversationId !== id
            ) return;

            s.estado = Object.hasOwn(
                rotulos, dados.estado
            ) ? dados.estado : 'desconhecido';

            renderizar(painel, social, s.estado);

        } catch (erro) {
            if (
                erro.name !== 'AbortError' &&
                s.controller === controller &&
                token() === credencial &&
                form.dataset.mcConversationId === id
            ) {
                s.estado = 'desconhecido';

                renderizar(painel, social, s.estado);
            }

        } finally {
            if (s.controller === controller)
                s.controller = null;
        }
    }

    function executar() {
        atualizar(
            secao.querySelector('.ei-chat-layout'),
            false
        );

        atualizar(
            secao.querySelector('#em-network-panel'),
            true
        );
    }

    let agendado = false;

    function agendar() {
        if (agendado) return;

        agendado = true;

        requestAnimationFrame(() => {
            agendado = false;
            executar();
        });
    }

    new MutationObserver(agendar).observe(secao, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: [
            'hidden',
            'data-mc-conversation-id',
            'aria-pressed',
            'class'
        ]
    });

    document.addEventListener(
        'visibilitychange', agendar
    );

    window.addEventListener('storage', agendar);
    window.addEventListener('pageshow', agendar);

    let timer = setInterval(executar, 30000);

    window.addEventListener('pagehide', () => {
        clearInterval(timer);

        secao.querySelectorAll(
            '.ei-chat-layout, #em-network-panel'
        ).forEach(painel => {
            const s = obterEstado(painel);
            s.controller?.abort();
            s.controller = null;
        });
    });

    window.addEventListener('pageshow', evento => {
        if (evento.persisted) {
            clearInterval(timer);
            timer = setInterval(executar, 30000);
        }
    });

    agendar();
})();


/* V32.3 - PARTICIPANT PHOTO CACHE */

(() => {
    const secao = document.getElementById('section-chat');
    const painel = secao?.querySelector('.ei-chat-layout');

    if (!painel) return;

    const fotos = new Map();
    const LIMITE = 100;
    const VALIDADE = 120000;

    let sessao = null;
    let ativos = 0;
    let agendado = false;
    let suspenso = false;

    function token() {
        return localStorage.getItem('easyintern_token')
            || localStorage.getItem('ag_token');
    }

    window.mcFotoEmpresaV47 = (idChat, credencial) => {
        if (!credencial || credencial !== token() || credencial !== sessao) return null;
        const registro = fotos.get(Number(idChat));
        return registro?.blob && registro.expira > Date.now() ? registro.blob : null;
    };

    function aplicar(el, id) {
        if (!el) return;

        const url = fotos.get(id)?.url || '';

        if (el.dataset.mcParticipantPhoto === url)
            return;

        el.dataset.mcParticipantPhoto = url;

        if (url) {
            el.style.setProperty(
                '--mc-participant-photo',
                'url("' + url + '")'
            );

            el.classList.add('mc-participant-photo');
        } else {
            el.style.removeProperty(
                '--mc-participant-photo'
            );

            el.classList.remove(
                'mc-participant-photo'
            );
        }
    }

    function remover(id) {
        const item = fotos.get(id);

        if (!item) return;

        item.controller?.abort();

        if (item.url)
            URL.revokeObjectURL(item.url);

        fotos.delete(id);
    }

    function limpar() {
        for (const id of fotos.keys())
            remover(id);

        painel.querySelectorAll(
            '.mc-participant-photo'
        ).forEach(el => {
            el.classList.remove(
                'mc-participant-photo'
            );

            el.style.removeProperty(
                '--mc-participant-photo'
            );

            delete el.dataset.mcParticipantPhoto;
        });
    }

    async function carregar(id) {
        if (
            !sessao ||
            suspenso ||
            ativos >= 2
        ) return;

        const anterior = fotos.get(id);
        if (anterior?.controller || anterior?.expira > Date.now()) return;
        while (!anterior && fotos.size >= LIMITE) {
            const descartavel = [...fotos.entries()]
                .find(([, item]) => !item.controller);

            if (!descartavel) return;

            remover(descartavel[0]);
        }

        const credencial = sessao;
        const controller = new AbortController();

        const registro = {
            url: anterior?.url || null,
            blob: anterior?.blob || null,
            controller,
            expira: Date.now() + VALIDADE
        };

        fotos.set(id, registro);
        ativos++;

        const timeout = setTimeout(
            () => controller.abort(),
            10000
        );

        try {
            const resposta = await fetch(
                '/api/chat/conversas/' +
                id + '/foto-participante',
                {
                    cache: 'no-store',
                    signal: controller.signal,
                    headers: {
                        Authorization:
                            'Bearer ' + credencial
                    }
                }
            );

            if (!resposta.ok) {
                // Negative cache: missing photos do not need repeated polling.
                registro.expira = Date.now() + (resposta.status === 404 ? 600000 : 60000);
                return;
            }

            const blob = await resposta.blob();

            if (
                credencial !== token() ||
                fotos.get(id) !== registro ||
                !blob.type.startsWith('image/') ||
                !blob.size ||
                blob.size > 5242880
            ) return;

            const url = URL.createObjectURL(blob);
            const foto = new Image(); foto.src = url;
            try { await foto.decode(); } catch (_) { URL.revokeObjectURL(url); return; }
            if (credencial !== token() || fotos.get(id) !== registro) { URL.revokeObjectURL(url); return; }
            const antiga = registro.url;
            registro.blob = blob;
            registro.url = url;
            if (antiga) URL.revokeObjectURL(antiga);

        } catch (_) {
            // Keep initials as fallback.
        } finally {
            clearTimeout(timeout);

            if (registro.url && registro.url === anterior?.url) {
                URL.revokeObjectURL(registro.url); registro.url = null; registro.blob = null;
            }
            registro.controller = null;
            ativos--;

            agendar();
        }
    }

    function atualizar() {
        if (sessao !== token()) {
            limpar();
            sessao = token();
        }

        if (
            suspenso ||
            !sessao ||
            document.visibilityState !== 'visible' ||
            !secao.classList.contains('active') ||
            painel.hidden ||
            !painel.getClientRects().length
        ) return;

        for (const [id, item] of fotos) {
            if (
                !item.controller &&
                Date.now() >= item.expira + 10000
            ) {
                remover(id);
            }
        }

        const contatos = [...painel.querySelectorAll(
            '.ei-chat-conversa[data-mc-chat-id]'
        )];

        const selecionada = contatos.find(el =>
            el.getAttribute('aria-pressed') === 'true'
        );

        const idSelecionado = Number(
            selecionada?.dataset.mcChatId || 0
        );

        const form = painel.querySelector('#chat-form');

        const conversaAtiva = Boolean(
            selecionada &&
            form &&
            !form.hidden &&
            Number(form.dataset.mcConversationId) ===
                idSelecionado
        );

        const idAtivo = conversaAtiva
            ? idSelecionado : 0;

        aplicar(
            painel.querySelector(
                '.ei-chat-header > div:first-child'
            ),
            idAtivo
        );

        aplicar(
            painel.querySelector('.mc-profile-avatar'),
            idAtivo
        );

        painel.querySelectorAll(
            '.ei-chat-mensagem:not(.minha)'
        ).forEach(el => aplicar(el, idAtivo));

        if (idAtivo)
            carregar(idAtivo);

        const limiteLista = painel.querySelector(
            '#chat-conversas'
        )?.getBoundingClientRect();

        let quantidadeVisivel = 0;

        for (const contato of contatos) {
            const id = Number(contato.dataset.mcChatId);

            if (!Number.isSafeInteger(id) || id <= 0)
                continue;

            aplicar(contato, id);

            const rect = contato.getBoundingClientRect();

            const visivel = rect.height > 0 &&
                rect.bottom > Math.max(
                    0, limiteLista?.top || 0
                ) &&
                rect.top < Math.min(
                    window.innerHeight,
                    limiteLista?.bottom ||
                        window.innerHeight
                );

            if (visivel && quantidadeVisivel < 20) {
                quantidadeVisivel++;
                carregar(id);
            }
        }
    }

    window.EasyInternFotoEmpresaV54 = () => {
        if (sessao !== token()) { limpar(); sessao = token(); }
        const form = painel.querySelector('#chat-form');
        const selecionada = painel.querySelector('.ei-chat-conversa[aria-pressed="true"]');
        const id = Number(form?.dataset.mcConversationId || 0);
        const registro = fotos.get(id);
        const seguro = Boolean(sessao && !suspenso && id > 0 &&
            Number(selecionada?.dataset.mcChatId) === id && registro?.url && registro.expira > Date.now());
        aplicar(painel.querySelector('.ei-chat-header > div:first-child'), seguro ? id : 0);
        aplicar(painel.querySelector('.mc-profile-avatar'), seguro ? id : 0);
        painel.querySelectorAll('.ei-chat-mensagem:not(.minha)').forEach(el => aplicar(el, seguro ? id : 0));
    };
    function agendar() {
        if (agendado || suspenso) return;

        agendado = true;

        requestAnimationFrame(() => {
            agendado = false;
            atualizar();
        });
    }

    new MutationObserver(agendar).observe(painel, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: [
            'aria-pressed',
            'hidden',
            'data-mc-conversation-id'
        ]
    });

    painel.addEventListener(
        'scroll', agendar,
        {capture: true, passive: true}
    );

    document.addEventListener(
        'visibilitychange', agendar
    );

    window.addEventListener('resize', agendar);
    window.addEventListener('storage', agendar);

    let timer = setInterval(agendar, 30000);

    window.addEventListener('pagehide', () => {
        suspenso = true;
        clearInterval(timer);
        limpar();
    });

    window.addEventListener('pageshow', evento => {
        if (evento.persisted) {
            suspenso = false;
            clearInterval(timer);
            timer = setInterval(agendar, 30000);
            agendar();
        }
    });

    agendar();
})();


/* V37.3 - Presence integrated into list API */

/* V34.2 - COMPANY IDENTITY */

(() => {
    if (!location.pathname.startsWith('/dashboard/candidato'))
        return;

    const painel = document.querySelector(
        '#section-chat .ei-chat-layout'
    );

    if (!painel) return;

    function atualizar() {
        const avatar = painel.querySelector(
            '.mc-profile-avatar.mc-participant-photo'
        );

        const foto = avatar?.style.getPropertyValue(
            '--mc-participant-photo'
        ) || '';

        painel.querySelectorAll(
            '.mc-vacancy-icon, .mc-related-icon'
        ).forEach(el => {
            if (foto) {
                if (
                    el.style.getPropertyValue(
                        '--mc-participant-photo'
                    ) !== foto
                ) {
                    el.style.setProperty(
                        '--mc-participant-photo', foto
                    );
                }

                el.classList.add('mc-company-identity');
            } else {
                el.classList.remove('mc-company-identity');

                el.style.removeProperty(
                    '--mc-participant-photo'
                );
            }
        });
    }

    let agendado = false;

    function agendar() {
        if (agendado) return;
        agendado = true;

        requestAnimationFrame(() => {
            agendado = false;
            atualizar();
        });
    }

    new MutationObserver(agendar).observe(painel, {
        subtree: true,
        childList: true,
        attributes: true,
        attributeFilter: [
            'class', 'hidden', 'data-mc-participant-photo'
        ]
    });

    agendar();
})();


/* V37.2 - SHARED CONTENT */

(() => {
    const secao = document.getElementById('section-chat');
    if (!secao) return;

    function atualizar() {
        secao.querySelectorAll('.mc-details').forEach(painel => {
            const arquivos = painel.querySelector('.mc-shared-files');
            const links = painel.querySelector('.mc-shared-links');

            if (!arquivos || !links) return;

            let grupo = painel.querySelector('.mc-shared-content');

            if (!grupo) {
                grupo = document.createElement('details');
                grupo.className = 'mc-shared-content';
                grupo.open = true;

                const titulo = document.createElement('summary');
                titulo.textContent = 'Arquivos e links compartilhados';

                grupo.append(titulo);
                arquivos.before(grupo);
            }

            if (arquivos.parentElement !== grupo)
                grupo.append(arquivos);

            if (links.parentElement !== grupo)
                grupo.append(links);
        });
    }

    let agendado = false;

    function agendar() {
        if (agendado) return;
        agendado = true;

        requestAnimationFrame(() => {
            agendado = false;
            atualizar();
        });
    }

    new MutationObserver(agendar).observe(secao, {
        childList: true,
        subtree: true
    });

    agendar();
})();

// V47: keep the active mobile conversation inside the keyboard-reduced viewport.
(() => {
    const secao = document.getElementById('section-chat');
    const vv = window.visualViewport;
    if (!secao || !vv) return;
    let frame = 0;
    let ativo = null;
    function ajustar() {
        frame = 0;
        const campo = document.activeElement;
        const painel = campo?.closest?.('.ei-chat-principal, .em-conversation');
        const teclado = innerHeight - vv.height > 100;
        const correto = matchMedia('(max-width: 760px)').matches && secao.classList.contains('active') && teclado && campo?.matches?.('#chat-conteudo, .em-composer input, .em-composer textarea') && painel;
        if (ativo && ativo !== (correto ? painel : null)) {
            ativo.classList.remove('mc-keyboard-v47');
            ativo.style.removeProperty('--mc-vv-top');
            ativo.style.removeProperty('--mc-vv-height');
            ativo = null;
        }
        if (!correto) return;
        ativo = painel;
        painel.style.setProperty('--mc-vv-top', Math.round(vv.offsetTop) + 'px');
        painel.style.setProperty('--mc-vv-height', Math.floor(vv.height) + 'px');
        painel.classList.add('mc-keyboard-v47');
    }
    function agendar() { if (!frame) frame = requestAnimationFrame(ajustar); }
    vv.addEventListener('resize', agendar); vv.addEventListener('scroll', agendar);
    window.addEventListener('resize', agendar);
    document.addEventListener('focusin', agendar); document.addEventListener('focusout', agendar);
    document.addEventListener('visibilitychange', agendar);
})();

// V54.02: finish cached presentation in the same task as the timeline.
window.EasyInternFinalizarVisualV54 = modalidade => {
    window.EasyInternLinksV54?.(modalidade);
    if (modalidade === 'social') window.EasyInternFotoSocialV54?.();
    else if (modalidade === 'empresa') window.EasyInternFotoEmpresaV54?.();
};
