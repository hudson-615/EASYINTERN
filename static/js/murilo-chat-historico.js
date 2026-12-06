
/* V44.05B - CALL HISTORY */

(() => {
    'use strict';

    const secao = document.getElementById('section-chat');
    if (!secao) return;

    const estados = new Map();
    const INTERVALO_HISTORICO = 20000;
    const LIMITE_ESTADOS = 20;

    const token = () =>
        localStorage.getItem('easyintern_token') ||
        localStorage.getItem('ag_token');

    let sessao = token();

    function criar(tag, classe, texto) {
        const el = document.createElement(tag);
        if (classe) el.className = classe;
        if (texto !== undefined) el.textContent = texto;
        return el;
    }

    function dataUtcV47(valor) {
        if (typeof valor !== "string") return new Date(NaN);
        const texto = valor.trim().replace(" ", "T");
        // MySQL returns UTC wall-clock values without an offset in production.
        const semFuso = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?$/.test(texto);
        return new Date(semFuso ? texto + "Z" : texto);
    }

    function data(valor) { return dataUtcV47(valor); }

    function duracao(segundos) {
        const total = Math.max(0, Number(segundos) || 0);
        const h = Math.floor(total / 3600);
        const m = Math.floor(total % 3600 / 60);
        const s = Math.floor(total % 60);

        return (h ? h + ':' : '') +
            String(m).padStart(2, '0') + ':' +
            String(s).padStart(2, '0');
    }

    function criarRegistro(chamada, contexto) {
        const item = criar(
            'div',
            'mc-call-history' +
            (chamada.minha ? ' minha' : '')
        );

        item.dataset.mcCallId = chamada.id_chamada;
        item.dataset.mcStatus = chamada.status;
        item.dataset.mcTimestamp = chamada.criada_em;

        const video = chamada.tipo === 'video';
        const perdida = chamada.status === 'expirada';

        const rotulos = {
            expirada: chamada.minha
                ? 'Nao atendida' : 'Perdida',
            recusada: 'Recusada',
            cancelada: 'Cancelada',
            encerrada: 'Finalizada'
        };

        const botao = criar(
            'button', 'mc-call-history-button'
        );

        botao.type = 'button';

        const icone = criar(
            'i',
            'bi ' + (
                video ? (['recusada', 'expirada', 'cancelada'].includes(chamada.status) ? 'bi-camera-video-off' : 'bi-camera-video') :
                (perdida || chamada.status === 'recusada') ? 'bi-telephone-x' :
                chamada.minha ? 'bi-telephone-outbound' : 'bi-telephone-inbound'
            )
        );

        icone.setAttribute('aria-hidden', 'true');

        if (perdida)
            icone.classList.add('mc-call-missed');

        const detalhes = criar(
            'span', 'mc-call-history-details'
        );

        detalhes.append(
            criar('strong', '',
                video ? 'Videochamada' : 'Chamada de voz'),
            criar('small', '',
                (chamada.minha ? 'Realizada' : 'Recebida') +
                ' - ' + (rotulos[chamada.status] || ''))
        );

        if (chamada.duracao_segundos !== null) {
            detalhes.append(
                criar('small', '',
                    duracao(chamada.duracao_segundos))
            );
        }

        const horario = data(chamada.criada_em);

        botao.append(
            icone,
            detalhes,
            criar('i', 'bi bi-arrow-up-right')
        );

        botao.title = 'Retornar chamada';
        botao.setAttribute('aria-label',
            'Retornar ' +
            (video ? 'videochamada' : 'chamada de voz')
        );

        botao.onclick = async () => {
            if (!contextoValido(contexto)) return;

            const campo = contexto.form.querySelector(
                'textarea, input:not([type="file"])'
            );

            if (!campo || campo.disabled) return;

            const motor = window.EasyInternChamadas;
            const ui = window.EasyInternInterfaceChamadas;

            if (!ui || !motor || motor.chamada ||
                motor.preparando) return;

            botao.disabled = true;

            try {
                await ui.iniciar(
                    contexto.modalidade,
                    contexto.id,
                    chamada.tipo,
                    contexto.nome
                );
            } finally {
                botao.disabled = false;
            }
        };

        item.append(botao);

        if (!Number.isNaN(horario.getTime())) {
            item.append(criar(
                'time', '',
                horario.toLocaleTimeString('pt-BR', {
                    hour: '2-digit',
                    minute: '2-digit'
                })
            ));
        }

        return item;
    }

    function contextoValido(ctx) {
        return token() === ctx.credencial &&
            ctx.form.isConnected &&
            ctx.host.isConnected &&
            Number(ctx.form.dataset.mcConversationId) === ctx.id;
    }

    function contexto(modalidade) {
        const social = modalidade === 'social';

        const painel = social
            ? document.getElementById('em-network-panel')
            : secao;

        if (!painel) return null;

        const form = painel.querySelector(
            social ? '.em-composer' : '#chat-form'
        );

        const host = painel.querySelector(
            social ? '.sc-messages' : '#chat-mensagens'
        );

        const header = painel.querySelector(
            social ? '.sc-header' : '#chat-nome'
        );

        const id = Number(form?.dataset.mcConversationId);

        if (!form || !host || !token() ||
            !Number.isSafeInteger(id) || id <= 0)
            return null;

        return {
            modalidade, id, form, host,
            credencial: token(),
            nome: header?.textContent?.trim() ||
                'Participante'
        };
    }

    function renderizar(ctx, estado) {
        if (!contextoValido(ctx)) return;

        const host = ctx.host;
        const pertoFim = host.scrollHeight -
            host.scrollTop - host.clientHeight < 100;

        const mensagens = [...host.children].filter(
            el => el.matches(
                '.ei-chat-mensagem[data-mc-message-id], ' +
                '.sc-message[data-id]'
            )
        );

        const atuais = [...host.querySelectorAll(
            ':scope > .mc-call-history'
        )];

        const chamadas = [...estado.items.values()];

        const assinatura = JSON.stringify([
            mensagens.map(el => [
                el.dataset.mcMessageId || el.dataset.id,
                el.dataset.mcTimestamp
            ]),
            chamadas
        ]);

        if (estado.assinatura === assinatura &&
            atuais.length === chamadas.length &&
            atuais.every(el =>
                el.dataset.mcContext === estado.chave
            )) return;

        if (!chamadas.length && !atuais.length) return;

        atuais.forEach(el => el.remove());

        if (!chamadas.length) return;

        for (const no of [...host.childNodes]) {
            if (no.nodeType === 3 &&
                no.textContent.trim() ===
                'Nenhuma mensagem nesta conversa.') {
                no.remove();
            }
        }

        host.querySelectorAll(':scope > .mc-date')
            .forEach(el => el.remove());

        const registros = chamadas.map(chamada => {
            const el = criarRegistro(chamada, ctx);
            el.dataset.mcContext = estado.chave;
            return el;
        });

        const todos = [...mensagens, ...registros];

        todos.sort((a, b) =>
            (data(a.dataset.mcTimestamp).getTime() || 0) -
            (data(b.dataset.mcTimestamp).getTime() || 0)
        );

        let ultimoDia = '';
        const hoje = new Date().toLocaleDateString('pt-BR');
        const ontem = new Date();
        ontem.setDate(ontem.getDate() - 1);

        for (const el of todos) {
            const d = data(el.dataset.mcTimestamp);

            if (!Number.isNaN(d.getTime())) {
                const dia = d.toLocaleDateString('pt-BR');

                if (dia !== ultimoDia) {
                    ultimoDia = dia;

                    const sep = criar('div', 'mc-date');

                    sep.append(criar(
                        'span', '',
                        dia === hoje ? 'Hoje' :
                        dia === ontem.toLocaleDateString('pt-BR')
                            ? 'Ontem' : dia
                    ));

                    host.append(sep);
                }
            }

            host.append(el);
        }

        estado.assinatura = assinatura;

        if (pertoFim)
            host.scrollTop = host.scrollHeight;
    }

    async function carregar(ctx, estado, antigo = false) {
        if (estado.carregando || Date.now() < (estado.repetirApos || 0)) return;

        estado.carregando = true;

        try {
            const rota =
                '/api/chat/chamadas/conversas/' +
                ctx.modalidade + '/' + ctx.id +
                '/historico?limite=100' +
                (antigo && estado.proximo
                    ? '&antes_de=' + estado.proximo : '');

            const resposta = await fetch(rota, {
                cache: 'no-store',
                headers: {
                    Authorization: 'Bearer ' + ctx.credencial
                }
            });

            if (!resposta.ok) {
                estado.repetirApos = Date.now() + ([401, 403, 404, 409].includes(resposta.status) ? 60000 : 20000);
                if ([401, 403, 404, 409].includes(resposta.status)) {
                    estado.items.clear();
                    estado.proximo = null;
                    estado.inicializado = false;
                    estado.assinatura = '';

                    if (contextoValido(ctx))
                        ctx.host.querySelectorAll(
                            '.mc-call-history'
                        ).forEach(el => el.remove());
                }

                return;
            }

            const dados = await resposta.json();

            if (!contextoValido(ctx)) return;

            estado.repetirApos = 0;
            for (const item of dados.items || [])
                estado.items.set(item.id_chamada, item);

            if (antigo || !estado.inicializado) {
                estado.proximo = dados.proximo_antes_de;
                estado.inicializado = true;
            }

            renderizar(ctx, estado);

        } catch (_) {
            // Uma falha no historico nao interrompe o chat.
        } finally {
            estado.carregando = false;
        }
    }

    function atualizar() {
        if (sessao !== token()) {
            estados.clear();
            document.querySelectorAll('.mc-call-history')
                .forEach(el => el.remove());
            sessao = token();
        }

        if (!sessao || document.hidden ||
            !secao.classList.contains('active')) return;

        for (const modalidade of ['empresa', 'social']) {
            const ctx = contexto(modalidade);

            if (!ctx || !ctx.host.getClientRects().length)
                continue;

            const chave = modalidade + ':' + ctx.id;

            if (!estados.has(chave)) {
                if (estados.size >= LIMITE_ESTADOS) {
                    const descartavel = [...estados].find(([, e]) => !e.carregando);
                    if (descartavel) estados.delete(descartavel[0]);
                    else continue;
                }
                estados.set(chave, {
                    chave,
                    items: new Map(),
                    carregando: false,
                    assinatura: '',
                    ultimaConsulta: 0,
                    inicializado: false
                });
            }

            const estado = estados.get(chave);

            renderizar(ctx, estado);

            if (!estado.carregando && Date.now() >= (estado.repetirApos || 0) &&
                Date.now() - estado.ultimaConsulta >= INTERVALO_HISTORICO) {
                estado.ultimaConsulta = Date.now();
                carregar(ctx, estado);
            }

            if (estado.proximo &&
                ctx.host.scrollTop < 30 &&
                ctx.host.scrollHeight > ctx.host.clientHeight)
                carregar(ctx, estado, true);
        }
    }

    setInterval(atualizar, 2000);
    window.addEventListener('focus', atualizar);
    document.addEventListener('visibilitychange', atualizar);
    const motor = window.EasyInternChamadas;
    motor?.addEventListener('limpeza', () => {
        for (const estado of estados.values()) estado.ultimaConsulta = 0;
        atualizar();
    });

})();
