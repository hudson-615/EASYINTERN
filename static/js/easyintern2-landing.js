(() => {
  const root = document.documentElement;
  const button = document.getElementById('landing-theme');
  const key = 'easyintern_auth_theme';

  function aplicarTema(tema) {
    root.dataset.theme = tema;

    if (!button) return;

    button.querySelector('i').className =
      tema === 'dark' ? 'bi bi-sun' : 'bi bi-moon-stars';

    button.setAttribute(
      'aria-label',
      tema === 'dark'
        ? 'Ativar tema claro'
        : 'Ativar tema escuro'
    );
  }

  let tema = 'light';

  try {
    const salvo = localStorage.getItem(key);

    if (salvo === 'light' || salvo === 'dark') {
      tema = salvo;
    }
  } catch {}

  aplicarTema(tema);

  button?.addEventListener('click', () => {
    const novo =
      root.dataset.theme === 'dark' ? 'light' : 'dark';

    aplicarTema(novo);

    try {
      localStorage.setItem(key, novo);
    } catch {}
  });
})();


/* MARCO - VIS-27 TEMPORARY HIGHLIGHT */

(() => {
    const links = document.querySelectorAll(
        '.landing-links a[href="#estudantes"], ' +
        '.landing-links a[href="#empresas"]'
    );

    let timer;

    function limparDestaque() {
        document.querySelectorAll('.ei-audience-highlight')
            .forEach(card => card.classList.remove('ei-audience-highlight'));

        document.querySelectorAll('.ei-audience-active')
            .forEach(link => link.classList.remove('ei-audience-active'));
    }

    links.forEach(link => {
        link.addEventListener('click', () => {
            clearTimeout(timer);
            limparDestaque();

            const card = document.querySelector(
                link.getAttribute('href')
            );

            if (!card) return;

            card.classList.add('ei-audience-highlight');
            link.classList.add('ei-audience-active');

            timer = setTimeout(limparDestaque, 2000);
        });
    });
})();
