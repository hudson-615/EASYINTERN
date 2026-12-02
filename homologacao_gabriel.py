
from playwright.sync_api import sync_playwright
from getpass import getpass
from pathlib import Path

BASE = "http://127.0.0.1:8000"
saida = Path("homologacao_gabriel")
saida.mkdir(exist_ok=True)

import os
import secrets
from uuid import uuid4
from usuarios.routes import cadastrar_candidato
from usuarios.schemas import CandidatoCadastro

if os.getenv("DB_HOST") not in (
    "localhost", "127.0.0.1", "::1"
):
    raise SystemExit("Homologacao permitida somente no banco local.")

email = "demo.homologacao." + uuid4().hex[:10] + "@example.com"
senha = "EasyIntern9A!" + secrets.token_hex(8)

cadastrar_candidato(
    CandidatoCadastro(
        nome_completo="Candidato Homologacao",
        email=email,
        password=senha,
        nivel="estagiario"
    )
)

print("CONTA DE TESTE CRIADA:", email)
print("Iniciando homologacao automatica...")


resultados = {}

with sync_playwright() as pw:
    navegador = pw.chromium.launch(headless=False, slow_mo=80)
    pagina = navegador.new_page(
        viewport={"width": 1440, "height": 900}
    )

    pagina.goto(BASE + "/auth")

    try:
        pagina.locator('#login-email').fill(email)
        pagina.locator('#login-password').fill(senha)
        pagina.locator('#btn-login').click()

        pagina.wait_for_url("**/dashboard/**", timeout=20000)
    except Exception:
        raise RuntimeError("Falha no login automatico.")

    pagina.goto(BASE + "/dashboard/candidato?secao=perfil")


    from time import perf_counter

    erros_js = []

    pagina.on(
        "pageerror",
        lambda erro: erros_js.append(str(erro))
    )

    import sys

    filtros = sys.argv[1:]

    def testar(nome, funcao):
        if filtros and not any(
            filtro.lower() in nome.lower()
            for filtro in filtros
        ):
            print("IGNORADO:", nome)
            return

        inicio = perf_counter()
        erros_js.clear()

        print("\nEXECUTANDO:", nome, flush=True)

        try:
            funcao()

            assert not erros_js, (
                "Erros JavaScript: " + str(erros_js)
            )

            resultados[nome] = "APROVADO"

        except Exception as exc:
            resultados[nome] = "FALHOU"
            print("ERRO:", repr(exc))

            try:
                pagina.screenshot(
                    path=str(saida / ("FALHA_" + nome + ".png"))
                )
            except Exception as erro:
                print("Falha ao capturar evidencia:", erro)

        finally:
            duracao = round(perf_counter() - inicio, 2)

            print(
                nome,
                resultados[nome],
                "-",
                duracao,
                "segundos",
                flush=True
            )

            try:
                pagina.screenshot(
                    path=str(saida / (nome + ".png"))
                )
            except Exception as erro:
                print("Captura indisponivel:", erro)

    def categorias():
        campo = pagina.locator("#ei-categoria-habilidade")
        campo.wait_for(state="visible")

        for valor in ["Hard Skills", "Soft Skills", "Language"]:
            campo.select_option(valor)
            pagina.wait_for_function(
                "document.querySelector('#ei-habilidade-catalogo').options.length > 1"
            )

        campo.select_option("Language")

        assert pagina.locator(
            "#ei-habilidade-catalogo option"
        ).count() >= 2

    def privacidade():
        campo = pagina.locator("#ei-perfil-visibilidade")
        campo.wait_for(state="visible")
        pagina.wait_for_function(
            "!document.querySelector('#ei-perfil-visibilidade').disabled"
        )

        original = campo.input_value()
        novo = "false" if original == "true" else "true"

        try:
            with pagina.expect_response(
                lambda r: "/meu-perfil/visibilidade" in r.url
                and r.request.method == "PATCH"
            ) as resposta:
                campo.select_option(novo)

            assert resposta.value.ok

            pagina.reload()

            pagina.wait_for_function(
                "!document.querySelector('#ei-perfil-visibilidade').disabled"
            )

            assert campo.input_value() == novo

        finally:
            if campo.input_value() != original:
                with pagina.expect_response(
                    lambda r: "/meu-perfil/visibilidade" in r.url
                    and r.request.method == "PATCH"
                ):
                    campo.select_option(original)

    def chat():
        pagina.locator("#ei-ai-launch").click()
        painel = pagina.locator("#ei-ai-panel")
        painel.wait_for(state="visible")

        pagina.locator("#ei-ai-input").fill(
            "De uma dica curta para entrevista."
        )

        with pagina.expect_response(
            lambda r: "/candidato/ia/chat" in r.url,
            timeout=140000
        ) as resposta:
            pagina.locator("#ei-ai-send").click()

        assert resposta.value.ok

        pagina.wait_for_function(
            "document.querySelectorAll('#ei-ai-log p[data-role=user]').length > 0"
        )

        pagina.screenshot(
            path=str(saida / "chat_resposta.png")
        )

        pagina.locator("#ei-ai-close").click()
        painel.wait_for(state="hidden")

    def mobile():
        pagina.set_viewport_size({"width":390,"height":844})
        pagina.locator("#ei-ai-launch").click()
        painel = pagina.locator("#ei-ai-panel")
        painel.wait_for(state="visible")
        box = painel.bounding_box()

        assert box
        assert box["x"] >= 0
        assert box["x"] + box["width"] <= 391

        pagina.screenshot(
            path=str(saida / "eazy_mobile.png")
        )

        pagina.locator("#ei-ai-close").click()


    def idioma_persistencia():
        pagina.goto(BASE + "/dashboard/candidato?secao=perfil")

        categoria = pagina.locator("#ei-categoria-habilidade")
        categoria.wait_for(state="visible")

        categoria.select_option("Language")

        idioma = pagina.locator("#ei-habilidade-catalogo")
        nivel = pagina.locator("#ei-nivel-habilidade")

        pagina.wait_for_function(
            "document.querySelector('#ei-habilidade-catalogo').options.length > 1"
        )

        idioma.select_option(index=1)
        nome = idioma.locator("option:checked").inner_text()

        nivel.select_option(index=2)

        nivel_escolhido = nivel.input_value()

        with pagina.expect_response(
            lambda r: "/candidato/habilidades" in r.url
            and r.request.method == "POST"
        ) as resposta:
            pagina.locator("#ei-form-habilidade button").click()

        assert resposta.value.ok

        pagina.reload()

        grupo = pagina.locator(
            '#ei-lista-habilidades [aria-label="Language"]'
        )

        grupo.wait_for(state="visible")
        assert nome in grupo.inner_text()

        linha = grupo.locator(".ei-education-row").filter(
            has_text=nome
        ).first

        assert linha.locator("select").input_value() == nivel_escolhido

        print("IDIOMA E NIVEL PERSISTIDOS:", nome, nivel_escolhido)

    def formacoes():
        pagina.goto(BASE + "/dashboard/candidato?secao=perfil")

        campo = pagina.locator("#ei-formacao-catalogo")
        campo.wait_for(state="visible")

        pagina.wait_for_function(
            "document.querySelector('#ei-formacao-catalogo').options.length > 1"
        )

        campo.select_option(index=1)

        pagina.locator("#ei-status-formacao").select_option(
            label="Cursando"
        )

        pagina.locator("#ei-semestre-formacao").fill("2")

        with pagina.expect_response(
            lambda r: "/candidato/formacoes" in r.url
            and r.request.method == "POST"
        ) as resposta:
            pagina.locator("#ei-form-formacao button").click()

        assert resposta.value.ok

        mensagem = pagina.locator("#ei-perfil-educacao-status")

        pagina.wait_for_function(
            "document.querySelector('#ei-perfil-educacao-status').textContent.toLowerCase().includes('forma')"
        )

        print("CONFIRMACAO:", mensagem.inner_text())

        pagina.reload()

        lista = pagina.locator("#ei-lista-formacoes")

        lista.locator("form").first.wait_for(state="visible")

        semestre = lista.locator('input[type="number"]').first

        assert semestre.input_value() == "2"

        print("FORMACAO PERSISTIDA NO NAVEGADOR.")



    def abrir_acessibilidade():
        pagina.goto(
            BASE + "/dashboard/candidato?secao=configuracoes"
        )
        pagina.locator(
            '[data-es-tab="acessibilidade"]'
        ).click()

        pagina.locator("#ei-a11y-size").wait_for(
            state="visible"
        )

    def restaurar_acessibilidade():
        abrir_acessibilidade()
        pagina.locator("#ei-a11y-reset").click()

        assert pagina.locator(
            "#ei-a11y-size"
        ).input_value() == "100"

        assert not pagina.locator(
            "#ei-a11y-contrast"
        ).is_checked()

        assert not pagina.locator(
            "#ei-a11y-motion"
        ).is_checked()

    def acessibilidade():
        pagina.set_viewport_size(
            {"width":1440,"height":900}
        )

        abrir_acessibilidade()

        tema_original = pagina.evaluate(
            "() => document.body.dataset.theme || ''"
        )

        try:
            pagina.locator("#ei-a11y-size").select_option("125")
            pagina.locator("#ei-a11y-contrast").check()
            pagina.locator("#ei-a11y-motion").check()

            pagina.goto(
                BASE + "/dashboard/candidato?secao=perfil"
            )

            assert pagina.locator("html").get_attribute(
                "data-ei-size"
            ) == "125"

            assert pagina.locator("html").get_attribute(
                "data-ei-contrast"
            ) is not None

            assert pagina.evaluate(
                "() => document.body.dataset.theme || ''"
            ) == tema_original

            pagina.locator("#ei-ai-launch").click()

            painel = pagina.locator("#ei-ai-panel")
            painel.wait_for(state="visible")

            caixa = painel.bounding_box()

            assert caixa
            assert caixa["x"] >= -1
            assert caixa["y"] >= -1
            assert caixa["x"] + caixa["width"] <= 1441
            assert caixa["y"] + caixa["height"] <= 901

            pagina.locator("#ei-ai-input").fill(
                "Teste de acessibilidade"
            )

            pagina.screenshot(
                path=str(saida / "alto_contraste_125.png")
            )

            pagina.locator("#ei-ai-close").click()
            painel.wait_for(state="hidden")

        finally:
            restaurar_acessibilidade()

        print("ACESSIBILIDADE REAL APROVADA.")
        print("TEMA ORIGINAL PRESERVADO.")

    def atualizar_formacao_real():
        pagina.goto(BASE + "/dashboard/candidato?secao=perfil")

        form = pagina.locator("#ei-lista-formacoes form").first
        form.wait_for(state="visible")

        semestre = form.locator('input[type="number"]').first
        semestre.fill("3")

        with pagina.expect_response(
            lambda r: "/candidato/formacoes/" in r.url
            and r.request.method in ("PATCH", "PUT")
        ) as resposta:
            form.get_by_role("button", name="Atualizar").click()

        assert resposta.value.ok

        pagina.wait_for_function(
            """() => document.querySelector(
                '#ei-perfil-educacao-status'
            ).textContent.toLowerCase().includes('atualizada')"""
        )

        print("CONFIRMACAO DE ATUALIZACAO APROVADA.")

        pagina.reload()

        campo = pagina.locator(
            '#ei-lista-formacoes form input[type="number"]'
        ).first

        campo.wait_for(state="visible")
        assert campo.input_value() == "3"

        print("ATUALIZACAO PERSISTIDA.")



    def acessibilidade_persistencia():
        pagina.set_viewport_size(
            {"width":1440,"height":900}
        )

        abrir_acessibilidade()

        try:
            pagina.locator("#ei-a11y-size").select_option("125")
            pagina.locator("#ei-a11y-contrast").check()
            pagina.locator("#ei-a11y-motion").check()
            pagina.locator("#ei-a11y-colors").select_option("rg")

            menu = pagina.locator("#btn-menu-toggle")
            sidebar = pagina.locator("#dash-sidebar")

            if menu.is_visible():
                classes = sidebar.get_attribute("class") or ""

                if "is-open" not in classes:
                    menu.click()

            sair = pagina.locator("#btn-logout")

            sair.scroll_into_view_if_needed(
                timeout=5000
            )

            # Clique real: nao utilizar force ou evaluate.
            try:
                sair.click(timeout=5000)
            except Exception:
                print("DIAGNOSTICO DA INTERFACE:")
                print(pagina.evaluate("""() => {
                    const dados = {
                        viewport: {
                            width: innerWidth,
                            height: innerHeight
                        }
                    };

                    for (const id of [
                        'dash-sidebar',
                        'btn-logout',
                        'btn-menu-toggle'
                    ]) {
                        const el = document.getElementById(id);
                        if (!el) continue;

                        const r = el.getBoundingClientRect();
                        const c = getComputedStyle(el);

                        dados[id] = {
                            x: r.x,
                            y: r.y,
                            width: r.width,
                            height: r.height,
                            minHeight: c.minHeight,
                            maxHeight: c.maxHeight,
                            transform: c.transform,
                            overflow: c.overflow,
                            classes: el.className
                        };
                    }

                    return dados;
                }"""))

                pagina.screenshot(
                    path=str(saida / "diagnostico_logout.png")
                )
                raise

            modal = pagina.locator("#ei2-logout-dialog")
            modal.wait_for(state="visible", timeout=5000)

            modal.locator('button[value="cancel"]').click()

            modal.wait_for(state="hidden")

            assert "/dashboard/" in pagina.url

            print("CANCELAMENTO DO LOGOUT APROVADO.")

            sair.click(timeout=8000)

            modal.wait_for(state="visible")

            modal.locator('button[value="logout"]').click()


            pagina.wait_for_url("**/auth**", timeout=15000)

            assert pagina.evaluate(
                "() => !localStorage.getItem('easyintern_token') "
                "&& !localStorage.getItem('ag_token')"
            )

            pagina.locator("#login-email").fill(email)
            pagina.locator("#login-password").fill(senha)
            pagina.locator("#btn-login").click()

            pagina.wait_for_url(
                "**/dashboard/**", timeout=20000
            )

            abrir_acessibilidade()

            assert pagina.locator(
                "#ei-a11y-size"
            ).input_value() == "125"

            assert pagina.locator(
                "#ei-a11y-colors"
            ).input_value() == "rg"

            assert pagina.locator(
                "#ei-a11y-contrast"
            ).is_checked()

            assert pagina.locator(
                "#ei-a11y-motion"
            ).is_checked()

            pagina.screenshot(
                path=str(saida / "persistencia_acessibilidade.png")
            )

            print("LOGOUT REAL APROVADO.")
            print("PREFERENCIAS RESTAURADAS APOS LOGIN.")

        finally:
            if "/dashboard/" in pagina.url:
                restaurar_acessibilidade()

    def feedback_interface():
        pagina.goto(BASE + "/dashboard/candidato?secao=candidaturas")

        botao = pagina.locator("[data-ai-feedback]").first

        # A conta nova ainda pode nao possuir candidaturas.
        if botao.count() == 0:
            from contextlib import closing
            from database.connection import conectar

            with closing(conectar()) as conn:
                with closing(conn.cursor(dictionary=True)) as cur:
                    cur.execute(
                        "SELECT c.id_candidato FROM candidatos c "
                        "JOIN usuarios u ON u.id_usuario=c.id_usuario "
                        "WHERE u.email=%s",
                        (email,)
                    )

                    candidato = cur.fetchone()

                    assert candidato

                    cur.execute(
                        "SELECT v.id_vaga FROM vagas v "
                        "JOIN empresas e ON e.id_empresa=v.id_empresa "
                        "JOIN usuarios u ON u.id_usuario=e.id_usuario "
                        "WHERE u.email LIKE 'demo.empresa%@example.com' "
                        "AND EXISTS (SELECT 1 FROM vaga_tags vt "
                        "WHERE vt.id_vaga=v.id_vaga) LIMIT 1"
                    )

                    vaga = cur.fetchone()

                    assert vaga, "Nenhuma vaga ficticia disponivel."

                    cur.execute(
                        "INSERT INTO candidaturas "
                        "(id_candidato,id_vaga,status) "
                        "VALUES (%s,%s,'pendente')",
                        (candidato["id_candidato"], vaga["id_vaga"])
                    )

                    conn.commit()

            pagina.reload()

        botao.wait_for(state="attached")

        if not botao.is_visible():
            botao.evaluate(
                """el => {
                    const details = el.closest('details');
                    if(details) details.open = true;
                }"""
            )

        with pagina.expect_response(
            lambda r: "/candidato/ia/feedback/" in r.url
            and r.request.method == "POST",
            timeout=140000
        ) as resposta:
            botao.click()

        assert resposta.value.ok

        dados = resposta.value.json()

        assert dados["resposta"].strip()
        assert "resumo_objetivo" in dados
        assert "aviso" in dados

        pagina.locator("#ei-ai-log").get_by_text(
            "RESULTADO OBJETIVO", exact=False
        ).wait_for(state="visible")

        pagina.locator("#ei-ai-log").get_by_text(
            "ORIENTACOES DA IA:", exact=True
        ).wait_for(state="visible")

        pagina.screenshot(
            path=str(saida / "feedback_real.png")
        )

        pagina.locator("#ei-ai-close").click()

        print("FEEDBACK REAL NA INTERFACE APROVADO.")

    testar("BUG-014_categorias", categorias)
    testar("EXTRA-G02_idiomas", idioma_persistencia)
    testar("BUG-018_formacoes", formacoes)
    testar("BUG-031_privacidade", privacidade)
    testar("BUG-034_chat", chat)
    testar("BUG-034_mobile", mobile)
    testar("BUG-033_feedback", feedback_interface)
    testar("BUG-044_acessibilidade", acessibilidade)
    testar("BUG-017_atualizacao", atualizar_formacao_real)
    testar("BUG-043_persistencia", acessibilidade_persistencia)

    navegador.close()

print("\n========== HOMOLOGACAO ==========")

for nome, resultado in resultados.items():
    print(nome, resultado)

print(
    "TOTAL:",
    sum(v == "APROVADO" for v in resultados.values()),
    "/",
    len(resultados)
)

print("Capturas salvas em:", saida)

if any(v != "APROVADO" for v in resultados.values()):
    raise SystemExit(1)
