/* EasyIntern — M-04, M-05, M-06 | Integração do perfil do candidato.
 * Usa as APIs existentes, sem modificar os backends de Murilo e Marco.
 */
(() => {
  'use strict';
  if (document.body.dataset.panel !== 'candidato') return;
  const $ = id => document.getElementById(id);
  const BASE = '/dashboard/api';
  const levels = ['Básico', 'Intermediário', 'Avançado'];
  const statuses = ['Cursando', 'Concluído', 'Trancado'];
  let skillsCatalog = [];
  let formationsCatalog = [];
  let busy = false;

  function status(text, error = false) {
    const el = $('ei-perfil-educacao-status');
    if (!el) return;

    el.setAttribute('role', 'status');
    el.setAttribute('aria-live', 'polite');
    el.replaceChildren();
    el.style.removeProperty('color');

    if (!text) {
      el.hidden = true;
      return;
    }

    el.hidden = false;

    const loading = /^(Salvando|Carregando|Atualizando)/i.test(text);

    const tipo = error ? 'error' : loading ? 'loading' : 'success';

    el.dataset.status = tipo;

    const icon = document.createElement('i');

    icon.className = 'bi ' + (
      error ? 'bi-exclamation-circle' :
      loading ? 'bi-arrow-repeat' :
      'bi-check-circle-fill'
    );

    icon.setAttribute('aria-hidden', 'true');

    const mensagem = document.createElement('span');

    mensagem.textContent = text === 'Salvando...'
      ? 'Salvando alteracoes...'
      : text;

    el.append(icon, mensagem);
  }
  const el = (tag, text, className) => {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    if (className) node.className = className;
    return node;
  };
  function select(options, value) {
    const node = el('select');
    for (const [v, title] of options) {
      const opt = el('option', title);
      opt.value = String(v);
      node.append(opt);
    }
    if (value !== undefined && value !== null) node.value = String(value);
    return node;
  }
  function action(text, callback, danger = false) {
    const button = el('button', text, danger ? 'btn btn-ghost' : 'btn btn-primary');
    button.type = 'button';
    button.addEventListener('click', callback);
    return button;
  }
  function row(text) { return el('div', text, 'ei-education-row'); }
  async function request(path, data, method = 'GET') {
    // Reutiliza o JWT, tratamento de erros e URL relativa do dashboard existente.
    return apiFetch(BASE + path, data === undefined ? null : data, method);
  }
  async function mutate(fn) {
    if (busy) return;
    busy = true;
    status('Salvando...');
    try {
      const resultado = await fn();
      const mensagem = resultado?.mensagem || 'Alteracoes salvas com sucesso.';
      try {
        await reload();
        status(mensagem);
        if (typeof showToast === 'function') {
          showToast(mensagem, 'success');
        }
      } catch (error) {
        status(mensagem + ' Atualize a pagina para visualizar os dados.');
      }
    } catch (error) {
      if (typeof showToast === 'function') {
        showToast(error.message || 'Falha ao salvar.', 'error');
      }

      status(error.message || 'Não foi possível salvar.', true);
    } finally {
      busy = false;
    }
  }
  function agruparHabilidades(items) {
    const grupos = new Map();
    for (const item of items) {
      const categoria = String(item.categoria || 'Outras').trim();
      const normalizada = categoria.toLowerCase();

      let grupo = categoria;

      if (/idioma|language/.test(normalizada)) {
        grupo = 'Language';
      }

      if (/soft|comportamental|interpessoal/.test(normalizada)) {
        grupo = 'Soft Skills';
      } else if (/hard|tecnic|t.cnica/.test(normalizada)) {
        grupo = 'Hard Skills';
      }

      if (!grupos.has(grupo)) grupos.set(grupo, []);
      grupos.get(grupo).push(item);
    }
    return grupos;
  }

  function renderSkills(items) {
    const host = $('ei-lista-habilidades');
    host.replaceChildren();

    if (!items.length) {
      host.append(row('Nenhuma habilidade cadastrada.'));
      return;
    }

    for (const [grupo, habilidades] of agruparHabilidades(items)) {
      const titulo = el('h5', grupo);
      titulo.style.margin = '16px 0 8px';
      host.append(titulo);

      const secao = el('div');
      secao.setAttribute('role', 'group');
      secao.setAttribute('aria-label', grupo);
      host.append(secao);

      renderSkillsGroup(habilidades, secao);
    }
  }

  function renderSkillsGroup(items, host) {
    if (!items.length) host.append(row('Você ainda não cadastrou habilidades.'));
    for (const item of items) {
      const r = row('');
      const idioma = /idioma|language/i.test(item.categoria || '');
      const nome = idioma
        ? item.nome.replace(/\s+(?:b[a\u00e1]sico|intermedi[a\u00e1]rio|avan[c\u00e7]ado|fluente)$/i, '')
        : item.nome;
      const name = el('span', nome);
      if (idioma) {
        name.title = item.nome;
      }
      const level = select(levels.map(v => [v, v]), item.nivel);
      level.setAttribute('aria-label', `Nível de ${item.nome}`);
      level.addEventListener('change', () => mutate(() => request(`/candidato/habilidades/${item.id_tag}`, { nivel: level.value }, 'PATCH')));
      const del = action('Remover', () => {
        if (window.confirm(`Remover ${item.nome} do perfil?`)) {
          mutate(() => request(`/candidato/habilidades/${item.id_tag}`, undefined, 'DELETE'));
        }
      }, true);
      const soft = /soft|comportamental|interpessoal/i.test(
        item.categoria || ''
      );

      if (soft) {
        r.append(name, del);
      } else {
        r.append(name, level, del);
      }
      host.append(r);
    }
  }
  function renderFormations(items) {
    const host = $('ei-lista-formacoes');
    host.replaceChildren();
    if (!items.length) host.append(row('Você ainda não cadastrou formações.'));
    for (const item of items) {
      const r = row('');
      const name = el('span', `${item.nome_curso} — ${item.tipo}`);
      const form = el('form');
      form.className = 'ei-inline-form';
      const state = select(statuses.map(v => [v, v]), item.status);
      state.setAttribute('aria-label', `Situação de ${item.nome_curso}`);
      const semester = el('input');
      semester.type = 'number'; semester.min = '1'; semester.max = '12';
      semester.placeholder = 'Semestre atual'; semester.title = 'Semestre atual';
      semester.setAttribute('aria-label', 'Semestre atual');
      semester.value = item.semestre_atual ?? '';
      const syncSemester = () => {
        const completed = state.value === 'Concluído';
        semester.hidden = completed;
        semester.disabled = completed;
      };
      state.addEventListener('change', syncSemester);
      syncSemester();
      const year = el('input');
      year.type = 'number'; year.min = '1901'; year.max = '2155';
      year.placeholder = 'Ano'; year.title = 'Ano de conclusão';
      year.value = item.ano_conclusao ?? '';

      const syncYear = () => {
        const concluido = state.value === 'Conclu\u00eddo';

        year.hidden = !concluido;
        year.disabled = !concluido;
        year.required = concluido;

        year.style.display = concluido ? '' : 'none';

        if (!concluido) year.value = '';
      };

      state.addEventListener('change', syncYear);
      syncYear();
      const save = el('button', 'Atualizar', 'btn btn-primary');
      save.type = 'submit';
      form.addEventListener('submit', ev => {
        ev.preventDefault();
        const payload = { status: state.value,
          semestre_atual: !semester.disabled && semester.value ? Number(semester.value) : null,
          ano_conclusao: !year.disabled && year.value
            ? Number(year.value) : null };
        if (payload.status === 'Concluído' && !payload.ano_conclusao) {
          status('Informe o ano de conclusão.', true); return;
        }
        mutate(() => request(`/candidato/formacoes/${item.id_formacao}`, payload, 'PATCH'));
      });
      form.append(state, semester, year, save);
      const del = action('Remover', () => {
        if (window.confirm(`Remover ${item.nome_curso} do perfil?`)) {
          mutate(() => request(`/candidato/formacoes/${item.id_formacao}`, undefined, 'DELETE'));
        }
      }, true);
      r.append(name, form, del);
      host.append(r);
    }
  }
  async function reload() {
    const [sk, fm] = await Promise.all([
      request('/candidato/habilidades'),
      request('/candidato/formacoes')
    ]);
    renderSkills(sk.habilidades || []);
    renderFormations(fm.formacoes || []);
  }
  function setupCatalogs() {
    const skillSelect = $('ei-habilidade-catalogo');
    const formationSelect = $('ei-formacao-catalogo');
    skillSelect.replaceChildren();
    formationSelect.replaceChildren();
    const placeholder = el('option', 'Selecione o curso');
    placeholder.value = '';
    placeholder.disabled = true;
    placeholder.selected = true;
    formationSelect.append(placeholder);
    const categoriaSelect = $('ei-categoria-habilidade');

    function filtrarCatalogo() {
      skillSelect.replaceChildren();

      const nivel = $('ei-nivel-habilidade');
      const soft = categoriaSelect.value === 'Soft Skills';

      nivel.disabled = soft;
      nivel.required = !soft;
      nivel.closest('label').hidden = soft;

      nivel.closest('label').style.display =
        soft ? 'none' : '';

      if (soft) {
        nivel.value = 'B\u00e1sico';
      } else {
        nivel.value = '';
      }

      $('ei-habilidade-label').textContent =
        categoriaSelect.value === 'Language'
          ? 'Idioma' : 'Habilidade';

      const grupos = agruparHabilidades(skillsCatalog);
      const itens = grupos.get(categoriaSelect.value) || [];

      const inicial = el('option', 'Selecione uma opcao');
      inicial.value = '';
      inicial.disabled = true;
      inicial.selected = true;
      skillSelect.append(inicial);

      for (const habilidade of itens) {
        const opt = el('option', habilidade.nome);
        opt.value = habilidade.id_tag;
        skillSelect.append(opt);
      }
    }

    const gruposExtras = agruparHabilidades(skillsCatalog);

    for (const grupo of gruposExtras.keys()) {
      if (!Array.from(categoriaSelect.options).some(o => o.value === grupo)) {
        const opt = el('option', grupo);
        opt.value = grupo;
        categoriaSelect.append(opt);
      }
    }

    categoriaSelect.onchange = filtrarCatalogo;
    filtrarCatalogo();
    for (const f of formationsCatalog) {
      const opt = el('option', `${f.nome_curso} — ${f.tipo}`);
      opt.value = f.id_formacao;
      formationSelect.append(opt);
    }
    $('ei-form-habilidade').querySelector('button').disabled = !skillsCatalog.length;
    $('ei-form-formacao').querySelector('button').disabled = !formationsCatalog.length;
  }
  function bindForms() {
    const formationStatus = $('ei-status-formacao');
    const semesterInput = $('ei-semestre-formacao');
    const syncNewSemester = () => {
      const completed = formationStatus.value === 'Concluído';
      $('ei-semestre-formacao-label').hidden = completed;
      semesterInput.disabled = completed;

      const ano = $('ei-ano-formacao');

      ano.disabled = !completed;
      ano.required = completed;
      ano.closest('label').hidden = !completed;

      ano.closest('label').style.display =
        completed ? '' : 'none';

      if (!completed) ano.value = '';
    };
    formationStatus.addEventListener('change', syncNewSemester);
    syncNewSemester();
    $('ei-form-habilidade').addEventListener('submit', e => {
      e.preventDefault();
      const id = Number($('ei-habilidade-catalogo').value);
      if (!id) return;
      mutate(() => request('/candidato/habilidades', { id_tag: id,
        nivel: $('ei-categoria-habilidade').value === 'Soft Skills'
          ? 'B\u00e1sico'
          : $('ei-nivel-habilidade').value }, 'POST'));
    });
    $('ei-form-formacao').addEventListener('submit', e => {
      e.preventDefault();
      const id = Number($('ei-formacao-catalogo').value);
      if (!id) return;
      const payload = { id_formacao: id,
        status: $('ei-status-formacao').value,
        semestre_atual: !semesterInput.disabled && semesterInput.value ? Number(semesterInput.value) : null,
        ano_conclusao: !$('ei-ano-formacao').disabled && $('ei-ano-formacao').value ? Number($('ei-ano-formacao').value) : null };
      if (payload.status === 'Concluído' && !payload.ano_conclusao) {
        status('Informe o ano de conclusão.', true); return;
      }
      mutate(() => request('/candidato/formacoes', payload, 'POST'));
    });
    $('ei-atualizar-educacao').addEventListener('click', () => {
      status('Atualizando...');
      reload().then(() => status('Dados atualizados.'))
        .catch(error => status(error.message, true));
    });
  }
  async function init() {
    if (!$('ei-form-habilidade') || !$('ei-form-formacao')) return;
    bindForms();
    status('Carregando habilidades e formações...');
    try {
      const [sc, fc] = await Promise.all([
        request('/habilidades/catalogo'),
        request('/formacoes/catalogo')
      ]);
      skillsCatalog = sc.habilidades || [];
      formationsCatalog = fc.formacoes || [];
      setupCatalogs();
      await reload();
      status('');
    } catch (error) {
      status(error.message || 'Falha ao carregar dados. Faça login novamente.', true);
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
