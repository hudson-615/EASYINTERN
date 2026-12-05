
(() => {
    const $ = id => document.getElementById(id);

    const grid = $('ep-grid');
    if (!grid) return;

    const dialog = $('ep-dialog');
    const form = $('ep-form');


    // EI2-PORTFOLIO-API

    const API = '/api/social/meus-projetos';

    let projetos = [];
    let editando = null;
    let carregado = false;
    let ocupado = false;

    function obterToken() {
        return localStorage.getItem('easyintern_token') ||
               localStorage.getItem('ag_token');
    }

    async function requisicao(caminho = '', metodo = 'GET', dados) {
        const token = obterToken();

        if (!token) {
            throw new Error('Sessao indisponivel. Entre novamente.');
        }

        const opcoes = {
            method: metodo,
            headers: {
                'Authorization': 'Bearer ' + token,
                'Content-Type': 'application/json'
            }
        };

        if (dados !== undefined) {
            opcoes.body = JSON.stringify(dados);
        }

        const resposta = await fetch(API + caminho, opcoes);

        const resultado = await resposta.json().catch(() => ({}));

        if (!resposta.ok) {
            const detalhe = resultado.detail;

            throw new Error(
                typeof detalhe === 'string'
                    ? detalhe
                    : Array.isArray(detalhe)
                        ? detalhe.map(item =>
                            String(item.msg || '')
                                .replace(/^Value error, /, '')
                          ).filter(Boolean).join('\n')
                        : 'Nao foi possivel concluir a operacao.'
            );
        }

        return resultado;
    }

    function definirOcupado(valor) {
        ocupado = valor;

        $('ep-add').disabled = valor || !carregado;
        $('ep-first').disabled = valor || !carregado;

        form.querySelectorAll('button[type="submit"]')
            .forEach(b => b.disabled = valor || !carregado);

        grid.querySelectorAll('button')
            .forEach(b => b.disabled = valor);
    }

    async function carregarProjetos() {
        definirOcupado(true);

        try {
            const resultado = await requisicao();

            projetos = resultado.items || [];
            carregado = true;

            renderizar();
            atualizarImportacao();

        } catch (erro) {
            carregado = false;
            grid.replaceChildren();

            $('ep-empty').hidden = true;

            const mensagem = criar(
                'p', '', erro.message
            );

            const tentar = criar(
                'button', 'ep-secondary', 'Tentar novamente'
            );

            tentar.type = 'button';
            tentar.onclick = carregarProjetos;

            grid.append(mensagem, tentar);

        } finally {
            definirOcupado(false);
        }
    }


    // EI2-IMPORTAR-PROJETOS

    function chaveAntiga() {
        try {
            let payload = obterToken().split('.')[1]
                .replace(/-/g, '+')
                .replace(/_/g, '/');

            payload = payload.padEnd(
                Math.ceil(payload.length / 4) * 4, '='
            );

            const dados = JSON.parse(atob(payload));
            const id = dados.id_usuario ?? dados.user_id ?? dados.sub;

            return id == null ? null :
                'ei2_portfolio_' + encodeURIComponent(String(id));

        } catch {
            return null;
        }
    }

    function dadosAntigos() {
        try {
            const chave = chaveAntiga();

            if (!chave) return [];

            const dados = JSON.parse(
                localStorage.getItem(chave) || '[]'
            );

            return Array.isArray(dados) ? dados : [];

        } catch {
            return [];
        }
    }

    function dadosProjeto(p) {
        return {
            titulo: String(p.titulo || '').trim(),
            categoria: String(p.categoria || '').trim(),
            descricao: String(p.descricao || '').trim(),
            tecnologias: String(p.tecnologias || '').trim(),
            url: String(p.url || '').trim()
        };
    }

    function jaImportado(p) {
        const dados = JSON.stringify(dadosProjeto(p));

        return projetos.some(
            atual => JSON.stringify(dadosProjeto(atual)) === dados
        );
    }

    function atualizarImportacao() {
        document.getElementById('ep-importar')?.remove();

        const chave = chaveAntiga();

        if (!chave || !carregado) return;

        if (localStorage.getItem(chave + '_importado') === '1')
            return;

        const antigos = dadosAntigos();

        if (!antigos.length) return;

        const botao = criar(
            'button',
            'ep-secondary',
            'Importar projetos antigos'
        );

        botao.id = 'ep-importar';
        botao.type = 'button';
        botao.style.margin = '8px';

        $('ep-add').after(botao);

        botao.onclick = async () => {
            if (ocupado || !carregado) return;

            if (!confirm(
                'Importar seus projetos antigos? Eles poderao '
                + 'ser vistos por outros candidatos se seu '
                + 'perfil estiver publico.'
            )) return;

            definirOcupado(true);
            botao.disabled = true;

            let importados = 0;
            let ignorados = 0;
            let falhas = 0;

            try {
                const resultado = await requisicao();
                projetos = resultado.items || [];

                for (const antigo of antigos) {
                    if (jaImportado(antigo)) {
                        ignorados++;
                        continue;
                    }

                    try {
                        const salvo = await requisicao(
                            '', 'POST', dadosProjeto(antigo)
                        );

                        projetos.unshift(salvo);
                        importados++;

                    } catch {
                        falhas++;
                    }
                }

                if (!falhas) {
                    localStorage.setItem(
                        chave + '_importado', '1'
                    );
                }

                alert(
                    'Importados: ' + importados +
                    '\nJa existentes: ' + ignorados +
                    '\nFalhas: ' + falhas
                );

            } catch (erro) {
                alert(erro.message);

            } finally {
                definirOcupado(false);
                renderizar();
                atualizarImportacao();
            }
        };
    }

    function criar(tag, classe, texto) {
        const el = document.createElement(tag);
        el.className = classe || '';
        el.textContent = texto || '';
        return el;
    }

    function tecnologias(texto) {
        return [...new Set(
            String(texto || '').split(',')
                .map(t => t.trim()).filter(Boolean)
        )];
    }


    function linkSeguro(valor) {
        try {
            let endereco = String(valor || '').trim();

            if (!endereco || /[\s\\]/.test(endereco)) return null;

            if (/^(?:[a-zA-Z0-9-]+\.)+[a-zA-Z]{2,}(?::[0-9]+)?(?:[/?#]|$)/.test(endereco)) {
                endereco = 'https://' + endereco;
            }

            const url = new URL(endereco);

            if (!['http:', 'https:'].includes(url.protocol)) return null;
            if (!url.hostname || url.username || url.password) return null;

            return url.href;

        } catch {
            return null;
        }
    }


    function mostrarErroProjeto(texto) {
        let aviso = document.getElementById('ep-validation-error');

        if (!aviso) {
            aviso = document.createElement('div');
            aviso.id = 'ep-validation-error';
            aviso.setAttribute('role', 'alert');

            const acoes = form.querySelector('.ep-form-actions');
            if (acoes) acoes.before(aviso);
            else form.append(aviso);
        }

        aviso.textContent = texto;
        aviso.hidden = false;
        aviso.scrollIntoView({block: 'nearest'});
    }

    form.addEventListener('input', () => {
        const aviso = document.getElementById('ep-validation-error');
        if (aviso) aviso.hidden = true;
    });

    function abrir(projeto = null) {
        if (ocupado || !carregado) return;
        editando = projeto ? projeto.id : null;

        form.reset();
        const avisoAnterior = document.getElementById('ep-validation-error');
        if (avisoAnterior) avisoAnterior.hidden = true;

        $('ep-dialog-title').textContent = projeto
            ? 'Editar projeto' : 'Novo projeto';

        if (projeto) {
            $('ep-title').value = projeto.titulo;
            $('ep-category').value = projeto.categoria;
            $('ep-description').value = projeto.descricao;
            $('ep-technologies').value = projeto.tecnologias;
            $('ep-url').value = projeto.url;
        }

        dialog.showModal();
    }

    function renderizar() {
        const busca = $('ep-search').value.toLowerCase().trim();

        $('ep-count').textContent = projetos.length;

        $('ep-tech-count').textContent = new Set(
            projetos.flatMap(p => tecnologias(p.tecnologias))
                .map(t => t.toLowerCase())
        ).size;

        $('ep-link-count').textContent = projetos.filter(
            p => linkSeguro(p.url)
        ).length;

        const lista = projetos.filter(p =>
            [p.titulo, p.descricao, p.tecnologias, p.categoria]
                .join(' ').toLowerCase().includes(busca)
        );

        grid.replaceChildren();

        $('ep-empty').hidden = projetos.length > 0;

        if (projetos.length && !lista.length) {
            grid.append(criar('p', '', 'Nenhum projeto encontrado.'));
        }

        lista.forEach(p => {
            const card = criar('article', 'ep-card');
            const capa = criar('div', 'ep-cover');

            capa.append(
                criar('i', 'bi bi-code-slash'),
                criar('span', '', p.categoria)
            );

            const corpo = criar('div', 'ep-card-body');

            corpo.append(
                criar('h3', '', p.titulo),
                criar('p', '', p.descricao)
            );

            const tags = criar('div', 'ep-tags');

            tecnologias(p.tecnologias).forEach(t =>
                tags.append(criar('span', '', t))
            );

            const acoes = criar('div', 'ep-card-actions');
            const url = linkSeguro(p.url);

            if (url) {
                const link = criar('a', '', 'Ver projeto');
                link.href = url;
                link.target = '_blank';
                link.rel = 'noopener noreferrer';
                acoes.append(link);
            }

            const editar = criar('button', 'ep-secondary', 'Editar');
            editar.type = 'button';
            editar.onclick = () => abrir(p);

            const excluir = criar('button', 'ep-secondary', 'Excluir');
            excluir.type = 'button';

            excluir.onclick = async () => {
                if (ocupado || !carregado) return;

                if (!confirm('Excluir este projeto?')) return;

                definirOcupado(true);

                try {
                    await requisicao('/' + p.id, 'DELETE');

                    projetos = projetos.filter(x => x.id !== p.id);

                    renderizar();

                } catch (erro) {
                    alert(erro.message);

                } finally {
                    definirOcupado(false);
                }
            };

            acoes.append(editar, excluir);
            corpo.append(tags, acoes);
            card.append(capa, corpo);
            grid.append(card);
        });
    }

    $('ep-add').onclick = () => abrir();
    $('ep-first').onclick = () => abrir();
    $('ep-cancel').onclick = () => dialog.close();
    $('ep-search').oninput = () => {
        if (carregado) renderizar();
    };

    form.addEventListener('submit', async e => {
        e.preventDefault();

        if (ocupado || !carregado) return;

        const url = $('ep-url').value.trim();

        if (url && !linkSeguro(url)) {
            mostrarErroProjeto('Informe um link HTTP ou HTTPS valido.');
            return;
        }

        const projeto = {
            titulo: $('ep-title').value.trim(),
            categoria: $('ep-category').value,
            descricao: $('ep-description').value.trim(),
            tecnologias: $('ep-technologies').value.trim(),
            url: url ? linkSeguro(url) : ''
        };

        if (!projeto.titulo || !projeto.descricao) {
            mostrarErroProjeto('Preencha o nome e a descricao.');
            return;
        }


        definirOcupado(true);

        try {
            const idAtual = editando;

            const salvo = await requisicao(
                idAtual ? '/' + idAtual : '',
                idAtual ? 'PATCH' : 'POST',
                projeto
            );

            projetos = idAtual
                ? projetos.map(p => p.id === idAtual ? salvo : p)
                : [salvo, ...projetos];

            dialog.close();
            renderizar();

        } catch (erro) {
            mostrarErroProjeto(erro.message);

        } finally {
            definirOcupado(false);
        }
    });

    carregarProjetos();
})();
