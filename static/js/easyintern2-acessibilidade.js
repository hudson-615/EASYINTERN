(() => {
  'use strict';
  const root=document.documentElement;

  function chaveAcessibilidade() {
    try {
      const token = localStorage.getItem('easyintern_token') ||
                    localStorage.getItem('ag_token');

      if (!token) return 'ei2_accessibility_guest';

      const parte = token.split('.')[1];
      const base64 = parte.replace(/-/g, '+').replace(/_/g, '/');
      const payload = JSON.parse(atob(base64));

      if (!payload.sub) return 'ei2_accessibility_guest';

      return 'ei2_accessibility_user_' + String(payload.sub);
    } catch {
      return 'ei2_accessibility_guest';
    }
  }

  const key = chaveAcessibilidade();
  const defaults={size:'100', colors:'normal', contrast:false, motion:false, libras:false};
  let prefs={...defaults};
  try { const saved=JSON.parse(localStorage.getItem(key)||'{}'); if(saved && typeof saved==='object') prefs={...defaults,...saved}; } catch(e) {}
  function apply(){
    root.dataset.eiSize=['100','110','125'].includes(prefs.size)?prefs.size:'100';
    root.dataset.eiColors=['normal','rg','by'].includes(prefs.colors)?prefs.colors:'normal';
    root.toggleAttribute('data-ei-contrast',prefs.contrast===true);
    root.toggleAttribute('data-ei-motion',prefs.motion===true);
  }
  apply();
  document.addEventListener('DOMContentLoaded',()=>{
    const $=id=>document.getElementById('ei-a11y-'+id);
    if(!$('size')) return;
    function message(text){$('feedback').textContent=text;}
    function sync(){ for(const k of ['size','colors','contrast','motion','libras']){ const el=$(k); if(el.type==='checkbox') el.checked=prefs[k]===true; else el.value=prefs[k]; } }
    function loadLibras(){
      if(!prefs.libras || document.getElementById('ei-vlibras-script')) return;
      const script=document.createElement('script'); script.id='ei-vlibras-script';
      script.src='https://vlibras.gov.br/app/vlibras-plugin.js'; script.async=true;
      script.onerror=()=>{script.remove(); message('Não foi possível carregar o VLibras. Verifique a conexão e tente novamente.');};
      document.body.append(script);
    }
    function reloadKeepingPanel(){
      try { sessionStorage.setItem('ei2_a11y_reopen', location.pathname); } catch(e) {}
      location.reload();
    }
    function restorePanel(){
      let pending=false;
      try { pending=sessionStorage.getItem('ei2_a11y_reopen')===location.pathname; sessionStorage.removeItem('ei2_a11y_reopen'); } catch(e) {}
      if(!pending) return;
      const section=document.getElementById('section-configuracoes');
      if(!section) return;
      const observer=new MutationObserver(reopen);
      function reopen(){
        if(!section.classList.contains('active')) return;
        const button=section.querySelector('[data-es-tab="acessibilidade"]');
        if(!button || button.disabled) return;
        observer.disconnect();
        requestAnimationFrame(()=>{ if(section.classList.contains('active')) {button.click(); message('Preferências aplicadas neste navegador.');} });
      }
      observer.observe(section,{attributes:true,attributeFilter:['class']});
      setTimeout(()=>observer.disconnect(),15000);
      reopen();
    }
    let revision=0;
    let queue=Promise.resolve();
    const endpoint='/dashboard/api/acessibilidade';
    function cache(){try{localStorage.setItem(key,JSON.stringify(prefs));}catch(e){}}
    function save(){
      apply(); cache(); revision++;
      const snapshot={...prefs};
      message('Salvando preferencias...');
      queue=queue.catch(()=>{}).then(async()=>{
        if(typeof apiFetch!=='function') throw new Error('API indisponivel');
        await apiFetch(endpoint,snapshot,'PUT');
        message('Preferencias salvas na conta.');
      }).catch(()=>{message('Preferencias locais aplicadas; sincronizacao indisponivel.');});
      return queue;
    }
    async function restoreAccount(){
      const initial=revision;
      try{
        if(typeof apiFetch!=='function') return;
        const data=await apiFetch(endpoint);
        if(revision!==initial || !data || !('preferencias' in data)) return;
        if(data.preferencias){
          const wasLibras=prefs.libras;
          prefs={...defaults,...data.preferencias}; cache(); apply(); sync(); loadLibras();
          if(wasLibras && !prefs.libras && document.getElementById('ei-vlibras-script')) reloadKeepingPanel();
          else message('Preferencias sincronizadas com a conta.');
        }else{await save();}
      }catch(e){message('Preferencias locais aplicadas; sincronizacao indisponivel.');}
    }
    sync(); loadLibras(); restorePanel(); restoreAccount();
    for(const k of ['size','colors','contrast','motion','libras']) $(k).addEventListener('change',()=>{
      const el=$(k); prefs[k]=el.type==='checkbox'?el.checked:el.value; const pending=save();
      if(k==='libras'){if(prefs.libras) loadLibras(); else if(document.getElementById('ei-vlibras-script')) pending.then(reloadKeepingPanel);}
    });
    $('reset').addEventListener('click',()=>{const reload=!!document.getElementById('ei-vlibras-script'); prefs={...defaults}; sync(); const pending=save(); if(reload) pending.then(reloadKeepingPanel);});
  });
})();
