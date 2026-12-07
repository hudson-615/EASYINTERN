(() => {
    "use strict";

    const el = id => document.getElementById(id);
    const secao = el("section-chat");

    if (!secao) return;

    const BASE = "/api/chat";

    let conversa = null;
    let mensagens = [];
    let socket = null;
    let timer = null;
    let enviando = false;
    let atualizando = false;
    let versao = 0;
    let pendente = null;
    let pagina = 1;
    let carregandoInicial = false;
    let carregandoAnteriores = false;
    let carregandoConversas = false;
    let sessaoAtual = token();
    let ultimaLeitura = new Map();
    let conversasCarregadas = new Map();
    let mensagensPendentes = new Map();
    let geracaoSessao = 0;
    let paginaSuspensa = false;

    function token() {
        return localStorage.getItem("easyintern_token")
            || localStorage.getItem("ag_token");
    }

    function visivel() {
        return !el("em-recruiter-panel")?.hidden
            && secao.classList.contains("active")
            && secao.getClientRects().length > 0
            && document.visibilityState === "visible";
    }

    function aviso(texto = "") {
        const elemento = el("chat-aviso");
        if (elemento.getAttribute("role") !== "status") elemento.setAttribute("role", "status");
        if (elemento.getAttribute("aria-live") !== "polite") elemento.setAttribute("aria-live", "polite");
        if (elemento.textContent !== texto) elemento.textContent = texto;
    }

    async function api(caminho, metodo = "GET", dados = null) {
        const credencial = token();
        const geracao = geracaoSessao;

        if (!credencial) {
            throw new Error("Sessão indisponível.");
        }

        const opcoes = {
            method: metodo,
            cache: "no-store",
            headers: {
                Authorization: `Bearer ${credencial}`,
                "Content-Type": "application/json"
            }
        };

        if (dados !== null) {
            opcoes.body = JSON.stringify(dados);
        }

        const resposta = await fetch(BASE + caminho, opcoes);

        if (!resposta.ok) {
            if (resposta.status === 401) {
                const erro = new Error("Sessão expirada. Faça login novamente.");
                erro.status = 401;
                throw erro;
            }

            const corpo = await resposta.json().catch(() => ({}));

            const detalhe = corpo.detail;

            const mensagem = typeof detalhe === "string"
                ? detalhe
                : Array.isArray(detalhe)
                    ? [...new Set(detalhe
                        .map(item => item?.msg)
                        .filter(msg => typeof msg === "string" && msg))]
                        .join("\n")
                    : "";

            throw new Error(
                mensagem || `Opera\u00e7\u00e3o indispon\u00edvel (${resposta.status}).`
            );
        }

        const resultado = await resposta.json();

        if (credencial !== token() || geracao !== geracaoSessao) {
            throw new Error("Sessao alterada.");
        }

        return resultado;
    }

    function podeEnviar() {
        return conversa
            && !carregandoInicial
            && conversa.status === "Aberto"
            && !conversa.expirado
            && conversa.status_candidatura !== "Reprovado";
    }

    function atualizarControles() {
        const permitido = podeEnviar();
        const valores = [["chat-form", "hidden", !conversa],
            ["chat-conteudo", "disabled", !permitido],
            ["chat-enviar", "disabled", !permitido || enviando],
            ["chat-bloquear", "disabled", !permitido],
            ["chat-encerrar", "disabled", !conversa || conversa.status === "Encerrado"]];
        for (const [id, prop, valor] of valores) {
            const elemento = el(id);
            if (elemento[prop] !== valor) elemento[prop] = valor;
        }
    }

    function atualizarCabecalho() {
        if (!conversa) return;

        const nome = conversa.participante_nome || "Conversa";
        if (el("chat-nome").textContent !== nome) el("chat-nome").textContent = nome;

        const estadoConversa = el("chat-status");

        const texto = conversa.expirado ? "Conversa expirada" : conversa.status;
        const estado = conversa.expirado ? "expirada" : conversa.status;
        if (estadoConversa.textContent !== texto) estadoConversa.textContent = texto;
        if (estadoConversa.dataset.mcEstadoConversa !== estado)
            estadoConversa.dataset.mcEstadoConversa = estado;

        // V54.04: history follows the same closed-conversation policy as the API.
        const form = el("chat-form");
        const indisponivel = conversa.status !== "Aberto" || Boolean(conversa.expirado) || conversa.status_candidatura === "Reprovado";
        const valorHistorico = String(indisponivel);
        if (form.dataset.mcHistoricoIndisponivel !== valorHistorico)
            form.dataset.mcHistoricoIndisponivel = valorHistorico;
        if (indisponivel) {
            const painel = el("chat-mensagens");
            const registros = painel.querySelectorAll('.mc-call-history');
            registros.forEach(no => no.remove());
            if (registros.length) window.EasyInternLinhaTempoV51?.(painel);
        }
        atualizarControles();
    }


    function dataUtcV47(valor) {
        if (typeof valor !== "string") return new Date(NaN);
        const texto = valor.trim().replace(" ", "T");
        // MySQL returns UTC wall-clock values without an offset in production.
        const semFuso = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?$/.test(texto);
        return new Date(semFuso ? texto + "Z" : texto);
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
        const cred = token();
        if (cred !== donoListaOtimistaV52) {
            confirmadasListaV52.clear(); chamadasListaV52.clear();
            donoListaOtimistaV52 = cred;
        }
        return cred;
    }
    function redesenharV52() {
        if (!validarOtimismoV52()) return;
        assinaturaConversas = null; renderizarConversas([...conversasCarregadas.values()]);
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
        if (!validarOtimismoV52() || chamada?.modalidade !== 'empresa' || !Number.isSafeInteger(Number(chamada.id_chat))) return;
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
        if (fase !== 'pendente') void carregarConversas().catch(() => {});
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

    let assinaturaConversas = null;
    function selecionarListaV48() {
        el("chat-conversas").querySelectorAll("button[data-mc-chat-id]").forEach(botao => {
            const valor = String(Boolean(conversa && String(conversa.id_chat) === botao.dataset.mcChatId));
            if (botao.getAttribute("aria-pressed") !== valor) botao.setAttribute("aria-pressed", valor);
        });
    }
    function renderizarConversas(items, anexar = false) {
        const lista = el("chat-conversas");
        if (conversa?.id_chat && !items.some(c => String(c.id_chat) === String(conversa.id_chat)) &&
            filaV47.some(e => String(e.id) === String(conversa.id_chat) && !e.falhou)) items = [...items, conversa];
        const assinatura = JSON.stringify([geracaoSessao, new Date().toDateString(), items]);
        if (!anexar && assinatura === assinaturaConversas && lista.hasChildNodes()) {
            selecionarListaV48();
            return;
        }
        assinaturaConversas = anexar ? null : assinatura;

        const existentes = new Map([...lista.querySelectorAll(':scope > button[data-mc-chat-id]')].map(b => [b.dataset.mcChatId, b]));
        const desejados = anexar ? [...lista.children] : [];
        const posicao = lista.scrollTop;

        if (!items.length && !anexar) {
            lista.textContent = "Nenhuma conversa iniciada.";
            return;
        }

        items = [...items].sort((a,b) => {
            const tempo = item => dataUtcV47(atividadeV51(item).data || item.criado_em).getTime() || 0;
            return tempo(b) - tempo(a) || Number(b.id_chat) - Number(a.id_chat);
        });
        for (const item of items) {
            const atividade = atividadeV51(item);
            const existente = existentes.get(String(item.id_chat));
            const botao = existente || document.createElement("button");
            const campo = (tag, classe = '') => {
                let no = botao.querySelector(':scope > ' + tag + (classe ? '.' + classe : ''));
                if (!no) { no = document.createElement(tag); no.className = classe; botao.append(no); }
                return no;
            };
            const nome = campo('strong');
            const vaga = campo('small', 'mc-list-context');

            botao.type = "button";
            botao.classList.add("ei-chat-conversa");
            botao.dataset.mcChatId = String(item.id_chat);

            botao.dataset.mcVagaId =
                String(item.id_vaga || '');

            botao.dataset.mcModalidade =
                item.vaga_modalidade || '';

            botao.dataset.mcNivel =
                item.vaga_nivel || '';

            const selecionadoV51 = String(String(conversa?.id_chat) === String(item.id_chat));
            if (botao.getAttribute("aria-pressed") !== selecionadoV51)
                botao.setAttribute("aria-pressed", selecionadoV51);

            const escrever = (no, texto) => { if (no.textContent !== texto) no.textContent = texto; };
            escrever(nome, item.participante_nome || "Participante");
            escrever(vaga, item.vaga_titulo || "");
            botao.dataset.mcUnread = String(item.nao_lidas || 0);
            const previa = campo('small', 'mc-preview');
            escrever(previa, atividade.pendente ? "Enviando: " + atividade.texto : atividade.texto || "Nenhuma mensagem");
            const hora = campo('time', 'mc-list-time');
            escrever(hora, mcHorario(atividade.data));
            if (hora.title !== (atividade.data || '')) hora.title = atividade.data || '';

            // V37.3 - IMMEDIATE PRESENCE

            const rotulosPresenca = {
                online: 'Online',
                ausente: 'Ausente',
                offline: 'Offline'
            };

            if (Object.hasOwn(rotulosPresenca, item.presenca)) {
                const ponto = botao.querySelector(":scope > .mc-list-presence") || document.createElement("span");

                if (ponto.className !== "mc-list-presence") ponto.className = "mc-list-presence";
                if (ponto.dataset.estado !== item.presenca) ponto.dataset.estado = item.presenca;
                if (ponto.title !== rotulosPresenca[item.presenca]) ponto.title = rotulosPresenca[item.presenca];
                if (ponto.getAttribute("role") !== "img") ponto.setAttribute("role", "img");
                if (ponto.getAttribute("aria-label") !== ponto.title) ponto.setAttribute("aria-label", ponto.title);

                if (!ponto.parentNode) botao.append(ponto);
            } else {
                botao.querySelector(":scope > .mc-list-presence")?.remove();
            }

            if (!existente) prepararV47(botao, item.id_chat);
            botao.onclick = () => {
                verificarSessao();
                if (!botao.isConnected) return;
                if (conversa && String(conversa.id_chat) === String(item.id_chat) && !carregandoInicial && mensagens.length) return;
                if (conversa && String(conversa.id_chat) === String(item.id_chat) && carregandoInicial) return;
                abrirConversa(item).catch(e => aviso(e.message));
            };

            if (!desejados.includes(botao)) desejados.push(botao);
        }
        const manter = new Set(desejados);
        for (const no of [...lista.childNodes]) if (!manter.has(no)) no.remove();
        let cursor = lista.firstChild;
        for (const no of desejados) {
            if (no !== cursor) lista.insertBefore(no, cursor);
            cursor = no.nextSibling;
        }
        lista.scrollTop = posicao;
    }

    let listaProntaEmpV48 = false;
    let timerListaEmpV48 = null;
    async function carregarConversas(proxima = false) {
        verificarSessao();
        if (!token() || paginaSuspensa || carregandoConversas) return;

        carregandoConversas = true;
        const geracao = geracaoSessao;
        const botao = el("chat-mais-conversas");
        botao.disabled = true;

        try {
            const alvo = proxima ? pagina + 1 : 1;

            const dados = await api(
                `/conversas?pagina=${alvo}&limite=20`
            );

            if (geracao !== geracaoSessao) return;

            if (!proxima && pagina === 1) {
                conversasCarregadas.clear();
            }

            for (const item of dados.items) {
                conversasCarregadas.set(item.id_chat, item);
            }

            if (proxima) pagina = alvo;

            if (conversa) {
                const atual = dados.items.find(
                    item => item.id_chat === conversa.id_chat
                );

                if (atual) {
                    conversa = atual;
                    atualizarCabecalho();
                }
            }

            renderizarConversas([...conversasCarregadas.values()]);
            if (!proxima) aquecerPrimeiraConversaV56();
            listaProntaEmpV48 = true;

            if (proxima || pagina === 1) {
                botao.hidden = !dados.tem_proxima;
            }

        } finally {
            carregandoConversas = false;
            botao.disabled = false;
        }
    }

    function unirMensagens(anteriores, novas) {
        const unicas = new Map();

        for (const item of [...anteriores, ...novas]) {
            unicas.set(Number(item.id_mensagem), item);
        }

        return [...unicas.values()].sort(
            (a, b) => Number(a.id_mensagem) - Number(b.id_mensagem)
        );
    }

    // V39.5 - REAL READ INDICATORS

    function atualizarIndicadorLeitura(bloco, mensagem) {
        if (!mensagem.minha) return;

        const horario = bloco.querySelector('time');

        if (!horario) return;

        let indicador = horario.querySelector('.mc-read-receipt');

        if (!indicador) {
            indicador = document.createElement('i');
            horario.append(indicador);
        }

        const lida = mensagem.lida === true ||
            mensagem.lida === 1;

        const classe = lida
            ? 'bi bi-check2-all mc-read-receipt mc-read-confirmed'
            : 'bi bi-check2 mc-read-receipt';
        const titulo = lida ? 'Mensagem lida' : 'Mensagem enviada';
        if (indicador.className !== classe) indicador.className = classe;
        if (indicador.title !== titulo) indicador.title = titulo;
        if (indicador.getAttribute('role') !== 'img') indicador.setAttribute('role', 'img');
        if (indicador.getAttribute('aria-label') !== titulo) indicador.setAttribute('aria-label', titulo);
    }

    function sincronizarLeituras(dados) {
        const limite = Number(
            dados.ultimo_lido_destinatario
        );

        if (!Number.isSafeInteger(limite) || limite < 0)
            return;

        const painel = el("chat-mensagens");

        const blocos = new Map(
            [...painel.querySelectorAll(
                '.ei-chat-mensagem.minha[data-mc-message-id]'
            )].map(bloco => [
                Number(bloco.dataset.mcMessageId), bloco
            ])
        );

        for (const mensagem of mensagens) {
            if (!mensagem.minha) continue;

            const id = Number(mensagem.id_mensagem);

            if (id <= limite)
                mensagem.lida = true;

            const bloco = blocos.get(id);

            if (bloco)
                atualizarIndicadorLeitura(bloco, mensagem);
        }
    }

    let escopoRenderV47 = null;
    const assinaturaBalaoV47 = new WeakMap();
    function renderizarMensagens(rolar = true) {
        const painel = el("chat-mensagens");

        const escopo = {sessao: token(), id: conversa?.id_chat};
        if (!escopo.sessao || !escopoRenderV47 || escopoRenderV47.sessao !== escopo.sessao || escopoRenderV47.id !== escopo.id) {
            painel.replaceChildren();
        }
        escopoRenderV47 = escopo;
        const existentes = new Map([...painel.children].filter(b => b.dataset.mcMessageId).map(b => [b.dataset.mcMessageId,b]));
        const datas = new Map([...painel.children].filter(b => b.dataset.v47Dia).map(b => [b.dataset.v47Dia,b]));
        const desejados = [];

        if (!mensagens.length) {
            if (painel.querySelector(':scope > .mc-call-history') && window.EasyInternLinhaTempoV51) {
                window.EasyInternLinhaTempoV51(painel, []);
                mostrarFilaV47();
                return;
            }
            painel.textContent = "Nenhuma mensagem nesta conversa.";
            mostrarFilaV47();
            return;
        }

        // MURILO - CHAT DATE SEPARATORS

        let ultimoDia = "";
        const hoje = new Date();
        const ontem = new Date(hoje);
        ontem.setDate(ontem.getDate() - 1);
        const diaHoje = hoje.toLocaleDateString("pt-BR");
        const diaOntem = ontem.toLocaleDateString("pt-BR");

        for (const mensagem of mensagens) {
            const dataMensagem = dataUtcV47(mensagem.enviada_em);

            if (!Number.isNaN(dataMensagem.getTime())) {
                const dia = dataMensagem.toLocaleDateString("pt-BR");

                if (dia !== ultimoDia) {
                    ultimoDia = dia;

                    const separador = datas.get(dia) || document.createElement("div");
                    const etiqueta = separador.firstElementChild || document.createElement("span");
                    separador.dataset.v47Dia = dia;

                    separador.className = "mc-date";

                    // V42.17A - BUSINESS DATE LABELS

                    const rotulo = dia === diaHoje ? "Hoje" : dia === diaOntem ? "Ontem" : dia;

                    if (etiqueta.textContent !== rotulo) etiqueta.textContent = rotulo;
                    if (!etiqueta.parentNode) separador.append(etiqueta);
                    desejados.push(separador);
                }
            }

            const chave = String(mensagem.id_mensagem);
            const assinatura = JSON.stringify([mensagem.conteudo || '', mensagem.enviada_em || '', Boolean(mensagem.minha)]);
            const existente = existentes.get(chave);
            if (existente && assinaturaBalaoV47.get(existente) === assinatura) {
                atualizarIndicadorLeitura(existente, mensagem);
                desejados.push(existente);
                continue;
            }
            const recuperado = recuperarBalaoV47(mensagem);
            if (recuperado) {
                assinaturaBalaoV47.set(recuperado, assinatura);
                desejados.push(recuperado);
                continue;
            }
            const bloco = document.createElement("div");
            assinaturaBalaoV47.set(bloco, assinatura);
            const texto = document.createElement("div");
            const horario = document.createElement("time");

            bloco.className = "ei-chat-mensagem"
                + (mensagem.minha ? " minha" : "");

            bloco.dataset.mcMessageId =
                String(mensagem.id_mensagem);

            bloco.dataset.mcTimestamp =
                String(mensagem.enviada_em || '');

            texto.textContent = mensagem.conteudo || "";

            const data = dataUtcV47(mensagem.enviada_em);

            horario.textContent = Number.isNaN(data.getTime())
                ? ""
                : data.toLocaleString("pt-BR");

            bloco.append(texto, horario);
            atualizarIndicadorLeitura(bloco, mensagem);
            desejados.push(bloco);
        }

        // Reconcile in place: retain decoded photos and existing message nodes.
        if (window.EasyInternLinhaTempoV51) {
            window.EasyInternLinhaTempoV51(painel, desejados.filter(no => no.dataset.mcMessageId));
            mostrarFilaV47();
            if (rolar) painel.scrollTop = painel.scrollHeight;
            return;
        }
        const manter = new Set(desejados);
        for (const no of [...painel.childNodes]) if (!manter.has(no) && !no.dataset?.v47Pending) no.remove();
        let cursor = painel.firstChild;
        for (const no of desejados) {
            if (no !== cursor) painel.insertBefore(no, cursor);
            cursor = no.nextSibling;
        }
        mostrarFilaV47();
        if (rolar) {
            painel.scrollTop = painel.scrollHeight;
        }
    }

    async function registrarLeitura(id, ultimo) {
        if (!ultimo || !visivel() || conversa?.id_chat !== id) return;

        if (Number(ultimo) <= (ultimaLeitura.get(id) || 0)) return;

        const anterior = ultimaLeitura.get(id) || 0;
        ultimaLeitura.set(id, Number(ultimo));

        try {
            await api(
                `/conversas/${id}/leitura?ate_id=${ultimo}`,
                "PATCH"
            );
        } catch (erro) {
            if (ultimaLeitura.get(id) === Number(ultimo)) {
                ultimaLeitura.set(id, anterior);
            }
            throw erro;
        }
    }

    // V47.01: short-lived, session-scoped message previews (memory only).
    const cacheV47 = new Map();
    const consultasMensagensV56 = new Map();
    let prefetchInicialV56 = null;
    // V53: bounded render cache, only for the same authenticated session.
    const nosV53 = new Map();
    function guardarNosV53(id, painel) {
        if (!id || !validarCacheV47()) return;
        const chave = String(id);
        const nos = [...painel.children].filter(no => no.matches('.ei-chat-mensagem[data-mc-message-id]') && !no.querySelector('img, .mc-file-card, [data-v47-pending]')).slice(-50);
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
            consultasMensagensV56.clear();
            prefetchInicialV56 = null;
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
    // V56: a click adopts the same request already started by pointer/focus prefetch.
    function consultarMensagensV56(id, credencial = token()) {
        if (!id || !credencial || credencial !== token())
            return Promise.reject(new Error("Sessão alterada."));
        const chave = String(credencial) + ':' + String(id);
        const existente = consultasMensagensV56.get(chave);
        if (existente) return existente;
        const tarefa = api(`/conversas/${id}/mensagens?limite=50`)
            .then(dados => {
                if (credencial === token()) gravarCacheV47(id, dados, credencial);
                return dados;
            })
            .finally(() => {
                if (consultasMensagensV56.get(chave) === tarefa)
                    consultasMensagensV56.delete(chave);
            });
        consultasMensagensV56.set(chave, tarefa);
        return tarefa;
    }
    function aquecerPrimeiraConversaV56() {
        if (!visivel() || conversa) return;
        const botao = el("chat-conversas")?.querySelector("button[data-mc-chat-id]");
        const id = Number(botao?.dataset.mcChatId || 0);
        const credencial = validarCacheV47();
        if (!id || !credencial) return;
        const chave = credencial + ':' + id;
        if (prefetchInicialV56 === chave || prefetchV47Ativo || lerCacheV47(id)) return;
        prefetchInicialV56 = chave;
        setTimeout(() => {
            if (credencial !== token() || !visivel() || conversa ||
                !botao?.isConnected || prefetchV47Ativo || lerCacheV47(id)) return;
            prefetchV47Ativo = true;
            prefetchV47Ultimo = Date.now();
            void consultarMensagensV56(id, credencial)
                .catch(() => {})
                .finally(() => { prefetchV47Ativo = false; });
        }, 220);
    }
    // V47.02/V56: one speculative request at a time; it is reusable by the opening click.
    let prefetchV47Ativo = false;
    let prefetchV47Ultimo = 0;
    function prepararV47(botao, id) {
        if (!id) return;
        let timer = null;
        const cancelar = () => { clearTimeout(timer); timer = null; };
        const iniciar = () => {
            cancelar();
            if (!botao.isConnected || document.visibilityState !== 'visible' ||
                !visivel() || prefetchV47Ativo ||
                String(conversa?.id_chat) === String(id) ||
                Date.now() - prefetchV47Ultimo < 750 || lerCacheV47(id)) return;
            const credencial = validarCacheV47();
            if (!credencial) return;
            prefetchV47Ativo = true;
            prefetchV47Ultimo = Date.now();
            void consultarMensagensV56(id, credencial)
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
        cacheV47.clear(); consultasMensagensV56.clear(); prefetchInicialV56 = null;
        nosV53.clear(); estadoConversaV47.clear();
    });

    async function abrirConversa(item) {
        verificarSessao();
        if (conversa && !carregandoInicial) {
            salvarEstadoV47(conversa.id_chat, el("chat-conteudo"), el("chat-mensagens"));
            guardarNosV53(conversa.id_chat, el("chat-mensagens"));
        }
        const credencial = token();
        const previa = lerCacheV47(item.id_chat);
        const atual = ++versao;

        el("chat-form").mcLimparAnexo?.();
        conversa = item;
        el("chat-form").dataset.mcConversationId =
            String(item.id_chat);
        mensagens = previa ? unirMensagens([], previa.items) : [];
        carregandoInicial = true;
        pendente = mensagensPendentes.get(item.id_chat) || null;
        mostrarFilaV47();

        el("chat-conteudo").value = estadoConversaV47.get(String(item.id_chat))?.texto ?? pendente?.conteudo ?? "";
        el("chat-mais-mensagens").hidden = true;

        atualizarCabecalho();
        selecionarListaV48();
        window.EasyInternDetalhesV54?.('empresa');
        const historicoV54 = window.EasyInternPrepararHistoricoV54?.('empresa');
        const anexosV54 = window.EasyInternPrepararAnexosV54?.('empresa');
        const exibirPreviaV54 = Boolean(previa);
        if (!exibirPreviaV54) {
            el("chat-mensagens").textContent = "Carregando conversa...";
            atualizarControles();
        } else {
            if (recuperarNosV53(item.id_chat, el("chat-mensagens")))
                escopoRenderV47 = {sessao:credencial,id:item.id_chat};
            renderizarMensagens();
            historicoV54?.concluir();
            anexosV54?.concluir();
            window.EasyInternFinalizarVisualV54?.('empresa');
            restaurarPosicaoV47(item.id_chat, el("chat-mensagens"));
        }
        aviso();
        void window.EasyInternPerfilEmpresaV54?.();

        try {
            const dados = await consultarMensagensV56(item.id_chat, credencial);

            if (atual !== versao || credencial !== token()) return;

            const novas = unirMensagens([], dados.items);
            const mudou = JSON.stringify(mensagens) !== JSON.stringify(novas);
            mensagens = novas;
            if (!exibirPreviaV54 || mudou) {
                const painel = el("chat-mensagens");
                const distancia = painel.scrollHeight - painel.clientHeight - painel.scrollTop;
                renderizarMensagens(!exibirPreviaV54 || distancia < 100);
                if (exibirPreviaV54 && distancia >= 100) painel.scrollTop = Math.max(0, painel.scrollHeight - painel.clientHeight - distancia);
                else if (!exibirPreviaV54) restaurarPosicaoV47(item.id_chat, painel);
            }
            sincronizarLeituras(dados);
            historicoV54?.concluir();
            anexosV54?.concluir();
            window.EasyInternFinalizarVisualV54?.('empresa');
            if (!exibirPreviaV54) {
                try {
                    const preparo = anexosV54?.prepararImagens?.(dados.items);
                    if (preparo && typeof preparo.catch === "function") void preparo.catch(() => {});
                } catch (_) {}
                const painel = el("chat-mensagens");
                painel.scrollTop = painel.scrollHeight;
                restaurarPosicaoV47(item.id_chat, painel);
            }

            // The conversation is interactive as soon as its messages are painted.
            if (atual === versao) {
                carregandoInicial = false;
                atualizarControles();
            }
            el("chat-mais-mensagens").hidden = !dados.tem_mais;

            // Read receipts and list refresh are secondary; never hold the composer or first paint.
            void registrarLeitura(item.id_chat, dados.ultimo_id).catch(() => {});
            if (atual === versao) void carregarConversas().catch(() => {});

        } catch (erro) {
            cacheV47.delete(String(item.id_chat));
            nosV53.delete(String(item.id_chat));
            estadoConversaV47.delete(String(item.id_chat));
            if (atual === versao) {
                mensagens = [];
                renderizarMensagens();
            }
            throw erro;
        } finally {
            historicoV54?.cancelar();
            anexosV54?.cancelar();
            if (atual === versao) {
                carregandoInicial = false;
                atualizarControles();
            }
        }
    }

    async function atualizarMensagens() {
        if (!conversa || !visivel() || atualizando || carregandoInicial) return;

        atualizando = true;

        const id = conversa.id_chat;
        const atual = versao;

        try {
            let temMais = true;
            let alterou = false;
            let ultimaRespostaV51 = null;

            while (temMais) {
                const ultimo = mensagens.at(-1)?.id_mensagem || 0;

                const dados = await api(
                    `/conversas/${id}/mensagens?depois_de=${ultimo}&limite=100`
                );

                if (atual !== versao) return;

                if (dados.items.length) {
                    mensagens = unirMensagens(mensagens, dados.items);
                    alterou = true;
                }

                sincronizarLeituras(dados);
                ultimaRespostaV51 = dados;
                temMais = dados.tem_mais && dados.items.length > 0;
            }

            if (alterou) {
                const painel = el("chat-mensagens");
                const posicao = painel.scrollTop;
                const pertoDoFim = painel.scrollHeight - posicao - painel.clientHeight < 100;
                renderizarMensagens(pertoDoFim);
                if (!pertoDoFim) painel.scrollTop = posicao;
            }

            if (ultimaRespostaV51) {
                gravarCacheV47(id, {...ultimaRespostaV51, items: mensagens,
                    tem_mais: mensagens.length > 50 || !el("chat-mais-mensagens").hidden}, token());
            }

            if (mensagens.length) {
                await registrarLeitura(
                    id,
                    mensagens.at(-1).id_mensagem
                );
            }

        } finally {
            atualizando = false;
        }
    }

    async function carregarAnteriores() {
        if (!conversa || !mensagens.length || carregandoAnteriores || carregandoInicial) return;

        carregandoAnteriores = true;
        el("chat-mais-mensagens").disabled = true;

        try {

        const atual = versao;
        const id = conversa.id_chat;
        const primeiro = mensagens[0].id_mensagem;

        const dados = await api(
            `/conversas/${id}/mensagens?antes_de=${primeiro}&limite=50`
        );

        if (atual !== versao) return;

        const painel = el("chat-mensagens");
        const alturaAnterior = painel.scrollHeight;
        const posicaoAnterior = painel.scrollTop;

        mensagens = unirMensagens(dados.items, mensagens);
        sincronizarLeituras(dados);

        renderizarMensagens(false);

        painel.scrollTop = posicaoAnterior
            + painel.scrollHeight - alturaAnterior;

        el("chat-mais-mensagens").hidden = !dados.tem_mais;
        } finally {
            carregandoAnteriores = false;
            el("chat-mais-mensagens").disabled = false;
        }
    }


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
        if (donoFilaV47 !== token() || !m.minha) return null;
        const chave = chaveConfirmadaV47(conversa?.id_chat, m.id_mensagem);
        const item = confirmadasV47.get(chave);
        if (!item) return null;
        confirmadasV47.delete(chave);
        const no = item.no;
        if (!no) return null;
        delete no.dataset.v47Pending;
        no.removeAttribute('aria-busy');
        no.firstElementChild.textContent = m.conteudo || '';
        const horario = no.querySelector('time');
        const data = dataUtcV47(m.enviada_em);
        horario.textContent = Number.isNaN(data.getTime()) ? '' : data.toLocaleString('pt-BR');
        no.dataset.mcMessageId = String(m.id_mensagem);
        no.dataset.mcTimestamp = String(m.enviada_em || '');

        atualizarIndicadorLeitura(no, m);
        return no;
    }
    function mostrarFilaV47(rolar = false) {
        const cred = token();
        if (donoFilaV47 !== cred) { limparFilaV47(); donoFilaV47 = cred; }
        const painel = el("chat-mensagens");
        const id = conversa?.id_chat;
        if (!painel) return;
        const desejados = [...confirmadasV47.values(), ...filaV47.filter(item => !item.confirmada)]
            .filter(item => cred && id != null && String(item.id) === String(id));
        if (desejados.length && painel.textContent === "Nenhuma mensagem nesta conversa.") painel.replaceChildren();
        const manter = new Set(desejados.map(item => item.uuid_cliente));
        for (const no of painel.querySelectorAll(':scope > [data-v47-pending]')) {
            if (!manter.has(no.dataset.v47Pending)) no.remove();
        }
        for (const item of desejados) {
            if (item.confirmada && [...painel.children].some(no => no.dataset.mcMessageId === String(item.mid))) {
                item.no?.remove(); confirmadasV47.delete(chaveConfirmadaV47(item.id,item.mid)); continue;
            }
            if (!item.no) {
                const no = document.createElement('div'); no.className = 'ei-chat-mensagem minha';
                no.dataset.v47Pending = item.uuid_cliente;
                no.dataset.mcTimestamp = new Date(item.criado).toISOString();
                const texto = document.createElement('div'); texto.textContent = item.conteudo;
                const horario = document.createElement('time');
                horario.append(document.createTextNode(new Date(item.criado).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'}) + ' '));
                const estado = document.createElement('i'); estado.setAttribute('role','img'); horario.append(estado);
                const retry = document.createElement('button'); retry.type = 'button'; retry.textContent = 'Tentar novamente';
                retry.addEventListener('click', () => { if (donoFilaV47 !== token() || filaV47[0] !== item) return; item.falhou = false; mostrarFilaV47(); redesenharV52(); void processarFilaV47(); });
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
                if (!cred || cred !== token()) { limparFilaV47(); break; }
                let resultado;
                try { resultado = await api(`/conversas/${item.id}/mensagens`, "POST", {conteudo:item.conteudo,uuid_cliente:item.uuid_cliente}); }
                catch (erro) {
                    if (cred === token() && filaV47[0] === item) { item.falhou = true; mostrarFilaV47(); redesenharV52(); }
                    break;
                }
                if (cred !== token() || filaV47[0] !== item) break;
                confirmarListaV52(item, resultado);
                item.confirmada = true;
                item.mid = resultado?.id_mensagem;
                if (Number.isSafeInteger(Number(item.mid)) && Number(item.mid) > 0)
                    confirmadasV47.set(chaveConfirmadaV47(item.id,item.mid),item);
                mostrarFilaV47(); redesenharV52();
                try { if (String(conversa?.id_chat) === String(item.id)) await atualizarMensagens(); await carregarConversas(); } catch (_) { /* confirmed await api(`/conversas/${item.id}/mensagens`, "POST", {conteudo:item.conteudo,uuid_cliente:item.uuid_cliente}); must not be retried because refresh failed */ }
                if (cred !== token() || filaV47[0] !== item) break;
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
        el("chat-conteudo").value = '';
        mostrarFilaV47(true); redesenharV52(); void processarFilaV47(); return true;
    }
    window.addEventListener('storage', () => { if (donoFilaV47 !== token()) limparFilaV47(); });
    window.addEventListener('pagehide', limparFilaV47);
    new MutationObserver(() => mostrarFilaV47()).observe(el("chat-form"), {attributes:true,attributeFilter:['data-mc-conversation-id']});
    el("chat-form").addEventListener("submit", async evento => {
        evento.preventDefault();

        if (!podeEnviar() || enviando) return;
        aviso();

        const formAnexo = el("chat-form");

        if (
            formAnexo.dataset.mcAttachmentSelected === "1"
            && typeof formAnexo.mcEnviarAnexo === "function"
        ) {
            if (filaV47.length || filaRodandoV47) { aviso("Conclua os envios de texto antes de enviar anexos."); return; }
            const idAnexo = conversa.id_chat;
            const versaoAnexo = versao;
            const credencialAnexo = token();

            enviando = true;

            try {
                const sucesso = await formAnexo.mcEnviarAnexo(
                    idAnexo, credencialAnexo
                );

                if (
                    sucesso
                    && versaoAnexo === versao
                    && credencialAnexo === token()
                ) {
                    await atualizarMensagens();
                    await carregarConversas();
                }

            } catch (erro) {
                if (
                    versaoAnexo === versao
                    && credencialAnexo === token()
                ) {
                    aviso(erro.message);
                }

            } finally {
                enviando = false;
                atualizarControles();
            }

            return;
        }

        const conteudo = el("chat-conteudo").value.trim();
        if (!conteudo) return;
        if (!enfileirarV47(conversa.id_chat, conteudo)) aviso("Fila cheia ou sessão indisponível.");
    });


    function confirmarStatus(status) {
        return new Promise(resolve => {
            const bloquear = status === "bloqueado";
            const foco = document.activeElement;
            const dialog = document.createElement("dialog");

            dialog.className = "ei-chat-confirm-dialog";
            dialog.setAttribute("aria-labelledby", "ei-chat-confirm-title");
            dialog.setAttribute("aria-describedby", "ei-chat-confirm-description");

            dialog.innerHTML = `
                <form method="dialog">
                    <div class="ei-chat-confirm-icon">
                        <i class="bi ${bloquear ? 'bi-slash-circle' : 'bi-chat-left-text'}"></i>
                    </div>

                    <h2 id="ei-chat-confirm-title">
                        ${bloquear ? 'Bloquear conversa?' : 'Encerrar conversa?'}
                    </h2>

                    <p id="ei-chat-confirm-description">
                        ${bloquear
                            ? 'Confirme se deseja bloquear esta conversa.'
                            : 'Confirme se deseja encerrar esta conversa.'}
                    </p>

                    <div class="ei-chat-confirm-actions">
                        <button value="cancel" autofocus>Cancelar</button>

                        <button value="confirm"
                            class="${bloquear ? 'danger' : 'primary'}">
                            ${bloquear ? 'Bloquear' : 'Encerrar'}
                        </button>
                    </div>
                </form>
            `;

            document.body.append(dialog);

            dialog.addEventListener("close", () => {
                const confirmado = dialog.returnValue === "confirm";
                dialog.remove();
                foco?.focus();
                resolve(confirmado);
            }, { once: true });

            dialog.showModal();
        });
    }

    let alterandoStatus = false;

    async function alterarStatus(status) {
        if (!conversa || alterandoStatus) return;

        const id = conversa.id_chat;
        const sessao = token();

        alterandoStatus = true;

        try {
            if (!await confirmarStatus(status)) return;

            if (conversa?.id_chat !== id || token() !== sessao) return;

            const dados = await api(
                `/conversas/${id}/status`,
                "PATCH",
                { status }
            );

            if (conversa?.id_chat === id) {
                conversa.status = dados.status;
                atualizarCabecalho();
            }

            await carregarConversas();

            aviso(status === "bloqueado"
                ? "Conversa bloqueada com sucesso."
                : "Conversa encerrada com sucesso.");

        } catch (erro) {
            aviso(erro.message);
        } finally {
            alterandoStatus = false;
        }
    }

    // V46.03: single flight for polling and websocket events.
    let sincronizando = false;
    let sincronizacaoPendente = false;
    async function sincronizar() {
        verificarSessao();
        if (!token() || paginaSuspensa || !visivel()) return;
        if (sincronizando) {
            sincronizacaoPendente = true;
            return;
        }
        sincronizando = true;
        const geracao = geracaoSessao;
        try {
            await atualizarMensagens();
            if (geracao === geracaoSessao && visivel())
                await carregarConversas();
        } catch (erro) {
            if (geracao === geracaoSessao) aviso(erro.message);
        } finally {
            sincronizando = false;
            if (sincronizacaoPendente) {
                sincronizacaoPendente = false;
                if (!paginaSuspensa && visivel()) void sincronizar();
            }
        }
    }



    // EI2-UNIFIED-CHAT-COUNTER

    let totalEmpresarial = 0;
    let totalSocial = 0;

    window.addEventListener("ei2-social-unread", evento => {
        totalSocial = Math.max(0, Number(evento.detail) || 0);
        desenharBadge();
    });

    function atualizarBadge(quantidade) {
        totalEmpresarial = Math.max(0, Number(quantidade) || 0);
        desenharBadge();
    }

    // V39.1 - CHAT TAB COUNTERS

    function atualizarBadgeAba(id, quantidade) {
        const aba = document.getElementById(id);

        if (!aba) return;

        let badge = aba.querySelector(
            '.mc-tab-unread, .ei2-notif-tab-badge'
        );

        if (!badge) {
            badge = document.createElement('span');
            aba.append(badge);
        }

        badge.classList.add('mc-tab-unread');

        const total = Math.max(
            0, Number(quantidade) || 0
        );

        const texto = total > 99
            ? '99+'
            : String(total);

        if (badge.textContent !== texto)
            badge.textContent = texto;

        if (badge.hidden !== (total === 0)) badge.hidden = total === 0;
        const rotulo = total + ' mensagens nao lidas';
        if (badge.title !== rotulo) badge.title = rotulo;
        if (badge.getAttribute('aria-label') !== rotulo) badge.setAttribute('aria-label', rotulo);
    }

    function desenharBadge() {

        atualizarBadgeAba(
            'em-recruiters', totalEmpresarial
        );

        atualizarBadgeAba(
            'em-network', totalSocial
        );

        const quantidade = totalEmpresarial + totalSocial;

        const badge = el("badge-chat");
        const menu = el("btn-menu-toggle");

        const total = Math.max(0, Number(quantidade) || 0);
        const texto = total > 99 ? "99+" : String(total);

        if (badge.textContent !== texto) badge.textContent = texto;
        if (badge.hidden !== (total === 0)) badge.hidden = total === 0;

        const rotulo = `${texto} mensagens nao lidas`;
        if (badge.getAttribute("aria-label") !== rotulo) badge.setAttribute("aria-label", rotulo);

        if (menu) {
            let indicador = el("chat-menu-indicador");

            if (!indicador) {
                indicador = document.createElement("span");
                indicador.id = "chat-menu-indicador";
                indicador.hidden = true;

                menu.append(indicador);
            }

            if (indicador.textContent !== texto) indicador.textContent = texto;
            if (indicador.hidden !== (total === 0)) indicador.hidden = total === 0;

            if (indicador.getAttribute("aria-label") !== rotulo) indicador.setAttribute("aria-label", rotulo);
        }
    }

    let consultandoNotificacoes = false;
    let sessaoNotificacoesRejeitada = null;
    let repetirNotificacoesApos = 0;

    let ultimaConsultaPassivaV48 = 0;
    let sessaoConsultaPassivaV48 = null;
    function atualizarNotificacoesPassivasV48() {
        const cred = token();
        if (!cred || document.hidden || paginaSuspensa || consultandoNotificacoes) return;
        if (cred === sessaoConsultaPassivaV48 && Date.now() - ultimaConsultaPassivaV48 < 1500) return;
        return atualizarNotificacoes();
    }

    async function atualizarNotificacoes() {
        verificarSessao();

        if (!token() || consultandoNotificacoes || paginaSuspensa || document.hidden) return;

        const sessao = token();

        if (sessaoNotificacoesRejeitada === sessao &&
            Date.now() < repetirNotificacoesApos) return;

        consultandoNotificacoes = true;
        sessaoConsultaPassivaV48 = sessao;
        ultimaConsultaPassivaV48 = Date.now();

        try {
            const dados = await api("/contador");

            if (
                token() === sessao &&
                Number.isFinite(Number(dados.nao_lidas))
            ) {
                atualizarBadge(dados.nao_lidas);
            }

        } catch (erro) {
            if (erro.status === 401 && token() === sessao) {
                sessaoNotificacoesRejeitada = sessao;
                repetirNotificacoesApos = Date.now() + 60000;
            }
            // Preserva o ultimo contador em caso de falha.
        } finally {
            consultandoNotificacoes = false;
        }
    }

    function encerrarSocket() {
        clearTimeout(timer);
        timer = null;

        if (socket) {
            const anterior = socket;
            socket = null;
            anterior.onclose = null;
            anterior.onmessage = null;
            anterior.onopen = null;
            anterior.close();
        }
    }

    function verificarSessao() {
        const atual = token();

        if (atual === sessaoAtual) return;

        sessaoAtual = atual;
        totalSocial = 0;
        totalEmpresarial = 0;
        geracaoSessao++;
        versao++;

        encerrarSocket();

        el("chat-form").mcLimparAnexo?.();

        delete el("chat-form").dataset.mcConversationId;
        conversa = null;
        mensagens = [];
        pendente = null;
        pagina = 1;
        carregandoInicial = false;

        cacheV47.clear();
        nosV53.clear();
        estadoConversaV47.clear();
        mensagensPendentes.clear();
        limparFilaV47();
        conversasCarregadas.clear();
        listaProntaEmpV48 = false;
        ultimaLeitura.clear();

        el("chat-conversas").replaceChildren();
        assinaturaConversas = null;
        el("chat-mensagens").replaceChildren();
        el("chat-conteudo").value = "";
        el("chat-nome").textContent = "Conversa";
        el("chat-status").textContent = "";
        el("chat-mais-conversas").hidden = true;
        el("chat-mais-mensagens").hidden = true;

        atualizarBadge(0);
        atualizarControles();
        aviso();

        if (atual && !paginaSuspensa) conectar();
    }

    function conectar() {
        if (!token() || socket || paginaSuspensa) return;

        const credencial = token();

        const protocolo = location.protocol === "https:"
            ? "wss:" : "ws:";

        socket = new WebSocket(
            `${protocolo}//${location.host}${BASE}/ws`
        );

        const conexao = socket;

        socket.onopen = () => {
            if (socket !== conexao || token() !== credencial) return;
            conexao.send(JSON.stringify({ token: credencial }));
        };

        socket.onmessage = evento => {
            if (socket !== conexao || token() !== credencial) return;

            let dados;

            try {
                dados = JSON.parse(evento.data);
            } catch {
                return;
            }

            if (dados.evento === "CONECTADO") {
                el("chat-conexao").textContent = "Conectado";
            }

            if (dados.evento === "ATUALIZAR_CHAT") {
                // Notifications are capped and are not the unread-message count.
                atualizarNotificacoes();
                sincronizar();
            }
        };

        socket.onclose = evento => {
            if (socket !== conexao) return;
            socket = null;

            el("chat-conexao").textContent = "Desconectado";

            if (token() && !paginaSuspensa && evento.code !== 1008) {
                timer = setTimeout(conectar, 5000);
            }
        };
    }


    window.EasyInternChat = {
        async abrirPorId(idChat) {
            const id = Number(idChat);

            if (!Number.isSafeInteger(id) || id <= 0) {
                throw new Error("Conversa invalida.");
            }

            el("nav-chat").click();

            document.getElementById("ec-tab-chat")?.click();
            document.getElementById("em-recruiters")?.click();

            let paginaAtual = 1;

            while (true) {
                const dados = await api(
                    `/conversas?pagina=${paginaAtual}&limite=100`
                );

                const item = dados.items.find(
                    c => Number(c.id_chat) === id
                );

                if (item) {
                    await abrirConversa(item);
                    return;
                }

                if (!dados.tem_proxima || !dados.items.length) {
                    throw new Error("Conversa indisponivel.");
                }

                paginaAtual++;
            }
        },

        async iniciar(idCandidatura) {
            try {
                const dados = await api("/conversas", "POST", {
                    id_candidatura: Number(idCandidatura)
                });

                el("nav-chat").click();

                let item = null;
                let numeroPagina = 1;
                let temProxima = true;

                while (!item && temProxima) {
                    const lista = await api(
                        `/conversas?pagina=${numeroPagina}&limite=100`
                    );

                    item = lista.items.find(
                        c => c.id_chat === dados.id_chat
                    );

                    temProxima = Boolean(lista.tem_proxima)
                        && lista.items.length > 0;

                    numeroPagina++;
                }

                if (!item) {
                    throw new Error("Conversa não localizada na lista.");
                }

                await abrirConversa(item);

            } catch (erro) {
                window.alert(erro.message);
            }
        }
    };


    document.addEventListener("click", evento => {
        const botao = evento.target.closest(
            "[data-candidatura-chat]"
        );

        if (!botao) return;

        const id = Number(botao.dataset.candidaturaChat);

        if (!Number.isSafeInteger(id) || id <= 0) {
            window.alert("Candidatura invalida.");
            return;
        }

        window.EasyInternChat.iniciar(id);
    });

    el("nav-chat").addEventListener("click", () => {
        carregarConversas().catch(e => aviso(e.message));
        conectar();
    });

    el("chat-atualizar").addEventListener("click", sincronizar);

    el("chat-mais-conversas").addEventListener("click", () => {
        carregarConversas(true).catch(e => aviso(e.message));
    });

    el("chat-mais-mensagens").addEventListener("click", () => {
        carregarAnteriores().catch(e => aviso(e.message));
    });

    el("chat-bloquear").addEventListener("click", () => {
        alterarStatus("bloqueado").catch(e => aviso(e.message));
    });

    el("chat-encerrar").addEventListener("click", () => {
        alterarStatus("encerrado").catch(e => aviso(e.message));
    });

    window.addEventListener('ei-chat-aba-v53', e => { if (e.detail?.social === false) void sincronizar(); });
    document.addEventListener("visibilitychange", () => {
        if (!document.hidden) atualizarNotificacoesPassivasV48();
    });

    window.addEventListener("pagehide", () => {
        paginaSuspensa = true;
        encerrarSocket();
    });

    window.addEventListener("pageshow", () => {
        paginaSuspensa = false;
        verificarSessao();
        conectar();
        atualizarNotificacoes();
        sincronizar();
    });

    window.addEventListener("storage", verificarSessao);
    window.addEventListener("focus", atualizarNotificacoesPassivasV48);

    conectar();

    atualizarNotificacoes();

    setInterval(atualizarNotificacoesPassivasV48, 5000);

    setInterval(() => {
        if (!token()) {
            clearTimeout(timer);

            if (socket) socket.close();

            el("chat-form").mcLimparAnexo?.();

            delete el("chat-form").dataset.mcConversationId;
            conversa = null;
            mensagens = [];
            pendente = null;
            versao++;

            el("chat-conversas").replaceChildren();
            el("chat-mensagens").replaceChildren();
            el("chat-conteudo").value = "";
            atualizarBadge(0);

            atualizarControles();

            return;
        }

        sincronizar();
    }, 15000);


    /* MURILO V19 - AUTOLOAD CHAT */

    let chatVisivelAnterior = false;

    function carregarAoExibir() {
        const visivelAgora = visivel() && Boolean(token());

        if (visivelAgora && !chatVisivelAnterior) {
            chatVisivelAnterior = true;

            sincronizar();

            conectar();
        } else if (!visivelAgora) {
            chatVisivelAnterior = false;
        }
    }

    new MutationObserver(carregarAoExibir).observe(secao, {
        attributes: true,
        attributeFilter: ['class', 'hidden', 'style']
    });

    window.addEventListener('load', carregarAoExibir);
    window.addEventListener('pageshow', carregarAoExibir);

    document.addEventListener(
        'visibilitychange', carregarAoExibir
    );

    requestAnimationFrame(carregarAoExibir);

    // V48.22: warm the initial list after page load, without opening a chat.
    function prepararListaEmpV48() {
        verificarSessao();
        const cred = token();
        if (!cred || paginaSuspensa || document.hidden || listaProntaEmpV48 ||
            carregandoConversas || timerListaEmpV48 !== null) return;
        timerListaEmpV48 = setTimeout(() => {
            timerListaEmpV48 = null;
            if (cred !== token() || paginaSuspensa || document.hidden || listaProntaEmpV48) return;
            void carregarConversas().catch(() => {});
        }, 200);
    }
    if (document.readyState === 'complete') prepararListaEmpV48();
    else window.addEventListener('load', prepararListaEmpV48, {once: true});
    window.addEventListener('pageshow', prepararListaEmpV48);
    document.addEventListener('visibilitychange', prepararListaEmpV48);
    window.addEventListener('pagehide', () => {
        clearTimeout(timerListaEmpV48); timerListaEmpV48 = null;
    });

})();
