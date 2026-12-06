
(() => {
    const secao = document.getElementById('section-configuracoes');
    if (!secao) return;

    const menu = secao.querySelector('.es-menu');
    const content = secao.querySelector('.es-content');
    const voltar = secao.querySelector('.es-back');
    const botaoTema = document.getElementById('btn-theme-toggle');

    const paineis = [...secao.querySelectorAll('[data-es-panel]')];
    const abas = [...secao.querySelectorAll('[data-es-tab]')];
    const temas = [...secao.querySelectorAll('[data-es-theme]')];

    function mostrarMenu() {
        menu.hidden = false;
        content.hidden = true;
        voltar.hidden = true;
    }

    function abrirAba(nome) {
        menu.hidden = true;
        content.hidden = false;
        voltar.hidden = false;

        paineis.forEach(painel => {
            painel.hidden = painel.dataset.esPanel !== nome;
        });

        secao.scrollIntoView({block: 'start'});
    }

    abas.forEach(botao => {
        botao.addEventListener('click', () => {
            abrirAba(botao.dataset.esTab);
        });
    });

    voltar.addEventListener('click', mostrarMenu);

    function temaAtual() {
        return document.body.dataset.theme === 'dark'
            ? 'dark' : 'light';
    }

    function sincronizarTema() {
        temas.forEach(botao => {
            const ativo = botao.dataset.esTheme === temaAtual();
            if (botao.classList.contains('active') !== ativo) botao.classList.toggle('active', ativo);
            const pressionado = String(ativo);
            if (botao.getAttribute('aria-pressed') !== pressionado) botao.setAttribute('aria-pressed', pressionado);
        });
    }

    temas.forEach(botao => {
        botao.addEventListener('click', () => {
            if (temaAtual() !== botao.dataset.esTheme) {
                botaoTema.click();
            }
            sincronizarTema();
        });
    });

    new MutationObserver(sincronizarTema).observe(document.body, {
        attributes: true,
        attributeFilter: ['data-theme']
    });

    new MutationObserver(() => {
        if (!secao.classList.contains('active')) {
            mostrarMenu();
        }
    }).observe(secao, {
        attributes: true,
        attributeFilter: ['class']
    });

    mostrarMenu();
    sincronizarTema();
})();
