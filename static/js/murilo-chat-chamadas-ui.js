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

    const iniciaisAvatar = criar(
        'span', 'mc-call-initials', '?'
    );

    avatar.append(iniciaisAvatar);

    const midia = criar('div', 'mc-call-media');

    const remoto = criar('video', 'mc-call-remote');
    remoto.autoplay = true;
    remoto.playsInline = true;
    remoto.muted = true;

    const local = criar('video', 'mc-call-local');
    local.autoplay = true;
    local.playsInline = true;
    local.muted = true;

    const audio = criar('audio');
    audio.autoplay = true;
    audio.muted = false;
    audio.volume = 1;
    audio.setAttribute('playsinline', '');

    // V44.01 - INDEPENDENT MEDIA PLAYBACK

    function vincularFaixas(elemento, faixas) {
        const anteriores =
            elemento.srcObject?.getTracks() || [];

        if (
            anteriores.length === faixas.length &&
            faixas.every(t => anteriores.includes(t))
        ) return;

        elemento.srcObject = faixas.length
            ? new MediaStream(faixas)
            : null;
    }

    function reproduzirAudio() {
        if (!audio.srcObject?.getAudioTracks().length)
            return;

        const fluxo = audio.srcObject;

        audio.play().then(() => {
            if (audio.srcObject === fluxo)
                reproduzir.hidden = true;
        }).catch(() => {
            if (audio.srcObject === fluxo)
                reproduzir.hidden = false;
        });
    }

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

    const alternarCamera = botao(
        'bi-arrow-repeat',
        'Alternar camera',
        'mc-call-switch-camera'
    );

    alternarCamera.hidden = true;

    // V44.11A - CAMERA AVAILABILITY

    let quantidadeCameras = null;
    let consultandoCameras = false;
    let ultimaConsultaCameras = 0;

    async function consultarCameras() {
        if (
            consultandoCameras ||
            !navigator.mediaDevices?.enumerateDevices ||
            Date.now() - ultimaConsultaCameras < 5000
        ) return;

        consultandoCameras = true;
        ultimaConsultaCameras = Date.now();

        const geracao = motor.geracao;

        try {
            const dispositivos = await navigator
                .mediaDevices.enumerateDevices();

            if (motor.geracao !== geracao) return;

            quantidadeCameras = dispositivos.filter(
                d => d.kind === 'videoinput'
            ).length;

            if (motor.chamada)
                atualizar(motor.chamada);

        } catch (_) {
            quantidadeCameras = null;

        } finally {
            consultandoCameras = false;
        }
    }

    navigator.mediaDevices?.addEventListener?.(
        'devicechange',
        () => {
            ultimaConsultaCameras = 0;
            consultarCameras();
        }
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
        alternarCamera,
        encerrar
    );

    // V28.6 - CALL WINDOW

    const barra = criar('div', 'mc-call-topbar');

    const tipoChamada = criar(
        'span', 'mc-call-kind', 'Chamada de voz'
    );

    const acoesJanela = criar(
        'div', 'mc-call-window-actions'
    );

    const minimizar = botao(
        'bi-dash-lg',
        'Minimizar chamada',
        'mc-call-minimize'
    );

    const expandir = botao(
        'bi-arrows-fullscreen',
        'Expandir chamada',
        'mc-call-expand'
    );

    acoesJanela.append(minimizar, expandir);
    barra.append(tipoChamada, acoesJanela);

    // V43.03 - GLOBAL CALL PREVIEW

    let chamadaApresentada = null;
    let previaAtiva = false;

    const previa = criar(
        'div', 'mc-global-call-preview'
    );

    previa.setAttribute('role', 'region');
    previa.hidden = true;

    previa.setAttribute(
        'aria-label',
        'Abrir chamada recebida'
    );

    const previaAvatar = criar(
        'span', 'mc-global-call-avatar'
    );

    const previaTexto = criar(
        'span', 'mc-global-call-text'
    );

    const previaTipo = criar(
        'small', '', 'Chamada recebida'
    );

    const previaNome = criar('strong');

    const previaInstrucao = criar(
        'small', '', 'Chamada recebida'
    );

    previaTexto.append(
        previaTipo,
        previaNome,
        previaInstrucao
    );

    // V44.10A - PREVIEW ACTIONS

    const previaAbrir = criar(
        'button', 'mc-preview-open'
    );

    previaAbrir.type = 'button';
    previaAbrir.setAttribute(
        'aria-label', 'Abrir chamada recebida'
    );

    previaAbrir.append(
        previaAvatar,
        previaTexto,
        criar('i', 'bi bi-telephone-inbound-fill')
    );

    const previaAcoes = criar(
        'div', 'mc-preview-actions'
    );

    function criarAcaoPrevia(icone, texto, classe) {
        const b = criar('button', classe);
        b.type = 'button';

        const i = criar('i', 'bi ' + icone);
        i.setAttribute('aria-hidden', 'true');

        b.append(i, criar('span', '', texto));
        return b;
    }

    const previaAtender = criarAcaoPrevia(
        'bi-telephone-fill',
        'Atender',
        'mc-preview-accept'
    );

    const previaRecusar = criarAcaoPrevia(
        'bi-telephone-x-fill',
        'Recusar',
        'mc-preview-decline'
    );

    // V44.10C - QUICK REPLIES

    const previaResponder = criarAcaoPrevia(
        'bi-chat-dots-fill',
        'Responder',
        'mc-preview-reply'
    );

    previaResponder.setAttribute(
        'aria-expanded', 'false'
    );

    const menuRespostas = criar(
        'div', 'mc-quick-replies'
    );

    menuRespostas.id = 'mc-quick-replies';
    menuRespostas.hidden = true;

    previaResponder.setAttribute(
        'aria-controls', menuRespostas.id
    );

    const tituloRespostas = criar(
        'strong', '', 'Responder com mensagem'
    );

    menuRespostas.append(tituloRespostas);

    const respostasRapidas = [
        'Estou ocupado no momento.',
        'J\u00e1 te retorno!',
        'N\u00e3o posso atender agora.',
        'Pode me enviar uma mensagem?',
        'Estou em uma reuni\u00e3o.'
    ];

    for (const texto of respostasRapidas) {
        const opcao = criar(
            'button', 'mc-quick-reply-option', texto
        );

        opcao.type = 'button';

        opcao.onclick = () =>
            responderChamada(texto);

        menuRespostas.append(opcao);
    }

    const personalizar = criar(
        'button',
        'mc-quick-reply-option',
        'Escrever mensagem personalizada'
    );

    personalizar.type = 'button';

    const formularioResposta = criar(
        'form', 'mc-quick-reply-form'
    );

    formularioResposta.hidden = true;

    const campoResposta = criar('textarea');

    campoResposta.maxLength = 2000;
    campoResposta.rows = 3;
    campoResposta.placeholder = 'Digite sua mensagem...';

    campoResposta.setAttribute(
        'aria-label', 'Mensagem personalizada'
    );

    const enviarResposta = criar(
        'button',
        'mc-quick-reply-send',
        'Recusar e responder'
    );

    enviarResposta.type = 'submit';

    formularioResposta.append(
        campoResposta, enviarResposta
    );

    formularioResposta.onsubmit = evento => {
        evento.preventDefault();

        if (campoResposta.value.trim())
            responderChamada(
                campoResposta.value.trim()
            );
    };

    personalizar.onclick = () => {
        formularioResposta.hidden =
            !formularioResposta.hidden;

        if (!formularioResposta.hidden)
            campoResposta.focus();
    };

    menuRespostas.append(
        personalizar,
        formularioResposta
    );

    function fecharRespostas() {
        menuRespostas.hidden = true;
        formularioResposta.hidden = true;
        campoResposta.value = '';

        previaResponder.setAttribute(
            'aria-expanded', 'false'
        );
    }

    previaResponder.onclick = () => {
        if (previaOcupada) return;

        menuRespostas.hidden =
            !menuRespostas.hidden;

        previaResponder.setAttribute(
            'aria-expanded',
            String(!menuRespostas.hidden)
        );
    };

    async function responderChamada(texto) {
        const atual = motor.chamada;

        texto = String(texto || '').trim();

        if (
            previaOcupada ||
            !atual ||
            atual.minha ||
            atual.status !== 'chamando' ||
            !texto ||
            texto.length > 2000
        ) return;

        const id = atual.id_chamada;
        const sessao = tokenFoto();
        const geracao = motor.geracao;

        if (!sessao) return;

        previaOcupada = true;
        previaErro.hidden = true;

        const botoes = [
            previaAbrir,
            previaAtender,
            previaResponder,
            previaRecusar,
            ...menuRespostas.querySelectorAll('button')
        ];

        botoes.forEach(b => b.disabled = true);
        campoResposta.disabled = true;

        try {
            const resposta = await fetch(
                '/api/chat/chamadas/' +
                id + '/responder',
                {
                    method: 'POST',
                    cache: 'no-store',
                    headers: {
                        Authorization: 'Bearer ' + sessao,
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify({
                        conteudo: texto,
                        uuid_cliente: crypto.randomUUID()
                    })
                }
            );

            const dados = await resposta.json()
                .catch(() => ({}));

            if (!resposta.ok) {
                throw new Error(
                    typeof dados.detail === 'string'
                        ? dados.detail
                        : 'Nao foi possivel enviar a resposta.'
                );
            }

            if (
                motor.chamada?.id_chamada !== id ||
                motor.geracao !== geracao ||
                tokenFoto() !== sessao
            ) return;

            if (dados.mensagem_enviada !== true)
                throw new Error('Resposta nao confirmada.');

            fecharRespostas();
            previa.hidden = true;
            previaAtiva = false;

            motor.limpar();

            window.dispatchEvent(
                new Event('ei2-message-read')
            );

        } catch (e) {
            if (
                motor.chamada?.id_chamada === id &&
                tokenFoto() === sessao
            ) {
                previaErro.textContent =
                    traduzirErroChamada(e.message);

                previaErro.hidden = false;
            }

        } finally {
            previaOcupada = false;
            botoes.forEach(b => b.disabled = false);
            campoResposta.disabled = false;
        }
    }

    previaAcoes.append(
        previaAtender,
        previaResponder,
        previaRecusar
    );

    const previaErro = criar(
        'p', 'mc-preview-error'
    );

    previaErro.hidden = true;
    previaErro.setAttribute('role', 'alert');

    previa.append(
        previaAbrir,
        previaAcoes,
        menuRespostas,
        previaErro
    );

    document.body.append(previa);

    previaAbrir.onclick = () => {
        const atual = motor.chamada;

        if (
            !atual ||
            atual.minha ||
            atual.status !== 'chamando'
        ) {
            previa.hidden = true;
            return;
        }

        desbloquearToque();

        previaAtiva = false;
        previa.hidden = true;
        minimizada = false;

        atualizar(atual);
    };

    let previaOcupada = false;

    async function agirNaPrevia(acao) {
        const atual = motor.chamada;

        if (
            previaOcupada ||
            !atual ||
            atual.minha ||
            atual.status !== 'chamando'
        ) return;

        const id = atual.id_chamada;

        previaOcupada = true;
        previaAtender.disabled = true;
        previaResponder.disabled = true;
        previaRecusar.disabled = true;
        previaAbrir.disabled = true;
        previaErro.hidden = true;

        desbloquearToque();

        try {
            if (acao === 'aceitar') {
                await motor.aceitar();

                if (
                    motor.chamada?.id_chamada === id &&
                    motor.chamada.status === 'aceita'
                ) {
                    previaAtiva = false;
                    previa.hidden = true;
                    minimizada = false;
                    atualizar(motor.chamada);
                }
            } else {
                await motor.encerrar();
            }

        } catch (e) {
            if (motor.chamada?.id_chamada === id) {
                previaErro.textContent =
                    traduzirErroChamada(e.message);

                previaErro.hidden = false;
            }

        } finally {
            previaOcupada = false;
            previaAtender.disabled = false;
            previaResponder.disabled = false;
            previaRecusar.disabled = false;
            previaAbrir.disabled = false;
        }
    }

    previaAtender.onclick = () =>
        agirNaPrevia('aceitar');

    previaRecusar.onclick = () =>
        agirNaPrevia('recusar');

    let minimizada = false;
    let expandida = false;

    // V44.02 - DRAGGABLE MINI WINDOW

    let movimentoMini = null;

    function posicionarMini(x, y) {
        const largura = modal.offsetWidth;
        const altura = modal.offsetHeight;

        const esquerda = Math.max(
            8,
            Math.min(x, window.innerWidth - largura - 8)
        );

        const topo = Math.max(
            8,
            Math.min(y, window.innerHeight - altura - 8)
        );

        modal.style.setProperty(
            '--mc-mini-right',
            (window.innerWidth - esquerda - largura) + 'px'
        );

        modal.style.setProperty(
            '--mc-mini-bottom',
            (window.innerHeight - topo - altura) + 'px'
        );
    }

    barra.addEventListener('pointerdown', evento => {
        if (
            !minimizada ||
            evento.target.closest('button') ||
            evento.button !== 0
        ) return;

        const rect = modal.getBoundingClientRect();

        movimentoMini = {
            id: evento.pointerId,
            x: evento.clientX - rect.left,
            y: evento.clientY - rect.top
        };

        barra.setPointerCapture(evento.pointerId);
        evento.preventDefault();
    });

    barra.addEventListener('pointermove', evento => {
        if (
            !movimentoMini ||
            movimentoMini.id !== evento.pointerId
        ) return;

        posicionarMini(
            evento.clientX - movimentoMini.x,
            evento.clientY - movimentoMini.y
        );
    });

    function terminarMovimento() {
        movimentoMini = null;
    }

    barra.addEventListener('pointerup', terminarMovimento);
    barra.addEventListener('pointercancel', terminarMovimento);
    barra.addEventListener('lostpointercapture', terminarMovimento);

    window.addEventListener('resize', () => {
        if (!minimizada || !modal.open) return;

        const rect = modal.getBoundingClientRect();

        posicionarMini(rect.left, rect.top);
    });

    function atualizarJanela() {
        modal.classList.toggle(
            'mc-call-minimized', minimizada
        );

        modal.classList.toggle(
            'mc-call-expanded', expandida && !minimizada
        );

        minimizar.querySelector('i').className =
            minimizada
                ? 'bi bi-box-arrow-up-right'
                : 'bi bi-dash-lg';

        minimizar.title = minimizada
            ? 'Restaurar chamada'
            : 'Minimizar chamada';

        minimizar.setAttribute(
            'aria-label', minimizar.title
        );

        expandir.querySelector('i').className =
            expandida
                ? 'bi bi-fullscreen-exit'
                : 'bi bi-arrows-fullscreen';

        expandir.title = expandida
            ? 'Reduzir chamada'
            : 'Expandir chamada';

        expandir.setAttribute(
            'aria-label', expandir.title
        );
    }

    minimizar.onclick = () => {
        if (!modal.open || !motor.chamada) return;

        minimizada = !minimizada;

        modal.close();

        atualizarJanela();

        if (minimizada)
            modal.show();
        else
            modal.showModal();
    };

    expandir.onclick = () => {
        if (minimizada) return;

        expandida = !expandida;

        atualizarJanela();
    };

    const nomeLocal = criar(
        'span', 'mc-call-local-label', 'Voce'
    );

    midia.append(nomeLocal);

    [
        [aceitar, 'Aceitar'],
        [microfone, 'Microfone'],
        [camera, 'Camera'],
        [alternarCamera, 'Alternar'],
        [encerrar, 'Encerrar']
    ].forEach(([elemento, rotulo]) => {
        elemento.append(
            criar('span', 'mc-call-control-label', rotulo)
        );
    });

    painel.append(
        barra,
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

    // V28.3 - AUTHORIZED CALL AVATAR

    let fotoChamada = null;
    let fotoSessao = null;
    let fotoUrl = null;
    let fotoControle = null;
    let fotoGeracao = 0;

    function tokenFoto() {
        return localStorage.getItem('easyintern_token')
            || localStorage.getItem('ag_token');
    }

    function limparFotoChamada() {
        fotoGeracao++;

        fotoControle?.abort();
        fotoControle = null;

        if (fotoUrl) URL.revokeObjectURL(fotoUrl);

        fotoUrl = null;

        previaAvatar.classList.remove(
            'mc-has-real-photo'
        );

        fotoChamada = null;
        fotoSessao = null;

        avatar.classList.remove('mc-call-real-photo');
        avatar.style.removeProperty('--mc-call-photo');
        previaAvatar.style.removeProperty(
            'background-image'
        );
    }

    async function carregarFotoChamada(chamada) {
        const id = Number(chamada.id_chamada);
        const sessao = tokenFoto();

        if (!Number.isSafeInteger(id) || id <= 0 || !sessao) {
            limparFotoChamada();
            return;
        }

        if (fotoChamada === id && fotoSessao === sessao)
            return;

        limparFotoChamada();

        fotoChamada = id;
        fotoSessao = sessao;

        // V47: reuse a recent, authorized conversation photo when available.
        // This URL belongs to the call and can outlive chat cache eviction.
        const idChat = Number(chamada.id_chat);
        const consulta = chamada.modalidade === 'empresa' ? window.mcFotoEmpresaV47 :
            chamada.modalidade === 'social' ? window.mcFotoSocialV47 : null;
        const emCache = Number.isSafeInteger(idChat) && idChat > 0 &&
            ['chamando', 'aceita'].includes(chamada.status) && consulta?.(idChat, sessao);
        if (emCache instanceof Blob) {
            fotoUrl = URL.createObjectURL(emCache);
            avatar.style.setProperty('--mc-call-photo', 'url("' + fotoUrl + '")');
            avatar.classList.add('mc-call-real-photo');
            previaAvatar.style.backgroundImage = 'url("' + fotoUrl + '")';
            previaAvatar.textContent = '';
            previaAvatar.classList.add('mc-has-real-photo');
            return;
        }

        const versao = fotoGeracao;
        const controle = new AbortController();

        fotoControle = controle;

        const timeout = setTimeout(
            () => controle.abort(),
            10000
        );

        try {
            const resposta = await fetch(
                '/api/chat/chamadas/' + id +
                '/foto-participante',
                {
                    cache: 'no-store',
                    signal: controle.signal,
                    headers: {
                        Authorization: 'Bearer ' + sessao
                    }
                }
            );

            if (!resposta.ok) return;

            const blob = await resposta.blob();

            if (
                versao !== fotoGeracao ||
                tokenFoto() !== sessao ||
                Number(motor.chamada?.id_chamada) !== id ||
                !blob.type.startsWith('image/')
            ) return;

            // V44.09 - PHOTO FALLBACK

            const url = URL.createObjectURL(blob);
            const imagem = new Image();

            try {
                imagem.src = url;
                await imagem.decode();

                if (
                    versao !== fotoGeracao ||
                    tokenFoto() !== sessao ||
                    Number(motor.chamada?.id_chamada) !== id
                ) {
                    URL.revokeObjectURL(url);
                    return;
                }

            } catch (_) {
                URL.revokeObjectURL(url);
                return;
            }

            fotoUrl = url;

            avatar.style.setProperty(
                '--mc-call-photo',
                'url("' + fotoUrl + '")'
            );

            avatar.classList.add('mc-call-real-photo');

            previaAvatar.style.backgroundImage =
                'url("' + fotoUrl + '")';

            previaAvatar.textContent = '';

            previaAvatar.classList.add(
                'mc-has-real-photo'
            );

        } catch (_) {
            // Keep fallback avatar.
        } finally {
            clearTimeout(timeout);

            if (fotoControle === controle)
                fotoControle = null;
        }
    }

    window.addEventListener(
        'pagehide',
        limparFotoChamada
    );

    window.addEventListener('storage', () => {
        if (fotoSessao !== tokenFoto())
            limparFotoChamada();
    });

    // V43.04 - MEDIA AVAILABILITY

    const avisoMidia = criar(
        'p', 'mc-call-media-warning'
    );

    avisoMidia.hidden = true;
    avisoMidia.setAttribute('role', 'status');

    erro.before(avisoMidia);

    function traduzirErroChamada(mensagem) {
        const texto = String(mensagem || '');

        if (/requested device not found|notfounderror/i.test(texto))
            return 'C\u00e2mera ou microfone n\u00e3o encontrado.';

        if (/permission denied|notallowederror/i.test(texto))
            return 'Acesso \u00e0 c\u00e2mera ou ao microfone negado.';

        if (/notreadableerror|could not start|device in use/i.test(texto))
            return 'Dispositivo indispon\u00edvel ou em uso.';

        if (/overconstrainederror/i.test(texto))
            return 'Dispositivo incompat\u00edvel com a configura\u00e7\u00e3o.';

        return texto || 'N\u00e3o foi poss\u00edvel concluir a opera\u00e7\u00e3o.';
    }

    function mostrarErro(mensagem) {
        erro.textContent = traduzirErroChamada(mensagem);
        erro.hidden = false;
    }

    function abrir() {
        if (
            previaAtiva &&
            motor.chamada &&
            !motor.chamada.minha &&
            motor.chamada.status === 'chamando'
        ) return;

        if (!modal.open) {
            atualizarJanela();

            if (minimizada)
                modal.show();
            else
                modal.showModal();
        }
    }

    function limpar() {
        quantidadeCameras = null;
        ultimaConsultaCameras = 0;
        alternarCamera.hidden = true;
        fecharRespostas();

        avisoMidia.hidden = true;
        avisoMidia.textContent = '';
        microfone.disabled = false;
        pararToque();
        previaAtiva = false;
        chamadaApresentada = null;
        previa.hidden = true;
        previaAvatar.style.removeProperty(
            'background-image'
        );
        minimizada = false;
        expandida = false;
        movimentoMini = null;

        modal.style.removeProperty('--mc-mini-right');
        modal.style.removeProperty('--mc-mini-bottom');

        atualizarJanela();

        modal.classList.remove(
            'mc-call-video',
            'mc-call-voice',
            'mc-call-ringing',
            'mc-call-connected',
            'mc-call-incoming'
        );
        limparFotoChamada();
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


    // V30.1 - CALL RINGTONE

    let contextoToque = null;
    let intervaloToque = null;
    let chaveToque = null;
    let limiteToque = 0;
    let sessaoToque = null;

    const notasToque = new Set();

    function pararToque() {
        clearInterval(intervaloToque);
        intervaloToque = null;
        chaveToque = null;
        sessaoToque = null;

        for (const nota of notasToque) {
            try {
                nota.stop();
                nota.disconnect();
            } catch (_) {}
        }

        notasToque.clear();
    }

    function desbloquearToque() {
        const AudioContext =
            window.AudioContext ||
            window.webkitAudioContext;

        if (!AudioContext) return;

        try {
            if (
                !contextoToque ||
                contextoToque.state === 'closed'
            ) {
                contextoToque = new AudioContext();
            }

            if (contextoToque.state === 'suspended')
                contextoToque.resume().catch(() => {});

        } catch (_) {}
    }

    function notaToque(frequencia, atraso, duracao) {
        if (
            !contextoToque ||
            contextoToque.state !== 'running'
        ) return;

        const inicio =
            contextoToque.currentTime + atraso;

        const oscilador =
            contextoToque.createOscillator();

        const volume =
            contextoToque.createGain();

        oscilador.type = 'sine';
        oscilador.frequency.value = frequencia;

        volume.gain.setValueAtTime(0, inicio);

        volume.gain.linearRampToValueAtTime(
            0.13, inicio + 0.025
        );

        volume.gain.exponentialRampToValueAtTime(
            0.001, inicio + duracao
        );

        oscilador.connect(volume);
        volume.connect(contextoToque.destination);

        notasToque.add(oscilador);

        oscilador.onended = () => {
            notasToque.delete(oscilador);
            oscilador.disconnect();
            volume.disconnect();
        };

        oscilador.start(inicio);
        oscilador.stop(inicio + duracao + 0.01);
    }

    function sincronizarToque(chamada) {
        if (
            !chamada ||
            chamada.status !== 'chamando'
        ) {
            pararToque();
            return;
        }

        const chave = String(chamada.id_chamada) +
            ':' + String(chamada.minha);

        if (chaveToque === chave)
            return;

        pararToque();

        chaveToque = chave;
        sessaoToque = tokenFoto();
        limiteToque = Date.now() + 60000;

        function repetir() {
            const atual = motor.chamada;

            if (
                !atual ||
                atual.status !== 'chamando' ||
                String(atual.id_chamada) !==
                    String(chamada.id_chamada) ||
                tokenFoto() !== sessaoToque ||
                Date.now() >= limiteToque
            ) {
                pararToque();
                return;
            }

            try {
                if (chamada.minha) {
                    notaToque(440, 0, 0.65);
                    notaToque(480, 0, 0.65);
                } else {
                    notaToque(660, 0, 0.22);
                    notaToque(880, 0.25, 0.25);
                    notaToque(660, 0.58, 0.22);
                    notaToque(880, 0.83, 0.3);
                }
            } catch (_) {}
        }

        repetir();

        if (chaveToque === chave)
            intervaloToque = setInterval(
                repetir,
                chamada.minha ? 3500 : 2800
            );
    }

    document.addEventListener(
        'pointerdown',
        desbloquearToque,
        {passive: true}
    );

    document.addEventListener(
        'keydown',
        desbloquearToque
    );

    window.addEventListener(
        'pagehide',
        () => {
            pararToque();

            if (contextoToque) {
                contextoToque.close().catch(() => {});
                contextoToque = null;
            }
        }
    );

    window.addEventListener('storage', () => {
        if (sessaoToque !== tokenFoto())
            pararToque();
    });

    function atualizar(chamada) {
        if (motor.enviandoAcao) return;
        sincronizarToque(chamada);

        if (!chamada) return;

        if (!['chamando', 'aceita'].includes(
            chamada.status
        )) return;

        const recebidaGlobal =
            !chamada.minha &&
            chamada.status === 'chamando';

        const identificador =
            String(chamada.id_chamada);

        if (chamadaApresentada !== identificador) {
            chamadaApresentada = identificador;
            previaAtiva = recebidaGlobal;
            previaErro.hidden = true;
            fecharRespostas();
        }

        if (recebidaGlobal && previaAtiva) {
            previaNome.textContent =
                chamada.participante_nome ||
                'Participante';

            previaTipo.textContent =
                chamada.tipo === 'video'
                    ? 'Videochamada recebida'
                    : 'Chamada de voz recebida';

            previaAvatar.textContent =
                previaAvatar.style.backgroundImage
                    ? ''
                    : previaNome.textContent.trim()
                    .split(/\s+/)
                    .slice(0, 2)
                    .map(p => p.charAt(0))
                    .join('')
                    .toUpperCase();

            previa.hidden = false;

            if (modal.open)
                modal.close();

        } else {
            previa.hidden = true;
            abrir();
        }

        // V31.3 - DYNAMIC VIDEO UI

        const video = chamada.status === 'chamando'
            ? chamada.tipo === 'video'
            : (
                motor.cameraLocalAtiva() ||
                motor.cameraRemotaAtiva()
            );

        cameraAtiva = motor.cameraLocalAtiva();

        const conectada =
            motor.pc?.connectionState === 'connected';

        modal.classList.toggle('mc-call-video', video);
        modal.classList.toggle('mc-call-voice', !video);

        modal.classList.toggle(
            'mc-call-ringing',
            chamada.status === 'chamando'
        );

        modal.classList.toggle(
            'mc-call-connected', conectada
        );

        modal.classList.toggle(
            'mc-call-incoming',
            !chamada.minha &&
            chamada.status === 'chamando'
        );

        tipoChamada.textContent = video
            ? 'Videochamada'
            : 'Chamada de voz';

        expandir.hidden = !video || minimizada ||
                chamada.status !== 'aceita';
        minimizar.hidden = chamada.status !== 'aceita';

        titulo.textContent =
            chamada.participante_nome ||
            nomeParticipante ||
            (video
                ? 'Videochamada EasyIntern'
                : 'Chamada de voz EasyIntern');

        const nomeAvatar =
            chamada.participante_nome ||
            nomeParticipante || '';

        const iniciais = nomeAvatar
            .trim()
            .split(/\s+/)
            .filter(Boolean)
            .slice(0, 2)
            .map(palavra => palavra.charAt(0))
            .join('')
            .toUpperCase() || '?';

        if (iniciaisAvatar.textContent !== iniciais)
            iniciaisAvatar.textContent = iniciais;

        carregarFotoChamada(chamada);

        const recebida =
            !chamada.minha &&
            chamada.status === 'chamando';

        aceitar.hidden = !recebida;

        microfone.hidden =
            chamada.status !== 'aceita';

        camera.hidden =
            chamada.status !== 'aceita';

        const possuiMicrofone = Boolean(
            motor.local?.getAudioTracks().some(
                t => t.readyState === 'live'
            )
        );

        microfoneAtivo = Boolean(
            motor.local?.getAudioTracks().some(
                t => t.readyState === 'live' && t.enabled
            )
        );

        microfone.disabled = !possuiMicrofone;

        microfone.querySelector('i').className =
            microfoneAtivo
                ? 'bi bi-mic-fill'
                : 'bi bi-mic-mute-fill';

        microfone.setAttribute(
            'aria-pressed',
            String(!microfoneAtivo)
        );

        microfone.title = possuiMicrofone
            ? (
                microfoneAtivo
                    ? 'Silenciar microfone'
                    : 'Ativar microfone'
            )
            : 'Microfone indispon\u00edvel';

        microfone.setAttribute(
            'aria-label', microfone.title
        );

        const avisos = [];

        if (chamada.status === 'aceita' && motor.local) {
            if (!possuiMicrofone)
                avisos.push('Microfone indispon\u00edvel');

            if (
                chamada.tipo === 'video' &&
                !motor.cameraLocalAtiva()
            ) {
                avisos.push('C\u00e2mera desligada ou indispon\u00edvel');
            }
        }

        avisoMidia.textContent = avisos.length
            ? avisos.join(' \u2022 ') +
                '. Voc\u00ea pode continuar na chamada.'
            : '';

        avisoMidia.hidden = avisos.length === 0;


        camera.disabled =
            motor.alterandoCamera ||
            !conectada;

        if (
            chamada.tipo === 'video' &&
            chamada.status === 'aceita' &&
            motor.cameraLocalAtiva()
        ) consultarCameras();

        alternarCamera.hidden =
            chamada.tipo !== 'video' ||
            chamada.status !== 'aceita' ||
            quantidadeCameras === null ||
            quantidadeCameras < 2;

        alternarCamera.disabled =
            motor.alterandoCamera ||
            !conectada ||
            !motor.cameraLocalAtiva() ||
            quantidadeCameras === null ||
            quantidadeCameras < 2;

        camera.querySelector('i').className =
            cameraAtiva
                ? 'bi bi-camera-video-fill'
                : 'bi bi-camera-video-off-fill';

        camera.title = cameraAtiva
            ? 'Desativar camera'
            : 'Ativar camera';

        camera.setAttribute(
            'aria-label', camera.title
        );

        camera.setAttribute(
            'aria-pressed', String(!cameraAtiva)
        );

        camera.querySelector(
            '.mc-call-control-label'
        ).textContent = cameraAtiva
            ? 'Desligar camera'
            : 'Ligar camera';

        duracao.hidden =
            chamada.status !== 'aceita';

        midia.hidden =
            !video ||
            chamada.status !== 'aceita';

        avatar.hidden = !midia.hidden;

        local.hidden = !motor.cameraLocalAtiva();
        nomeLocal.hidden = local.hidden;

        remoto.hidden = !motor.cameraRemotaAtiva();

        if (remoto.hidden) {
            remoto.pause();
        } else if (remoto.srcObject) {
            remoto.play().catch(() => {});
        }

        if (!video) {
            expandida = false;
            atualizarJanela();
        }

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

        const rotuloEncerrar = encerrar.querySelector(
            '.mc-call-control-label'
        );

        if (rotuloEncerrar) {
            rotuloEncerrar.textContent =
                chamada.status === 'chamando'
                    ? (!chamada.minha ? 'Recusar' : 'Cancelar')
                    : 'Encerrar';
        }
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
        if (microfone.disabled) return;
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

    camera.onclick = async () => {
        if (camera.disabled || motor.alterandoCamera)
            return;

        const id = motor.chamada?.id_chamada;

        camera.disabled = true;
        erro.hidden = true;

        try {
            await motor.camera(
                !motor.cameraLocalAtiva()
            );

        } catch (e) {
            if (motor.chamada?.id_chamada === id)
                mostrarErro(
                    e.message ||
                    'Nao foi possivel alterar a camera.'
                );

        } finally {
            if (motor.chamada?.id_chamada === id)
                atualizar(motor.chamada);
        }
    };

    alternarCamera.onclick = async () => {
        if (alternarCamera.disabled) return;

        alternarCamera.disabled = true;
        camera.disabled = true;

        await executar(
            () => motor.alternarCamera()
        );
    };

    reproduzir.onclick = async () => {
        try {
            await audio.play();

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

    motor.addEventListener('atividade-v52', evento => {
        if (evento.detail.fase === 'pendente') limpar();
        if (evento.detail.fase === 'falhou') window.alert('Chamada desligada neste dispositivo, mas o servidor ainda não confirmou o encerramento. Confira o histórico.');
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
            const stream = evento.detail.stream;

            vincularFaixas(
                audio,
                stream.getAudioTracks()
            );

            vincularFaixas(
                remoto,
                stream.getVideoTracks()
            );

            reproduzirAudio();

            if (remoto.srcObject &&
                motor.cameraRemotaAtiva()) {
                remoto.play().catch(() => {});
            }

            if (motor.chamada)
                atualizar(motor.chamada);
        }
    );

    motor.addEventListener('midia', () => {
        if (motor.chamada)
            atualizar(motor.chamada);
    });

    motor.addEventListener(
        'conexao',
        evento => {
            const estado = evento.detail.estado;

            if (motor.chamada)
                atualizar(motor.chamada);

            if (estado === 'connected') {
                status.textContent =
                    'Chamada conectada';

                reproduzirAudio();
            }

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

        // V42.1B - SOCIAL HEADER ACTIONS

        let alvo;

        if (social) {
            let barra = header.closest('.mc-social-topbar');

            if (!barra) {
                barra = document.createElement('div');
                barra.className = 'mc-social-topbar';

                const identidade = document.createElement('div');
                identidade.className = 'mc-social-identity';

                alvo = document.createElement('div');
                alvo.className = 'mc-social-actions ei-chat-acoes';

                header.before(barra);
                identidade.append(header);
                barra.append(identidade, alvo);
            } else {
                alvo = barra.querySelector('.mc-social-actions');
            }

            const perfil = painel.querySelector(
                '.mc-social-header-profile'
            );

            if (perfil && alvo && perfil.parentElement !== alvo) {
                alvo.prepend(perfil);
            }

            if (barra.hidden !== header.hidden) {
                barra.hidden = header.hidden;
            }
        } else {
            alvo = header.closest('.ei-chat-header')
                ?.querySelector('.ei-chat-acoes');
        }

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

/* V38.1 - EXPAND ONLY CONNECTED VIDEO */
