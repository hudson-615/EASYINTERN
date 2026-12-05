/* EASYINTERN V25.5 - CALL INTERFACE */

(() => {
    'use strict';

    const motor = window.EasyInternChamadas;
    const secao = document.getElementById('section-chat');

    if (!motor || !secao) return;

    function criar(tag, classe, texto) {
        const el = document.createElement(tag);

        if (classe) el.className = classe;

        if (texto !== undefined)
            el.textContent = texto;

        return el;
    }

    const modal = criar('dialog', 'mc-call-modal');

    modal.setAttribute(
        'aria-labelledby',
        'mc-call-title'
    );

    const painel = criar('div', 'mc-call-panel');

    const titulo = criar(
        'h2',
        'mc-call-title',
        'Chamada EasyIntern'
    );

    titulo.id = 'mc-call-title';

    const status = criar(
        'p',
        'mc-call-status',
        'Preparando chamada...'
    );

    status.setAttribute('role', 'status');
    status.setAttribute('aria-live', 'polite');

    const avatar = criar('div', 'mc-call-avatar');

    avatar.append(
        criar('i', 'bi bi-person-fill')
    );

    const midia = criar('div', 'mc-call-media');

    const remoto = criar('video', 'mc-call-remote');
    remoto.autoplay = true;
    remoto.playsInline = true;

    const local = criar('video', 'mc-call-local');
    local.autoplay = true;
    local.playsInline = true;
    local.muted = true;

    const audio = criar('audio');
    audio.autoplay = true;

    midia.append(remoto, local);
    midia.hidden = true;

    const duracao = criar(
        'div',
        'mc-call-duration',
        '00:00'
    );

    const erro = criar('p', 'mc-call-error');

    erro.setAttribute('role', 'alert');
    erro.hidden = true;

    const controles = criar('div', 'mc-call-controls');

    function botao(icone, rotulo, classe = '') {
        const elemento = criar(
            'button',
            'mc-call-button ' + classe
        );

        elemento.type = 'button';
        elemento.title = rotulo;

        elemento.setAttribute(
            'aria-label', rotulo
        );

        elemento.append(
            criar('i', 'bi ' + icone)
        );

        return elemento;
    }

    const aceitar = botao(
        'bi-telephone-fill',
        'Aceitar chamada',
        'mc-call-accept'
    );

    const encerrar = botao(
        'bi-telephone-x-fill',
        'Encerrar chamada',
        'mc-call-end'
    );

    const microfone = botao(
        'bi-mic-fill',
        'Silenciar microfone'
    );

    const camera = botao(
        'bi-camera-video-fill',
        'Desativar camera'
    );

    const reproduzir = criar(
        'button',
        'mc-call-play',
        'Ativar audio da chamada'
    );

    reproduzir.type = 'button';
    reproduzir.hidden = true;

    controles.append(
        aceitar,
        microfone,
        camera,
        encerrar
    );

    painel.append(
        titulo,
        status,
        avatar,
        midia,
        audio,
        duracao,
        erro,
        reproduzir,
        controles
    );

    modal.append(painel);
    document.body.append(modal);

    let microfoneAtivo = true;
    let cameraAtiva = true;
    let ocupado = false;
    let nomeParticipante = '';

    function mostrarErro(mensagem) {
        erro.textContent = mensagem;
        erro.hidden = false;
    }

    function abrir() {
        if (!modal.open)
            modal.showModal();
    }

    function limpar() {
        remoto.pause();
        local.pause();
        audio.pause();

        remoto.srcObject = null;
        local.srcObject = null;
        audio.srcObject = null;

        microfoneAtivo = true;
        cameraAtiva = true;

        microfone.querySelector('i').className =
            'bi bi-mic-fill';

        camera.querySelector('i').className =
            'bi bi-camera-video-fill';

        microfone.setAttribute(
            'aria-pressed', 'false'
        );

        camera.setAttribute(
            'aria-pressed', 'false'
        );

        duracao.textContent = '00:00';
        nomeParticipante = '';

        midia.hidden = true;
        avatar.hidden = false;
        reproduzir.hidden = true;

        if (modal.open) modal.close();
    }

    function atualizar(chamada) {
        if (!chamada) return;

        if (!['chamando', 'aceita'].includes(
            chamada.status
        )) return;

        abrir();

        const video = chamada.tipo === 'video';

        titulo.textContent =
            chamada.participante_nome ||
            nomeParticipante ||
            (video
                ? 'Videochamada EasyIntern'
                : 'Chamada de voz EasyIntern');

        const recebida =
            !chamada.minha &&
            chamada.status === 'chamando';

        aceitar.hidden = !recebida;

        microfone.hidden =
            chamada.status !== 'aceita';

        camera.hidden =
            !video ||
            chamada.status !== 'aceita';

        duracao.hidden =
            chamada.status !== 'aceita';

        midia.hidden =
            !video ||
            chamada.status !== 'aceita';

        avatar.hidden = !midia.hidden;

        aceitar.disabled = ocupado;

        encerrar.disabled = false;

        if (recebida) {
            status.textContent =
                video
                    ? 'Videochamada recebida'
                    : 'Chamada de voz recebida';

            encerrar.title = 'Recusar chamada';

        } else if (
            chamada.status === 'chamando'
        ) {
            status.textContent = 'Chamando...';

            encerrar.title = 'Cancelar chamada';

        } else {
            status.textContent =
                motor.pc?.connectionState === 'connected'
                    ? 'Chamada conectada'
                    : 'Conectando...';

            encerrar.title = 'Encerrar chamada';
        }

        encerrar.setAttribute(
            'aria-label',
            encerrar.title
        );
    }

    async function executar(acao) {
        if (ocupado) return;

        ocupado = true;
        erro.hidden = true;

        try {
            await acao();

        } catch (e) {
            mostrarErro(
                e.message ||
                'Nao foi possivel concluir a operacao.'
            );

        } finally {
            ocupado = false;

            if (motor.chamada)
                atualizar(motor.chamada);
        }
    }

    aceitar.onclick = () => executar(
        () => motor.aceitar()
    );

    encerrar.onclick = async () => {
        try {
            await motor.encerrar();
        } catch (e) {
            mostrarErro(e.message);
        }
    };

    microfone.onclick = () => {
        microfoneAtivo = !microfoneAtivo;

        motor.microfone(microfoneAtivo);

        microfone.querySelector('i').className =
            microfoneAtivo
                ? 'bi bi-mic-fill'
                : 'bi bi-mic-mute-fill';

        microfone.setAttribute(
            'aria-pressed',
            String(!microfoneAtivo)
        );

        microfone.setAttribute(
            'aria-label',
            microfoneAtivo
                ? 'Silenciar microfone'
                : 'Ativar microfone'
        );
    };

    camera.onclick = () => {
        cameraAtiva = !cameraAtiva;

        motor.camera(cameraAtiva);

        camera.querySelector('i').className =
            cameraAtiva
                ? 'bi bi-camera-video-fill'
                : 'bi bi-camera-video-off-fill';

        camera.setAttribute(
            'aria-pressed',
            String(!cameraAtiva)
        );

        camera.setAttribute(
            'aria-label',
            cameraAtiva
                ? 'Desativar camera'
                : 'Ativar camera'
        );
    };

    reproduzir.onclick = async () => {
        try {
            const elemento =
                motor.chamada?.tipo === 'video'
                    ? remoto
                    : audio;

            await elemento.play();

            reproduzir.hidden = true;

        } catch (e) {
            mostrarErro(
                'Nao foi possivel reproduzir o audio.'
            );
        }
    };

    modal.addEventListener('cancel', evento => {
        evento.preventDefault();
    });

    motor.addEventListener(
        'estado',
        evento => atualizar(evento.detail)
    );

    motor.addEventListener(
        'local',
        evento => {
            local.srcObject = evento.detail.stream;
            local.play().catch(() => {});
        }
    );

    motor.addEventListener(
        'remoto',
        evento => {
            const elemento =
                motor.chamada?.tipo === 'video'
                    ? remoto
                    : audio;

            elemento.srcObject = evento.detail.stream;

            elemento.play().catch(() => {
                reproduzir.hidden = false;
            });
        }
    );

    motor.addEventListener(
        'conexao',
        evento => {
            const estado = evento.detail.estado;

            if (estado === 'connected')
                status.textContent =
                    'Chamada conectada';

            if (estado === 'disconnected')
                status.textContent =
                    'Conexao interrompida';
        }
    );

    motor.addEventListener(
        'erro',
        evento => mostrarErro(
            evento.detail.mensagem
        )
    );

    motor.addEventListener(
        'limpeza',
        limpar
    );

    setInterval(() => {
        if (!modal.open) return;

        const segundos = motor.duracao();

        const minutos =
            Math.floor(segundos / 60);

        duracao.textContent =
            String(minutos).padStart(2, '0') +
            ':' +
            String(segundos % 60).padStart(2, '0');
    }, 1000);

    window.EasyInternInterfaceChamadas = {
        async iniciar(modalidade, idChat, tipo, nome) {
            if (ocupado || motor.chamada) return;

            nomeParticipante = nome || '';

            erro.hidden = true;

            try {
                await executar(async () => {
                    await motor.iniciar(
                        modalidade,
                        idChat,
                        tipo
                    );
                });

                if (!motor.chamada && !erro.hidden) {
                    titulo.textContent = 'Chamada';
                    status.textContent =
                        'Nao foi possivel iniciar';

                    aceitar.hidden = true;
                    microfone.hidden = true;
                    camera.hidden = true;
                    duracao.hidden = true;

                    abrir();
                }

            } catch (e) {
                mostrarErro(e.message);
                abrir();
            }
        }
    };

    // Activation will be controlled by the final integration.
})();


/* EASYINTERN V25.6 - CALL CONTROLS */

(() => {
    const secao = document.getElementById('section-chat');
    const motor = window.EasyInternChamadas;
    const interfaceChamadas =
        window.EasyInternInterfaceChamadas;

    if (!secao || !motor || !interfaceChamadas)
        return;

    function token() {
        return localStorage.getItem('easyintern_token')
            || localStorage.getItem('ag_token');
    }

    function criarBotao(tipo, painel, social) {
        const botao = document.createElement('button');

        botao.type = 'button';
        botao.className = 'mc-call-trigger';

        botao.dataset.mcCallType = tipo;

        const rotulo = tipo === 'video'
            ? 'Iniciar videochamada'
            : 'Iniciar chamada de voz';

        botao.title = rotulo;
        botao.setAttribute('aria-label', rotulo);

        const icone = document.createElement('i');

        icone.className = tipo === 'video'
            ? 'bi bi-camera-video'
            : 'bi bi-telephone';

        botao.append(icone);

        botao.onclick = async evento => {
            evento.preventDefault();
            evento.stopPropagation();

            const form = painel.querySelector(
                social ? '.em-composer' : '#chat-form'
            );

            const id = Number(
                form?.dataset.mcConversationId
            );

            if (
                !form ||
                form.hidden ||
                !Number.isSafeInteger(id) ||
                id <= 0 ||
                !token() ||
                motor.chamada ||
                motor.preparando
            ) return;

            const campo = form.querySelector(
                'textarea, input:not([type="file"])'
            );

            if (!campo || campo.disabled)
                return;

            const header = painel.querySelector(
                social ? '.sc-header' : '#chat-nome'
            );

            const nome = header?.textContent?.trim()
                || 'Participante';

            botao.disabled = true;

            try {
                await interfaceChamadas.iniciar(
                    social ? 'social' : 'empresa',
                    id,
                    tipo,
                    nome
                );

            } finally {
                agendar();
            }
        };

        return botao;
    }

    function preparar(painel, social) {
        if (!painel) return;

        const form = painel.querySelector(
            social ? '.em-composer' : '#chat-form'
        );

        if (!form) return;

        const header = painel.querySelector(
            social ? '.sc-header' : '#chat-nome'
        );

        if (!header) return;

        const alvo = social
            ? header.parentElement
            : header.closest('.ei-chat-header')
                ?.querySelector('.ei-chat-acoes');

        if (!alvo) return;

        let controles = alvo.querySelector(
            ':scope > .mc-call-triggers'
        );

        if (!controles) {
            controles = document.createElement('div');

            controles.className = 'mc-call-triggers';

            controles.append(
                criarBotao('voz', painel, social),
                criarBotao('video', painel, social)
            );

            const bloquear = social
                ? null
                : alvo.querySelector('#chat-bloquear');

            if (bloquear) {
                alvo.insertBefore(controles, bloquear);
            } else {
                alvo.append(controles);
            }
        }

        const id = Number(
            form.dataset.mcConversationId
        );

        const campo = form.querySelector(
            'textarea, input:not([type="file"])'
        );

        const disponivel = Boolean(
            token() &&
            Number.isSafeInteger(id) &&
            id > 0 &&
            !form.hidden &&
            campo &&
            !campo.disabled &&
            !painel.hidden
        );

        if (controles.hidden === disponivel)
            controles.hidden = !disponivel;

        const bloqueado = Boolean(
            !motor.timer ||
            motor.chamada ||
            motor.preparando
        );

        controles.querySelectorAll('button')
            .forEach(botao => {
                if (botao.disabled !== bloqueado)
                    botao.disabled = bloqueado;
            });
    }

    let agendado = false;

    function atualizar() {
        preparar(
            secao.querySelector('.ei-chat-layout'),
            false
        );

        preparar(
            secao.querySelector('#em-network-panel'),
            true
        );
    }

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
        subtree: true,
        attributes: true,
        attributeFilter: [
            'hidden',
            'disabled',
            'data-mc-conversation-id'
        ]
    });

    motor.addEventListener('estado', agendar);
    motor.addEventListener('ativacao', agendar);
    motor.addEventListener('limpeza', agendar);

    window.addEventListener('storage', agendar);

    agendar();

    // Polling intentionally disabled until hardening.
})();

/* V25.11 - EXCLUSIVE LOCAL ACTIVATION */

(() => {
    const motor = window.EasyInternChamadas;

    if (!motor) return;

    // V27.3 - SERVER CONTROLLED ACTIVATION

    if (!window.isSecureContext) return;

    const ambienteLocal = [
        'localhost',
        '127.0.0.1',
        '[::1]'
    ].includes(window.location.hostname);

    if (
        ambienteLocal &&
        sessionStorage.getItem(
            'easyintern_chamadas_experimentais'
        ) !== '1'
    ) return;

    let liberarBloqueio = null;
    let solicitando = false;
    let geracao = 0;

    function desativar() {
        geracao++;

        motor.desativar();

        if (liberarBloqueio) {
            liberarBloqueio();
            liberarBloqueio = null;
        }
    }

    async function ativar() {
        if (
            solicitando ||
            liberarBloqueio ||
            motor.timer
        ) return;

        if (!navigator.locks?.request) {
            console.warn(
                'Chamadas experimentais: Web Locks indisponivel.'
            );

            return;
        }

        const atual = geracao;

        solicitando = true;

        try {
            await navigator.locks.request(
                'easyintern-chat-call-engine',
                {
                    mode: 'exclusive',
                    ifAvailable: true
                },
                async lock => {
                    if (!lock || atual !== geracao)
                        return;

                    try {
                        const config = await motor.api(
                            '/configuracao'
                        );

                        if (
                            atual !== geracao ||
                            !Array.isArray(config.iceServers)
                        ) return;

                        await new Promise(resolve => {
                            liberarBloqueio = resolve;
                            motor.ativar();
                        });

                    } catch (erro) {
                        if (erro.status !== 503 &&
                            erro.status !== 401 &&
                            erro.status !== 403) {
                            console.warn(
                                'Chamadas indisponiveis.'
                            );
                        }
                    }
                }
            );
        } catch (erro) {
            motor.desativar();

            console.warn(
                'Falha na ativacao de chamadas.',
                erro
            );

        } finally {
            solicitando = false;
            liberarBloqueio = null;
        }
    }

    window.addEventListener(
        'pagehide',
        desativar
    );

    window.addEventListener(
        'pageshow',
        evento => {
            if (evento.persisted)
                ativar();
        }
    );

    window.addEventListener('storage', evento => {
        if (
            [
                'easyintern_token',
                'ag_token'
            ].includes(evento.key)
        ) {
            desativar();
        }
    });

    ativar();
})();
