(() => {
    "use strict";

    const popup = document.getElementById(
        "sinho-welcome-popup"
    );

    if (!popup) return;

    const launch = document.getElementById("ei-ai-launch");
    const panel = document.getElementById("ei-ai-panel");

    const chave = launch
        ? "easyintern.sinho.dashboard.v1"
        : "easyintern.sinho.landing.v1";

    function jaViu() {
        try {
            return sessionStorage.getItem(chave) === "1";
        } catch {
            return false;
        }
    }

    function fechar() {
        popup.hidden = true;

        try {
            sessionStorage.setItem(chave, "1");
        } catch {
            // Continua funcionando sem armazenamento.
        }
    }

    popup.querySelector(".sinho-popup-close")
        .addEventListener("click", fechar);

    const acao = popup.querySelector(".sinho-popup-action");

    if (!launch) {
        acao.textContent = "Comecar minha jornada";
    } else {
        acao.textContent = "Conversar com o Sinho";
    }

    acao.addEventListener("click", () => {
        fechar();

        if (launch) {
            if (!panel || panel.hidden) {
                launch.click();
            }
        } else {
            window.location.href = "/auth";
        }
    });

    if (launch) {
        launch.addEventListener("click", fechar);
    }

    document.addEventListener("keydown", event => {
        if (event.key === "Escape" && !popup.hidden) {
            fechar();
        }
    });

    function paginaInicial() {
        if (!launch) return true;

        const overview = document.getElementById(
            "section-overview"
        );

        return overview && overview.classList.contains("active");
    }

    if (!jaViu() && paginaInicial()) {
        window.setTimeout(() => {
            if (
                !jaViu() &&
                paginaInicial() &&
                (!panel || panel.hidden)
            ) {
                popup.hidden = false;
            }
        }, 1200);
    }

    document.addEventListener("click", event => {
        const alvo = event.target.closest("[data-section]");

        if (
            alvo &&
            alvo.dataset.section !== "overview" &&
            !popup.hidden
        ) {
            fechar();
        }
    });
})();
