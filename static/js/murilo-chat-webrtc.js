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

            this.timer = null;

            this.limiteConexao = null;
            this.limiteDesconexao = null;

            this.falhas = 0;
            this.conectadaEm = null;
        }

        emitir(evento, detalhe = {}) {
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

        async capturar(tipo) {
            this.verificarSuporte();

            return navigator.mediaDevices.getUserMedia({
                audio: {
                    echoCancellation: true,
                    noiseSuppression: true
                },

                video: tipo === 'video'
                    ? {
                        width: { ideal: 640 },
                        height: { ideal: 480 },
                        facingMode: 'user'
                    }
                    : false
            });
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
            }
        }

        async acao(acao) {
            if (!this.chamada || this.enviandoAcao)
                return;

            this.enviandoAcao = true;

            const id = this.chamada.id_chamada;
            const geracao = this.geracao;

            try {
                const resultado = await this.api(
                    '/' + id,
                    'PATCH',
                    { acao }
                );

                if (geracao !== this.geracao)
                    return;

                this.emitir('estado', {
                    ...this.chamada,
                    status: resultado.status
                });

                this.limpar();

            } finally {
                this.enviandoAcao = false;
            }
        }

        async encerrar() {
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

                this.emitir('remoto', {
                    stream: this.remoto
                });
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
            if (this.processando || this.preparando)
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

                if (geracao !== this.geracao)
                    return;

                this.chamada = atual;

                this.emitir('estado', atual);

                if (ESTADOS_FINAIS.has(atual.status)) {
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

        camera(ativa) {
            this.local?.getVideoTracks()
                .forEach(t => {
                    t.enabled = Boolean(ativa);
                });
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

            this.timer = setInterval(
                () => this.sincronizar(),
                2000
            );

            this.sincronizar();

            this.emitir('ativacao');
        }

        desativar() {
            clearInterval(this.timer);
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
