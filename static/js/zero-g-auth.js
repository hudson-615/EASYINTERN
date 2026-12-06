/**
 * zero-g-auth.js — EasyIntern
 * Autenticação, validações e autocomplete de formações.
 */
(function ZeroGAuth() {
  'use strict';

  const API = {
    login: '/api/auth/login',
    registerCandidato: '/api/auth/register/candidato',
    registerEmpresa: '/api/auth/register/empresa',
    me: '/api/auth/me',
    dataAreas: '/api/data/areas-de-interesse',
    dataEixos: '/api/data/eixos',
    dataDestaques: '/api/data/destaques',
  };

  const TOKEN_KEY = 'easyintern_token';
  const TOKEN_KEY_LEGACY = 'ag_token';
  const USER_KEY = 'easyintern_user';

  const store = {
    setToken(token) {
      localStorage.setItem(TOKEN_KEY, token);
      localStorage.setItem(TOKEN_KEY_LEGACY, token);
    },
    getToken() {
      return (
        localStorage.getItem(TOKEN_KEY) ||
        localStorage.getItem(TOKEN_KEY_LEGACY)
      );
    },
    clearToken() {
      localStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem(TOKEN_KEY_LEGACY);
      localStorage.removeItem(USER_KEY);
      localStorage.removeItem('ag_user');
    },
    setUser(user) {
      localStorage.setItem(USER_KEY, JSON.stringify(user));
    },
    getUser() {
      try {
        const user =
          localStorage.getItem(USER_KEY) ||
          localStorage.getItem('ag_user');
        return user ? JSON.parse(user) : null;
      } catch {
        return null;
      }
    },
  };

  // Comunicação com FastAPI
  async function apiFetch(url, body = null, method = 'POST') {
    const headers = { Accept: 'application/json' };

    if (body !== null && body !== undefined) {
      headers['Content-Type'] = 'application/json';
    }

    const token = store.getToken();
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    let response;

    try {
      response = await fetch(url, {
        method,
        headers,
        body:
          body !== null && body !== undefined
            ? JSON.stringify(body)
            : undefined,
      });
    } catch {
      throw new Error(
        'Não foi possível conectar ao servidor. Verifique se o backend está funcionando.'
      );
    }

    const contentType = response.headers.get('content-type') || '';
    let data = {};

    if (contentType.includes('application/json')) {
      try {
        data = await response.json();
      } catch {
        throw new Error('O servidor retornou uma resposta inválida.');
      }
    } else {
      const responseText = await response.text();
      if (responseText) {
        data = { detail: responseText };
      }
    }

    if (!response.ok) {
      const detail = data?.detail || data?.message;
      let message = `Erro ${response.status} ao comunicar com o servidor.`;

      if (typeof detail === 'string') {
        message = detail;
      } else if (Array.isArray(detail)) {
        message = detail
          .map(item => item.msg || 'Dados inválidos.')
          .join(' · ');
      }

      throw new Error(message);
    }

    return data;
  }

  // Painéis
  const panels = {
    login: document.getElementById('panel-login'),
    candidato: document.getElementById('panel-candidato'),
    empresa: document.getElementById('panel-empresa'),
  };

  const tabs = {
    login: document.getElementById('tab-login'),
    candidato: document.getElementById('tab-candidato'),
    empresa: document.getElementById('tab-empresa'),
  };


  // EI2-DIRECT-REGISTER
  const cadastroInicial = new URLSearchParams(
    window.location.search
  ).get('cadastro');

  let activePanel = ['candidato', 'empresa'].includes(cadastroInicial)
    ? cadastroInicial
    : 'login';

  Object.entries(panels).forEach(([name, panel]) => {
    if (!panel) return;

    panel.hidden = name !== activePanel;
    panel.classList.toggle('active', name === activePanel);
  });

  Object.entries(tabs).forEach(([name, tab]) => {
    if (!tab) return;

    const ativo = name === activePanel;
    tab.classList.toggle('active', ativo);
    tab.setAttribute('aria-selected', String(ativo));
  });

  document.documentElement.removeAttribute('data-auth-initial');


  // BUG-007: limpar a senha ao sair ou retornar ao login.
  function limparSenhaLogin() {
    const input = document.getElementById('login-password');
    if (!input) return;

    input.value = '';
    input.type = 'password';

    setFieldState(input, null);

    const botao = document.querySelector(
      '[data-target="login-password"]'
    );

    const icone = botao?.querySelector('.bi');

    if (icone) {
      icone.className = 'bi bi-eye';
    }
  }

  window.addEventListener('pageshow', evento => {
    const navegacao =
      performance.getEntriesByType('navigation')[0];

    if (
      evento.persisted ||
      navegacao?.type === 'back_forward'
    ) {
      limparSenhaLogin();
    }
  });


  function switchPanel(name) {
    if (!panels[name] || name === activePanel) return;

    if (activePanel === 'login' || name === 'login') {
      limparSenhaLogin();
    }

    activePanel = name;

    Object.entries(panels).forEach(([key, panel]) => {
      if (!panel) return;

      const ativo = key === name;

      panel.hidden = !ativo;
      panel.classList.toggle('active', ativo);
      panel.style.opacity = '';
      panel.style.transform = '';
      panel.style.transition = '';
    });

    Object.entries(tabs).forEach(([key, tab]) => {
      if (!tab) return;

      const ativo = key === name;

      tab.classList.toggle('active', ativo);
      tab.setAttribute('aria-selected', String(ativo));
    });

    requestAnimationFrame(() => {
      if (activePanel !== name) return;

      panels[name]?.querySelector(
        'input:not([type="hidden"])'
      )?.focus({preventScroll: true});
    });
  }

  Object.entries(tabs).forEach(([name, tab]) => {
    tab?.addEventListener('click', () => switchPanel(name));
  });

  document.addEventListener('click', e => {
    const btn = e.target.closest('[data-goto]');
    if (btn) switchPanel(btn.dataset.goto);
  });

  document.addEventListener('ag:navigate', e => {
    const panel = e.detail?.panel;
    if (panels[panel]) switchPanel(panel);
  });

  // Validadores
  const validators = {
    email(val) {
      const clean = (val || '').trim();
      return /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(clean);
    },
    notEmpty(val) {
      return (val || '').trim().length > 0;
    },
    cnpj(val) {
      const clean = (val || '')
        .trim()
        .toUpperCase()
        .replace(/[./-]/g, '');

      if (!/^[A-Z0-9]{12}[0-9]{2}$/.test(clean)) {
        return false;
      }

      if (new Set(clean).size === 1) {
        return false;
      }

      function calcular(parte, pesos) {
        const soma = [...parte].reduce(
          (total, caractere, i) =>
            total + (caractere.charCodeAt(0) - 48) * pesos[i],
          0
        );

        const resto = soma % 11;
        return String(resto < 2 ? 0 : 11 - resto);
      }

      const base = clean.slice(0, 12);

      const primeiro = calcular(
        base, [5,4,3,2,9,8,7,6,5,4,3,2]
      );

      const segundo = calcular(
        base + primeiro,
        [6,5,4,3,2,9,8,7,6,5,4,3,2]
      );

      return clean.slice(-2) === primeiro + segundo;
    },
  };

  function setFieldState(input, state, message = '') {
    if (!input) return;

    const group = input.closest('.field-group');
    if (!group) return;

    group.classList.remove('is-valid', 'is-invalid');
    if (state) group.classList.add(state);

    const invalido = state === 'is-invalid';

    input.setAttribute(
      'aria-invalid',
      String(invalido)
    );

    const errEl = group.querySelector('.field-error');

    if (errEl) {
      if (!errEl.id && input.id) {
        errEl.id = `${input.id}-accessible-error`;
      }

      if (errEl.id) {
        const referencias = new Set(
          (input.getAttribute('aria-describedby') || '')
            .split(/\s+/)
            .filter(Boolean)
        );

        referencias.add(errEl.id);

        input.setAttribute(
          'aria-describedby',
          [...referencias].join(' ')
        );
      }

      errEl.setAttribute('role', 'alert');
      errEl.setAttribute('aria-atomic', 'true');

      if (errEl.textContent !== message) {
        errEl.textContent = message;
      }
    }
  }

  function showFieldError(input, errorElement, message) {
    if (errorElement) errorElement.textContent = message;

    if (input) {
      setFieldState(input, 'is-invalid', message);
      input.focus();
    }
  }

  // Uma formação só é válida quando foi selecionada do catálogo.
  let selectedAreaItem = null;

  function validateField(input) {
    const val =
      input.type === 'password'
        ? input.value
        : (input.value || '').trim();

    const type = input.type;
    const name = input.name;
    const id = input.id;
    const required = input.required;

    if (!val) {
      if (required) {
        setFieldState(
          input,
          'is-invalid',
          'Este campo é obrigatório.'
        );
        return false;
      }

      setFieldState(input, null);
      return true;
    }

    if (
      id === 'c-area' &&
      (!selectedAreaItem || selectedAreaItem.nome !== val)
    ) {
      setFieldState(
        input,
        'is-invalid',
        'Selecione uma formação da lista de sugestões.'
      );
      return false;
    }

    if (type === 'email' || name === 'email') {

      const dominio = val.split('@').pop().toLowerCase();

      const errosDominio = {
        'gmail.cok': 'gmail.com',
        'gmail.con': 'gmail.com',
        'gmail.comm': 'gmail.com',
        'hotmail.cok': 'hotmail.com',
        'outlook.cok': 'outlook.com'
      };

      if (
        ['c-email', 'e-email'].includes(id) &&
        Object.hasOwn(errosDominio, dominio)
      ) {
        setFieldState(
          input,
          'is-invalid',
          'Confira o dominio. Voce quis dizer ' +
          errosDominio[dominio] + '?'
        );

        return false;
      }

      if (!validators.email(val)) {
        setFieldState(
          input,
          'is-invalid',
          'Digite um e-mail válido (ex: nome@exemplo.com).'
        );
        return false;
      }
    }

    if (id === 'login-password') {
      if (val.length < 1) {
        setFieldState(
          input,
          'is-invalid',
          'Informe sua senha.'
        );
        return false;
      }
    } else if (
      id === 'c-password' ||
      id === 'e-password'
    ) {
      if (val.length < 8) {
        setFieldState(
          input,
          'is-invalid',
          'A senha deve ter no mínimo 8 caracteres.'
        );
        return false;
      }

      if (!/[A-Z]/.test(val)) {
        setFieldState(
          input,
          'is-invalid',
          'Inclua ao menos uma letra maiúscula (ex: A, B).'
        );
        return false;
      }

      if (!/[0-9]/.test(val)) {
        setFieldState(
          input,
          'is-invalid',
          'Inclua ao menos um número (ex: 1, 2, 3).'
        );
        return false;
      }
    }

    if (name === 'cnpj' && !validators.cnpj(val)) {
      setFieldState(
        input,
        'is-invalid',
        'CNPJ inválido. Verifique os caracteres e dígitos verificadores.'
      );
      return false;
    }

    if (name === 'nome_completo' && val.length < 2) {
      setFieldState(
        input,
        'is-invalid',
        'Nome muito curto.'
      );
      return false;
    }

    setFieldState(input, 'is-valid');
    return true;
  }

  document.querySelectorAll('.field-input').forEach(input => {
    input.addEventListener('blur', () => validateField(input));

    input.addEventListener('input', () => {
      const group = input.closest('.field-group');

      if (
        group &&
        (
          group.classList.contains('is-invalid') ||
          group.classList.contains('is-valid')
        )
      ) {
        validateField(input);
      }

      if (
        input.id === 'c-password' ||
        input.id === 'e-password'
      ) {
        updateStrength(input);
      }
    });
  });

  // Mascara e validacao de CNPJ
  const cnpjInput = document.getElementById('e-cnpj');

  if (cnpjInput) {
    cnpjInput.addEventListener('input', () => {
      const v = cnpjInput.value
        .toUpperCase()
        .replace(/[./-]/g, '')
        .slice(0, 14);

      const partes = [
        v.slice(0, 2),
        v.slice(2, 5),
        v.slice(5, 8),
        v.slice(8, 12),
        v.slice(12, 14)
      ];

      cnpjInput.value =
        partes[0] +
        (partes[1] ? '.' + partes[1] : '') +
        (partes[2] ? '.' + partes[2] : '') +
        (partes[3] ? '/' + partes[3] : '') +
        (partes[4] ? '-' + partes[4] : '');

      if (v.length === 14 || v.length === 0) {
        validateField(cnpjInput);
      } else {
        setFieldState(cnpjInput, null);
      }
    });
  }

  // Medidor de força da senha
  const STRENGTH_LABELS = [
    '',
    'Fraca',
    'Razoável',
    'Boa',
    'Forte',
  ];

  const STRENGTH_COLORS = [
    '',
    '#f43f5e',
    '#f59e0b',
    '#06b6d4',
    '#10b981',
  ];

  function calcStrength(password) {

    if (!password) return 0;

    const requisitosValidos =
      password.length >= 8 &&
      /[A-Z]/.test(password) &&
      /[0-9]/.test(password);

    if (!requisitosValidos) return 1;

    let nivel = 2;

    if (
      password.length >= 12 &&
      /[a-z]/.test(password)
    ) nivel = 3;

    if (
      password.length >= 14 &&
      /[a-z]/.test(password) &&
      /[^A-Za-z0-9\s]/.test(password)
    ) nivel = 4;

    return nivel;
  }

  function updateStrength(input) {
    const isCandidate = input.id === 'c-password';

    const wrapperId = isCandidate
      ? 'c-password-strength'
      : 'e-password-strength';

    const fillId = isCandidate
      ? 'c-strength-fill'
      : 'e-strength-fill';

    const labelId = isCandidate
      ? 'c-strength-label'
      : 'e-strength-label';

    const wrapper = document.getElementById(wrapperId);
    const fill = document.getElementById(fillId);
    const label = document.getElementById(labelId);

    if (!wrapper || !fill || !label) return;

    const val = input.value;

    if (!val) {
      wrapper.classList.remove('visible');
      fill.setAttribute('data-level', '0');
      label.textContent = '';
      return;
    }

    const level = calcStrength(val);

    wrapper.classList.add('visible');
    fill.setAttribute('data-level', level);
    fill.style.background = STRENGTH_COLORS[level];

    label.textContent = STRENGTH_LABELS[level];
    label.style.color = STRENGTH_COLORS[level];
  }

  // Mostrar ou ocultar senha
  document.querySelectorAll('.field-eye').forEach(btn => {
    btn.addEventListener('click', () => {
      const input = document.getElementById(
        btn.dataset.target
      );

      if (!input) return;

      const isPassword = input.type === 'password';
      input.type = isPassword ? 'text' : 'password';

      const icon = btn.querySelector('.bi');

      if (icon) {
        icon.className = isPassword
          ? 'bi bi-eye-slash'
          : 'bi bi-eye';
      }
    });
  });

  // Autocomplete de formações
  function initAreaAutocomplete() {
    const input = document.getElementById('c-area');
    const dropdown = document.getElementById('area-suggestions');
    const clearBtn = document.getElementById('btn-clear-area');
    const quickChips = document.querySelectorAll('.area-chip');

    if (!input || !dropdown) return;

    let debounceTimer = null;
    let activeIndex = -1;
    let cachedItems = [];
    let currentTypeFilter = 'todos';
    let searchRequestId = 0;

    const verifiedQuickChips = new Map();
    // V48: cache curto, limitado e apenas do catalogo de formacoes.
    const catalogoV48 = new Map();
    let sessaoCatalogoV48 = store.getToken();
    function consultarCatalogoV48(url) {
      const sessao = store.getToken();
      if (sessao !== sessaoCatalogoV48) {
        catalogoV48.clear();
        sessaoCatalogoV48 = sessao;
      }
      const anterior = catalogoV48.get(url);
      if (anterior && (anterior.pendente || anterior.expira > Date.now()))
        return anterior.promise;
      const entrada = { pendente: true, expira: 0, promise: null };
      entrada.promise = apiFetch(url, null, 'GET').then(items => {
        if (sessao !== store.getToken()) throw new Error('Sessao alterada.');
        if (!Array.isArray(items)) throw new Error('Formato de resposta invalido.');
        entrada.pendente = false;
        entrada.expira = Date.now() + 30000;
        return items;
      }).catch(erro => {
        if (catalogoV48.get(url) === entrada) catalogoV48.delete(url);
        throw erro;
      });
      catalogoV48.set(url, entrada);
      while (catalogoV48.size > 24) catalogoV48.delete(catalogoV48.keys().next().value);
      return entrada.promise;
    }
    window.addEventListener('storage', () => {
      if (sessaoCatalogoV48 !== store.getToken()) {
        catalogoV48.clear();
        sessaoCatalogoV48 = store.getToken();
        searchRequestId++;
      }
    });

    // Confirma os botões rápidos no catálogo antes de exibi-los.
    async function verifyQuickChips() {
      quickChips.forEach(chip => {
        chip.disabled = true;
        chip.hidden = true;
        chip.style.display = 'none';
      });

      await Promise.all(
        Array.from(quickChips, async chip => {
          const nome = (chip.dataset.value || '').trim();
          if (!nome) return;

          try {
            const url =
              `${API.dataAreas}?q=${encodeURIComponent(nome)}&limit=35`;

            const items = await consultarCatalogoV48(url);
            if (!Array.isArray(items)) return;

            const match = items.find(item =>
              item &&
              Number.isInteger(Number(item.id)) &&
              item.nome === nome
            );

            if (!match) return;

            verifiedQuickChips.set(chip, match);
            chip.disabled = false;
            chip.hidden = false;
            chip.style.removeProperty('display');
          } catch (error) {
            console.warn(
              'Não foi possível validar um botão de formação:',
              error.message
            );
          }
        })
      );
    }

    // Busca sugestões e descarta respostas antigas.
    async function fetchSuggestions(query = '') {
      const requestId = ++searchRequestId;

      try {
        dropdown.hidden = false;
        input.setAttribute('aria-expanded', 'true');

        dropdown.innerHTML = `
          <div class="autocomplete-loading">
            <i class="bi bi-arrow-repeat spin"></i>
            <span>Buscando formações disponíveis...</span>
          </div>
        `;

        const typeParam =
          currentTypeFilter !== 'todos'
            ? `&tipo=${encodeURIComponent(currentTypeFilter)}`
            : '';

        const url =
          `${API.dataAreas}?q=${encodeURIComponent(
            query.trim().slice(0, 100)
          )}${typeParam}&limit=35`;

        const data = await consultarCatalogoV48(url);

        if (requestId !== searchRequestId) return;

        if (!Array.isArray(data)) {
          throw new Error('Formato de resposta inválido.');
        }

        cachedItems = data;
        renderSuggestions(cachedItems, query.trim());
      } catch (err) {
        if (requestId !== searchRequestId) return;

        cachedItems = [];

        dropdown.innerHTML = `
          <div class="autocomplete-empty">
            <i class="bi bi-exclamation-circle"></i>
            <span>Não foi possível carregar sugestões no momento.</span>
          </div>
        `;
      }
    }

    function renderSuggestions(items, query) {
      const filterBarHtml = `
        <div class="autocomplete-filter-bar">
          <button
            type="button"
            class="filter-pill ${
              currentTypeFilter === 'todos'
                ? 'is-active'
                : ''
            }"
            data-type="todos">
            ✨ Todos
          </button>

          <button
            type="button"
            class="filter-pill ${
              currentTypeFilter === 'tecnico'
                ? 'is-active'
                : ''
            }"
            data-type="tecnico">
            🎓 Formações Técnicas (ETEC)
          </button>

          <button
            type="button"
            class="filter-pill ${
              currentTypeFilter === 'bacharelado'
                ? 'is-active'
                : ''
            }"
            data-type="bacharelado">
            🏛️ Bacharelados
          </button>
        </div>
      `;

      if (!items || items.length === 0) {
        dropdown.innerHTML = `
          ${filterBarHtml}

          <div class="autocomplete-empty">
            <i class="bi bi-search"></i>
            <span>
              Nenhum curso encontrado para "${escapeHtml(query)}".
            </span>
          </div>
        `;

        bindFilterPills();
        return;
      }

      const groups = {};

      items.forEach(item => {
        const key = item.eixo || 'Outras Áreas';

        if (!groups[key]) {
          groups[key] = [];
        }

        groups[key].push(item);
      });

      let html = filterBarHtml;
      let globalIndex = 0;

      Object.entries(groups).forEach(([eixo, groupItems]) => {
        html += `
          <div class="autocomplete-header">
            <i class="bi bi-bookmark-star"></i>
            ${escapeHtml(eixo)}
          </div>
        `;

        html += `
          <ul
            class="autocomplete-list"
            role="group"
            aria-label="${escapeHtml(eixo)}">
        `;

        groupItems.forEach(item => {
          const isTecnico = item.tipo_code === 'tecnico';
          const isBacharelado =
            item.tipo_code === 'bacharelado';

          let badgeClass = 'badge--superior';
          let badgeIcon = '🎓 Graduação';

          if (isTecnico) {
            badgeClass = 'badge--tecnico';
            badgeIcon = '🎓 Formação Técnica (ETEC)';
          } else if (isBacharelado) {
            badgeClass = 'badge--bacharelado';
            badgeIcon = '🏛️ Bacharelado (MEC)';
          } else if (item.tipo_code === 'tecnologo') {
            badgeClass = 'badge--tecnologo';
            badgeIcon = '⚡ Tecnólogo';
          }

          const highlightedName = highlightMatch(
            item.nome,
            query
          );

          html += `
            <li
              class="autocomplete-item"
              role="option"
              data-index="${globalIndex}"
              data-id="${Number(item.id)}"
              data-value="${escapeHtml(item.nome)}"
              id="ac-opt-${globalIndex}"
            >
              <div class="autocomplete-item-top">
                <span class="autocomplete-item-title">
                  ${highlightedName}
                </span>

                <span class="autocomplete-item-badge ${badgeClass}">
                  ${badgeIcon}
                </span>
              </div>

              <div class="autocomplete-item-sub">
                <i class="bi bi-layers"></i>
                ${escapeHtml(item.area || item.eixo || '')}
              </div>
            </li>
          `;

          globalIndex++;
        });

        html += '</ul>';
      });

      dropdown.innerHTML = html;
      activeIndex = -1;
      input.removeAttribute('aria-activedescendant');

      bindFilterPills();
    }

    function bindFilterPills() {
      dropdown
        .querySelectorAll('.filter-pill')
        .forEach(pill => {
          pill.addEventListener('click', e => {
            e.stopPropagation();

            currentTypeFilter =
              pill.dataset.type || 'todos';

            fetchSuggestions(input.value);
          });
        });
    }

    function highlightMatch(text, query) {
      if (!query) return escapeHtml(text);

      const regex = new RegExp(
        `(${escapeRegex(query)})`,
        'gi'
      );

      return escapeHtml(text).replace(
        regex,
        '<mark class="autocomplete-match">$1</mark>'
      );
    }

    function escapeHtml(str) {
      if (str === null || str === undefined) return '';

      return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
    }

    function escapeRegex(str) {
      return String(str).replace(
        /[.*+?^${}()|[\]\\]/g,
        '\\$&'
      );
    }

    // Somente objetos recebidos e confirmados pela API.
    function selectItem(item) {
      if (
        !item ||
        !Number.isInteger(Number(item.id)) ||
        typeof item.nome !== 'string' ||
        !item.nome.trim()
      ) {
        return;
      }

      selectedAreaItem = {
        id: Number(item.id),
        nome: item.nome,
      };

      input.value = item.nome;

      closeDropdown();
      updateClearBtn();
      setFieldState(input, 'is-valid');

      quickChips.forEach(chip => {
        chip.classList.toggle(
          'is-selected',
          chip.dataset.value === item.nome
        );
      });
    }

    function getSuggestionItem(element) {
      if (!element) return null;

      return cachedItems.find(item =>
        item &&
        String(item.id) === element.dataset.id &&
        item.nome === element.dataset.value
      ) || null;
    }

    function closeDropdown() {
      searchRequestId++;

      dropdown.hidden = true;
      input.setAttribute('aria-expanded', 'false');
      input.removeAttribute('aria-activedescendant');

      activeIndex = -1;
    }

    function updateClearBtn() {
      if (clearBtn) {
        clearBtn.hidden = !input.value;
      }
    }

    input.addEventListener('focus', () => {
      fetchSuggestions(input.value);
      updateClearBtn();
    });

    input.addEventListener('input', () => {
      // Digitar novamente invalida a seleção anterior.
      selectedAreaItem = null;
      setFieldState(input, null);

      quickChips.forEach(chip => {
        chip.classList.remove('is-selected');
      });

      searchRequestId++;
      updateClearBtn();

      clearTimeout(debounceTimer);

      debounceTimer = setTimeout(() => {
        fetchSuggestions(input.value);
      }, 180);
    });

    input.addEventListener('keydown', e => {
      const items = dropdown.querySelectorAll(
        '.autocomplete-item'
      );

      if (!items.length || dropdown.hidden) {
        if (e.key === 'ArrowDown' && dropdown.hidden) {
          fetchSuggestions(input.value);
          e.preventDefault();
        }

        return;
      }

      if (e.key === 'ArrowDown') {
        e.preventDefault();

        activeIndex =
          (activeIndex + 1) % items.length;

        updateActiveItem(items);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();

        activeIndex =
          (activeIndex - 1 + items.length) % items.length;

        updateActiveItem(items);
      } else if (e.key === 'Enter') {
        if (activeIndex >= 0 && items[activeIndex]) {
          e.preventDefault();

          selectItem(
            getSuggestionItem(items[activeIndex])
          );
        }
      } else if (e.key === 'Escape') {
        closeDropdown();
      }
    });

    function updateActiveItem(items) {
      items.forEach((item, idx) => {
        const isActive = idx === activeIndex;

        item.classList.toggle('is-active', isActive);

        if (isActive) {
          item.scrollIntoView({ block: 'nearest' });

          input.setAttribute(
            'aria-activedescendant',
            item.id
          );
        }
      });
    }

    dropdown.addEventListener('click', e => {
      const item = e.target.closest(
        '.autocomplete-item'
      );

      if (item && item.dataset.value) {
        selectItem(getSuggestionItem(item));
      }
    });

    quickChips.forEach(chip => {
      chip.addEventListener('click', () => {
        const verified = verifiedQuickChips.get(chip);

        if (verified) {
          selectItem(verified);
        }
      });
    });

    verifyQuickChips();

    if (clearBtn) {
      clearBtn.addEventListener('click', () => {
        input.value = '';
        selectedAreaItem = null;

        updateClearBtn();
        setFieldState(input, null);

        quickChips.forEach(chip => {
          chip.classList.remove('is-selected');
        });

        input.focus();
        fetchSuggestions('');
      });
    }

    input.form?.addEventListener('reset', () => {
      selectedAreaItem = null;

      quickChips.forEach(chip => {
        chip.classList.remove('is-selected');
      });

      closeDropdown();
    });

    document.addEventListener('click', e => {
      if (
        !input.contains(e.target) &&
        !dropdown.contains(e.target) &&
        !clearBtn?.contains(e.target)
      ) {
        closeDropdown();
      }
    });
  }

  // Notificações Toast
  const toastContainer = document.getElementById(
    'ag-toast-container'
  );

  function showToast(message, type = 'info', duration = 4000) {
    if (!toastContainer) return;

    const icons = {
      success: 'bi-check-circle-fill',
      error: 'bi-x-circle-fill',
      info: 'bi-info-circle-fill',
    };

    const safeType = Object.hasOwn(icons, type)
      ? type
      : 'info';

    const toast = document.createElement('div');
    toast.className = `ag-toast ag-toast--${safeType}`;

    toast.setAttribute(
      'role',
      safeType === 'error' ? 'alert' : 'status'
    );

    const icon = document.createElement('i');
    icon.className = `bi ${icons[safeType]}`;
    icon.setAttribute('aria-hidden', 'true');

    const text = document.createElement('span');
    text.textContent = String(message ?? '');

    toast.appendChild(icon);
    toast.appendChild(text);
    toastContainer.appendChild(toast);

    setTimeout(() => {
      toast.classList.add('removing');

      toast.addEventListener(
        'animationend',
        () => toast.remove(),
        { once: true }
      );

      setTimeout(() => {
        toast.remove();
      }, 500);
    }, Math.max(0, Number(duration) || 0));
  }

  // Loading e validação de formulários
  function setLoading(btn, loading) {
    if (!btn) return;

    btn.disabled = loading;
    btn.classList.toggle('loading', loading);
  }

  function validateForm(form) {
    let valid = true;
    let firstInvalid = null;

    form.querySelectorAll('.field-input').forEach(input => {
      if (!validateField(input)) {
        valid = false;

        if (!firstInvalid) {
          firstInvalid = input;
        }
      }
    });

    if (firstInvalid) {
      firstInvalid.focus();

      firstInvalid.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      });
    }

    return valid;
  }

  // Formulário de login
  const formLogin = document.getElementById('form-login');
  const btnLogin = document.getElementById('btn-login');

  function limparCamposLogin() {
    for (const id of ['login-email', 'login-password']) {
      const campo = document.getElementById(id);
      if (campo) campo.value = '';
    }
  }

  if (formLogin) {
    window.addEventListener('pagehide', limparCamposLogin);
    window.addEventListener('pageshow', (evento) => {
      const navegacao = performance.getEntriesByType('navigation')[0];
      if (evento.persisted || navegacao?.type === 'back_forward') {
        limparCamposLogin();
      }
    });
  }

  formLogin?.addEventListener('submit', async e => {
    e.preventDefault();

    if (!validateForm(formLogin)) return;

    const rawData = Object.fromEntries(
      new FormData(formLogin)
    );

    const data = {
      email: (rawData.email || '').trim().toLowerCase(),
      password: rawData.password || '',
    };

    setLoading(btnLogin, true);

    try {
      if (googleVinculoPendente) {
        try {
          await concluirSessaoGoogle(data);
        } catch (erro) {
          googleVinculoPendente = false;

          const aviso = document.getElementById(
            'google-vinculo-aviso'
          );

          if (aviso) aviso.hidden = true;

          throw new Error(
            erro.message +
            ' Reinicie o login pelo Google para tentar novamente.'
          );
        }

        return;
      }

      const res = await apiFetch(API.login, data);

      if (!res.access_token || !res.tipo_usuario) {
        throw new Error('Resposta de autenticação inválida.');
      }

      store.setToken(res.access_token);

      store.setUser({
        nome: res.nome,
        tipo: res.tipo_usuario,
      });

      limparCamposLogin();
      showToast(
        `🛸 Bem-vindo de volta, ${res.nome}! Redirecionando...`,
        'success',
        2000
      );

      setTimeout(() => {
        const isStatic =
          window.location.protocol === 'file:' ||
          window.location.pathname.endsWith('.html');

        if (res.tipo_usuario === 'candidato') {
          window.location.replace(isStatic
            ? 'candidato_dashboard.html'
            : '/dashboard/candidato');
        } else if (res.tipo_usuario === 'empresa') {
          window.location.replace(isStatic
            ? 'recrutador_painel.html'
            : '/dashboard/empresa');
        }
      }, 500);
    } catch (err) {
      showToast(err.message, 'error');

      const emailInput = document.getElementById(
        'login-email'
      );
      const pwdInput = document.getElementById(
        'login-password'
      );

      if (emailInput && pwdInput) {
        setFieldState(emailInput, 'is-invalid');
        setFieldState(pwdInput, 'is-invalid', err.message);
      }
    } finally {
      setLoading(btnLogin, false);
    }
  });


  // GOOGLE OAUTH - MARCO

  let googleVinculoPendente = false;

  function finalizarSessaoGoogle(res) {
    if (
      !res.access_token ||
      !['candidato', 'empresa'].includes(res.tipo_usuario)
    ) {
      throw new Error('Resposta de autenticacao invalida.');
    }

    store.setToken(res.access_token);

    store.setUser({
      nome: res.nome,
      tipo: res.tipo_usuario,
    });

    window.location.replace(
      res.tipo_usuario === 'candidato'
        ? '/dashboard/candidato'
        : '/dashboard/empresa'
    );
  }

  async function concluirSessaoGoogle(dados = null) {
    const resposta = await fetch(
      '/api/auth/google/concluir',
      {
        method: 'POST',
        credentials: 'same-origin',
        cache: 'no-store',
        headers: {
          'Accept': 'application/json',
          'Content-Type': 'application/json',
        },
        body: dados === null
          ? undefined
          : JSON.stringify(dados),
      }
    );

    const resultado = await resposta.json();

    if (
      resposta.status === 409 &&
      resultado.vinculo_necessario
    ) {
      googleVinculoPendente = true;

      document.getElementById('tab-login')?.click();

      const aviso = document.getElementById(
        'google-vinculo-aviso'
      );

      if (aviso) aviso.hidden = false;

      const senha = document.getElementById(
        'login-password'
      );

      if (senha) senha.value = '';

      document.getElementById('login-email')?.focus();

      return;
    }

    if (!resposta.ok) {
      throw new Error(
        typeof resultado.detail === 'string'
          ? resultado.detail
          : 'Falha na autenticacao Google.'
      );
    }

    finalizarSessaoGoogle(resultado);
  }

  async function iniciarGoogleEasyIntern() {
    const botao = document.getElementById(
      'btn-google-login'
    );

    if (!botao) return;

    botao.addEventListener('click', () => {
      window.location.assign(
        '/api/auth/google/iniciar'
      );
    });

    try {
      const resposta = await fetch(
        '/api/auth/google/status',
        { cache: 'no-store' }
      );

      const dados = await resposta.json();

      botao.disabled = !(
        resposta.ok && dados.habilitado === true
      );

      const parametros = new URLSearchParams(
        window.location.search
      );

      if (parametros.get('google') === 'continuar') {
        parametros.delete('google');

        const query = parametros.toString();

        window.history.replaceState(
          {},
          '',
          window.location.pathname +
            (query ? '?' + query : '')
        );

        await concluirSessaoGoogle();
      }

    } catch (erro) {
      showToast(erro.message, 'error');
    }
  }

  iniciarGoogleEasyIntern();


  // Cadastro de candidato
  const formCandidato = document.getElementById(
    'form-candidato'
  );
  const btnCandidato = document.getElementById(
    'btn-candidato'
  );

  formCandidato?.addEventListener('submit', async e => {
    e.preventDefault();

    if (!validateForm(formCandidato)) return;

    const rawData = Object.fromEntries(
      new FormData(formCandidato)
    );

    const data = {
      ...rawData,
      email: (rawData.email || '').trim().toLowerCase(),
      nome_completo: (rawData.nome_completo || '').trim(),
      area_interesse:
        (rawData.area_interesse || '').trim() || null,
      id_formacao: selectedAreaItem?.id || null,
      password: rawData.password || '',
    };

    setLoading(btnCandidato, true);

    try {
      const res = await apiFetch(
        API.registerCandidato,
        data
      );

      if (!res.access_token || !res.tipo_usuario) {
        throw new Error('Resposta de cadastro inválida.');
      }

      store.setToken(res.access_token);

      store.setUser({
        nome: res.nome,
        tipo: res.tipo_usuario,
      });

      showToast(
        `🚀 Conta criada com sucesso! Bem-vindo(a), ${res.nome}!`,
        'success',
        2500
      );

      formCandidato.reset();

      setTimeout(() => {
        const isStatic =
          window.location.protocol === 'file:' ||
          window.location.pathname.endsWith('.html');

        window.location.href = isStatic
          ? 'candidato_dashboard.html'
          : '/dashboard/candidato';
      }, 700);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setLoading(btnCandidato, false);
    }
  });

  // Cadastro de empresa
  const formEmpresa = document.getElementById(
    'form-empresa'
  );
  const btnEmpresa = document.getElementById(
    'btn-empresa'
  );

  formEmpresa?.addEventListener('submit', async e => {
    e.preventDefault();

    if (!validateForm(formEmpresa)) return;

    const rawData = Object.fromEntries(
      new FormData(formEmpresa)
    );

    const data = {
      ...rawData,
      email: (rawData.email || '').trim().toLowerCase(),
      razao_social: (rawData.razao_social || '').trim(),
      password: rawData.password || '',
    };

    if (!data.nome_fantasia) delete data.nome_fantasia;
    if (!data.setor) delete data.setor;

    setLoading(btnEmpresa, true);

    try {
      const res = await apiFetch(
        API.registerEmpresa,
        data
      );

      if (!res.access_token || !res.tipo_usuario) {
        throw new Error('Resposta de cadastro inválida.');
      }

      store.setToken(res.access_token);

      store.setUser({
        nome: res.nome,
        tipo: res.tipo_usuario,
      });

      showToast(
        `🏢 Empresa cadastrada com sucesso! Bem-vindo(a), ${res.nome}!`,
        'success',
        2500
      );

      formEmpresa.reset();

      setTimeout(() => {
        const isStatic =
          window.location.protocol === 'file:' ||
          window.location.pathname.endsWith('.html');

        window.location.href = isStatic
          ? 'recrutador_painel.html'
          : '/dashboard/empresa';
      }, 700);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setLoading(btnEmpresa, false);
    }
  });

  // Verificação de sessão
  async function checkExistingSession() {
    const token = store.getToken();
    if (!token) return;

    try {
      const user = await apiFetch(API.me, null, 'GET');

      if (
        !user ||
        !user.nome ||
        !['candidato', 'empresa'].includes(user.tipo)
      ) {
        throw new Error('Dados de usuário inválidos.');
      }

      store.setUser({
        nome: user.nome,
        tipo: user.tipo,
      });

      const isStatic =
        window.location.protocol === 'file:' ||
        window.location.pathname.endsWith('.html');

      const target = isStatic
        ? (
            user.tipo === 'candidato'
              ? 'candidato_dashboard.html'
              : 'recrutador_painel.html'
          )
        : (
            user.tipo === 'candidato'
              ? '/dashboard/candidato'
              : '/dashboard/empresa'
          );

      window.location.replace(target);
    } catch {
      store.clearToken();
    }
  }

  // Inicializações
  initAreaAutocomplete();
  // A abertura da autenticacao deve respeitar
  // a escolha explicita de entrar ou criar uma conta.
  // Nao redirecionar automaticamente por token armazenado.
  initRecoveryModals();
  checkUrlForResetToken();
  initMobileModal();

  // Recuperação de senha
  function initRecoveryModals() {
    const btnForgot = document.getElementById(
      'btn-forgot-pwd'
    );
    const modalRec = document.getElementById(
      'modal-recovery'
    );
    const modalRst = document.getElementById(
      'modal-reset'
    );

    const btnRecClose = document.getElementById(
      'modal-rec-close'
    );
    const btnRecCancel = document.getElementById(
      'btn-rec-cancel'
    );
    const btnRecSend = document.getElementById(
      'btn-rec-send'
    );

    const btnRstClose = document.getElementById(
      'modal-rst-close'
    );
    const btnRstCancel = document.getElementById(
      'btn-rst-cancel'
    );
    const btnRstSave = document.getElementById(
      'btn-rst-save'
    );

    if (!modalRec || !modalRst) return;

    btnForgot?.addEventListener('click', () => {
      const emailInput = document.getElementById(
        'rec-email'
      );
      const feedback = document.getElementById(
        'rec-feedback'
      );

      if (emailInput) emailInput.value = '';

      if (feedback) {
        feedback.hidden = true;
        feedback.textContent = '';
      }

      modalRec.hidden = false;
    });

    [btnRecClose, btnRecCancel].forEach(el => {
      el?.addEventListener('click', () => {
        modalRec.hidden = true;
      });
    });

    btnRecSend?.addEventListener('click', async () => {
      const emailInput = document.getElementById(
        'rec-email'
      );
      const emailError = document.getElementById(
        'rec-email-err'
      );
      const feedback = document.getElementById(
        'rec-feedback'
      );

      const email = emailInput?.value?.trim().toLowerCase();

      if (!email || !validators.email(email)) {
        showFieldError(
          emailInput,
          emailError,
          'Informe um e-mail válido.'
        );
        return;
      }

      setLoading(btnRecSend, true);

      if (feedback) {
        feedback.hidden = true;
        feedback.textContent = '';
      }

      try {
        const res = await apiFetch(
          '/api/auth/recuperar-senha',
          { email }
        );

        if (feedback) {
          feedback.hidden = false;
          feedback.className =
            'form-feedback-modal success';
          feedback.textContent =
            res.mensagem ||
            'Link enviado! Verifique seu e-mail.';
        }

        showToast(
          'Link de recuperação enviado!',
          'success'
        );
      } catch (err) {
        if (feedback) {
          feedback.hidden = false;
          feedback.className =
            'form-feedback-modal error';
          feedback.textContent = err.message;
        }
      } finally {
        setLoading(btnRecSend, false);
      }
    });

    [btnRstClose, btnRstCancel].forEach(el => {
      el?.addEventListener('click', () => {
        modalRst.hidden = true;
      });
    });

    btnRstSave?.addEventListener('click', async () => {
      const token = document.getElementById(
        'rst-token'
      )?.value;
      const pwd = document.getElementById(
        'rst-pwd'
      )?.value;
      const pwdConf = document.getElementById(
        'rst-pwd-confirm'
      )?.value;

      const feedback = document.getElementById(
        'rst-feedback'
      );
      const pwdErr = document.getElementById(
        'rst-pwd-err'
      );
      const confErr = document.getElementById(
        'rst-pwd-confirm-err'
      );

      if (pwdErr) pwdErr.textContent = '';
      if (confErr) confErr.textContent = '';

      if (!pwd || pwd.length < 8) {
        if (pwdErr) {
          pwdErr.textContent =
            'A senha deve ter ao menos 8 caracteres.';
        }
        return;
      }

      if (pwd !== pwdConf) {
        if (confErr) {
          confErr.textContent =
            'As senhas não conferem.';
        }
        return;
      }

      if (!token) {
        showToast(
          'Token de redefinição não encontrado.',
          'error'
        );
        return;
      }

      setLoading(btnRstSave, true);

      if (feedback) {
        feedback.hidden = true;
        feedback.textContent = '';
      }

      try {
        const res = await apiFetch(
          '/api/auth/redefinir-senha',
          {
            token,
            nova_senha: pwd,
          }
        );

        if (feedback) {
          feedback.hidden = false;
          feedback.className =
            'form-feedback-modal success';
          feedback.textContent =
            res.mensagem ||
            'Senha redefinida com sucesso!';
        }

        showToast(
          'Senha redefinida! Faça login agora.',
          'success'
        );

        setTimeout(() => {
          modalRst.hidden = true;
        }, 2500);
      } catch (err) {
        if (feedback) {
          feedback.hidden = false;
          feedback.className =
            'form-feedback-modal error';
          feedback.textContent = err.message;
        }
      } finally {
        setLoading(btnRstSave, false);
      }
    });
  }

  // Validação do token de redefinição
  function checkUrlForResetToken() {
    const params = new URLSearchParams(
      window.location.search
    );

    const modo = params.get('modo');
    const token = params.get('token');

    if (modo !== 'redefinir' || !token) return;

    apiFetch(
      `/api/auth/validar-token/${encodeURIComponent(token)}`,
      null,
      'GET'
    )
      .then(res => {
        if (res.valido) {
          const tokenInput = document.getElementById(
            'rst-token'
          );
          const modal = document.getElementById(
            'modal-reset'
          );

          if (tokenInput) {
            tokenInput.value = token;
          }

          if (modal) {
            modal.hidden = false;
          }

          window.history.replaceState(
            {},
            '',
            window.location.pathname
          );
        } else {
          showToast(
            'Link de redefinição inválido ou expirado. Solicite um novo.',
            'error',
            5000
          );
        }
      })
      .catch(() => {
        showToast(
          'Não foi possível validar o token.',
          'error'
        );
      });
  }

  // Modal de acesso pelo celular
  function initMobileModal() {
    const btn = document.getElementById(
      'btn-mobile-modal'
    );
    const modal = document.getElementById(
      'modal-mobile'
    );
    const close = document.getElementById(
      'modal-mob-close'
    );
    const ok = document.getElementById(
      'btn-mob-ok'
    );
    const copy = document.getElementById(
      'btn-copy-mobile-link'
    );

    const urlText = document.getElementById(
      'mobile-url-text'
    );
    const qrImg = document.getElementById(
      'qr-code-img'
    );

    if (!btn || !modal) return;

    async function updateNetworkInfo() {
      try {
        const res = await fetch('/api/network-info');

        if (!res.ok) {
          throw new Error(
            'Não foi possível obter os dados da rede.'
          );
        }

        const data = await res.json();

        if (urlText) {
          urlText.textContent =
            data.access_url ||
            data.mobile_network_url ||
            '';
        }

        if (qrImg && data.qr_code_url) {
          qrImg.src = data.qr_code_url;
        }
      } catch (error) {
        console.warn(
          'Não foi possível carregar as informações de rede:',
          error
        );
      }
    }

    btn.addEventListener('click', () => {
      modal.hidden = false;
      updateNetworkInfo();
    });

    [close, ok].forEach(el => {
      el?.addEventListener('click', () => {
        modal.hidden = true;
      });
    });

    copy?.addEventListener('click', async () => {
      const url =
        urlText?.textContent ||
        window.location.origin;

      try {
        if (!navigator.clipboard?.writeText) {
          throw new Error(
            'Área de transferência indisponível.'
          );
        }

        await navigator.clipboard.writeText(url);

        showToast(
          'Link copiado para a área de transferência! 📱',
          'success'
        );
      } catch {
        showToast(
          'Não foi possível copiar o link: ' + url,
          'info'
        );
      }
    });
  }

  // Informações no console
  console.log(
    '%c🛸 EasyIntern Platform %cv1.0.0 ',
    'background: linear-gradient(90deg, #7c3aed, #06b6d4); color: white; padding: 4px 12px; border-radius: 4px 0 0 4px; font-weight: bold;',
    'background: #10b981; color: white; padding: 4px 12px; border-radius: 0 4px 4px 0; font-weight: bold;'
  );

  console.log(
    '%cGravidade: 0.0 | Status: Zero-G nominal',
    'color: #a855f7; font-style: italic;'
  );
})();
