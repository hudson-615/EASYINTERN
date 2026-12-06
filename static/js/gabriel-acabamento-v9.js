(() => {
  'use strict';
  function iniciar() {
    const dialog=document.createElement('dialog');
    dialog.className='ei9-password-dialog';
    dialog.setAttribute('aria-labelledby','ei9-password-title');
    dialog.innerHTML=`<form id="ei9-password-form"><h2 id="ei9-password-title">Alterar senha</h2><p>Confirme sua senha atual. Depois será necessário entrar novamente.</p><label>Senha atual<input name="atual" type="password" autocomplete="current-password" required maxlength="128"></label><label>Nova senha<input name="nova" type="password" autocomplete="new-password" required minlength="8" maxlength="128"></label><label>Confirmar nova senha<input name="confirmar" type="password" autocomplete="new-password" required minlength="8" maxlength="128"></label><small>8 caracteres ou mais, uma maiúscula e um número.</small><p id="ei9-password-status" role="status"></p><div class="ei9-dialog-actions"><button type="button" class="btn btn-secondary" data-ei9-fechar>Cancelar</button><button type="submit" class="btn btn-primary">Alterar senha</button></div></form>`;
    document.body.append(dialog);
    const form=dialog.querySelector('form'), status=dialog.querySelector('[role=status]');
    const submit=form.querySelector('[type=submit]'); let ocupado=false, credencialModal=null;
    document.querySelectorAll('[data-ei9-password]').forEach(b=>b.addEventListener('click',()=>{
      if(ocupado || dialog.open) return;
      credencialModal=getToken();
      if(!credencialModal) return;
      form.reset();status.textContent='';dialog.showModal();
    }));
    window.addEventListener('storage',()=>{
      if(dialog.open && credencialModal!==getToken()) {
        form.reset();
        status.textContent='Sessão alterada. Abra a segurança da conta novamente.';
        if(!ocupado) dialog.close();
      }
    });
    dialog.querySelector('[data-ei9-fechar]').onclick=()=>{if(!ocupado)dialog.close();};
    dialog.addEventListener('cancel',e=>{if(ocupado)e.preventDefault();});
    dialog.addEventListener('close',()=>{form.reset();credencialModal=null;});
    form.addEventListener('submit',async e=>{
      e.preventDefault();if(ocupado)return;
      if(!credencialModal || credencialModal!==getToken()) {
        form.reset();dialog.close();return;
      }
      const credencial=credencialModal;
      const atual=form.elements.atual.value,nova=form.elements.nova.value;
      if(nova!==form.elements.confirmar.value){status.textContent='As novas senhas não coincidem.';return;}
      ocupado=true;submit.disabled=true;status.textContent='Alterando senha...';
      try {
        await apiFetch('/api/auth/alterar-senha',{senha_atual:atual,nova_senha:nova},'POST');
        form.reset();if(getToken()===credencial){limparSessao();location.replace('/auth');}else{dialog.close();}
      } catch(erro){if(getToken()===credencial){status.textContent=erro.message||'Não foi possível alterar a senha.';}else{form.reset();dialog.close();}}
      finally{ocupado=false;submit.disabled=false;}
    });
    document.querySelectorAll('[data-ei9-logout]').forEach(b=>b.addEventListener('click',async()=>{
      const credencial=getToken();
      if(!credencial || !confirm('Encerrar todas as sessões desta conta?') || credencial!==getToken())return;
      b.disabled=true;try{await encerrarSessaoSegura();}finally{b.disabled=false;}
    }));
    if(document.body.dataset.panel!=='empresa')return;
    const destinos={
      'stat-total-vagas-card':['vagas','todas','Todas as vagas'],
      'stat-vagas-abertas-card':['vagas','aberta','Vagas abertas'],
      'stat-total-candidatos-card':['candidatos',null,'Candidatos por vaga'],
      'stat-aprovados-card':['processos',null,'Processos seletivos']
    };
    let inicio=null,arrastou=false;
    const overview=document.getElementById('section-overview');if(!overview)return;
    function abrir(card){const d=destinos[card.id];if(!d)return;navigateTo(d[0]);if(d[1])document.querySelector(`[data-vaga-filter="${d[1]}"]`)?.click();}
    Object.entries(destinos).forEach(([id,d])=>{const c=document.getElementById(id);if(c){c.tabIndex=0;c.setAttribute('role','link');c.setAttribute('aria-label',d[2]);c.classList.add('ei9-stat-link');}});
    overview.addEventListener('pointerdown',e=>{if(e.isPrimary&&e.button===0){inicio=[e.clientX,e.clientY];arrastou=false;}});
    overview.addEventListener('pointermove',e=>{if(inicio&&Math.hypot(e.clientX-inicio[0],e.clientY-inicio[1])>8)arrastou=true;});
    overview.addEventListener('pointerup',e=>{if(inicio&&Math.hypot(e.clientX-inicio[0],e.clientY-inicio[1])>8)arrastou=true;inicio=null;});
    overview.addEventListener('pointercancel',()=>{inicio=null;arrastou=true;});
    overview.addEventListener('dragstart',()=>{arrastou=true;});
    overview.addEventListener('click',e=>{const c=e.target.closest('.ei9-stat-link');if(!c||e.target.closest('button,a,input,.drag-handle'))return;if(arrastou&&e.detail!==0)return;abrir(c);});
    overview.addEventListener('keydown',e=>{if(e.target.classList.contains('ei9-stat-link')&&['Enter',' '].includes(e.key)){e.preventDefault();abrir(e.target);}});
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',iniciar,{once:true});else iniciar();
})();
