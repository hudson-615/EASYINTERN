/* EasyIntern — M-08: interface de currículo privado do candidato. */
(() => {
  'use strict';
  const API = '/dashboard/api/candidato/curriculo';
  const MAX_BYTES = 5 * 1024 * 1024;
  let ocupado = false;
  let carregando = false;

  const el = id => document.getElementById(id);
  function token() {
    return localStorage.getItem('easyintern_token') || localStorage.getItem('ag_token');
  }
  function mensagem(texto, tipo = '') {
    const aviso = el('curriculo-mensagem');
    if (!aviso) return;
    aviso.textContent = texto;
    aviso.dataset.tipo = tipo;
  }

  function exibir(enviado) {
    el('curriculo-situacao').textContent = enviado
      ? 'Curr\u00edculo cadastrado'
      : 'Nenhum curr\u00edculo cadastrado';

    el('curriculo-documento').hidden = !enviado;
    el('curriculo-visualizar').hidden = !enviado;
    el('curriculo-baixar').hidden = !enviado;
    el('curriculo-excluir').hidden = !enviado;

    el('curriculo-upload-titulo').textContent = enviado
      ? 'Substituir curr\u00edculo'
      : 'Adicione seu curr\u00edculo';

    atualizarArquivo();
  }

  // BUG-019: validar o arquivo antes de permitir o envio.
  function validarArquivo(arquivo) {
    if (!arquivo) {
      return 'Selecione um arquivo PDF.';
    }

    const extensaoValida = arquivo.name.toLowerCase().endsWith('.pdf');
    const tipoValido = ['application/pdf', 'application/x-pdf']
      .includes(arquivo.type);

    if (!extensaoValida || !tipoValido) {
      return 'Formato inv\u00e1lido. Envie apenas arquivos PDF (.pdf).';
    }

    if (arquivo.size === 0) {
      return 'O arquivo est\u00e1 vazio. Selecione um PDF v\u00e1lido.';
    }

    if (arquivo.size > MAX_BYTES) {
      return 'O arquivo deve ter no m\u00e1ximo 5 MB.';
    }

    return '';
  }

  function atualizarArquivo() {
    const input = el('curriculo-arquivo');
    const arquivo = input.files[0];

    if (arquivo) {
      const erro = validarArquivo(arquivo);

      if (erro) {
        input.value = '';
        el('curriculo-nome-arquivo').textContent = '';
        el('curriculo-enviar').hidden = true;
        mensagem(erro, 'erro');
        return;
      }

      mensagem('');
    }

    el('curriculo-nome-arquivo').textContent = arquivo ? arquivo.name : '';
    el('curriculo-enviar').hidden = !arquivo;
  }

  function confirmarExclusao() {
    const modal = el('curriculo-confirmacao');

    return new Promise(resolve => {
      modal.returnValue = 'cancelar';
      modal.addEventListener('close', () => {
        resolve(modal.returnValue === 'excluir');
      }, { once: true });

      modal.showModal();
    });
  }

  function bloqueio(ativar) {
    ocupado = ativar;
    for (const id of ['curriculo-enviar', 'curriculo-visualizar', 'curriculo-baixar', 'curriculo-excluir']) {
      const btn = el(id);
      if (btn) btn.disabled = ativar;
    }
  }
  async function requisicao(caminho, opcoes = {}) {
    const jwt = token();
    if (!jwt) throw new Error('Sua sessão expirou. Faça login novamente.');
    let response;
    try {
      response = await fetch(caminho, {
        ...opcoes,
        cache: 'no-store',
        headers: { ...(opcoes.headers || {}), Authorization: `Bearer ${jwt}` }
      });
    } catch {
      throw new Error('Não foi possível conectar ao servidor.');
    }
    if (!response.ok) {
      let detail = '';
      try {
        const payload = await response.json();
        detail = typeof payload.detail === 'string' ? payload.detail : '';
      } catch { /* resposta sem JSON */ }
      throw new Error(detail || `Erro ${response.status} ao processar o currículo.`);
    }
    return response;
  }
  async function consultar() {
    if (ocupado || carregando || !el('curriculo-situacao')) return;
    carregando = true;
    mensagem('Consultando currículo...');
    try {
      const response = await requisicao(API);
      const dados = await response.json();
      exibir(Boolean(dados.enviado));
      mensagem('');
    } catch (error) {
      exibir(false);
      el('curriculo-situacao').textContent = 'Não foi possível consultar o currículo.';
      mensagem(error.message, 'erro');
    } finally {
      carregando = false;
    }
  }
  async function enviar(event) {
    event.preventDefault();
    if (ocupado || carregando) return;
    const input = el('curriculo-arquivo');
    const arquivo = input?.files?.[0];
    const erroValidacao = validarArquivo(arquivo);

    if (erroValidacao) {
      return mensagem(erroValidacao, 'erro');
    }

    bloqueio(true);
    mensagem('Enviando currículo...');
    try {
      const dados = new FormData();
      dados.append('arquivo', arquivo, arquivo.name);
      await requisicao(API, { method: 'POST', body: dados });
      input.value = '';
      exibir(true);
      mensagem('Currículo enviado com sucesso.', 'sucesso');
    } catch (error) {
      mensagem(error.message, 'erro');
    } finally {
      bloqueio(false);
    }
  }
  async function obterArquivo(visualizar) {
    if (ocupado || carregando) return;
    // Abrir janela no clique para evitar bloqueador de pop-ups após a requisição.
    const janela = visualizar ? window.open('about:blank', '_blank') : null;
    if (janela) {
      janela.document.title = 'Carregando currículo...';
      janela.opener = null;
    }
    bloqueio(true);
    mensagem('Preparando PDF...');
    try {
      const response = await requisicao(`${API}/arquivo`);
      const arquivo = await response.blob();
      if (!arquivo.type.includes('pdf')) throw new Error('Resposta não é um PDF.');
      const url = URL.createObjectURL(arquivo);
      if (visualizar && janela) {
        janela.location.replace(url);
        // Liberar o objeto depois de um prazo amplo para o visualizador carregar.
        setTimeout(() => URL.revokeObjectURL(url), 120000);
      } else {
        if (janela) janela.close();
        const link = document.createElement('a');
        link.href = url;
        link.download = 'curriculo.pdf';
        document.body.appendChild(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 30000);
      }
      mensagem('');
    } catch (error) {
      if (janela) janela.close();
      mensagem(error.message, 'erro');
    } finally {
      bloqueio(false);
    }
  }
  async function excluir() {
    if (ocupado || carregando || !await confirmarExclusao()) return;
    if (ocupado || carregando) return;
    bloqueio(true);
    mensagem('Excluindo currículo...');
    try {
      await requisicao(API, { method: 'DELETE' });
      exibir(false);
      el('curriculo-arquivo').value = '';
      mensagem('Currículo excluído.', 'sucesso');
    } catch (error) {
      mensagem(error.message, 'erro');
    } finally {
      bloqueio(false);
    }
  }
  function iniciar() {
    if (!el('curriculo-form')) return;
    el('curriculo-form').addEventListener('submit', enviar);
    el('curriculo-arquivo').addEventListener('change', atualizarArquivo);
    el('curriculo-visualizar').addEventListener('click', () => obterArquivo(true));
    el('curriculo-baixar').addEventListener('click', () => obterArquivo(false));
    el('curriculo-excluir').addEventListener('click', excluir);
    // Atualiza ao navegar para o perfil. Evita dados antigos após mudança de conta.
    document.querySelectorAll('[data-section="perfil"]').forEach(botao => {
      botao.addEventListener('click', () => setTimeout(consultar, 0));
    });
    consultar();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar);
  else iniciar();
})();
