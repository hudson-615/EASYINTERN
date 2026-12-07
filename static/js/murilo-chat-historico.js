
/* V44.05B - CALL HISTORY */

(() => {
    'use strict';

    const secao = document.getElementById('section-chat');
    if (!secao) return;

    const estados = new Map();
    const aberturasV54 = new WeakMap();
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
        item.dataset.mcTimestamp = chamada.encerrada_em || chamada.criada_em;
        if (chamada.v52Pendente) item.setAttribute('aria-busy', 'true');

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
                ' - ' + (rotulos[chamada.status] || '') + (chamada.v52Pendente ? ' (confirmando)' : ''))
        );

        if (chamada.duracao_segundos != null) {
            detalhes.append(
                criar('small', '',
                    duracao(chamada.duracao_segundos))
            );
        }

        const horario = data(chamada.encerrada_em || chamada.criada_em);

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
            Number(ctx.form.dataset.mcConversationId) === ctx.id &&
            (ctx.modalidade !== 'empresa' || ctx.form.dataset.mcHistoricoIndisponivel !== 'true');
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

        if (!social && form.dataset.mcHistoricoIndisponivel === 'true') {
            estados.delete(modalidade + ':' + id);
            return null;
        }
        return {
            modalidade, id, form, host,
            credencial: token(),
            nome: header?.textContent?.trim() ||
                'Participante'
        };
    }

    // V51: one chronological renderer for text, attachments, calls and pending sends.
    const seletorMensagens = '.ei-chat-mensagem[data-mc-message-id], .sc-message[data-id]';
    const seletorEventos = seletorMensagens + ', .mc-call-history, [data-v47-pending]';
    function linhaTempo(host, mensagensNovas = null) {
        const filhos = [...host.children];
        const mensagens = mensagensNovas === null ? filhos.filter(el => el.matches(seletorMensagens)) : mensagensNovas;
        const eventos = [...new Set([...mensagens, ...filhos.filter(el => el.matches('.mc-call-history, [data-v47-pending]'))])];
        const tempo = el => data(el.dataset.mcTimestamp).getTime();
        eventos.sort((a,b) => (Number.isFinite(tempo(a)) ? tempo(a) : Infinity) - (Number.isFinite(tempo(b)) ? tempo(b) : Infinity));
        const datas = new Map();
        for (const el of filhos.filter(el => el.matches('.mc-date'))) {
            const dia = el.dataset.v51Dia || el.dataset.v47Dia || el.dataset.v48Dia;
            if (dia && !datas.has(dia)) datas.set(dia,el);
        }
        const hoje = new Date();
        const ontem = new Date(hoje); ontem.setDate(ontem.getDate()-1);
        const desejados = []; let ultimo = '';
        for (const el of eventos) {
            const d = data(el.dataset.mcTimestamp);
            if (Number.isFinite(d.getTime())) {
                const dia = d.toLocaleDateString('pt-BR');
                if (dia !== ultimo) {
                    ultimo = dia;
                    const sep = datas.get(dia) || criar('div','mc-date');
                    sep.dataset.v51Dia = dia;
                    const etiqueta = sep.firstElementChild || criar('span');
                    const rotulo = dia === hoje.toLocaleDateString('pt-BR') ? 'Hoje' : dia === ontem.toLocaleDateString('pt-BR') ? 'Ontem' : dia;
                    if (etiqueta.textContent !== rotulo) etiqueta.textContent = rotulo;
                    if (!etiqueta.parentNode) sep.append(etiqueta);
                    desejados.push(sep);
                }
            }
            desejados.push(el);
        }
        const manter = new Set(desejados);
        for (const no of [...host.childNodes]) {
            if (manter.has(no)) continue;
            if (no.nodeType === 1 && (no.matches(seletorEventos) || no.matches('.mc-date'))) no.remove();
            else if (eventos.length && (no.nodeType === 3 || no.matches?.('.ec-empty'))) no.remove();
        }
        let cursor = host.firstChild;
        for (const no of desejados) {
            if (no !== cursor) host.insertBefore(no,cursor);
            cursor = no.nextSibling;
        }
    }
    window.EasyInternLinhaTempoV51 = linhaTempo;

    const assinaturasChamadasV51 = new WeakMap();
    function renderizar(ctx, estado) {
        if (!contextoValido(ctx) || aberturasV54.has(ctx.host)) return;
        const host = ctx.host;
        const filhosAntesV51 = [...host.children];
        const pertoFim = host.scrollHeight - host.scrollTop - host.clientHeight < 100;
        const ancora = [...host.children].find(el => el.matches(seletorEventos) && el.getBoundingClientRect().bottom > host.getBoundingClientRect().top);
        const topo = ancora?.getBoundingClientRect().top;
        const atuais = new Map([...host.querySelectorAll(':scope > .mc-call-history')].map(el => [String(el.dataset.mcCallId),el]));
        const manter = new Set();
        for (const chamada of estado.items.values()) {
            const assinatura = JSON.stringify(chamada);
            let el = atuais.get(String(chamada.id_chamada));
            if (!el || el.dataset.mcContext !== estado.chave || assinaturasChamadasV51.get(el) !== assinatura) {
                const novo = criarRegistro(chamada, ctx);
                novo.dataset.mcContext = estado.chave;
                assinaturasChamadasV51.set(novo, assinatura);
                if (el) el.replaceWith(novo); else host.append(novo);
                el = novo;
            }
            manter.add(el);
        }
        for (const el of atuais.values()) if (!manter.has(el)) el.remove();
        linhaTempo(host);
        const filhosDepoisV51 = [...host.children];
        if (filhosAntesV51.length === filhosDepoisV51.length && filhosAntesV51.every((el,i) => el === filhosDepoisV51[i])) return;
        if (pertoFim) host.scrollTop = host.scrollHeight;
        else if (ancora?.isConnected && Number.isFinite(topo)) host.scrollTop += ancora.getBoundingClientRect().top - topo;
    }

    function carregar(ctx, estado, antigo = false) {
        if (estado.promessaV54) return estado.promessaV54;
        const p = consultarV54(ctx, estado, antigo);
        estado.promessaV54 = p;
        p.finally(() => { if (estado.promessaV54 === p) estado.promessaV54 = null; });
        return p;
    }
    async function consultarV54(ctx, estado, antigo = false) {
        if (!contextoValido(ctx) || estado.carregando || Date.now() < (estado.repetirApos || 0)) return;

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

            if (token() !== ctx.credencial || sessao !== ctx.credencial || estados.get(estado.chave) !== estado) return;
            if (ctx.modalidade === 'empresa' && Number(ctx.form.dataset.mcConversationId) === ctx.id && ctx.form.dataset.mcHistoricoIndisponivel === 'true') {
                estados.delete(estado.chave);
                return;
            }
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

            if (token() !== ctx.credencial || sessao !== ctx.credencial || estados.get(estado.chave) !== estado) return;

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

    function obterEstadoV54(modalidade) {
        if (sessao !== token()) { estados.clear(); sessao = token(); }
        const ctx = contexto(modalidade);
        if (!sessao || !ctx || !contextoValido(ctx)) return;
        const chave = modalidade + ':' + ctx.id;
        if (!estados.has(chave)) {
            if (estados.size >= LIMITE_ESTADOS) {
                const descartavel = [...estados].find(([,e]) => !e.carregando);
                if (!descartavel) return;
                estados.delete(descartavel[0]);
            }
            estados.set(chave,{chave,items:new Map(),carregando:false,ultimaConsulta:0,inicializado:false});
        }
        return {ctx, estado: estados.get(chave)};
    }
    function consultarSeNecessarioV54(ctx, estado) {
        if (estado.promessaV54) return estado.promessaV54;
        if (!estado.carregando && Date.now() >= (estado.repetirApos || 0) &&
            Date.now()-estado.ultimaConsulta >= INTERVALO_HISTORICO) {
            estado.ultimaConsulta = Date.now();
            return carregar(ctx, estado);
        }
        return Promise.resolve();
    }
    window.EasyInternHistoricoV53 = (modalidade, apenasConsulta = false) => {
        const registro = obterEstadoV54(modalidade);
        if (!registro) return;
        const {ctx, estado} = registro;
        if (!apenasConsulta) renderizar(ctx, estado);
        return consultarSeNecessarioV54(ctx, estado);
    };
    // The initial fetch runs concurrently with messages. Only the current opening
    // may commit its history; regular polling cannot paint a partial timeline.
    window.EasyInternPrepararHistoricoV54 = modalidade => {
        const registro = obterEstadoV54(modalidade);
        if (!registro) return null;
        const {ctx, estado} = registro;
        const ticket = {};
        aberturasV54.set(ctx.host, ticket);
        const consulta = consultarSeNecessarioV54(ctx, estado);
        return {
            pronta: estado.inicializado ? Promise.resolve() : consulta,
            cache: estado.inicializado,
            concluir() {
                if (aberturasV54.get(ctx.host) !== ticket) return;
                aberturasV54.delete(ctx.host);
                if (contextoValido(ctx) && estados.get(estado.chave) === estado) renderizar(ctx, estado);
            },
            cancelar() {
                if (aberturasV54.get(ctx.host) === ticket) aberturasV54.delete(ctx.host);
            }
        };
    };
    window.EasyInternAguardarV54 = async (...consultas) => {
        let timer;
        try {
            await Promise.race([
                Promise.allSettled(consultas.filter(Boolean)),
                new Promise(resolve => { timer = setTimeout(resolve, 750); })
            ]);
        } finally { clearTimeout(timer); }
    };
    window.addEventListener('pagehide', () => estados.clear());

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

            if (!ctx || aberturasV54.has(ctx.host) || !ctx.host.getClientRects().length)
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

    window.addEventListener('ei-atividade-chamada-v52', evento => {
        const {fase,chamada} = evento.detail || {};
        if (!token() || !chamada || !['empresa','social'].includes(chamada.modalidade)) return;
        if (sessao !== token()) { estados.clear(); sessao = token(); }
        const chave = chamada.modalidade + ':' + Number(chamada.id_chat);
        if (!estados.has(chave)) {
            if (estados.size >= LIMITE_ESTADOS) {
                const descartavel = [...estados].find(([,e]) => !e.carregando);
                if (!descartavel) return;
                estados.delete(descartavel[0]);
            }
            estados.set(chave,{chave,items:new Map(),carregando:false,ultimaConsulta:0,inicializado:false});
        }
        const estado = estados.get(chave), id = Number(chamada.id_chamada);
        const anterior = estado.items.get(id);
        if (fase === 'falhou') {
            if (anterior?.v52Pendente) estado.items.delete(id);
        } else if (!anterior || anterior.v52Pendente) {
            const inicio = data(chamada.atendida_em).getTime(), fim = data(chamada.encerrada_em).getTime();
            estado.items.set(id,{...chamada,id_chamada:id,duracao_segundos:Number.isFinite(inicio)&&Number.isFinite(fim)?Math.min(7200,Math.max(0,Math.floor((fim-inicio)/1000))):null});
        }
        const ctx = contexto(chamada.modalidade);
        if (ctx && ctx.id === Number(chamada.id_chat)) {
            renderizar(ctx,estado);
            if (fase !== 'pendente') { estado.ultimaConsulta=0; atualizar(); }
        }
    });
    setInterval(atualizar, 2000);
    window.addEventListener('focus', atualizar);
    document.addEventListener('visibilitychange', atualizar);
    const motor = window.EasyInternChamadas;
    motor?.addEventListener('limpeza', () => {
        for (const estado of estados.values()) estado.ultimaConsulta = 0;
        atualizar();
    });

})();
