(()=>{'use strict';
const panel=document.getElementById('ei-ai-panel'), launch=document.getElementById('ei-ai-launch'), input=document.getElementById('ei-ai-input'), send=document.getElementById('ei-ai-send'), status=document.getElementById('ei-ai-status'), log=document.getElementById('ei-ai-log');
// Configure somente depois de Gabriel confirmar o contrato da API.
const endpoint='/dashboard/api/candidato/ia/chat';
let candidaturaId=null;
let historico=[];
function registrarHistorico(papel,texto){
    historico.push({
        papel,
        texto:String(texto).slice(0,2000)
    });
    historico=historico.slice(-6);
}
function mudarContexto(id){
    if(candidaturaId!==id){
        historico=[];
        log.replaceChildren();
        candidaturaId=id;
    }
}
function toggle(open){panel.hidden=!open;launch.hidden=false;launch.style.display='';launch.setAttribute('aria-expanded',String(open));if(open){if(matchMedia('(max-width:600px)').matches)document.getElementById('ei-ai-close').focus({preventScroll:true});else input.focus({preventScroll:true});}else launch.focus({preventScroll:true});}
function append(text,role='assistant'){const p=document.createElement('p');p.dataset.role=role;p.textContent=text;log.append(p);document.getElementById('ei-ai-scroll').scrollTop=document.getElementById('ei-ai-scroll').scrollHeight;}
launch.addEventListener('click',()=>{if(!panel.hidden){toggle(false);return;} if(!send.disabled)mudarContexto(null);toggle(true);});
document.getElementById('ei-ai-close').addEventListener('click',()=>toggle(false));
panel.addEventListener('keydown',e=>{if(e.key==='Escape')toggle(false);});
document.addEventListener('click',e=>{const b=e.target.closest('[data-ai-candidatura]');if(!b)return;if(send.disabled){toggle(true);return;}mudarContexto(Number(b.dataset.aiCandidatura));input.value='Como posso melhorar minha compatibilidade com esta vaga?';toggle(true);});
document.querySelectorAll('#ei-ai-suggestions button').forEach(b=>b.addEventListener('click',()=>{input.value=b.textContent;input.focus();}));

async function consultarStream(body, atualizar, url=endpoint+'/stream') {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 150000);
    try {
        return await consultarStreamInterno(body, atualizar, url, controller.signal);
    } finally {
        clearTimeout(timer);
    }
}

async function consultarStreamInterno(body, atualizar, url, signal) {
    const token = getToken();

    const resposta = await fetch(url, {
        signal,
        method: 'POST',
        headers: {
            'Authorization': 'Bearer ' + token,
            'Content-Type': 'application/json',
            'Accept': 'application/x-ndjson, application/json'
        },
        body: JSON.stringify(body)
    });

    if (!resposta.ok) {
        if (resposta.status === 429) {
            throw new Error(
                'Sinho esta ocupado. Tente novamente mais tarde.'
            );
        }

        const mensagens = {
            401: 'Sua sessão expirou. Entre novamente.',
            403: 'Você não tem permissão para esta consulta.',
            404: 'A candidatura solicitada não está disponível.',
            422: 'Revise a pergunta e mantenha uma linguagem profissional.',
            503: 'Sinho está temporariamente indisponível.'
        };
        throw new Error(mensagens[resposta.status] ||
            'Consulta indisponível (HTTP ' + resposta.status + ').');
    }

    const tipo = resposta.headers.get('content-type') || '';

    if (tipo.includes('application/json')) {
        const data = await resposta.json();
        if (typeof data.resposta !== 'string') {
            throw new Error('Resposta inválida.');
        }
        atualizar(data.resposta);
        return data;
    }

    if (!resposta.body) {
        throw new Error('Streaming indisponível.');
    }

    const reader = resposta.body.getReader();
    const decoder = new TextDecoder();

    let buffer = '';
    let texto = '';
    let terminou = false;
    let metadados = {};
    const limiteTexto = 12000;
    const limiteLinha = 262144;

    function processar(linha) {
        if (!linha.trim()) return;
        if (linha.length > limiteLinha || terminou) {
            throw new Error('Resposta inv\u00e1lida ou acima do limite.');
        }

        const parte = JSON.parse(linha);

        if (parte.erro) throw new Error(parte.erro);

        if (typeof parte.texto === 'string') {
            if (texto.length + parte.texto.length > limiteTexto * 2) {
                throw new Error('Resposta acima do limite permitido.');
            }
            texto += parte.texto;
        }

        if (parte.fim) { terminou = true; metadados = parte; }
    }

    try {
        while (true) {
            const resultado = await reader.read();

            if (resultado.done) break;

            buffer += decoder.decode(
                resultado.value,
                {stream: true}
            );

            const linhas = buffer.split('\n');
            buffer = linhas.pop();
            if (buffer.length > limiteLinha) {
                throw new Error('Resposta acima do limite permitido.');
            }

            const anterior = texto;
            for (const linha of linhas) {
                processar(linha);
            }
            if (texto !== anterior) atualizar(texto);
        }

        buffer += decoder.decode();
        if (buffer.trim()) {
            const anterior = texto;
            processar(buffer);
            if (texto !== anterior) atualizar(texto);
        }

        if (!terminou || !texto.trim()) {
            throw new Error('Resposta incompleta.');
        }

        return {...metadados, resposta: texto};

    } finally {
        await reader.cancel().catch(() => {});
        reader.releaseLock();
    }
}

function mensagemFalhaSinho(erro) {
    if (erro?.name === 'AbortError' || erro?.name === 'TimeoutError') {
        return 'Sinho demorou para responder. Tente novamente.';
    }
    if (erro instanceof TypeError) return 'Falha de conexão. Tente novamente.';
    if (erro instanceof SyntaxError) return 'Resposta inválida. Tente novamente.';
    return erro?.message || 'Não foi possível consultar a IA.';
}

send.disabled=!endpoint;
document.getElementById('ei-ai-form').addEventListener('submit',async e=>{e.preventDefault();if(!endpoint||send.disabled)return;const pergunta=input.value.trim();if(!pergunta)return;send.disabled=true;
    append(pergunta,'user');
    input.value = '';
    status.textContent='Sinho está preparando sua resposta...';
    try{const balao=document.createElement('p');
    balao.dataset.role='assistant';
    balao.textContent='Preparando resposta...';
    log.append(balao);
    let data;
    try {
        data=await consultarStream(
            {mensagem:pergunta,id_candidatura:candidaturaId,historico},
            texto=>{
                balao.textContent=formatarRespostaSinho(texto);
                const scroll=document.getElementById('ei-ai-scroll');
                scroll.scrollTop=scroll.scrollHeight;
                status.textContent='Sinho está entregando a resposta...';
            }
        );
    } catch (erro) {
        balao.textContent='Resposta interrompida. Tente novamente.';
        throw erro;
    }if(typeof data?.resposta!=='string')throw new Error('Resposta inválida');balao.textContent=formatarRespostaSinho(data.resposta);
    registrarHistorico('user',pergunta);
    registrarHistorico('assistant',data.resposta);status.textContent='Respostas de IA podem conter erros.';} catch (erro) {
        if (!input.value.trim()) input.value = pergunta;
        status.textContent = mensagemFalhaSinho(erro);
    } finally {
        send.disabled = false;
    }
});

document.addEventListener('click', async e => {
    const button = e.target.closest('[data-ai-feedback]');
    if (!button) return;

    if (send.disabled) {
        toggle(true);
        return;
    }

    mudarContexto(Number(button.dataset.aiFeedback));
    if (!Number.isInteger(candidaturaId) || candidaturaId <= 0) return;

    const id = candidaturaId;
    toggle(true);
    send.disabled = true;
    button.setAttribute('aria-busy', 'true');
    status.textContent = 'Gerando feedback personalizado...';

    try {
        status.textContent = 'Calculando compatibilidade...';

        try {
            const match = await apiFetch(
                '/dashboard/api/candidato/ia/match/' + id,
                {},
                'POST'
            );

            append(
                match.match_score == null ? 'Match sem pontuação disponível.' : 'Match registrado: ' + match.match_score + '%',
                'assistant'
            );

            if (typeof loadCandidaturas === 'function') {
                loadCandidaturas(
                    candState.pagina,
                    candState.filtro
                ).catch(() => {});
            }

        } catch (erro) {
            if (erro.status !== 409) {
                status.textContent =
                    erro.message || 'Nao foi possivel salvar o Match.';
                return;
            }

            append(
                'Match indisponivel. O feedback continuara sem pontuacao registrada.',
                'assistant'
            );
        }

        status.textContent = 'Gerando feedback personalizado...';

        append('Feedback personalizado da IA', 'user');

        const balao = document.createElement('p');
        balao.dataset.role = 'assistant';
        balao.textContent = 'Preparando análise...';
        log.append(balao);

        let data;

        try {
            data = await consultarStream(
                {},
                texto => {
                    balao.textContent = formatarRespostaSinho(texto);
                    status.textContent = 'Entregando feedback validado...';
                    const scroll = document.getElementById('ei-ai-scroll');
                    scroll.scrollTop = scroll.scrollHeight;
                },
                '/dashboard/api/candidato/ia/feedback/' + id + '/stream'
            );
        } catch (erro) {
            balao.textContent = 'Feedback interrompido. Tente novamente.';
            throw erro;
        }

        balao.textContent = formatarRespostaSinho(data.resposta);

        append([
            'RESULTADO OBJETIVO',
            data.match_score == null
                ? 'Match indisponível: não foi possível calcular a compatibilidade.'
                : 'Match: ' + data.match_score + '%',
            data.match_score == null ? 'Requisitos atendidos: não avaliados.'
                : 'Requisitos atendidos: ' + ((data.requisitos_atendidos || []).join(', ') || 'Nenhum identificado'),
            data.match_score == null ? 'Lacunas: não avaliadas.'
                : 'Requisitos sem correspondência no perfil: ' + ((data.requisitos_nao_identificados || []).join(', ') || 'Nenhum identificado')
        ].join('\n'), 'assistant');

        if (data.feedback_recrutador) {
            append(
                'Feedback oficial do recrutador:\n' +
                data.feedback_recrutador,
                'assistant'
            );
        }

        status.textContent = data.aviso ||
            'Análise orientativa da IA. Não representa justificativa oficial do recrutador.';
    } catch (erro) {
        status.textContent = mensagemFalhaSinho(erro);
    } finally {
        send.disabled = false;
        button.removeAttribute('aria-busy');
    }
});
})();


/* V40.3 - DRAGGABLE SINHO */

(() => {
    const botao = document.getElementById('ei-ai-launch');

    if (!botao || botao.dataset.mcDragReady) return;

    botao.dataset.mcDragReady = 'true';

    const margem = 12;
    const media = matchMedia('(max-width: 760px)');

    let gesto = null;
    let bloquearClique = false;
    let posicaoManual = false;

    function chave() {
        return 'easyintern-sinho-position-v1-' +
            (media.matches ? 'mobile' : 'desktop');
    }

    function limites() {
        return {
            x: Math.max(margem,
                document.documentElement.clientWidth -
                botao.offsetWidth - margem),
            y: Math.max(margem,
                window.innerHeight -
                botao.offsetHeight - margem)
        };
    }

    function posicionar(x, y) {
        const max = limites();

        x = Math.max(margem, Math.min(max.x, x));
        y = Math.max(margem, Math.min(max.y, y));

        botao.style.setProperty(
            'left', x + 'px', 'important'
        );

        botao.style.setProperty(
            'top', y + 'px', 'important'
        );

        botao.style.setProperty(
            'right', 'auto', 'important'
        );

        botao.style.setProperty(
            'bottom', 'auto', 'important'
        );
    }

    function salvar() {
        const rect = botao.getBoundingClientRect();
        const max = limites();

        const dados = {
            lado: rect.left < max.x / 2
                ? 'esquerda'
                : 'direita',
            altura: Math.max(0, Math.min(1,
                (rect.top - margem) /
                Math.max(1, max.y - margem)
            ))
        };

        try {
            localStorage.setItem(
                chave(), JSON.stringify(dados)
            );
        } catch {}
    }

    function restaurar() {

        if (media.matches) {
            posicaoManual = false;
            gesto = null;
            bloquearClique = false;

            botao.classList.remove('mc-sinho-dragging');

            for (const propriedade of [
                'left', 'right', 'top', 'bottom'
            ]) {
                botao.style.removeProperty(propriedade);
            }

            return;
        }

        let dados;

        try {
            dados = JSON.parse(
                localStorage.getItem(chave()) || 'null'
            );
        } catch {}

        if (!dados ||
            !Number.isFinite(dados.altura) ||
            !['esquerda', 'direita'].includes(dados.lado)) {
            posicaoManual = false;

            for (const propriedade of [
                'left', 'right', 'top', 'bottom'
            ]) {
                botao.style.removeProperty(propriedade);
            }

            return;
        }

        posicaoManual = true;

        const max = limites();

        posicionar(
            dados.lado === 'esquerda'
                ? margem : max.x,
            margem + dados.altura * (max.y - margem)
        );
    }

    botao.addEventListener('pointerdown', evento => {
        if (media.matches ||
            !evento.isPrimary || evento.button !== 0)
            return;

        bloquearClique = false;

        const rect = botao.getBoundingClientRect();

        gesto = {
            id: evento.pointerId,
            inicioX: evento.clientX,
            inicioY: evento.clientY,
            x: rect.left,
            y: rect.top,
            arrastando: false
        };

        botao.setPointerCapture(evento.pointerId);
    });

    botao.addEventListener('pointermove', evento => {
        if (!gesto || gesto.id !== evento.pointerId)
            return;

        const dx = evento.clientX - gesto.inicioX;
        const dy = evento.clientY - gesto.inicioY;

        if (!gesto.arrastando &&
            Math.hypot(dx, dy) < 8)
            return;

        gesto.arrastando = true;
        posicaoManual = true;

        botao.classList.add('mc-sinho-dragging');

        posicionar(gesto.x + dx, gesto.y + dy);
    });

    function finalizar(evento) {
        if (!gesto || gesto.id !== evento.pointerId)
            return;

        const arrastou = gesto.arrastando;

        gesto = null;

        botao.classList.remove('mc-sinho-dragging');

        if (arrastou) {
            bloquearClique = true;

            const rect = botao.getBoundingClientRect();
            const max = limites();

            posicionar(
                rect.left < max.x / 2 ? margem : max.x,
                rect.top
            );

            salvar();
        }

        if (botao.hasPointerCapture(evento.pointerId))
            botao.releasePointerCapture(evento.pointerId);
    }

    botao.addEventListener('pointerup', finalizar);
    botao.addEventListener('pointercancel', finalizar);
    botao.addEventListener('lostpointercapture', finalizar);

    botao.addEventListener('click', evento => {
        if (!bloquearClique || evento.detail === 0)
            return;

        bloquearClique = false;

        evento.preventDefault();
        evento.stopImmediatePropagation();

    }, true);

    window.addEventListener('resize', () => {
        if (gesto) return;
        if (posicaoManual) restaurar();
    });

    media.addEventListener('change', restaurar);

    restaurar();
})();

/* V40.4 - MOBILE FIXED SINHO */
