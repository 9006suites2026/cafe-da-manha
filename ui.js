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
    setTimeout(() => s.remove(), 700);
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
    const ini = performance.now(), dur = 900;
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
