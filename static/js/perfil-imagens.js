(() => {
    "use strict";

    const API = "/api/social/meu-perfil/imagens";
    const MAX_BYTES = 5 * 1024 * 1024;

    const token = () =>
        localStorage.getItem("easyintern_token") ||
        localStorage.getItem("ag_token");

    const el = id => document.getElementById(id);

    let perfil = null;
    let tipoAtual = "perfil";
    let arquivoSelecionado = null;
    let previewUrl = null;
    let ocupado = false;
    let imagemRecorte = null;
    let credencialRecorte = null;
    let credencialModal = null;
    let geracaoRecorte = 0;
    const dimensoesRecorte = () => tipoAtual === 'perfil' ? [512,512] : [1600,600];

    function desenharRecorte() {
        if (!imagemRecorte) return;
        const canvas = el('ei2-image-preview');
        const [w,h] = dimensoesRecorte();
        if (canvas.width !== w) canvas.width=w;
        if (canvas.height !== h) canvas.height=h;
        const zoom=Number(el('ei9-crop-zoom').value);
        const escala=Math.max(w/imagemRecorte.naturalWidth,h/imagemRecorte.naturalHeight)*zoom;
        const dw=imagemRecorte.naturalWidth*escala, dh=imagemRecorte.naturalHeight*escala;
        const x=(w-dw)*Number(el('ei9-crop-x').value)/100;
        const y=(h-dh)*Number(el('ei9-crop-y').value)/100;
        const ctx=canvas.getContext('2d');
        ctx.fillStyle='#fff'; ctx.fillRect(0,0,w,h);
        ctx.drawImage(imagemRecorte,x,y,dw,dh);
    }

    async function prepararRecorte(arquivo, geracao, credencial) {
        if (arquivo.size > MAX_BYTES || !['image/jpeg','image/png','image/webp'].includes(arquivo.type)) {
            throw new Error('Selecione JPG, PNG ou WebP de até 5 MB.');
        }
        const url=URL.createObjectURL(arquivo);
        const imagem=new Image();
        try {
            await new Promise((resolve,reject)=>{imagem.onload=resolve;imagem.onerror=()=>reject(new Error('Imagem inválida.'));imagem.src=url;});
            if (geracao!==geracaoRecorte || credencial!==token() || !el('ei2-image-dialog').open) return;
            if (!imagem.naturalWidth || imagem.naturalWidth*imagem.naturalHeight>20000000) throw new Error('Imagem acima de 20 megapixels.');
            imagemRecorte=imagem; arquivoSelecionado=arquivo; credencialRecorte=credencial;
            el('ei9-crop-zoom').value='1'; el('ei9-crop-x').value='50'; el('ei9-crop-y').value='50';
            desenharRecorte(); el('ei2-image-preview').hidden=false; el('ei9-crop-controls').hidden=false;
            el('ei2-image-save').disabled=false;
        } finally { URL.revokeObjectURL(url); }
    }

    function exportarRecorte() {
        return new Promise((resolve,reject)=>{
            el('ei2-image-preview').toBlob(blob=>{
                if (!blob || blob.size>MAX_BYTES) reject(new Error('Não foi possível gerar uma imagem de até 5 MB.'));
                else resolve(blob);
            },'image/jpeg',0.9);
        });
    }

    async function requisicao(url, opcoes = {}) {
        if (!token()) throw new Error("Sess\u00e3o expirada.");

        const resposta = await fetch(url, {
            ...opcoes,
            cache: "no-store",
            headers: {
                ...(opcoes.headers || {}),
                Authorization: `Bearer ${token()}`
            }
        });

        if (!resposta.ok) {
            const dados = await resposta.json().catch(() => ({}));

            const erro = new Error(
                typeof dados.detail === "string"
                    ? dados.detail
                    : "N\u00e3o foi poss\u00edvel concluir a opera\u00e7\u00e3o."
            );
            erro.status = resposta.status;
            throw erro;
        }

        return resposta;
    }

    function mensagem(texto, tipo = "") {
        el("ei2-image-status").textContent = texto;
        el("ei2-image-status").dataset.tipo = tipo;
    }

    function limparPreview() {
        if (previewUrl) URL.revokeObjectURL(previewUrl);

        previewUrl = null;
        arquivoSelecionado = null;
        imagemRecorte = null;
        credencialRecorte = null;
        geracaoRecorte++;
        el('ei9-crop-controls').hidden=true;

        const preview = el("ei2-image-preview");
        preview.getContext("2d").clearRect(0,0,preview.width,preview.height);
        el("ei2-image-preview").hidden = true;
        el("ei2-image-input").value = "";
        el("ei2-image-save").disabled = true;
    }

    // V47: manter imagem anterior ate a nova estar pronta; uma consulta por tipo.
    let geracaoImagem = 0;
    let sessaoImagem = token();
    function limparImagensV47() {
        document.querySelectorAll('.ei2-custom-image').forEach(img => img.remove());
    }
    function sessaoValidaV47(credencial, geracao) {
        return Boolean(credencial) && credencial === token() && geracao === geracaoImagem;
    }
    window.addEventListener('storage', () => {
        if (sessaoImagem !== token()) {
            sessaoImagem = token();
            geracaoImagem++;
            perfil = null;
            limparImagensV47();
            const modal = el('ei2-image-dialog');
            const confirmacao = el('ei2-image-confirm-remove');
            if (confirmacao?.open) confirmacao.close();
            if (modal?.open && !ocupado) modal.close();
        }
    });

    async function mostrarImagem(elementos, tipo, dados, credencial, geracao) {
        if (!elementos.length || !sessaoValidaV47(credencial, geracao)) return;
        const campo = tipo === 'perfil' ? 'foto_perfil' : 'foto_capa';
        if (!dados[campo]) {
            elementos.forEach(elemento => elemento.querySelector('.ei2-custom-image')?.remove());
            return;
        }
        let resposta;
        try {
            resposta = await requisicao(`/api/social/candidatos/${dados.id_candidato}/imagens/${tipo}`);
        } catch (erro) {
            if (sessaoValidaV47(credencial, geracao) && [401,403,404].includes(erro.status)) {
                elementos.forEach(elemento => elemento.querySelector('.ei2-custom-image')?.remove());
            }
            throw erro;
        }
        const blob = await resposta.blob();
        if (!sessaoValidaV47(credencial, geracao)) return;
        let hash = null;
        if (globalThis.crypto?.subtle) {
            try {
                const digest = await crypto.subtle.digest('SHA-256', await blob.arrayBuffer());
                hash = Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('');
            } catch (_) { /* A imagem continua funcionando sem deduplicacao. */ }
        }
        if (!sessaoValidaV47(credencial, geracao)) return;
        const destinos = elementos.filter(elemento => {
            const anterior = elemento.querySelector('.ei2-custom-image');
            return !hash || anterior?.dataset.v47ImageHash !== hash;
        });
        if (!destinos.length) return;
        const url = URL.createObjectURL(blob);
        try {
            const novas = await Promise.all(destinos.map(async elemento => {
                const imagem = document.createElement('img');
                imagem.className = 'ei2-custom-image';
                imagem.alt = '';
                if (hash) imagem.dataset.v47ImageHash = hash;
                const carregada = new Promise((resolve, reject) => {
                    imagem.onload = resolve;
                    imagem.onerror = reject;
                });
                imagem.src = url;
                await carregada;
                if (typeof imagem.decode === 'function') await imagem.decode();
                return {elemento, imagem};
            }));
            if (!sessaoValidaV47(credencial, geracao)) return;
            novas.forEach(({elemento, imagem}) => {
                if (!elemento.isConnected) return;
                const anterior = elemento.querySelector('.ei2-custom-image');
                if (anterior) anterior.replaceWith(imagem);
                else elemento.prepend(imagem);
            });
        } finally {
            URL.revokeObjectURL(url);
        }
    }

    async function carregar() {
        const credencial = token();
        if (sessaoImagem !== credencial) {
            sessaoImagem = credencial;
            perfil = null;
            limparImagensV47();
        }
        const geracao = ++geracaoImagem;
        let dados;
        try {
            dados = await (await requisicao(API)).json();
        } catch (erro) {
            if (sessaoValidaV47(credencial, geracao) && [401,403,404].includes(erro.status)) {
                perfil = null;
                limparImagensV47();
            }
            throw erro;
        }
        if (!sessaoValidaV47(credencial, geracao)) return;
        perfil = dados;
        const avatar = document.querySelector('#section-perfil .perfil-avatar-lg');
        const capa = document.querySelector('#section-perfil .ei2-profile-cover');
        const avatares = [...new Set([
            avatar,
            document.querySelector('.ei2-sidebar-avatar'),
            document.getElementById('user-avatar')
        ].filter(Boolean))];
        const tarefas = [mostrarImagem(avatares, 'perfil', dados, credencial, geracao)];
        if (capa) tarefas.push(mostrarImagem([capa], 'capa', dados, credencial, geracao));
        await Promise.allSettled(tarefas);
    }

    function bloqueio(valor) {
        ocupado = valor;

        el("ei2-image-input").disabled = valor;
        el("ei2-image-close").disabled = valor;
        el("ei2-image-remove").disabled = valor;
        el('ei9-crop-current').disabled=valor;
        el('ei9-crop-controls').disabled=valor;
        el("ei2-image-save").disabled =
            valor || !arquivoSelecionado;
    }

    function sessaoModalValida() {
        return Boolean(credencialModal) && credencialModal === token();
    }

    function abrir(tipo) {
        if (ocupado || el('ei2-image-dialog').open) return;
        credencialModal = token();
        if (!credencialModal) return;
        tipoAtual = tipo;

        limparPreview();
        mensagem("");

        el("ei2-image-title").textContent =
            tipo === "perfil"
                ? "Editar foto de perfil"
                : "Editar foto de capa";

        el("ei2-image-preview").dataset.tipo = tipo;

        el("ei2-image-remove").hidden =
            !perfil?.[tipo === "perfil" ? "foto_perfil" : "foto_capa"];

        el('ei9-crop-current').hidden=el('ei2-image-remove').hidden;
        el("ei2-image-dialog").showModal();
    }

    async function salvar() {
        if (ocupado || !arquivoSelecionado) return;
        if (!sessaoModalValida() || !credencialRecorte || credencialRecorte !== token()) {
            limparPreview();
            mensagem('Sessão alterada. Selecione a imagem novamente.', 'erro');
            return;
        }

        bloqueio(true);
        mensagem("Salvando imagem...");

        try {
            const form = new FormData();
            const credencial=token();
            const blob=await exportarRecorte();
            if (credencial!==token()) throw new Error('Sessão alterada. Selecione a imagem novamente.');
            form.append("arquivo", blob, tipoAtual+'.jpg');

            await requisicao(`${API}/${tipoAtual}`, {
                method: "POST",
                body: form
            });

            if (!sessaoModalValida()) return;
            await carregar();
            if (!sessaoModalValida()) return;

            el("ei2-image-remove").hidden = false;

            limparPreview();
            mensagem("Imagem atualizada com sucesso.", "sucesso");

        } catch (erro) {
            mensagem(erro.message, "erro");

        } finally {
            bloqueio(false);
            if (!sessaoModalValida() && el('ei2-image-dialog').open) el('ei2-image-dialog').close();
        }
    }

    async function remover() {
        if (ocupado) return;
        if (!sessaoModalValida()) { el('ei2-image-dialog').close(); return; }

        if (!el("ei2-image-confirm-remove").open) {
            el("ei2-image-confirm-remove").showModal();
            return;
        }
    }

    async function confirmarRemocao() {
        if (ocupado || !el('ei2-image-confirm-remove').open) return;
        if (!sessaoModalValida()) {
            el('ei2-image-confirm-remove').close();
            el('ei2-image-dialog').close();
            return;
        }

        el("ei2-image-confirm-remove").close();

        bloqueio(true);

        try {
            await requisicao(`${API}/${tipoAtual}`, {
                method: "DELETE"
            });

            if (!sessaoModalValida()) return;
            await carregar();
            if (!sessaoModalValida()) return;
            limparPreview();

            el("ei2-image-remove").hidden = true;

            mensagem("Imagem removida com sucesso.", "sucesso");

        } catch (erro) {
            mensagem(erro.message, "erro");

        } finally {
            bloqueio(false);
            if (!sessaoModalValida() && el('ei2-image-dialog').open) el('ei2-image-dialog').close();
        }
    }

    function iniciar() {
        const avatar = document.querySelector(
            "#section-perfil .perfil-avatar-lg"
        );

        const capa = document.querySelector(
            "#section-perfil .ei2-profile-cover"
        );

        if (!avatar || !capa) return;

        avatar.removeAttribute("aria-hidden");

        function adicionarBotao(elemento, tipo) {
            const botao = document.createElement("button");

            botao.type = "button";
            botao.className = "ei2-image-edit-button";

            botao.setAttribute(
                "aria-label",
                tipo === "perfil"
                    ? "Editar foto de perfil"
                    : "Editar foto de capa"
            );

            botao.title = botao.getAttribute("aria-label");
            botao.innerHTML = '<i class="bi bi-camera" aria-hidden="true"></i>';
            botao.onclick = () => abrir(tipo);

            elemento.append(botao);
        }

        adicionarBotao(avatar, "perfil");
        adicionarBotao(capa, "capa");

        const modal = document.createElement("dialog");

        modal.id = "ei2-image-dialog";
        modal.className = "ei2-image-dialog";
        modal.setAttribute("aria-labelledby", "ei2-image-title");

        modal.innerHTML = `
            <h3 id="ei2-image-title"></h3>
            <p>Personalize sua identidade profissional.</p>

            <canvas id="ei2-image-preview" role="img" aria-label="Prévia do recorte" hidden></canvas>
            <fieldset id="ei9-crop-controls" hidden>
                <legend>Ajustar enquadramento</legend>
                <label>Zoom <input id="ei9-crop-zoom" type="range" min="1" max="4" step="0.05" value="1"></label>
                <label>Horizontal <input id="ei9-crop-x" type="range" min="0" max="100" value="50"></label>
                <label>Vertical <input id="ei9-crop-y" type="range" min="0" max="100" value="50"></label>
            </fieldset>
            <button type="button" id="ei9-crop-current" class="btn btn-secondary" hidden>Reenquadrar imagem atual</button>

            <label class="ei2-image-picker" for="ei2-image-input">
                <i class="bi bi-cloud-arrow-up"></i>
                Selecionar imagem
            </label>

            <input id="ei2-image-input" type="file"
                accept="image/jpeg,image/png,image/webp">

            <small>JPG, PNG ou WebP. At\u00e9 5 MB.</small>

            <p id="ei2-image-status" role="status"></p>

            <div class="ei2-image-actions">
                <button type="button" id="ei2-image-close">
                    Fechar
                </button>

                <button type="button" id="ei2-image-save"
                    class="btn btn-primary" disabled>
                    Salvar imagem
                </button>
            </div>

            <button type="button" id="ei2-image-remove">
                Remover imagem atual
            </button>
        `;

        document.body.append(modal);

        const confirmacao = document.createElement("dialog");

        confirmacao.id = "ei2-image-confirm-remove";
        confirmacao.className = "ei2-image-dialog";

        confirmacao.innerHTML = `
            <h3>Remover imagem?</h3>
            <p>A apar\u00eancia padr\u00e3o ser\u00e1 restaurada.</p>

            <div class="ei2-image-actions">
                <button type="button" id="ei2-image-cancel-remove">
                    Cancelar
                </button>
                <button type="button" id="ei2-image-confirm-delete">
                    Remover
                </button>
            </div>
        `;

        document.body.append(confirmacao);

        el("ei2-image-input").onchange = async event => {
            if (!sessaoModalValida()) { modal.close(); return; }
            const arquivo=event.target.files[0];
            limparPreview(); mensagem('');
            if (!arquivo) return;
            const g=geracaoRecorte, credencial=token();
            try { await prepararRecorte(arquivo,g,credencial); }
            catch (erro) { if(g===geracaoRecorte) mensagem(erro.message,'erro'); }
        };
        for (const id of ['ei9-crop-zoom','ei9-crop-x','ei9-crop-y']) el(id).addEventListener('input',desenharRecorte);
        el('ei9-crop-current').onclick=async()=>{
            if(ocupado || !perfil) return;
            if (!sessaoModalValida()) { modal.close(); return; }
            limparPreview(); const g=geracaoRecorte, credencial=token(); const tipo=tipoAtual;
            mensagem('Carregando imagem...');
            try {
                const resposta=await requisicao(`/api/social/candidatos/${perfil.id_candidato}/imagens/${tipo}`);
                const blob=await resposta.blob();
                await prepararRecorte(blob,g,credencial);
                if(g===geracaoRecorte) mensagem('');
            } catch(erro) { if(g===geracaoRecorte) mensagem(erro.message,'erro'); }
        };

        el("ei2-image-save").onclick = salvar;
        el("ei2-image-remove").onclick = remover;

        el("ei2-image-close").onclick = () => modal.close();

        el("ei2-image-cancel-remove").onclick =
            () => confirmacao.close();

        el("ei2-image-confirm-delete").onclick =
            confirmarRemocao;

        modal.addEventListener("cancel", event => {
            if (ocupado) event.preventDefault();
        });

        modal.addEventListener("close", () => { credencialModal = null; limparPreview(); });

        carregar().catch(erro => {
            console.warn("Imagens de perfil:", erro.message);
        });
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", iniciar);
    } else {
        iniciar();
    }
})();
