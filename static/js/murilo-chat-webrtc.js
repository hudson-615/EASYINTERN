/* EASYINTERN V25.4 - WEBRTC ENGINE */

(() => {
    'use strict';

    const BASE = '/api/chat/chamadas';

    const ESTADOS_FINAIS = new Set([
        'recusada',
        'cancelada',
        'encerrada',
        'expirada'
    ]);

    function token() {
        return localStorage.getItem('easyintern_token')
            || localStorage.getItem('ag_token');
    }

    class MotorChamadas extends EventTarget {
        constructor() {
            super();

            this.chamada = null;
            this.credencial = null;

            this.pc = null;
            this.local = null;
            this.remoto = null;

            this.ultimoSinal = 0;
            this.candidatosPendentes = [];

            this.geracao = 0;
            this.processando = false;
            this.preparando = false;
            this.enviandoAcao = false;

            // V31.2 - DYNAMIC CAMERA

            this.alterandoCamera = false;

            // V44.01 - MEDIA STATE

            this.canalMidia = null;
            this.cameraRemotaInformada = null;

            this.addEventListener('local', () => {
                this.publicarEstadoMidia();
            });

            this.timer = null;

            this.limiteConexao = null;
            this.limiteDesconexao = null;

            this.falhas = 0;
            this.conectadaEm = null;
        }

        emitir(evento, detalhe = {}) {
            if (evento === 'atividade-v52' && this.credencial && this.credencial === token()) {
                window.dispatchEvent(new CustomEvent('ei-atividade-chamada-v52', {detail:detalhe}));
            }
            this.dispatchEvent(
                new CustomEvent(evento, {
                    detail: detalhe
                })
            );
        }

        async api(
            caminho,
            metodo = 'GET',
            dados = null,
            credencial = this.credencial || token()
        ) {
            if (!credencial || credencial !== token()) {
                throw new Error('Sessao indisponivel.');
            }

            const opcoes = {
                method: metodo,
                cache: 'no-store',
                signal: AbortSignal.timeout(10000),
                headers: {
                    Authorization: 'Bearer ' + credencial
                }
            };

            if (dados !== null) {
                opcoes.headers['Content-Type'] =
                    'application/json';

                opcoes.body = JSON.stringify(dados);
            }

            const resposta = await fetch(
                BASE + caminho,
                opcoes
            );

            const resultado = await resposta.json()
                .catch(() => ({}));

            if (!resposta.ok) {
                const erro = new Error(
                    typeof resultado.detail === 'string'
                        ? resultado.detail
                        : 'Falha na comunicacao com o servidor.'
                );

                erro.status = resposta.status;

                throw erro;
            }

            if (credencial !== token()) {
                throw new Error('Sessao alterada.');
            }

            return resultado;
        }

        verificarSuporte() {
            if (!window.isSecureContext ||
                !navigator.mediaDevices?.getUserMedia ||
                !window.RTCPeerConnection) {
                throw new Error(
                    'Chamadas exigem um navegador compativel e HTTPS.'
                );
            }
        }

        // V43.02A - OPTIONAL MEDIA DEVICES

        async capturar(tipo) {
            this.verificarSuporte();

            const fluxo = new MediaStream();

            const configuracoes = [
                {
                    audio: {
                        echoCancellation: true,
                        noiseSuppression: true
                    },
                    video: false
                }
            ];

            if (tipo === 'video') {
                configuracoes.push({
                    audio: false,
                    video: {
                        width: { ideal: 640 },
                        height: { ideal: 480 },
                        facingMode: 'user'
                    }
                });
            }

            for (const config of configuracoes) {
                try {
                    const captura =
                        await navigator.mediaDevices
                            .getUserMedia(config);

                    captura.getTracks().forEach(
                        track => fluxo.addTrack(track)
                    );

                } catch (erro) {
                    if (![
                        'NotFoundError',
                        'NotAllowedError',
                        'NotReadableError',
                        'OverconstrainedError',
                        'AbortError'
                    ].includes(erro.name)) {

                        fluxo.getTracks().forEach(
                            track => track.stop()
                        );

                        throw erro;
                    }
                }
            }

            return fluxo;
        }

        async iniciar(modalidade, idChat, tipo) {
            if (this.chamada || this.preparando) {
                throw new Error('Ja existe uma chamada.');
            }

            if (!['empresa', 'social'].includes(modalidade) ||
                !['voz', 'video'].includes(tipo) ||
                !Number.isSafeInteger(Number(idChat)) ||
                Number(idChat) <= 0) {
                throw new Error('Conversa invalida.');
            }

            this.preparando = true;

            const geracao = ++this.geracao;
            const credencial = token();

            try {
                const fluxo = await this.capturar(tipo);

                if (
                    geracao !== this.geracao ||
                    credencial !== token()
                ) {
                    fluxo.getTracks().forEach(t => t.stop());

                    throw new Error('Operacao cancelada.');
                }

                this.local = fluxo;
                this.credencial = credencial;

                const resultado = await this.api(
                    '/conversas/' + modalidade +
                    '/' + Number(idChat),
                    'POST',
                    { tipo }
                );

                if (
                    geracao !== this.geracao ||
                    credencial !== token()
                ) {
                    throw new Error('Operacao cancelada.');
                }

                this.chamada = {
                    ...resultado,
                    minha: true
                };

                this.emitir('local', {
                    stream: this.local
                });

                this.emitir('estado', this.chamada);

                return this.chamada;

            } catch (erro) {
                if (geracao === this.geracao)
                    this.limpar();

                throw erro;

            } finally {
                this.preparando = false;
            }
        }

        async aceitar() {
            if (
                !this.chamada ||
                this.chamada.minha ||
                this.chamada.status !== 'chamando' ||
                this.preparando
            ) return;

            this.preparando = true;

            const geracao = this.geracao;
            const id = this.chamada.id_chamada;

            try {
                const fluxo = await this.capturar(
                    this.chamada.tipo
                );

                if (
                    geracao !== this.geracao ||
                    this.chamada?.id_chamada !== id ||
                    this.credencial !== token()
                ) {
                    fluxo.getTracks().forEach(t => t.stop());

                    return;
                }

                this.local = fluxo;

                await this.api(
                    '/' + id,
                    'PATCH',
                    { acao: 'aceitar' }
                );

                if (geracao !== this.geracao)
                    return;

                this.chamada.status = 'aceita';

                this.emitir('local', {
                    stream: fluxo
                });

                this.emitir('estado', this.chamada);

            } catch (erro) {
                this.local?.getTracks()
                    .forEach(t => t.stop());

                this.local = null;

                throw erro;

            } finally {
                this.preparando = false;
                if (geracao === this.geracao && this.chamada?.status === 'aceita') {
                    void this.sincronizar();
                }
            }
        }

        async acao(acao) {
            if (!this.chamada || this.enviandoAcao)
                return;

            this.enviandoAcao = true;

            const id = this.chamada.id_chamada;
            const geracao = this.geracao;
            const cred = this.credencial || token();
            const anterior = {...this.chamada};
            const final = {encerrar:'encerrada', cancelar:'cancelada', recusar:'recusada'}[acao];
            const previa = {...anterior, status:final, encerrada_em:new Date().toISOString(), v52Pendente:true};
            this.emitir('atividade-v52', {fase:'pendente', chamada:previa});
            try {
                const resultado = await this.api(
                    '/' + id,
                    'PATCH',
                    { acao }
                );

                if (geracao !== this.geracao)
                    return;

                this.emitir('atividade-v52', {fase:'confirmada', chamada:{...previa, status:resultado.status, v52Pendente:false}});
                this.emitir('estado', {
                    ...this.chamada,
                    status: resultado.status
                });

                this.limpar();

            } catch (erro) {
                if (cred === token() && geracao === this.geracao) {
                    this.emitir('atividade-v52', {fase:'falhou', chamada:previa});
                }
                throw erro;
            } finally {
                this.enviandoAcao = false;
            }
        }

        async encerrar() {
            if (this.enviandoAcao) return;
            if (!this.chamada) {
                this.limpar();
                return;
            }

            const acao =
                this.chamada.status === 'aceita'
                    ? 'encerrar'
                    : this.chamada.minha
                        ? 'cancelar'
                        : 'recusar';

            // Stop local media immediately.
            this.local?.getTracks()
                .forEach(t => t.stop());

            if (this.pc) {
                this.pc.onconnectionstatechange = null;
                this.pc.onicecandidate = null;
                this.pc.ontrack = null;

                this.pc.close();
            }

            try {
                await this.acao(acao);
            } finally {
                this.limpar();
            }
        }

        async enviarSinal(tipo, conteudo) {
            if (!this.chamada ||
                this.chamada.status !== 'aceita') {
                return;
            }

            await this.api(
                '/' + this.chamada.id_chamada + '/sinais',
                'POST',
                { tipo, conteudo }
            );
        }

        publicarEstadoMidia() {
            if (this.canalMidia?.readyState !== 'open')
                return;

            try {
                this.canalMidia.send(JSON.stringify({
                    tipo: 'camera',
                    ativa: this.cameraLocalAtiva()
                }));
            } catch (_) {}
        }

        configurarCanalMidia(canal, pc, geracao) {
            if (
                canal.label !== 'easyintern-media' ||
                this.pc !== pc ||
                this.geracao !== geracao
            ) {
                canal.close();
                return;
            }

            this.canalMidia = canal;

            canal.onopen = () => {
                if (this.pc === pc &&
                    this.geracao === geracao)
                    this.publicarEstadoMidia();
            };

            canal.onmessage = evento => {
                if (
                    this.pc !== pc ||
                    this.geracao !== geracao
                ) return;

                try {
                    const dados = JSON.parse(evento.data);

                    if (
                        dados.tipo !== 'camera' ||
                        typeof dados.ativa !== 'boolean'
                    ) return;

                    this.cameraRemotaInformada = dados.ativa;
                    this.emitir('midia');

                } catch (_) {}
            };

            if (canal.readyState === 'open')
                this.publicarEstadoMidia();
        }

        async prepararConexao() {
            if (
                this.pc ||
                !this.chamada ||
                !this.local
            ) return;

            const geracao = this.geracao;

            const configuracao = await this.api(
                '/configuracao'
            );

            if (
                geracao !== this.geracao ||
                !this.chamada ||
                !this.local
            ) return;

            if (!Array.isArray(configuracao.iceServers)) {
                throw new Error('Configuracao ICE invalida.');
            }

            const pc = new RTCPeerConnection({
                iceServers: configuracao.iceServers
            });

            this.pc = pc;
            this.cameraRemotaInformada = null;

            pc.ondatachannel = evento => {
                this.configurarCanalMidia(
                    evento.channel, pc, geracao
                );
            };

            if (this.chamada.minha) {
                this.configurarCanalMidia(
                    pc.createDataChannel('easyintern-media'),
                    pc,
                    geracao
                );
            }

            this.local.getVideoTracks().forEach(track => {
                track.addEventListener('ended', () => {
                    if (
                        this.pc === pc &&
                        this.geracao === geracao
                    ) {
                        this.publicarEstadoMidia();
                        this.emitir('midia');
                    }
                });
            });

            // V25.7 - CONNECTION HARDENING

            clearTimeout(this.limiteConexao);

            this.limiteConexao = setTimeout(() => {
                if (
                    this.pc === pc &&
                    geracao === this.geracao &&
                    pc.connectionState !== 'connected'
                ) {
                    this.emitir('erro', {
                        mensagem: 'Tempo de conexao excedido.'
                    });

                    this.encerrar().catch(() => {});
                }
            }, 30000);

            this.remoto = new MediaStream();

            this.local.getTracks().forEach(track => {
                pc.addTrack(track, this.local);
            });

            // Reserve audio without requiring a microphone.

            if (
                this.chamada.minha &&
                !this.local.getAudioTracks().length
            ) {
                pc.addTransceiver('audio', {
                    direction: 'sendrecv'
                });
            }

            // Reserve video without activating the camera.

            if (
                this.chamada.minha &&
                !this.local.getVideoTracks().length
            ) {
                pc.addTransceiver('video', {
                    direction: 'sendrecv'
                });
            }

            pc.ontrack = evento => {
                if (
                    this.pc !== pc ||
                    geracao !== this.geracao
                ) return;

                if (!this.remoto.getTracks().some(
                    t => t.id === evento.track.id
                )) {
                    this.remoto.addTrack(evento.track);
                }

                const atualizarMidia = () => {
                    if (
                        this.pc !== pc ||
                        geracao !== this.geracao
                    ) return;

                    this.emitir('remoto', {
                        stream: this.remoto
                    });

                    this.emitir('midia');
                };

                evento.track.addEventListener(
                    'mute', atualizarMidia
                );

                evento.track.addEventListener(
                    'unmute', atualizarMidia
                );

                evento.track.addEventListener(
                    'ended', atualizarMidia
                );

                atualizarMidia();
            };

            pc.onicecandidate = evento => {
                if (
                    !evento.candidate ||
                    this.pc !== pc ||
                    geracao !== this.geracao
                ) return;

                this.enviarSinal(
                    'ice',
                    evento.candidate.toJSON()
                ).catch(erro => {
                    if (geracao === this.geracao)
                        this.emitir('erro', {
                            mensagem: erro.message
                        });
                });
            };

            pc.onconnectionstatechange = () => {
                if (
                    this.pc !== pc ||
                    geracao !== this.geracao
                ) return;

                if (pc.connectionState === 'connected') {
                    clearTimeout(this.limiteConexao);
                    clearTimeout(this.limiteDesconexao);

                    this.limiteConexao = null;
                    this.limiteDesconexao = null;

                    if (!this.conectadaEm)
                        this.conectadaEm = Date.now();
                }

                if (
                    pc.connectionState === 'disconnected' &&
                    !this.limiteDesconexao
                ) {
                    this.limiteDesconexao = setTimeout(() => {
                        if (
                            this.pc === pc &&
                            geracao === this.geracao &&
                            pc.connectionState !== 'connected'
                        ) {
                            this.encerrar().catch(() => {});
                        }
                    }, 15000);
                }

                this.emitir('conexao', {
                    estado: pc.connectionState
                });

                if (pc.connectionState === 'failed') {
                    this.emitir('erro', {
                        mensagem: 'Falha na conexao de midia.'
                    });

                    this.encerrar().catch(() => {});
                }
            };

            if (this.chamada.minha) {
                const offer = await pc.createOffer();

                if (geracao !== this.geracao)
                    return;

                await pc.setLocalDescription(offer);

                if (geracao !== this.geracao)
                    return;

                await this.enviarSinal(
                    'offer',
                    pc.localDescription.toJSON()
                );
            }
        }

        async adicionarCandidatos() {
            const pc = this.pc;

            if (!pc?.remoteDescription)
                return;

            while (
                this.pc === pc &&
                this.candidatosPendentes.length
            ) {
                const candidato =
                    this.candidatosPendentes.shift();

                await pc.addIceCandidate(candidato);
            }
        }

        async processarSinal(sinal) {
            const pc = this.pc;
            const geracao = this.geracao;

            if (!pc) return;

            if (sinal.tipo === 'ice') {
                this.candidatosPendentes.push(
                    sinal.conteudo
                );

                await this.adicionarCandidatos();

                return;
            }

            if (
                sinal.tipo === 'offer' &&
                !this.chamada.minha
            ) {
                await pc.setRemoteDescription(
                    sinal.conteudo
                );

                if (geracao !== this.geracao)
                    return;

                await this.adicionarCandidatos();

                const canalVideo = pc.getTransceivers()
                    .find(t =>
                        t.receiver.track.kind === 'video' &&
                        !t.stopped
                    );

                if (canalVideo)
                    canalVideo.direction = 'sendrecv';

                const canalAudio = pc.getTransceivers()
                    .find(t =>
                        t.receiver.track.kind === 'audio' &&
                        !t.stopped
                    );

                if (canalAudio)
                    canalAudio.direction = 'sendrecv';

                const answer = await pc.createAnswer();

                if (geracao !== this.geracao)
                    return;

                await pc.setLocalDescription(answer);

                if (geracao !== this.geracao)
                    return;

                await this.enviarSinal(
                    'answer',
                    pc.localDescription.toJSON()
                );
            }

            if (
                sinal.tipo === 'answer' &&
                this.chamada.minha
            ) {
                await pc.setRemoteDescription(
                    sinal.conteudo
                );

                await this.adicionarCandidatos();
            }
        }

        async sincronizar() {
            if (this.processando || this.preparando || this.enviandoAcao)
                return;

            if (
                this.credencial &&
                this.credencial !== token()
            ) {
                this.limpar();
                return;
            }

            if (!token())
                return;

            if (!this.chamada &&
                document.visibilityState !== 'visible')
                return;

            this.processando = true;

            const geracao = this.geracao;

            try {
                if (!this.chamada) {
                    const credencial = token();

                    const dados = await this.api(
                        '/ativas',
                        'GET',
                        null,
                        credencial
                    );

                    if (
                        geracao !== this.geracao ||
                        this.preparando ||
                        this.chamada ||
                        credencial !== token()
                    ) return;

                    const recebida = (dados.items || [])
                        .find(item =>
                            !item.minha &&
                            item.status === 'chamando'
                        );

                    if (recebida) {
                        this.geracao++;

                        this.credencial = credencial;
                        this.chamada = recebida;

                        this.emitir(
                            'recebida',
                            recebida
                        );

                        this.emitir(
                            'estado',
                            recebida
                        );
                    }

                    return;
                }

                const id = this.chamada.id_chamada;

                const atual = await this.api('/' + id);

                if (geracao !== this.geracao || this.enviandoAcao)
                    return;

                this.chamada = atual;

                this.emitir('estado', atual);

                if (ESTADOS_FINAIS.has(atual.status)) {
                    this.emitir('atividade-v52', {fase:'confirmada', chamada:atual});
                    this.limpar();
                    return;
                }

                if (atual.status === 'aceita') {
                    await this.prepararConexao();

                    if (
                        geracao !== this.geracao ||
                        !this.pc
                    ) return;

                    const sinais = await this.api(
                        '/' + id + '/sinais?depois_de=' +
                        this.ultimoSinal
                    );

                    if (geracao !== this.geracao)
                        return;

                    for (const sinal of sinais.items || []) {
                        if (geracao !== this.geracao)
                            break;

                        await this.processarSinal(sinal);

                        if (geracao !== this.geracao)
                            break;

                        this.ultimoSinal = Number(
                            sinal.id_sinal
                        );
                    }
                }

                this.falhas = 0;

            } catch (erro) {
                if (geracao !== this.geracao)
                    return;

                this.falhas++;

                if (this.chamada && (
                    [401, 403, 404, 409].includes(erro.status) ||
                    this.falhas >= 3
                )) {
                    this.emitir('erro', {
                        mensagem: erro.message
                    });

                    this.limpar();
                }

            } finally {
                this.processando = false;
            }
        }

        microfone(ativo) {
            this.local?.getAudioTracks()
                .forEach(t => {
                    t.enabled = Boolean(ativo);
                });
        }

        cameraLocalAtiva() {
            return Boolean(
                this.local?.getVideoTracks().some(t =>
                    t.readyState === 'live' && t.enabled
                )
            );
        }

        cameraRemotaAtiva() {
            if (this.cameraRemotaInformada === false)
                return false;

            return Boolean(
                this.remoto?.getVideoTracks().some(t =>
                    t.readyState === 'live' && !t.muted
                )
            );
        }

        async camera(ativa) {
            const pc = this.pc;
            const chamada = this.chamada;
            const geracao = this.geracao;
            const fluxoLocal = this.local;

            if (
                this.alterandoCamera ||
                !pc ||
                !fluxoLocal ||
                chamada?.status !== 'aceita' ||
                pc.connectionState !== 'connected'
            ) {
                throw new Error(
                    'Aguarde a conexao da chamada.'
                );
            }

            const canal = pc.getTransceivers().find(t =>
                t.receiver.track.kind === 'video' &&
                !t.stopped &&
                ['sendrecv', 'sendonly'].includes(
                    t.currentDirection
                )
            );

            if (!canal) {
                throw new Error(
                    'Canal de video indisponivel.'
                );
            }

            this.alterandoCamera = true;

            const contextoValido = () =>
                this.pc === pc &&
                this.geracao === geracao &&
                this.local === fluxoLocal &&
                this.chamada?.id_chamada ===
                    chamada.id_chamada &&
                this.chamada?.status === 'aceita' &&
                this.credencial === token();

            let novaTrack = null;

            try {
                if (!ativa) {
                    // Release the physical camera.

                    await canal.sender.replaceTrack(null);

                    if (!contextoValido()) return;

                    fluxoLocal.getVideoTracks()
                        .forEach(t => {
                            fluxoLocal.removeTrack(t);
                            t.stop();
                        });

                } else {
                    const atual = fluxoLocal
                        .getVideoTracks()
                        .find(t => t.readyState === 'live');

                    if (atual) {
                        atual.enabled = true;

                        if (canal.sender.track !== atual)
                            await canal.sender.replaceTrack(
                                atual
                            );

                    } else {
                        const captura =
                            await navigator.mediaDevices
                                .getUserMedia({
                                    audio: false,
                                    video: {
                                        width: {
                                            ideal: 640
                                        },
                                        height: {
                                            ideal: 480
                                        },
                                        facingMode:
                                            this.ladoCamera || 'user'
                                    }
                                });

                        novaTrack =
                            captura.getVideoTracks()[0];

                        if (!novaTrack) {
                            captura.getTracks()
                                .forEach(t => t.stop());

                            throw new Error(
                                'Camera indisponivel.'
                            );
                        }

                        if (!contextoValido()) return;

                        await canal.sender.replaceTrack(
                            novaTrack
                        );

                        if (!contextoValido()) return;

                        fluxoLocal.getVideoTracks()
                            .forEach(t => {
                                fluxoLocal.removeTrack(t);
                                t.stop();
                            });

                        fluxoLocal.addTrack(novaTrack);

                        novaTrack.addEventListener(
                            'ended',
                            () => {
                                if (contextoValido()) {
                                    this.publicarEstadoMidia();
                                    this.emitir('midia');
                                }
                            }
                        );

                        novaTrack = null;
                    }
                }

                if (!contextoValido()) return;

                this.emitir('local', {
                    stream: fluxoLocal
                });

                this.publicarEstadoMidia();
                this.emitir('midia');

            } finally {
                novaTrack?.stop();

                if (geracao === this.geracao)
                    this.alterandoCamera = false;
            }
        }

        // V44.07 - SWITCH CAMERA

        async alternarCamera() {
            const pc = this.pc;
            const chamada = this.chamada;
            const fluxo = this.local;
            const geracao = this.geracao;

            if (
                this.alterandoCamera ||
                chamada?.tipo !== 'video' ||
                chamada.status !== 'aceita' ||
                pc?.connectionState !== 'connected' ||
                !this.cameraLocalAtiva()
            ) return;

            const anterior = fluxo.getVideoTracks()
                .find(t => t.readyState === 'live' && t.enabled);

            const canal = pc.getTransceivers().find(t =>
                t.sender.track === anterior &&
                !t.stopped
            );

            if (!anterior || !canal)
                throw new Error('Camera indisponivel.');

            const configuracao = anterior.getSettings();

            const ladoAnterior = configuracao.facingMode ||
                this.ladoCamera || 'user';

            const destino = ladoAnterior === 'environment'
                ? 'user' : 'environment';

            const valido = () =>
                this.pc === pc &&
                this.geracao === geracao &&
                this.local === fluxo &&
                this.chamada?.id_chamada === chamada.id_chamada &&
                this.chamada?.status === 'aceita' &&
                pc.connectionState === 'connected' &&
                this.credencial === token();

            const capturar = async lado => {
                const stream = await navigator.mediaDevices
                    .getUserMedia({
                        audio: false,
                        video: {
                            facingMode: { exact: lado },
                            width: { ideal: 640 },
                            height: { ideal: 480 }
                        }
                    });

                const track = stream.getVideoTracks()[0];

                stream.getTracks()
                    .filter(t => t !== track)
                    .forEach(t => t.stop());

                if (!track)
                    throw new Error('Camera indisponivel.');

                return track;
            };

            this.alterandoCamera = true;

            let nova = null;
            let liberouAnterior = false;

            try {
                try {
                    nova = await capturar(destino);
                } catch (erro) {
                    if (!valido()) return;

                    if (![
                        'NotReadableError',
                        'AbortError'
                    ].includes(erro.name)) throw erro;

                    // Alguns celulares nao permitem
                    // duas cameras abertas simultaneamente.

                    anterior.stop();
                    liberouAnterior = true;

                    nova = await capturar(destino);
                }

                if (!valido()) return;

                await canal.sender.replaceTrack(nova);

                if (!valido()) return;

                fluxo.removeTrack(anterior);
                anterior.stop();

                fluxo.addTrack(nova);

                this.ladoCamera = destino;

                nova.addEventListener('ended', () => {
                    if (valido()) {
                        this.publicarEstadoMidia();
                        this.emitir('midia');
                    }
                });

                nova = null;

            } catch (erro) {
                nova?.stop();
                nova = null;

                if (valido() && liberouAnterior) {
                    try {
                        nova = await capturar(ladoAnterior);

                        if (!valido()) return;

                        await canal.sender.replaceTrack(nova);

                        if (!valido()) return;

                        fluxo.removeTrack(anterior);
                        fluxo.addTrack(nova);

                        nova = null;

                    } catch (_) {
                        if (valido()) {
                            await canal.sender
                                .replaceTrack(null)
                                .catch(() => {});

                            fluxo.removeTrack(anterior);
                        }
                    }
                }

                throw new Error(
                    'Nao foi possivel alternar a camera.'
                );

            } finally {
                nova?.stop();

                if (this.geracao === geracao) {
                    this.alterandoCamera = false;

                    this.emitir('local', {
                        stream: fluxo
                    });

                    this.publicarEstadoMidia();
                    this.emitir('midia');
                }
            }
        }

        duracao() {
            return this.conectadaEm
                ? Math.floor(
                    (Date.now() - this.conectadaEm) / 1000
                )
                : 0;
        }

        limpar() {
            this.geracao++;
            this.ladoCamera = 'user';

            if (this.canalMidia) {
                this.canalMidia.onopen = null;
                this.canalMidia.onmessage = null;
                this.canalMidia.close();
            }

            this.canalMidia = null;
            this.cameraRemotaInformada = null;
            this.alterandoCamera = false;

            clearTimeout(this.limiteConexao);
            clearTimeout(this.limiteDesconexao);

            this.limiteConexao = null;
            this.limiteDesconexao = null;

            if (this.pc) {
                this.pc.ontrack = null;
                this.pc.onicecandidate = null;
                this.pc.onconnectionstatechange = null;

                this.pc.close();
            }

            this.local?.getTracks()
                .forEach(t => t.stop());

            this.remoto?.getTracks()
                .forEach(t => t.stop());

            this.pc = null;
            this.local = null;
            this.remoto = null;

            this.chamada = null;
            this.credencial = null;

            this.ultimoSinal = 0;
            this.candidatosPendentes = [];

            this.conectadaEm = null;
            this.falhas = 0;

            this.emitir('limpeza');
        }

        ativar() {
            if (this.timer) return;

            // V25.9 - ACTIVATION EVENTS

            // V48: acelerar somente a negociacao inicial, sem sobrepor consultas.
            const ciclo = async () => {
                const atual = this.timer;
                if (atual === null) return;
                try {
                    await this.sincronizar();
                } finally {
                    if (this.timer === atual) {
                        const negociando = this.chamada &&
                            (this.chamada.status === 'chamando' ||
                             (this.chamada.status === 'aceita' &&
                              this.pc?.connectionState !== 'connected'));
                        this.timer = setTimeout(ciclo, negociando ? 500 : 2000);
                    }
                }
            };
            this.timer = setTimeout(ciclo, 0);

            this.emitir('ativacao');
        }

        desativar() {
            clearTimeout(this.timer);
            this.timer = null;

            this.limpar();
        }
    }

    const motor = new MotorChamadas();

    window.EasyInternChamadas = motor;

    window.addEventListener('storage', () => {
        if (
            motor.credencial &&
            motor.credencial !== token()
        ) {
            motor.limpar();
        }
    });

    window.addEventListener('pagehide', () => {
        motor.desativar();
    });
})();
