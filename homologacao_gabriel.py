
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
    navegador = pw.chromium.launch(headless=False, slow_mo=350)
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

    def testar(nome, funcao):
        try:
            funcao()
            resultados[nome] = "APROVADO"
        except Exception as exc:
            resultados[nome] = "FALHOU"
            print(nome, str(exc))

        pagina.screenshot(
            path=str(saida / (nome + ".png")),
            full_page=True
        )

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


    def acessibilidade():
        pagina.goto(BASE + "/dashboard/candidato?secao=perfil")
        pagina.set_viewport_size({"width":1440,"height":900})

        pagina.evaluate('''() => {
            const root = document.documentElement;
            root.setAttribute('data-ei-contrast', 'true');
            root.setAttribute('data-ei-motion', 'true');
            root.setAttribute('data-ei-size', '125');
        }''')

        pagina.locator("#ei-ai-launch").click()

        painel = pagina.locator("#ei-ai-panel")
        painel.wait_for(state="visible")

        botao = pagina.locator("#ei-ai-close")
        assert botao.is_visible()

        box = painel.bounding_box()
        assert box
        assert box["x"] >= 0
        assert box["y"] >= 0
        assert box["x"] + box["width"] <= 1441
        assert box["y"] + box["height"] <= 901

        pagina.locator("#ei-ai-input").fill(
            "Dicas profissionais"
        )

        pagina.screenshot(
            path=str(saida / "eazy_acessibilidade.png")
        )

        botao.click()
        painel.wait_for(state="hidden")

        pagina.reload()

        print("LAYOUT DO EAZY COM ACESSIBILIDADE APROVADO.")

    testar("BUG-014_categorias", categorias)
    testar("EXTRA-G02_idiomas", idioma_persistencia)
    testar("BUG-018_formacoes", formacoes)
    testar("BUG-031_privacidade", privacidade)
    testar("BUG-034_chat", chat)
    testar("BUG-034_mobile", mobile)
    testar("BUG-044_acessibilidade", acessibilidade)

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
