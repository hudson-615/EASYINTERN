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
    const token = getToken();

    const resposta = await fetch(url, {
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
                'Eazy esta ocupado. Tente novamente mais tarde.'
            );
        }

        throw new Error(
            'Consulta indisponivel (HTTP ' + resposta.status + ').'
        );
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

    function processar(linha) {
        if (!linha.trim()) return;

        const parte = JSON.parse(linha);

        if (parte.erro) throw new Error(parte.erro);

        if (typeof parte.texto === 'string') {
            texto += parte.texto;
            atualizar(texto);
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

            for (const linha of linhas) {
                processar(linha);
            }
        }

        buffer += decoder.decode();
        if (buffer.trim()) processar(buffer);

        if (!terminou || !texto.trim()) {
            throw new Error('Resposta incompleta.');
        }

        return {...metadados, resposta: texto};

    } finally {
        await reader.cancel().catch(() => {});
        reader.releaseLock();
    }
}

send.disabled=!endpoint;
document.getElementById('ei-ai-form').addEventListener('submit',async e=>{e.preventDefault();if(!endpoint||send.disabled)return;const pergunta=input.value.trim();if(!pergunta)return;send.disabled=true;
    append(pergunta,'user');
    status.textContent='Eazy está preparando sua resposta...';
    try{const balao=document.createElement('p');
    balao.dataset.role='assistant';
    balao.textContent='Preparando resposta...';
    log.append(balao);
    let data;
    try {
        data=await consultarStream(
            {mensagem:pergunta,id_candidatura:candidaturaId,historico},
            texto=>{
                balao.textContent=texto;
                const scroll=document.getElementById('ei-ai-scroll');
                scroll.scrollTop=scroll.scrollHeight;
                status.textContent='Eazy está respondendo...';
            }
        );
    } catch (erro) {
        balao.textContent='Resposta interrompida. Tente novamente.';
        throw erro;
    }if(typeof data?.resposta!=='string')throw new Error('Resposta inválida');balao.textContent=data.resposta;
    registrarHistorico('user',pergunta);
    registrarHistorico('assistant',data.resposta);if(input.value.trim()===pergunta)input.value='';status.textContent='Respostas de IA podem conter erros.';}catch{status.textContent='Não foi possível consultar a IA. Tente novamente.';}finally{send.disabled=false;}});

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
                'Match registrado: ' + match.match_score + '%',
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
                    balao.textContent = texto;
                    status.textContent = 'Gerando feedback...';
                    const scroll = document.getElementById('ei-ai-scroll');
                    scroll.scrollTop = scroll.scrollHeight;
                },
                '/dashboard/api/candidato/ia/feedback/' + id + '/stream'
            );
        } catch (erro) {
            balao.textContent = 'Feedback interrompido. Tente novamente.';
            throw erro;
        }

        balao.textContent = data.resposta;

        append([
            'RESULTADO OBJETIVO',
            'Match: ' + (data.match_score ?? 'Indisponível'),
            'Atendidos: ' + ((data.requisitos_atendidos || []).join(', ') || 'Nenhum'),
            'Lacunas: ' + ((data.requisitos_nao_identificados || []).join(', ') || 'Nenhuma')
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
        status.textContent =
            erro.message || 'Nao foi possivel gerar o feedback.';
    } finally {
        send.disabled = false;
        button.removeAttribute('aria-busy');
    }
});
})();
