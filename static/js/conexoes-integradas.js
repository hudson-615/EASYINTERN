
(() => {
  const host = document.getElementById('ei2-social-host');
  const integrado = Boolean(host);

  const root = integrado
    ? host.attachShadow({mode: 'open'})
    : document;

  if (integrado) {
    const template = document.getElementById('ei2-social-template');
    root.append(template.content.cloneNode(true));
  }


const $ = id => root.getElementById(id);
const ambiente = integrado
    ? root.querySelector('.ei2-embedded')
    : document.body;


let pessoas = [];
let aba = "discover";
let buscaAtual = 0;

const salvos = new Set();

// EI2-PERFIS-SALVOS-PERSISTENTES

let perfisSalvos = [];
let salvosCarregados = false;
let versaoConsultaSalvos = 0;
let alterandoSalvos = false;


// MARCO - VIS-30 PRESERVE PROFILE CARDS

function atualizarBotoesSalvos() {
    root.querySelectorAll('[data-salvar-candidato]')
        .forEach(botao => {
            const id = Number(botao.dataset.salvarCandidato);
            const salvo = salvos.has(id);

            botao.textContent = salvo
                ? "\u2605 Salvo"
                : "\u2606 Salvar";

            botao.setAttribute(
                "aria-pressed",
                String(salvo)
            );

            botao.disabled =
                alterandoSalvos || !salvosCarregados;
        });

    const contador = $("savedCount");

    if (contador) {
        contador.textContent = salvos.size;
    }

    atualizarContadoresSocial();
}

async function carregarPerfisSalvos(renderizar = true) {
    const versao = ++versaoConsultaSalvos;

    try {
        const dados = await api("/api/social/perfis-salvos");

        if (versao !== versaoConsultaSalvos) return;

        perfisSalvos = dados.items || [];

        salvos.clear();

        perfisSalvos.forEach(p =>
            salvos.add(Number(p.id_candidato))
        );

        salvosCarregados = true;

        if (renderizar) {
            filtrar();
        } else {
            atualizarBotoesSalvos();
        }

    } catch (erro) {
        if (versao !== versaoConsultaSalvos) return;

        salvosCarregados = false;

        aviso(erro.message, "erro");

        if (renderizar) {
            filtrar();
        } else {
            atualizarBotoesSalvos();
        }
    }
}

async function alternarPerfilSalvo(id) {
    if (alterandoSalvos) return;

    alterandoSalvos = true;
    id = Number(id);

    atualizarBotoesSalvos();

    try {
        if (!salvosCarregados) {
            await carregarPerfisSalvos(false);
        }

        if (!salvosCarregados) return;

        const remover = salvos.has(id);

        await api("/api/social/perfis-salvos/" + id, {
            method: remover ? "DELETE" : "PUT"
        });

        ++versaoConsultaSalvos;

        if (remover) {
            salvos.delete(id);

            perfisSalvos = perfisSalvos.filter(
                p => Number(p.id_candidato) !== id
            );
        } else {
            salvos.add(id);

            const perfil = pessoas.find(
                p => Number(p.id_candidato) === id
            );

            if (perfil && !perfisSalvos.some(
                p => Number(p.id_candidato) === id
            )) {
                perfisSalvos.push(perfil);
            }
        }

        atualizarBotoesSalvos();

        await carregarPerfisSalvos(false);

        if (aba === "saved") {
            const grid = $("peopleGrid");

            if (grid && remover) {
                grid.querySelectorAll('[data-salvar-candidato]')
                    .forEach(botao => {
                        if (Number(botao.dataset.salvarCandidato) === id) {
                            botao.closest('article.person')?.remove();
                        }
                    });

                const quantidade =
                    grid.querySelectorAll('article.person').length;

                $("resultCount").textContent =
                    `${quantidade} perfis`;

                if (quantidade === 0) {
                    filtrar();
                }
            }
        }

        if (salvosCarregados) {
            aviso(
                remover
                    ? "Perfil removido dos favoritos."
                    : "Perfil salvo com sucesso.",
                remover ? "info" : "sucesso"
            );
        }

    } catch (erro) {
        aviso(erro.message, "erro");

    } finally {
        alterandoSalvos = false;
        atualizarBotoesSalvos();
    }
}

const token = () =>
  localStorage.getItem("easyintern_token") ||
  localStorage.getItem("ag_token");

async function api(url, options = {}) {
  if (!token()) {
    throw new Error("Faça login no EasyIntern para acessar Conexões.");
  }

  const resposta = await fetch(url, {
    ...options,
    cache: "no-store",
    headers: {
      Authorization: `Bearer ${token()}`,
      ...(options.headers || {})
    }
  });

  const dados = await resposta.json().catch(() => ({}));

  if (resposta.status === 401)
    throw new Error("Sessão expirada. Faça login novamente.");

  if (!resposta.ok)
    throw new Error(
      typeof dados.detail === "string"
        ? dados.detail
        : "Não foi possível carregar os dados."
    );

  return dados;
}

function aviso(mensagem, tipo = "info") {
  const elemento = $("toast");
  elemento.textContent = mensagem;
  elemento.dataset.tipo = tipo;
  elemento.setAttribute("role", tipo === "erro" ? "alert" : "status");
  elemento.classList.add("visible");
  clearTimeout(aviso.timer);
  aviso.timer = setTimeout(
    () => elemento.classList.remove("visible"),
    4000
  );
}

function criar(tag, classe = "", texto = "") {
  const elemento = document.createElement(tag);
  elemento.className = classe;
  elemento.textContent = texto;
  return elemento;
}


// EI2-SOCIAL-CONFIRMATION

function confirmarSocial(titulo, descricao, acao) {
    return new Promise(resolve => {
        const modal = criar("dialog", "ei2-social-dialog");
        const icone = criar("div", "ei2-social-dialog-icon", "\u26a0");
        const cancelar = criar("button", "outline", "Voltar");
        const confirmar = criar("button", "ei2-social-danger", acao);

        cancelar.type = "button";
        confirmar.type = "button";

        const acoes = criar("div", "ei2-social-dialog-actions");
        acoes.append(cancelar, confirmar);

        modal.append(
            icone,
            criar("h3", "", titulo),
            criar("p", "", descricao),
            acoes
        );

        cancelar.onclick = () => modal.close("cancelar");
        confirmar.onclick = () => modal.close("confirmar");

        modal.addEventListener("close", () => {
            const aceito = modal.returnValue === "confirmar";
            modal.remove();
            resolve(aceito);
        }, {once: true});

        (integrado ? ambiente : document.body).append(modal);
        modal.showModal();
        cancelar.focus();
    });
}


// EI2-AUTHENTICATED-IMAGES

async function carregarImagemSocial(elemento, id, tipo) {
    try {
        const jwt = token();

        if (!jwt) return;

        const resposta = await fetch(
            `/api/social/candidatos/${Number(id)}/imagens/${tipo}`,
            {
                cache: "no-store",
                headers: {
                    Authorization: `Bearer ${jwt}`
                }
            }
        );

        if (!resposta.ok || jwt !== token()) return;

        const blob = await resposta.blob();

        if (jwt !== token()) return;

        const imagem = document.createElement("img");
        const url = URL.createObjectURL(blob);

        imagem.className = "ei2-social-auth-image";
        imagem.alt = "";

        imagem.onload = () => {
            URL.revokeObjectURL(url);
        };

        imagem.onerror = () => {
            URL.revokeObjectURL(url);
            imagem.remove();
        };

        imagem.src = url;
        elemento.append(imagem);

    } catch {
        // Preserva o avatar ou a capa padrao.
    }
}

function habilidades(p) {
  return (p.habilidades || "")
    .split(",")
    .map(x => x.trim())
    .filter(Boolean);
}


// EI2-SOCIAL-STATE-FINAL

let conexoesCache = null;
const conexoesOcupadas = new Set();

function atualizarContadoresSocial() {
    const items = conexoesCache || [];

    const contadores = {
        network: items.filter(c => c.status === "aceita").length,
        requests: items.filter(c =>
            c.status === "pendente" && c.direcao === "recebida"
        ).length,
        saved: salvos.size
    };

    root.querySelectorAll(".ei2-social-navigation button")
        .forEach(botao => {
            const modo = botao.dataset.mode;

            let contador = botao.querySelector(".ei2-social-count");

            if (!(modo in contadores)) return;

            if (!contador) {
                contador = criar("span", "ei2-social-count");
                botao.append(contador);
            }

            contador.textContent =
                conexoesCache === null && modo !== "saved"
                    ? "\u2014"
                    : String(contadores[modo]);
        });
}

function atualizarBotoesSocial() {
    root.querySelectorAll(".ei2-connect-card").forEach(botao => {
        const id = Number(botao.dataset.candidato);

        const conexao = (conexoesCache || []).find(
            c => Number(c.id_candidato) === id
        );

        let estado = "disponivel";
        let texto = "\u002b Conectar";

        if (conexoesCache === null) {
            estado = "indisponivel";
            texto = "Consultar conex\u00e3o";
        } else if (conexao?.status === "aceita") {
            estado = "aceita";
            texto = "\u2713 Conectado";
        } else if (conexao?.status === "pendente") {
            if (conexao.direcao === "recebida") {
                estado = "recebida";
                texto = "Aceitar solicita\u00e7\u00e3o";
            } else {
                estado = "enviada";
                texto = "Solicita\u00e7\u00e3o enviada";
            }
        } else if (conexao?.status === "recusada") {
            estado = "recusada";
            texto = "Solicita\u00e7\u00e3o recusada";
        }

        botao.dataset.estado = estado;
        botao.disabled = conexoesOcupadas.has(id);
        botao.textContent = botao.disabled
            ? "Processando..."
            : texto;
    });

    atualizarContadoresSocial();
}

async function acaoCartaoSocial(id) {
    id = Number(id);

    if (conexoesOcupadas.has(id)) return;

    conexoesOcupadas.add(id);
    atualizarBotoesSocial();

    try {
        const resultado = await api("/api/social/conexoes");

        const existente = (resultado.items || []).find(
            c => Number(c.id_candidato) === id
        );

        const base = "/api/social/conexoes";

        if (!existente) {
            await api(base, {
                method: "POST",
                headers: {"Content-Type": "application/json"},
                body: JSON.stringify({id_candidato: id})
            });

            aviso(
                "Solicita\u00e7\u00e3o enviada com sucesso.",
                "sucesso"
            );

        } else if (
            existente.status === "pendente" &&
            existente.direcao === "recebida"
        ) {
            await api(base + "/" + existente.id_conexao, {
                method: "PATCH",
                headers: {"Content-Type": "application/json"},
                body: JSON.stringify({status: "aceita"})
            });

            aviso("Conex\u00e3o aceita!", "sucesso");

        } else if (
            existente.status === "pendente" &&
            existente.direcao === "enviada"
        ) {
            const confirmar = await confirmarSocial(
                "Cancelar solicita\u00e7\u00e3o?",
                "Voc\u00ea poder\u00e1 enviar outra solicita\u00e7\u00e3o posteriormente.",
                "Cancelar solicita\u00e7\u00e3o"
            );

            if (!confirmar) return;

            await api(base + "/" + existente.id_conexao, {
                method: "DELETE"
            });

            aviso("Solicita\u00e7\u00e3o cancelada.", "info");

        } else {
            await abrirPerfil(id);
        }

    } catch (erro) {
        aviso(erro.message, "erro");

    } finally {
        conexoesOcupadas.delete(id);
        root.dispatchEvent(new Event("ei2:rede-atualizada"));
        atualizarBotoesSocial();
    }
}

function filtrar() {
  const area = $("areaFilter").value;


const origemPessoas = aba === "saved" ? perfisSalvos : pessoas;

const lista = origemPessoas.filter(p => {
    if (aba === "saved") {
        const busca = $("searchPeople").value.trim().toLowerCase();

        const texto = [
            p.nome, p.formacao, p.habilidades, p.cidade, p.uf
        ].filter(Boolean).join(" ").toLowerCase();

        if (busca && !texto.includes(busca)) return false;
    }

    if (!atendeFiltrosPessoas(p)) return false;

    if (aba === "saved" && !salvos.has(Number(p.id_candidato)))
      return false;

    if (!area) return true;

    const conteudo = (
      (p.formacao || "") + " " +
      (p.habilidades || "")
    ).toLowerCase();

    const termos = {
      desenvolvimento: ["desenvolv", "software", "python", "java"],
      design: ["design", "figma", "ux", "ui"],
      dados: ["dados", "data", "pandas", "power bi"]
    };

    return (termos[area] || []).some(
      termo => conteudo.includes(termo)
    );
  });

  const grid = $("peopleGrid");
  grid.replaceChildren();

  lista.forEach(p => {

    const card = criar("article", "person ei2-social-person");

    const capa = criar("div", "ei2-social-cover");


    if (p.tem_foto_capa) {
        carregarImagemSocial(capa, p.id_candidato, "capa");
    }

    card.append(capa);

    const cabecalho = criar("div", "person-head");

    const avatar = criar(
      "div",
      "avatar",
      (p.nome || "?")
        .split(" ")
        .slice(0, 2)
        .map(x => x[0])
        .join("")
        .toUpperCase()
    );

    avatar.style.setProperty("--avatar", "#7134db");

    if (p.tem_foto_perfil) {
        carregarImagemSocial(avatar, p.id_candidato, "perfil");
    }

    const dados = criar("div");
    dados.append(
      criar("h3", "", p.nome),
      criar("div", "course", p.formacao || p.nivel_carreira || "Estudante")
    );

    cabecalho.append(avatar, dados);

    const tags = criar("div", "tags");
    habilidades(p).slice(0, 3).forEach(h =>
      tags.append(criar("span", "tag", h))
    );

    const local = [p.cidade, p.uf].filter(Boolean).join(", ");

    const acoes = criar("div", "actions");

    const ver = criar("button", "outline", "Ver perfil");
    ver.type = "button";
    ver.onclick = () => abrirPerfil(p.id_candidato);

    const salvar = criar(
      "button",
      "outline",
      salvos.has(Number(p.id_candidato)) ? "★ Salvo" : "☆ Salvar"
    );

    salvar.type = "button";
    salvar.dataset.salvarCandidato = String(p.id_candidato);

    salvar.disabled = alterandoSalvos || !salvosCarregados;

    salvar.setAttribute(
        "aria-pressed",
        String(salvos.has(Number(p.id_candidato)))
    );

    salvar.onclick = () => alternarPerfilSalvo(p.id_candidato);




    const conectar = criar("button", "ei2-connect-card", "Consultar conex\u00e3o");

    conectar.type = "button";
    conectar.dataset.candidato = String(p.id_candidato);
    conectar.onclick = () => acaoCartaoSocial(p.id_candidato);

    acoes.append(conectar, ver, salvar);


    card.append(
      cabecalho,
      criar("p", "about", p.biografia || "Estudante EasyIntern."),
      tags,
      criar("div", "meta", local),
      acoes
    );

    grid.append(card);
  });

  $("resultCount").textContent = `${lista.length} perfis`;
  $("savedCount").textContent = salvos.size;

  $("emptyState").hidden = lista.length > 0;

  // EI2-NETWORK-DESIGN-FINAL

  const vazioSocial = $("emptyState");

  if (!lista.length && aba === "saved") {
      vazioSocial.replaceChildren(
          criar("div", "ei2-network-symbol", "\u2606"),
          criar("h3", "", !salvosCarregados
              ? "Favoritos indispon\u00edveis"
              : salvos.size
                  ? "Nenhum favorito corresponde aos filtros"
                  : "Nenhum perfil salvo ainda"),
          criar("p", "", !salvosCarregados
              ? "N\u00e3o foi poss\u00edvel confirmar seus favoritos."
              : "Salve perfis interessantes para consultar posteriormente.")
      );

      const explorar = criar("button", "primary", "Descobrir pessoas");

      explorar.type = "button";

      explorar.onclick = () =>
          root.querySelector(
              '.ei2-social-navigation [data-mode="discover"]'
          )?.click();

      vazioSocial.append(explorar);

  } else if (!lista.length) {
      vazioSocial.replaceChildren(
          criar("h3", "", "Nenhum perfil encontrado"),
          criar("p", "", "Tente remover um filtro ou pesquisar outro termo.")
      );
  }

  atualizarBotoesSocial();
}

async function pesquisar() {
  const numero = ++buscaAtual;
  $("resultCount").textContent = "Buscando...";

  try {
    const busca = encodeURIComponent(
      $("searchPeople").value.trim()
    );

    const resultado = await api(
      `/api/social/candidatos?busca=${busca}`
    );

    if (numero !== buscaAtual) return;

    pessoas = resultado.items || [];
    atualizarFiltrosPessoas();
    filtrar();
  } catch (erro) {
    if (numero !== buscaAtual) return;
    pessoas = [];
    filtrar();
    aviso(erro.message, "erro");
  }
}


// EI2-PUBLIC-PROFILE

let consultaPerfil = 0;


// V42.22D - CHAT PROFILE BRIDGE

window.addEventListener('ei2-chat-open-profile', evento => {
    const id = Number(evento.detail?.id_candidato);

    if (!Number.isSafeInteger(id) || id <= 0) return;

    const menu = document.querySelector(
        '[data-section="pessoas"]'
    );

    if (!menu) return;

    evento.preventDefault();

    // V42.22I - PROFILE NAVIGATION
    abrirPerfil(id, {origemChat: true});
});

async function abrirPerfil(id, opcoes = {}) {
  const consulta = ++consultaPerfil;

  try {
    const p = await api(`/api/social/candidatos/${id}`);

    if (consulta !== consultaPerfil) return;

    if (opcoes.origemChat) {
        const menu = document.querySelector(
            '[data-section="pessoas"]'
        );

        if (!menu) return;

        menu.click();
    }

    let pagina = $('ei2PublicProfile');

    if (!pagina) {
      pagina = criar('section', 'ei2-public-profile');
      pagina.id = 'ei2PublicProfile';
      root.querySelector('.discover').after(pagina);
    }

    pagina.replaceChildren();

    const voltar = criar(
      'button', 'ei2-profile-back', '\u2190 Voltar para Conex\u00f5es'
    );

    voltar.type = 'button';

    if (opcoes.origemChat) {
        voltar.textContent = '\u2190 Voltar para Mensagens';
    }

    voltar.onclick = () => {
      consultaPerfil++;
      pagina.hidden = true;
      ambiente.classList.remove('ei2-viewing-profile');
      if (integrado) {
        document.querySelector('.ei2-people-heading').hidden = false;
      }
      if (opcoes.origemChat) {
        document.querySelector(
            '[data-section="chat"]'
        )?.click();
        return;
      }

      voltarParaTopo();
    };

    function voltarParaTopo() {
      if (integrado) {
        window.scrollTo(0, 0);
        for (let el = host.parentElement; el; el = el.parentElement) {
          el.scrollTop = 0;
        }
      } else if (window.parent !== window) {
        window.frameElement?.scrollIntoView({block: 'start'});
      } else {
        window.scrollTo(0, 0);
      }
    }

    const card = criar('article', 'ei2-profile-card');

    const capa = criar('div', 'ei2-profile-cover');


    if (p.tem_foto_capa) {
        carregarImagemSocial(capa, id, "capa");
    }

    const info = criar('div', 'ei2-profile-info');

    const iniciais = String(p.nome || '?')
      .trim().split(/\s+/).slice(0, 2)
      .map(x => x.charAt(0)).join('').toUpperCase();

    const avatar = criar(
      'div', 'ei2-public-avatar', iniciais
    );


    if (p.tem_foto_perfil) {
        carregarImagemSocial(avatar, id, "perfil");
    }

    const nome = criar('h1', '', p.nome);
    const curso = criar(
      'p', 'ei2-profile-course',
      p.formacao || p.nivel_carreira || 'Estudante'
    );

    const local = criar(
      'p', 'ei2-profile-location',
      [p.cidade, p.uf].filter(Boolean).join(', ')
    );

    const acoes = criar('div', 'ei2-profile-actions');


    // EI2-CONEXOES-API

    const seguir = criar(
        'button', 'ei2-follow-btn', 'Carregando...'
    );

    const mensagem = criar(
        'button', 'ei2-message-btn', '\u2709 Mensagem'
    );

    seguir.type = 'button';
    seguir.disabled = true;

    mensagem.type = 'button';
    mensagem.disabled = true;
    mensagem.title = 'Chat profissional em desenvolvimento';

    const recusar = criar(
        'button', 'ei2-message-btn', 'Recusar'
    );

    recusar.type = 'button';
    recusar.hidden = true;

    acoes.append(seguir, recusar, mensagem);

    const rede = criar('div', 'ei2-network-stats');

    const avisoSocial = criar(
        'p', 'ei2-social-status', ''
    );

    let conexaoAtual = null;
    let ocupado = false;

    async function carregarConexao() {
        seguir.disabled = true;
        recusar.disabled = true;

        try {
            const resultado = await api(
                '/api/social/conexoes'
            );

            if (consulta !== consultaPerfil) return;

            conexaoAtual = (resultado.items || []).find(
                c => Number(c.id_candidato) === Number(id)
            ) || null;

            atualizarConexao();

        } catch (erro) {
            seguir.textContent = 'Indisponível';
            avisoSocial.textContent = erro.message;
        }
    }

    function atualizarConexao() {
        mensagem.disabled = ocupado ||
            conexaoAtual?.status !== 'aceita';

        mensagem.title = mensagem.disabled
            ? 'Aceite a conexao para conversar'
            : 'Iniciar conversa';

        seguir.disabled = ocupado;
        recusar.disabled = ocupado;
        recusar.hidden = true;

        if (!conexaoAtual) {
            seguir.textContent = '+ Conectar';
            avisoSocial.textContent =
                'Envie uma solicitação de conexão.';
            return;
        }

        if (conexaoAtual.status === 'aceita') {
            seguir.textContent = 'Remover conexão';
            avisoSocial.textContent =
                'Vocês estão conectados.';
            return;
        }

        if (conexaoAtual.status === 'recusada') {
            seguir.textContent = 'Remover solicitacao';
            avisoSocial.textContent =
                'Solicitação recusada.';
            return;
        }

        if (conexaoAtual.direcao === 'recebida') {
            seguir.textContent = 'Aceitar conexao';
            recusar.hidden = false;
            avisoSocial.textContent =
                'Este candidato enviou uma solicitação.';
        } else {
            seguir.textContent = 'Cancelar solicitação';
            avisoSocial.textContent =
                'Aguardando resposta do candidato.';
        }
    }

    async function alterarConexao(method, status) {
        if (ocupado) return;

        ocupado = true;
        seguir.disabled = true;
        recusar.disabled = true;

        try {
            const base = '/api/social/conexoes';

            const url = method === 'POST'
                ? base
                : base + '/' + conexaoAtual.id_conexao;

            const options = {method};

            if (method !== 'DELETE') {
                options.headers = {
                    'Content-Type': 'application/json'
                };

                options.body = JSON.stringify(
                    method === 'POST'
                        ? {id_candidato: Number(id)}
                        : {status}
                );
            }

            await api(url, options);
            root.dispatchEvent(new Event("ei2:rede-atualizada"));

            if (consulta !== consultaPerfil) return;

            aviso('Conexão atualizada com sucesso.');

        } catch (erro) {
            aviso(erro.message, "erro");

        } finally {
            ocupado = false;

            if (consulta === consultaPerfil) {
                await carregarConexao();
            }
        }
    }

    seguir.onclick = async () => {
        if (!conexaoAtual) {
            alterarConexao('POST');
            return;
        }

        if (
            conexaoAtual.status === 'pendente' &&
            conexaoAtual.direcao === 'recebida'
        ) {
            alterarConexao('PATCH', 'aceita');
            return;
        }

        if (await confirmarSocial(
        conexaoAtual.status === "pendente"
            ? "Cancelar solicita\u00e7\u00e3o?"
            : "Remover conex\u00e3o?",
        "Voc\u00ea poder\u00e1 enviar uma nova solicita\u00e7\u00e3o posteriormente.",
        "Confirmar"
    )) {
            alterarConexao('DELETE');
        }
    };

    recusar.onclick = async () => {
        if (await confirmarSocial(
        "Recusar solicita\u00e7\u00e3o?",
        "Esta solicita\u00e7\u00e3o ser\u00e1 recusada.",
        "Recusar"
    )) {
            alterarConexao('PATCH', 'recusada');
        }
    };


    // EI2-OPEN-SOCIAL-CHAT

    mensagem.onclick = () => {
        if (conexaoAtual?.status !== 'aceita' || ocupado) return;

        const menu = document.querySelector(
            '[data-section="chat"]'
        );

        if (!menu) {
            aviso('Abra a aba Mensagens no painel.');
            return;
        }

        menu.click();

        window.dispatchEvent(
            new CustomEvent('ei2-social-chat', {
                detail: {
                    id_candidato: Number(id),
                    participante_nome: p.nome
                }
            })
        );
    };

    carregarConexao();

    info.append(
        avatar, nome, curso, local, rede, acoes, avisoSocial
    );

    card.append(capa, info);

    const abas = criar('div', 'ei2-profile-tabs');
    const conteudo = criar('div', 'ei2-profile-content');

    function exibirAba(aba) {
      conteudo.replaceChildren();

      abas.querySelectorAll('button').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.view === aba);
      });

      if (aba === 'Sobre') {
        const sobre = criar('article', 'ei2-profile-card ei2-profile-block');

        sobre.append(
          criar('h2', '', 'Sobre mim'),
          criar('p', '', p.biografia || 'Sem apresentacao cadastrada.')
        );

        const skills = criar('article', 'ei2-profile-card ei2-profile-block');
        skills.append(criar('h2', '', 'Habilidades'));

        const tags = criar('div', 'tags');

        habilidades(p).forEach(h => {
          tags.append(criar('span', 'tag', h));
        });

        if (!tags.children.length) {
          skills.append(criar('p', '', 'Nenhuma habilidade cadastrada.'));
        } else {
          skills.append(tags);
        }

        conteudo.append(sobre, skills);
      }


      if (aba === 'Projetos') {
        const bloco = criar(
          'article', 'ei2-profile-card ei2-profile-block'
        );

        bloco.append(criar('h2', '', 'Projetos'));

        const lista = criar('div', 'ei2-public-projects');

        lista.append(
          criar('p', '', 'Carregando projetos...')
        );

        bloco.append(lista);
        conteudo.append(bloco);

        api(`/api/social/candidatos/${id}/projetos`)
          .then(resultado => {
            if (consulta !== consultaPerfil || !lista.isConnected)
              return;

            lista.replaceChildren();

            const projetos = resultado.items || [];

            if (!projetos.length) {
              lista.append(
                criar('p', '', 'Nenhum projeto cadastrado.')
              );
              return;
            }

            projetos.forEach(projeto => {
              const item = criar(
                'article', 'ei2-public-project-card'
              );

              const capa = criar('div', 'ei2-project-cover');
              const icone = criar('i', 'bi bi-code-slash');
              icone.setAttribute('aria-hidden', 'true');

              capa.append(
                icone,
                criar('span', 'ei2-project-category', projeto.categoria)
              );

              item.append(
                capa,
                criar('h3', 'ei2-project-title', projeto.titulo),
                criar('p', 'ei2-project-description', projeto.descricao)
              );

              const tags = criar('div', 'tags');

              String(projeto.tecnologias || '')
                .split(',')
                .map(t => t.trim())
                .filter(Boolean)
                .forEach(t => {
                  tags.append(criar('span', 'tag', t));
                });

              item.append(tags);

              try {
                const url = new URL(projeto.url);

                if (['http:', 'https:'].includes(url.protocol)) {
                  const link = criar('a', 'ei2-project-link', 'Ver projeto');

                  link.href = url.href;
                  link.target = '_blank';
                  link.rel = 'noopener noreferrer';

                  item.append(link);
                }
              } catch {}

              lista.append(item);
            });

          })
          .catch(erro => {
            if (consulta !== consultaPerfil || !lista.isConnected)
              return;

            lista.replaceChildren(
              criar('p', '', erro.message)
            );
          });
      }

      if (aba === 'Formacao') {
        const bloco = criar('article', 'ei2-profile-card ei2-profile-block');

        bloco.append(
          criar('h2', '', 'Forma\u00e7\u00e3o acad\u00eamica'),
          criar('p', '', p.formacao || 'Nenhuma formacao cadastrada.')
        );

        conteudo.append(bloco);
      }
    }

    ['Sobre', 'Projetos', 'Formacao'].forEach(aba => {
      const btn = criar(
        'button', '',
        aba === 'Formacao' ? 'Forma\u00e7\u00e3o' : aba
      );

      btn.type = 'button';
      btn.dataset.view = aba;
      btn.onclick = () => exibirAba(aba);
      abas.append(btn);
    });

    pagina.append(voltar, card, abas, conteudo);
    pagina.hidden = false;

    ambiente.classList.add('ei2-viewing-profile');
    if (integrado) {
      document.querySelector('.ei2-people-heading').hidden = true;
    }

    exibirAba('Sobre');
    voltarParaTopo();

  } catch (erro) {
    // V42.22L - CHAT PROFILE NOTIFICATION
    if (consulta !== consultaPerfil) return;

    if (opcoes.origemChat) {
        let notificacao = document.getElementById(
            'ei2-chat-profile-toast'
        );

        if (!notificacao) {
            notificacao = document.createElement('div');
            notificacao.id = 'ei2-chat-profile-toast';
            notificacao.setAttribute('role', 'alert');
            document.body.append(notificacao);
        }

        notificacao.textContent =
            erro.message ||
            'N\u00e3o foi poss\u00edvel abrir o perfil.';

        notificacao.hidden = false;

        clearTimeout(aviso.chatTimer);

        aviso.chatTimer = setTimeout(() => {
            notificacao.hidden = true;
        }, 5000);

    } else {
        aviso(erro.message, "erro");
    }
  }
}

async function carregarPrivacidade() {
  const botao = $("profileVisibility");
  if (!botao || botao.closest("[hidden]")) return;

  try {
    const resultado = await api(
      "/api/social/meu-perfil/visibilidade"
    );

    botao.dataset.publico = String(resultado.perfil_publico);
    botao.textContent = resultado.perfil_publico
      ? "Meu perfil: p\u00fablico"
      : "Publicar meu perfil";
  } catch (erro) {
    botao.textContent = "Privacidade indisponível";
    botao.disabled = true;
    aviso(erro.message, "erro");
  }
}

async function alterarPrivacidade() {
  const botao = $("profileVisibility");
  if (!botao || botao.closest("[hidden]")) return;
  const publico = true;

  botao.disabled = true;

  try {
    const resultado = await api(
      "/api/social/meu-perfil/visibilidade",
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ perfil_publico: publico })
      }
    );

    botao.dataset.publico = String(resultado.perfil_publico);
    botao.textContent = resultado.perfil_publico
      ? "Meu perfil: p\u00fablico"
      : "Publicar meu perfil";

    aviso("Privacidade atualizada com sucesso.");
  } catch (erro) {
    aviso(erro.message, "erro");
  } finally {
    botao.disabled = false;
  }
}

$("searchPeople").addEventListener("input", () => {
  clearTimeout(pesquisar.timer);
  pesquisar.timer = setTimeout(pesquisar, 300);
});

$("areaFilter").addEventListener("change", filtrar);

root.querySelectorAll("[data-tab]").forEach(botao => {
  botao.addEventListener("click", () => {
    aba = botao.dataset.tab;

    root.querySelectorAll("[data-tab]").forEach(b => {
      const ativo = b === botao;
      b.classList.toggle("active", ativo);
      b.setAttribute("aria-selected", String(ativo));
    });

    filtrar();
  });
});

$("themeToggle").addEventListener("click", () => {
  const claro = document.documentElement.dataset.theme !== "light";
  document.documentElement.dataset.theme = claro ? "light" : "dark";
  $("themeToggle").textContent = claro
    ? "🌙 Modo escuro"
    : "☀️ Modo claro";
});

$("closeDialog").onclick = () =>
  $("profileDialog").close();

$("profileDialog").addEventListener("click", e => {
  if (e.target === $("profileDialog"))
    $("profileDialog").close();
});

if ($("profileVisibility") && !$("profileVisibility").closest("[hidden]"))
  $("profileVisibility").onclick = alterarPrivacidade;

document.addEventListener(
    'easyintern:privacidade-alterada',
    carregarPrivacidade
);

carregarPrivacidade();
pesquisar();

// EI2-CENTRAL-CONEXOES

function instalarCentralConexoes() {
    const grid = $("peopleGrid");

    if (!grid) return;

    const central = criar("section", "ei2-network-center");
    central.style.marginBottom = "20px";

    const titulo = criar("h3", "ei2-network-title", "Minha rede");

    const atualizar = criar(
        "button", "outline", "Atualizar solicitações"
    );

    atualizar.type = "button";

    const lista = criar("div", "ei2-network-list");

    central.append(titulo, atualizar, lista);
    grid.before(central);

    async function carregar() {
        atualizar.disabled = true;

        try {
            const dados = await api("/api/social/conexoes");
            const items = dados.items || [];
            conexoesCache = items;
            atualizarBotoesSocial();

            const recebidas = items.filter(
                c => c.status === "pendente" &&
                     c.direcao === "recebida"
            );

            const enviadas = items.filter(
                c => c.status === "pendente" &&
                     c.direcao === "enviada"
            );

            const aceitas = items.filter(
                c => c.status === "aceita"
            );

            const recusadas = items.filter(
                c => c.status === "recusada"
            );

            lista.replaceChildren();

            lista.append(criar(
                "p", "meta",
                `${aceitas.length} conexões | ` +
                `${recebidas.length} recebidas | ` +
                `${enviadas.length} enviadas`
            ));

            function grupo(nome, registros, tipo) {
                const bloco = criar("div", "ei2-network-group");
                bloco.dataset.grupo = tipo;
                bloco.style.marginTop = "16px";


                const cabecalho = criar("div", "ei2-network-group-header");

                cabecalho.append(
                    criar("h3", "", nome),
                    criar("span", "ei2-social-count", String(registros.length))
                );

                bloco.append(cabecalho);



                if (!registros.length) {
                    const vazio = criar("div", "ei2-network-empty-final");

                    const textos = {
                        recebidas: [
                            "Nenhuma solicita\u00e7\u00e3o recebida",
                            "Novos convites aparecer\u00e3o aqui."
                        ],
                        enviadas: [
                            "Nenhuma solicita\u00e7\u00e3o enviada",
                            "Explore pessoas e amplie sua rede."
                        ],
                        aceitas: [
                            "Sua rede come\u00e7a aqui",
                            "Conecte-se com estudantes e profissionais."
                        ]
                    };

                    const simbolos = {
                        recebidas: "\u2709",
                        enviadas: "\u2197",
                        aceitas: "\u2667"
                    };

                    const texto = textos[tipo] || [
                        "Nenhum registro",
                        "Nenhuma atividade nesta categoria."
                    ];

                    vazio.append(
                        criar("div", "ei2-network-symbol", simbolos[tipo] || "\u2606"),
                        criar("h4", "", texto[0]),
                        criar("p", "", texto[1])
                    );

                    if (tipo === "aceitas" || tipo === "enviadas") {
                        const explorar = criar("button", "primary", "Descobrir pessoas");

                        explorar.type = "button";

                        explorar.onclick = () =>
                            root.querySelector(
                                '.ei2-social-navigation [data-mode="discover"]'
                            )?.click();

                        vazio.append(explorar);
                    }

                    bloco.append(vazio);
                }

                registros.forEach(c => {
                    const item = criar("article", "ei2-network-person");
                    item.style.marginTop = "8px";


                    const nomePessoa = c.nome_completo || "Perfil indispon\u00edvel";

                    const iniciais = c.nome_completo
                        ? c.nome_completo.trim().split(/\s+/)
                            .slice(0, 2)
                            .map(x => x[0])
                            .join("")
                            .toUpperCase()
                        : "?";

                    const cabecalhoPessoa = criar("div", "ei2-network-contact");

                    const avatar = criar(
                        "div", "ei2-network-avatar", iniciais
                    );

                    const dados = criar("div", "ei2-network-contact-info");

                    const estado = tipo === "aceitas"
                        ? "Conectado"
                        : tipo === "recebidas"
                            ? "Aguardando sua resposta"
                            : tipo === "recusadas"
                                ? "Solicita\u00e7\u00e3o recusada"
                                : "Aguardando resposta";

                    dados.append(
                        criar("h3", "", nomePessoa),
                        criar("p", "", estado)
                    );


                    // EI2-NETWORK-PROFILE-PHOTO

                    if (c.tem_foto_perfil) {
                        carregarImagemSocial(
                            avatar,
                            c.id_candidato,
                            "perfil"
                        );
                    }

                    cabecalhoPessoa.append(avatar, dados);

                    item.append(cabecalhoPessoa);

                    const acoes = criar("div", "actions");

                    function botao(texto, metodo, status) {
                        const b = criar(
                            "button", "outline", texto
                        );

                        b.type = "button";

                        b.onclick = async () => {
                            if (metodo === "DELETE" &&
                                !await confirmarSocial(
            "Remover da sua rede?",
            "Deseja continuar com esta a\u00e7\u00e3o?",
            "Confirmar"
        ))
                                return;

                            acoes.querySelectorAll("button")
                                .forEach(x => x.disabled = true);

                            try {
                                const op = {method: metodo};

                                if (metodo === "PATCH") {
                                    op.headers = {
                                        "Content-Type":
                                            "application/json"
                                    };

                                    op.body = JSON.stringify({
                                        status
                                    });
                                }

                                await api(
                                    "/api/social/conexoes/" +
                                    c.id_conexao,
                                    op
                                );

                                aviso("Conexão atualizada.");

                            } catch (erro) {
                                aviso(erro.message, "erro");
                            }

                            await carregar();
                        };

                        acoes.append(b);
                    }

                    if (c.status === "pendente" &&
                        c.direcao === "recebida") {
                        botao("Aceitar", "PATCH", "aceita");
                        botao("Recusar", "PATCH", "recusada");
                    } else {
                        botao(
                            c.status === "pendente"
                                ? "Cancelar solicitação"
                                : "Remover",
                            "DELETE"
                        );
                    }


                    if (c.nome_completo) {
                        const perfil = criar("button", "outline", "Ver perfil");

                        perfil.type = "button";

                        perfil.onclick = () =>
                            abrirPerfil(c.id_candidato);

                        acoes.prepend(perfil);
                    }


                    // EI2-NETWORK-DIRECT-CHAT

                    if (c.status === "aceita") {
                        const mensagemDireta = criar(
                            "button", "ei2-network-chat-btn", "Mensagem"
                        );

                        mensagemDireta.type = "button";

                        mensagemDireta.onclick = () => {
                            const menu = document.querySelector(
                                '[data-section="chat"]'
                            );

                            if (!menu) {
                                aviso("Abra a aba Mensagens no painel.");
                                return;
                            }

                            menu.click();

                            window.dispatchEvent(
                                new CustomEvent("ei2-social-chat", {
                                    detail: {
                                        id_candidato: Number(c.id_candidato),
                                        participante_nome:
                                            c.nome_completo || "Contato"
                                    }
                                })
                            );
                        };

                        acoes.prepend(mensagemDireta);
                    }

                    item.append(acoes);


                    bloco.append(item);
                });

                lista.append(bloco);
            }

            grupo("Solicitações recebidas", recebidas, "recebidas");
            grupo("Solicitações enviadas", enviadas, "enviadas");
            grupo("Minhas conexões", aceitas, "aceitas");

            if (recusadas.length) {
                grupo("Solicitações recusadas", recusadas, "recusadas");
            }

        } catch (erro) {
            lista.replaceChildren(
                criar("p", "", erro.message)
            );
        } finally {
            atualizar.disabled = false;
        }
    }

    atualizar.onclick = carregar;
    root.addEventListener("ei2:rede-atualizada", carregar);
    carregar();
}


instalarCentralConexoes();

// EI2-SOCIAL-NAVIGATION

function instalarNavegacaoSocial() {
    const discover = root.querySelector(".discover");
    const central = root.querySelector(".ei2-network-center");
    const tabs = root.querySelector(".tabs");

    if (!discover || !central || !tabs) return;

    const navegacao = criar("nav", "ei2-social-navigation");
    const secoes = [
        ["discover", "Descobrir pessoas"],
        ["network", "Conex\u00f5es"],
        ["requests", "Solicita\u00e7\u00f5es"],
        ["saved", "Perfis salvos"]
    ];

    const botoes = [];

    function selecionar(modo) {
        botoes.forEach(botao => {
            const ativo = botao.dataset.mode === modo;
            botao.classList.toggle("active", ativo);
            botao.setAttribute("aria-pressed", String(ativo));
        });

        discover.dataset.socialMode = modo;

        const explorar = modo === "discover" || modo === "saved";


        central.hidden = explorar;

        central.querySelector(".ei2-network-title").textContent =
            modo === "network"
                ? "Minhas conex\u00f5es"
                : "Solicita\u00e7\u00f5es de conex\u00e3o";

        $("searchPeople").hidden = !explorar;

        root.dispatchEvent(new Event("ei2:rede-atualizada"));

        if (explorar) {
            aba = modo;
            filtrar();
            if (modo === "saved") carregarPerfisSalvos();
        }
    }

    secoes.forEach(([modo, nome]) => {
        const botao = criar("button", "", nome);
        botao.type = "button";
        botao.dataset.mode = modo;
        botao.onclick = () => selecionar(modo);
        botoes.push(botao);
        navegacao.append(botao);
    });

    discover.prepend(navegacao);
    tabs.hidden = true;

    selecionar("discover");
}

instalarNavegacaoSocial();
carregarPerfisSalvos();






// MARCO - VIS-29 SEARCHABLE FILTERS

function iniciarFiltrosPesquisaveis() {
    const configuracoes = [
        ['filterCourse', 'Todos os cursos', 'bi-mortarboard'],
        ['filterSkill', 'Todas as habilidades', 'bi-code-slash'],
        ['filterLocation', 'Todas as localidades', 'bi-geo-alt']
    ];

    const controles = [];

    const normalizar = valor => String(valor || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase();

    configuracoes.forEach(([id, placeholder, icone]) => {
        const select = $(id);
        if (!select) return;

        const wrapper = document.createElement('div');
        wrapper.className = 'ei2-people-filter-search';

        const input = document.createElement('input');
        input.type = 'text';
        input.id = id + '-search';
        input.placeholder = placeholder;
        input.autocomplete = 'off';
        input.readOnly = true;
        input.inputMode = 'none';

        const lista = document.createElement('div');
        lista.className = 'ei2-people-filter-list';
        lista.id = id + '-options';
        lista.hidden = true;

        input.setAttribute('role', 'combobox');
        input.setAttribute('aria-autocomplete', 'none');
        input.setAttribute('aria-expanded', 'false');
        input.setAttribute('aria-controls', lista.id);

        lista.setAttribute('role', 'listbox');
        lista.setAttribute(
            'aria-label',
            select.getAttribute('aria-label') || placeholder
        );

        const label = select.closest('label');
        if (label) label.htmlFor = input.id;

        select.hidden = true;
        select.tabIndex = -1;

        select.after(wrapper);
        wrapper.append(input, lista);

        let ativo = -1;
        let opcoes = [];

        function sincronizar() {
            input.value = select.value
                ? select.selectedOptions[0]?.textContent || ''
                : '';
        }

        function fechar() {
            lista.hidden = true;
            input.setAttribute('aria-expanded', 'false');
            input.removeAttribute('aria-activedescendant');
            sincronizar();
        }

        function escolher(valor) {
            select.value = valor;
            sincronizar();
            fechar();

            select.dispatchEvent(
                new Event('change', {bubbles: true})
            );
        }

        function desenhar(termo = '') {
            lista.replaceChildren();
            ativo = -1;
            input.removeAttribute('aria-activedescendant');

            opcoes = Array.from(select.options).filter(opcao =>
                normalizar(opcao.textContent)
                    .includes(normalizar(termo))
            );

            opcoes.forEach((opcao, indice) => {
                const item = document.createElement('div');
                item.className = 'ei2-people-filter-option';
                item.id = lista.id + '-' + indice;

                item.setAttribute('role', 'option');
                item.setAttribute(
                    'aria-selected',
                    String(select.value === opcao.value)
                );

                const icon = document.createElement('i');
                icon.className = 'bi ' + icone;
                icon.setAttribute('aria-hidden', 'true');

                const texto = document.createElement('span');
                texto.textContent = opcao.textContent;

                item.append(icon, texto);

                item.addEventListener('mousedown', evento => {
                    evento.preventDefault();
                });

                item.addEventListener('click', evento => {
                    evento.preventDefault();
                    evento.stopPropagation();

                    escolher(opcao.value);

                    fechar();
                });

                lista.append(item);
            });

            if (!opcoes.length) {
                const vazio = document.createElement('div');
                vazio.className = 'ei2-people-filter-option';
                vazio.textContent = 'Nenhuma op\u00e7\u00e3o encontrada.';
                lista.append(vazio);
            }

            lista.hidden = false;
            input.setAttribute('aria-expanded', 'true');
        }

        input.addEventListener('focus', () => {
            controles.forEach(c => {
                if (c.input !== input) c.fechar();
            });

            desenhar();
        });

        input.addEventListener('click', evento => {
            evento.stopPropagation();
            if (lista.hidden) desenhar();
        });

        input.addEventListener('input', () => {
            desenhar(input.value);
        });

        input.addEventListener('blur', fechar);

        input.addEventListener('keydown', evento => {
            if (evento.key === 'Escape') {
                fechar();
                return;
            }

            if (evento.key === 'ArrowDown' ||
                evento.key === 'ArrowUp') {

                evento.preventDefault();

                if (lista.hidden) desenhar();
                if (!opcoes.length) return;

                ativo = evento.key === 'ArrowDown'
                    ? Math.min(ativo + 1, opcoes.length - 1)
                    : Math.max(ativo - 1, 0);

                Array.from(lista.children).forEach((item, i) => {
                    item.classList.toggle('ativo', i === ativo);
                });

                const item = lista.children[ativo];

                input.setAttribute(
                    'aria-activedescendant', item.id
                );

                item.scrollIntoView({block: 'nearest'});
            }

            if (evento.key === 'Enter' &&
                !lista.hidden && ativo >= 0) {

                evento.preventDefault();
                escolher(opcoes[ativo].value);
            }
        });

        select.addEventListener('change', sincronizar);

        new MutationObserver(() => {
            if (lista.hidden) sincronizar();
            else desenhar(input.value);
        }).observe(select, {childList: true});

        controles.push({input, fechar, sincronizar});
        sincronizar();
    });

    $('clearPeopleFilters')?.addEventListener('click', () => {
        controles.forEach(c => c.fechar());
    });
}


// EI2-PEOPLE-DYNAMIC-FILTERS

function atualizarFiltrosPessoas() {
  const filtros = {
    filterCourse: pessoas.flatMap(p =>
      String(p.formacao || '').split(',')
    ),
    filterSkill: pessoas.flatMap(p => habilidades(p)),
    filterLocation: pessoas.map(p =>
      [p.cidade, p.uf].filter(Boolean).join(', ')
    )
  };

  Object.entries(filtros).forEach(([id, valores]) => {
    const select = $(id);
    if (!select) return;

    const selecionado = select.value;

    const opcoes = [...new Set(
      valores.map(v => v.trim()).filter(Boolean)
    )].sort((a,b) => a.localeCompare(b, 'pt-BR'));

    select.options.length = 1;

    opcoes.forEach(valor => {
      select.add(new Option(valor, valor));
    });

    if (selecionado && !opcoes.includes(selecionado)) {
      select.add(new Option(selecionado, selecionado));
    }

    select.value = selecionado;
  });
}

function atendeFiltrosPessoas(p) {
  const curso = $('filterCourse')?.value || '';
  const habilidade = $('filterSkill')?.value || '';
  const local = $('filterLocation')?.value || '';

  const cursos = String(p.formacao || '')
    .split(',').map(v => v.trim());

  const localPessoa = [p.cidade, p.uf]
    .filter(Boolean).join(', ');

  return (!curso || cursos.includes(curso))
      && (!habilidade || habilidades(p).includes(habilidade))
      && (!local || localPessoa === local);
}

['filterCourse', 'filterSkill', 'filterLocation']
  .forEach(id => {
    $(id)?.addEventListener('change', filtrar);
  });

$('clearPeopleFilters')?.addEventListener('click', () => {
  ['filterCourse', 'filterSkill', 'filterLocation', 'areaFilter']
    .forEach(id => {
      if ($(id)) $(id).value = '';
    });

  filtrar();
});

iniciarFiltrosPesquisaveis();






})();


// EI2-GABRIEL-NAVIGATION-SCROLL
const secaoPessoas = document.getElementById('section-pessoas');

if (secaoPessoas) {
    new MutationObserver(() => {
        if (secaoPessoas.classList.contains('active')) {
            window.scrollTo(0, 0);
            for (let el = secaoPessoas.parentElement; el; el = el.parentElement) {
                el.scrollTop = 0;
            }
        }
    }).observe(secaoPessoas, {
        attributes: true,
        attributeFilter: ['class']
    });
}
