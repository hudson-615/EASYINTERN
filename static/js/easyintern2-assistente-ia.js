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
launch.addEventListener('click',()=>{if(!panel.hidden){toggle(false);return;} if(send.disabled)return;mudarContexto(null);toggle(true);});
document.getElementById('ei-ai-close').addEventListener('click',()=>toggle(false));
panel.addEventListener('keydown',e=>{if(e.key==='Escape')toggle(false);});
document.addEventListener('click',e=>{const b=e.target.closest('[data-ai-candidatura]');if(!b||send.disabled)return;mudarContexto(Number(b.dataset.aiCandidatura));input.value='Como posso melhorar minha compatibilidade com esta vaga?';toggle(true);});
document.querySelectorAll('#ei-ai-suggestions button').forEach(b=>b.addEventListener('click',()=>{input.value=b.textContent;input.focus();}));
send.disabled=!endpoint;
document.getElementById('ei-ai-form').addEventListener('submit',async e=>{e.preventDefault();if(!endpoint||send.disabled)return;const pergunta=input.value.trim();if(!pergunta)return;send.disabled=true;
    append(pergunta,'user');
    status.textContent='Eazy está preparando sua resposta...';
    try{const data=await apiFetch(endpoint,{mensagem:pergunta,id_candidatura:candidaturaId,historico},'POST');if(typeof data?.resposta!=='string')throw new Error('Resposta inválida');append(data.resposta,'assistant');
    registrarHistorico('user',pergunta);
    registrarHistorico('assistant',data.resposta);if(input.value.trim()===pergunta)input.value='';status.textContent='Respostas de IA podem conter erros.';}catch{status.textContent='Não foi possível consultar a IA. Tente novamente.';}finally{send.disabled=false;}});

document.addEventListener('click', async e => {
    const button = e.target.closest('[data-ai-feedback]');
    if (!button || send.disabled) return;

    mudarContexto(Number(button.dataset.aiFeedback));
    if (!Number.isInteger(candidaturaId) || candidaturaId <= 0) return;

    const id = candidaturaId;
    toggle(true);
    send.disabled = true;
    button.disabled = true;
    status.textContent = 'Gerando feedback personalizado...';

    try {
        const data = await apiFetch(
            '/dashboard/api/candidato/ia/feedback/' + id,
            {},
            'POST'
        );

        if (typeof data?.resposta !== 'string') {
            throw new Error('Resposta invalida');
        }

        append('Feedback personalizado da IA', 'user');
        const resumo = data.resumo_objetivo;

        if (resumo) {
            append([
                'RESULTADO OBJETIVO',
                'Match: ' + (resumo.match ?? 'Indisponivel'),
                'Atendidos: ' + (resumo.atendidos.join(', ') || 'Nenhum'),
                'Lacunas: ' + (resumo.lacunas.join(', ') || 'Nenhuma'),
                resumo.mensagem
            ].join('\n'), 'assistant');
        }

        append('ORIENTACOES DA IA:', 'assistant');
        append(data.resposta, 'assistant');

        if (data.feedback_recrutador) {
            append(
                'Feedback oficial do recrutador:\n' +
                data.feedback_recrutador,
                'assistant'
            );
        }

        status.textContent = data.aviso ||
            'Analise orientativa da IA.';
    } catch {
        status.textContent = 'Nao foi possivel gerar o feedback.';
    } finally {
        send.disabled = false;
        button.disabled = false;
    }
});
})();
