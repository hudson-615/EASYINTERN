(() => {
    const secao = document.getElementById('section-chat');
    if (!secao) return;
    const media = matchMedia('(max-width:760px)');
    let agendado = false;
    function atualizar() {
        agendado = false;
        if (!media.matches || !secao.classList.contains('active')) return;
        const painel = secao.querySelector('[data-mc-mobile-screen="chat"]:not([hidden])');
        if (!painel || !painel.getClientRects().length) return;
        const viewport = window.visualViewport?.height || window.innerHeight;
        const topo = Math.max(0, painel.getBoundingClientRect().top);
        const altura = Math.max(280, Math.floor(viewport - topo - 72));
        painel.style.setProperty('--ei-mobile-chat-height', altura + 'px');
    }
    function agendar() {
        if (agendado) return;
        agendado = true;
        requestAnimationFrame(atualizar);
    }
    new MutationObserver(agendar).observe(secao, {subtree:true, attributes:true, attributeFilter:['class','hidden','data-mc-mobile-screen']});
    window.addEventListener('resize', agendar);
    window.visualViewport?.addEventListener('resize', agendar);
    agendar();
})();
