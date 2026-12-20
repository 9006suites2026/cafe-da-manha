"use strict";
// =====================================================================
//  Efeitos visuais (só aparência — nenhuma regra do café mora aqui)
// =====================================================================
(() => {
  const semMovimento = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const $ = id => document.getElementById(id);

  // ---------- ondinha ao clicar nos botões ----------
  document.addEventListener("pointerdown", e => {
    const b = e.target.closest(".btn");
    if (!b || b.disabled || semMovimento) return;
    const r = b.getBoundingClientRect(), d = Math.max(r.width, r.height);
    const s = document.createElement("span");
    s.className = "ripple";
    s.style.width = s.style.height = d + "px";
    s.style.left = (e.clientX - r.left - d / 2) + "px";
    s.style.top = (e.clientY - r.top - d / 2) + "px";
    b.appendChild(s);
    setTimeout(() => s.remove(), 450);
  });

  // ---------- marcador dourado que desliza entre as abas ----------
  const nav = document.querySelector("header nav");
  if (nav) {
    const ind = document.createElement("span");
    ind.className = "nav-ind";
    nav.prepend(ind);
    nav.classList.add("com-ind");
    const mover = () => {
      const a = nav.querySelector("button.active");
      if (!a) { ind.style.width = "0"; return; }
      ind.style.width = a.offsetWidth + "px";
      ind.style.height = a.offsetHeight + "px";
      ind.style.transform = `translate(${a.offsetLeft}px, ${a.offsetTop}px)`;
    };
    nav.addEventListener("click", () => requestAnimationFrame(mover));
    window.addEventListener("resize", mover);
    new MutationObserver(mover).observe(nav, { subtree: true, attributes: true, attributeFilter: ["class", "hidden"] });
    mover();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(mover);
  }

  // ---------- topo fica mais fino ao rolar ----------
  const header = document.querySelector("header");
  // Afinar o topo diminui a página uns 10px e o navegador corrige a rolagem; com um limite só,
  // isso fazia o topo afinar/engordar sem parar (tremendo) perto do início da página.
  // Por isso: afina depois de 60px e só volta ao normal abaixo de 4px.
  const rolar = () => {
    if (!header) return;
    const y = window.scrollY, fino = header.classList.contains("rolou");
    if (!fino && y > 60) header.classList.add("rolou");
    else if (fino && y < 4) header.classList.remove("rolou");
  };
  window.addEventListener("scroll", rolar, { passive: true });
  rolar();

  // ---------- números dos totais sobem contando ----------
  const anteriores = [];
  const contar = (el, de, ate) => {
    if (semMovimento || de === ate) { el.textContent = ate; return; }
    const ini = performance.now(), dur = 400;
    const passo = agora => {
      const p = Math.min(1, (agora - ini) / dur), q = 1 - Math.pow(1 - p, 4);
      el.textContent = Math.round(de + (ate - de) * q);
      if (p < 1 && el.isConnected) requestAnimationFrame(passo);
    };
    requestAnimationFrame(passo);
  };
  const stats = $("stats");
  if (stats) new MutationObserver(() => {
    stats.querySelectorAll(".stat .n").forEach((el, k) => {
      const ate = parseInt(el.textContent, 10);
      if (!Number.isFinite(ate)) return;
      const de = anteriores[k] ?? 0;
      anteriores[k] = ate;
      contar(el, de, ate);
    });
  }).observe(stats, { childList: true });


  // ---------- 1) pulsar pra confirmar + 3) ícone com desfoque ----------
  // o botão fica verde, dá um pulso e troca o ícone por um ✓ (saindo do desfoque); depois volta ao normal
  window.pulsarOk = (btn, texto = "Feito!") => {
    if (!btn) return;
    if (btn._ok) clearTimeout(btn._ok.t); else btn._ok = { html: btn.innerHTML, w: btn.style.minWidth };
    btn.style.minWidth = btn.offsetWidth + "px";   // o botão não muda de largura com o texto novo
    btn.innerHTML = `<svg class="i ico-troca" aria-hidden="true"><use href="#i-ok"/></svg><span class="txt-ok"></span>`;
    btn.querySelector(".txt-ok").textContent = texto;
    btn.classList.remove("confirmou"); void btn.offsetWidth; btn.classList.add("confirmou");
    btn._ok.t = setTimeout(() => {
      const o = btn._ok; btn._ok = null; btn.classList.remove("confirmou"); btn.style.minWidth = o.w;
      if (!btn.querySelector(".txt-ok")) return;          // o sistema já trocou o texto do botão: deixa como está
      btn.innerHTML = o.html;
      const ic = btn.querySelector("svg"); if (ic) ic.classList.add("ico-troca");
    }, 1500);
  };

  // ---------- 4) efeito elástico ----------
  const mola = el => { if (!el || semMovimento) return; el.classList.remove("mola"); void el.offsetWidth; el.classList.add("mola"); };
  document.addEventListener("change", e => { if (e.target.matches('input[type="checkbox"]')) mola(e.target); });

  // ---------- 5) revelar com máscara ao trocar de dia ----------
  const trocouDia = () => requestAnimationFrame(() => {
    mola(document.querySelector("#semana .day.sel"));
    if (semMovimento) return;
    for (const id of ["stats", "listas"]) {
      const el = $(id); if (!el) continue;
      el.classList.remove("revelar"); void el.offsetWidth; el.classList.add("revelar");
      clearTimeout(el._rv); el._rv = setTimeout(() => el.classList.remove("revelar"), 500);
    }
  });
  document.addEventListener("click", e => { if (e.target.closest("#semana [data-dia], #btnPrev, #btnNext, #btnHoje, #btnAmanha, #histPainel [data-hdia]")) trocouDia(); });
  if ($("dia")) $("dia").addEventListener("change", trocouDia);

  // ---------- 6) escurecer o fundo ao arrastar um PDF por cima do sistema ----------
  const arrasto = document.createElement("div");
  arrasto.className = "arrasto"; arrasto.setAttribute("aria-hidden", "true");
  arrasto.innerHTML = `<div class="arrasto-caixa"><svg aria-hidden="true"><use href="#i-pdf"/></svg><b>Solte o PDF aqui</b><small>pensão, previsão de check-in ou controle do período</small></div>`;
  document.body.appendChild(arrasto);
  let camadas = 0;
  const temArquivo = e => [...(e.dataTransfer?.types || [])].includes("Files");
  const fimArrasto = () => { camadas = 0; document.body.classList.remove("arrastando"); };
  window.addEventListener("dragenter", e => {
    if (!temArquivo(e) || ($("login") && !$("login").hidden)) return;
    camadas++;
    const noConsumo = $("tab-consumo")?.classList.contains("active");
    arrasto.querySelector("b").textContent = noConsumo ? "Solte o PDF do consumo" : "Solte o PDF aqui";
    document.body.classList.add("arrastando");
  });
  window.addEventListener("dragleave", e => { if (temArquivo(e) && --camadas <= 0) fimArrasto(); });
  window.addEventListener("drop", fimArrasto, true);
  window.addEventListener("dragend", fimArrasto);

  // ---------- 7) uso frequente: atalhos de teclado na Relação do dia ----------
  // ← → dia anterior/próximo · H hoje · A amanhã · I importar PDF · P imprimir · C copiar p/ WhatsApp
  const teclas = { ArrowLeft: "btnPrev", ArrowRight: "btnNext", h: "btnHoje", a: "btnAmanha", i: "btnImportarPdf", p: "btnImprimirRel", c: "btnCopiar" };
  document.addEventListener("keydown", e => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
    const alvo = e.target;
    if (alvo.closest && alvo.closest("input, textarea, select, [contenteditable], .dlg-fundo")) return;
    if (document.querySelector(".dlg-fundo") || ($("login") && !$("login").hidden)) return;
    if (!$("tab-relacao")?.classList.contains("active")) return;
    const id = teclas[e.key.length === 1 ? e.key.toLowerCase() : e.key];
    const b = id && $(id); if (!b || b.disabled) return;
    e.preventDefault();
    b.classList.remove("tecla"); void b.offsetWidth; b.classList.add("tecla");   // o botão "afunda" como se fosse clicado
    setTimeout(() => b.classList.remove("tecla"), 160);
    b.click();
  });
  // ---------- tela de login ----------
  const login = $("login");
  if (login) {
    const h = new Date().getHours();
    const saud = $("lSaud");
    if (saud) saud.textContent = h < 12 ? "Bom dia" : h < 18 ? "Boa tarde" : "Boa noite";

    // cartão inclina de leve acompanhando o mouse
    const card = $("formLogin");
    if (card && !semMovimento && window.matchMedia("(pointer: fine)").matches) {
      login.addEventListener("pointermove", e => {
        const r = card.getBoundingClientRect();
        const x = (e.clientX - (r.left + r.width / 2)) / window.innerWidth;
        const y = (e.clientY - (r.top + r.height / 2)) / window.innerHeight;
        card.style.transform = `perspective(900px) rotateY(${x * 7}deg) rotateX(${-y * 7}deg)`;
      });
      login.addEventListener("pointerleave", () => { card.style.transform = ""; });
    }

    // senha errada: o cartão "balança"
    const erro = $("lErro");
    if (erro && card) new MutationObserver(() => {
      if (!erro.textContent.trim()) return;
      card.classList.remove("treme"); void card.offsetWidth; card.classList.add("treme");
    }).observe(erro, { childList: true, characterData: true, subtree: true });

    // entrou: o sistema aparece com animação
    new MutationObserver(() => {
      if (!login.hidden) return;
      document.body.classList.remove("revela"); void document.body.offsetWidth;
      document.body.classList.add("revela");
      anteriores.length = 0;
    }).observe(login, { attributes: true, attributeFilter: ["hidden"] });
  }
})();
