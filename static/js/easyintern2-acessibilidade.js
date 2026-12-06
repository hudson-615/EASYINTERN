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
  const defaults={size:'100', colors:'normal', contrast:false, motion:false, libras:true};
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


    function loadLibras() {
        const habilitado = prefs.libras === true;

        root.toggleAttribute(
            'data-ei-libras-disabled',
            !habilitado
        );

        if (!habilitado) return;

        if (document.getElementById('ei-vlibras-script')) return;

        const script = document.createElement('script');

        script.id = 'ei-vlibras-script';
        script.src = 'https://vlibras.gov.br/app/vlibras-plugin.js';
        script.async = true;

        script.onerror = () => {
            script.remove();
            message('Nao foi possivel carregar o VLibras.');
        };

        document.body.append(script);
    }

    let revision=0;
    let queue=Promise.resolve();
    const endpoint='/dashboard/api/acessibilidade';
    function cache(){try{localStorage.setItem(key,JSON.stringify(prefs));}catch(e){}}
    function save(){
      apply(); cache(); revision++;
      const snapshot={...prefs};
      const versaoSalva=revision;
      message('Salvando preferencias...');
      queue=queue.catch(()=>{}).then(async()=>{
        // O estado completo mais recente substitui estados ainda na fila.
        // Uma requisicao em andamento termina antes da proxima.
        if(versaoSalva!==revision) return;
        if(typeof apiFetch!=='function') throw new Error('API indisponivel');
        await apiFetch(endpoint,snapshot,'PUT');
        if(versaoSalva===revision) message('Preferencias salvas na conta.');
      }).catch(()=>{
        if(versaoSalva===revision) message('Preferencias locais aplicadas; sincronizacao indisponivel.');
      });
      return queue;
    }
    async function restoreAccount(){
      const initial=revision;
      try{
        if(typeof apiFetch!=='function') return;
        const data=await apiFetch(endpoint);
        if(revision!==initial || !data || !('preferencias' in data)) return;
        if(data.preferencias){
          prefs={...defaults,...data.preferencias}; cache(); apply(); sync(); loadLibras();
          message('Preferencias sincronizadas com a conta.');
        }else{await save();}
      }catch(e){message('Preferencias locais aplicadas; sincronizacao indisponivel.');}
    }
    sync(); loadLibras(); restoreAccount();
    for(const k of ['size','colors','contrast','motion','libras']) $(k).addEventListener('change',()=>{
      const el=$(k); prefs[k]=el.type==='checkbox'?el.checked:el.value; save();
      if(k==='libras') loadLibras();
    });
    $('reset').addEventListener('click',()=>{
      prefs={...defaults};
      sync();
      loadLibras();
      save();
    });
  });
})();


/* MURILO - MOBILE WIDGET DOCK */

(() => {
    const media = window.matchMedia('(max-width: 700px)');

    function posicionar() {
        const wrapper = document.getElementById(
            'vlibras-access-wrapper'
        );

        const shadow = wrapper?.shadowRoot;

        if (!shadow) return;

        let estilo = shadow.getElementById(
            'ei-vlibras-mobile-position'
        );

        if (!estilo) {
            estilo = document.createElement('style');
            estilo.id = 'ei-vlibras-mobile-position';
            shadow.append(estilo);
        }

        const css = media.matches ? `
            #vlibras-access {
                position: fixed !important;
                top: auto !important;
                right: auto !important;
                left: 14px !important;
                bottom: calc(
                    14px + env(safe-area-inset-bottom, 0px)
                ) !important;
                transform: none !important;
                margin: 0 !important;
                z-index: 1051 !important;
            }
        ` : '';
        if (estilo.textContent !== css) estilo.textContent = css;
    }

    let frame = null;
    const observer = new MutationObserver(() => {
        if (frame !== null) return;
        frame = requestAnimationFrame(() => { frame = null; posicionar(); });
    });

    observer.observe(document.documentElement, {
        childList: true,
        subtree: true
    });

    media.addEventListener('change', posicionar);
    window.addEventListener('load', posicionar);

    posicionar();
})();


/* V43.05B - VLIBRAS MOBILE PLAYER */

(() => {
    const mobile = window.matchMedia('(max-width: 760px)');
    let shadowAtual = null;

    function ajustar() {
        const host = document.getElementById(
            'vlibras-app-root'
        );

        const shadow = host?.shadowRoot;

        if (!shadow) return;

        if (shadowAtual === shadow) return;

        shadowAtual = shadow;

        const estilo = document.createElement('style');

        estilo.id = 'ei-v43-vlibras-player';

        estilo.textContent = `
            @media (max-width: 760px) {

                iframe[title="vlibras-player"] {
                    max-width: 100% !important;
                    height: clamp(
                        160px,
                        32dvh,
                        260px
                    ) !important;
                    max-height: 40dvh !important;
                }

            }
        `;

        if (!shadow.getElementById(estilo.id)) {
            shadow.append(estilo);
        }
    }

    let frame = null;
    const observer = new MutationObserver(() => {
        if (frame !== null) return;
        frame = requestAnimationFrame(() => { frame = null; ajustar(); });
    });

    observer.observe(document.documentElement, {
        childList: true,
        subtree: true
    });

    mobile.addEventListener('change', ajustar);

    window.addEventListener('load', ajustar);

    ajustar();
})();
