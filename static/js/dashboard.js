/**
 * dashboard.js — EasyIntern
 *
 * Painéis de Candidato e Empresa
 * Autenticação JWT, APIs, estatísticas, candidaturas,
 * vagas, navegação, gráficos e personalização.
 *
 * Os dados profissionais são obtidos das APIs.
 * Nenhum dado fictício substitui falhas do backend.
 */

'use strict';

// ============================================================
// NUMBERFLOW — FALLBACK
// ============================================================

if (
  typeof window !== 'undefined' &&
  'customElements' in window &&
  !customElements.get('number-flow')
) {
  class NumberFlowElementFallback extends HTMLElement {
    constructor() {
      super();
      this._value = 0;
      this.format = { maximumFractionDigits: 0 };
      this.animated = true;
      this.numberSuffix = '';
      this.trend = 0;
    }

    connectedCallback() {
      const texto = this.textContent.trim();

      if (texto && texto !== '—') {
        const numero = parseFloat(
          texto.replace(/[^\d.-]/g, '')
        );

        if (Number.isFinite(numero)) {
          this._value = numero;
        }
      }
    }

    update(valor) {
      const numero = Number(valor);

      const destino = Number.isFinite(numero)
        ? numero
        : 0;

      if (!this.animated) {
        this._value = destino;
        this.render();
        return;
      }

      const inicio = this._value;
      const final = destino;
      const duracao = 600;
      const inicioTempo = performance.now();

      this._value = destino;

      const animar = (agora) => {
        const progresso = Math.min(
          1,
          (agora - inicioTempo) / duracao
        );

        const suavizacao =
          1 - Math.pow(1 - progresso, 3);

        const atual =
          inicio + (final - inicio) * suavizacao;

        this.render(atual);

        if (progresso < 1) {
          requestAnimationFrame(animar);
        } else {
          this.render(final);
        }
      };

      requestAnimationFrame(animar);
    }

    render(valor = this._value) {
      let texto;

      if (this.format?.style === 'percent') {
        texto = `${Math.round(valor * 100)}%`;
      } else if (this.format?.style === 'currency') {
        texto = `R$ ${Math.round(valor)}`;
      } else {
        texto = Math.round(valor).toLocaleString('pt-BR');
      }

      this.textContent = texto + (this.numberSuffix || '');
    }
  }

  customElements.define(
    'number-flow',
    NumberFlowElementFallback
  );
}

// ============================================================
// CONFIGURAÇÃO DAS APIS
// ============================================================

const API = {
  me: '/api/auth/me',

  stats_cand: '/dashboard/api/candidato/stats',
  perfil_cand: '/dashboard/api/candidato/perfil',
  candidaturas: '/dashboard/api/candidato/candidaturas',
  recomendadas: '/dashboard/api/candidato/vagas-recomendadas',
  candidatar: '/dashboard/api/candidato/candidatar',

  stats_emp: '/dashboard/api/empresa/stats',
  vagas_emp: '/dashboard/api/empresa/vagas',
  criar_vaga: '/dashboard/api/empresa/vagas',

  fechar_vaga: (id) =>
    `/dashboard/api/empresa/vagas/${id}`,

  candidatos_vaga: (id) =>
    `/dashboard/api/empresa/candidatos/${id}`,

  update_status: (id) =>
    `/dashboard/api/empresa/candidaturas/${id}/status`
};

// API POST de candidaturas implementada e habilitada.
const CANDIDATURAS_HABILITADAS = true;

// ============================================================
// ESTADO DA APLICAÇÃO
// ============================================================

let currentUser = null;

const dashPanel = document.body.dataset.panel;

let allCandidaturas = [];
let candidaturasRecentes = [];
const candState = {
  pagina: 1,
  limite: 20,
  filtro: 'todos',
  proxima: false,
  requestId: 0,
  carregando: false
};
let allVagasRec = [];
let allVagasEmp = [];

let currentVagaIdCandidatos = null;
let currentCandidaturaId = null;
let _pendingVagaId = null;

let _dashCarouselAutoplayTimer = null;

// ============================================================
// FUNÇÕES AUXILIARES
// ============================================================

function escHtml(valor) {
  if (valor === null || valor === undefined) {
    return '';
  }

  return String(valor)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getToken() {
  return (
    localStorage.getItem('easyintern_token') ||
    localStorage.getItem('ag_token')
  );
}

function limparSessao() {
  sessionStorage.removeItem('easyintern_token');
  sessionStorage.removeItem('ag_token');
  sessionStorage.removeItem('easyintern_user');
  sessionStorage.removeItem('ag_user');

  localStorage.removeItem('easyintern_token');
  localStorage.removeItem('ag_token');
  localStorage.removeItem('easyintern_user');
  localStorage.removeItem('ag_user');
}

async function encerrarSessaoSegura() {
  const token = getToken();

  if (token) {
    try {
      const resposta = await fetch('/api/auth/logout', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`
        },
        signal: AbortSignal.timeout(10000)
      });

      if (!resposta.ok && resposta.status !== 401) {
        throw new Error('Revogacao nao confirmada.');
      }

    } catch (erro) {
      alert(
        'Nao foi possivel confirmar o encerramento da sessao. ' +
        'Tente novamente antes de sair.'
      );

      return false;
    }
  }

  // GAB-V19: resposta de logout antigo nunca encerra uma nova conta.
  if (getToken() !== token) return false;
  limparSessao();

  window.location.replace('/');

  return true;
}


function protegerSessaoRestaurada() {
  if (!location.pathname.startsWith('/dashboard/')) return;

  if (!getToken()) {
    limparSessao();
    location.replace('/');
  }
}


window.addEventListener('pageshow', async evento => {
  protegerSessaoRestaurada();

  const token = getToken();

  if (!evento.persisted || !token) return;

  if (!location.pathname.startsWith('/dashboard/')) return;

  try {
    const resposta = await fetch('/api/auth/me', {
      headers: {
        Authorization: `Bearer ${token}`
      },
      cache: 'no-store',
      signal: AbortSignal.timeout(10000)
    });

    if (
      [401, 403].includes(resposta.status) &&
      getToken() === token
    ) {
      limparSessao();
      location.replace('/');
    }
  } catch {
    showToast(
      'Nao foi possivel verificar a sessao restaurada.',
      'error'
    );
  }
});

window.addEventListener('storage', evento => {
  if (
    evento.key === null ||
    evento.key === 'easyintern_token' ||
    evento.key === 'ag_token'
  ) {
    protegerSessaoRestaurada();
  }
});


// GAB-V9: texto simples, sem interpretar HTML fornecido por um modelo.
function formatarRespostaSinho(valor) {
  return String(valor ?? '').replace(/\r\n?/g, '\n').split('\n').map(linha => {
    return linha.replace(/^\s{0,3}#{1,6}\s+/, '')
      .replace(/^\s*[-*+]\s+/, '• ')
      .replace(/\*\*([^*\n]+)\*\*/g, '$1')
      .replace(/__([^_\n]+)__/g, '$1')
      .replace(/(?<!\*)\*([^*\n]+)\*(?!\*)/g, '$1')
      .replace(/^\s*\*{2,}\s*|\s*\*{2,}\s*$/g, '');
  }).join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

async function apiFetch(url, body = null, method = 'GET') {
  const token = getToken();

  const headers = {
    Accept: 'application/json'
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  if (body !== null && body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  let resposta;

  try {
    resposta = await fetch(url, {
      method,
      headers,
      body:
        body !== null && body !== undefined
          ? JSON.stringify(body)
          : undefined
    });
  } catch {
    throw new Error(
      'Não foi possível conectar ao servidor.'
    );
  }

  let dados = null;

  const contentType =
    resposta.headers.get('content-type') || '';

  if (contentType.includes('application/json')) {
    try {
      dados = await resposta.json();
    } catch {
      throw new Error(
        'O servidor retornou uma resposta inválida.'
      );
    }
  }

  if (
    resposta.status === 401 &&
    token &&
    getToken() === token
  ) {
    limparSessao();
    location.replace('/');
  }

  if (!resposta.ok) {
    let mensagem = `Erro ${resposta.status} na requisição.`;

    if (typeof dados?.detail === 'string') {
      mensagem = dados.detail;
    } else if (Array.isArray(dados?.detail)) {
      mensagem = dados.detail
        .map(item => item.msg || 'Dados inválidos.')
        .join(' · ');
    }

    const erro = new Error(mensagem);
    erro.status = resposta.status;

    throw erro;
  }

  return dados;
}

function showToast(
  mensagem,
  tipo = 'info',
  duracao = 3500
) {
  const container = document.getElementById(
    'toast-container'
  );

  if (!container) return;

  const icones = {
    success: 'bi-check-circle-fill',
    error: 'bi-exclamation-circle-fill',
    info: 'bi-info-circle-fill'
  };

  const toast = document.createElement('div');
  toast.className = `toast ${tipo}`;

  toast.setAttribute(
    'role',
    tipo === 'error' ? 'alert' : 'status'
  );

  toast.setAttribute('aria-atomic', 'true');


  toast.innerHTML = `
    <i class="bi ${icones[tipo] || icones.info}" aria-hidden="true"></i>
    <span>${escHtml(mensagem)}</span>
  `;

  container.appendChild(toast);

  setTimeout(() => toast.remove(), duracao);
}

function setText(id, valor) {
  const elemento = document.getElementById(id);

  if (!elemento) return;

  const flow =
    elemento.tagName?.toLowerCase() === 'number-flow'
      ? elemento
      : elemento.querySelector?.('number-flow');

  if (flow && typeof flow.update === 'function') {
    const texto = String(valor);
    const numero = Number.parseFloat(
      texto.replace(/[^\d.-]/g, '')
    );

    if (Number.isFinite(numero)) {
      flow.numberSuffix = texto.includes('%') ? '%' : '';
      flow.update(numero);
      return;
    }
  }

  elemento.textContent = valor ?? '—';
}

function updateNumberFlow(
  elementoOuId,
  valor,
  opcoes = {}
) {
  const elemento =
    typeof elementoOuId === 'string'
      ? document.getElementById(elementoOuId)
      : elementoOuId;

  if (!elemento) return;

  const flow =
    elemento.tagName?.toLowerCase() === 'number-flow'
      ? elemento
      : elemento.querySelector?.('number-flow');

  const destino = flow || elemento;
  const numero = Number(valor);

  if (typeof destino.update === 'function') {
    if (opcoes.format) {
      destino.format = opcoes.format;
    }

    if (opcoes.numberSuffix !== undefined) {
      destino.numberSuffix = opcoes.numberSuffix;
    }

    if (opcoes.animated !== undefined) {
      destino.animated = opcoes.animated;
    }

    destino.update(
      Number.isFinite(numero) ? numero : 0
    );
  } else {
    destino.textContent = Number.isFinite(numero)
      ? `${numero}${opcoes.numberSuffix || ''}`
      : '—';
  }
}

function formatDate(data) {
  if (!data) return '—';

  const objeto = new Date(data);

  if (Number.isNaN(objeto.getTime())) {
    return '—';
  }

  return objeto.toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  });
}

function formatarMoeda(valor) {
  if (valor === null || valor === undefined) {
    return 'Bolsa não informada';
  }

  const numero = Number(valor);

  if (!Number.isFinite(numero)) {
    return 'Bolsa não informada';
  }

  return numero.toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL'
  });
}

// ============================================================
// VERIFICAÇÃO DOS SCORES DE IA
// ============================================================

function scoreValido(match) {
  return (
    match != null &&
    match.avaliado !== false &&
    match.score !== null &&
    match.score !== undefined &&
    match.score !== '' &&
    Number.isFinite(Number(match.score))
  );
}

function obterScore(match) {
  if (!scoreValido(match)) {
    return null;
  }

  return Math.max(
    0,
    Math.min(100, Number(match.score))
  );
}

function obterCorScore(match) {
  const score = obterScore(match);

  if (score === null) return '#6b7280';
  if (score >= 80) return '#20b479';
  if (score >= 60) return '#3b82f6';
  if (score >= 40) return '#f59e0b';

  return '#6b7280';
}

function scoreTexto(match) {
  const score = obterScore(match);

  return score === null
    ? 'Não avaliado'
    : `${Math.round(score)}%`;
}

function matchBadgeHtml(match) {
  const avaliado = scoreValido(match);

  return `
    <div class="match-badge">
      <span
        class="match-score-big"
        style="
          color:${obterCorScore(match)};
          ${!avaliado ? 'font-size:.75rem;' : ''}
        "
      >
        ${scoreTexto(match)}
      </span>

      <span class="match-label-small">
        ${match?.estimado ? (avaliado ? 'Match estimado' : 'Sem requisitos') : (avaliado ? 'IA match' : 'IA pendente')}
      </span>
    </div>
  `;
}

function scoreBarHtml(
  score,
  cor = '#22c55e'
) {
  if (
    score === null ||
    score === undefined ||
    !Number.isFinite(Number(score))
  ) {
    return `
      <span style="
        font-size:.8125rem;
        color:var(--text-muted);
      ">
        Não avaliado
      </span>
    `;
  }

  const numero = Math.max(
    0,
    Math.min(100, Number(score))
  );

  return `
    <span style="
      font-size:.875rem;
      font-weight:700;
      color:${escHtml(cor)};
    ">
      ${numero}%
    </span>

    <div class="score-bar-wrap">
      <div
        class="score-bar"
        style="
          width:0%;
          background:${escHtml(cor)};
        "
        data-target="${numero}"
      ></div>
    </div>
  `;
}

function animateScoreBars() {
  document
    .querySelectorAll('.score-bar[data-target]')
    .forEach(barra => {
      setTimeout(() => {
        barra.style.width =
          `${Number(barra.dataset.target) || 0}%`;
      }, 100);
    });
}

// ============================================================
// STATUS E MODALIDADE
// ============================================================

function statusBadge(statusAtual) {
  const mapa = {
    pendente: [
      '<i class="bi bi-clock"></i> Pendente',
      'status-pendente'
    ],
    em_analise: [
      '<i class="bi bi-search"></i> Em Análise',
      'status-em_analise'
    ],
    entrevista: [
      '<i class="bi bi-calendar-event"></i> Entrevista',
      'status-entrevista'
    ],
    aprovado: [
      '<i class="bi bi-check-circle"></i> Aprovado',
      'status-aprovado'
    ],
    reprovado: [
      '<i class="bi bi-x-circle"></i> Reprovado',
      'status-reprovado'
    ]
  };

  const [rotulo, classe] =
    mapa[statusAtual] || [
      escHtml(statusAtual || 'Não informado'),
      'status-pendente'
    ];

  return `
    <span class="cand-status-badge ${classe}">
      ${rotulo}
    </span>
  `;
}

function modalidadePill(modalidade) {
  const mapa = {
    presencial:
      '<i class="bi bi-building"></i> Presencial',
    remoto:
      '<i class="bi bi-globe2"></i> Remoto',
    hibrido:
      '<i class="bi bi-shuffle"></i> Híbrido'
  };

  return `
    <span class="meta-pill">
      ${mapa[modalidade] || escHtml(modalidade)}
    </span>
  `;
}

// ============================================================
// AUTENTICAÇÃO
// ============================================================

async function authGuard() {
  if (!getToken()) {
    window.location.replace('/auth');
    return false;
  }

  try {
    const usuario = await apiFetch(API.me);

    if (
      !usuario ||
      !usuario.nome ||
      !['candidato', 'empresa'].includes(usuario.tipo)
    ) {
      throw new Error('Sessão inválida.');
    }

    if (usuario.tipo !== dashPanel) {
      window.location.replace(
        usuario.tipo === 'candidato'
          ? '/dashboard/candidato'
          : '/dashboard/empresa'
      );

      return false;
    }

    currentUser = usuario;

    const saudacao = document.getElementById(
      'dash-greeting'
    );

    if (saudacao) {
      saudacao.textContent =
        dashPanel === 'empresa'
          ? `${usuario.nome} · Recrutamento`
          : `Olá, ${usuario.nome} 👋`;
    }

    return true;

  } catch (erro) {
    console.warn(
      'Falha na autenticação:',
      erro.message
    );

    if (erro.status === 401 || erro.status === 403) {
      limparSessao();
      window.location.replace('/auth');
    } else {
      showToast(
        'Não foi possível verificar sua sessão. Tente atualizar a página.',
        'error'
      );
    }

    return false;
  }
}

function initLogout() {
  const botao = document.getElementById(
    'btn-logout'
  );

  if (!botao) return;

  botao.addEventListener('click', (event) => {
    event.preventDefault();
    event.stopImmediatePropagation();
    const existente = document.getElementById('ei2-logout-dialog');
    if (existente) return;
    const dialog = document.createElement('dialog');
    dialog.id = 'ei2-logout-dialog';
    dialog.className = 'ei2-logout-dialog';
    dialog.setAttribute('aria-labelledby', 'ei2-logout-title');
    dialog.setAttribute('aria-describedby', 'ei2-logout-description');
    dialog.innerHTML = `
      <form method="dialog">
        <div class="ei2-logout-icon" aria-hidden="true"><i class="bi bi-box-arrow-right"></i></div>
        <h2 id="ei2-logout-title">Deseja sair do EasyIntern?</h2>
        <p id="ei2-logout-description">Sua sessão será encerrada e você precisará entrar novamente para acessar seu painel.</p>
        <div class="ei2-logout-actions">
          <button type="submit" value="cancel" autofocus>Permanecer</button>
          <button type="submit" value="logout">Sair da conta</button>
        </div>
      </form>`;
    document.body.appendChild(dialog);
    dialog.addEventListener('close', async () => {
      const sair = dialog.returnValue === 'logout';
      dialog.remove();
      if (sair) {
        await encerrarSessaoSegura();
      } else {
        botao.focus();
      }
    }, { once: true });
    dialog.showModal();
  }, true);
}

// ============================================================
// SIDEBAR
// ============================================================

function initSidebar() {
  const sidebar = document.getElementById(
    'dash-sidebar'
  );

  const overlay = document.getElementById(
    'sidebar-overlay'
  );

  const botao = document.getElementById(
    'btn-menu-toggle'
  );

  const fechar = () => {
    sidebar?.classList.remove('is-open');
    overlay?.classList.remove('is-open');
    document.body.classList.remove('sidebar-open');

    botao?.setAttribute('aria-expanded', 'false');

    if (botao) {
      botao.title = 'Abrir menu de navegação';
      botao.setAttribute(
        'aria-label',
        'Abrir menu de navegação'
      );

      const texto = botao.querySelector('span');
      const icone = botao.querySelector('i');

      if (texto) texto.textContent = 'Menu';
      if (icone) icone.className = 'bi bi-list';
    }
  };

  botao?.addEventListener('click', () => {
    const aberto = !sidebar?.classList.contains(
      'is-open'
    );

    sidebar?.classList.toggle('is-open', aberto);
    overlay?.classList.toggle('is-open', aberto);

    document.body.classList.toggle(
      'sidebar-open',
      aberto
    );

    botao.setAttribute(
      'aria-expanded',
      String(aberto)
    );

    const texto = botao.querySelector('span');
    const icone = botao.querySelector('i');

    if (texto) {
      texto.textContent = aberto ? 'Fechar' : 'Menu';
    }

    if (icone) {
      icone.className = aberto
        ? 'bi bi-x-lg'
        : 'bi bi-list';
    }
  });

  overlay?.addEventListener('click', fechar);

  document.addEventListener('keydown', evento => {
    if (evento.key === 'Escape') {
      fechar();
    }
  });
}

// ============================================================
// NAVEGAÇÃO
// ============================================================

function navigateTo(secao, modoHistorico = 'push') {
  const destino = document.getElementById(
    `section-${secao}`
  );

  if (!destino || !destino.classList.contains('dash-section')) return;

  const url = new URL(window.location.href);
  const atual = url.searchParams.get('secao') || 'overview';
  url.searchParams.set('secao', secao);
  if (modoHistorico === 'replace' && url.href !== window.location.href) {
    history.replaceState(history.state, '', url);
  } else if (modoHistorico === 'push' && atual !== secao) {
    history.pushState(history.state, '', url);
  }

  document
    .querySelectorAll('.dash-section.active')
    .forEach(elemento => {
      if (elemento !== destino) elemento.classList.remove('active');
    });

  if (!destino.classList.contains('active')) destino.classList.add('active');

  const navDestino = document.getElementById(`nav-${secao}`);
  document.querySelectorAll('.nav-item.active').forEach(item => {
    if (item !== navDestino) item.classList.remove('active');
  });
  if (navDestino && !navDestino.classList.contains('active')) {
    navDestino.classList.add('active');
  }

  document
    .getElementById('dash-sidebar')
    ?.classList.remove('is-open');

  document
    .getElementById('sidebar-overlay')
    ?.classList.remove('is-open');

  document.body.classList.remove('sidebar-open');

  const botaoMenu = document.getElementById(
    'btn-menu-toggle'
  );

  if (botaoMenu) {
    botaoMenu.setAttribute('aria-expanded', 'false');

    const texto = botaoMenu.querySelector('span');
    const icone = botaoMenu.querySelector('i');

    if (texto) texto.textContent = 'Menu';
    if (icone) icone.className = 'bi bi-list';
  }

  const titulos = {
    overview: 'Início',
    candidaturas: 'Minhas Candidaturas',
    chat: 'Mensagens',
    notificacoes: 'Notifica\u00e7\u00f5es',
    recomendadas: 'Vagas Recomendadas',
    perfil:
      dashPanel === 'empresa'
        ? 'Perfil da Empresa'
        : 'Meu Perfil',
    vagas: 'Vagas Publicadas',
    processos: 'Processos seletivos',
    candidatos: 'Candidatos — Ranking IA',
    'nova-vaga': 'Publicar Nova Vaga',
    projetos: 'Meu portfólio',
    configuracoes: 'Configurações'
  };

  const titulo = titulos[secao] || secao;
  if (document.getElementById('page-title')?.textContent !== titulo) {
    setText('page-title', titulo);
  }
  delete document.documentElement.dataset.ei2RestoringSection;
}

function initNavigation() {
  document
    .querySelectorAll('.nav-item[data-section]')
    .forEach(item => {

item.addEventListener('click', evento => {
  evento.preventDefault();

  if (item.dataset.section === 'nova-vaga') {
    prepararNovaVaga();
  }

  navigateTo(item.dataset.section);
});

    });

  document
    .querySelectorAll('[data-section]')
    .forEach(elemento => {
      if (elemento.classList.contains('nav-item')) {
        return;
      }

      elemento.addEventListener('click', evento => {
        evento.preventDefault();
        navigateTo(elemento.dataset.section);
      });
    });

  document
    .getElementById('user-avatar')
    ?.addEventListener('click', () => {
      navigateTo('perfil');
    });


[
  'btn-nova-vaga-header',
  'btn-nova-vaga-card',
  'btn-nova-vaga-section'
].forEach(id => {
  document
    .getElementById(id)
    ?.addEventListener('click', () => {
      prepararNovaVaga();
      navigateTo('nova-vaga');
    });
});

}

// ============================================================
// TEMA
// ============================================================

function initThemeControl() {
  const botoes = document.querySelectorAll(
    '#btn-theme-toggle, .btn-theme-toggle, ' +
    '#header-theme-toggle, .theme-toggle'
  );

  if (!botoes.length) return;

  const aplicar = tema => {
    const escuro = tema === 'dark';
    const destino = escuro ? 'dark' : 'light';
    if (document.documentElement.dataset.ei2InitialTheme !== destino) {
      document.documentElement.dataset.ei2InitialTheme = destino;
    }

    if (escuro) {
      if (document.body.dataset.theme !== 'dark') document.body.dataset.theme = 'dark';
    } else if (document.body.hasAttribute('data-theme')) {
      delete document.body.dataset.theme;
    }

    botoes.forEach(botao => {
      const pressionado = String(escuro);
      if (botao.getAttribute('aria-pressed') !== pressionado) {
        botao.setAttribute('aria-pressed', pressionado);
      }

      const texto = botao.querySelector('span');

      if (texto) {
        const rotulo = escuro ? 'Ativar modo claro' : 'Ativar modo escuro';
        if (texto.textContent !== rotulo) texto.textContent = rotulo;
      }

      botao
        .querySelector('.theme-icon--sun')
        ?.toggleAttribute('hidden', !escuro);

      botao
        .querySelector('.theme-icon--moon')
        ?.toggleAttribute('hidden', escuro);
    });
  };

  // M25: preferência de tema é local por conta neste MVP.
  // A coluna candidatos.modo_escuro fica reservada para sincronização futura.
  const chaveTema = getProfileStorageKey('easyintern-dashboard-theme');
  // V47: use a mesma regra do bootstrap, apos confirmar a identidade.
  let temaInicial = 'light';
  try {
    const salvo = prefGet(chaveTema);
    const publico = localStorage.getItem('easyintern_auth_theme');
    if (salvo === 'dark' || salvo === 'light') temaInicial = salvo;
    else if (publico === 'dark' || publico === 'light') temaInicial = publico;
    if (chaveTema && salvo !== 'dark' && salvo !== 'light') prefSet(chaveTema, temaInicial);
    localStorage.setItem('easyintern_auth_theme', temaInicial);
  } catch (_) {}
  aplicar(temaInicial);

  botoes.forEach(botao => {
    botao.addEventListener('click', () => {
      const proximo =
        document.body.dataset.theme === 'dark'
          ? 'light'
          : 'dark';

      aplicar(proximo);

      try {
        prefSet(chaveTema, proximo);
        localStorage.setItem('easyintern_auth_theme', proximo);
      } catch (_) {}
    });
  });
}

// ============================================================
// DONUT CHART
// ============================================================

function animateDonut(score) {
  const progresso = document.getElementById(
    'donut-progress'
  );

  const rotulo = document.getElementById(
    'donut-score'
  );

  if (!progresso || !rotulo) return;

  if (
    score === null ||
    score === undefined ||
    !Number.isFinite(Number(score))
  ) {
    progresso.style.strokeDasharray = '0 326.73';
    rotulo.textContent = '—';
    return;
  }

  const numero = Math.max(
    0,
    Math.min(100, Number(score))
  );

  const circunferencia = 2 * Math.PI * 52;
  const preenchimento =
    (numero / 100) * circunferencia;

  progresso.style.stroke = obterCorScore({
    score: numero,
    avaliado: true
  });

  progresso.style.strokeDasharray =
    `${preenchimento} ${circunferencia - preenchimento}`;

  rotulo.textContent = `${Math.round(numero)}%`;
}

// ============================================================
// DASHBOARD DO CANDIDATO
// ============================================================

async function loadCandidatoDashboard() {
  carregarPerfilCandidato().catch(erro => {
    console.warn('Falha ao consultar progresso do perfil:', erro);
  });

  await loadCandidatoStats();
  await carregarPerfilCandidato();
  await loadCandidaturas();
  await Promise.all([
    loadVagasRecomendadas(),
    loadTopVagas()
  ]);
}

async function loadCandidatoStats() {
  try {
    const stats = await apiFetch(API.stats_cand);

    if (!stats) {
      throw new Error('Dados não encontrados.');
    }

    // Valores vindos exclusivamente do MySQL.
    setText(
      'stat-total-c',
      stats.total_candidaturas
    );

    setText(
      'stat-aprovadas-v',
      stats.aprovadas
    );

    setText(
      'stat-analise-v',
      stats.em_analise
    );

    setText(
      'badge-candidaturas',
      stats.total_candidaturas
    );

    setText(
      'ei2-final-applications',
      stats.total_candidaturas
    );

    await ei2AtualizarEntrevistas();

    atualizarMediaMatch(stats.taxa_match);

    setText(
      'header-nivel',
      ({
        estagiario: 'Estagiário',
        junior: 'Júnior',
        pleno: 'Pleno'
      })[stats.nivel] || 'Não informado'
    );

    setText('perfil-nome', stats.nome);

    setText(
      'perfil-area',
      stats.area_interesse || 'Não informada'
    );

    setText(
      'perfil-nivel-tag',
      ({
        estagiario: 'Estagiário',
        junior: 'Júnior',
        pleno: 'Pleno'
      })[stats.nivel] || 'Não informado'
    );

    const info = document.getElementById(
      'perfil-info-list'
    );

    if (info) {
      info.innerHTML = [
        stats.cidade && stats.estado
          ? `
            <div class="perfil-info-item">
              <i class="bi bi-geo-alt-fill"></i>
              ${escHtml(stats.cidade)},
              ${escHtml(stats.estado)}
            </div>
          `
          : '',

        `
          <div class="perfil-info-item">
            <i class="bi bi-send-fill"></i>
            ${Number(stats.total_candidaturas) || 0}
            candidatura(s)
          </div>
        `,

        `
          <div class="perfil-info-item">
            <i class="bi bi-check-circle-fill"></i>
            ${Number(stats.aprovadas) || 0}
            aprovação(ões)
          </div>
        `
      ].join('');
    }

    const links = document.getElementById(
      'perfil-links'
    );

    if (links) {
      links.innerHTML = [
        stats.linkedin
          ? `
            <a
              class="perfil-link-btn"
              href="${escHtml(stats.linkedin)}"
              target="_blank"
              rel="noopener noreferrer"
            >
              <i class="bi bi-linkedin"></i>
              LinkedIn
            </a>
          `
          : '',

        stats.github
          ? `
            <a
              class="perfil-link-btn"
              href="${escHtml(stats.github)}"
              target="_blank"
              rel="noopener noreferrer"
            >
              <i class="bi bi-github"></i>
              GitHub
            </a>
          `
          : ''
      ].join('');
    }

  } catch (erro) {
    atualizarMediaMatch(null, true);
    console.warn('Erro nas estatísticas:', erro.message);
    // M20: não conservar números antigos ou demonstrativos após falha.
    ['stat-total-c', 'stat-aprovadas-v', 'stat-analise-v',
     'badge-candidaturas', 'stat-taxa-match',
     'ei2-final-applications', 'ei2-final-interviews'].forEach(id => setText(id, '—'));
    showToast('Não foi possível carregar as estatísticas.', 'error');
  }
}

// ============================================================
// CANDIDATURAS REAIS
// ============================================================


function atualizarMediaMatch(valor, falha = false) {
  const valido = valor !== null &&
    valor !== undefined &&
    Number.isFinite(Number(valor)) &&
    Number(valor) >= 0 &&
    Number(valor) <= 100;

  const media = valido ? Number(valor) : null;

  animateDonut(media);
  setText(
    'stat-taxa-match',
    valido ? `${Math.round(media)}%` : '\u2014'
  );

  const dica = document.getElementById('match-tip');

  if (dica) {
    dica.textContent = falha
      ? 'N\u00e3o foi poss\u00edvel carregar a compatibilidade.'
      : valido
        ? 'Compatibilidade m\u00e9dia das candidaturas avaliadas pela IA.'
        : 'Ainda n\u00e3o existem candidaturas avaliadas pela IA.';
  }
}

function atualizarPaginacaoCandidaturas() {
  const anterior = document.getElementById('cand-anterior');
  const proxima = document.getElementById('cand-proxima');

  if (anterior) {
    anterior.disabled = candState.carregando || candState.pagina <= 1;
  }

  if (proxima) {
    proxima.disabled = candState.carregando || !candState.proxima;
  }

  setText('cand-pagina', `P\u00e1gina ${candState.pagina}`);
}

async function loadCandidaturas(pagina = 1, filtro = candState.filtro) {
  const requestId = ++candState.requestId;

  candState.carregando = true;
  atualizarPaginacaoCandidaturas();

  const params = new URLSearchParams({
    pagina: String(pagina),
    limite: String(candState.limite)
  });

  if (filtro !== 'todos') {
    params.set('situacao', filtro);
  }

  try {

    params.set('com_metadados', 'true');

    const dados = await apiFetch(
      `${API.candidaturas}?${params}`
    );

    if (requestId !== candState.requestId) return;

    if (!dados || !Array.isArray(dados.items)) {
      throw new Error('Formato inv\u00e1lido de candidaturas.');
    }

    const resultado = dados.items;

    if (!resultado.length && pagina > 1) {
      return loadCandidaturas(
        Math.max(1, Math.min(pagina - 1, Number(dados.total_paginas) || 1)),
        filtro
      );
    }

    const temProxima = Boolean(dados.tem_proxima);

    candState.pagina = pagina;
    candState.filtro = filtro;
    candState.proxima = temProxima;
    allCandidaturas = resultado;

    renderCandidaturas('todos');

    if (pagina === 1 && filtro === 'todos') {
      candidaturasRecentes = resultado.slice(0, 5);
      renderTimeline();
    }

  } catch (erro) {
    if (requestId !== candState.requestId) return;

    allCandidaturas = [];
    candState.proxima = false;

    const grid = document.getElementById('candidaturas-grid');

    if (grid) {
      grid.innerHTML = `
        <div class="empty-state">
          <h4>Erro ao carregar candidaturas</h4>
          <p>${escHtml(erro.message)}</p>
        </div>
      `;
    }

  } finally {
    if (requestId === candState.requestId) {
      candState.carregando = false;
      atualizarPaginacaoCandidaturas();
    }
  }
}

function renderCandidaturas(filtro = 'todos') {
  const grid = document.getElementById(
    'candidaturas-grid'
  );

  if (!grid) return;

  const filtradas = filtro === 'todos'
    ? allCandidaturas
    : allCandidaturas.filter(
        candidatura => candidatura.status === filtro
      );

  if (!filtradas.length) {
    grid.innerHTML = `
      <div class="empty-state" style="grid-column:1/-1">
        <i
          class="bi bi-send"
          style="font-size:2rem;color:var(--violet-light)"
        ></i>

        <h4>Nenhuma candidatura encontrada.</h4>

        <p>
          Consulte as vagas disponíveis na seção
          "Vagas Recomendadas".
        </p>
      </div>
    `;

    return;
  }

  grid.innerHTML = filtradas.map(candidatura => {
    const match = candidatura.match || {};

    return `
      <div class="cand-card">

        <div style="
          display:flex;
          justify-content:space-between;
          align-items:flex-start;
          gap:8px;
        ">
          <div>
            <div style="
              font-size:.9375rem;
              font-weight:700;
              margin-bottom:2px;
            ">
              ${escHtml(candidatura.vaga_titulo)}
            </div>

            <div style="
              font-size:.75rem;
              color:var(--text-muted);
            ">
              ${escHtml(candidatura.empresa_nome)}
            </div>
          </div>

          ${matchBadgeHtml(match)}
        </div>

        <div class="vaga-meta">
          ${modalidadePill(candidatura.modalidade)}

          ${candidatura.cidade
            ? `
              <span class="meta-pill">
                <i class="bi bi-geo-alt"></i>
                ${escHtml(candidatura.cidade)}
                ${candidatura.estado
                  ? `, ${escHtml(candidatura.estado)}`
                  : ''}
              </span>
            `
            : ''}
        </div>

        <div style="
          display:flex;
          align-items:center;
          justify-content:space-between;
          margin-top:4px;
        ">
          ${statusBadge(candidatura.status)}

          <span style="
            font-size:.6875rem;
            color:var(--text-muted);
          ">
            ${formatDate(candidatura.created_at)}
          </span>
        </div>


        <button type="button"
                class="filter-btn ei-iniciar-chat"
                data-candidatura-chat="${Number(candidatura.id)}">
          <i class="bi bi-chat-dots" aria-hidden="true"></i>
          Conversar com empresa
        </button>

        <button type="button"
          class="ei-ai-action"
          data-match-candidato="${Number(candidatura.id)}">
          ${scoreValido(match) ? 'Recalcular Match' : 'Calcular Match'}
        </button>

        <details class="ei-ai-analysis murilo-processo"
          data-historico-candidatura="${Number(candidatura.id)}">

          <summary>
            <i class="bi bi-diagram-3" aria-hidden="true"></i>
            Etapas do processo seletivo
          </summary>

          <div class="murilo-processo-conteudo"
               data-etapas-processo
               role="status"
               aria-live="polite">
            Abra para consultar o histórico.
          </div>

        </details>

        ${candidatura.feedback ? `
          <div style="padding:12px;border:1px solid var(--border-color,#8884);border-radius:8px">
            <strong>Feedback da empresa</strong>
            <p style="white-space:pre-wrap;margin-top:6px;overflow-wrap:anywhere">
              ${escHtml(candidatura.feedback)}
            </p>
          </div>
        ` : ''}

        <details class="ei-ai-analysis murilo-analise">
          <summary>
            <i class="bi bi-stars" aria-hidden="true"></i>
            Análise de compatibilidade
          </summary>

          ${(() => {
            const percentual = Number(match.score ?? match.pontuacao ?? match.percentual);
            const valido = scoreValido(match) && Number.isFinite(percentual)
              && percentual >= 0 && percentual <= 100;

            return valido ? `
              <div class="murilo-match-resumo">
                <div class="murilo-match-circulo"
                     style="--match-progress:${percentual}%">
                  <div class="murilo-match-centro">
                    <strong>${Math.round(percentual)}%</strong>
                    <small>MATCH</small>
                  </div>
                </div>

                <div class="murilo-match-texto">
                  <strong>${percentual >= 80
                    ? 'Alta compatibilidade'
                    : percentual >= 50
                    ? 'Compatibilidade moderada'
                    : 'Compatibilidade baixa'}</strong>
                  <p>Alinhamento do seu perfil com os requisitos da vaga.</p>
                </div>
              </div>
            ` : `<p class="murilo-match-pendente">Consulte ou calcule a compatibilidade com esta oportunidade.</p>`;
          })()}

          ${match.pontos_fortes ? `
            <div class="murilo-match-detalhe">
              <strong><i class="bi bi-check-circle"></i> Pontos fortes</strong>
              <p>${escHtml(match.pontos_fortes)}</p>
            </div>` : ''}

          ${match.pontos_atencao ? `
            <div class="murilo-match-detalhe">
              <strong><i class="bi bi-lightbulb"></i> O que melhorar</strong>
              <p>${escHtml(match.pontos_atencao)}</p>
            </div>` : ''}

          ${match.veredicto ? `
            <div class="murilo-match-detalhe">
              <strong>Resumo da avaliação</strong>
              <p>${escHtml(match.veredicto)}</p>
            </div>` : ''}

          <div class="murilo-ai-acoes">
            <button type="button"
              class="ei-ai-action murilo-ai-primario"
              data-ai-feedback="${Number(candidatura.id)}">
              <i class="bi bi-stars" aria-hidden="true"></i>
              Gerar feedback personalizado
            </button>

            <button type="button"
              class="ei-ai-action murilo-ai-secundario"
              data-ai-candidatura="${Number(candidatura.id)}">
              <i class="bi bi-chat-dots" aria-hidden="true"></i>
              Conversar com Sinho
            </button>
          </div>

          <small class="murilo-ai-aviso">
            <i class="bi bi-info-circle" aria-hidden="true"></i>
            A compatibilidade é informativa e não determina a aprovação no processo seletivo.
          </small>
        </details>

      </div>
    `;
  }).join('');
}

function renderTimeline() {
  const elemento = document.getElementById(
    'timeline-recente'
  );

  if (!elemento) return;

  const recentes = candidaturasRecentes;

  if (!recentes.length) {
    elemento.innerHTML = `
      <p style="
        color:var(--text-muted);
        font-size:.875rem;
      ">
        Nenhuma atividade ainda.
      </p>
    `;
    return;
  }

  elemento.innerHTML = `
    <div class="timeline">

      ${recentes.map(candidatura => `
        <div class="timeline-item">

          <div
            class="timeline-dot"
            style="
              background:${obterCorScore(candidatura.match)};
            "
          ></div>

          <div class="timeline-content">

            <div class="timeline-title">
              ${escHtml(candidatura.vaga_titulo)}
            </div>

            <div class="timeline-sub">
              ${escHtml(candidatura.empresa_nome)}
              ·
              ${statusBadge(candidatura.status)}
              ·
              ${formatDate(candidatura.created_at)}
            </div>

          </div>
        </div>
      `).join('')}

    </div>
  `;
}

// ============================================================
// VAGAS REAIS DO MYSQL
// ============================================================

const recSearchState = { pagina: 1, limite: 10, total: 0, proxima: false, requestId: 0, iniciado: false, carregando: false };

function recValor(id) { return document.getElementById(id)?.value.trim() || ''; }
let recLocalizacao = null;
let recPedidoGeo = 0;

function recLimparLocalizacao() {
  recPedidoGeo++;
  recLocalizacao = null;

  const status = document.getElementById('rec-geo-status');

  if (status) {
    status.textContent = 'Busca por proximidade desativada.';
  }

  const botao = document.getElementById('rec-usar-localizacao');

  if (botao) botao.disabled = false;
}

function recSetupLocalizacao(form) {
  if (document.getElementById('rec-usar-localizacao')) return;

  const painel = document.createElement('div');

  painel.className = 'field-group ei-geo-filtros';

  painel.innerHTML = `
    <label class="field-label" for="rec-raio">
      Buscar vagas próximas
    </label>

    <select id="rec-raio" class="field-input field-select">
      <option value="5">5 km</option>
      <option value="10">10 km</option>
      <option value="20" selected>20 km</option>
      <option value="50">50 km</option>
      <option value="100">100 km</option>
    </select>

    <button type="button" class="filter-btn"
      id="rec-usar-localizacao">
      <i class="bi bi-geo-alt"></i>
      Usar minha localização
    </button>

    <button type="button" class="filter-btn"
      id="rec-remover-localizacao">
      Desativar proximidade
    </button>

    <small id="rec-geo-status" role="status"
      aria-live="polite">
      Busca por proximidade desativada.
    </small>
  `;

  form.append(painel);

  const status = document.getElementById('rec-geo-status');
  const botao = document.getElementById('rec-usar-localizacao');

  botao.addEventListener('click', () => {
    if (!window.isSecureContext || !navigator.geolocation) {
      status.textContent = 'A localização exige HTTPS ou localhost e permissão do navegador.';
      return;
    }

    const pedido = ++recPedidoGeo;

    botao.disabled = true;
    status.textContent = 'Obtendo localização...';

    navigator.geolocation.getCurrentPosition(
      posicao => {
        if (pedido !== recPedidoGeo) return;

        recLocalizacao = {
          latitude: Number(posicao.coords.latitude.toFixed(3)),
          longitude: Number(posicao.coords.longitude.toFixed(3))
        };

        status.textContent = 'Buscando vagas com localização cadastrada...';
        botao.disabled = false;

        recSearchState.pagina = 1;
        loadVagasRecomendadas();
      },

      erro => {
        if (pedido !== recPedidoGeo) return;

        botao.disabled = false;
        const motivo = {
          1: 'Permissão negada. Autorize a localização nas configurações do navegador.',
          2: 'Localização indisponível. Verifique os serviços de localização do dispositivo.',
          3: 'Tempo de localização esgotado. Tente novamente.'
        }[erro.code] || 'Não foi possível obter a localização.';
        status.textContent = motivo + (recLocalizacao ? ' Localização anterior mantida.' : '');
      },

      {
        enableHighAccuracy: false,
        timeout: 15000,
        maximumAge: 0
      }
    );
  });

  document.getElementById('rec-raio')
    .addEventListener('change', () => {
      if (!recLocalizacao) return;

      recSearchState.pagina = 1;
      loadVagasRecomendadas();
    });

  document.getElementById('rec-remover-localizacao')
    .addEventListener('click', () => {
      recLimparLocalizacao();

      recSearchState.pagina = 1;
      loadVagasRecomendadas();
    });
}

function recModalidade() {
  return Array.from(
    document.querySelectorAll('.filter-btn[data-rec-filter].active')
  )
    .map(botao => botao.dataset.recFilter)
    .filter(valor => valor !== 'todos')
    .join(',');
}

function recSincronizarModalidades() {
  document.querySelectorAll('.filter-btn[data-rec-filter]').forEach(botao => {
    botao.setAttribute('aria-pressed', String(botao.classList.contains('active')));
  });
}
function recSetupBusca() {
  if (recSearchState.iniciado) return;
  const form = document.getElementById('rec-busca-form');
  if (!form) return;
  recSearchState.iniciado = true;
  recSetupLocalizacao(form);
  let tempoDebounce;
  const cancelarDebounce = () => clearTimeout(tempoDebounce);
  form.addEventListener('submit', (evento) => { evento.preventDefault(); cancelarDebounce(); recSearchState.pagina = 1; loadVagasRecomendadas(); });
  ['rec-nivel','rec-ordenar'].forEach(id => document.getElementById(id)?.addEventListener('change', () => {
    cancelarDebounce();
    recSearchState.pagina = 1; loadVagasRecomendadas();
  }));
  ['rec-busca','rec-cidade','rec-uf','rec-bolsa-min','rec-bolsa-max','rec-tag'].forEach(id => {
    document.getElementById(id)?.addEventListener('input', () => {
      clearTimeout(tempoDebounce);
      tempoDebounce = setTimeout(() => { recSearchState.pagina = 1; loadVagasRecomendadas(); }, 450);
    });
  });
  document.getElementById('rec-limpar')?.addEventListener('click', () => {
    cancelarDebounce();
    form.reset();
    recLimparLocalizacao();
    document.querySelectorAll('.filter-btn[data-rec-filter]').forEach(btn => btn.classList.toggle('active', btn.dataset.recFilter === 'todos'));
    recSincronizarModalidades();
    recSearchState.pagina = 1; loadVagasRecomendadas();
  });
  document.getElementById('rec-anterior')?.addEventListener('click', () => {
    if (!recSearchState.carregando && recSearchState.pagina > 1) { cancelarDebounce(); recSearchState.pagina--; loadVagasRecomendadas(); }
  });
  document.getElementById('rec-proxima')?.addEventListener('click', () => {
    if (!recSearchState.carregando && recSearchState.proxima) { cancelarDebounce(); recSearchState.pagina++; loadVagasRecomendadas(); }
  });
}

async function loadVagasRecomendadas() {
  recSetupBusca();
  const idPedido = ++recSearchState.requestId;
  recSearchState.carregando = false;
  const params = new URLSearchParams({ pagina: String(recSearchState.pagina), limite: String(recSearchState.limite) });
  const campos = {
    busca: recValor('rec-busca'), cidade: recValor('rec-cidade'), uf: recValor('rec-uf').toUpperCase(),
    modalidade: recModalidade(), nivel: recValor('rec-nivel'), bolsa_min: recValor('rec-bolsa-min'),
    bolsa_max: recValor('rec-bolsa-max'), tag: recValor('rec-tag'), ordenar: recValor('rec-ordenar')
  };
  if (recLocalizacao) {
    campos.latitude = String(recLocalizacao.latitude);
    campos.longitude = String(recLocalizacao.longitude);
    campos.raio_km = recValor('rec-raio') || '20';
    campos.ordenar = 'distancia';
  }

  if (campos.uf && campos.uf.length !== 2) {
    const grid = document.getElementById('vagas-recomendadas-grid');
    if (grid) {
      grid.removeAttribute('aria-busy');
      grid.textContent = 'Informe uma UF com duas letras.';
    }
    recSearchState.proxima = false;
    const paginacao = document.getElementById('rec-paginacao');
    if (paginacao) paginacao.hidden = true;
    setText('rec-count', '\u2014 vagas');
    return;
  }
  if (campos.bolsa_min && campos.bolsa_max && Number(campos.bolsa_min) > Number(campos.bolsa_max)) {
    const grid = document.getElementById('vagas-recomendadas-grid');
    if (grid) {
      grid.removeAttribute('aria-busy');
      grid.textContent = 'A bolsa m\u00ednima n\u00e3o pode ser maior que a m\u00e1xima.';
    }
    recSearchState.proxima = false;
    const paginacao = document.getElementById('rec-paginacao');
    if (paginacao) paginacao.hidden = true;
    setText('rec-count', '\u2014 vagas');
    return;
  }
  Object.entries(campos).forEach(([chave, valor]) => { if (valor !== '') params.set(chave, valor); });
  const grid = document.getElementById('vagas-recomendadas-grid');
  if (grid) grid.setAttribute('aria-busy', 'true');
  recSearchState.carregando = true;
  for (const id of ['rec-anterior', 'rec-proxima']) {
    const botao = document.getElementById(id);
    if (botao) botao.disabled = true;
  }
  try {
    let dados;

    if (recLocalizacao) {
      const corpo = Object.fromEntries(params.entries());

      for (const campo of [
        'latitude', 'longitude', 'raio_km',
        'pagina', 'limite', 'bolsa_min', 'bolsa_max'
      ]) {
        if (campo in corpo) {
          corpo[campo] = Number(corpo[campo]);
        }
      }

      dados = await apiFetch(
        '/dashboard/api/candidato/vagas/proximidade',
        corpo,
        'POST'
      );
    } else {
      dados = await apiFetch(
        `/dashboard/api/candidato/vagas?${params}`
      );
    }
    if (idPedido !== recSearchState.requestId) return;
    if (!dados || !Array.isArray(dados.items)) throw new Error('Resposta inválida da pesquisa de vagas.');
    allVagasRec = dados.items;
    recSearchState.total = Number(dados.total) || 0;
    recSearchState.proxima = Boolean(dados.tem_proxima);
    if (recLocalizacao) {
      const geoStatus = document.getElementById('rec-geo-status');
      const raio = recValor('rec-raio') || '20';
      if (geoStatus) geoStatus.textContent = recSearchState.total
        ? `${recSearchState.total} vaga(s) com coordenadas em até ${raio} km.`
        : `Nenhuma vaga presencial ou híbrida com coordenadas em até ${raio} km para os filtros atuais. Amplie o raio ou revise os filtros.`;
    }
    renderVagasRec('todos');
    setText('rec-count', `${recSearchState.total} ${recSearchState.total === 1 ? 'vaga' : 'vagas'}`);

    const paginacao = document.getElementById('rec-paginacao');
    if (paginacao) {
      paginacao.hidden = recSearchState.total <= recSearchState.limite;
      setText('rec-pagina-info', `Página ${recSearchState.pagina} de ${Math.max(1, Number(dados.total_paginas) || 1)}`);
      const anterior = document.getElementById('rec-anterior');
      const proximo = document.getElementById('rec-proxima');
      if (anterior) anterior.disabled = recSearchState.pagina <= 1;
      if (proximo) proximo.disabled = !recSearchState.proxima;
    }
  } catch (erro) {
    if (idPedido !== recSearchState.requestId) return;
    console.warn('Erro ao carregar vagas:', erro.message);
    if (recLocalizacao) {
      const geoStatus = document.getElementById('rec-geo-status');
      if (geoStatus) geoStatus.textContent = 'Localização obtida, mas a consulta falhou. Tente novamente.';
    }
    allVagasRec = [];
    recSearchState.proxima = false;
    setText('rec-count', '— vagas');
    const paginacao = document.getElementById('rec-paginacao');
    if (paginacao) paginacao.hidden = true;
    if (grid) {
      grid.innerHTML = `
        <div class="empty-state">
          <h4>Nao foi possivel carregar as vagas.</h4>
          <p>${escHtml(erro.message)}</p>
          <button type="button"
                  class="btn btn-secondary btn-sm"
                  data-qa-repetir-vagas>
            Tentar novamente
          </button>
        </div>`;

      grid.querySelector('[data-qa-repetir-vagas]')
        ?.addEventListener('click', () => {
          loadVagasRecomendadas();
        });
    }

  } finally {
    if (idPedido === recSearchState.requestId) {
      recSearchState.carregando = false;
      if (grid) grid.removeAttribute('aria-busy');
      const anterior = document.getElementById('rec-anterior');
      const proximo = document.getElementById('rec-proxima');
      if (anterior) anterior.disabled = recSearchState.pagina <= 1;
      if (proximo) proximo.disabled = !recSearchState.proxima;
    }
  }
}

function renderVagasRec(filtro = 'todos') {
  const grid = document.getElementById(
    'vagas-recomendadas-grid'
  );

  if (!grid) return;

  const vagas = filtro === 'todos'
    ? allVagasRec
    : allVagasRec.filter(
        vaga => vaga.modalidade === filtro
      );

  setText('rec-count', `${vagas.length} ${vagas.length === 1 ? 'vaga' : 'vagas'}`);

  if (!vagas.length) {
    grid.innerHTML = `
      <div class="empty-state" style="grid-column:1/-1">
        <i
          class="bi bi-stars"
          style="font-size:2rem;color:var(--violet-light)"
        ></i>

        <h4>Nenhuma vaga encontrada.</h4>

        <p>
          ${recLocalizacao ? 'A busca por distância inclui somente vagas presenciais ou híbridas com coordenadas cadastradas. Vagas remotas ou sem coordenadas não entram no cálculo.' : 'Tente mudar o filtro ou aguarde novas vagas.'}
        </p>
        <button type="button"
                class="btn btn-secondary btn-sm"
                data-qa-limpar-vagas>
          Limpar filtros
        </button>
      </div>
    `;
    grid.querySelector('[data-qa-limpar-vagas]')
      ?.addEventListener('click', () => {
        document.getElementById('rec-limpar')?.click();
      });

    return;
  }

  grid.innerHTML = vagas.map(vaga => {
    const tags = (vaga.tags || '')
      .split(',')
      .map(tag => tag.trim())
      .filter(Boolean)
      .slice(0, 4);

    const descricao = vaga.descricao
      ? `
        <p class="ei-layout-vaga-descricao" style="
          font-size:.8125rem;
          color:var(--text-muted);
          line-height:1.6;
          margin:8px 0;
          display:-webkit-box;
          -webkit-box-orient:vertical;
          -webkit-line-clamp:3;
          overflow:hidden;
          overflow-wrap:anywhere;
          text-overflow:ellipsis;
        ">
          ${escHtml(vaga.descricao)}
        </p>
      `
      : '';



    const acao = vaga.ja_candidatou
      ? `
        <span
          class="cand-status-badge status-em_analise"
          style="font-size:.7rem;"
        >
          <i class="bi bi-check-circle"></i>
          Já candidatou
        </span>
      `
      : CANDIDATURAS_HABILITADAS
        ? `
          <button
            type="button"
            class="btn btn-primary btn-sm"
            data-candidatar="${Number(vaga.id)}"
          >
            <i class="bi bi-send-fill"></i>
            Candidatar
          </button>
        `
        : `
          <button
            type="button"
            class="btn btn-secondary btn-sm"
            disabled
            title="A API de candidaturas ainda está em desenvolvimento."
          >
            <i class="bi bi-clock-history"></i>
            Candidaturas em breve
          </button>
        `;

    return `
      <div class="vaga-card" data-vaga-id="${Number(vaga.id)}">

        <div class="vaga-card-header">

          <div>
            <div class="vaga-titulo">
              ${escHtml(vaga.titulo)}
            </div>

            <div class="vaga-empresa">
              ${escHtml(vaga.empresa)}
            </div>
          </div>

          ${matchBadgeHtml(vaga.match)}

        </div>

        <div class="vaga-meta">

          ${modalidadePill(vaga.modalidade)}

          ${vaga.distancia_km != null &&
            Number.isFinite(Number(vaga.distancia_km))
            ? `<span class="meta-pill">
                <i class="bi bi-geo-alt"></i>
                ${Number(vaga.distancia_km).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} km
              </span>`
            : ''}


          <span class="meta-pill">
            <i class="bi bi-mortarboard"></i>
            ${vaga.nivel === 'junior'
              ? 'Júnior'
              : 'Estagiário'}
          </span>

          ${vaga.cidade
            ? `
              <span class="meta-pill">
                <i class="bi bi-geo-alt"></i>
                ${escHtml(vaga.cidade)}
                ${vaga.estado
                  ? `, ${escHtml(vaga.estado)}`
                  : ''}
              </span>
            `
            : ''}

          <span class="meta-pill">
            <i class="bi bi-cash-coin"></i>
            ${formatarMoeda(vaga.salario_min)}
          </span>

        </div>

        ${tags.length
          ? `
            <div class="vaga-tags">
              ${tags.map(tag => `
                <span class="tag-chip">
                  ${escHtml(tag)}
                </span>
              `).join('')}
            </div>
          `
          : ''}

        ${descricao}



        <div class="vaga-card-footer">
          <button type="button"
                  class="ei2-job-details-btn"
                  data-vaga-detalhes="${Number(vaga.id)}">
            <i class="bi bi-eye"></i>
            Ver detalhes
          </button>
          ${acao}
        </div>

      </div>
    `;
  }).join('');


  grid.querySelectorAll('[data-vaga-detalhes]').forEach(botao => {
    botao.addEventListener('click', () => {
      const id = Number(botao.dataset.vagaDetalhes);
      const vaga = allVagasRec.find(item => Number(item.id) === id);
      if (vaga) ei2AbrirDetalhesVaga(vaga, botao);
    });
  });

  if (CANDIDATURAS_HABILITADAS) {
    grid
      .querySelectorAll('[data-candidatar]')
      .forEach(botao => {
        botao.addEventListener('click', () => {
          const id = Number(botao.dataset.candidatar);

          const vaga = allVagasRec.find(
            item => Number(item.id) === id
          );

          if (vaga) {
            abrirModalCandidatura(
              vaga.id,
              vaga.titulo,
              vaga.empresa
            );
          }
        });
      });
  }
}


let topVagasRequestId = 0;

async function loadTopVagas() {
  const elemento = document.getElementById('top-vagas-list');
  if (!elemento) return;

  const pedido = ++topVagasRequestId;

  try {
    const dados = await apiFetch(
      '/dashboard/api/candidato/vagas?pagina=1&limite=4&ordenar=compatibilidade'
    );

    if (pedido !== topVagasRequestId) return;

    if (!dados || !Array.isArray(dados.items)) {
      throw new Error('Resposta inv\u00e1lida.');
    }

    renderTopVagas(dados.items);

  } catch (erro) {
    if (pedido !== topVagasRequestId) return;

    elemento.textContent =
      'N\u00e3o foi poss\u00edvel carregar as melhores vagas.';
  }
}



// EI2-COMPANY-LOGO
function ei2LogoEmpresa(vaga, iniciais) {
  const nome = String(vaga.empresa || '').trim();

  const logosDemo = {
    'murilotech': '/static/img/empresas/murilotech.svg',
    'inovadata': '/static/img/empresas/inovadata.svg',
    'techsolutions': '/static/img/empresas/techsolutions.svg'
  };

  const url = vaga.url_logo ||
    vaga.logo_empresa ||
    logosDemo[nome.toLowerCase()] || '';

  let logo = '';

  if (url) {
    try {
      const destino = new URL(url, window.location.origin);

      if (['http:', 'https:'].includes(destino.protocol)) {
        logo = destino.href;
      }
    } catch {}
  }

  return `
    <div class="ei2-job-company">
      <span>${escHtml(iniciais)}</span>
      ${logo ? `
        <img src="${escHtml(logo)}"
             alt=""
             loading="lazy"
             onerror="this.remove()">
      ` : ''}
    </div>
  `;
}

function renderTopVagas(resultados) {
  const elemento = document.getElementById('top-vagas-list');
  if (!elemento) return;

  const vagas = resultados.slice(0, 4);

  if (!vagas.length) {
    elemento.innerHTML = `
      <p class="ei2-home-empty">
        Nenhuma vaga dispon&iacute;vel no momento.
      </p>
    `;
    return;
  }

  elemento.innerHTML = vagas.map(vaga => {

    const iniciais = String(vaga.empresa || 'Empresa')
      .trim()
      .split(/\s+/)
      .map(p => p.charAt(0))
      .join('')
      .slice(0, 2)
      .toUpperCase();

    const tags = String(vaga.tags || '')
      .split(',')
      .map(tag => tag.trim())
      .filter(Boolean)
      .slice(0, 4);

    return `
      <article class="ei2-recommended-job" data-vaga-id="${Number(vaga.id)}">

        ${ei2LogoEmpresa(vaga, iniciais)}

        <div class="ei2-job-info">

          <h4>${escHtml(vaga.titulo)}</h4>

          <p>
            ${escHtml(vaga.empresa)}
            &middot;
            ${escHtml(vaga.modalidade)}
          </p>

          ${tags.length ? `
            <div class="ei2-job-tags">
              ${tags.map(tag => `
                <span>${escHtml(tag)}</span>
              `).join('')}
            </div>
          ` : ''}

        </div>



        <div class="ei2-job-match"
          data-score-level="${
            !scoreValido(vaga.match) ? 'neutral' :
            obterScore(vaga.match) >= 80 ? 'high' :
            obterScore(vaga.match) >= 60 ? 'medium' :
            obterScore(vaga.match) >= 40 ? 'partial' : 'neutral'
          }">
          ${scoreValido(vaga.match)
            ? escHtml(scoreTexto(vaga.match)) + ' match estimado'
            : 'N&atilde;o avaliado'}
        </div>

        <button type="button"
          class="ei2-job-details-btn"
          data-top-vaga="${Number(vaga.id)}">
          Ver detalhes
        </button>

      </article>
    `;
  }).join('');

  elemento.querySelectorAll('[data-top-vaga]')
    .forEach(botao => {
      botao.addEventListener('click', () => {

        const vaga = vagas.find(item =>
          Number(item.id) === Number(botao.dataset.topVaga)
        );

        if (vaga) {
          ei2AbrirDetalhesVaga(vaga, botao);
        }
      });
    });
}

// ============================================================
// MODAL DE CANDIDATURA
// ============================================================

function abrirModalCandidatura(
  vagaId,
  titulo,
  empresa
) {
  if (!CANDIDATURAS_HABILITADAS) {
    showToast(
      'O envio de candidaturas ainda está em desenvolvimento.',
      'info'
    );
    return;
  }

  _pendingVagaId = vagaId;

  const modal = document.getElementById(
    'modal-candidatura'
  );

  const info = document.getElementById(
    'modal-vaga-info'
  );

  if (!modal) return;

  if (info) {
    info.innerHTML = `
      <div style="font-weight:700;">
        ${escHtml(titulo)}
      </div>

      <div style="
        color:var(--text-muted);
        margin-top:4px;
      ">
        ${escHtml(empresa)}
      </div>
    `;
  }

  const mensagem = document.getElementById(
    'cand-mensagem'
  );

  if (mensagem) mensagem.value = '';

  modal.hidden = false;
}

function initCandidaturaModal() {
  const modal = document.getElementById(
    'modal-candidatura'
  );

  const fechar = () => {
    if (modal) modal.hidden = true;
    _pendingVagaId = null;
  };

  document
    .getElementById('modal-cand-close')
    ?.addEventListener('click', fechar);

  document
    .getElementById('btn-cand-cancel')
    ?.addEventListener('click', fechar);

  const confirmar = document.getElementById(
    'btn-cand-confirm'
  );

  confirmar?.addEventListener('click', async () => {
    if (!CANDIDATURAS_HABILITADAS) {
      showToast(
        'O envio de candidaturas ainda não está disponível.',
        'info'
      );
      return;
    }

    if (!_pendingVagaId) return;

    confirmar.disabled = true;

    try {
      await apiFetch(
        API.candidatar,
        {
          id_vaga: _pendingVagaId,
        },
        'POST'
      );

      fechar();

      showToast(
        'Candidatura enviada com sucesso!',
        'success'
      );

      // O MySQL é a fonte oficial dos indicadores.
      await loadCandidatoStats();
      await loadCandidaturas();
      await Promise.all([
        loadVagasRecomendadas(),
        loadTopVagas()
      ]);

    } catch (erro) {
      showToast(
        erro.message || 'Erro ao enviar candidatura.',
        'error'
      );
    } finally {
      confirmar.disabled = false;
    }
  });
}

// ============================================================
// DASHBOARD DA EMPRESA
// ============================================================

async function loadEmpresaDashboard() {
  await loadEmpresaStats();
  await loadEmpresaVagas();
}

// MARCO_P2_PERFIL_EMPRESA_V1
function preencherEdicaoPerfilEmpresa(stats) {
  const campos = {
    'emp-nome': stats.empresa,
    'emp-setor': stats.setor,
    'emp-cidade': stats.cidade,
    'emp-uf': stats.uf,
    'emp-descricao': stats.descricao
  };
  Object.entries(campos).forEach(([id, valor]) => {
    const el = document.getElementById(id);
    if (el) el.value = valor ?? '';
  });
}

// MARCO_P2_TOGGLE_PERFIL_V1
function definirEdicaoEmpresaAberta(aberta) {
  const painel = document.getElementById('painel-editar-perfil-empresa');
  const botao = document.getElementById('btn-abrir-edicao-empresa');
  if (painel) painel.style.display = aberta ? '' : 'none';
  if (botao) {
    botao.setAttribute('aria-expanded', String(aberta));
    botao.innerHTML = aberta
      ? '<i class="bi bi-x-lg" aria-hidden="true"></i> Fechar edição'
      : '<i class="bi bi-pencil-square" aria-hidden="true"></i> Editar perfil';
  }
}

function initEdicaoPerfilEmpresa() {
  const form = document.getElementById('form-editar-perfil-empresa');
  if (!form) return;
  const feedback = document.getElementById('emp-feedback');
  const botao = document.getElementById('btn-salvar-perfil-empresa');
  const abrir = document.getElementById('btn-abrir-edicao-empresa');
  const cancelar = document.getElementById('btn-cancelar-perfil-empresa');
  abrir?.addEventListener('click', () => {
    const painel = document.getElementById('painel-editar-perfil-empresa');
    const estavaAberto = painel?.style.display !== 'none';
    definirEdicaoEmpresaAberta(!estavaAberto);
  });
  cancelar?.addEventListener('click', async () => {
    try {
      await loadEmpresaStats();
    } catch (_) { /* Os dados permanecerão intactos se a consulta falhar. */ }
    if (feedback) feedback.hidden = true;
    definirEdicaoEmpresaAberta(false);
  });
  form.addEventListener('submit', async (evento) => {
    evento.preventDefault();
    const valor = id => document.getElementById(id)?.value.trim() || '';
    if (!marcoValidarCampo('emp-cidade', () => marcoValidarMunicipioCampo('emp-cidade'))) {
      return;
    }

    const nome = marcoNormalizarEspacos(valor('emp-nome'));
    const uf = valor('emp-uf').toUpperCase();
    if (nome.length < 2 || (uf && !/^[A-Z]{2}$/.test(uf))) {
      feedback.hidden = false;
      feedback.className = 'form-feedback error';
      feedback.textContent = 'Informe um nome com ao menos 2 caracteres e uma UF válida.';
      return;
    }
    botao.disabled = true;
    try {
      await apiFetch('/dashboard/api/empresa/perfil', {
        nome_fantasia: nome,
        setor: valor('emp-setor') || null,
        cidade: marcoNormalizarEspacos(valor('emp-cidade')) || null,
        uf: uf || null,
        descricao: valor('emp-descricao') || null
      }, 'PATCH');
      await loadEmpresaStats();
      feedback.hidden = false;
      feedback.className = 'form-feedback success';
      feedback.textContent = 'Perfil atualizado com sucesso!';
      showToast('Perfil empresarial atualizado!', 'success');
    } catch (erro) {
      feedback.hidden = false;
      feedback.className = 'form-feedback error';
      feedback.textContent = erro.message || 'Não foi possível salvar o perfil.';
    } finally {
      botao.disabled = false;
    }
  });
}

async function loadEmpresaStats() {
  try {
    const stats = await apiFetch(API.stats_emp);

    if (!stats) throw new Error('Dados empresariais ausentes.');
    preencherEdicaoPerfilEmpresa(stats);

    setText('stat-total-vagas', stats.total_vagas);
    setText('stat-vagas-abertas', stats.vagas_abertas);
    setText('stat-total-candidatos', stats.total_candidatos);
    setText('stat-aprovados', stats.aprovados);
    setText('badge-vagas', stats.total_vagas);

    const saudacao = document.getElementById(
      'dash-greeting'
    );

    if (saudacao) {
      saudacao.textContent =
        `${stats.empresa} · ${stats.setor || 'Recrutamento'}`;
    }

    // Perfil empresarial com dados reais do MySQL.
    setText(
      'empresa-perfil-nome',
      stats.empresa || 'Empresa não informada'
    );

    setText(
      'empresa-perfil-setor',
      stats.setor || 'Setor não informado'
    );

    setText(
      'empresa-perfil-descricao',
      stats.descricao || 'Descrição não cadastrada.'
    );

    const listaInfo = document.getElementById(
      'empresa-info-list'
    );

    if (listaInfo) {
      listaInfo.replaceChildren();

      const adicionarInfo = (icone, texto) => {
        const item = document.createElement('div');
        item.className = 'perfil-info-item';

        const simbolo = document.createElement('i');
        simbolo.className = `bi ${icone}`;
        simbolo.setAttribute('aria-hidden', 'true');

        item.appendChild(simbolo);
        item.appendChild(document.createTextNode(texto));

        listaInfo.appendChild(item);
      };

      adicionarInfo(
        'bi-card-heading',
        `CNPJ: ${stats.cnpj || 'Não informado'}`
      );

      adicionarInfo(
        'bi-envelope-fill',
        stats.email || 'E-mail não informado'
      );

      const localizacao = [
        stats.cidade,
        stats.uf
      ].filter(Boolean).join(', ');

      adicionarInfo(
        'bi-geo-alt-fill',
        localizacao || 'Localização não informada'
      );

      adicionarInfo(
        'bi-briefcase-fill',
        `${stats.total_vagas} vagas publicadas`
      );
    }

  } catch (erro) {
    console.warn('Erro nas estatísticas da empresa:', erro.message);
    ['stat-total-vagas', 'stat-vagas-abertas', 'stat-total-candidatos',
     'stat-aprovados', 'badge-vagas'].forEach(id => setText(id, '—'));
    showToast('Não foi possível carregar as estatísticas da empresa.', 'error');
  }
}

async function loadEmpresaVagas() {
  try {
    const vagas = await apiFetch(API.vagas_emp);

    if (!Array.isArray(vagas)) {
      throw new Error('Lista de vagas inválida.');
    }

    allVagasEmp = vagas;

    setText('badge-vagas', vagas.length);

    renderVagasEmpresaTable(vagas);
    await carregarPaginaVagasEmpresa(paginaVagasEmpresa, filtroVagasEmpresa);
    populateVagaSelector();

  } catch (erro) {
    console.warn(
      'Erro nas vagas da empresa:',
      erro.message
    );
  }
}

function renderVagasEmpresaTable(vagas) {
  const container = document.getElementById(
    'vagas-table-wrap'
  );

  if (!container) return;

  if (!vagas.length) {
    container.innerHTML = `
      <div class="empty-state-small">
        Nenhuma vaga publicada ainda.
      </div>
    `;
    return;
  }

  container.innerHTML = `
    <table class="dash-table">
      <thead>
        <tr>
          <th>Título</th>
          <th>Nível</th>
          <th>Modalidade</th>
          <th>Status</th>
          <th>Candidatos</th>
          <th>Ação</th>
        </tr>
      </thead>

      <tbody>
        ${vagas.slice(0, 8).map(vaga => `
          <tr>
            <td>
              <strong>
                <button type="button" class="ei9-vaga-titulo" data-abrir-ranking="${Number(vaga.id)}">${escHtml(vaga.titulo)}</button>
              </strong>
            </td>

            <td>
              ${vaga.nivel === 'junior'
                ? 'Júnior'
                : 'Estagiário'}
            </td>

            <td>
              ${modalidadePill(vaga.modalidade)}
            </td>


            <td>
              ${escHtml(
                vaga.status === 'aberta'
                  ? 'Aberta'
                  : vaga.status === 'encerrada'
                    ? 'Encerrada'
                    : vaga.status === 'pausada'
                      ? 'Pausada'
                      : vaga.status === 'cancelada'
                        ? 'Cancelada'
                        : 'Desconhecido'
              )}
            </td>


            <td>
              ${Number(vaga.total_candidatos) || 0}
            </td>


<td>
  <button
    type="button"
    class="btn btn-secondary btn-sm"
    data-editar-vaga="${Number(vaga.id)}"
  >
    <i class="bi bi-pencil-square"></i>
    Editar
  </button>

  ${vaga.status === 'aberta' ? `
    <button
      type="button"
      class="btn btn-secondary btn-sm"
      data-pausar-vaga="${Number(vaga.id)}"
    >
      <i class="bi bi-pause-circle"></i>
      Pausar
    </button>
  ` : ''}

  ${vaga.status === 'pausada' ? `
    <button
      type="button"
      class="btn btn-primary btn-sm"
      data-reabrir-vaga="${Number(vaga.id)}"
    >
      <i class="bi bi-arrow-clockwise"></i>
      Reabrir
    </button>
  ` : ''}

  ${vaga.status === 'aberta' ? `
    <button
      type="button"
      class="btn btn-danger btn-sm"
      data-encerrar-vaga="${Number(vaga.id)}"
    >
      <i class="bi bi-x-circle"></i>
      Encerrar
    </button>
  ` : ''}

  <button
    type="button"
    class="btn btn-primary btn-sm"
    data-abrir-ranking="${Number(vaga.id)}"
  >
    Ver Ranking
  </button>
</td>

          </tr>
        `).join('')}
      </tbody>
    </table>
  `;

container
  .querySelectorAll('[data-editar-vaga]')
  .forEach(botao => {
    botao.addEventListener('click', () => {
      const id = Number(botao.dataset.editarVaga);
      abrirEdicaoVaga(id);
    });
  });


  container
    .querySelectorAll('[data-pausar-vaga]')
    .forEach(botao => {
      botao.addEventListener('click', async () => {
        const id = Number(botao.dataset.pausarVaga);

        if (!Number.isInteger(id) || id <= 0) return;

        botao.disabled = true;

        try {
          await pausarVaga(id);
        } finally {
          if (botao.isConnected) {
            botao.disabled = false;
          }
        }
      });
    });

  container
    .querySelectorAll('[data-reabrir-vaga]')
    .forEach(botao => {
      botao.addEventListener('click', async () => {
        const id = Number(botao.dataset.reabrirVaga);

        if (!Number.isInteger(id) || id <= 0) return;

        botao.disabled = true;

        try {
          await reabrirVaga(id);
        } finally {
          if (botao.isConnected) {
            botao.disabled = false;
          }
        }
      });
    });


  container
    .querySelectorAll('[data-encerrar-vaga]')
    .forEach(botao => {
      botao.addEventListener('click', async () => {
        const id = Number(botao.dataset.encerrarVaga);

        if (!Number.isInteger(id) || id <= 0) return;

        botao.disabled = true;

        try {
          await fecharVaga(id);
        } finally {
          if (botao.isConnected) {
            botao.disabled = false;
          }
        }
      });
    });


  container
    .querySelectorAll('[data-abrir-ranking]')
    .forEach(botao => {
      botao.addEventListener('click', () => {
        const id = Number(
          botao.dataset.abrirRanking
        );

        const vaga = allVagasEmp.find(
          item => Number(item.id) === id
        );

        loadCandidatosVaga(
          id,
          vaga?.titulo || '', false
        );
      });
    });
}

// MARCO_P2_PAGINACAO_UI_V1
let paginaVagasEmpresa = 1;
let limiteVagasEmpresa = 10;
let filtroVagasEmpresa = 'todas';

async function carregarPaginaVagasEmpresa(pagina = 1, filtro = filtroVagasEmpresa) {
  const painel = document.getElementById('paginacao-vagas-empresa');
  filtroVagasEmpresa = filtro;
  const status = filtro === 'todas' ? '' : `&status=${encodeURIComponent(filtro)}`;
  const url = `/dashboard/api/empresa/vagas/paginadas?pagina=${pagina}&limite=${limiteVagasEmpresa}${status}`;

  try {
    const dados = await apiFetch(url);
    if (!dados || !Array.isArray(dados.vagas) ||
        !Number.isInteger(dados.pagina) ||
        !Number.isInteger(dados.total_paginas)) {
      throw new Error('Resposta inválida da paginação de vagas.');
    }
    if (dados.total_paginas > 0 && pagina > dados.total_paginas) {
      return carregarPaginaVagasEmpresa(dados.total_paginas, filtro);
    }

    paginaVagasEmpresa = dados.pagina;
    renderVagasEmpresaGrid(filtro, dados.vagas);
    if (!painel) return;
    painel.replaceChildren();
    painel.hidden = dados.total_paginas === 0;

    if (painel.hidden) return;

    const info = document.createElement('span');
    info.textContent = `Página ${dados.total_paginas ? dados.pagina : 0} de ${dados.total_paginas} · ${dados.total} vaga(s)`;
    painel.appendChild(info);

    const botoes = document.createElement('div');
    botoes.style.cssText = 'display:flex;align-items:center;flex-wrap:wrap;gap:8px';

    const rotulo = document.createElement('label');
    rotulo.textContent = 'Por página: ';
    const seletor = document.createElement('select');
    seletor.className = 'field-input field-select';
    seletor.setAttribute('aria-label', 'Vagas por página');
    seletor.style.cssText = 'width:auto;min-width:70px;padding:6px';
    for (const numero of [1, 5, 10, 20]) {
      const opcao = document.createElement('option');
      opcao.value = String(numero);
      opcao.textContent = String(numero);
      opcao.selected = numero === limiteVagasEmpresa;
      seletor.appendChild(opcao);
    }
    seletor.addEventListener('change', async () => {
      limiteVagasEmpresa = Number(seletor.value);
      await carregarPaginaVagasEmpresa(1, filtroVagasEmpresa);
    });
    rotulo.appendChild(seletor);
    botoes.appendChild(rotulo);

    for (const [texto, destino, desabilitado] of [
      ['Anterior', paginaVagasEmpresa - 1, paginaVagasEmpresa <= 1],
      ['Próxima', paginaVagasEmpresa + 1, paginaVagasEmpresa >= dados.total_paginas]
    ]) {
      const botao = document.createElement('button');
      botao.type = 'button';
      botao.className = 'btn btn-secondary btn-sm';
      botao.textContent = texto;
      botao.disabled = desabilitado;
      botao.addEventListener('click', () => carregarPaginaVagasEmpresa(destino, filtroVagasEmpresa));
      botoes.appendChild(botao);
    }
    painel.appendChild(botoes);
  } catch (erro) {
    console.warn('Falha ao paginar vagas:', erro);
    if (painel) painel.hidden = true;
    renderVagasEmpresaGrid(filtro);  // fallback para não esconder vagas em caso de erro na API
    showToast('Não foi possível carregar a paginação das vagas.', 'error');
  }
}

function renderVagasEmpresaGrid(filtro = 'todas', vagasDaApi = null) {
  const grid = document.getElementById(
    'vagas-empresa-grid'
  );

  if (!grid) return;

  const vagas = vagasDaApi ?? (filtro === 'todas'
    ? allVagasEmp
    : allVagasEmp.filter(
        vaga => vaga.status === filtro
      ));

  if (!vagas.length) {
    const semVagas = filtro === 'todas';

    grid.innerHTML = `
      <div class="marco-vagas-empty" role="status">
        <div class="marco-vagas-empty-icon">
          <i class="bi bi-briefcase" aria-hidden="true"></i>
        </div>

        <h3>${semVagas
          ? 'Nenhuma vaga publicada'
          : 'Nenhuma vaga encontrada'}</h3>

        <p>${semVagas
          ? 'Publique sua primeira oportunidade e encontre novos talentos para sua empresa.'
          : 'Nenhuma vaga corresponde ao filtro selecionado.'}</p>

        <button type="button"
                class="btn btn-primary marco-vagas-empty-action">
          <i class="bi ${semVagas ? 'bi-plus-lg' : 'bi-arrow-counterclockwise'}"
             aria-hidden="true"></i>
          ${semVagas ? 'Publicar primeira vaga' : 'Ver todas as vagas'}
        </button>
      </div>
    `;

    grid.querySelector('.marco-vagas-empty-action')
      ?.addEventListener('click', () => {
        if (semVagas) {
          document.getElementById('btn-nova-vaga-section')?.click();
        } else {
          document.querySelector('[data-vaga-filter="todas"]')?.click();
        }
      });

    return;
  }

  grid.innerHTML = vagas.map(vaga => `
    <div class="vaga-card">

      <div class="vaga-card-header">
        <div>
          <div class="vaga-titulo">
            ${escHtml(vaga.titulo)}
          </div>

          <div class="vaga-empresa">
            ${vaga.nivel === 'junior'
              ? 'Júnior'
              : 'Estagiário'}
            · ${escHtml(vaga.modalidade)}
          </div>
        </div>

        <span class="cand-status-badge">
          ${escHtml(vaga.status)}
        </span>
      </div>

      <div class="vaga-meta">
        <span class="meta-pill">
          <i class="bi bi-people-fill"></i>
          ${Number(vaga.total_candidatos) || 0}
          candidato(s)
        </span>
      </div>


      <div class="vaga-card-footer">
        <button
          type="button"
          class="btn btn-secondary btn-sm"
          data-editar-vaga="${Number(vaga.id)}"
        >
          <i class="bi bi-pencil-square"></i>
          Editar
        </button>

        ${vaga.status === 'aberta' ? `
          <button
            type="button"
            class="btn btn-secondary btn-sm"
            data-pausar-vaga="${Number(vaga.id)}"
          >
            <i class="bi bi-pause-circle"></i>
            Pausar
          </button>
        ` : ''}

        ${vaga.status === 'pausada' ? `
          <button
            type="button"
            class="btn btn-primary btn-sm"
            data-reabrir-vaga="${Number(vaga.id)}"
          >
            <i class="bi bi-arrow-clockwise"></i>
            Reabrir
          </button>
        ` : ''}

        ${vaga.status === 'aberta' ? `
          <button
            type="button"
            class="btn btn-danger btn-sm"
            data-encerrar-vaga="${Number(vaga.id)}"
          >
            <i class="bi bi-x-circle"></i>
            Encerrar
          </button>
        ` : ''}

        <button
          type="button"
          class="btn btn-primary btn-sm"
          data-ranking="${Number(vaga.id)}"
        >
          <i class="bi bi-cpu"></i>
          Ranking IA
        </button>
      </div>


    </div>
  `).join('');

  grid
    .querySelectorAll('[data-editar-vaga]')
    .forEach(botao => {
      botao.addEventListener('click', () => {
        const id = Number(botao.dataset.editarVaga);
        abrirEdicaoVaga(id);
      });
    });


  grid
    .querySelectorAll('[data-pausar-vaga]')
    .forEach(botao => {
      botao.addEventListener('click', async () => {
        const id = Number(botao.dataset.pausarVaga);

        if (!Number.isInteger(id) || id <= 0) return;

        botao.disabled = true;

        try {
          await pausarVaga(id);
        } finally {
          if (botao.isConnected) {
            botao.disabled = false;
          }
        }
      });
    });

  grid
    .querySelectorAll('[data-reabrir-vaga]')
    .forEach(botao => {
      botao.addEventListener('click', async () => {
        const id = Number(botao.dataset.reabrirVaga);

        if (!Number.isInteger(id) || id <= 0) return;

        botao.disabled = true;

        try {
          await reabrirVaga(id);
        } finally {
          if (botao.isConnected) {
            botao.disabled = false;
          }
        }
      });
    });


  grid
    .querySelectorAll('[data-encerrar-vaga]')
    .forEach(botao => {
      botao.addEventListener('click', async () => {
        const id = Number(botao.dataset.encerrarVaga);

        if (!Number.isInteger(id) || id <= 0) return;

        botao.disabled = true;

        try {
          await fecharVaga(id);
        } finally {
          if (botao.isConnected) {
            botao.disabled = false;
          }
        }
      });
    });


  grid
    .querySelectorAll('[data-ranking]')
    .forEach(botao => {
      botao.addEventListener('click', () => {
        const id = Number(botao.dataset.ranking);

        const vaga = allVagasEmp.find(
          item => Number(item.id) === id
        );

        loadCandidatosVaga(
          id,
          vaga?.titulo || ''
        );
      });
    });
}

function populateVagaSelector() {
  const seletor = document.getElementById(
    'select-vaga-cands'
  );

  if (!seletor) return;

  seletor.innerHTML = `
    <option value="">
      — Selecione uma vaga —
    </option>
  ` + allVagasEmp.map(vaga => `
    <option value="${Number(vaga.id)}">
      ${escHtml(vaga.titulo)}
      (${Number(vaga.total_candidatos) || 0} candidatos)
    </option>
  `).join('');

  if (currentVagaIdCandidatos && Array.from(seletor.options).some(o => o.value === String(currentVagaIdCandidatos))) {
    seletor.value = String(currentVagaIdCandidatos);
  }
  seletor.onchange = () => {
    if (seletor.value) {
      loadCandidatosVaga(
        Number(seletor.value),
        seletor.selectedOptions[0]?.text || ''
      );
    }
  };
}

let rankingRequestId = 0;

async function loadCandidatosVaga(
  vagaId,
  titulo = '',
  navegar = true
) {
  const pedidoRanking = ++rankingRequestId;
  currentVagaIdCandidatos = vagaId;

  if (navegar) navigateTo('candidatos');
  titulo = titulo || allVagasEmp.find(v => Number(v.id) === Number(vagaId))?.titulo || '';

  const seletor = document.getElementById(
    'select-vaga-cands'
  );

  if (seletor) {
    seletor.value = String(vagaId);
  }

  const ranking = document.getElementById(
    'candidatos-ranking'
  );

  const overview = document.getElementById(
    'top-candidatos-overview'
  );

  if (ranking) {
    ranking.textContent = 'Carregando candidatos...';
  }

  if (overview) {
    overview.textContent = 'Carregando candidatos de ' + (titulo || 'vaga selecionada') + '...';
  }

  try {
    const candidatos = await apiFetch(
      API.candidatos_vaga(vagaId)
    );

    if (pedidoRanking !== rankingRequestId) return;

    if (!Array.isArray(candidatos)) {
      throw new Error(
        'Lista de candidatos inválida.'
      );
    }

    if (!candidatos.length) {
      if (ranking) {
        ranking.innerHTML = `
          <div class="empty-state">
            <h4>Nenhum candidato inscrito ainda.</h4>
          </div>
        `;
      }

      if (overview) {
        overview.textContent =
          `Nenhum candidato para ${titulo}.`;
      }

      return;
    }

    if (ranking) {
      ranking.innerHTML = candidatos.map(
        (candidato, indice) => `
          <div class="ranking-card"
               data-candidato-indice="${indice}">

            <span class="ranking-pos">
              ${indice + 1}°
            </span>

            <div class="ranking-avatar">
              <i class="bi bi-person-fill"></i>
            </div>

            <div class="ranking-info">
              <div class="ranking-nome">
                ${escHtml(candidato.nome)}
              </div>

              <div class="ranking-sub">
                ${escHtml(
                  candidato.area_interesse ||
                  'Não informado'
                )}
                · ${statusBadge(candidato.status)}
              </div>
            </div>

            <div class="ranking-score-wrap">
              ${scoreBarHtml(
                obterScore(candidato.match),
                obterCorScore(candidato.match)
              )}

              <button type="button"
                class="btn btn-primary"
                data-calcular-match="${Number(candidato.candidatura_id)}"
                style="margin-top:8px;">
                ${candidato.match && candidato.match.score != null
                  ? 'Recalcular Match'
                  : 'Calcular Match'}
              </button>
              <button type="button"
                class="btn btn-outline"
                data-analisar-ia="${Number(candidato.candidatura_id)}"
                style="margin-top:8px;">
                Analisar com Sinho
              </button>

              <p data-resultado-ia
                 role="status"
                 aria-live="polite"
                 style="white-space:pre-wrap;text-align:left;"
                 hidden></p>

            </div>
          </div>
        `
      ).join('');

      ranking
        .querySelectorAll('[data-candidato-indice]')
        .forEach(card => {
          card.querySelector('[data-calcular-match]')
            ?.addEventListener('click', async event => {
              event.stopPropagation();

              const botao = event.currentTarget;
              const id = Number(botao.dataset.calcularMatch);
              const original = botao.textContent;

              if (!Number.isSafeInteger(id) || id <= 0) return;

              botao.disabled = true;
              botao.textContent = 'Calculando...';

              try {
                await apiFetch(
                  `/dashboard/api/empresa/candidaturas/${id}/match`,
                  {},
                  'POST'
                );

                showToast(
                  'Match calculado com sucesso.',
                  'success'
                );

                if (String(currentVagaIdCandidatos) === String(vagaId)) {
                  await loadCandidatosVaga(vagaId, titulo, document.getElementById('section-candidatos')?.classList.contains('active'));
                }

              } catch (erro) {
                showToast(erro.message, 'error');

              } finally {
                botao.disabled = false;
                botao.textContent = original;
              }
            });

          const resultadoIA = card.querySelector(
            '[data-resultado-ia]'
          );

          resultadoIA?.addEventListener('click', evento => {
            evento.stopPropagation();
          });

          card.querySelector('[data-analisar-ia]')
            ?.addEventListener('click', async evento => {

              evento.stopPropagation();

              const botao = evento.currentTarget;
              const id = Number(botao.dataset.analisarIa);

              if (!Number.isSafeInteger(id) || id <= 0) return;

              botao.disabled = true;
              botao.textContent = 'Analisando...';

              resultadoIA.hidden = false;
              resultadoIA.textContent =
                'Sinho esta preparando a analise profissional...';

              try {
                const dados = await apiFetch(
                  `/dashboard/api/empresa/candidaturas/${id}/analise-ia`,
                  {},
                  'POST'
                );

                resultadoIA.textContent =
                  'Match: ' + dados.match_score + '%\n\n' +
                  formatarRespostaSinho(dados.resposta) + '\n\n' +
                  dados.aviso;
                if (String(currentVagaIdCandidatos) === String(vagaId)) {
                  // A analise tambem recalcula o Match. Atualiza a ordem sem perder o texto.
                  await loadCandidatosVaga(vagaId, titulo, document.getElementById('section-candidatos')?.classList.contains('active'));
                  const atualizado = document.querySelector(`[data-analisar-ia="${id}"]`)?.closest('.ranking-card')?.querySelector('[data-resultado-ia]');
                  if (atualizado && String(currentVagaIdCandidatos) === String(vagaId)) {
                    atualizado.textContent = resultadoIA.textContent;
                    atualizado.hidden = false;
                  }
                }

              } catch (erro) {
                resultadoIA.textContent = erro.message;

              } finally {
                botao.disabled = false;
                botao.textContent = 'Analisar com Sinho';
              }
            });

          card.addEventListener('click', () => {
            const indice = Number(
              card.dataset.candidatoIndice
            );

            const candidato = candidatos[indice];

            abrirDetalhesCandidato(
              candidato,
              candidato.candidatura_id
            );
          });
        });
    }

    if (overview) {
      overview.innerHTML = `<div class="ei9-ranking-heading"><strong>${escHtml(titulo || 'Vaga selecionada')}</strong><button type="button" class="btn btn-secondary btn-sm" data-ei9-ranking-completo>Ver ranking completo</button></div>` + candidatos
        .slice(0, 5)
        .map(candidato => `
          <div style="padding:8px 0;">
            <strong>
              ${escHtml(candidato.nome)}
            </strong>
            · ${scoreTexto(candidato.match)}
          </div>
        `).join('');
      overview.querySelector('[data-ei9-ranking-completo]')?.addEventListener('click', () => loadCandidatosVaga(vagaId, titulo));
    }

    animateScoreBars();

  } catch (erro) {
    if (pedidoRanking !== rankingRequestId) return;

    if (overview) {
      overview.textContent =
        'N\u00e3o foi poss\u00edvel carregar o ranking.';
    }

    if (ranking) {
      ranking.textContent =
        'Não foi possível carregar o ranking.';
    }

    showToast(erro.message, 'error');
  }
}

// ============================================================
// DETALHES DO CANDIDATO — EMPRESA
// ============================================================


async function baixarCurriculoEmpresa(id, botao) {
  const candidatura = Number(id);

  if (!Number.isSafeInteger(candidatura) || candidatura <= 0) {
    showToast('Candidatura inv\u00e1lida.', 'error');
    return;
  }

  const token = getToken();

  if (!token) {
    showToast('Fa\u00e7a login novamente.', 'error');
    return;
  }

  botao.disabled = true;
  const textoOriginal = botao.textContent;
  botao.textContent = 'Baixando...';

  try {
    const resposta = await fetch(
      `/dashboard/api/empresa/candidaturas/${candidatura}/curriculo`,
      {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'application/pdf'
        },
        cache: 'no-store'
      }
    );

    if (resposta.status === 401) {
      limparSessao();
      window.location.href = '/auth';
      return;
    }

    if (resposta.status === 404) {
      throw new Error('Curr\u00edculo indispon\u00edvel.');
    }

    if (!resposta.ok) {
      throw new Error('N\u00e3o foi poss\u00edvel baixar o curr\u00edculo.');
    }

    const tipo = resposta.headers.get('content-type') || '';

    if (!tipo.toLowerCase().startsWith('application/pdf')) {
      throw new Error('Formato de arquivo inesperado.');
    }

    const arquivo = await resposta.blob();
    const url = URL.createObjectURL(arquivo);

    const link = document.createElement('a');
    link.href = url;
    link.download = `curriculo-${candidatura}.pdf`;

    document.body.appendChild(link);
    link.click();
    link.remove();

    setTimeout(() => URL.revokeObjectURL(url), 1000);

    showToast('Curr\u00edculo baixado com sucesso.', 'success');

  } catch (erro) {
    showToast(erro.message, 'error');

  } finally {
    botao.disabled = false;
    botao.textContent = textoOriginal;
  }
}


async function configurarFeedbackEmpresa(candidaturaId, corpo) {
  const campo = corpo.querySelector('#ei-feedback-texto');
  const botao = corpo.querySelector('#ei-feedback-salvar');
  const aviso = corpo.querySelector('#ei-feedback-aviso');

  if (!campo || !botao || !aviso) return;

  const id = Number(candidaturaId);

  if (!Number.isSafeInteger(id) || id <= 0) return;

  const url = `/dashboard/api/empresa/candidaturas/${id}/feedback`;

  campo.disabled = true;
  botao.disabled = true;

  try {
    const dados = await apiFetch(url);
    campo.value = dados.feedback || '';
    aviso.textContent = 'Feedback vis\u00edvel ao candidato.';
    campo.disabled = false;
    botao.disabled = false;

  } catch (erro) {
    aviso.textContent = 'N\u00e3o foi poss\u00edvel carregar o feedback.';
    return;
  }

  botao.addEventListener('click', async () => {
    const mensagem = campo.value.trim();

    if (mensagem.length < 3 || mensagem.length > 2000) {
      showToast('Informe entre 3 e 2000 caracteres.', 'error');
      return;
    }

    botao.disabled = true;
    campo.disabled = true;

    try {
      await apiFetch(url, { mensagem }, 'PUT');
      aviso.textContent = 'Feedback salvo com sucesso.';
      showToast('Feedback enviado!', 'success');

    } catch (erro) {
      showToast(erro.message, 'error');

    } finally {
      botao.disabled = false;
      campo.disabled = false;
    }
  });
}

function abrirDetalhesCandidato(
  candidato,
  candidaturaId
) {
  currentCandidaturaId = candidaturaId;

  const modal = document.getElementById(
    'modal-candidato'
  );

  const corpo = document.getElementById(
    'modal-candidato-body'
  );

  const seletor = document.getElementById(
    'select-status-cand'
  );

  if (!modal || !corpo) return;


  // EI2-STATUS-OPCOES-PERMITIDAS
  if (seletor) {
    const atual = candidato.status || 'pendente';

    const transicoes = {
      pendente: ['em_analise','reprovado'],
      em_analise: ['entrevista','reprovado'],
      entrevista: ['aprovado','reprovado'],
      aprovado: [],
      reprovado: []
    };

    const destinos = transicoes[atual] || [];

    Array.from(seletor.options).forEach(opcao => {
      const permitido =
        opcao.value === atual ||
        destinos.includes(opcao.value);

      opcao.disabled = !permitido;
      opcao.hidden = !permitido;
    });

    seletor.value = atual;
    seletor.disabled = destinos.length === 0;

    const salvar = document.getElementById(
      'btn-salvar-status'
    );

    const atualizarBotao = () => {
      if (salvar) {
        salvar.disabled =
          !destinos.includes(seletor.value);

        salvar.title = destinos.length === 0
          ? 'Candidatura finalizada'
          : 'Salvar altera\u00e7\u00e3o de status';
      }
    };

    seletor.onchange = atualizarBotao;
    atualizarBotao();
  }


  const match = candidato.match || {};

  corpo.innerHTML = `
    <div class="ranking-card">
      <div class="ranking-avatar">
        <i class="bi bi-person-fill"></i>
      </div>

      <div class="ranking-info">
        <div class="ranking-nome">
          ${escHtml(candidato.nome)}
        </div>

        <div class="ranking-sub">
          ${escHtml(
            candidato.area_interesse ||
            'Não informado'
          )}
        </div>

        <div>
          ${statusBadge(candidato.status)}
        </div>
      </div>

      <div class="ranking-score-wrap">
        ${scoreTexto(match)}
      </div>
    </div>

    <div style="margin-top:16px;border-top:1px solid rgba(100,100,100,.18);padding-top:13px;display:grid;gap:12px;">
      <div><strong>Formações</strong><p style="white-space:pre-wrap">${escHtml(candidato.formacoes || 'Não informadas')}</p></div>
      <div><strong>Habilidades</strong><p style="white-space:pre-wrap">${escHtml(candidato.habilidades || 'Não informadas')}</p></div>
      <div><strong>Biografia profissional</strong><p style="white-space:pre-wrap">${escHtml(candidato.biografia || 'Não informada')}</p></div>
      <div><strong>Localização</strong><p>${escHtml([candidato.cidade, candidato.uf].filter(Boolean).join(', ') || 'Não informada')}</p></div>
      <div><strong>Links profissionais</strong><p id="ei-links-candidato">Não informados</p></div>

      <div>
        <strong>Curr&iacute;culo profissional</strong>
        <p style="margin-top:8px">
          <button type="button"
                  class="filter-btn"
                  id="ei-baixar-curriculo">
            Baixar curr&iacute;culo PDF
          </button>
        </p>
      </div>
    </div>

    <div style="margin-top:16px;display:grid;gap:12px;">
      <strong>Compatibilidade profissional</strong>

      ${scoreValido(match) ? `
        ${match.pontos_fortes ? `
          <div>
            <strong>Pontos fortes</strong>
            <p style="white-space:pre-wrap">${escHtml(match.pontos_fortes)}</p>
          </div>
        ` : ''}

        ${match.pontos_atencao ? `
          <div>
            <strong>Pontos de aten&ccedil;&atilde;o</strong>
            <p style="white-space:pre-wrap">${escHtml(match.pontos_atencao)}</p>
          </div>
        ` : ''}

        ${match.veredicto ? `
          <div>
            <strong>Parecer da IA</strong>
            <p style="white-space:pre-wrap">${escHtml(match.veredicto)}</p>
          </div>
        ` : ''}
      ` : '<p>Avalia&ccedil;&atilde;o ainda indispon&iacute;vel.</p>'}

      <small style="color:var(--text-muted);line-height:1.5;">
        A an&aacute;lise automatizada pode conter imprecis&otilde;es.
        Confira as habilidades cadastradas e o curr&iacute;culo.
        A decis&atilde;o do processo seletivo cabe ao recrutador.
      </small>
    </div>
  `;


  corpo.insertAdjacentHTML('beforeend', `
    <div style="margin-top:16px;display:grid;gap:8px">
      <label for="ei-feedback-texto">
        <strong>Feedback privado para o candidato</strong>
      </label>

      <textarea id="ei-feedback-texto" rows="4"
        maxlength="2000" disabled
        placeholder="Informe pontos de melhoria e orientacoes profissionais..."
        style="width:100%;padding:10px;border-radius:8px"></textarea>

      <button type="button" class="btn btn-primary"
        id="ei-feedback-salvar" disabled>
        Salvar feedback
      </button>

      <p id="ei-feedback-aviso" aria-live="polite">
        Carregando...
      </p>
    </div>
  `);

  const botaoChat = document.createElement('button');

  botaoChat.type = 'button';
  botaoChat.className = 'filter-btn ei-iniciar-chat';
  botaoChat.textContent = 'Conversar com candidato';

  botaoChat.addEventListener('click', async () => {
    if (!window.EasyInternChat) return;

    modal.hidden = true;

    await window.EasyInternChat.iniciar(candidaturaId);
  });

  corpo.append(botaoChat);

  configurarFeedbackEmpresa(candidaturaId, corpo);

  const botaoCurriculo = corpo.querySelector('#ei-baixar-curriculo');

  botaoCurriculo?.addEventListener('click', () => {
    baixarCurriculoEmpresa(candidaturaId, botaoCurriculo);
  });

  const linksContainer = corpo.querySelector('#ei-links-candidato');
  if (linksContainer) {
    [['LinkedIn', candidato.linkedin_url], ['GitHub', candidato.github_url]].forEach(([rotulo, endereco]) => {
      if (!endereco) return;
      try {
        const url = new URL(endereco);
        if (!['https:', 'http:'].includes(url.protocol)) return;
        if (linksContainer.textContent === 'Não informados') linksContainer.textContent = '';
        const link = document.createElement('a');
        link.href = url.href;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.textContent = rotulo;
        link.style.marginRight = '14px';
        linksContainer.append(link);
      } catch (_) { /* URL inválida: não exibir */ }
    });
  }
  modal.hidden = false;
}

function initCandidatoModal() {
  const modal = document.getElementById(
    'modal-candidato'
  );

  document
    .getElementById('modal-cand-close')
    ?.addEventListener('click', () => {
      if (modal) modal.hidden = true;
    });

  const salvar = document.getElementById(
    'btn-salvar-status'
  );

  const seletor = document.getElementById(
    'select-status-cand'
  );

  salvar?.addEventListener('click', async () => {
    if (!currentCandidaturaId || !seletor) return;

    salvar.disabled = true;

    try {
      await apiFetch(
        API.update_status(currentCandidaturaId),
        { status: seletor.value },
        'PATCH'
      );

      showToast(
        'Status atualizado com sucesso!',
        'success'
      );

      if (modal) modal.hidden = true;

      // EI2-PROCESSOS-PRESERVAR-NAVEGACAO
      if (document.getElementById('section-processos')
          ?.classList.contains('active')) {
        // A tela de processos atualiza os dados ao fechar o modal.
      } else if (currentVagaIdCandidatos) {
        await loadCandidatosVaga(
          currentVagaIdCandidatos
        );
      }

    } catch (erro) {
      showToast(erro.message, 'error');
    } finally {
      salvar.disabled = false;
    }
  });
}

// ============================================================
// CRIAÇÃO DE VAGAS — EMPRESA
// ============================================================
let vagaEmEdicaoId = null;
// MARCO_P2_INTERFACE_PESOS_V1
function lerHabilidadesFormulario() {
  const painel = document.getElementById('vaga-habilidades-config');
  if (!painel) return [];
  return [...painel.querySelectorAll('[data-habilidade-nome]')].map(linha => ({
    nome: linha.dataset.habilidadeNome,
    obrigatorio: linha.querySelector('[data-habilidade-obrigatoria]').checked,
    peso: Number(linha.querySelector('[data-habilidade-peso]').value)
  }));
}

function renderizarHabilidadesFormulario(valoresAnteriores = null) {
  const painel = document.getElementById('vaga-habilidades-config');
  const entrada = document.getElementById('vaga-tags');
  if (!painel || !entrada) return;
  const anteriores = valoresAnteriores ?? lerHabilidadesFormulario();
  const configuracoes = new Map(anteriores.map(h => [String(h.nome).trim().toLocaleLowerCase(), h]));
  const encontrados = new Set();
  const nomes = entrada.value.split(',').map(s => s.trim()).filter(Boolean)
    .filter(nome => {
      const chave = nome.toLocaleLowerCase();
      if (encontrados.has(chave)) return false;
      encontrados.add(chave);
      return true;
    });
  painel.replaceChildren();
  for (const nome of nomes.slice(0, 20)) {
    const anterior = configuracoes.get(nome.toLocaleLowerCase()) || {};
    const linha = document.createElement('div');
    linha.dataset.habilidadeNome = nome;
    Object.assign(linha.style, {
      display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '10px',
      padding: '9px', border: '1px solid rgba(140,140,140,.25)', borderRadius: '8px'
    });
    const nomeEl = document.createElement('strong');
    nomeEl.textContent = nome;
    nomeEl.style.flex = '1 1 110px';
    const labelObrigatorio = document.createElement('label');
    labelObrigatorio.style.display = 'inline-flex';
    labelObrigatorio.style.alignItems = 'center';
    labelObrigatorio.style.gap = '6px';
    const check = document.createElement('input');
    check.type = 'checkbox';
    check.dataset.habilidadeObrigatoria = '1';
    check.checked = Boolean(anterior.obrigatorio);
    labelObrigatorio.append(check, document.createTextNode('Obrigatória'));
    const labelPeso = document.createElement('label');
    labelPeso.style.display = 'inline-flex';
    labelPeso.style.alignItems = 'center';
    labelPeso.style.gap = '6px';
    labelPeso.append(document.createTextNode('Peso'));
    const select = document.createElement('select');
    select.className = 'field-input field-select';
    select.dataset.habilidadePeso = '1';
    select.style.width = '70px';
    for (let peso = 1; peso <= 5; peso++) {
      const opcao = document.createElement('option');
      opcao.value = String(peso);
      opcao.textContent = String(peso);
      select.append(opcao);
    }
    const pesoExistente = Number(anterior.peso);
    select.value = String(pesoExistente >= 1 && pesoExistente <= 5 ? pesoExistente : 1);
    labelPeso.append(select);
    linha.append(nomeEl, labelObrigatorio, labelPeso);
    painel.append(linha);
  }
  if (nomes.length > 20) {
    const aviso = document.createElement('small');
    aviso.textContent = 'Máximo de 20 habilidades; reduza a lista antes de salvar.';
    aviso.style.color = '#e28d61';
    painel.append(aviso);
  }
}


function prepararNovaVaga() {
  vagaEmEdicaoId = null;

  const formulario = document.getElementById(
    'form-nova-vaga'
  );

  formulario?.reset();
  renderizarHabilidadesFormulario([]);

  const titulo = document.querySelector(
    '#section-nova-vaga .card-header h3'
  );

  if (titulo) {
    titulo.textContent = 'Publicar Nova Vaga';
  }

  const botao = document.getElementById(
    'btn-publicar-vaga'
  );

  if (botao) {
    botao.innerHTML =
      '<i class="bi bi-send-fill"></i> Publicar Vaga';
    botao.disabled = false;
  }

  const feedback = document.getElementById(
    'form-vaga-feedback'
  );

  if (feedback) feedback.hidden = true;
}

async function abrirEdicaoVaga(id) {
  try {
    const vaga = await apiFetch(
      `/dashboard/api/empresa/vagas/${id}`
    );

    const preencher = (campo, valor) => {
      const elemento = document.getElementById(campo);
      if (elemento) elemento.value = valor ?? '';
    };

    preencher('vaga-titulo', vaga.titulo);
    preencher('vaga-descricao', vaga.descricao);
    preencher('vaga-requisitos', vaga.requisitos);
    preencher('vaga-beneficios', vaga.beneficios);
    preencher('vaga-tags', vaga.tags);
    renderizarHabilidadesFormulario(Array.isArray(vaga.habilidades) ? vaga.habilidades : []);
    preencher('vaga-nivel', vaga.nivel);

    preencher(
      'vaga-modalidade',
      (vaga.modalidade || '').toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
    );

    preencher('vaga-cidade', vaga.cidade);
    preencher('vaga-estado', vaga.estado);
    preencher('vaga-latitude', vaga.latitude);
    preencher('vaga-longitude', vaga.longitude);
    preencher('vaga-salario-min', vaga.salario_min);
    preencher('vaga-prazo', vaga.prazo_encerramento);

    vagaEmEdicaoId = id;

    const titulo = document.querySelector(
      '#section-nova-vaga .card-header h3'
    );

    if (titulo) {
      titulo.textContent = 'Editar Vaga';
    }

    const botao = document.getElementById(
      'btn-publicar-vaga'
    );

    if (botao) {
      botao.textContent = 'Salvar Alterações';
    }

    const feedback = document.getElementById(
      'form-vaga-feedback'
    );

    if (feedback) feedback.hidden = true;

    navigateTo('nova-vaga');

  } catch (erro) {
    showToast(
      erro.message || 'Não foi possível carregar a vaga.',
      'error'
    );
  }
}

function initFormNovaVaga() {
  const formulario = document.getElementById(
    'form-nova-vaga'
  );
  document.getElementById('vaga-tags')?.addEventListener('input', () => {
    renderizarHabilidadesFormulario();
  });
  renderizarHabilidadesFormulario([]);

  const feedback = document.getElementById(
    'form-vaga-feedback'
  );


  document
    .getElementById('btn-cancelar-vaga')
    ?.addEventListener('click', () => {
      vagaEmEdicaoId = null;
      formulario?.reset();
      renderizarHabilidadesFormulario([]);

      const titulo = document.querySelector(
        '#section-nova-vaga .card-header h3'
      );

      if (titulo) {
        titulo.textContent = 'Publicar Nova Vaga';
      }

      const botao = document.getElementById(
        'btn-publicar-vaga'
      );

      if (botao) {
        botao.innerHTML =
          '<i class="bi bi-send-fill"></i> Publicar Vaga';
      }

      if (feedback) feedback.hidden = true;

      navigateTo('vagas');
    });


  formulario?.addEventListener('submit', async evento => {
    evento.preventDefault();

    const botao = document.getElementById(
      'btn-publicar-vaga'
    );

    if (botao) botao.disabled = true;
    if (feedback) feedback.hidden = true;

    const valor = id =>
      document.getElementById(id)?.value?.trim() || '';

    if (!marcoValidarCampo('vaga-cidade', () => marcoValidarMunicipioCampo('vaga-cidade'))) {
      if (botao) botao.disabled = false;
      return;
    }

    const bolsa = valor('vaga-salario-min');
    const prazo = valor('vaga-prazo');
    const agora = new Date();
    const hoje = [
      agora.getFullYear(),
      String(agora.getMonth() + 1).padStart(2, '0'),
      String(agora.getDate()).padStart(2, '0')
    ].join('-');

    if (!prazo || prazo < hoje) {
      if (feedback) {
        feedback.hidden = false;
        feedback.className = 'form-feedback error';
        feedback.textContent =
          'Selecione uma data de encerramento válida.';
      }

      if (botao) botao.disabled = false;
      return;
    }


    const nomesTags = valor('vaga-tags').split(',').map(t => t.trim()).filter(Boolean);
    if (nomesTags.length > 20) {
      if (feedback) {
        feedback.hidden = false;
        feedback.className = 'form-feedback error';
        feedback.textContent = 'Informe no máximo 20 habilidades.';
      }
      if (botao) botao.disabled = false;
      return;
    }


    const latTexto = valor('vaga-latitude');
    const lonTexto = valor('vaga-longitude');

    const latitude = latTexto === '' ? null : Number(latTexto);
    const longitude = lonTexto === '' ? null : Number(lonTexto);

    if (
      (latitude === null) !== (longitude === null) ||
      (latitude !== null && (
        !Number.isFinite(latitude) ||
        !Number.isFinite(longitude) ||
        latitude < -90 || latitude > 90 ||
        longitude < -180 || longitude > 180
      ))
    ) {
      if (feedback) {
        feedback.hidden = false;
        feedback.className = 'form-feedback error';
        feedback.textContent = 'Informe coordenadas válidas e completas.';
      }

      if (botao) botao.disabled = false;
      return;
    }

    const dados = {
      titulo: valor('vaga-titulo'),
      prazo_encerramento: prazo,
      descricao: valor('vaga-descricao'),
      requisitos: valor('vaga-requisitos') || null,
      beneficios: valor('vaga-beneficios') || null,
      tags: null,
      habilidades: lerHabilidadesFormulario(),
      nivel: valor('vaga-nivel'),
      modalidade: valor('vaga-modalidade'),
      latitude,
      longitude,
      cidade: marcoNormalizarEspacos(valor('vaga-cidade')) || null,
      estado:
        valor('vaga-estado').toUpperCase() || null,
      salario_min:
        bolsa ? Number(bolsa) : null
    };


    try {
      const editando = vagaEmEdicaoId !== null;

      const endpoint = editando
        ? `/dashboard/api/empresa/vagas/${vagaEmEdicaoId}`
        : API.criar_vaga;

      const metodo = editando ? 'PATCH' : 'POST';

      await apiFetch(endpoint, dados, metodo);

      showToast(
        editando
          ? 'Vaga atualizada com sucesso!'
          : 'Vaga publicada com sucesso!',
        'success'
      );


      prepararNovaVaga();

      await loadEmpresaStats();
      await loadEmpresaVagas();

      navigateTo('vagas');


    } catch (erro) {
      let mensagem = erro.message;

      if (erro.status === 422) {
        mensagem = mensagem
          .replaceAll(
            'String should have at least 3 characters',
            'O título deve ter pelo menos 3 caracteres.'
          )
          .replaceAll(
            'String should have at least 10 characters',
            'A descrição deve ter pelo menos 10 caracteres.'
          );
      }

      if (feedback) {
        feedback.hidden = false;
        feedback.className = 'form-feedback error';
        feedback.textContent = mensagem;
      }
    } finally {
      if (botao) botao.disabled = false;
    }
  });
}

async function pausarVaga(vagaId) {
  if (!confirm(
    'Deseja pausar esta vaga? Ela deixará de receber novas candidaturas.'
  )) {
    return;
  }

  try {
    await apiFetch(
      `/dashboard/api/empresa/vagas/${vagaId}/pausar`,
      null,
      'PATCH'
    );

    showToast('Vaga pausada com sucesso!', 'success');

    await loadEmpresaStats();
    await loadEmpresaVagas();

  } catch (erro) {
    showToast(erro.message, 'error');
  }
}

async function reabrirVaga(vagaId) {
  if (!confirm(
    'Deseja reabrir esta vaga? Ela poderá receber novas candidaturas.'
  )) {
    return;
  }

  try {
    await apiFetch(
      `/dashboard/api/empresa/vagas/${vagaId}/reabrir`,
      null,
      'PATCH'
    );

    showToast('Vaga reaberta com sucesso!', 'success');

    await loadEmpresaStats();
    await loadEmpresaVagas();

  } catch (erro) {
    showToast(erro.message, 'error');
  }
}

async function fecharVaga(vagaId) {
  if (!confirm(
    'Deseja encerrar esta vaga? Ela deixará de receber novas candidaturas, mas o histórico será preservado.'
  )) {
    return;
  }

  try {
    await apiFetch(
      `/dashboard/api/empresa/vagas/${vagaId}/encerrar`,
      null,
      'PATCH'
    );

    showToast('Vaga encerrada.', 'success');

    await loadEmpresaStats();
    await loadEmpresaVagas();

  } catch (erro) {
    showToast(erro.message, 'error');
  }
}

// ============================================================
// FILTROS
// ============================================================

function initFilters() {

  document
    .getElementById('ei2-final-interviews')
    ?.closest('a')
    ?.addEventListener('click', () => {

      const filtro = document.querySelector(
        '#section-candidaturas .filter-btn[data-filter="entrevista"]'
      );

      if (filtro) {
        filtro.click();
      }

    });

  document.getElementById('cand-anterior')?.addEventListener('click', () => {
    if (!candState.carregando && candState.pagina > 1) {
      loadCandidaturas(candState.pagina - 1);
    }
  });

  document.getElementById('cand-proxima')?.addEventListener('click', () => {
    if (!candState.carregando && candState.proxima) {
      loadCandidaturas(candState.pagina + 1);
    }
  });

  document
    .querySelectorAll('.filter-btn[data-filter]')
    .forEach(botao => {
      botao.addEventListener('click', () => {
        document
          .querySelectorAll('.filter-btn[data-filter]')
          .forEach(item => {
            item.classList.remove('active');
          });

        botao.classList.add('active');

        loadCandidaturas(1, botao.dataset.filter);
      });
    });

  document
    .querySelectorAll('.filter-btn[data-rec-filter]')
    .forEach(botao => {
      botao.addEventListener('click', () => {
        const botoes = Array.from(
          document.querySelectorAll('.filter-btn[data-rec-filter]')
        );

        const todos = botoes.find(item => item.dataset.recFilter === 'todos');

        if (botao.dataset.recFilter === 'todos') {
          botoes.forEach(item => item.classList.remove('active'));
          todos.classList.add('active');
        } else {
          todos.classList.remove('active');
          botao.classList.toggle('active');

          const selecionados = botoes.filter(item =>
            item.dataset.recFilter !== 'todos' &&
            item.classList.contains('active')
          );

          if (!selecionados.length) {
            todos.classList.add('active');
          }
        }

        recSincronizarModalidades();
        recSearchState.pagina = 1;
        loadVagasRecomendadas();
      });
    });

  recSincronizarModalidades();

  document
    .querySelectorAll('.filter-btn[data-vaga-filter]')
    .forEach(botao => {
      botao.addEventListener('click', () => {
        document
          .querySelectorAll('.filter-btn[data-vaga-filter]')
          .forEach(item => {
            item.classList.remove('active');
          });

        botao.classList.add('active');

        carregarPaginaVagasEmpresa(
          1, botao.dataset.vagaFilter
        );
      });
    });
}

// ============================================================
// PERSONALIZAÇÃO DO DASHBOARD
// ============================================================

function getProfileStorageKey(prefixo) {
  // Identidade verificada pelo servidor; nunca compartilhar preferências por painel.
  const id = Number(currentUser?.id_usuario);
  if (!Number.isSafeInteger(id) || id <= 0) {
    // Sem ID autenticado não é seguro gravar preferências persistentes.
    return null;
  }
  return `${prefixo}_usuario_${id}`;
}

function prefGet(chave) {
  return chave ? localStorage.getItem(chave) : null;
}

function prefSet(chave, valor) {
  if (chave) localStorage.setItem(chave, valor);
}

function prefRemove(chave) {
  if (chave) localStorage.removeItem(chave);
}

function getDynamicStats() {
  // Indicadores reais nunca são sobrescritos
  // por valores fictícios do localStorage.
  return {};
}

function saveDynamicStats() {
  // Mantida apenas para compatibilidade.
  // Não grava estatísticas profissionais locais.
}

function incrementCandidateDynamicStats() {
  // Não incrementa contadores fictícios.
  // As estatísticas devem ser recarregadas da API.
  return loadCandidatoStats();
}

function incrementEmpresaDynamicStats() {
  return loadEmpresaStats();
}

function initNumberFlowStats() {
  document
    .querySelectorAll('[data-number-flow-stat]')
    .forEach(container => {
      const flow = container.querySelector(
        'number-flow'
      );

      if (!flow) return;

      flow.format = {
        maximumFractionDigits: 0
      };

      flow.animated = true;
    });
}

function initDashboardDragAndDrop() {
  const chave = getProfileStorageKey(
    'easyintern_order'
  );

  try {
    const salvo = JSON.parse(
      prefGet(chave) || '{}'
    );

    Object.entries(salvo).forEach(
      ([idContainer, ids]) => {
        const container = document.getElementById(
          idContainer
        );

        if (!container || !Array.isArray(ids)) {
          return;
        }

        ids.forEach(id => {
          const elemento = document.getElementById(id);

          if (
            elemento &&
            elemento.parentElement === container
          ) {
            container.appendChild(elemento);
          }
        });
      }
    );
  } catch {
    // Mantém a ordem original.
  }

  const salvarOrdem = () => {
    const dados = {};

    [
      'stats-grid',
      'dash-widgets-grid',
      'section-overview'
    ].forEach(id => {
      const container = document.getElementById(id);

      if (!container) return;

      dados[id] = Array.from(
        container.children
      )
        .filter(item =>
          item.classList.contains('draggable-card')
        )
        .map(item => item.id);
    });

    prefSet(
      chave,
      JSON.stringify(dados)
    );
  };

  let arrastando = null;

  document
    .querySelectorAll('.draggable-card')
    .forEach(card => {
      card.draggable = true;

      card.addEventListener('dragstart', evento => {
        arrastando = card;
        card.classList.add('is-dragging');
        evento.dataTransfer.effectAllowed = 'move';
      });

      card.addEventListener('dragend', () => {
        card.classList.remove('is-dragging');
        arrastando = null;
        salvarOrdem();
      });

      card.addEventListener('dragover', evento => {
        evento.preventDefault();
      });

      card.addEventListener('drop', evento => {
        evento.preventDefault();

        if (
          !arrastando ||
          arrastando === card ||
          arrastando.parentElement !== card.parentElement
        ) {
          return;
        }

        const metade =
          card.getBoundingClientRect().height / 2;

        const depois =
          evento.clientY -
          card.getBoundingClientRect().top >
          metade;

        if (depois) {
          card.parentElement.insertBefore(
            arrastando,
            card.nextSibling
          );
        } else {
          card.parentElement.insertBefore(
            arrastando,
            card
          );
        }

        salvarOrdem();
      });
    });
}

// ============================================================
// CARROSSEL DOS INDICADORES
// ============================================================

function setupDashboardCarousel(
  modo = 'grid',
  modelo = 'panoramic',
  autoplay = false
) {
  const grid = document.getElementById(
    'stats-grid'
  );

  if (!grid) return;

  if (_dashCarouselAutoplayTimer) {
    clearInterval(_dashCarouselAutoplayTimer);
    _dashCarouselAutoplayTimer = null;
  }

  let wrapper = document.querySelector(
    '.stats-carousel-wrapper'
  );

  if (modo === 'grid') {
    if (wrapper) {
      wrapper
        .querySelectorAll('.stat-card')
        .forEach(card => {
          if (card.dataset.eiCarouselLink === '1') {
            card.removeAttribute('role');
            card.removeAttribute('tabindex');
            card.removeAttribute('aria-label');
            delete card.dataset.eiCarouselLink;
          }
          grid.appendChild(card);
        });

      wrapper.remove();
    }

    grid.style.display = 'grid';
    return;
  }

  if (!wrapper) {
    wrapper = document.createElement('div');
    wrapper.className = 'stats-carousel-wrapper';

    wrapper.innerHTML = `
      <div class="stats-carousel-header">
        <span class="stats-carousel-title">
          Indicadores em Carrossel
        </span>
      </div>

      <div class="stats-carousel-container">
        <div
          class="stats-carousel-track"
          id="dash-carousel-track"
        ></div>
      </div>

      <div class="carousel-controls">
        <button
          type="button"
          class="carousel-nav-btn prev"
          id="carousel-btn-prev"
        >
          <i class="bi bi-chevron-left"></i>
        </button>

        <div
          class="carousel-dots"
          id="carousel-dots-container"
        ></div>

        <button
          type="button"
          class="carousel-nav-btn next"
          id="carousel-btn-next"
        >
          <i class="bi bi-chevron-right"></i>
        </button>
      </div>
    `;

    grid.parentElement.insertBefore(
      wrapper,
      grid
    );
  }

  grid.style.display = 'none';

  const track = wrapper.querySelector(
    '#dash-carousel-track'
  );

  track.className =
    `stats-carousel-track mode-${modelo}`;

  grid.querySelectorAll('.stat-card').forEach(card => {
    track.appendChild(card);
  });

  const cards = Array.from(
    track.querySelectorAll('.stat-card')
  );

  // EI-GAB-V7: clique sem movimento navega; arraste preserva o comportamento existente.
  if (grid.closest('#section-overview') && document.body.dataset.panel !== 'empresa') {
    const destinos = {
      'stat-candidaturas': ['candidaturas', 'todos', 'Abrir todas as candidaturas'],
      'stat-aprovadas': ['candidaturas', 'aprovado', 'Abrir candidaturas aprovadas'],
      'stat-em-analise': ['candidaturas', 'em_analise', 'Abrir candidaturas em análise'],
      'stat-match': ['candidaturas', 'todos', 'Abrir candidaturas e seus Matches']
    };
    const abrirCard = card => {
      const destino = destinos[card.id];
      if (!destino) return;
      navigateTo(destino[0]);
      const filtro = document.querySelector(`#section-candidaturas [data-filter="${destino[1]}"]`);
      if (filtro) filtro.click();
    };
    cards.forEach(card => {
      const destino = destinos[card.id];
      if (!destino) return;
      card.setAttribute('role', 'link');
      card.setAttribute('tabindex', '0');
      card.setAttribute('aria-label', destino[2]);
      card.dataset.eiCarouselLink = '1';
    });
    // O wrapper pode ser reutilizado quando o modelo muda. Substituir o handler evita duplicatas.
    if (!track.dataset.eiCarouselEvents) {
      track.dataset.eiCarouselEvents = '1';
      let inicio = null;
      let arrastou = false;
      track.addEventListener('pointerdown', e => {
        if (!e.isPrimary || e.button !== 0) return;
        inicio = {x:e.clientX, y:e.clientY, id:e.pointerId};
        arrastou = false;
      });
      track.addEventListener('pointermove', e => {
        if (inicio && inicio.id === e.pointerId && Math.hypot(e.clientX-inicio.x, e.clientY-inicio.y) > 8) arrastou = true;
      });
      track.addEventListener('pointercancel', () => { arrastou = true; inicio = null; });
      track.addEventListener('pointerup', e => {
        if (inicio && inicio.id === e.pointerId && Math.hypot(e.clientX-inicio.x, e.clientY-inicio.y) > 8) arrastou = true;
        inicio = null;
      });
      track.addEventListener('dragstart', () => { arrastou = true; });
      track.addEventListener('click', e => {
        const card = e.target.closest('.stat-card[data-ei-carousel-link]');
        if (!card || e.target.closest('.drag-handle, button, a, input, select, textarea')) return;
        if (arrastou && e.detail !== 0) { arrastou = false; return; }
        abrirCard(card);
      });
      track.addEventListener('keydown', e => {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        const card = e.target.closest('.stat-card[data-ei-carousel-link]');
        if (!card || e.target !== card) return;
        e.preventDefault();
        abrirCard(card);
      });
    }
  }

  const anterior = wrapper.querySelector(
    '#carousel-btn-prev'
  );

  const proximo = wrapper.querySelector(
    '#carousel-btn-next'
  );

  const pontos = wrapper.querySelector(
    '#carousel-dots-container'
  );

  let indice = 0;

  const maximo = () =>
    Math.max(0, cards.length - 1);

  // V48: create navigation controls once per carousel setup.
  const marcadores = [];
  if (pontos) {
    pontos.replaceChildren();
    cards.forEach((_, posicao) => {
      const ponto = document.createElement('button');
      ponto.type = 'button';
      ponto.className = 'carousel-dot';
      ponto.addEventListener('click', () => mostrar(posicao));
      marcadores.push(ponto);
      pontos.appendChild(ponto);
    });
  }

  const mostrar = novoIndice => {
    indice = Math.max(
      0,
      Math.min(novoIndice, maximo())
    );

    const card = cards[indice];

    if (card) {
      track.style.transform =
        `translateX(-${card.offsetLeft}px)`;
    }

    if (anterior) {
      anterior.disabled = indice === 0;
    }

    if (proximo) {
      proximo.disabled = indice === maximo();
    }

    marcadores.forEach((ponto, posicao) => {
      ponto.classList.toggle('active', posicao === indice);
    });
  };

  if (anterior) {
    anterior.onclick = () => mostrar(indice - 1);
  }

  if (proximo) {
    proximo.onclick = () => mostrar(indice + 1);
  }

  if (autoplay && cards.length > 1) {
    _dashCarouselAutoplayTimer = setInterval(() => {
      if (document.hidden || !wrapper.isConnected || !wrapper.getClientRects().length) return;
      mostrar(
        indice >= maximo()
          ? 0
          : indice + 1
      );
    }, 4000);
  }

  mostrar(0);
}

function initEditDashboardsPanel() {
  const chaveVisibilidade = getProfileStorageKey(
    'easyintern_visibility'
  );

  const chaveModo = getProfileStorageKey(
    'easyintern_dash_mode'
  );

  const chaveModelo = getProfileStorageKey(
    'easyintern_carousel_model'
  );

  const chaveAutoplay = getProfileStorageKey(
    'easyintern_carousel_autoplay'
  );

  let visibilidade = {};

  try {
    visibilidade = JSON.parse(
      prefGet(chaveVisibilidade) || '{}'
    );
  } catch {
    visibilidade = {};
  }

  document
    .querySelectorAll(
      '.edit-dash-switch input[data-target-widget]'
    )
    .forEach(toggle => {
      const id = toggle.dataset.targetWidget;
      const elemento = document.getElementById(id);

      if (visibilidade[id] !== undefined) {
        toggle.checked = visibilidade[id];

        if (elemento) {
          elemento.style.display =
            toggle.checked ? '' : 'none';
        }
      }

      toggle.addEventListener('change', () => {
        visibilidade[id] = toggle.checked;

        if (elemento) {
          elemento.style.display =
            toggle.checked ? '' : 'none';
        }

        prefSet(
          chaveVisibilidade,
          JSON.stringify(visibilidade)
        );
      });
    });

  let modo = prefGet(chaveModo) ||
    'grid';

  let modelo = prefGet(chaveModelo) ||
    'panoramic';

  let autoplay =
    prefGet(chaveAutoplay) === 'true';

  const aplicar = () => {
    document
      .querySelectorAll(
        '.edit-dash-mode-card[data-mode]'
      )
      .forEach(card => {
        card.classList.toggle(
          'active',
          card.dataset.mode === modo
        );
      });

    document
      .querySelectorAll(
        '.carousel-chip[data-carousel-model]'
      )
      .forEach(chip => {
        chip.classList.toggle(
          'active',
          chip.dataset.carouselModel === modelo
        );
      });

    const subopcoes = document.getElementById(
      'carousel-suboptions'
    );

    if (subopcoes) {
      subopcoes.style.display =
        modo === 'carousel' ? 'flex' : 'none';
    }

    const toggle = document.getElementById(
      'toggle-carousel-autoplay'
    );

    if (toggle) toggle.checked = autoplay;

    setupDashboardCarousel(
      modo,
      modelo,
      autoplay
    );
  };

  document
    .querySelectorAll(
      '.edit-dash-mode-card[data-mode]'
    )
    .forEach(card => {
      card.addEventListener('click', () => {
        modo = card.dataset.mode;

        prefSet(
          chaveModo,
          modo
        );

        aplicar();
      });
    });

  document
    .querySelectorAll(
      '.carousel-chip[data-carousel-model]'
    )
    .forEach(chip => {
      chip.addEventListener('click', () => {
        modelo = chip.dataset.carouselModel;

        prefSet(
          chaveModelo,
          modelo
        );

        aplicar();
      });
    });

  document
    .getElementById('toggle-carousel-autoplay')
    ?.addEventListener('change', evento => {
      autoplay = evento.target.checked;

      prefSet(
        chaveAutoplay,
        String(autoplay)
      );

      aplicar();
    });

  document
    .getElementById('btn-reset-dash-order')
    ?.addEventListener('click', () => {
      [
        chaveVisibilidade,
        chaveModo,
        chaveModelo,
        chaveAutoplay,
        getProfileStorageKey('easyintern_order'),
        getProfileStorageKey('easyintern_dyn_stats')
      ].forEach(chave => {
        prefRemove(chave);
      });

      showToast(
        'Configurações restauradas.',
        'success'
      );

      window.location.reload();
    });

  aplicar();
}

// ============================================================
// MODAL DE ACESSO MOBILE
// ============================================================

function initMobileModal() {
  const botao = document.getElementById(
    'btn-mobile-modal'
  );

  const modal = document.getElementById(
    'modal-mobile'
  );

  if (!botao || !modal) return;

  botao.addEventListener('click', async () => {
    modal.hidden = false;

    try {
      const dados = await fetch('/api/network-info');

      if (!dados.ok) return;

      const info = await dados.json();

      const texto = document.getElementById(
        'mobile-url-text'
      );

      if (texto) {
        texto.textContent =
          info.access_url ||
          info.mobile_network_url ||
          '';
      }

      const imagem = document.getElementById(
        'qr-code-img'
      );

      if (imagem && info.qr_code_url) {
        imagem.src = info.qr_code_url;
      }

    } catch (erro) {
      console.warn(
        'Informações de rede indisponíveis:',
        erro.message
      );
    }
  });

  [
    'modal-mob-close',
    'btn-mob-ok'
  ].forEach(id => {
    document
      .getElementById(id)
      ?.addEventListener('click', () => {
        modal.hidden = true;
      });
  });

  document
    .getElementById('btn-copy-mobile-link')
    ?.addEventListener('click', async () => {
      const link = document
        .getElementById('mobile-url-text')
        ?.textContent?.trim();

      if (!link) return;

      try {
        await navigator.clipboard.writeText(link);

        showToast(
          'Link copiado com sucesso!',
          'success'
        );
      } catch {
        showToast(
          'Não foi possível copiar o link.',
          'error'
        );
      }
    });
}

// ============================================================
// INICIALIZAÇÃO PRINCIPAL
// ============================================================

async function init() {
  const autenticado = await authGuard();

  if (!autenticado) return;

  initSidebar();
  initNavigation();

  // Restaurar qualquer seção válida, inclusive após atualizar a página.
  function restaurarSecao(modo) {
    const secao = new URLSearchParams(window.location.search).get('secao') || 'overview';
    const elemento = document.getElementById(`section-${secao}`);
    navigateTo(elemento?.classList.contains('dash-section') ? secao : 'overview', modo);
  }
  restaurarSecao('replace');
  // EI2-SAIDA-HISTORICO: confirmação visual na fronteira do painel.
  // Não registrar beforeunload global: F5 e fechamento seguem o navegador.
  const chaveHistorico = 'ei2PainelHistorico';
  function estadoPainel(tipo) {
    return { ...(history.state || {}), [chaveHistorico]: tipo };
  }
  if (!history.state?.[chaveHistorico]) {
    history.replaceState(estadoPainel('limite'), '', location.href);
    history.pushState(estadoPainel('interno'), '', location.href);
  } else if (history.state[chaveHistorico] === 'limite') {
    history.pushState(estadoPainel('interno'), '', location.href);
  }
  window.addEventListener('popstate', (evento) => {
    if (!getToken()) {
      location.replace('/');
      return;
    }

    const secaoAnterior = document.querySelector('.dash-section.active')?.id;
    restaurarSecao('none');

    if (evento.state?.[chaveHistorico] !== 'limite') return;

    if (secaoAnterior && secaoAnterior !== 'section-overview') {
      navigateTo('overview', 'replace');
      history.pushState(estadoPainel('interno'), '', location.href);
      return;
    }

    navigateTo('overview', 'replace');

    history.pushState(estadoPainel('interno'), '', location.href);

    if (document.getElementById('ei2-leave-dialog')) return;
    const focoAnterior = document.activeElement;
    const dialog = document.createElement('dialog');
    dialog.id = 'ei2-leave-dialog';
    dialog.className = 'ei2-logout-dialog';
    dialog.setAttribute('aria-labelledby', 'ei2-leave-title');
    dialog.setAttribute('aria-describedby', 'ei2-leave-description');
    dialog.innerHTML = `
      <form method="dialog">
        <div class="ei2-logout-icon" aria-hidden="true"><i class="bi bi-box-arrow-left"></i></div>
        <h2 id="ei2-leave-title">Deseja sair do painel?</h2>
        <p id="ei2-leave-description">Sua sessão será encerrada e você precisará entrar novamente para acessar sua conta.</p>
        <div class="ei2-logout-actions">
          <button type="submit" value="cancel" autofocus>Permanecer</button>
          <button type="submit" value="logout">Sair do painel</button>
        </div>
      </form>`;
    document.body.appendChild(dialog);
    dialog.addEventListener('close', async () => {
      const sair = dialog.returnValue === 'logout';
      dialog.remove();

      if (sair) {
        await encerrarSessaoSegura();
      } else {
        focoAnterior?.focus();
      }
    }, { once: true });
    dialog.showModal();
  });

  initThemeControl();
  initLogout();
  initFilters();
  initMobileModal();

  // Exibir a secao solicitada antes das consultas de dados do painel.
  // O historico continua sendo inicializado no ponto original.
  const secaoInicialURL = new URLSearchParams(location.search).get('secao') || 'overview';
  const secaoInicialElemento = document.getElementById(`section-${secaoInicialURL}`);
  navigateTo(secaoInicialElemento?.classList.contains('dash-section') ? secaoInicialURL : 'overview', 'none');

  if (dashPanel === 'candidato') {
    initCandidaturaModal();
    await loadCandidatoDashboard();

  } else if (dashPanel === 'empresa') {
    initFormNovaVaga();
    initCandidatoModal();
    initEdicaoPerfilEmpresa();
    await loadEmpresaDashboard();
  }


  initNumberFlowStats();
  initDashboardDragAndDrop();
  initEditDashboardsPanel();
}

document.addEventListener(
  'DOMContentLoaded',
  init
);

// ============================================================
// PERFIL EDITÁVEL DO CANDIDATO
// GET e PATCH /dashboard/api/candidato/perfil
// ============================================================

let perfilCandidatoAtual = null;
let salvandoPerfilCandidato = false;

function campoPerfil(id) {
  return document.getElementById(id);
}

function feedbackPerfil(mensagem, erro = false) {
  const feedback = campoPerfil('perfil-feedback');

  if (!feedback) return;

  feedback.setAttribute(
    'role',
    erro ? 'alert' : 'status'
  );

  feedback.setAttribute(
    'aria-live',
    erro ? 'assertive' : 'polite'
  );

  feedback.setAttribute('aria-atomic', 'true');

  feedback.textContent = mensagem
    ? `${erro ? 'Erro: ' : ''}${mensagem}`
    : '';

  feedback.style.color = erro
    ? '#ef6464'
    : '#20b479';
}

// Preenche o formulário com os dados do banco.
function preencherFormularioPerfil(perfil) {
  const campos = {
    'edit-nome': perfil.nome_completo,
    'edit-telefone': perfil.telefone,
    'edit-cidade': perfil.cidade,
    'edit-uf': perfil.uf,
    'edit-nivel': perfil.nivel_carreira,
    'edit-linkedin': perfil.linkedin_url,
    'edit-github': perfil.github_url,
    'edit-biografia': perfil.biografia
  };

  Object.entries(campos).forEach(([id, valor]) => {
    const elemento = campoPerfil(id);

    if (elemento) {
      elemento.value = valor ?? '';
    }
  });
}

// Atualiza a visualização do perfil.

// EI2-PROFILE-COMPLETION
function ei2AtualizarProgressoPerfil(perfil) {
  const circulo = document.getElementById(
    'ei2-home-profile-progress'
  );

  if (!circulo || !perfil) return;

  const campos = [
    'nome_completo',
    'telefone',
    'cidade',
    'uf',
    'nivel_carreira',
    'linkedin_url',
    'github_url',
    'biografia'
  ];

  const preenchidos = campos.filter(campo =>
    String(perfil[campo] ?? '').trim().length > 0
  ).length;

  const progresso = Math.round(
    preenchidos / campos.length * 100
  );

  circulo.style.setProperty(
    '--profile-progress', progresso + '%'
  );

  circulo.textContent = progresso + '%';

  circulo.setAttribute('role', 'progressbar');
  circulo.setAttribute('aria-label', 'Preenchimento do perfil');
  circulo.setAttribute('aria-valuemin', '0');
  circulo.setAttribute('aria-valuemax', '100');
  circulo.setAttribute('aria-valuenow', String(progresso));

  const titulo = document.getElementById(
    'ei2-home-profile-status'
  );

  if (titulo) {
    titulo.textContent = progresso === 100
      ? 'Perfil completo'
      : 'Perfil preenchido';
  }
}

function exibirDadosPerfil(perfil) {
  ei2AtualizarProgressoPerfil(perfil);

  // EI2 - Biografia real do candidato
  const bio = document.getElementById('ei2-profile-bio');

  if (bio) {
    bio.textContent = String(perfil.biografia || '').trim()
      || 'Adicione uma biografia ao seu perfil profissional.';
  }

  setText(
    'perfil-nome',
    perfil.nome_completo || 'Nome não informado'
  );

  const nivel = perfil.nivel_carreira || 'Não informado';

  setText('perfil-nivel-tag', nivel);
  setText('header-nivel', nivel);

  const links = campoPerfil('perfil-links');

  if (links) {
    links.replaceChildren();

    const adicionarLink = (url, nome, icone) => {
      if (!url) return;

      let destino;

      try {
        destino = new URL(url);
      } catch {
        return;
      }

      if (!['http:', 'https:'].includes(destino.protocol)) {
        return;
      }

      const link = document.createElement('a');
      link.className = 'perfil-link-btn';
      link.href = destino.href;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';

      const simbolo = document.createElement('i');
      simbolo.className = `bi ${icone}`;

      link.appendChild(simbolo);
      link.appendChild(document.createTextNode(` ${nome}`));

      links.appendChild(link);
    };

    adicionarLink(
      perfil.linkedin_url,
      'LinkedIn',
      'bi-linkedin'
    );

    adicionarLink(
      perfil.github_url,
      'GitHub',
      'bi-github'
    );
  }
}

// Consulta o perfil autenticado no banco.
async function carregarPerfilCandidato() {
  const perfil = await apiFetch(API.perfil_cand);

  if (!perfil || !perfil.id_candidato) {
    throw new Error('Não foi possível carregar o perfil.');
  }

  perfilCandidatoAtual = perfil;

  exibirDadosPerfil(perfil);

  return perfil;
}

// Abre o formulário de edição.
async function abrirEdicaoPerfil() {
  const botao = campoPerfil('btn-editar-perfil');
  const formulario = campoPerfil('form-editar-perfil');

  if (!botao || !formulario) return;

  botao.disabled = true;
  feedbackPerfil('Carregando informações...');

  try {
    const perfil = await carregarPerfilCandidato();

    preencherFormularioPerfil(perfil);

    formulario.hidden = false;
    botao.hidden = true;

    feedbackPerfil('');
  } catch (erro) {
    feedbackPerfil(
      erro.message || 'Erro ao carregar o perfil.',
      true
    );
  } finally {
    botao.disabled = false;
  }
}

// Fecha o formulário sem salvar.
function cancelarEdicaoPerfil() {
  const formulario = campoPerfil('form-editar-perfil');
  const botao = campoPerfil('btn-editar-perfil');

  if (salvandoPerfilCandidato) return;

  if (formulario) formulario.hidden = true;
  if (botao) botao.hidden = false;

  feedbackPerfil('');
}

// Monta os dados para a API PATCH.
function coletarDadosPerfil() {
  const valor = (id) =>
    campoPerfil(id)?.value.trim() ?? '';

  const validadores = [
    ['edit-cidade', () => marcoValidarMunicipioCampo('edit-cidade')],
    ['edit-telefone', marcoValidarTelefone],
    ['edit-github', v => marcoValidarLink(v, 'github')],
    ['edit-linkedin', v => marcoValidarLink(v, 'linkedin')]
  ];

  for (const [id, validar] of validadores) {
    const erro = validar(valor(id));

    if (erro) {
      throw new Error(erro);
    }
  }

  const nome = marcoNormalizarEspacos(valor('edit-nome'));
  const nivel = valor('edit-nivel');

  if (nome.length < 3) {
    throw new Error(
      'Informe um nome com pelo menos 3 caracteres.'
    );
  }

  const uf = valor('edit-uf').toUpperCase();

  if (uf && !/^[A-Z]{2}$/.test(uf)) {
    throw new Error('Informe uma UF válida.');
  }

  const dados = {
    nome_completo: nome,
    telefone: valor('edit-telefone') || null,
    cidade: marcoNormalizarEspacos(valor('edit-cidade')) || null,
    uf: uf || null,
    nivel_carreira: nivel || null,
    linkedin_url: valor('edit-linkedin') || null,
    github_url: valor('edit-github') || null,
    biografia: valor('edit-biografia') || null
  };

  // Envia apenas os campos que mudaram.
  if (perfilCandidatoAtual) {
    Object.keys(dados).forEach((campo) => {
      const anterior = perfilCandidatoAtual[campo] ?? null;
      const novo = dados[campo];

      if (anterior === novo) {
        delete dados[campo];
      }
    });
  }

  return dados;
}

// Envia as alterações para o MySQL.
async function salvarEdicaoPerfil(evento) {
  evento.preventDefault();

  if (salvandoPerfilCandidato) return;

  const formulario = campoPerfil('form-editar-perfil');
  const botaoSalvar = campoPerfil('btn-salvar-perfil');

  if (!formulario?.reportValidity()) return;

  let dados;

  try {
    dados = coletarDadosPerfil();
  } catch (erro) {
    feedbackPerfil(erro.message, true);
    return;
  }

  if (Object.keys(dados).length === 0) {
    feedbackPerfil('Nenhuma alteração foi realizada.');
    return;
  }

  salvandoPerfilCandidato = true;

  if (botaoSalvar) {
    botaoSalvar.disabled = true;
    botaoSalvar.textContent = 'Salvando...';
  }

  feedbackPerfil('Salvando alterações...');

  try {
    await apiFetch(
      API.perfil_cand,
      dados,
      'PATCH'
    );

    // Busca os valores realmente salvos no banco.
    await carregarPerfilCandidato();

    // Recarrega indicadores e informações do dashboard.
    await loadCandidatoStats();

    // Garante os dados atuais do perfil após os indicadores.
    exibirDadosPerfil(perfilCandidatoAtual);

    feedbackPerfil('');

    showToast('Perfil atualizado com sucesso!');
  } catch (erro) {
    feedbackPerfil(
      erro.message || 'Erro ao salvar o perfil.',
      true
    );
  } finally {
    salvandoPerfilCandidato = false;

    if (botaoSalvar) {
      botaoSalvar.disabled = false;
      botaoSalvar.textContent = 'Salvar alterações';
    }
  }
}

// Registra os eventos do formulário.
function iniciarEdicaoPerfilCandidato() {
  if (document.body.dataset.panel !== 'candidato') {
    return;
  }

  const botaoEditar = campoPerfil('btn-editar-perfil');
  const botaoCancelar = campoPerfil('btn-cancelar-perfil');
  const formulario = campoPerfil('form-editar-perfil');

  if (!botaoEditar || !botaoCancelar || !formulario) {
    return;
  }

  botaoEditar.addEventListener(
    'click',
    abrirEdicaoPerfil
  );

  botaoCancelar.addEventListener(
    'click',
    cancelarEdicaoPerfil
  );

  formulario.addEventListener(
    'submit',
    salvarEdicaoPerfil
  );
}

if (document.readyState === 'loading') {
  document.addEventListener(
    'DOMContentLoaded',
    iniciarEdicaoPerfilCandidato
  );
} else {
  iniciarEdicaoPerfilCandidato();
}

// EI2 - DETALHES DA VAGA
function ei2AbrirDetalhesVaga(vaga, origem) {
  if (document.getElementById('ei2-job-dialog')) return;

  const dialog = document.createElement('dialog');
  dialog.id = 'ei2-job-dialog';
  dialog.className = 'ei2-job-dialog';
  dialog.setAttribute('aria-labelledby', 'ei2-job-title');

  const habilidades = (vaga.tags || '')
    .split(',')
    .map(tag => tag.trim())
    .filter(Boolean);


  const nivel = ({
    estagiario: 'Estagiário',
    estagio: 'Estágio',
    junior: 'Júnior',
    pleno: 'Pleno'
  })[vaga.nivel] || vaga.nivel || 'Não informado';

  const local = [vaga.cidade, vaga.estado]
    .filter(Boolean).join(', ') || 'Não informado';

  dialog.innerHTML = `
    <div class="ei2-detail-header">
      <strong>DETALHES DA VAGA</strong>
      <button type="button" data-fechar aria-label="Fechar">
        <i class="bi bi-x-lg"></i>
      </button>
    </div>

    <div class="ei2-detail-body">
      <div class="ei2-detail-company">
        <div class="ei2-detail-icon">
          <i class="bi bi-building"></i>
        </div>
        <div>
          <h2 id="ei2-job-title">${escHtml(vaga.titulo)}</h2>
          <p>${escHtml(vaga.empresa)}</p>
        </div>
      </div>

      <div class="ei2-detail-meta">
        ${modalidadePill(vaga.modalidade)}
        <span>${escHtml(nivel)}</span>
        <span>${escHtml(local)}</span>
        <span>${escHtml(formatarMoeda(vaga.salario_min))}</span>
      </div>


      <div class="ei2-detail-match">
        <div class="ei2-detail-match-title">
          <strong>Compatibilidade estimada</strong>
          <strong>${scoreTexto(vaga.match)}</strong>
        </div>

        ${scoreValido(vaga.match) ? `
          <div class="ei2-detail-track">
            <div style="width:${obterScore(vaga.match)}%"></div>
          </div>
        ` : ''}

        <p class="ei-layout-match-explanation">
          Estimativa baseada nas habilidades cadastradas.
          O Match definitivo pode ser calculado ap&oacute;s a candidatura.
        </p>
      </div>

      <h3>Sobre a oportunidade</h3>
      <p class="ei2-detail-description">
        ${escHtml(vaga.descricao || 'Descrição não informada.')}
      </p>

      ${habilidades.length ? `
        <h3>Habilidades</h3>
        <div class="ei2-detail-tags">
          ${habilidades.map(tag => `
            <span>${escHtml(tag)}</span>
          `).join('')}
        </div>
      ` : ''}


    </div>

    <div class="ei2-detail-footer">
      <button type="button" data-fechar
              class="ei2-job-details-btn">
        Fechar
      </button>

      ${vaga.ja_candidatou
        ? '<span class="ei2-detail-status">Já se candidatou</span>'
        : CANDIDATURAS_HABILITADAS
          ? '<button type="button" class="btn btn-primary" data-aplicar>Candidatar-se</button>'
          : ''}
    </div>
  `;

  document.body.appendChild(dialog);

  dialog.querySelectorAll('[data-fechar]').forEach(btn => {
    btn.addEventListener('click', () => dialog.close());
  });

  dialog.querySelector('[data-aplicar]')?.addEventListener('click', () => {
    dialog.close();
    abrirModalCandidatura(vaga.id, vaga.titulo, vaga.empresa);
  });

  dialog.addEventListener('close', () => {
    dialog.remove();
    if (!document.getElementById('modal-candidatura') ||
        document.getElementById('modal-candidatura').hidden) {
      origem?.focus();
    }
  });

  dialog.showModal();
}


// EI2-FINAL-INTERVIEW-COUNT
async function ei2AtualizarEntrevistas() {
    const elemento = document.getElementById(
        'ei2-final-interviews'
    );

    if (!elemento) return;

    try {
        const params = new URLSearchParams({
            pagina: '1',
            limite: '1',
            situacao: 'entrevista',
            com_metadados: 'true'
        });

        const dados = await apiFetch(
            `${API.candidaturas}?${params}`
        );

        if (Number.isInteger(dados?.total)) {
            elemento.textContent = dados.total;
        } else {
            elemento.textContent = '\u2014';
        }
    } catch {
        elemento.textContent = '\u2014';
    }
}


// MARCO - Validacoes finais: BUG-021, 022, 023, 024 e 026.
function marcoNormalizarEspacos(valor) {
  return valor.trim().replace(/\s+/g, ' ');
}

// BUG-021: catalogo oficial de municipios.
let marcoCatalogoIBGE = null;

function marcoChaveMunicipio(valor) {
  return marcoNormalizarEspacos(valor)
    .toLowerCase()
    .replace(/\u2019/g, "'")
    .normalize('NFD')
    .replace(/\p{M}/gu, '');
}

async function marcoCarregarMunicipios() {
  try {
    const resposta = await fetch(
      '/static/data/municipios_ibge.json'
    );

    if (!resposta.ok) {
      throw new Error('Catalogo indisponivel');
    }

    marcoCatalogoIBGE = await resposta.json();

    marcoPrepararSugestoes();
  } catch (erro) {
    console.error('Erro ao carregar municipios:', erro);
  }
}

const marcoCamposMunicipios = {
  'edit-cidade': 'edit-uf',
  'emp-cidade': 'emp-uf',
  'vaga-cidade': 'vaga-estado'
};

function marcoValidarMunicipioCampo(id) {
  const campo = document.getElementById(id);

  if (!campo || !campo.value.trim()) return '';

  const erroFormato = marcoValidarCidade(campo.value);

  if (erroFormato) return erroFormato;

  if (!marcoCatalogoIBGE) {
    return 'Catalogo de municipios indisponivel. Tente novamente.';
  }

  const uf = document
    .getElementById(marcoCamposMunicipios[id])
    ?.value.trim().toUpperCase() || '';

  if (uf && !marcoCatalogoIBGE[uf]) {
    return 'Informe uma UF brasileira valida.';
  }

  const municipios = uf
    ? marcoCatalogoIBGE[uf]
    : Object.values(marcoCatalogoIBGE).flat();

  const chave = marcoChaveMunicipio(campo.value);

  const encontrado = municipios.find(
    cidade => marcoChaveMunicipio(cidade) === chave
  );

  if (!encontrado) {
    return uf
      ? 'Municipio nao encontrado na UF informada.'
      : 'Municipio nao encontrado no catalogo do IBGE.';
  }

  campo.value = encontrado;

  return '';
}

function marcoPrepararSugestoes() {
  Object.entries(marcoCamposMunicipios).forEach(
    ([idCidade, idUf]) => {
      const cidade = document.getElementById(idCidade);
      const uf = document.getElementById(idUf);

      if (!cidade || cidade.dataset.ibgePreparado) return;

      cidade.dataset.ibgePreparado = 'true';
      cidade.removeAttribute('list');
      cidade.setAttribute('autocomplete', 'off');
      cidade.setAttribute('role', 'combobox');
      cidade.setAttribute('aria-autocomplete', 'list');
      cidade.setAttribute('aria-expanded', 'false');

      const wrapper = document.createElement('div');
      wrapper.className = 'marco-ibge-wrapper';

      cidade.before(wrapper);
      wrapper.append(cidade);

      const lista = document.createElement('div');

      lista.id = `ibge-${idCidade}`;
      lista.className = 'marco-ibge-lista';
      lista.setAttribute('role', 'listbox');
      lista.setAttribute('aria-label', 'Sugestoes de municipios');
      lista.hidden = true;

      cidade.setAttribute('aria-controls', lista.id);

      wrapper.append(lista);

      let sugestoes = [];
      let ativo = -1;

      function fechar() {
        lista.hidden = true;
        ativo = -1;

        cidade.setAttribute('aria-expanded', 'false');
        cidade.removeAttribute('aria-activedescendant');
      }

      function selecionar(nome) {
        cidade.value = nome;
        cidade.setCustomValidity('');
        cidade.removeAttribute('aria-invalid');

        cidade.dispatchEvent(
          new Event('change', { bubbles: true })
        );

        fechar();
        cidade.focus();
        fechar();
      }

      function atualizarAtivo() {
        [...lista.children].forEach((item, i) => {
          item.classList.toggle('ativo', i === ativo);
          item.setAttribute(
            'aria-selected', String(i === ativo)
          );
        });

        if (ativo >= 0 && lista.children[ativo]) {
          cidade.setAttribute(
            'aria-activedescendant',
            lista.children[ativo].id
          );

          lista.children[ativo].scrollIntoView({
            block: 'nearest'
          });
        }
      }

      function atualizarSugestoes() {
        const estado = uf?.value.trim().toUpperCase() || '';

        const municipios = estado
          ? (marcoCatalogoIBGE[estado] || [])
          : Object.values(marcoCatalogoIBGE).flat();

        const busca = marcoChaveMunicipio(cidade.value);

        sugestoes = [...new Set(municipios)]
          .filter(nome =>
            marcoChaveMunicipio(nome).includes(busca)
          )
          .sort((a, b) => {
            const prioridadeA = Number(
              marcoChaveMunicipio(a).startsWith(busca)
            );

            const prioridadeB = Number(
              marcoChaveMunicipio(b).startsWith(busca)
            );

            return prioridadeB - prioridadeA ||
              a.localeCompare(b, 'pt-BR');
          })
          .slice(0, 50);

        lista.replaceChildren();
        ativo = -1;
        cidade.removeAttribute('aria-activedescendant');

        sugestoes.forEach((nome, i) => {
          const opcao = document.createElement('div');

          opcao.id = `${lista.id}-opcao-${i}`;
          opcao.className = 'marco-ibge-opcao';
          opcao.setAttribute('role', 'option');
          opcao.setAttribute('aria-selected', 'false');
          opcao.textContent = nome;

          opcao.addEventListener('pointerdown', evento => {
            evento.preventDefault();
          });

          opcao.addEventListener('click', () => {
            selecionar(nome);
          });

          lista.append(opcao);
        });

        lista.hidden = sugestoes.length === 0;

        cidade.setAttribute(
          'aria-expanded',
          String(!lista.hidden)
        );
      }

      cidade.addEventListener('input', atualizarSugestoes);
      cidade.addEventListener('focus', atualizarSugestoes);

      cidade.addEventListener('keydown', evento => {
        if (evento.key === 'Escape') {
          fechar();
          return;
        }

        if (evento.key === 'Tab') {
          fechar();
          return;
        }

        if (['ArrowDown', 'ArrowUp'].includes(evento.key)) {
          evento.preventDefault();

          if (lista.hidden) atualizarSugestoes();
          if (!sugestoes.length) return;

          if (evento.key === 'ArrowDown') {
            ativo = Math.min(ativo + 1, sugestoes.length - 1);
          } else {
            ativo = ativo < 0
              ? sugestoes.length - 1
              : Math.max(ativo - 1, 0);
          }

          atualizarAtivo();
        }

        if (
          evento.key === 'Enter' &&
          !lista.hidden &&
          ativo >= 0
        ) {
          evento.preventDefault();
          selecionar(sugestoes[ativo]);
        }
      });

      uf?.addEventListener('input', () => {
        cidade.setCustomValidity('');
        cidade.removeAttribute('aria-invalid');
        fechar();
      });

      cidade.addEventListener('blur', fechar);

      document.addEventListener('pointerdown', evento => {
        if (!wrapper.contains(evento.target)) fechar();
      });
    }
  );
}

function marcoValidarCidade(valor) {
  const cidade = marcoNormalizarEspacos(valor).normalize('NFC');

  if (!cidade) return '';

  if ([...cidade].length > 100) {
    return 'A cidade deve ter no maximo 100 caracteres.';
  }

  if (!/^\p{L}+(?:[ '\u2019-]\p{L}+)*$/u.test(cidade)) {
    return 'Informe uma cidade sem numeros ou caracteres invalidos.';
  }

  return '';
}

function marcoValidarTelefone(valor) {
  if (!valor.trim()) return '';

  if (!/^\+?[0-9() .-]+$/.test(valor.trim())) {
    return 'O telefone nao pode conter letras.';
  }

  const digitos = valor.replace(/[^0-9]/g, '');

  if (digitos.length < 8 || digitos.length > 15) {
    return 'Informe um telefone com 8 a 15 digitos.';
  }

  return '';
}

function marcoValidarLink(valor, plataforma) {
  valor = valor.trim();

  if (!valor) return '';

  try {
    if (/[\s\\\x00-\x1f]/.test(valor)) {
      throw new Error('URL invalida');
    }

    const url = new URL(valor);

    const dominios = {
      github: ['github.com', 'www.github.com'],
      linkedin: ['linkedin.com', 'www.linkedin.com']
    };

    if (
      !['http:', 'https:'].includes(url.protocol) ||
      !dominios[plataforma].includes(url.hostname) ||
      url.username || url.password || url.port ||
      !url.pathname.replace(/\//g, '')
    ) {
      throw new Error('URL invalida');
    }

    return '';
  } catch {
    const nome = plataforma === 'github' ? 'GitHub' : 'LinkedIn';
    return `Informe um link valido do ${nome}.`;
  }
}

function marcoValidarCampo(id, validador) {
  const campo = document.getElementById(id);

  if (!campo) return true;

  const erro = validador(campo.value);

  campo.setCustomValidity(erro);

  if (erro) {
    campo.setAttribute('aria-invalid', 'true');
    campo.reportValidity();
    return false;
  }

  campo.removeAttribute('aria-invalid');
  return true;
}

function marcoIniciarValidacoes() {
  marcoCarregarMunicipios();
  const cidades = ['edit-cidade', 'emp-cidade', 'vaga-cidade'];

  cidades.forEach(id => {
    const campo = document.getElementById(id);
    if (!campo) return;

    campo.maxLength = 100;

    campo.addEventListener('input', () => {
      campo.setCustomValidity('');
      campo.removeAttribute('aria-invalid');
    });

    campo.addEventListener('blur', () => {
      campo.value = marcoNormalizarEspacos(campo.value);
      marcoValidarCampo(id, () => marcoValidarMunicipioCampo(id));
    });
  });

  const telefone = document.getElementById('edit-telefone');

  if (telefone) {
    telefone.maxLength = 20;
    telefone.setAttribute('inputmode', 'tel');

    telefone.addEventListener('input', () => {
      telefone.value = telefone.value
        .replace(/[^0-9+() .-]/g, '')
        .replace(/(?!^)\+/g, '');

      telefone.setCustomValidity('');
      telefone.removeAttribute('aria-invalid');
    });

    telefone.addEventListener('blur', () => {
      marcoValidarCampo('edit-telefone', marcoValidarTelefone);
    });
  }

  [
    ['edit-github', 'github'],
    ['edit-linkedin', 'linkedin']
  ].forEach(([id, plataforma]) => {
    const campo = document.getElementById(id);
    if (!campo) return;

    campo.addEventListener('input', () => {
      campo.setCustomValidity('');
      campo.removeAttribute('aria-invalid');
    });

    campo.addEventListener('blur', () => {
      marcoValidarCampo(
        id,
        valor => marcoValidarLink(valor, plataforma)
      );
    });
  });

  ['edit-nome', 'emp-nome'].forEach(id => {
    const campo = document.getElementById(id);

    campo?.addEventListener('blur', () => {
      campo.value = marcoNormalizarEspacos(campo.value);
    });
  });
}

if (document.readyState === 'loading') {
  document.addEventListener(
    'DOMContentLoaded',
    marcoIniciarValidacoes
  );
} else {
  marcoIniciarValidacoes();
}



async function carregarHistoricoSeletivo(painel) {

  if (!painel.open || painel.dataset.carregando === 'true') {
    return;
  }

  const id = Number(painel.dataset.historicoCandidatura);
  const destino = painel.querySelector('[data-etapas-processo]');

  if (!destino || !Number.isSafeInteger(id) || id <= 0) {
    return;
  }

  painel.dataset.carregando = 'true';

  destino.textContent = 'Carregando etapas...';

  try {

    const dados = await apiFetch(
      `/dashboard/api/candidato/candidaturas/${id}/historico`
    );

    destino.replaceChildren();

    const atual = document.createElement('p');

    atual.textContent = 'Etapa atual: ' + dados.status_atual;
    atual.style.fontWeight = '700';

    destino.append(atual);

    const lista = document.createElement('ol');

    lista.style.paddingLeft = '22px';

    for (const etapa of dados.etapas || []) {

      const item = document.createElement('li');

      item.style.padding = '6px 0';

      item.textContent = etapa.status +
        (etapa.data ? ' - ' + formatDate(etapa.data) : '');

      lista.append(item);
    }

    destino.append(lista);

    const aviso = document.createElement('small');

    aviso.textContent =
      'Exibindo somente etapas registradas no sistema.';

    destino.append(aviso);

  } catch (erro) {

    destino.textContent =
      'Historico indisponivel. Feche e abra para tentar novamente.';

  } finally {

    painel.dataset.carregando = 'false';
  }
}

document.addEventListener('toggle', evento => {

  const painel = evento.target;

  if (painel.matches?.('[data-historico-candidatura]')) {
    carregarHistoricoSeletivo(painel);
  }

}, true);


// EI2-MATCH-CANDIDATO-HOTFIX

(() => {

    const processando = new Set();

    document.addEventListener('click', async evento => {

        const botao = evento.target.closest(
            '[data-match-candidato]'
        );

        if (!botao || botao.disabled) return;

        const id = Number(botao.dataset.matchCandidato);

        if (!Number.isSafeInteger(id) || id <= 0) return;

        if (processando.has(id)) return;

        processando.add(id);

        const textoOriginal = botao.textContent;

        botao.disabled = true;
        botao.textContent = 'Calculando Match...';

        try {

            const dados = await apiFetch(
                '/dashboard/api/candidato/ia/match/' + id,
                {},
                'POST'
            );

            showToast(
                'Match calculado: ' + dados.match_score + '%',
                'success'
            );

            await loadCandidaturas(
                candState.pagina,
                candState.filtro
            );

            await loadCandidatoStats();

        } catch (erro) {

            showToast(
                erro.message || 'Match indisponivel.',
                'error'
            );

        } finally {

            processando.delete(id);
            botao.disabled = false;
            botao.textContent = textoOriginal;

        }

    });

})();
