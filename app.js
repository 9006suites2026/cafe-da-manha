"use strict";
// =====================================================================
//  CONFIGURAÇÃO DO BANCO (Supabase)
//  Cole a "Project URL" e a chave "Publishable" (ou "anon") do seu projeto.
//  NUNCA cole aqui a chave "secret" / "service_role".
//  Deixando vazio, a página funciona no modo local (dados só neste navegador).
// =====================================================================
const SUPABASE_URL = "https://ljepyqpkpaeghfifafik.supabase.co";
const SUPABASE_KEY = "sb_publishable_sz44cTKPSKpmXHBWuVffWg_rudm3OQi";
// =====================================================================

const CONFIGURADO = !!(SUPABASE_URL && SUPABASE_KEY);
const ONLINE = CONFIGURADO;
const sb = CONFIGURADO && window.supabase ? window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY) : null;

const EMP = { "9006": "9006 Suites", "madero": "Reserva Madero" };
const KEY = "cafe-hotel-v1";
const DEFAULT_ITENS = [
  { nome: "Pão francês", un: "un", adulto: 2, crianca: 1 },
  { nome: "Pão de queijo", un: "un", adulto: 3, crianca: 2 },
  { nome: "Croissant / folhado", un: "un", adulto: 1, crianca: 0.5 },
  { nome: "Bolo (fatias)", un: "fatia", adulto: 1, crianca: 1 },
  { nome: "Presunto", un: "g", adulto: 40, crianca: 20 },
  { nome: "Queijo mussarela", un: "g", adulto: 40, crianca: 20 },
  { nome: "Leite", un: "ml", adulto: 200, crianca: 250 }
];
const DIAS_HISTORICO = 60; // no modo online, carrega reservas com check-out nos últimos 60 dias em diante

// ---------- dados ----------
// historico: { "aaaa-mm-dd": { dados, salvo_em, salvo_por } } — a relação de cada dia como ficou salva
function novoDB() { return { reservas: [], avulsos: {}, historico: {}, marcas: {}, itens: DEFAULT_ITENS.map(x => ({ ...x })), margem: 10 }; }
function lerLocal() {
  try {
    const d = JSON.parse(localStorage.getItem(KEY));
    if (d && Array.isArray(d.reservas)) return Object.assign(novoDB(), d);
  } catch (e) {}
  return null;
}
let db = ONLINE ? novoDB() : (lerLocal() || novoDB());

// ---------- datas ----------
const pad = n => String(n).padStart(2, "0");
const iso = d => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
const toDate = s => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
const addDays = (s, n) => { const d = toDate(s); d.setDate(d.getDate() + n); return iso(d); };
const br = s => s ? s.split("-").reverse().join("/") : "";
const brCurto = s => s.slice(8, 10) + "/" + s.slice(5, 7);
const diaSemana = s => toDate(s).toLocaleDateString("pt-BR", { weekday: "short" }).replace(".", "");
const dataLonga = s => toDate(s).toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "long", year: "numeric" });
function parseData(t) {
  t = String(t || "").trim();
  let m = t.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4})$/);
  if (m) { let y = +m[3]; if (y < 100) y += 2000; return y + "-" + pad(+m[2]) + "-" + pad(+m[1]); }
  m = t.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return m[1] + "-" + m[2] + "-" + m[3];
  return null;
}
const hoje = () => iso(new Date());
let diaSel = addDays(hoje(), 1);

// número seguro para ir ao HTML (dados do banco/backup nunca entram crus na página)
const num = v => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
// Acompanhantes: no banco ficam num texto só ("Ana, João, Bia"); nas telas, um campo por pessoa
const listaAcomp = s => String(s || "").split(/\s*[,;\n]\s*/).map(t => t.trim()).filter(Boolean);
const juntarAcomp = arr => arr.map(t => String(t).trim()).filter(Boolean).join(", ");
// compara nomes ignorando acentos, maiúsculas e espaços extras
const mesmoNome = (a, b) => { const n = s => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase().replace(/\s+/g, " ").trim(); return !!n(a) && n(a) === n(b); };
// acompanhantes sem repetir o titular (e sem nomes duplicados)
const semTitular = (acomp, titular) => listaAcomp(acomp).filter((n, k, arr) => !mesmoNome(n, titular) && arr.findIndex(m => mesmoNome(m, n)) === k);
const acompDe = r => semTitular(r.acompanhante, r.hospede);
// quantos campos mostrar: todos do apto menos o titular (e nunca menos que os nomes já salvos)
const qtdAcomp = (ad, cr, nomes) => Math.min(29, Math.max(num(ad) + num(cr) - 1, nomes.length, 0));
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const $ = id => document.getElementById(id);
const uid = () => (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
function toast(msg, ms = 2400) { const t = $("toast"); t.textContent = msg; t.classList.add("show"); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove("show"), ms); }
// Janela de confirmação no estilo do site (no lugar das caixas cinzas do navegador).
// Devolve uma Promise: true = confirmou, false = cancelou. "digitar" exige digitar uma palavra antes.
function perguntar({ titulo, texto = "", ok = "Confirmar", cancelar = "Cancelar", perigo = false, icone = "pergunta", digitar = "" }) {
  return new Promise(resolve => {
    const fundo = document.createElement("div");
    fundo.className = "dlg-fundo";
    const linhas = String(texto).split("\n").filter(l => l.trim())
      .map(l => /^\s*•/.test(l) ? `<p class="item">${esc(l.replace(/^\s*•\s*/, ""))}</p>` : `<p>${esc(l)}</p>`).join("");
    fundo.innerHTML = `<div class="dlg${perigo ? " perigo" : ""}" role="alertdialog" aria-modal="true" aria-labelledby="dlgTit">
      <div class="dlg-ico"><svg class="i" aria-hidden="true"><use href="#i-${esc(icone)}"/></svg></div>
      <h3 id="dlgTit">${esc(titulo)}</h3>
      ${linhas ? `<div class="dlg-txt">${linhas}</div>` : ""}
      ${digitar ? `<label class="dlg-dig">Para confirmar, digite <b>${esc(digitar)}</b><input autocomplete="off" spellcheck="false" aria-label="Digite ${esc(digitar)}"></label>` : ""}
      <div class="dlg-botoes"><button type="button" class="btn sec" data-r="0">${esc(cancelar)}</button>
        <button type="button" class="btn${perigo ? " perigoso" : ""}" data-r="1">${esc(ok)}</button></div></div>`;
    document.body.appendChild(fundo);
    const inp = fundo.querySelector("input"), bOk = fundo.querySelector('[data-r="1"]'), antes = document.activeElement;
    const confere = () => { if (inp) bOk.disabled = inp.value.trim().toUpperCase() !== digitar.toUpperCase(); };
    let feito = false;
    const fechar = v => {
      if (feito) return; feito = true;
      document.removeEventListener("keydown", tecla, true);
      fundo.classList.add("saindo"); setTimeout(() => fundo.remove(), 220);
      if (antes && antes.focus) antes.focus();
      resolve(v);
    };
    const tecla = e => {
      if (e.key === "Escape") { e.preventDefault(); fechar(false); }
      else if (e.key === "Enter" && !bOk.disabled && (e.target === inp || e.target === bOk || !fundo.contains(e.target))) { e.preventDefault(); fechar(true); }
    };
    document.addEventListener("keydown", tecla, true);
    fundo.addEventListener("click", e => {
      if (e.target === fundo) { fechar(false); return; }
      const b = e.target.closest("[data-r]"); if (b && !b.disabled) fechar(b.dataset.r === "1");
    });
    if (inp) inp.addEventListener("input", confere);
    confere();
    requestAnimationFrame(() => (inp || bOk).focus());
  });
}
function setStatus(tipo, txt) { const s = $("status"); s.className = "status " + tipo; s.textContent = txt; }

// ---------- camada de gravação (local ou Supabase) ----------
const okOuErro = r => { if (r && r.error) throw r.error; return r && r.data; };
// café escolhido à mão pela recepção ("com" / "sem"): vale nos dias seguintes da mesma estadia
const cafeManualOk = v => v === "com" || v === "sem" ? v : "";
// As marcas também ficam numa tabela à parte (cafe_marcas), por empreendimento + reserva + apto:
// assim não se perdem quando a estadia é apagada (ex.: "Excluir relação") e o PDF é importado de novo.
const chaveMarca = (emp, res, apto) => `${emp}|${String(res ?? "").trim()}|${String(apto ?? "").trim()}`;
const objMarcas = () => (db.marcas = db.marcas && typeof db.marcas === "object" && !Array.isArray(db.marcas) ? db.marcas : {});
const marcaDe = (emp, res, apto) => String(res ?? "").trim() ? cafeManualOk(objMarcas()[chaveMarca(emp, res, apto)]) : "";
// atualiza as marcas na memória e devolve só as linhas que mudaram (para gravar no banco)
function marcasMudadas(lista) {
  const m = objMarcas(), agora = new Date().toISOString(), linhas = [];
  for (const r of lista || []) {
    const reserva = String(r.reserva ?? "").trim(), apto = String(r.apto ?? "").trim();
    if (!reserva || !apto || !EMP[r.emp]) continue;
    const k = chaveMarca(r.emp, reserva, apto), v = cafeManualOk(r.cafe_manual);
    if ((m[k] || "") === v) continue;   // nada mudou (tirar uma marca que nem existia também não grava)
    m[k] = v;
    linhas.push({ emp: r.emp, reserva: reserva.slice(0, 30), apto: apto.slice(0, 20), cafe_manual: v, atualizado_em: agora });
  }
  return linhas;
}
// gravar as marcas nunca impede de salvar a reserva (se falhar, fica só o aviso no console)
async function gravarMarcas(linhas) {
  if (!ONLINE || !linhas.length) return;
  try { await upsertEmLotes("cafe_marcas", linhas, { onConflict: "emp,reserva,apto" }); }
  catch (e) { console.error("marcas de café:", e); }
}
const linhaReserva = r => ({ id: r.id, emp: r.emp, apto: String(r.apto), hospede: r.hospede || "", acompanhante: r.acompanhante || "", reserva: String(r.reserva || ""), saida_definida: !saidaIncerta(r),
  conferida: !!r.conferida, conferida_em: r.conferida ? (r.conferida_em || null) : null, conferida_por: r.conferida ? String(r.conferida_por || "").slice(0, 200) : "", cafe_manual: cafeManualOk(r.cafe_manual), adultos: +r.adultos || 0, criancas: +r.criancas || 0, checkin: r.checkin, checkout: r.checkout, cafe: !!r.cafe, obs: r.obs || "" });
const linhasExtras = avulsos => Object.entries(avulsos || {}).flatMap(([dia, emps]) => Object.entries(emps || {}).filter(([emp]) => EMP[emp]).map(([emp, v]) => ({ dia, emp, adultos: +v.a || 0, criancas: +v.c || 0 })));

// Grava: no modo local salva no navegador; no online executa fn (chamadas ao Supabase).
async function gravar(fn) {
  if (!ONLINE) { localStorage.setItem(KEY, JSON.stringify(db)); return true; }
  setStatus("wait", "salvando…");
  try { await fn(); setStatus("ok", "online"); return true; }
  catch (e) {
    console.error(e); setStatus("err", "erro ao salvar");
    toast("Não foi possível salvar no banco: " + (e.message || e), 5000);
    agendarRecarga(); return false;
  }
}
async function upsertEmLotes(tabela, linhas, opts) {
  for (let i = 0; i < linhas.length; i += 500) okOuErro(await sb.from(tabela).upsert(linhas.slice(i, i + 500), opts));
}

const Store = {
  salvarReserva: r => { const m = marcasMudadas([r]); return gravar(async () => { okOuErro(await sb.from("reservas").upsert(linhaReserva(r))); await gravarMarcas(m); }); },
  excluirReserva: id => gravar(async () => okOuErro(await sb.from("reservas").delete().eq("id", id))),
  inserirReservas: lista => { const m = marcasMudadas(lista); return gravar(async () => { await upsertEmLotes("reservas", lista.map(linhaReserva)); await gravarMarcas(m); }); },
  salvarExtra: (dia, emp) => gravar(async () => {
    const v = (db.avulsos[dia] || {})[emp] || {};
    okOuErro(await sb.from("extras").upsert({ dia, emp, adultos: +v.a || 0, criancas: +v.c || 0 }, { onConflict: "dia,emp" }));
  }),
  salvarConfig: () => gravar(async () => okOuErro(await sb.from("config").upsert({ id: 1, itens: db.itens, margem: +db.margem || 0 }))),
  // grava o resultado de uma importação de PDF: atualiza/cria estadias e apaga as encerradas sem noites
  aplicarImportacao: (lista, apagar) => { const m = marcasMudadas(lista); return gravar(async () => {
    await upsertEmLotes("reservas", lista.map(linhaReserva));
    if (apagar.length) okOuErro(await sb.from("reservas").delete().in("id", apagar));
    await gravarMarcas(m);
  }); },
  // excluir a relação de um dia de um empreendimento (e desfazer)
  excluirRelacao: (gravarL, apagar, dia, emp) => gravar(async () => {
    if (gravarL.length) await upsertEmLotes("reservas", gravarL.map(linhaReserva));
    if (apagar.length) okOuErro(await sb.from("reservas").delete().in("id", apagar));
    okOuErro(await sb.from("extras").delete().eq("dia", dia).eq("emp", emp));
  }),
  desfazerExclusao: (originais, criados, extra, dia, emp) => gravar(async () => {
    if (criados.length) okOuErro(await sb.from("reservas").delete().in("id", criados));
    if (originais.length) await upsertEmLotes("reservas", originais.map(linhaReserva));
    if (extra) okOuErro(await sb.from("extras").upsert({ dia, emp, adultos: num(extra.a), criancas: num(extra.c) }, { onConflict: "dia,emp" }));
  }),
  apagarAntigas: lim => gravar(async () => {
    okOuErro(await sb.from("reservas").delete().lt("checkout", lim));
    okOuErro(await sb.from("extras").delete().lt("dia", lim));
  }),
  enviarTudo: d => gravar(async () => {
    await upsertEmLotes("reservas", d.reservas.map(linhaReserva));
    await gravarMarcas(marcasMudadas(d.reservas));
    await upsertEmLotes("extras", linhasExtras(d.avulsos), { onConflict: "dia,emp" });
    if (Array.isArray(d.itens)) okOuErro(await sb.from("config").upsert({ id: 1, itens: d.itens, margem: +d.margem || 0 }));
    const hs = objHist(d.historico);
    const linhasHist = Object.keys(hs).filter(dia => /^\d{4}-\d{2}-\d{2}$/.test(dia) && hs[dia] && typeof hs[dia].dados === "object")
      .map(dia => ({ dia, dados: hs[dia].dados, salvo_em: hs[dia].salvo_em || new Date().toISOString(), salvo_por: String(hs[dia].salvo_por || "").slice(0, 200) }));
    if (linhasHist.length) await upsertEmLotes("historico", linhasHist, { onConflict: "dia" });
  })
};
// histórico só aceita um objeto simples (vem do banco, do navegador ou de um backup)
const objHist = h => h && typeof h === "object" && !Array.isArray(h) ? h : {};
const histDe = dia => { const h = objHist(db.historico); return Object.prototype.hasOwnProperty.call(h, dia) ? h[dia] : null; };

// ---------- carregar do Supabase ----------
// O Supabase devolve no máximo 1000 linhas por consulta: busca em páginas até acabar
async function buscarTudo(montar) {
  const PAG = 1000, out = [];
  for (let de = 0; ; de += PAG) {
    const { data, error } = await montar().range(de, de + PAG - 1);
    if (error) throw error;
    out.push(...data);
    if (data.length < PAG) return out;
  }
}
// Só aceita itens de configuração bem formados (o campo no banco é livre)
const itemValido = i => i && typeof i === "object" && typeof i.nome === "string";
async function carregar() {
  const lim = addDays(hoje(), -DIAS_HISTORICO);
  const [reservas, extras, c] = await Promise.all([
    buscarTudo(() => sb.from("reservas").select("id,emp,apto,reserva,saida_definida,conferida,conferida_em,conferida_por,cafe_manual,hospede,acompanhante,adultos,criancas,checkin,checkout,cafe,obs").gte("checkout", lim).order("checkin").order("id")),
    buscarTudo(() => sb.from("extras").select("dia,emp,adultos,criancas").gte("dia", lim).order("dia").order("emp")),
    sb.from("config").select("itens,margem").eq("id", 1).maybeSingle()
  ]);
  if (c.error) throw c.error;
  db.reservas = reservas;
  db.avulsos = {};
  for (const x of extras) (db.avulsos[x.dia] ||= {})[x.emp] = { a: x.adultos, c: x.criancas };
  if (c.data) {
    if (Array.isArray(c.data.itens)) db.itens = c.data.itens.filter(itemValido).map(i => ({ nome: i.nome, un: String(i.un ?? ""), adulto: num(i.adulto), crianca: num(i.crianca) }));
    db.margem = num(c.data.margem);
  }
  // histórico de hoje em diante (para saber se precisa regravar); os dias passados são buscados quando abertos
  try {
    const hs = await buscarTudo(() => sb.from("historico").select("dia,dados,salvo_em,salvo_por").gte("dia", hoje()).order("dia"));
    db.historico = objHist(db.historico);
    for (const x of hs) db.historico[x.dia] = { dados: x.dados, salvo_em: x.salvo_em, salvo_por: x.salvo_por };
    histPronto = true;
  } catch (err) { console.error("histórico:", err); histPronto = false; }
  // café marcado à mão (separado das estadias); se a tabela não existir ainda, o resto funciona igual
  try {
    const ms = await buscarTudo(() => sb.from("cafe_marcas").select("emp,reserva,apto,cafe_manual").gte("atualizado_em", addDays(hoje(), -180)).order("emp").order("reserva").order("apto"));
    db.marcas = {};
    for (const x of ms) db.marcas[chaveMarca(x.emp, x.reserva, x.apto)] = cafeManualOk(x.cafe_manual);
  } catch (err) { console.error("marcas de café:", err); }
  renderTudo();
}
let recargaTimer = null;
function agendarRecarga() {
  if (!ONLINE || !sessaoAtiva) return;
  clearTimeout(recargaTimer);
  recargaTimer = setTimeout(async () => {
    try { await carregar(); setStatus("ok", "online"); }
    catch (err) { console.error(err); setStatus("err", "sem conexão"); }
  }, 400);
}

// ---------- regra do café ----------
// Toma café na manhã do dia D quem dormiu a noite anterior: check-in < D <= check-out
// A relação lista TODOS os hospedados da noite anterior; só os "com café" entram na contagem.
const hospedado = (r, dia) => r.checkin < dia && dia <= r.checkout;
// Aptos vindos do PDF: o PDF não traz a data de saída. Enquanto ninguém confirmar a saída,
// o check-out guardado é só "o último dia em que apareceu no PDF".
const doPdf = r => String(r.id).startsWith("pdf-");
const saidaIncerta = r => r.saida_definida === false || (r.saida_definida === undefined && doPdf(r));

// Dia que já passou e tem histórico: mostra/imprime o que ficou salvo. Hoje e futuro: dados atuais.
function resumo(dia) {
  const h = dia < hoje() ? histDe(dia) : null;
  if (!h) return resumoAtual(dia);
  const lista = [], av = {}, emps = (h.dados && typeof h.dados.emp === "object" && h.dados.emp) || {};
  for (const k in EMP) {
    const o = emps[k] || {};
    av[k] = { a: num(o.exA), c: num(o.exC) };
    (Array.isArray(o.aptos) ? o.aptos : []).forEach((r, i) => {
      if (!r || typeof r !== "object") return;
      const co = /^\d{4}-\d{2}-\d{2}$/.test(r.checkout) ? r.checkout : "";
      lista.push({ id: `hist-${k}-${i}`, emp: k, apto: String(r.apto ?? ""), reserva: String(r.reserva ?? ""), hospede: String(r.hospede ?? ""),
        acompanhante: String(r.acompanhante ?? ""), adultos: num(r.adultos), criancas: num(r.criancas), cafe: !!r.cafe, obs: String(r.obs ?? ""),
        checkout: co, saida_definida: !!co && r.saida_definida !== false, conferida: !!r.conferida });
    });
  }
  return { ...montarResumo(lista, av), historico: h };
}
function resumoAtual(dia) {
  return montarResumo(db.reservas.filter(r => EMP[r.emp] && hospedado(r, dia)), db.avulsos[dia] || {});
}
function montarResumo(lista, av) {
  const emp = {};
  for (const k in EMP) emp[k] = { adultos: 0, criancas: 0, aptos: [], aptosCafe: 0, semCafe: 0, exA: 0, exC: 0 };
  for (const r of lista) {
    if (emp[r.emp]) {
      const o = emp[r.emp]; o.aptos.push(r);
      if (r.cafe) { o.adultos += +r.adultos || 0; o.criancas += +r.criancas || 0; o.aptosCafe++; }
      else o.semCafe++;
    }
  }
  let A = 0, C = 0;
  for (const k in EMP) {
    const o = emp[k], a = av[k] || {};
    o.exA = +a.a || 0; o.exC = +a.c || 0;
    o.totA = o.adultos + o.exA; o.totC = o.criancas + o.exC; o.tot = o.totA + o.totC;
    A += o.totA; C += o.totC;
    o.aptos.sort((x, y) => String(x.apto).localeCompare(String(y.apto), "pt-BR", { numeric: true }));
  }
  return { emp, A, C, T: A + C };
}

// ---------- histórico da relação (fica salvo; depois que o dia passa, não muda mais) ----------
// "foto" da relação do dia com os dados atuais — o que vai para o histórico
function fotoDia(dia) {
  const res = resumoAtual(dia), emp = {};
  const txt = s => String(s ?? "");
  for (const k in EMP) {
    const o = res.emp[k];
    emp[k] = { exA: o.exA, exC: o.exC, aptos: o.aptos.map(r => ({
      apto: txt(r.apto), reserva: txt(r.reserva), hospede: txt(r.hospede), acompanhante: juntarAcomp(acompDe(r)),
      adultos: num(r.adultos), criancas: num(r.criancas), cafe: !!r.cafe, obs: txt(r.obs),
      checkout: txt(r.checkout), saida_definida: !saidaIncerta(r), conferida: !!r.conferida
    })).sort((a, b) => a.apto.localeCompare(b.apto, "pt-BR", { numeric: true }) || a.reserva.localeCompare(b.reserva) || a.hospede.localeCompare(b.hospede)) };
  }
  return { v: 1, emp };
}
const fotoVazia = f => Object.values(f.emp).every(o => !o.aptos.length && !o.exA && !o.exC);
// texto estável para comparar (o banco devolve as chaves do JSON em outra ordem)
const estavel = v => Array.isArray(v) ? "[" + v.map(estavel).join(",") + "]"
  : v && typeof v === "object" ? "{" + Object.keys(v).sort().map(k => JSON.stringify(k) + ":" + estavel(v[k])).join(",") + "}"
  : JSON.stringify(v ?? null);
let histPronto = !ONLINE, histFalhaAte = 0, histTimer = null;
const histBusca = {};   // dias passados já procurados no banco: "buscando" | "ok" | "nenhum" | "erro"
function agendarHistorico() { clearTimeout(histTimer); histTimer = setTimeout(salvarHistoricoAuto, 2500); }
// grava sozinho a relação de hoje e dos próximos 7 dias sempre que ela muda
async function salvarHistoricoAuto() {
  if (!histPronto || Date.now() < histFalhaAte || (ONLINE && !sessaoAtiva)) return;
  const linhas = [];
  for (let i = 0; i < 8; i++) {
    const dia = addDays(hoje(), i), foto = fotoDia(dia), h = histDe(dia);
    if (h ? estavel(h.dados) === estavel(foto) : fotoVazia(foto)) continue;
    linhas.push({ dia, dados: foto });
  }
  if (linhas.length) await gravarHistorico(linhas, true);
}
async function gravarHistorico(linhas, auto = false) {
  const agora = new Date().toISOString(), por = String(usuarioEmail || "este computador").slice(0, 200);
  const ls = linhas.map(l => ({ dia: l.dia, dados: l.dados, salvo_em: agora, salvo_por: por }));
  if (ONLINE) {
    try { okOuErro(await sb.from("historico").upsert(ls, { onConflict: "dia" })); }
    catch (e) {
      console.error("histórico:", e);
      if (auto) histFalhaAte = Date.now() + 5 * 60000;   // tenta de novo daqui a 5 min
      else toast("Não foi possível salvar no histórico: " + (e.message || e), 5000);
      return false;
    }
  }
  db.historico = objHist(db.historico);
  for (const l of ls) db.historico[l.dia] = { dados: l.dados, salvo_em: l.salvo_em, salvo_por: l.salvo_por };
  if (!ONLINE) localStorage.setItem(KEY, JSON.stringify(db));
  renderHistAviso();
  return true;
}
async function buscarHistoricoDia(dia) {
  histBusca[dia] = "buscando";
  try {
    const { data, error } = await sb.from("historico").select("dia,dados,salvo_em,salvo_por").eq("dia", dia).maybeSingle();
    if (error) throw error;
    if (data) { db.historico = objHist(db.historico); db.historico[dia] = { dados: data.dados, salvo_em: data.salvo_em, salvo_por: data.salvo_por }; }
    histBusca[dia] = data ? "ok" : "nenhum";
  } catch (e) { console.error("histórico:", e); histBusca[dia] = "erro"; }
  if (diaSel === dia) renderRelacao();
}
const quando = t => { const d = new Date(t); return isNaN(d) ? "" : d.toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }); };
const quem = h => h.salvo_por ? ` por ${esc(h.salvo_por)}` : "";
function renderHistAviso() {
  const el = $("histAviso"), dia = diaSel, h = histDe(dia);
  let t = "", ok = false;
  if (dia < hoje()) {
    if (h) { ok = true; t = `<svg class="i" aria-hidden="true"><use href="#i-arquivo"/></svg> <span><b>Relação do histórico</b> — salva em ${quando(h.salvo_em)}${quem(h)}. Ela não muda mais quando as reservas mudam.</span>
      <button class="btn sec" type="button" data-hist="regravar" style="margin-left:auto">Regravar com os dados atuais</button>`; }
    else if (histBusca[dia] === "buscando") t = `<span>Procurando este dia no histórico…</span>`;
    else {
      const tem = resumoAtual(dia).emp, algo = Object.values(tem).some(o => o.aptos.length || o.exA || o.exC);
      t = `⚠ <span>Este dia <b>não tem histórico salvo</b>${histBusca[dia] === "erro" ? " (não consegui consultar o banco)" : ""} — mostrando os dados atuais das reservas, que podem ter mudado.</span>`
        + (algo ? `<button class="btn sec" type="button" data-hist="salvar" style="margin-left:auto"><svg class="i" aria-hidden="true"><use href="#i-arquivo"/></svg>Salvar este dia no histórico</button>` : "");
    }
  } else if (h) { ok = true; t = `<svg class="i" aria-hidden="true"><use href="#i-arquivo"/></svg> <span>Salvo no histórico automaticamente (última atualização ${quando(h.salvo_em)}). Depois que o dia passar, fica guardado assim.</span>`; }
  el.hidden = !t; el.className = "hist-aviso noprint" + (ok ? " ok" : ""); el.innerHTML = t;
}
// lista dos dias guardados
async function abrirPainelHist() {
  const p = $("histPainel");
  if (!p.hidden) { p.hidden = true; return; }
  p.hidden = false; p.innerHTML = `<span class="hint">Carregando o histórico…</span>`;
  let dias = [];
  if (ONLINE) {
    try {
      const { data, error } = await sb.from("historico").select("dia").lte("dia", hoje()).order("dia", { ascending: false }).limit(120);
      if (error) throw error;
      dias = data.map(x => x.dia);
    } catch (e) { console.error(e); p.innerHTML = `<span class="hint">Não consegui abrir o histórico: ${esc(e.message || e)}</span>`; return; }
  } else dias = Object.keys(objHist(db.historico)).filter(d => d <= hoje()).sort().reverse().slice(0, 120);
  dias = dias.filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d));
  p.innerHTML = dias.length
    ? `<b><svg class="i" aria-hidden="true"><use href="#i-hist"/></svg> Dias salvos no histórico</b> <small class="hint">— clique num dia para ver e imprimir a relação</small>
       <div class="dias">${dias.map(d => `<button type="button" data-hdia="${d}">${diaSemana(d)}<b>${br(d)}</b></button>`).join("")}</div>`
    : `<span class="hint">Ainda não há dias no histórico. A relação de cada dia é salva sozinha a partir de agora.</span>`;
}

function pedido(res) {
  const mg = 1 + (+db.margem || 0) / 100;
  return db.itens.filter(i => i.nome && ((+i.adulto || 0) || (+i.crianca || 0)))
    .map(i => ({ nome: i.nome, un: i.un, q: Math.ceil((res.A * (+i.adulto || 0) + res.C * (+i.crianca || 0)) * mg) }));
}
function fmtQ(q, un) {
  const u = String(un || "").toLowerCase();
  if (u === "g" && q >= 1000) return (q / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 2 }) + " kg";
  if (u === "ml" && q >= 1000) return (q / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 2 }) + " L";
  return q.toLocaleString("pt-BR") + " " + (un || "");
}
const pl = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
const pessoas = (a, c) => `${a} adulto${a === 1 ? "" : "s"}${c ? `, ${c} criança${c === 1 ? "" : "s"}` : ""}`;

// ---------- render: relação ----------
function renderRelacao() {
  $("dia").value = diaSel;
  $("diaTitulo").textContent = dataLonga(diaSel);
  const res = resumo(diaSel), hist = !!res.historico;
  if (diaSel < hoje() && !histDe(diaSel) && ONLINE && sessaoAtiva && histBusca[diaSel] === undefined) buscarHistoricoDia(diaSel);
  renderHistAviso();
  agendarHistorico();

  // faixa de 7 dias: a partir de hoje; se o dia aberto estiver fora dela, centraliza nele
  const h0 = hoje(), noFaixa = diaSel >= h0 && diaSel <= addDays(h0, 6);
  const ini = noFaixa ? h0 : addDays(diaSel, -3);
  let w = "";
  for (let i = 0; i < 7; i++) {
    const d = addDays(ini, i), r = resumo(d);
    const nome = d === h0 ? "hoje" : d === addDays(h0, 1) ? "amanhã" : diaSemana(d);
    w += `<div class="day ${d === diaSel ? "sel" : ""}" data-dia="${d}">${nome} ${brCurto(d)}<b>${r.T}</b>pessoas</div>`;
  }
  $("semana").innerHTML = w;

  // cartões: o número grande é o total de pessoas; embaixo, os detalhes em "pílulas"
  const kpi = (n, t, c = "") => `<span class="kpi ${c}"><b>${n}</b>${t}</span>`;
  let s = "", aptosT = 0, semT = 0, exT = 0;
  for (const k in EMP) {
    const o = res.emp[k];
    aptosT += o.aptosCafe; semT += o.semCafe; exT += o.exA + o.exC;
    s += `<div class="stat e${k}"><span class="logo-emp l${k} stat-logo" role="img" aria-label="Logo ${EMP[k]}"></span><div class="lbl">${EMP[k]}</div>
      <div class="n">${o.tot}</div><div class="t">${o.tot === 1 ? "pessoa" : "pessoas"} no café</div>
      <div class="kpis">${kpi(o.totA, o.totA === 1 ? "adulto" : "adultos")}${o.totC ? kpi(o.totC, o.totC === 1 ? "criança" : "crianças") : ""}${kpi(o.aptosCafe, "aptos com café")}${o.semCafe ? kpi(o.semCafe, "sem café", "no") : ""}${o.exA + o.exC ? kpi(o.exA + o.exC, "extras") : ""}</div></div>`;
  }
  s += `<div class="stat"><div class="lbl">Total do café</div><div class="n">${res.T}</div><div class="t">${res.T === 1 ? "pessoa" : "pessoas"} nos dois hotéis</div>
    <div class="kpis">${kpi(res.A, res.A === 1 ? "adulto" : "adultos")}${res.C ? kpi(res.C, res.C === 1 ? "criança" : "crianças") : ""}${kpi(aptosT, "aptos com café")}${semT ? kpi(semT, "sem café", "no") : ""}${exT ? kpi(exT, "extras") : ""}</div></div>`;
  $("stats").innerHTML = s;

  // não redesenha as listas enquanto alguém digita um extra (evita perder o que está digitando)
  const foco = document.activeElement;
  if (!(foco && foco.dataset && foco.dataset.ex)) {
    let l = "";
    for (const k in EMP) {
      const o = res.emp[k];
      let rows = o.aptos.map(r => `<tr class="${r.conferida ? "conf" : ""}"${r.cafe ? "" : ' style="opacity:.75"'}><td style="white-space:nowrap">${hist
          ? (r.conferida ? `<span class="btn-conf ok noprint" title="Estava conferida" style="padding:1px 7px">✓</span> ` : "")
          : `<button class="btn-conf${r.conferida ? " ok" : ""} noprint" data-conf="${esc(r.id)}" title="${r.conferida ? "Conferida — clique para desmarcar" : "Marcar como conferida"}" style="padding:1px 7px">${r.conferida ? "✓" : "○"}</button> `}<b>${esc(r.apto)}</b></td>
        <td>${esc(r.hospede)}${r.reserva ? ` <small style="color:var(--muted)">· Res. ${esc(r.reserva)}</small>` : ""}${acompDe(r).map(a => `<br><small>+ ${esc(a)}</small>`).join("")}${r.obs ? `<br><small style="color:var(--muted)">${esc(r.obs)}</small>` : ""}</td>
        <td class="num">${num(r.adultos)}</td><td class="num">${num(r.criancas)}</td>
        <td>${r.cafe ? "" : '<span class="tag no">sem café</span> '}${saidaIncerta(r) ? (r.cafe ? '<span class="mut">—</span>' : "") : r.checkout === diaSel ? '<span class="tag out">sai hoje</span>' : `<span class="mut">até</span> ${brCurto(r.checkout)}`}</td></tr>`).join("");
      if (!rows) rows = `<tr><td colspan="5" class="empty">Nenhum apartamento hospedado neste dia.</td></tr>`;
      else rows += `<tr class="foot"><td colspan="2">Com café: ${pl(o.aptosCafe, "apto")}${o.semCafe ? ` · sem café: ${o.semCafe}` : ""}</td><td class="num">${o.adultos}</td><td class="num">${o.criancas}</td><td></td></tr>`;
      l += `<div class="card"><h3 class="row" style="justify-content:space-between;align-items:center"><span class="emp-tit"><span class="logo-emp l${k}" aria-hidden="true"></span>${EMP[k]}</span>
        ${!hist && (o.aptos.length || o.exA + o.exC) ? `<button class="btn danger small noprint" data-excluir="${k}" title="Tira este dia da relação do ${EMP[k]}"><svg class="i" aria-hidden="true"><use href="#i-lixo"/></svg>Excluir relação do dia</button>` : ""}</h3>
        <table><thead><tr><th>Apto</th><th>Hóspede</th><th class="num">Ad.</th><th class="num">Cr.</th><th>Saída</th></tr></thead><tbody>${rows}</tbody></table>
        ${hist ? (o.exA + o.exC ? `<div class="extras"><span>Extras do dia: <b>${pessoas(o.exA, o.exC)}</b></span></div>` : "")
        : `<div class="extras"><span>Extras do dia (day use, café avulso pago, convidados…)</span>
          <label>Adultos<input type="number" min="0" data-ex="${k}" data-t="a" value="${o.exA || ""}" placeholder="0"></label>
          <label>Crianças<input type="number" min="0" data-ex="${k}" data-t="c" value="${o.exC || ""}" placeholder="0"></label>
        </div>`}
        ${o.exA + o.exC ? `<p class="printonly hint">Extras: ${pessoas(o.exA, o.exC)}</p>` : ""}
      </div>`;
    }
    $("listas").innerHTML = l;
  }

  const p = pedido(res);
  $("pedido").innerHTML = res.T && p.length
    ? p.map(i => `<tr><td>${esc(i.nome)}</td><td class="num"><b>${esc(fmtQ(i.q, i.un))}</b></td></tr>`).join("")
    : `<tr><td colspan="2" class="empty">Sem pessoas previstas para este dia.</td></tr>`;
  $("pedidoHint").textContent = `Calculado para ${pl(res.T, "pessoa")}, com ${+db.margem || 0}% de margem. Ajuste as quantidades por pessoa em "Pedido padaria & backup".`;
  $("printFoot").textContent = "Gerado em " + new Date().toLocaleString("pt-BR");
  renderPrevia();
}
// aba Padaria: o pedido de amanhã já calculado, em cartões (muda na hora ao ajustar as quantidades)
function renderPrevia() {
  const el = $("previa"); if (!el) return;
  const dia = addDays(hoje(), 1), res = resumo(dia), p = pedido(res);
  $("previaTit").textContent = `Pedido de amanhã · ${diaSemana(dia)} ${brCurto(dia)}`;
  el.innerHTML = `<div class="previa-tot"><b>${res.T}</b>${res.T === 1 ? "pessoa" : "pessoas"}<small>${pessoas(res.A, res.C)} · margem ${+db.margem || 0}%</small></div>`
    + (res.T && p.length
      ? `<div class="previa-itens">${p.map(i => `<div class="previa-it"><span>${esc(i.nome)}</span><b>${esc(fmtQ(i.q, i.un))}</b></div>`).join("")}</div>`
      : `<p class="empty" style="margin:0">Ainda não há pessoas previstas para amanhã. Importe a pensão do dia na aba Reservas.</p>`);
}

function textoWhatsApp(dia = diaSel) {
  const res = resumo(dia);
  let t = `☕ *Café da manhã – ${dataLonga(dia)}*\n\n`;
  for (const k in EMP) {
    const o = res.emp[k];
    t += `*${EMP[k]}:* ${pl(o.tot, "pessoa")} (${pessoas(o.totA, o.totC)}) – ${pl(o.aptosCafe, "apto")}${o.semCafe ? ` (+${o.semCafe} sem café)` : ""}\n`;
  }
  t += `\n*TOTAL: ${pl(res.T, "pessoa")}* (${pessoas(res.A, res.C)})\n`;
  const p = pedido(res);
  if (res.T && p.length) t += `\n🥐 *Pedido padaria:*\n` + p.map(i => `• ${i.nome}: ${fmtQ(i.q, i.un)}`).join("\n") + "\n";
  return t;
}

// ---------- relatório impresso padronizado ----------
let usuarioEmail = "";
// logos na folha impressa (mesmos arquivos da tela, já em cache)
const LOGO_IMG = { "9006": "img/logo-9006.jpg", madero: "img/logo-madero.jpg" };
const logoImp = k => LOGO_IMG[k] ? `<img src="${LOGO_IMG[k]}" alt="${esc(EMP[k])}">` : "";
const logosImpressao = (emps = Object.keys(EMP)) => `<span class="r-logos">${emps.map(k => logoImp(k)).join("")}</span>`;
function renderRelatorio() {
  const dia = diaSel, res = resumo(dia);
  const semana = toDate(dia).toLocaleDateString("pt-BR", { weekday: "long" });
  const soma = f => Object.keys(EMP).reduce((s, k) => s + f(res.emp[k]), 0);

  let h = `<div class="r-head">
    <div class="r-marca">${logosImpressao()}<div><div class="r-tit">RELAÇÃO DO CAFÉ DA MANHÃ</div><div class="r-sub">9006 Suites · Reserva Madero</div></div></div>
    <div class="r-data">${semana}<b>${br(dia)}</b></div></div>`;

  // quadro-resumo
  h += `<table><thead><tr><th>Empreendimento</th><th class="num">Aptos com café</th><th class="num">Aptos sem café</th>
    <th class="num">Adultos</th><th class="num">Crianças</th><th class="num">Extras</th><th class="num">Total no café</th></tr></thead><tbody>`;
  for (const k in EMP) {
    const o = res.emp[k];
    h += `<tr><td>${EMP[k]}</td><td class="num">${o.aptosCafe}</td><td class="num">${o.semCafe}</td><td class="num">${o.adultos}</td>
      <td class="num">${o.criancas}</td><td class="num">${o.exA + o.exC}</td><td class="num"><b>${o.tot}</b></td></tr>`;
  }
  h += `<tr class="total"><td>TOTAL</td><td class="num">${soma(o => o.aptosCafe)}</td><td class="num">${soma(o => o.semCafe)}</td>
    <td class="num">${soma(o => o.adultos)}</td><td class="num">${soma(o => o.criancas)}</td><td class="num">${soma(o => o.exA + o.exC)}</td>
    <td class="num">${res.T}</td></tr></tbody></table>`;

  // lista por empreendimento
  for (const k in EMP) {
    const o = res.emp[k];
    // o nome do hotel vai em texto puro na 1ª linha do cabeçalho da tabela: repete em toda página e não depende de imagem
    const titulo = `${EMP[k]} — ${pl(o.tot, "pessoa")} no café`;
    if (!o.aptos.length) { h += `<h3>${titulo}</h3><p class="r-obs">Nenhum apartamento hospedado.</p>`; }
    else {
      h += `<table class="r-lista"><thead><tr class="r-emp"><th colspan="9">${titulo}</th></tr><tr><th style="width:7%">Apto</th><th style="width:8%">Reserva</th><th style="width:20%">Hóspede</th><th style="width:22%">Acompanhante(s)</th>
        <th class="num" style="width:5%">Ad.</th><th class="num" style="width:5%">Cr.</th><th class="num" style="width:11%">Café</th>
        <th>Observação</th><th class="num chk">✓</th></tr></thead><tbody>`;
      for (const r of o.aptos) {
        const pessoasApto = (+r.adultos || 0) + (+r.criancas || 0);
        const nomes = acompDe(r), semNome = Math.max(0, pessoasApto - 1 - nomes.length);
        const acomp = [...nomes.map(esc), semNome ? `<span class="falta">${semNome > 1 ? `${semNome} sem nome` : "não informado"}</span>` : ""]
          .filter(Boolean).join("<br>") || "—";
        const obs = [r.checkout === dia && !saidaIncerta(r) ? "Check-out hoje" : "", esc(r.obs)].filter(Boolean).join(" · ");
        h += `<tr class="${r.cafe ? "" : "sem"}"><td><b>${esc(r.apto)}</b></td><td>${esc(r.reserva) || "—"}</td><td>${esc(r.hospede) || "—"}</td><td>${acomp}</td>
          <td class="num">${num(r.adultos)}</td><td class="num">${num(r.criancas)}</td>
          <td class="num ${r.cafe ? "cafe-sim" : "cafe-nao"}">${r.cafe ? "COM CAFÉ" : "SEM CAFÉ"}</td>
          <td>${obs}</td><td></td></tr>`;
      }
      h += `</tbody></table>`;
    }
    if (o.exA + o.exC) h += `<p class="r-obs"><b>Extras do dia</b> (day use, café avulso, convidados): ${pessoas(o.exA, o.exC)}</p>`;
  }

  // pedido à padaria (opcional)
  if ($("chkPedidoPrint").checked) {
    const p = pedido(res);
    h += `<h3>Pedido à padaria — ${pl(res.T, "pessoa")}</h3>`;
    h += res.T && p.length
      ? `<table><thead><tr><th>Item</th><th class="num" style="width:25%">Quantidade</th></tr></thead><tbody>` +
        p.map(i => `<tr><td>${esc(i.nome)}</td><td class="num">${esc(fmtQ(i.q, i.un))}</td></tr>`).join("") +
        `</tbody></table><p class="r-obs">Quantidades com ${+db.margem || 0}% de margem de segurança.</p>`
      : `<p class="r-obs">Sem pessoas previstas.</p>`;
  }

  h += `<div class="r-assin"><div>Recepção (nome / assinatura)</div><div>Restaurante (nome / assinatura)</div></div>
    <div class="r-rodape">${res.historico ? `Relação do histórico, salva em ${quando(res.historico.salvo_em)}${quem(res.historico)}. ` : ""}Impresso em ${new Date().toLocaleString("pt-BR")}${usuarioEmail ? " por " + esc(usuarioEmail) : ""}.
    O café conta da manhã seguinte ao check-in até a manhã do check-out. Hóspedes "SEM CAFÉ" aparecem só para conferência e não entram no total.</div>`;
  $("relatorio").innerHTML = h;
}
let imprimindoConsumo = false;
// As logos da folha ficam carregadas desde o início, e a impressão espera por elas:
// sem isso, a 1ª impressão depois de abrir a página saía sem logo.
const LOGOS_PRONTAS = Object.values(LOGO_IMG).map(src => { const i = new Image(); i.src = src; return i; });
async function abrirImpressao() {
  const imgs = [...LOGOS_PRONTAS, ...$("relatorio").querySelectorAll("img")];
  // no máximo 3 s: se a internet cair, imprime assim mesmo
  await Promise.race([Promise.allSettled(imgs.map(i => i.decode())), new Promise(r => setTimeout(r, 3000))]);
  window.print();
}
function imprimirRelacao() { imprimindoConsumo = false; renderRelatorio(); abrirImpressao(); }
window.addEventListener("beforeprint", () => { if (!imprimindoConsumo) renderRelatorio(); }); // também funciona com Ctrl+P
window.addEventListener("afterprint", () => { if (imprimindoConsumo) { imprimindoConsumo = false; renderRelatorio(); } });

// =====================================================================
//  IMPORTAÇÃO DO PDF "CONTROLE DE PENSÃO" (lido no navegador com pdf.js)
// =====================================================================
// pdf.js: cópia local com versão fixa (ver vendor/LEIAME.txt)
const PDFJS_LIB = new URL("vendor/pdf-4.10.38.min.mjs", location.href).href;
const PDFJS_WORKER = new URL("vendor/pdf.worker-4.10.38.min.mjs", location.href).href;
let pdfjsPromise = null;
function carregarPdfJs() {
  if (!pdfjsPromise) pdfjsPromise = import(PDFJS_LIB).then(m => { m.GlobalWorkerOptions.workerSrc = PDFJS_WORKER; return m; })
    .catch(e => { pdfjsPromise = null; throw e; });
  return pdfjsPromise;
}
const semAcento = s => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase().trim();

// Junta os pedaços de texto de uma célula, pondo espaço quando há distância entre eles
function juntar(itens) {
  let s = "", fim = null;
  for (const it of itens) {
    if (fim !== null && it.x - fim > 1 && !s.endsWith(" ") && !it.s.startsWith(" ")) s += " ";
    s += it.s; fim = it.x + it.w;
  }
  return s.replace(/\s+/g, " ").trim();
}
// Abre o PDF com segurança
async function abrirPdf(file) {
  const pdfjs = await carregarPdfJs();
  if (file.size > 20 * 1024 * 1024) throw new Error("arquivo muito grande (máximo 20 MB)");
  // isEvalSupported:false = pdf.js não executa código gerado a partir do PDF (proteção contra PDF malicioso)
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()), isEvalSupported: false, enableXfa: false }).promise;
  if (doc.numPages > 50) throw new Error("PDF com páginas demais (máximo 50)");
  return { pdfjs, doc };
}
// Lê o texto letra por letra (com a posição de cada uma). Usado na "Listagem para Café/Pensão",
// cuja fonte tem espaçamento irregular entre letras: assim os espaços vêm só dos espaços de verdade.
async function itensPorGlifos(page, pdfjs) {
  const OPS = pdfjs.OPS, ops = await page.getOperatorList();
  const mul = (m, n) => [m[0]*n[0]+m[2]*n[1], m[1]*n[0]+m[3]*n[1], m[0]*n[2]+m[2]*n[3], m[1]*n[2]+m[3]*n[3], m[0]*n[4]+m[2]*n[5]+m[4], m[1]*n[4]+m[3]*n[5]+m[5]];
  let ctm = [1,0,0,1,0,0], tm = [1,0,0,1,0,0], tlm = [1,0,0,1,0,0], tam = 12, cs = 0, ws = 0, hs = 1;
  const pilha = [], glifos = [];
  for (let k = 0; k < ops.fnArray.length; k++) {
    const fn = ops.fnArray[k], a = ops.argsArray[k];
    if (fn === OPS.save) pilha.push(ctm.slice());
    else if (fn === OPS.restore) ctm = pilha.pop() || [1,0,0,1,0,0];
    else if (fn === OPS.transform) ctm = mul(ctm, a);
    else if (fn === OPS.beginText) { tm = [1,0,0,1,0,0]; tlm = tm.slice(); }
    else if (fn === OPS.setFont) tam = a[1];
    else if (fn === OPS.setCharSpacing) cs = a[0];
    else if (fn === OPS.setWordSpacing) ws = a[0];
    else if (fn === OPS.setHScale) hs = a[0] / 100;
    else if (fn === OPS.setTextMatrix) { tm = a.slice(0, 6); tlm = tm.slice(); }
    else if (fn === OPS.moveText) { tlm = mul(tlm, [1,0,0,1,a[0],a[1]]); tm = tlm.slice(); }
    else if (fn === OPS.showText || fn === OPS.showSpacedText) {
      for (const g of a[0]) {
        if (typeof g === "number") { tm = mul(tm, [1,0,0,1,-g/1000*tam*hs,0]); continue; }
        const m = mul(ctm, tm), adv = ((g.width || 0) * tam / 1000 + cs + (g.unicode === " " ? ws : 0)) * hs;
        glifos.push({ x: m[4], y: m[5], w: adv * Math.hypot(m[0], m[1]), s: g.unicode || "", fs: tam * Math.hypot(m[2], m[3]) });
        tm = mul(tm, [1,0,0,1,adv,0]);
      }
    }
  }
  // junta as letras em pedaços de texto (células): quebra quando muda a linha ou há um salto grande
  const itens = []; let cur = null;
  for (const g of glifos) {
    const fs = g.fs || 8;
    if (cur && Math.abs(g.y - cur.y) < fs * 0.3 && g.x >= cur.fim - fs * 0.3 && g.x - cur.fim < fs * 1.0) {
      if (g.x - cur.fim > fs * 0.32 && !cur.s.endsWith(" ") && g.s !== " ") cur.s += " ";
      cur.s += g.s; cur.fim = g.x + g.w;
    } else { if (cur) itens.push(cur); cur = { x: g.x, y: g.y, s: g.s, fim: g.x + g.w }; }
  }
  if (cur) itens.push(cur);
  return itens.map(i => ({ x: i.x, y: i.y, w: i.fim - i.x, s: i.s.replace(/\s+/g, " ").trim() })).filter(i => i.s);
}
// "LISTAGEM PARA CAFÉ/PENSÃO": uma linha por hóspede; o número do apto aparece uma vez por quarto
// (célula mesclada), e "QTDE PAX" diz quantas linhas pertencem àquele apto
async function interpretarListagem(doc, pdfjs) {
  let emp = null, dataTitulo = null, totalPdf = null;
  const linhas = [], uhs = [];
  const D = /^\d{2}\/\d{2}\/\d{4}$/;
  for (let p = 1; p <= doc.numPages; p++) {
    const itens = await itensPorGlifos(await doc.getPage(p), pdfjs);
    for (const it of itens) {
      const T = semAcento(it.s); let m;
      if (!emp && /^9006\b/.test(T)) emp = "9006";
      if (!emp && T.includes("MADERO")) emp = "madero";
      if (!dataTitulo && (m = T.match(/FILTRADO DE (\d{2}\/\d{2}\/\d{4})/))) dataTitulo = parseData(m[1]);
      if (totalPdf === null && T.includes("TOTAL DO DIA")) {
        const n = itens.filter(i => /^\d+$/.test(i.s) && i.y < it.y && it.y - i.y < 30 && Math.abs(i.x - it.x) < 90).sort((a, b) => b.y - a.y)[0];
        if (n) totalPdf = +n.s;
      }
    }
    const ancoras = itens.filter(i => /^(TITULAR|ACOMPANHANTE)$/.test(semAcento(i.s)));
    if (!ancoras.length) continue;
    const xTipoFim = Math.max(...ancoras.map(a => a.x + a.w));
    const datas = itens.filter(i => D.test(i.s) && i.x > xTipoFim);
    const xData = datas.length ? Math.min(...datas.map(d => d.x)) : Infinity;
    const codigos = [];
    for (const a of ancoras) {
      const naLinha = itens.filter(i => Math.abs(i.y - a.y) < 3);
      const cod = naLinha.filter(i => i.x < a.x && /^\d+$/.test(i.s)).sort((x, y) => y.x - x.x)[0];
      if (cod) codigos.push(cod.x);
      const dts = naLinha.filter(i => D.test(i.s)).sort((x, y) => x.x - y.x);
      linhas.push({
        p, y: a.y, titular: semAcento(a.s) === "TITULAR", reserva: cod ? cod.s : "", nomes: [],
        faixa: (naLinha.find(i => i.x > xData && /^(ADULT|CRIAN|BEBE|INFANT|CHD)/.test(semAcento(i.s))) || {}).s || "ADULTO",
        cafe: semAcento((naLinha.find(i => i.x > xData && /^(SIM|NAO)$/.test(semAcento(i.s))) || { s: "SIM" }).s) === "SIM",
        ini: dts[0] ? parseData(dts[0].s) : null, fim: dts[1] ? parseData(dts[1].s) : null
      });
    }
    // nome: tudo entre a coluna "tipo hóspede" e a de datas; nomes longos quebram em 2 linhas,
    // então cada pedaço vai para a linha de hóspede mais próxima na altura
    const linhasPag = linhas.filter(l => l.p === p);
    for (const it of itens) {
      if (it.x <= xTipoFim - 1 || it.x >= xData - 2 || ancoras.includes(it)) continue;
      const alvo = linhasPag.map(l => [l, Math.abs(l.y - it.y)]).sort((a, b) => a[1] - b[1])[0];
      if (alvo && alvo[1] < 14) alvo[0].nomes.push(it);
    }
    // número do apto (coluna mais à esquerda) e QTDE PAX (número ao lado)
    const xCod = codigos.length ? Math.min(...codigos) : 0;
    const esquerda = itens.filter(i => /^\d+$/.test(i.s) && i.x < xCod - 5);
    if (esquerda.length) {
      const xUH = Math.min(...esquerda.map(i => i.x));
      for (const u of esquerda.filter(i => i.x < xUH + 15)) {
        const pax = esquerda.find(i => i.x >= xUH + 15 && Math.abs(i.y - u.y) < 3);
        uhs.push({ p, y: u.y, uh: u.s, pax: pax ? +pax.s : 0 });
      }
    }
  }
  // liga cada hóspede ao seu apto: em ordem, cada apto "consome" QTDE PAX linhas
  const ordem = (a, b) => a.p - b.p || b.y - a.y;
  linhas.sort(ordem); uhs.sort(ordem);
  let idx = 0, sequencialOk = uhs.length > 0;
  for (const u of uhs) {
    const grupo = linhas.slice(idx, idx + Math.max(1, u.pax));
    const mesmaPag = grupo.filter(l => l.p === u.p);
    if (!grupo.length || (mesmaPag.length && (u.y > Math.max(...mesmaPag.map(l => l.y)) + 9 || u.y < Math.min(...mesmaPag.map(l => l.y)) - 9))) { sequencialOk = false; break; }
    grupo.forEach(l => l.apto = u.uh);
    idx += grupo.length;
  }
  if (!sequencialOk || idx !== linhas.length)   // plano B: apto mais próximo na mesma página
    for (const l of linhas) {
      const u = uhs.filter(u => u.p === l.p).sort((a, b) => Math.abs(a.y - l.y) - Math.abs(b.y - l.y))[0];
      l.apto = u ? u.uh : (l.apto || "?");
    }
  const pessoas = linhas.map(l => ({
    nome: l.nomes.sort((a, b) => b.y - a.y || a.x - b.x).map(i => i.s).join(" ").replace(/\s+/g, " ").trim().toLocaleUpperCase("pt-BR"),
    faixa: l.faixa, apto: l.apto, tipo: "", reserva: l.reserva, cafe: l.cafe, titular: l.titular
  }));
  return { pessoas, dataTitulo, diaria: null, totalPdf, emp };
}
// "RELATÓRIO DE PREVISÃO DE CHECK-IN/CHECK-OUT": quem entra no dia (pelo nº da RESERVA).
// Todo check-in do dia entra a partir das 14h: não toma o café desse dia, só a partir do dia seguinte.
async function interpretarCheckins(doc) {
  let emp = null, data = null, total = null, cols = null;
  const D = /^\d{2}\/\d{2}\/\d{4}$/, H = /^\d{2}:\d{2}(:\d{2})?$/;
  const marcos = [], linhas = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const tc = await (await doc.getPage(p)).getTextContent();
    const itens = tc.items.filter(i => i.str && i.str.trim()).map(i => ({ x: i.transform[4], y: i.transform[5], s: i.str.replace(/\s+/g, " ").trim() }));
    for (const it of itens) {
      const T = semAcento(it.s); let m;
      if (!emp && /^9006\b/.test(T)) emp = "9006";
      if (!emp && T.includes("MADERO")) emp = "madero";
      if (!data && (m = T.replace(/\s/g, "").match(/ENTRADASEM:?(\d{2}\/\d{2}\/\d{4})/))) data = parseData(m[1]);
      if (/^CHECK-?INS$/.test(T.replace(/\s/g, ""))) marcos.push({ p, y: it.y, secao: "in" });
      if (/^CHECK-?OUTS$/.test(T.replace(/\s/g, ""))) marcos.push({ p, y: it.y, secao: "out" });
      if (total === null && /^TOTAL CHECK-?INS/.test(T)) {
        const n = itens.find(i => /^\d+$/.test(i.s) && Math.abs(i.y - it.y) < 3 && i.x > it.x);
        if (n) total = +n.s;
      }
    }
    // colunas pelo cabeçalho (repete em cada página)
    const cab = nome => itens.find(i => semAcento(i.s) === nome);
    const hHosp = cab("HOSPEDAGEM"), hEnt = cab("ENTRADA"), hSai = cab("SAIDA"), hUH = cab("UH"), hTit = itens.find(i => semAcento(i.s).startsWith("TITULAR"));
    if (hHosp && hEnt && hSai && hUH) cols = { hosp: hHosp.x, ent: hEnt.x, sai: hSai.x, uh: hUH.x, tit: hTit ? hTit.x : hSai.x + 40 };
    if (!cols) continue;
    // a linha de totais do rodapé ("Total Check-Ins: 13 ... Total Crianças: 0") não faz parte de nenhuma reserva
    const yTotais = itens.filter(i => /^TOTAL\b/.test(semAcento(i.s))).map(i => i.y);
    const linhaTotal = i => yTotais.some(y => Math.abs(i.y - y) < 3);
    const ancoras = itens.filter(i => /^\d{3,7}$/.test(i.s) && i.x < cols.hosp - 5 && i.y < (hHosp ? hHosp.y : Infinity) && !linhaTotal(i)).sort((a, b) => b.y - a.y);
    ancoras.forEach((a, k) => {
      const prox = ancoras[k + 1], limite = prox ? prox.y + 3 : -Infinity;
      const naCol = (x0, x1) => itens.filter(i => i.x >= x0 && i.x < x1 && i.y <= a.y + 3 && i.y > limite && !linhaTotal(i));
      const hosp = naCol(cols.hosp - 10, cols.ent - 15).find(i => /^\d+$/.test(i.s) && Math.abs(i.y - a.y) < 3);
      const ent = naCol(cols.ent - 15, cols.sai - 10), dEnt = ent.find(i => D.test(i.s)), hEnt = ent.find(i => H.test(i.s));
      const uh = naCol(cols.uh - 20, cols.uh + 40).map(i => i.s.match(/^(\d{2,5})\b/)).find(Boolean);
      const nome = naCol(cols.tit - 15, cols.uh - 20).sort((x, y) => y.y - x.y || x.x - y.x).map(i => i.s).join(" ");
      linhas.push({ p, y: a.y, reserva: a.s, hosp: hosp ? hosp.s : "", uh: uh ? uh[1] : "", nome: nome.toLocaleUpperCase("pt-BR"),
        entrada: dEnt ? parseData(dEnt.s) : null, hora: hEnt ? hEnt.s.slice(0, 5) : "" });
    });
  }
  // só a seção "Check-Ins" (se o relatório também trouxer "Check-Outs", eles ficam de fora)
  const ordem = (a, b) => a.p - b.p || b.y - a.y;
  marcos.sort(ordem);
  const secaoDe = l => { let s = "in"; for (const m of marcos) if (ordem(m, l) <= 0) s = m.secao; return s; };
  const checkins = linhas.filter(l => secaoDe(l) === "in");
  return { emp, data, total, checkins };
}
// "CONTROLE DE PENSÃO" (relatório antigo): devolve as linhas (itens de texto agrupados pela altura)
async function linhasDoDoc(doc) {
  const linhas = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const tc = await (await doc.getPage(p)).getTextContent();
    const itens = tc.items.filter(it => it.str && it.str.trim())
      .map(it => ({ x: it.transform[4], y: it.transform[5], w: it.width, s: it.str }))
      .sort((a, b) => b.y - a.y || a.x - b.x);
    const pls = [];
    for (const it of itens) {
      let l = pls.find(l => Math.abs(l.y - it.y) <= 3);
      if (!l) { l = { y: it.y, itens: [] }; pls.push(l); }
      l.itens.push(it);
    }
    pls.sort((a, b) => b.y - a.y).forEach(l => { l.itens.sort((a, b) => a.x - b.x); linhas.push(l); });
  }
  return linhas;
}
// Reservas A PARTIR deste número (incluindo ele) já vêm com café da manhã incluso.
// Vale para o nº de reserva do sistema (Controle de Pensão e cadastro manual). A "Listagem para
// Café/Pensão" usa outro código (de hospedagem) e já vem filtrada só com quem tem café.
const RESERVA_COM_CAFE = 20208;
const cafeAuto = res => /^\d+$/.test(String(res || "").trim()) && +String(res).trim() >= RESERVA_COM_CAFE;
// Regra nos dois sentidos: nº a partir de 20208 = COM café; abaixo = SEM café; sem nº = null (segue o PDF).
// A regra do nº é só do 9006 Suites: no Reserva Madero o café é SEMPRE incluso.
const CAFE_SEMPRE = { madero: true };
const regraCafe = (res, emp) => CAFE_SEMPRE[emp] ? true : /^\d+$/.test(String(res || "").trim()) ? cafeAuto(res) : null;
// aplica a regra do empreendimento a uma pessoa lida do Controle de Pensão
function regraDoEmp(p, emp) {
  if (p.cafePdf === undefined) return p;   // Listagem: já vem só com quem tem café
  const regra = regraCafe(p.reserva, emp), cafe = regra === null ? p.cafePdf : regra;
  return { ...p, regra, cafe, cafeRegra: cafe === p.cafePdf ? false : (cafe ? "com" : "sem") };
}
const textoRegraCom = emp => CAFE_SEMPRE[emp] ? `${EMP[emp]}: café sempre incluso` : `reserva a partir de ${RESERVA_COM_CAFE}`;

const COLS = { HOSPEDE: "hospede", FAIXA: "faixa", PENSAO: "pensao", UH: "uh", RESERVA: "reserva", CAFE: "cafe", ALMOCO: "almoco", JANTAR: "jantar" };
function celulas(l, cols) {
  const ord = Object.entries(cols).sort((a, b) => a[1] - b[1]);
  const g = {};
  for (const it of l.itens) {
    let col = null;
    for (const [nome, x] of ord) if (x <= it.x + 10) col = nome;
    if (col) (g[col] ||= []).push(it);
  }
  const out = {};
  for (const k in g) out[k] = juntar(g[k]);
  return out;
}
function interpretarPdf(linhas) {
  let cols = null, dataTitulo = null, dataFim = null, diaria = null, totalPdf = null, proximaTemTotal = false, proximaTotalDia = false;
  const pessoas = [], totalPorDia = {}, secoes = [];
  for (const l of linhas) {
    const t = juntar(l.itens), T = semAcento(t);
    let m;
    // quadro do topo: "CAFÉ DA MANHÃ  ALMOÇO  JANTAR" e, na linha de baixo, "26  00  00"
    if (proximaTemTotal) { proximaTemTotal = false; if (totalPdf === null && (m = t.match(/(\d+)/))) { totalPdf = +m[1]; continue; } } // (a linha começa com o ícone da xícara)
    // rodapé de cada página: "REFEIÇÕES DO DIA" e, na linha de baixo, "28  00  00" (total daquele dia)
    if (proximaTotalDia) { proximaTotalDia = false; if ((m = t.match(/^\s*(\d+)\b/)) && diaria) { totalPorDia[diaria] = +m[1]; continue; } }
    if (!cols && T.startsWith("CAFE DA MANHA") && T.includes("ALMOCO")) { proximaTemTotal = true; continue; }
    if (!dataTitulo && (m = T.match(/CONTROLE DE PENSAO\s*-\s*(\d{2}\/\d{2}\/\d{4})(?:\s*-\s*(\d{2}\/\d{2}\/\d{4}))?/))) { dataTitulo = parseData(m[1]); dataFim = m[2] ? parseData(m[2]) : dataTitulo; continue; }
    // relatório de vários dias: cada seção começa com a data do café ("24/11/2026", "25/11/2026"...)
    if (/^\d{2}\/\d{2}\/\d{4}$/.test(t)) { diaria = parseData(t); if (!secoes.includes(diaria)) secoes.push(diaria); continue; }
    if (T === "REFEICOES DO DIA") { proximaTotalDia = true; continue; }
    if (T.includes("HOSPEDE") && T.includes("RESERVA") && T.includes("CAFE")) {
      cols = {};
      for (const it of l.itens) { const k = COLS[semAcento(it.s).split(" ")[0]]; if (k && cols[k] === undefined) cols[k] = it.x; }
      continue;
    }
    if (!cols) continue;
    const c = celulas(l, cols);
    if (T.startsWith("REFEICOES DO DIA")) { if (/^\d+$/.test(c.cafe || "")) { if (diaria) totalPorDia[diaria] = +c.cafe; if (totalPdf === null) totalPdf = +c.cafe; } continue; }
    const cafe = semAcento(c.cafe);
    if (!c.hospede || !/^\d+$/.test(c.reserva || "") || !/^(SIM|NAO)$/.test(cafe)) continue;
    // nome muito longo "invade" a coluna Faixa Etária: "... SOARES Adulto" -> nome + faixa
    if (!c.faixa) { const mf = c.hospede.match(/\s+(adulto|crian\S*(?:\s+\d.*)?)$/i); if (mf) { c.faixa = mf[1]; c.hospede = c.hospede.slice(0, mf.index).trim(); } }
    const uh = (c.uh || "").match(/^(\S+)\s*-\s*(.*)$/);
    // Controle de Pensão: quem decide o café é o nº da reserva (a partir de 20208 = COM; abaixo = SEM).
    // cafeRegra guarda quando a regra muda o que o PDF dizia: "com" (PDF dizia NÃO) ou "sem" (PDF dizia SIM).
    const pdfSim = cafe === "SIM", regra = regraCafe(c.reserva), final = regra === null ? pdfSim : regra;
    pessoas.push({ nome: c.hospede, faixa: c.faixa || "", apto: uh ? uh[1] : (c.uh || ""), tipo: uh ? uh[2] : "", reserva: c.reserva,
      cafe: final, cafePdf: pdfSim, regra, cafeRegra: final === pdfSim ? false : (final ? "com" : "sem"), dia: diaria });
  }
  // um dia só: vale a data do título (como sempre foi). Vários dias: cada pessoa fica no dia da sua seção.
  const multi = secoes.length > 1;
  if (!multi) for (const p of pessoas) p.dia = dataTitulo || p.dia;
  return { pessoas, dataTitulo, dataFim, diaria, totalPdf, multi, dias: multi ? secoes.slice().sort() : [dataTitulo || diaria].filter(Boolean), totalPorDia };
}
// Agrupa os hóspedes por apto + reserva: o primeiro com nome é o titular, os demais são acompanhantes
function agruparPorApto(pessoas) {
  const ehGenerico = n => /^ACOMPANHANTE\b/.test(semAcento(n));
  const ehCrianca = p => !/^ADULT/.test(semAcento(p.faixa || "ADULTO"));
  const grupos = new Map();
  for (const p of pessoas) {
    const k = p.apto + "|" + p.reserva;
    if (!grupos.has(k)) grupos.set(k, { apto: p.apto, tipo: p.tipo, reserva: p.reserva, pessoas: [] });
    grupos.get(k).pessoas.push(p);
  }
  return [...grupos.values()].map(g => {
    const comCafe = g.pessoas.filter(p => p.cafe), semCafe = g.pessoas.filter(p => !p.cafe);
    const cafe = comCafe.length > 0;
    const conta = cafe ? comCafe : g.pessoas;            // apto misto: só conta quem tem café
    // titular: quem o PDF marca como "Titular" (se houver); senão, o primeiro com nome
    const titular = g.pessoas.find(p => p.titular && !ehGenerico(p.nome)) || g.pessoas.find(p => !ehGenerico(p.nome)) || g.pessoas[0];
    const outros = g.pessoas.filter(p => p !== titular);
    // nome repetido (ex.: o titular aparece 2x) conta como pessoa sem nome
    const vistos = new Set([semAcento(titular.nome)]), nomesAcomp = []; let semNome = 0;
    for (const p of outros) {
      const k = semAcento(p.nome);
      if (!p.nome || ehGenerico(p.nome) || vistos.has(k)) semNome++; else { vistos.add(k); nomesAcomp.push(p.nome); }
    }
    const obs = cafe && semCafe.length ? `Sem café: ${semCafe.map(p => ehGenerico(p.nome) ? "acompanhante" : p.nome).join(", ")}` : "";
    return {
      apto: g.apto, tipo: g.tipo, reserva: g.reserva,
      hospede: ehGenerico(titular.nome) ? "" : titular.nome,
      acompanhante: juntarAcomp(nomesAcomp),
      semNome, regra: g.pessoas[0].regra ?? null,
      cafeRegra: cafe ? (g.pessoas.some(p => p.cafeRegra === "com") ? "com" : false) : (g.pessoas.some(p => p.cafeRegra === "sem") ? "sem" : false),
      cafeMao: cafe ? (g.pessoas.some(p => p.cafeMao === "com") ? "com" : "") : (g.pessoas.some(p => p.cafeMao === "sem") ? "sem" : ""),
      adultos: conta.filter(p => !ehCrianca(p)).length, criancas: conta.filter(ehCrianca).length, cafe, obs
    };
  }).sort((a, b) => String(a.apto).localeCompare(String(b.apto), "pt-BR", { numeric: true }));
}

let imp = null;          // importação em conferência (PDF da pensão)
const consumo = {};   // empreendimento -> { pensao: {arquivo, r}, ck: {arquivo, c} }
// Check-in x pensão: cruza pelo nº da reserva E pelo apto — numa reserva de grupo, cada apto
// é um caso (tirar um apto à mão não mexe nos outros). Sem apto no PDF, vale a reserva toda.
const chaveCk = (res, apto) => String(res ?? "").trim() + "|" + String(apto ?? "").trim();
function tiraDoCk(lista) {
  const aptos = new Set(lista.filter(x => x.uh).map(x => chaveCk(x.reserva, x.uh)));
  const inteiras = new Set(lista.filter(x => !x.uh).map(x => String(x.reserva).trim()));
  return (res, apto) => aptos.has(chaveCk(res, apto)) || inteiras.has(String(res ?? "").trim());
}
// PDFs de Previsão de Check-in do dia (opcional), um por empreendimento ("?" = não deu para saber)
let checkinsLidos = {};
const empDoCk = c => (c && EMP[c.emp]) ? c.emp : "?";
// a previsão que vale para a pensão em conferência: a do mesmo empreendimento (ou, se só houver outra, ela — para avisar)
function checkinsDaPensao() {
  if (!imp) return null;
  const emp = imp.empDetectado || $("pdfEmp").value, todos = Object.values(checkinsLidos);
  return checkinsLidos[emp] || checkinsLidos["?"] || todos[todos.length - 1] || null;
}
// Recebe um ou mais PDFs e descobre sozinho qual é qual (pensão ou previsão de check-in)
async function processarPdfs(files) {
  const lista = [...(files || [])].filter(Boolean);
  // a previsão de check-in primeiro, para já filtrar a pensão quando ela chegar
  const ehCheckinNome = f => /CHECK.?IN|PREVIS/i.test(f.name);
  lista.sort((a, b) => ehCheckinNome(b) - ehCheckinNome(a));
  const cks = [], semTexto = [];
  let pensao = false;
  for (const f of lista) {
    const r = await processarPdf(f);
    if (r && r.tipo === "checkin") cks.push(r.c);
    if (r && r.tipo === "pensao") pensao = true;
    if (r && r.tipo === "semTexto") semTexto.push(r.html);
  }
  // PDF que não deu para ler (ex.: a previsão) não pode sumir debaixo da conferência da pensão
  if (pensao && semTexto.length && imp) $("pdfRevisao").insertAdjacentHTML("afterbegin", semTexto.join(""));
  // só a previsão (sem pensão junto) e nenhuma pensão daquele empreendimento em conferência:
  // tira do café o que JÁ ESTÁ SALVO (ex.: a pensão foi salva antes e a previsão veio depois)
  for (const c of cks) {
    const emp = c.emp || $("pdfEmp").value;
    if (imp && (imp.empDetectado || $("pdfEmp").value) === emp) continue;   // a conferência já cuida
    if (pensao && !imp) continue;                                           // a pensão junto não deu para ler
    await tirarCheckinsSalvos(c, emp);
  }
}
// Quem ainda chega no dia da previsão (entrada às 14h) não toma café nesse dia: o café começa amanhã.
// Corrige as estadias já salvas: a entrada passa a ser o dia da previsão.
async function tirarCheckinsSalvos(c, emp) {
  const dia = c.data;
  if (!dia || !EMP[emp]) return;
  const chega = tiraDoCk(c.checkins);
  const afetadas = db.reservas.filter(r => r.emp === emp && hospedado(r, dia) && r.checkin >= addDays(dia, -1) && chega(r.reserva, r.apto))
    .sort((a, b) => String(a.apto).localeCompare(String(b.apto), "pt-BR", { numeric: true }));
  if (!afetadas.length) return;
  const pessoas = afetadas.reduce((s, r) => s + (r.cafe ? num(r.adultos) + num(r.criancas) : 0), 0);
  const passou = dia < hoje() && histDe(dia);
  const ok = await perguntar({
    titulo: `Tirar do café de ${br(dia)} quem ainda chega?`, icone: "alerta", ok: "Tirar do café", cancelar: "Deixar como está",
    texto: `A previsão de check-in do ${EMP[emp]} mostra que ${afetadas.length > 1 ? "estes aptos chegam" : "este apto chega"} em ${br(dia)} à tarde, `
      + `mas ${afetadas.length > 1 ? "estão" : "está"} na relação do café de ${br(dia)} (${pl(pessoas, "pessoa")} com café). O café ${afetadas.length > 1 ? "deles" : "dele"} passa a contar só a partir de ${br(addDays(dia, 1))}.\n`
      + afetadas.map(r => `• Apto ${r.apto} · Res. ${r.reserva} · ${r.hospede || "—"}`).join("\n")
      + (passou ? `\nO dia ${br(dia)} já passou e está no histórico: a relação salva desse dia não muda.` : "")
  });
  if (!ok) return;
  const novas = afetadas.map(r => {
    const co = r.checkout > dia ? r.checkout : addDays(dia, 1);
    return { ...r, checkin: dia, checkout: co, saida_definida: r.checkout > dia ? !saidaIncerta(r) : false };
  });
  const ids = new Set(novas.map(r => r.id));
  db.reservas = db.reservas.filter(r => !ids.has(r.id)).concat(novas);
  renderTudo();
  if (await Store.inserirReservas(novas)) toast(`${pl(novas.length, "apto")} fora do café de ${br(dia)} — o café começa em ${br(addDays(dia, 1))}.`, 4500);
}
// PDF sem texto: a impressora "Microsoft Print to PDF" transforma as letras em desenho,
// e PDF escaneado é só imagem. Nos dois casos não há o que ler — explica como salvar do jeito certo.
async function avisoPdfSemTexto(doc, tc1) {
  if (tc1.items.some(i => String(i.str || "").trim())) return null;
  for (let p = 2; p <= Math.min(doc.numPages, 3); p++) {
    const tc = await (await doc.getPage(p)).getTextContent();
    if (tc.items.some(i => String(i.str || "").trim())) return null;
  }
  const meta = await doc.getMetadata().catch(() => null);
  const prod = String((meta && meta.info && (meta.info.Producer || meta.info.Creator)) || "");
  const como = `<b>Como resolver:</b> no sistema do hotel, na hora de imprimir o relatório, em <b>Destino</b> escolha <b>"Salvar como PDF"</b> (do Chrome/Edge) e salve de novo.`;
  return /microsoft.*print to pdf/i.test(prod)
    ? `<b>Este PDF não dá para ler:</b> ele foi salvo pela impressora <b>"Microsoft Print to PDF"</b>, que transforma as letras em desenho.<br>${como}`
    : `<b>Este PDF não tem texto</b> (parece imagem ou escaneado), então não dá para ler os hóspedes.<br>${como}`;
}
async function processarPdf(file) {
  if (!file) return;
  if (!/\.pdf$/i.test(file.name) && file.type !== "application/pdf") { toast("Escolha um arquivo PDF."); return; }
  const aviso = html => { $("pdfRevisao").innerHTML = html; };
  if (!imp) aviso('<p class="hint">Lendo o PDF…</p>');
  try {
    const { pdfjs, doc } = await abrirPdf(file);
    // descobre o formato pela 1ª página
    const tc1 = await (await doc.getPage(1)).getTextContent();
    const txt1 = semAcento(tc1.items.map(i => i.str).join("")).replace(/\s/g, "");
    if (txt1.includes("PREVISAODECHECK-IN") || txt1.includes("PREVISAODECHECKIN")) {
      const c = await interpretarCheckins(doc);
      if (!c.checkins.length) { if (!imp) aviso(""); toast("Não encontrei check-ins nesse PDF de previsão.", 4000); return; }
      const ck = { arquivo: file.name, ...c };
      checkinsLidos[empDoCk(c)] = ck;
      renderCheckinsStatus();
      if (imp) { aplicarCheckins(true); renderRevisao(); }
      else aviso(`<p class="hint">✓ Previsão de check-in lida${EMP[c.emp] ? ` do <b>${esc(EMP[c.emp])}</b>` : ""}: <b>${c.checkins.length} check-ins</b> de ${br(c.data || "")}. Agora envie o PDF da pensão (Controle de Pensão ou Listagem).</p>`);
      return { tipo: "checkin", c: ck };
    }
    const semTexto = await avisoPdfSemTexto(doc, tc1);
    if (semTexto) {
      // não apaga a conferência que já está na tela: o aviso aparece por cima
      if (imp) { renderRevisao(); $("pdfRevisao").insertAdjacentHTML("afterbegin", `<div class="alerta"><b>${esc(file.name)}:</b> ${semTexto}</div>`); }
      else aviso(`<div class="alerta"><b>${esc(file.name)}:</b> ${semTexto}</div>`);
      toast(`Não deu para ler "${file.name}" — veja o aviso.`, 5000);
      return { tipo: "semTexto", html: `<div class="alerta"><b>${esc(file.name)}:</b> ${semTexto}</div>` };
    }
    const ehListagem = txt1.includes("LISTAGEMPARACAFE");
    const r = ehListagem ? await interpretarListagem(doc, pdfjs) : interpretarPdf(await linhasDoDoc(doc));
    if (!r.pessoas.length) {
      aviso('<div class="alerta">Não encontrei hóspedes neste PDF. Use a <b>Listagem para Café/Pensão</b>, o <b>Controle de Pensão</b> ou a <b>Previsão de Check-in</b> do sistema do hotel.</div>');
      return;
    }
    if (r.emp && EMP[r.emp]) $("pdfEmp").value = r.emp;   // o PDF diz de qual empreendimento é
    imp = {
      arquivo: file.name, formato: ehListagem ? "Listagem para Café/Pensão" : "Controle de Pensão", empDetectado: r.emp || null,
      data: r.dataTitulo || (r.diaria ? addDays(r.diaria, 1) : addDays(hoje(), 1)),
      totalPdf: r.totalPdf, pessoasOrig: r.pessoas, itens: []
    };
    if (r.multi) {
      // PDF de VÁRIOS dias: a relação do café é de um dia só — importa um dia por vez (nunca soma os dias)
      Object.assign(imp, { multiDias: r.dias, totalPorDia: r.totalPorDia, pessoasTodas: r.pessoas, periodo: [r.dataTitulo, r.dataFim] });
      const padrao = r.dias.includes(addDays(hoje(), 1)) ? addDays(hoje(), 1) : r.dias.includes(hoje()) ? hoje() : r.dias[r.dias.length - 1];
      selecionarDiaPdf(padrao);
    } else aplicarCheckins(true);
    renderRevisao();
    return { tipo: "pensao" };
  } catch (e) {
    console.error(e);
    aviso(`<div class="alerta">Não consegui ler o PDF: ${esc(e.message || e)}. Verifique a internet e tente de novo.</div>`);
  }
}
// Em PDF de vários dias: escolhe qual dia vai para a relação do café
function selecionarDiaPdf(dia) {
  imp.data = dia;
  if (imp.pessoasTodas) {
    imp.pessoasOrig = imp.pessoasTodas.filter(p => p.dia === dia);
    imp.totalPdf = imp.totalPorDia[dia] ?? null;
    imp.itens = [];   // outro dia = outra lista
  }
  aplicarCheckins(true);
  prepararImportacao();
}
// Liga a previsão de check-in à pensão: quem ainda vai chegar (sem hospedagem, entrada às 14h)
// sai da relação do café deste dia — o café deles é só amanhã. Cruzamento pelo nº da RESERVA.
function aplicarCheckins(recalcular) {
  if (!imp) return;
  const c = checkinsDaPensao();
  if (c && recalcular) {
    const reservasPensao = new Set(imp.pessoasOrig.flatMap(p => [String(p.reserva).trim(), chaveCk(p.reserva, p.apto)]));
    const mesmaData = !c.data || c.data === imp.data;
    // o Controle de Pensão não traz o nome do empreendimento: vale o que está escolhido no seletor
    const empPensao = imp.empDetectado || $("pdfEmp").value;
    const mesmoEmp = !c.emp || c.emp === empPensao;
    const lista = c.checkins.map(x => ({ ...x, naPensao: reservasPensao.has(x.uh ? chaveCk(x.reserva, x.uh) : String(x.reserva).trim()), retirar: true }));
    imp.checkins = {
      arquivo: c.arquivo, data: c.data, total: c.total, emp: c.emp, empPensao, mesmaData, mesmoEmp,
      nenhumNaPensao: !lista.some(x => x.naPensao), ativo: mesmaData && mesmoEmp, lista
    };
  }
  if (!c) imp.checkins = null;
  montarItens();
}
// (re)monta os aptos da conferência a partir das pessoas do PDF, tirando os check-ins marcados;
// aptos que já estavam na tela mantêm o que foi editado
function montarItens() {
  const ck = imp.checkins;
  const tira = tiraDoCk(ck && ck.ativo ? ck.lista.filter(x => x.retirar) : []);
  const empAtual = imp.empDetectado || $("pdfEmp").value;
  const pessoas = imp.pessoasOrig.filter(p => !tira(p.reserva, p.apto)).map(p => regraDoEmp(p, empAtual));
  // conferência com o total do PDF: conta só quem o PDF marca com café (os da regra 20208 ficam à parte)
  // conferência com o total do PDF: conta o que o PDF marca com café; o efeito da regra 20208 aparece à parte
  imp.simLidos = pessoas.filter(p => p.cafePdf ?? p.cafe).length;
  imp.pelaRegra = pessoas.filter(p => p.cafeRegra === "com").length;
  imp.semPelaRegra = pessoas.filter(p => p.cafeRegra === "sem").length;
  imp.hospedesLidos = pessoas.length;
  imp.retirados = imp.pessoasOrig.length - pessoas.length;
  const anteriores = new Map(imp.itens.map(i => [i.pdf.apto + "|" + i.pdf.reserva, i]));
  imp.itens = agruparPorApto(pessoas).map(i => anteriores.get(i.apto + "|" + i.reserva) || { ...i, pdf: { ...i } });
  prepararImportacao(false);
}
function renderCheckinsStatus() {
  atualizarDrops();
  const el = $("ckStatus"); if (!el) return;
  el.innerHTML = Object.entries(checkinsLidos).map(([k, c]) =>
    `✓ <b>${esc(c.arquivo)}</b> — ${EMP[k] ? esc(EMP[k]) + " · " : ""}${c.checkins.length} check-ins de ${br(c.data || "")} <button class="linkbtn" data-tirar-ck-emp="${esc(k)}" type="button" style="color:var(--danger);padding:2px 6px">✕ remover</button>`).join("<br>");
}
// ---------- os campos de soltar PDF mostram o arquivo que está neles ----------
// arqs: [{ nome, info }] · lendo: o arquivo acabou de ser colocado e ainda está sendo lido
function estadoDrop(id, arqs, lendo = false) {
  const z = $(id), alvo = z && z.querySelector(".drop-arq"); if (!alvo) return;
  const chave = (lendo ? "lendo:" : "") + arqs.map(a => a.nome + "·" + a.info).join("|");
  if (z.dataset.arq === chave) return;
  const antes = z.dataset.arq || "";
  z.dataset.arq = chave;
  z.classList.toggle("lendo", lendo && arqs.length > 0);
  z.classList.toggle("carregado", !lendo && arqs.length > 0);
  if (!arqs.length) z.classList.remove("chegou");
  alvo.innerHTML = arqs.map(a => `<span class="arq-chip${lendo ? " lendo" : ""}"><span class="pdf-ico" aria-hidden="true"><i>PDF</i></span>
    <span class="arq-txt"><span class="arq-nome" title="${esc(a.nome)}">${esc(a.nome)}</span><span class="arq-info">${esc(a.info)}</span></span>
    <span class="arq-ok" aria-hidden="true">${lendo ? "" : "✓"}</span></span>`).join("");
  // acabou de chegar um arquivo novo: o campo dá um pulso verde
  if (!lendo && arqs.length && antes !== chave) { z.classList.remove("chegou"); void z.offsetWidth; z.classList.add("chegou"); }
}
const nomesLendo = files => [...(files || [])].filter(f => /\.pdf$/i.test(f.name) || f.type === "application/pdf").map(f => ({ nome: f.name, info: "lendo o PDF…" }));
function atualizarDrops() {
  // importação do dia: pensão em conferência e previsões de check-in lidas
  estadoDrop("pdfDrop", imp ? [{ nome: imp.arquivo, info: [EMP[$("pdfEmp").value], imp.data && br(imp.data), pl(imp.itens.length, "apto")].filter(Boolean).join(" · ") }] : []);
  estadoDrop("ckDrop", Object.entries(checkinsLidos).map(([k, c]) => ({ nome: c.arquivo, info: [EMP[k], pl(c.checkins.length, "check-in"), c.data && br(c.data)].filter(Boolean).join(" · ") })));
  // consumo do período
  const pens = [], cks = [];
  for (const k in consumo) {
    const z = consumo[k]; if (!z) continue;
    if (z.pensao) { const r = z.pensao.r; pens.push({ nome: z.pensao.arquivo, info: [EMP[k], r.dias && pl(r.dias.length, "dia"), r.dataTitulo && r.dataFim && `${br(r.dataTitulo)} a ${br(r.dataFim)}`].filter(Boolean).join(" · ") }); }
    if (z.ck) cks.push({ nome: z.ck.arquivo, info: [EMP[k], pl(z.ck.c.checkins.length, "check-in")].filter(Boolean).join(" · ") });
  }
  estadoDrop("conDrop", pens);
  estadoDrop("conCkDrop", cks);
}
// Procura a mesma estadia já cadastrada: mesmo empreendimento + nº da reserva + apto
function acharEstadia(emp, reserva, apto) {
  reserva = String(reserva || "").trim(); apto = String(apto || "").trim();
  if (!reserva) return null;
  return db.reservas.filter(r => r.emp === emp && String(r.reserva || "").trim() === reserva && String(r.apto).trim() === apto)
    .sort((a, b) => b.checkout.localeCompare(a.checkout))[0] || null;
}
// Junta o PDF com o que já existe. Regras:
//  - titular e adultos/crianças: valem os do PDF (ocupação atual)
//  - acompanhante e observação: valem os que vocês já digitaram
//  - café: se já estava COM café, continua COM café mesmo que o PDF diga NÃO
//  - saída: se já foi confirmada (ex.: dia 29), é mantida; senão vira o dia deste PDF
function prepararImportacao(tudo = true) {
  const emp = $("pdfEmp").value, data = imp.data, ontem = addDays(data, -1);
  for (const i of imp.itens) {
    if (!tudo && i._pronto) continue;   // apto que já estava na tela: mantém o que foi editado
    i._pronto = true;
    const p = i.pdf, ex = acharEstadia(emp, p.reserva, p.apto);
    Object.assign(i, { apto: p.apto, reserva: p.reserva, hospede: p.hospede, acompanhante: p.acompanhante, adultos: p.adultos, criancas: p.criancas, cafe: p.cafe, obs: p.obs });
    i.exId = ex ? ex.id : null; i.cafeMantido = false; i.cafeManual = "";
    // café marcado à mão em outro dia da mesma estadia (COM ou SEM) vale de novo hoje, mesmo contra o PDF e a regra
    const manual = (ex && cafeManualOk(ex.cafe_manual))
      // a estadia foi apagada (ex.: "Excluir relação") ou é nova: vale a marca guardada à parte
      || marcaDe(emp, p.reserva, p.apto)
      // estadias gravadas antes desta marca existir: COM café abaixo de 20208 só pode ter sido escolha de vocês
      || (ex && ex.cafe && !p.cafe && (ex.conferida || p.regra === false || p.regra === null || p.regra === undefined) ? "com" : "");
    if (manual) { i.cafeManual = manual; i.cafe = manual === "com"; i.cafeMantido = i.cafe !== p.cafe; }
    // "conferida" continua valendo no dia seguinte, a não ser que o PDF traga algo diferente
    const mudou = !!ex && (num(ex.adultos) !== num(p.adultos) || num(ex.criancas) !== num(p.criancas) || (i.cafe && !ex.cafe));
    i.conferida = !!(ex && ex.conferida && !mudou);
    i.mudou = !!(ex && ex.conferida && mudou);
    i.confEm = i.conferida ? ex.conferida_em : null; i.confPor = i.conferida ? ex.conferida_por : "";
    if (ex) {
      i.hospede = p.hospede || ex.hospede;
      // acompanhantes já digitados valem, mas nunca repetindo o titular de agora
      // (ex.: o quarto tinha "Yasmim + José" e agora o PDF traz só o José como titular)
      i.acompanhante = juntarAcomp(semTitular(ex.acompanhante || p.acompanhante, i.hospede));
      const obsEx = String(ex.obs || "").split(" · ").filter(o => o && !o.startsWith("Sem café:"));
      i.obs = [...obsEx, p.obs].filter(Boolean).join(" · ");
      i.checkin = ex.checkin < ontem ? ex.checkin : ontem;
      i.saida = ex.checkout > data ? ex.checkout : data;
      i.saidaDefinida = !saidaIncerta(ex) && ex.checkout >= data;
    } else {
      i.checkin = ontem; i.saida = data; i.saidaDefinida = false;
    }
  }
  // quem o sistema esperava para este dia e não veio no PDF (saiu antes / não está mais no hotel)
  const achados = new Set(imp.itens.map(i => i.exId).filter(Boolean));
  imp.ausentes = db.reservas
    .filter(r => r.emp === emp && hospedado(r, data) && !achados.has(r.id) && (doPdf(r) || String(r.reserva || "").trim()))
    .map(r => ({ id: r.id, apto: r.apto, reserva: r.reserva, hospede: r.hospede, checkout: r.checkout, encerrar: true }));
}
function renderRevisao() {
  const el = $("pdfRevisao");
  atualizarDrops();
  if (!imp) { el.innerHTML = ""; return; }
  const existentes = imp.itens.filter(i => i.exId).length, mantidos = imp.itens.filter(i => i.cafeMantido).length;
  const conferidas = imp.itens.filter(i => i.conferida).length, mudaram = imp.itens.filter(i => i.mudou).length;
  const pessoasCafe = imp.itens.filter(i => i.cafe).reduce((s, i) => s + (+i.adultos || 0) + (+i.criancas || 0), 0);
  const semNomeTotal = imp.itens.reduce((s, i) => { const nomes = listaAcomp(i.acompanhante); return s + Math.max(0, qtdAcomp(i.adultos, i.criancas, nomes) - nomes.length); }, 0);
  let aviso = "";
  const empRev = imp.empDetectado || $("pdfEmp").value;
  const regraTxt = (imp.pelaRegra ? ` <b>+${imp.pelaRegra}</b> com café pela regra (${textoRegraCom(empRev)}).` : "")
    + (imp.semPelaRegra ? ` <b>−${imp.semPelaRegra}</b> sem café pela regra (reserva abaixo de ${RESERVA_COM_CAFE}).` : "");
  if (imp.totalPdf !== null) aviso = imp.totalPdf === imp.simLidos
    ? `<span class="okb">✓ O PDF diz ${imp.totalPdf} cafés e foram lidos ${imp.simLidos}.${regraTxt}</span>`
    : `<div class="alerta">Atenção: o PDF diz <b>${imp.totalPdf}</b> cafés, mas foram lidos <b>${imp.simLidos}</b>. Confira a lista antes de salvar.${regraTxt}</div>`;
  // caixa dos check-ins do dia (PDF de previsão)
  const ck = imp.checkins;
  let ckHtml;
  if (ck) {
    const comIdx = ck.lista.map((x, n) => ({ x, n }));
    const saem = comIdx.filter(o => o.x.retirar), ficam = comIdx.filter(o => !o.x.retirar);
    const dia = br(ck.data || imp.data);
    const linha = ({ x, n }) => `<div class="ck-item">
        <div class="ck-quem"><b>Apto ${esc(x.uh || "?")}</b> · ${esc(x.nome || "—")}
          <small>Res. ${esc(x.reserva)} · entrada ${esc(x.hora || "14:00")}${x.naPensao ? "" : " · não está na pensão"}</small></div>
        <button type="button" class="btn small ${x.retirar ? "sec" : "sec ck-btn-tira"}" data-ck-mover="${n}"${ck.ativo ? "" : " disabled"}>${x.retirar ? "Colocar no café" : "Tirar do café"}</button>
      </div>`;
    const grupo = (cls, titulo, sub, itens, vazio) => `<div class="ck-grupo ${cls}">
        <div class="ck-gtit">${titulo} <span class="ck-n">${itens.length}</span><small>${sub}</small></div>
        ${itens.length ? itens.map(linha).join("") : `<p class="ck-vazio">${vazio}</p>`}</div>`;
    ckHtml = `<div class="ck-box">
      <b>📥 Check-ins do dia</b> — ${esc(ck.arquivo)} · ${pl(ck.lista.length, "check-in")} de ${br(ck.data || "")}${ck.total !== null && ck.total !== ck.lista.length ? ` <span class="tag mudou">o PDF diz ${ck.total}</span>` : ""}
      ${!ck.mesmaData ? `<div class="alerta">A previsão é de <b>${br(ck.data)}</b>, mas a pensão é do café de <b>${br(imp.data)}</b>. Confira se são os PDFs certos. <button class="btn-conf" id="btnCkForcar" type="button">Usar mesmo assim</button></div>` : ""}
      ${!ck.mesmoEmp ? `<div class="alerta">Esta previsão de check-in é do <b>${esc(EMP[ck.emp] || ck.emp)}</b>, mas a pensão é do <b>${esc(EMP[ck.empPensao] || ck.empPensao)}</b>. <b>Nada foi retirado.</b> Envie a previsão do ${esc(EMP[ck.empPensao] || ck.empPensao)} ou clique em "✕ remover" lá em cima.</div>` : ""}
      ${ck.mesmoEmp && ck.mesmaData && ck.nenhumNaPensao ? `<div class="alerta">Nenhuma reserva desta previsão aparece nesta pensão — confira se os dois PDFs são do mesmo empreendimento e do mesmo dia.</div>` : ""}
      <p class="hint" style="margin:4px 0 8px">Check-in do dia entra a partir das <b>14h</b>: <b>todos desta lista saem do café de ${dia}</b> e tomam café só a partir do dia seguinte.
        ${ck.ativo ? `<b>${pl(imp.retirados, "hóspede")} fora da relação.</b>` : "<b>Nada foi retirado ainda.</b>"}</p>
      <div class="ck-colunas${ficam.length ? "" : " um"}">
        ${grupo("sai", `✕ FORA do café de ${dia}`, "check-in do dia — o café começa amanhã", saem, "Ninguém.")}
        ${ficam.length ? grupo("fica", `✓ Colocados de volta no café de ${dia}`, "exceção feita à mão", ficam, "") : ""}
      </div>
    </div>`;
  } else ckHtml = `<p class="hint">💡 Envie também o <b>PDF de Previsão de Check-in do dia</b> (quadro azul acima) para tirar da relação quem ainda vai chegar às 14h.</p>`;
  const multiHtml = imp.multiDias ? `<div class="alerta" style="margin:10px 0 0">
      <b>Este PDF tem ${imp.multiDias.length} dias</b> (${br(imp.periodo[0])} a ${br(imp.periodo[1])}). A relação do café é de <b>um dia por vez</b> — escolha o dia abaixo
      (os outros dias não são somados). Para ver o consumo do período inteiro, use a aba <b>Consumo</b>.</div>` : "";
  el.innerHTML = `${multiHtml}
    <div class="row rev-head">
      ${imp.multiDias
        ? `<label>Dia do café (do PDF)<select id="impDia">${imp.multiDias.map(d => `<option value="${d}"${d === imp.data ? " selected" : ""}>${diaSemana(d)} ${br(d)}</option>`).join("")}</select></label>`
        : `<label>Data do café<input type="date" id="impData" value="${imp.data}"></label>`}
      <div class="hint" style="margin:0;flex:1"><b>${esc(imp.arquivo)}</b> · ${esc(imp.formato || "")}${imp.empDetectado ? ` · <b>${esc(EMP[imp.empDetectado] || "")}</b> (detectado no PDF)` : ""}<br>${imp.hospedesLidos} hóspedes lidos → ${pl(imp.itens.length, "apto")} ·
        <b>${pl(pessoasCafe, "pessoa")} com café</b>${semNomeTotal ? ` · <b>${semNomeTotal} acompanhante(s) sem nome</b> (campos em amarelo)` : ""}
        <br>${imp.itens.length - existentes} nova(s) ·<b>${existentes} já cadastrada(s)</b> (mantém acompanhantes, observações e café)${mantidos ? ` · <b>${mantidos} com café mantido</b>` : ""}</div>
      ${aviso}
    </div>
    ${ckHtml}
    <div class="row" style="align-items:center;margin-bottom:8px">
      <span><span class="okmark">✓</span><b>${conferidas}</b> de ${imp.itens.length} conferido(s)${mudaram ? ` · <span class="tag mudou">${mudaram} mudou(aram) no PDF — conferir de novo</span>` : ""}</span>
      <button class="btn-conf" id="btnImpConfTodos" type="button">✓ Marcar todos como conferidos</button>
    </div>
    <table class="rev">
      <thead><tr><th class="c-conf">Conferida</th><th class="c-apto">Apto</th><th class="c-res">Reserva</th><th class="c-tit">Titular</th><th class="c-acomp">Acompanhante(s)</th><th class="c-ad">Ad.</th><th class="c-cr">Cr.</th><th class="c-cafe">Café</th><th class="c-obs">Obs.</th><th class="c-rm"></th></tr></thead>
      <tbody>${imp.itens.map((i, n) => `<tr class="${i.conferida ? "conf" : i.cafe ? "" : "sem"}">
        <td class="c-conf"><label class="conf-chk"><input type="checkbox" data-i="${n}" data-f="conferida"${i.conferida ? " checked" : ""}> ${i.conferida ? "Conferida" : "Conferir"}</label>
          ${i.mudou ? '<span class="tag mudou" title="Estava conferida, mas o PDF trouxe outra quantidade de pessoas ou café">mudou</span>' : ""}</td>
        <td class="c-apto" data-label="Apto"><input data-i="${n}" data-f="apto" value="${esc(i.apto)}"><small>${i.exId ? "↻ já cadastrada" : "nova"}</small></td>
        <td class="c-res" data-label="Reserva"><input data-i="${n}" data-f="reserva" value="${esc(i.reserva)}"></td>
        <td class="c-tit" data-label="Titular"><input data-i="${n}" data-f="hospede" value="${esc(i.hospede)}" title="${esc(i.hospede)}"></td>
        <td class="c-acomp" data-label="Acompanhante(s)">${(() => {
          const nomes = listaAcomp(i.acompanhante), qtd = qtdAcomp(i.adultos, i.criancas, nomes);
          return qtd ? Array.from({ length: qtd }, (_, j) => `<input data-i="${n}" data-f="acomp" data-k="${j}" value="${esc(nomes[j] || "")}"
            placeholder="Acompanhante ${j + 1}${!nomes[j] && i.semNome ? " (sem nome no PDF)" : ""}" class="${nomes[j] ? "" : "falta"}">`).join("")
            : '<small>só o titular</small>';
        })()}</td>
        <td class="c-ad" data-label="Adultos"><input type="number" min="0" data-i="${n}" data-f="adultos" value="${num(i.adultos)}"></td>
        <td class="c-cr" data-label="Crianças"><input type="number" min="0" data-i="${n}" data-f="criancas" value="${num(i.criancas)}"></td>
        <td class="c-cafe" data-label="Café"><select data-i="${n}" data-f="cafe"><option value="1"${i.cafe ? " selected" : ""}>COM café</option><option value="0"${i.cafe ? "" : " selected"}>SEM café</option></select>
          ${i.cafeMantido ? `<small>mantido: marcado ${i.cafe ? "COM" : "SEM"} café nos dias anteriores (sem essa marca seria ${i.pdf.cafe ? "COM" : "SEM"})</small>`
            : i.cafeManual ? `<small>marcado à mão: ${i.cafe ? "COM" : "SEM"} café</small>`
            : i.cafeRegra === "com" ? `<small>pela regra: ${esc(textoRegraCom(empRev))}</small>`
            : i.cafeRegra === "sem" ? `<small>pela regra: reserva abaixo de ${RESERVA_COM_CAFE} (o PDF diz SIM)</small>` : ""}</td>
        <td class="c-obs" data-label="Obs."><input data-i="${n}" data-f="obs" value="${esc(i.obs)}"></td>
        <td class="c-rm"><button class="btn danger small" data-rm="${n}" title="Tirar da importação">✕</button></td></tr>`).join("")}
      </tbody></table>
    ${imp.ausentes.length ? `<div class="alerta" style="margin-top:12px"><b>${pl(imp.ausentes.length, "apto")} estava(m) previsto(s) para ${br(imp.data)} e não aparece(m) neste PDF.</b>
      Marcados = a estadia termina no dia anterior (o hóspede já saiu). Desmarque se for engano.
      <div style="margin-top:6px">${imp.ausentes.map((a, n) => `<label class="chk" style="padding:2px 0"><input type="checkbox" data-aus="${n}"${a.encerrar ? " checked" : ""}>
        Apto <b>${esc(a.apto)}</b>${a.reserva ? ` · Res. ${esc(a.reserva)}` : ""} · ${esc(a.hospede) || "—"} (previsto até ${br(a.checkout)})</label>`).join("")}</div></div>` : ""}
    <div class="row" style="margin-top:10px">
      <button class="btn" id="btnImpSalvar">Salvar ${pl(imp.itens.length, "apto")} no sistema</button>
      <button class="btn sec" id="btnImpCancelar">Cancelar</button>
    </div>`;
}
async function salvarImportacao() {
  const emp = $("pdfEmp").value, data = imp.data;
  if (!data) { toast("Informe a data do café."); return; }
  const usados = new Set();
  const lista = imp.itens.filter(i => String(i.apto).trim()).map(i => {
    const apto = String(i.apto).trim(), reserva = String(i.reserva || "").trim();
    // se o apto/reserva foi corrigido na conferência, procura de novo a estadia certa
    const ex = (i.exId && apto === i.pdf.apto && reserva === i.pdf.reserva) ? db.reservas.find(r => r.id === i.exId) : acharEstadia(emp, reserva, apto);
    let id = ex && !usados.has(ex.id) ? ex.id : `pdf-${emp}-${reserva || "x"}-${apto}-${data}`;
    while (usados.has(id)) id += "b";
    usados.add(id);
    const saida = i.saida && i.saida >= data ? i.saida : data;
    return {
      id, emp, apto, reserva, hospede: String(i.hospede).trim(), acompanhante: String(i.acompanhante).trim(),
      adultos: Math.max(0, parseInt(i.adultos) || 0), criancas: Math.max(0, parseInt(i.criancas) || 0),
      checkin: ex && ex.checkin < i.checkin ? ex.checkin : i.checkin, checkout: saida,
      cafe: !!i.cafe, cafe_manual: cafeManualOk(i.cafeManual), obs: String(i.obs).trim(), saida_definida: !!i.saidaDefinida,
      conferida: !!i.conferida, conferida_em: i.conferida ? (i.confEm || new Date().toISOString()) : null,
      conferida_por: i.conferida ? (i.confPor || usuarioEmail || "este computador") : ""
    };
  });
  // encerra as estadias que não vieram no PDF (marcadas na conferência)
  const encerradas = [], apagar = [];
  for (const a of imp.ausentes.filter(a => a.encerrar)) {
    const r = db.reservas.find(x => x.id === a.id); if (!r) continue;
    const fim = addDays(data, -1);
    if (fim <= r.checkin) apagar.push(r.id); else encerradas.push({ ...r, checkout: fim, saida_definida: true });
  }
  const gravar_ = lista.concat(encerradas), ids = new Set(gravar_.map(r => r.id).concat(apagar));
  db.reservas = db.reservas.filter(r => !ids.has(r.id)).concat(gravar_);
  localStorage.setItem("cafe-pdf-emp", emp);
  imp = null; renderRevisao();
  diaSel = data; renderTudo();
  // a previsão de check-in deste empreendimento já foi usada; a do outro continua esperando a pensão dele
  delete checkinsLidos[emp]; delete checkinsLidos["?"]; renderCheckinsStatus();
  if (await Store.aplicarImportacao(gravar_, apagar)) {
    toast(`${pl(lista.length, "apto")} salvo(s) para o café de ${br(data)}${encerradas.length + apagar.length ? ` · ${encerradas.length + apagar.length} estadia(s) encerrada(s)` : ""}.`, 4000);
    document.querySelector('nav button[data-tab="relacao"]').click();
  }
}

// ---------- render: reservas ----------
function botaoConf(r) {
  const quem = r.conferida && (r.conferida_por || r.conferida_em)
    ? `Conferida${r.conferida_por ? " por " + r.conferida_por : ""}${r.conferida_em ? " em " + new Date(r.conferida_em).toLocaleString("pt-BR") : ""}. Clique para desmarcar.`
    : "Clique para marcar como conferida";
  return `<button class="btn-conf${r.conferida ? " ok" : ""}" data-conf="${esc(r.id)}" title="${esc(quem)}">${r.conferida ? "✓ Conferida" : "Conferir"}</button>`;
}
function renderReservas() {
  const q = $("busca").value.trim().toLowerCase(), fe = $("filtroEmp").value, per = $("filtroPer").value, h = hoje();
  const ativas = db.reservas.filter(r => r.checkout >= h && (!fe || r.emp === fe));
  const nConf = ativas.filter(r => r.conferida).length;
  $("contConf").innerHTML = ativas.length ? `<span class="okmark">✓</span><b>${nConf}</b> de ${ativas.length} reservas hospedadas/futuras conferidas${ativas.length - nConf ? ` · <b>${ativas.length - nConf}</b> pendente(s)` : " — tudo conferido!"}` : "";
  const lista = db.reservas
    .filter(r => (!fe || r.emp === fe) &&
      (per === "todas" || (r.checkout >= h && (per === "ativas" || (per === "pendentes" ? !r.conferida : !!r.conferida)))) &&
      (!q || String(r.apto).toLowerCase().includes(q) || String(r.reserva || "").toLowerCase().includes(q) ||String(r.hospede || "").toLowerCase().includes(q) || String(r.acompanhante || "").toLowerCase().includes(q)))
    .sort((a, b) => a.checkin.localeCompare(b.checkin) || a.emp.localeCompare(b.emp) || String(a.apto).localeCompare(String(b.apto), "pt-BR", { numeric: true }));
  $("listaRes").innerHTML = lista.length ? lista.map(r => `<tr class="${r.conferida ? "conf" : ""}">
      <td class="l-conf">${botaoConf(r)}</td>
      <td class="l-emp" data-label="Emp."><span class="logo-emp logo-mini l${esc(r.emp)}" role="img" aria-label="${esc(EMP[r.emp] || r.emp)}" title="${esc(EMP[r.emp] || r.emp)}"></span></td>
      <td class="l-apto" data-label="Apto"><b>${esc(r.apto)}</b></td><td class="l-res" data-label="Reserva">${esc(r.reserva) || "—"}</td>
      <td class="l-hosp" data-label="Hóspede">${esc(r.hospede) || "—"}</td><td class="l-acomp" data-label="Acompanhante(s)">${acompDe(r).map(esc).join("<br>") || "—"}</td>
      <td class="num l-ad" data-label="Ad.">${num(r.adultos)}</td><td class="num l-cr" data-label="Cr.">${num(r.criancas)}</td>
      <td class="l-in" data-label="Café de">${br(addDays(r.checkin, 1))}</td><td class="l-out" data-label="Café até">${br(r.checkout)}</td>
      <td class="l-cafe" data-label="Café">${r.cafe ? '<span class="tag sim">COM café</span>' : '<span class="tag no">SEM café</span>'}${cafeManualOk(r.cafe_manual) ? ' <span class="tag mao" title="Marcado à mão: vale em todos os dias desta reserva">à mão</span>' : ""}</td>
      <td class="l-obs" data-label="Obs."><small>${esc(r.obs) || "—"}</small></td>
      <td class="l-acoes" style="white-space:nowrap"><button class="btn sec small icone" data-edit="${esc(r.id)}" title="Editar" aria-label="Editar apto ${esc(r.apto)}"><svg class="i" aria-hidden="true"><use href="#i-editar"/></svg></button>
        <button class="btn danger small icone" data-del="${esc(r.id)}" title="Excluir" aria-label="Excluir apto ${esc(r.apto)}"><svg class="i" aria-hidden="true"><use href="#i-lixo"/></svg></button></td></tr>`).join("")
    : `<tr><td colspan="13" class="empty">Nenhuma reserva encontrada.</td></tr>`;
}

// ---------- render: config ----------
function renderConfig() {
  const foco = document.activeElement;
  if (foco && (foco.dataset.it !== undefined || foco.id === "margem")) return; // não atrapalha quem está digitando
  $("margem").value = db.margem;
  $("listaItens").innerHTML = db.itens.map((i, n) => `<tr>
    <td><input type="text" data-it="${n}" data-f="nome" value="${esc(i.nome)}"></td>
    <td><input type="text" data-it="${n}" data-f="un" value="${esc(i.un)}" style="width:80px"></td>
    <td class="num"><input type="number" step="any" min="0" data-it="${n}" data-f="adulto" value="${num(i.adulto)}"></td>
    <td class="num"><input type="number" step="any" min="0" data-it="${n}" data-f="crianca" value="${num(i.crianca)}"></td>
    <td><button class="btn danger small" data-delit="${n}">✕</button></td></tr>`).join("");
  $("backupHint").textContent = ONLINE
    ? `Os dados ficam no banco (Supabase) e aparecem em todos os computadores logados. O backup baixa as reservas carregadas (check-out dos últimos ${DIAS_HISTORICO} dias em diante).`
    : "Os dados ficam salvos neste navegador, neste computador. Faça backup de vez em quando, ou para levar para outro computador.";
  const local = ONLINE ? lerLocal() : null;
  $("btnMigrar").hidden = !(local && local.reservas.length);
  if (local) $("btnMigrar").textContent = `Enviar ao banco os dados antigos deste navegador (${pl(local.reservas.length, "reserva")})`;
}

function renderTudo() { renderRelacao(); renderReservas(); renderConfig(); }

// ---------- excluir a relação do dia de um empreendimento ----------
// Tira o dia D de cada estadia daquele empreendimento. Quem continua hospedado em
// outros dias NÃO é apagado: só perde este dia (a estadia é encurtada ou dividida).
let ultimaExclusao = null;
async function excluirRelacao(emp, dia) {
  const afetadas = db.reservas.filter(r => r.emp === emp && hospedado(r, dia));
  const extra = (db.avulsos[dia] || {})[emp];
  if (!afetadas.length && !extra) { toast("Esta relação já está vazia."); return; }
  const ontem = addDays(dia, -1);
  const soEsteDia = afetadas.filter(r => r.checkin === ontem && r.checkout === dia).length;
  const sim = await perguntar({
    titulo: `Excluir a relação de ${br(dia)}?`, icone: "lixo", perigo: true, ok: "Excluir relação", digitar: "EXCLUIR",
    texto: `${EMP[emp]}\n• ${pl(afetadas.length, "apto")} sai(em) desta relação` +
      (afetadas.length - soEsteDia ? ` (${afetadas.length - soEsteDia} continua(m) nos outros dias da estadia)` : "") +
      (extra ? `\n• os extras do dia também são apagados` : "") +
      `\nVocê poderá desfazer logo em seguida.`
  });
  if (!sim) return;

  const originais = afetadas.map(r => ({ ...r })), gravarL = [], apagar = [], criados = [];
  for (const r of afetadas) {
    if (r.checkin === ontem && r.checkout === dia) apagar.push(r.id);                    // estadia era só este dia
    else if (r.checkout === dia) gravarL.push({ ...r, checkout: ontem });                  // tira o último dia
    else if (r.checkin === ontem) gravarL.push({ ...r, checkin: dia });                    // tira o primeiro dia
    else {                                                                                  // meio da estadia: divide
      gravarL.push({ ...r, checkout: ontem, saida_definida: true });
      const novo = { ...r, id: `${r.id}-${dia}`, checkin: dia };
      gravarL.push(novo); criados.push(novo.id);
    }
  }
  const mudou = new Set(gravarL.map(r => r.id).concat(apagar));
  db.reservas = db.reservas.filter(r => !mudou.has(r.id)).concat(gravarL);
  if (db.avulsos[dia]) delete db.avulsos[dia][emp];
  renderTudo();
  if (await Store.excluirRelacao(gravarL, apagar, dia, emp)) {
    ultimaExclusao = { originais, criados, extra: extra ? { ...extra } : null, dia, emp };
    mostrarDesfazer(`Relação de ${br(dia)} do ${EMP[emp]} excluída (${pl(afetadas.length, "apto")}).`);
  }
}
async function desfazerExclusao() {
  const u = ultimaExclusao; if (!u) return;
  ultimaExclusao = null; esconderDesfazer();
  const ids = new Set(u.originais.map(r => r.id).concat(u.criados));
  db.reservas = db.reservas.filter(r => !ids.has(r.id)).concat(u.originais);
  if (u.extra) (db.avulsos[u.dia] ||= {})[u.emp] = u.extra;
  renderTudo();
  if (await Store.desfazerExclusao(u.originais, u.criados, u.extra, u.dia, u.emp)) toast("Exclusão desfeita: a relação voltou.");
}
let desfazerTimer = null;
function mostrarDesfazer(msg) {
  $("desfazerMsg").textContent = msg; $("barraDesfazer").hidden = false;
  clearTimeout(desfazerTimer); desfazerTimer = setTimeout(esconderDesfazer, 30000);
}
function esconderDesfazer() { $("barraDesfazer").hidden = true; ultimaExclusao = null; }

// ---------- eventos ----------
document.querySelectorAll("nav button[data-tab]").forEach(b => b.onclick = () => {
  document.querySelectorAll("nav button[data-tab]").forEach(x => x.classList.toggle("active", x === b));
  document.querySelectorAll("section.tab").forEach(s => s.classList.toggle("active", s.id === "tab-" + b.dataset.tab));
  if (b.dataset.tab === "relacao") renderRelacao();
});

$("dia").onchange = e => { if (e.target.value) { diaSel = e.target.value; renderRelacao(); } };
$("btnPrev").onclick = () => { diaSel = addDays(diaSel, -1); renderRelacao(); };
$("btnNext").onclick = () => { diaSel = addDays(diaSel, 1); renderRelacao(); };
$("btnHoje").onclick = () => { diaSel = hoje(); renderRelacao(); };
$("btnAmanha").onclick = () => { diaSel = addDays(hoje(), 1); renderRelacao(); };
$("btnHistorico").onclick = abrirPainelHist;
$("histPainel").onclick = e => {
  const b = e.target.closest("[data-hdia]"); if (!b) return;
  diaSel = b.dataset.hdia; $("histPainel").hidden = true; renderRelacao();
};
$("histAviso").addEventListener("click", async e => {
  const acao = e.target.dataset && e.target.dataset.hist; if (!acao) return;
  const dia = diaSel, foto = fotoDia(dia);
  if (acao === "regravar") {
    const antes = resumo(dia).T, agora = resumoAtual(dia).T;
    if (!await perguntar({ titulo: `Regravar o histórico de ${br(dia)}?`, icone: "hist", ok: "Regravar",
      texto: `• No histórico: ${pl(antes, "pessoa")} no café\n• Dados atuais: ${pl(agora, "pessoa")} no café\nO que está salvo para este dia será substituído pelos dados atuais.` })) return;
  }
  if (await gravarHistorico([{ dia, dados: foto }])) { toast(`Relação de ${br(dia)} salva no histórico.`); renderRelacao(); }
});
$("semana").onclick = e => { const d = e.target.closest("[data-dia]"); if (d) { diaSel = d.dataset.dia; renderRelacao(); } };
$("listas").addEventListener("click", e => {
  const b = e.target.closest("[data-excluir]"); if (b) excluirRelacao(b.dataset.excluir, diaSel);
  const c = e.target.closest("[data-conf]"); if (c) alternarConferida(c.dataset.conf);
});
$("btnDesfazer").onclick = desfazerExclusao;
$("btnFecharDesfazer").onclick = esconderDesfazer;
$("listas").addEventListener("change", e => {
  const el = e.target; if (!el.dataset.ex) return;
  const emp = el.dataset.ex, dia = diaSel;
  ((db.avulsos[dia] ||= {})[emp] ||= {})[el.dataset.t] = Math.max(0, parseInt(el.value) || 0);
  el.blur(); renderRelacao(); Store.salvarExtra(dia, emp);
});
// (o botão "Imprimir relação" repetido no quadro da padaria saiu: fica só o do topo)
$("btnImprimirRel").onclick = imprimirRelacao;
$("chkPedidoPrint").checked = localStorage.getItem("cafe-print-pedido") === "1";
$("chkPedidoPrint").onchange = e => localStorage.setItem("cafe-print-pedido", e.target.checked ? "1" : "0");
async function copiarWhatsApp(dia, btn) {
  const t = textoWhatsApp(dia);
  try { await navigator.clipboard.writeText(t); }
  catch (e) { const ta = document.createElement("textarea"); ta.value = t; document.body.appendChild(ta); ta.select(); document.execCommand("copy"); ta.remove(); }
  toast("Copiado! É só colar no WhatsApp.");
  if (window.pulsarOk) pulsarOk(btn, "Copiado!");
}
$("btnCopiar").onclick = e => copiarWhatsApp(diaSel, e.currentTarget);
$("btnCopiar2").onclick = e => copiarWhatsApp(addDays(hoje(), 1), e.currentTarget);

// importação de PDF
for (const k in EMP) $("pdfEmp").add(new Option(EMP[k], k));
$("pdfEmp").addEventListener("change", () => atualizarDrops());
if (EMP[localStorage.getItem("cafe-pdf-emp")]) $("pdfEmp").value = localStorage.getItem("cafe-pdf-emp");
// dois quadros (pensão e previsão de check-in); os dois aceitam qualquer um dos PDFs, e vários de uma vez
for (const [zona, input] of [["pdfDrop", "pdfFile"], ["ckDrop", "ckFile"]]) {
  $(input).onchange = e => { estadoDrop(zona, nomesLendo(e.target.files), true); processarPdfs(e.target.files).finally(atualizarDrops); e.target.value = ""; };
  ["dragenter", "dragover"].forEach(ev => $(zona).addEventListener(ev, e => { e.preventDefault(); $(zona).classList.add("over"); }));
  ["dragleave", "drop"].forEach(ev => $(zona).addEventListener(ev, e => { e.preventDefault(); $(zona).classList.remove("over"); }));
  $(zona).addEventListener("drop", e => { e.stopPropagation(); irParaImportacao(); estadoDrop(zona, nomesLendo(e.dataTransfer.files), true); processarPdfs(e.dataTransfer.files).finally(atualizarDrops); });
}
$("ckStatus").addEventListener("click", e => {
  const b = e.target.closest("[data-tirar-ck-emp]"); if (!b) return;
  delete checkinsLidos[b.dataset.tirarCkEmp]; renderCheckinsStatus();
  if (imp) { aplicarCheckins(true); renderRevisao(); }
});
function irParaImportacao() {
  document.querySelector('nav button[data-tab="reservas"]').click();
  $("cardPdf").scrollIntoView({ behavior: "smooth", block: "start" });
}
// botão na tela principal: vai para o quadro de importação e já abre a escolha do arquivo
$("btnImportarPdf").onclick = () => { irParaImportacao(); $("pdfFile").click(); };
// soltar o PDF em qualquer lugar da página também funciona
window.addEventListener("dragover", e => { if ([...(e.dataTransfer?.types || [])].includes("Files")) e.preventDefault(); });
window.addEventListener("drop", e => {
  const fs = e.dataTransfer?.files; if (!fs || !fs.length) return;
  e.preventDefault();
  if (!$("login").hidden) { toast("Entre no sistema antes de importar o PDF."); return; }
  if ($("tab-consumo").classList.contains("active")) { estadoDrop("conDrop", nomesLendo(fs), true); processarConsumo(fs).finally(atualizarDrops); return; }   // na aba Consumo, vai para o consumo
  irParaImportacao(); estadoDrop("pdfDrop", nomesLendo(fs), true); processarPdfs(fs).finally(atualizarDrops);
});
$("pdfRevisao").addEventListener("input", e => {
  const el = e.target; if (!imp || el.dataset.i === undefined) return;
  const it = imp.itens[+el.dataset.i], f = el.dataset.f;
  if (f === "conferida") { it.conferida = el.checked; it.mudou = false; if (!el.checked) { it.confEm = null; it.confPor = ""; } return; }
  it[f] = f === "cafe" ? el.value === "1" : el.value;
  // mudou o café à mão: fica guardado e vale nos próximos dias da estadia (voltou ao que o PDF diz = sem marca)
  if (f === "cafe") { it.cafeMantido = false; it.cafeRegra = false; it.cafeManual = it.cafe === it.pdf.cafe ? "" : (it.cafe ? "com" : "sem"); }
  if (f === "reserva") {   // corrigiu o nº da reserva na conferência: a regra do 20208 vale de novo
    const r = regraCafe(el.value, imp.empDetectado || $("pdfEmp").value);
    if (r !== null && r !== it.cafe) { it.cafe = r; it.cafeRegra = r ? "com" : "sem"; it.cafeMantido = false; it.cafeManual = ""; }
  }
  if (f === "saida") it.saidaDefinida = true;
  if (f === "acomp") {   // junta os campos de acompanhante daquele apto num texto só
    delete it.acomp;
    const campos = [...document.querySelectorAll(`#pdfRevisao [data-i='${el.dataset.i}'][data-f='acomp']`)];
    it.acompanhante = juntarAcomp(campos.map(c => c.value));
    el.classList.toggle("falta", !el.value.trim());
  }
});
$("pdfRevisao").addEventListener("change", e => {
  const el = e.target; if (!imp) return;
  if (el.id === "impData") { if (el.value) { imp.data = el.value; aplicarCheckins(true); prepararImportacao(); renderRevisao(); } return; }
  if (el.id === "impDia") { selecionarDiaPdf(el.value); renderRevisao(); return; }
  if (el.dataset.aus !== undefined) { imp.ausentes[+el.dataset.aus].encerrar = el.checked; return; }
  if (["cafe", "adultos", "criancas", "saida", "conferida", "reserva"].includes(el.dataset.f)) renderRevisao(); // atualiza totais, cores e avisos
});
// trocou o empreendimento: refaz a lista (a regra do café é diferente em cada um)
$("pdfEmp").addEventListener("change", () => { if (imp) { if (!imp.empDetectado) imp.itens = []; aplicarCheckins(true); prepararImportacao(); renderRevisao(); } });
$("pdfRevisao").addEventListener("click", e => {
  if (!imp) return;
  if (e.target.dataset.rm !== undefined) { imp.itens.splice(+e.target.dataset.rm, 1); renderRevisao(); }
  if (e.target.id === "btnCkForcar" && imp.checkins) { imp.checkins.ativo = true; montarItens(); renderRevisao(); }
  const mover = e.target.closest("[data-ck-mover]");
  if (mover && imp.checkins && imp.checkins.ativo) {
    const x = imp.checkins.lista[+mover.dataset.ckMover]; if (!x) return;
    x.retirar = !x.retirar; montarItens(); renderRevisao();
    toast(`Apto ${x.uh || "?"} ${x.retirar ? "fora do" : "de volta ao"} café de ${br(imp.checkins.data || imp.data)}.`, 2500);
  }
  if (e.target.id === "btnImpConfTodos") { imp.itens.forEach(i => { i.conferida = true; i.mudou = false; }); renderRevisao(); }
  if (e.target.id === "btnImpSalvar") salvarImportacao();
  if (e.target.id === "btnImpCancelar") { imp = null; checkinsLidos = {}; renderCheckinsStatus(); renderRevisao(); }
});

// =====================================================================
//  CONSUMO DO PERÍODO (PDF de vários dias) — só calcula, não altera as reservas
// =====================================================================
async function processarConsumo(files, soCheckin = false) {
  const emp = $("conEmp").value;
  for (const file of [...(files || [])]) {
    if (!/\.pdf$/i.test(file.name) && file.type !== "application/pdf") continue;
    $("conResultado").innerHTML = '<p class="hint">Lendo o PDF…</p>';
    try {
      const { pdfjs, doc } = await abrirPdf(file);
      const tc1 = await (await doc.getPage(1)).getTextContent();
      const txt1 = semAcento(tc1.items.map(i => i.str).join("")).replace(/\s/g, "");
      const semTexto = await avisoPdfSemTexto(doc, tc1);
      if (semTexto) { $("conResultado").innerHTML = `<div class="alerta">${semTexto}</div>`; continue; }
      if (soCheckin && !txt1.includes("PREVISAODECHECK")) {
        toast(`"${file.name}" não é a Previsão de Check-in. O Controle de Pensão vai no campo 1.`, 6000);
        continue;
      }
      if (txt1.includes("PREVISAODECHECK")) {
        const c = await interpretarCheckins(doc);
        const z = (consumo[c.emp && EMP[c.emp] ? c.emp : emp] ||= {});
        if (z.ck) {   // várias previsões (ex.: uma por dia) se somam
          const chave = x => x.reserva + "|" + x.entrada;
          const ja = new Set(z.ck.c.checkins.map(chave));
          z.ck = { arquivo: z.ck.arquivo + " + " + file.name, c: { ...z.ck.c, checkins: z.ck.c.checkins.concat(c.checkins.filter(x => !ja.has(chave(x)))) } };
        } else z.ck = { arquivo: file.name, c };
      } else if (txt1.includes("LISTAGEMPARACAFE")) {
        toast("Para o consumo do período, use o Controle de Pensão do período.", 5000);
      } else {
        const r = interpretarPdf(await linhasDoDoc(doc));
        if (!r.pessoas.length) { toast("Não encontrei hóspedes nesse PDF.", 4000); continue; }
        (consumo[emp] ||= {}).pensao = { arquivo: file.name, r };
      }
    } catch (err) { console.error(err); toast("Não consegui ler o PDF: " + (err.message || err), 5000); }
  }
  renderConsumo();
}
// Café marcado à mão pela recepção em qualquer dia (tabela de marcas, reservas salvas):
// no consumo do período vale em TODOS os dias daquela reserva. Procura pela reserva + apto;
// se o apto for outro (troca de quarto), vale a marca da reserva quando ela é uma só.
function marcasDoEmp(emp) {
  const porApto = new Map(), porRes = new Map();
  const add = (res, apto, v) => {
    res = String(res ?? "").trim(); v = cafeManualOk(v);
    if (!res || !v) return;
    const k = res + "|" + String(apto ?? "").trim();
    if (!porApto.has(k)) porApto.set(k, v);
    if (!porRes.has(res)) porRes.set(res, new Set());
    porRes.get(res).add(v);
  };
  const m = objMarcas();
  for (const k in m) { const [e, res, apto] = k.split("|"); if (e === emp) add(res, apto, m[k]); }
  const doEmp = db.reservas.filter(r => r.emp === emp);
  for (const r of doEmp) add(r.reserva, r.apto, r.cafe_manual);
  // gravadas antes de existir a marca: COM café contra a regra do nº só pode ter sido escolha de vocês
  for (const r of doEmp) if (r.cafe && regraCafe(r.reserva, emp) === false) add(r.reserva, r.apto, "com");
  return (res, apto) => {
    res = String(res ?? "").trim();
    const v = porApto.get(res + "|" + String(apto ?? "").trim());
    if (v) return v;
    const s = porRes.get(res);
    return s && s.size === 1 ? [...s][0] : "";
  };
}
// Conta, dia a dia: o que o PDF diz  +/− a regra do 20208  +/− marcado à mão  − check-ins do dia (café só no dia seguinte)
function calcularConsumo(emp) {
  const z = consumo[emp]; if (!z || !z.pensao) return null;
  const r = z.pensao.r, ck = z.ck ? z.ck.c : null;
  const marca = marcasDoEmp(emp);
  const linhas = r.dias.map(dia => {
    const pes = r.pessoas.filter(p => p.dia === dia).map(p => regraDoEmp(p, emp)).map(p => {
      const v = marca(p.reserva, p.apto);
      return v && (v === "com") !== p.cafe ? { ...p, cafe: v === "com", cafeMao: v } : p;
    });
    // todo check-in do dia entra a partir das 14h: não toma o café desse dia
    const chegou = tiraDoCk(ck ? ck.checkins.filter(x => x.entrada === dia) : []);
    const fica = pes.filter(p => !chegou(p.reserva, p.apto));
    const com = fica.filter(p => p.cafe);
    // a relação do dia: os aptos hospedados naquele dia, com Café SIM/NÃO e o motivo.
    // Quem chegou à tarde (check-in do dia) NÃO aparece: ainda não estava no hotel na hora do café.
    const motivo = i => i.cafeMao ? `marcado à mão ${i.cafe ? "COM" : "SEM"} café (vale o período todo)`
      : i.cafe
      ? (i.regra === true ? textoRegraCom(emp) : "PDF: SIM")
      : (i.regra === false ? `reserva abaixo de ${RESERVA_COM_CAFE}` : "PDF: NÃO");
    const limpar = i => ({ ...i, acompanhante: juntarAcomp(semTitular(i.acompanhante, i.hospede)) });
    const relacao = agruparPorApto(fica).map(i => ({ ...limpar(i), motivo: motivo(i) })).sort((a, b) => String(a.apto).localeCompare(String(b.apto), "pt-BR", { numeric: true }) || String(a.reserva).localeCompare(String(b.reserva)));
    const comCafe = relacao.filter(i => i.cafe);
    return {
      dia, pdfSim: pes.filter(p => p.cafePdf).length, rodape: r.totalPorDia[dia] ?? null,
      comRegra: pes.filter(p => p.cafeRegra === "com").length, semRegra: pes.filter(p => p.cafeRegra === "sem").length,
      comMao: pes.filter(p => p.cafeMao === "com").length, semMao: pes.filter(p => p.cafeMao === "sem").length,
      checkins: pes.filter(p => p.cafe && chegou(p.reserva, p.apto)).length,
      pessoas: com.length, aptos: comCafe.length, aptosSem: relacao.length - comCafe.length, relacao,
      adultos: comCafe.reduce((s, i) => s + i.adultos, 0), criancas: comCafe.reduce((s, i) => s + i.criancas, 0)
    };
  });
  const soma = k => linhas.reduce((s, l) => s + (l[k] || 0), 0);
  return { linhas, periodo: [r.dataTitulo, r.dataFim], arquivo: z.pensao.arquivo, ck: z.ck,
    total: { pdfSim: soma("pdfSim"), comRegra: soma("comRegra"), semRegra: soma("semRegra"), comMao: soma("comMao"), semMao: soma("semMao"), checkins: soma("checkins"), pessoas: soma("pessoas"), aptos: soma("aptos"), adultos: soma("adultos"), criancas: soma("criancas") } };
}
// lista de aptos de um dia (mesmo formato da relação do café)
// emp: só na tela — mostra os botões para tirar/pôr o hóspede no café (na impressão não vai)
function tabelaRelacaoDia(l, emp) {
  if (!l.relacao.length) return `<p class="hint">Ninguém neste dia.</p>`;
  return `<table class="con con-lista"><thead><tr><th style="width:7%">Apto</th><th style="width:8%">Reserva</th><th>Hóspede</th><th>Acompanhante(s)</th>
      <th class="num" style="width:5%">Ad.</th><th class="num" style="width:5%">Cr.</th><th class="num" style="width:8%">Café</th><th style="width:17%">Motivo</th></tr></thead><tbody>
    ${l.relacao.map(i => `<tr class="${i.cafe ? "" : "sem"}"><td><b>${esc(i.apto)}</b></td><td>${esc(i.reserva)}</td><td>${esc(i.hospede) || "—"}</td>
      <td>${[...listaAcomp(i.acompanhante).map(esc), i.semNome ? `<i>${i.semNome} sem nome</i>` : ""].filter(Boolean).join("<br>") || "—"}</td>
      <td class="num">${i.adultos}</td><td class="num">${i.criancas}</td>
      <td class="num ${i.cafe ? "cafe-sim" : "cafe-nao"}">${i.cafe ? "SIM" : "NÃO"}</td><td><small>${esc(i.motivo)}</small>${emp && String(i.reserva || "").trim() ? botoesMao(emp, i) : ""}</td></tr>`).join("")}
    <tr class="total"><td colspan="4">TOTAL COM CAFÉ — ${pl(l.aptos, "apto")}${l.aptosSem ? ` · ${l.aptosSem} apto(s) sem café` : ""}</td>
      <td class="num">${l.adultos}</td><td class="num">${l.criancas}</td><td class="num">${l.pessoas}</td><td></td></tr>
    </tbody></table>`;
}
// botões de cada hóspede na relação do dia do Consumo: tirar do café / pôr no café / voltar ao que o PDF diz
function botoesMao(emp, i) {
  const d = `data-mao-emp="${esc(emp)}" data-mao-res="${esc(i.reserva)}" data-mao-apto="${esc(i.apto)}" data-mao-nome="${esc(i.hospede || "")}"`;
  return `<div class="mao-btns">`
    + (i.cafe ? `<button type="button" class="btn-mao tira" ${d} data-mao="sem">✕ Tirar do café</button>`
              : `<button type="button" class="btn-mao poe" ${d} data-mao="com">✓ Pôr no café</button>`)
    + (i.cafeMao ? `<button type="button" class="btn-mao volta" ${d} data-mao="" title="Apaga a marca feita à mão e volta ao que o PDF e a regra dizem">↺ Voltar ao PDF</button>` : "")
    + `</div>`;
}
// Marca à mão o café de uma reserva (vale em todos os dias dela) e grava no banco.
// As estadias já salvas com essa reserva + apto mudam junto, para a relação do dia ficar igual.
async function mudarCafeConsumo(emp, reserva, apto, nome, v) {
  const quem = `Apto ${apto} · Res. ${reserva}${nome ? " · " + nome : ""}`;
  const ok = await perguntar({
    titulo: v === "sem" ? "Tirar este hóspede do café?" : v === "com" ? "Pôr este hóspede no café?" : "Voltar ao que o PDF diz?",
    icone: v === "sem" ? "alerta" : "pergunta",
    ok: v === "sem" ? "Tirar do café" : v === "com" ? "Pôr no café" : "Voltar ao PDF",
    texto: quem + "\n"
      + (v ? `Fica marcado ${v === "com" ? "COM" : "SEM"} café à mão e vale em todos os dias dessa reserva: no relatório do consumo e na relação do dia.`
           : "A marca feita à mão é apagada e o café volta a seguir o PDF e a regra da reserva.")
  });
  if (!ok) return;
  const salvas = db.reservas.filter(r => r.emp === emp && String(r.reserva).trim() === reserva && String(r.apto).trim() === apto);
  let gravou;
  if (salvas.length) {
    const regra = regraCafe(reserva, emp);
    const novas = salvas.map(r => ({ ...r, cafe_manual: v, cafe: v ? v === "com" : (regra === null ? r.cafe : regra) }));
    const ids = new Set(novas.map(r => r.id));
    db.reservas = db.reservas.filter(r => !ids.has(r.id)).concat(novas);
    gravou = await Store.inserirReservas(novas);
    renderTudo();
  } else {
    const linhas = marcasMudadas([{ emp, reserva, apto, cafe_manual: v }]);
    gravou = !linhas.length || await gravar(async () => upsertEmLotes("cafe_marcas", linhas, { onConflict: "emp,reserva,apto" }));
  }
  // redesenha o consumo e deixa aberto o mesmo dia
  const aberto = [...$("conResultado").querySelectorAll("details.con-dia[id]")].find(x => !x.hidden);
  const y = window.scrollY;
  renderConsumo();
  if (aberto) {
    const d = document.getElementById(aberto.id);
    if (d) { d.hidden = false; d.open = true; $("conResultado").querySelectorAll(`[data-abre="${aberto.id}"]`).forEach(x => x.classList.add("sel")); }
  }
  window.scrollTo({ top: y, behavior: "instant" });
  if (gravou) toast(v === "sem" ? `${quem}: fora do café em todos os dias.` : v === "com" ? `${quem}: com café em todos os dias.` : `${quem}: voltou ao que o PDF diz.`, 4000);
}
// tela: resumo simples por dia + a relação de cada dia ao clicar + a conta detalhada escondida
function tabelaConsumo(emp, x) {
  const n = (v, s) => v ? s + v : "0";
  const maoTxt = (c, s) => [c ? "+" + c : "", s ? "−" + s : ""].filter(Boolean).join(" ") || "0";
  const nDias = x.linhas.length, maior = x.linhas.reduce((m, l) => l.pessoas > m.pessoas ? l : m, x.linhas[0] || { pessoas: 0, dia: "" });
  const media = nDias ? (x.total.pessoas / nDias).toLocaleString("pt-BR", { maximumFractionDigits: 1 }) : "0";
  const temCr = x.total.criancas > 0, id = d => `con-${emp}-${d}`;
  const topo = Math.max(1, maior.pessoas);
  // gráfico de barras: uma barra por dia, só o maior dia com número fixo; os outros mostram ao passar o mouse
  const barras = x.linhas.map(l => `<button type="button" class="barra${l === maior ? " max" : ""}" data-abre="${id(l.dia)}" title="${diaSemana(l.dia)} ${br(l.dia)}: ${pl(l.pessoas, "pessoa")} em ${pl(l.aptos, "apto")}">
      <span class="barra-v">${l.pessoas}</span><span class="barra-c" style="--h:${(l.pessoas / topo).toFixed(3)}"></span>
      <span class="barra-d">${diaSemana(l.dia)}<br>${brCurto(l.dia)}</span></button>`).join("");
  return `<div class="con-cab"><h3 class="emp-tit"><span class="logo-emp l${emp}" aria-hidden="true"></span>${esc(EMP[emp])}<small>${br(x.periodo[0])} a ${br(x.periodo[1])}</small></h3>
    <p class="hint" style="margin:0">${esc(x.arquivo)} · ${x.ck ? `previsão de check-in: ${esc(x.ck.arquivo)}` : "<b>sem previsão de check-in</b> (quem chegou à tarde pode estar contado a mais)"}</p></div>
    <div class="con-kpis">
      <div class="con-kpi forte"><span>Cafés no período</span><b>${x.total.pessoas}</b><small>${pl(nDias, "dia")}</small></div>
      <div class="con-kpi"><span>Média por dia</span><b>${media}</b><small>pessoas</small></div>
      <div class="con-kpi"><span>Dia de maior movimento</span><b>${maior.pessoas}</b><small>${maior.dia ? `${diaSemana(maior.dia)} ${br(maior.dia)}` : "—"}</small></div>
      <div class="con-kpi"><span>Diárias com café</span><b>${x.total.aptos}</b><small>aptos × dias</small></div>
    </div>
    <div class="grafico" role="img" aria-label="Pessoas com café por dia">${barras}</div>
    <table class="con con-dias"><thead><tr><th>Dia</th><th class="num">Aptos</th><th class="num">Adultos</th>${temCr ? '<th class="num">Crianças</th>' : ""}<th class="num">Pessoas com café</th><th></th></tr></thead><tbody>
      ${x.linhas.map(l => `<tr class="clicavel" data-abre="${id(l.dia)}"><td>${diaSemana(l.dia)} ${br(l.dia)}</td><td class="num">${l.aptos}</td><td class="num">${l.adultos}</td>${temCr ? `<td class="num">${l.criancas}</td>` : ""}<td class="num"><b>${l.pessoas}</b></td><td class="num ver">ver relação ›</td></tr>`).join("")}
      <tr class="total"><td>TOTAL DO PERÍODO</td><td class="num">${x.total.aptos}</td><td class="num">${x.total.adultos}</td>${temCr ? `<td class="num">${x.total.criancas}</td>` : ""}<td class="num"><b>${x.total.pessoas}</b></td><td></td></tr>
    </tbody></table>
    ${x.linhas.map(l => `<details class="con-dia" id="${id(l.dia)}" hidden><summary>${diaSemana(l.dia)} ${br(l.dia)} — <b>${pl(l.pessoas, "pessoa")}</b> em ${pl(l.aptos, "apto")}<span class="fechar">fechar ✕</span></summary>${tabelaRelacaoDia(l, emp)}</details>`).join("")}
    <details class="con-dia"><summary>Como a conta foi feita (PDF × regras)</summary>
    <div style="overflow-x:auto"><table class="con">
      <thead><tr><th>Dia</th><th class="num">PDF diz (SIM)</th><th class="num">+ COM pela regra (${CAFE_SEMPRE[emp] ? "café sempre incluso" : "≥ " + RESERVA_COM_CAFE})</th><th class="num">− SEM pela regra (&lt; ${RESERVA_COM_CAFE})</th>
        <th class="num">± Marcado à mão</th><th class="num">− Check-ins do dia</th><th class="num">Aptos com café</th><th class="num">Pessoas com café</th></tr></thead>
      <tbody>${x.linhas.map(l => `<tr><td>${diaSemana(l.dia)} ${br(l.dia)}</td>
        <td class="num">${l.pdfSim}${l.rodape !== null && l.rodape !== l.pdfSim ? ` <span class="tag mudou">rodapé ${l.rodape}</span>` : ""}</td>
        <td class="num">${n(l.comRegra, "+")}</td><td class="num">${n(l.semRegra, "−")}</td><td class="num">${maoTxt(l.comMao, l.semMao)}</td><td class="num">${n(l.checkins, "−")}</td>
        <td class="num">${l.aptos}</td><td class="num"><b>${l.pessoas}</b></td></tr>`).join("")}
        <tr class="total"><td>TOTAL DO PERÍODO</td><td class="num">${x.total.pdfSim}</td><td class="num">${n(x.total.comRegra, "+")}</td><td class="num">${n(x.total.semRegra, "−")}</td><td class="num">${maoTxt(x.total.comMao, x.total.semMao)}</td>
          <td class="num">${n(x.total.checkins, "−")}</td><td class="num">${x.total.aptos}</td><td class="num"><b>${x.total.pessoas}</b></td></tr>
      </tbody></table></div></details>`;
}
// impressão: uma página por dia (relação) e, no final, o resumo do período inteiro
function htmlImpressaoConsumo() {
  const emps = Object.keys(EMP).filter(e => calcularConsumo(e));
  const calc = Object.fromEntries(emps.map(e => [e, calcularConsumo(e)]));
  const cab = (titulo, sub, dir, quais) => `<div class="r-head"><div class="r-marca">${logosImpressao(quais)}<div><div class="r-tit">${titulo}</div><div class="r-sub">${sub}</div></div></div><div class="r-data">${dir}</div></div>`;
  let h = "";
  for (const e of emps) for (const l of calc[e].linhas) {
    h += `<section class="pag">${cab("RELAÇÃO DO CAFÉ DA MANHÃ", esc(EMP[e]) + " · consumo do período", `${diaSemana(l.dia)}<b>${br(l.dia)}</b>`, [e])}
      <p class="r-obs"><b>${pl(l.pessoas, "pessoa")} com café</b> (${pl(l.adultos, "adulto")}${l.criancas ? `, ${pl(l.criancas, "criança")}` : ""}) em ${pl(l.aptos, "apto")}.</p>
      ${tabelaRelacaoDia(l)}</section>`;
  }
  // resumo final
  const dias = [...new Set(emps.flatMap(e => calc[e].linhas.map(l => l.dia)))].sort();
  const v = (e, d, k) => { const l = calc[e].linhas.find(x => x.dia === d); return l ? l[k] : 0; };
  h += `<section>${cab("CONSUMO DO CAFÉ — RESUMO DO PERÍODO", emps.map(e => esc(EMP[e])).join(" · "), `período<b>${br(dias[0])} a ${br(dias[dias.length - 1])}</b>`, emps)}
    <table><thead><tr><th>Dia</th>${emps.map(e => `<th class="num">${esc(EMP[e])}<br><small>aptos · pessoas</small></th>`).join("")}<th class="num">Total de cafés</th></tr></thead><tbody>
    ${dias.map(d => `<tr><td>${diaSemana(d)} ${br(d)}</td>${emps.map(e => `<td class="num">${v(e, d, "aptos")} · <b>${v(e, d, "pessoas")}</b></td>`).join("")}
      <td class="num"><b>${emps.reduce((s, e) => s + v(e, d, "pessoas"), 0)}</b></td></tr>`).join("")}
    <tr class="total"><td>TOTAL DO PERÍODO</td>${emps.map(e => `<td class="num">${calc[e].total.aptos} · <b>${calc[e].total.pessoas}</b></td>`).join("")}
      <td class="num"><b>${emps.reduce((s, e) => s + calc[e].total.pessoas, 0)}</b></td></tr></tbody></table>
    ${emps.map(e => `<p class="r-obs">${esc(EMP[e])}: ${esc(calc[e].arquivo)}${calc[e].ck ? ` · previsão de check-in: ${esc(calc[e].ck.arquivo)}` : " · <b>sem previsão de check-in</b> (quem chegou à tarde pode estar contado a mais)"}</p>`).join("")}
    <div class="r-assin"><div>Recepção (nome / assinatura)</div><div>Restaurante (nome / assinatura)</div></div>
    <div class="r-rodape">Gerado em ${new Date().toLocaleString("pt-BR")}${usuarioEmail ? " por " + esc(usuarioEmail) : ""}.
      Regras: 9006 Suites — reserva a partir de ${RESERVA_COM_CAFE} = COM café, abaixo = SEM; Reserva Madero — café sempre incluso; café marcado à mão pela recepção vale em todos os dias da reserva; check-in do dia só toma café no dia seguinte.</div></section>`;
  return h;
}
function htmlConsumo() {
  const emps = Object.keys(EMP).filter(e => calcularConsumo(e));
  if (!emps.length) return "";
  const calc = Object.fromEntries(emps.map(e => [e, calcularConsumo(e)]));
  let h = emps.map(e => tabelaConsumo(e, calc[e])).join("");
  if (emps.length > 1) {   // os dois empreendimentos juntos, por dia
    const dias = [...new Set(emps.flatMap(e => calc[e].linhas.map(l => l.dia)))].sort();
    const v = (e, d) => (calc[e].linhas.find(l => l.dia === d) || {}).pessoas ?? "—";
    h += `<h3 class="con-tit">Total geral (pessoas com café)</h3><table class="con"><thead><tr><th>Dia</th>${emps.map(e => `<th class="num">${esc(EMP[e])}</th>`).join("")}<th class="num">Total</th></tr></thead><tbody>
      ${dias.map(d => `<tr><td>${diaSemana(d)} ${br(d)}</td>${emps.map(e => `<td class="num">${v(e, d)}</td>`).join("")}<td class="num"><b>${emps.reduce((s, e) => s + (+v(e, d) || 0), 0)}</b></td></tr>`).join("")}
      <tr class="total"><td>TOTAL</td>${emps.map(e => `<td class="num">${calc[e].total.pessoas}</td>`).join("")}<td class="num">${emps.reduce((s, e) => s + calc[e].total.pessoas, 0)}</td></tr></tbody></table>`;
  }
  return h;
}
// quadro do campo 2: quais previsões estão carregadas e quem cada uma tira, dia a dia
function renderCkConsumo() {
  const emps = Object.keys(consumo).filter(e => consumo[e].ck);
  $("conCkStatus").innerHTML = emps.map(e => {
    const z = consumo[e], cks = z.ck.c.checkins, dias = z.pensao ? z.pensao.r.dias : null;
    const porDia = {};
    for (const x of cks) porDia[x.entrada] = (porDia[x.entrada] || 0) + 1;
    const linhas = Object.keys(porDia).sort().map(d => `<li><b>${br(d)}</b>: ${porDia[d]} check-in(s) — ficam SEM café nesse dia (entrada a partir das 14h)`
      + (dias && !dias.includes(d) ? ` <span class="tag mudou">fora do período do PDF</span>` : "") + `</li>`).join("");
    return `<div class="ck-box"><b>✓ Previsão de check-in — ${esc(EMP[e])}</b> <small>(${esc(z.ck.arquivo)})</small>
      <button class="btn sec" type="button" data-tirar-ck="${esc(e)}" style="float:right;padding:2px 10px">✕ Tirar</button>
      <ul class="ck-lista">${linhas || "<li>Nenhum check-in encontrado nesse PDF.</li>"}</ul>
      ${z.pensao ? "" : `<p class="hint" style="margin:4px 0 0">Agora solte o <b>Controle de Pensão do período</b> no campo 1.</p>`}</div>`;
  }).join("");
}
$("conCkStatus").addEventListener("click", e => {
  const emp = e.target.dataset && e.target.dataset.tirarCk;
  if (emp && consumo[emp]) { delete consumo[emp].ck; renderConsumo(); }
});
function renderConsumo() {
  atualizarDrops();
  renderCkConsumo();
  const h = htmlConsumo(), el = $("conResultado");
  el.innerHTML = ""
    + (h ? `${h}<div class="row" style="margin-top:12px"><button class="btn" id="btnConImprimir" type="button"><svg class="i" aria-hidden="true"><use href="#i-print"/></svg>Imprimir consumo</button>
        <button class="btn sec" id="btnConLimpar" type="button">Limpar</button></div>` : "");
}
$("conResultado").addEventListener("click", e => {
  const bm = e.target.closest("[data-mao]");
  if (bm) { const s = bm.dataset; mudarCafeConsumo(s.maoEmp, s.maoRes, s.maoApto, s.maoNome, s.mao); return; }
  // clicar num dia (tabela ou barra) abre a relação daquele dia logo abaixo; clicar de novo fecha
  const ab = e.target.closest("[data-abre]");
  if (ab) {
    const d = document.getElementById(ab.dataset.abre); if (!d) return;
    const abrir = d.hidden;
    $("conResultado").querySelectorAll("details.con-dia[id]").forEach(x => { x.hidden = true; x.open = false; });
    $("conResultado").querySelectorAll("[data-abre].sel").forEach(x => x.classList.remove("sel"));
    if (abrir) {
      d.hidden = false; d.open = true;
      $("conResultado").querySelectorAll(`[data-abre="${ab.dataset.abre}"]`).forEach(x => x.classList.add("sel"));
      d.scrollIntoView({ behavior: "smooth", block: "start" });
    }
    return;
  }
  const fe = e.target.closest("details.con-dia[id] summary");
  if (fe) { e.preventDefault(); const d = fe.parentElement; d.hidden = true; d.open = false; $("conResultado").querySelectorAll("[data-abre].sel").forEach(x => x.classList.remove("sel")); return; }
  if (e.target.id === "btnConLimpar") { for (const k in consumo) delete consumo[k]; renderConsumo(); }
  if (e.target.id === "btnConImprimir") {
    imprimindoConsumo = true;
    $("relatorio").innerHTML = htmlImpressaoConsumo();
    abrirImpressao();
  }
});
for (const k in EMP) $("conEmp").add(new Option(EMP[k], k));
$("conFile").onchange = e => { estadoDrop("conDrop", nomesLendo(e.target.files), true); processarConsumo(e.target.files).finally(atualizarDrops); e.target.value = ""; };
["dragenter", "dragover"].forEach(ev => $("conDrop").addEventListener(ev, e => { e.preventDefault(); $("conDrop").classList.add("over"); }));
["dragleave", "drop"].forEach(ev => $("conDrop").addEventListener(ev, e => { e.preventDefault(); $("conDrop").classList.remove("over"); }));
$("conDrop").addEventListener("drop", e => { e.stopPropagation(); estadoDrop("conDrop", nomesLendo(e.dataTransfer.files), true); processarConsumo(e.dataTransfer.files).finally(atualizarDrops); });
$("conCkFile").onchange = e => { estadoDrop("conCkDrop", nomesLendo(e.target.files), true); processarConsumo(e.target.files, true).finally(atualizarDrops); e.target.value = ""; };
["dragenter", "dragover"].forEach(ev => $("conCkDrop").addEventListener(ev, e => { e.preventDefault(); $("conCkDrop").classList.add("over"); }));
["dragleave", "drop"].forEach(ev => $("conCkDrop").addEventListener(ev, e => { e.preventDefault(); $("conCkDrop").classList.remove("over"); }));
$("conCkDrop").addEventListener("drop", e => { e.stopPropagation(); estadoDrop("conCkDrop", nomesLendo(e.dataTransfer.files), true); processarConsumo(e.dataTransfer.files, true).finally(atualizarDrops); });

// formulário de reserva
for (const k in EMP) { $("fEmp").add(new Option(EMP[k], k)); $("filtroEmp").add(new Option(EMP[k], k)); }
let editId = null;
// campos de acompanhante do cadastro manual (os nomes digitados ficam guardados mesmo se a quantidade mudar)
let acompForm = [];
const qtdAcompForm = () => Math.min(29, Math.max(num($("fAd").value) + num($("fCr").value) - 1, 0));
function renderAcompForm() {
  const qtd = qtdAcompForm(), box = $("fAcompBox");
  box.innerHTML = qtd
    ? Array.from({ length: qtd }, (_, j) => `<input data-acomp="${j}" placeholder="Acompanhante ${j + 1}" value="${esc(acompForm[j] || "")}">`).join("")
    : '<span class="hint" style="margin:0">Só o titular (1 pessoa) — sem acompanhantes.</span>';
}
$("fAcompBox").addEventListener("input", e => { const j = e.target.dataset.acomp; if (j !== undefined) acompForm[+j] = e.target.value; });
["fAd", "fCr"].forEach(id => $(id).addEventListener("input", renderAcompForm));
function limparForm() {
  editId = null; $("formRes").reset();
  $("fIn").value = hoje(); $("fOut").value = addDays(hoje(), 1);
  acompForm = []; renderAcompForm();
  $("formTitulo").textContent = "Nova reserva"; $("btnSalvar").textContent = "Adicionar"; $("btnCancelar").style.display = "none";
}
// reserva nova com número acima de 20208 já marca café incluso
// reserva nova: o nº decide o café (a partir de 20208 = COM; abaixo = SEM). Dá para mudar à mão depois.
const regraForm = () => { const r = regraCafe($("fReserva").value, $("fEmp").value); if (!editId && r !== null) $("fCafe").checked = r; };
$("fReserva").addEventListener("input", regraForm);
$("fEmp").addEventListener("change", regraForm);
$("fIn").onchange = () => { if ($("fIn").value && (!$("fOut").value || $("fOut").value <= $("fIn").value)) $("fOut").value = addDays($("fIn").value, 1); };
$("formRes").onsubmit = async e => {
  e.preventDefault();
  const r = {
    id: editId || uid(), emp: $("fEmp").value, apto: $("fApto").value.trim(), reserva: $("fReserva").value.trim(), hospede: $("fHosp").value.trim(), acompanhante: juntarAcomp(acompForm.slice(0, qtdAcompForm())),
    adultos: Math.max(0, parseInt($("fAd").value) || 0), criancas: Math.max(0, parseInt($("fCr").value) || 0),
    checkin: $("fIn").value, checkout: $("fOut").value, cafe: $("fCafe").checked, obs: $("fObs").value.trim()
  };
  // saída confirmada: reserva digitada à mão, ou check-out alterado aqui; senão mantém como estava
  const orig = editId ? db.reservas.find(x => x.id === editId) : null;
  r.saida_definida = !orig || !saidaIncerta(orig) || r.checkout !== orig.checkout;
  if (orig) Object.assign(r, { conferida: !!orig.conferida, conferida_em: orig.conferida_em || null, conferida_por: orig.conferida_por || "" }); // editar não tira a marca
  // café diferente da regra do nº = escolha de vocês, vale nos próximos PDFs; sem regra, guarda quando mexeram no café
  const regraR = regraCafe(r.reserva, r.emp), manualAntes = orig ? cafeManualOk(orig.cafe_manual) : "";
  r.cafe_manual = regraR !== null ? (r.cafe === regraR ? "" : r.cafe ? "com" : "sem")
    : (orig && r.cafe !== !!orig.cafe) ? (r.cafe ? "com" : "sem") : (manualAntes && (manualAntes === "com") === r.cafe ? manualAntes : "");
  if (r.checkout <= r.checkin) { toast("O check-out precisa ser depois do check-in."); return; }
  const faltam = Math.max(0, r.adultos + r.criancas - 1 - listaAcomp(r.acompanhante).length);
  if (faltam && !await perguntar({ titulo: "Falta nome de acompanhante", icone: "alerta", ok: "Salvar assim mesmo", cancelar: "Preencher nomes",
    texto: `O apto ${r.apto} tem ${r.adultos + r.criancas} pessoas, mas falta o nome de ${faltam} acompanhante(s).` })) {
    const vazio = [...document.querySelectorAll("#fAcompBox input")].find(i => !i.value.trim()); if (vazio) vazio.focus(); return;
  }
  const editando = !!editId;
  if (editando) db.reservas = db.reservas.map(x => x.id === editId ? r : x); else db.reservas.push(r);
  const empAnterior = r.emp; limparForm(); $("fEmp").value = empAnterior; $("fApto").focus();
  renderTudo();
  if (await Store.salvarReserva(r)) { toast(editando ? "Reserva atualizada." : `Apto ${r.apto} adicionado.`); if (window.pulsarOk) pulsarOk($("btnSalvar"), editando ? "Salvo!" : "Adicionado!"); }
};
$("btnCancelar").onclick = limparForm;
// marcar / desmarcar "conferida" (vale na lista de reservas e na relação do dia)
async function alternarConferida(id) {
  const r = db.reservas.find(x => x.id === id); if (!r) return;
  const novo = { ...r, conferida: !r.conferida, conferida_em: !r.conferida ? new Date().toISOString() : null, conferida_por: !r.conferida ? (usuarioEmail || "este computador") : "" };
  db.reservas = db.reservas.map(x => x.id === id ? novo : x);
  renderReservas(); renderRelacao();
  if (await Store.salvarReserva(novo)) toast(novo.conferida ? `Apto ${novo.apto} conferido ✓` : `Apto ${novo.apto} voltou para pendente.`);
}
$("listaRes").onclick = async e => {
  const conf = e.target.closest("[data-conf]"); if (conf) { alternarConferida(conf.dataset.conf); return; }
  const bt = e.target.closest("[data-edit],[data-del]"), ed = bt && bt.dataset.edit, del = bt && bt.dataset.del;
  if (ed) {
    const r = db.reservas.find(x => x.id === ed); if (!r) return;
    editId = r.id; $("fEmp").value = r.emp; $("fApto").value = r.apto; $("fReserva").value = r.reserva || ""; $("fHosp").value = r.hospede || "";
    $("fAd").value = r.adultos; $("fCr").value = r.criancas; acompForm = acompDe(r); renderAcompForm(); $("fIn").value = r.checkin; $("fOut").value = r.checkout;
    $("fCafe").checked = r.cafe; $("fObs").value = r.obs || "";
    $("formTitulo").textContent = `Editando apto ${r.apto}`; $("btnSalvar").textContent = "Salvar alterações"; $("btnCancelar").style.display = "";
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  if (del) {
    const r = db.reservas.find(x => x.id === del);
    if (r && await perguntar({ titulo: `Excluir a reserva do apto ${r.apto}?`, icone: "lixo", perigo: true, ok: "Excluir",
      texto: `${EMP[r.emp]}${r.hospede ? " · " + r.hospede : ""}${r.reserva ? " · Res. " + r.reserva : ""}` })) {
      db.reservas = db.reservas.filter(x => x.id !== del); renderTudo();
      if (await Store.excluirReserva(del)) toast("Reserva excluída.");
    }
  }
};
["busca", "filtroEmp", "filtroPer"].forEach(id => $(id).addEventListener("input", renderReservas));

// importação por colar
$("btnImport").onclick = async () => {
  const linhas = $("txtImport").value.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  const novas = [], erros = [];
  linhas.forEach((l, n) => {
    const c = l.split(l.includes("\t") ? "\t" : ";").map(x => x.trim());
    const empTxt = (c[0] || "").toLowerCase();
    const emp = empTxt.includes("9006") ? "9006" : empTxt.includes("madero") ? "madero" : null;
    const ci = parseData(c[5]), co = parseData(c[6]);
    if (!emp || !c[1] || !ci || !co || co <= ci) { erros.push(n + 1); return; }
    const cafeTxt = (c[8] || "").trim().toLowerCase();
    const cafe = !(cafeTxt === "n" || cafeTxt === "nao" || cafeTxt === "não" || cafeTxt === "sem" || cafeTxt === "sem café" || cafeTxt === "0");
    novas.push({ id: uid(), emp, apto: c[1], hospede: c[2] || "", acompanhante: c[7] || "", adultos: Math.max(0, parseInt(c[3]) || 0), criancas: Math.max(0, parseInt(c[4]) || 0), checkin: ci, checkout: co, cafe, obs: "" });
  });
  if (!novas.length) { toast("Nenhuma linha válida." + (erros.length ? ` Linhas com problema: ${erros.slice(0, 8).join(", ")}` : ""), 4000); return; }
  db.reservas.push(...novas); renderTudo();
  if (await Store.inserirReservas(novas)) {
    $("txtImport").value = ""; if (window.pulsarOk) pulsarOk($("btnImport"), "Importado!");
    toast(`${novas.length} reserva(s) importada(s)` + (erros.length ? ` · linhas ignoradas: ${erros.slice(0, 8).join(", ")}${erros.length > 8 ? "…" : ""}` : ""), 4000);
  }
};

// itens do pedido
$("listaItens").addEventListener("change", e => {
  const el = e.target; if (el.dataset.it === undefined) return;
  const it = db.itens[+el.dataset.it], f = el.dataset.f;
  it[f] = (f === "adulto" || f === "crianca") ? Math.max(0, parseFloat(el.value) || 0) : el.value.trim();
  renderRelacao(); Store.salvarConfig();
});
$("listaItens").onclick = e => {
  if (e.target.dataset.delit !== undefined) { db.itens.splice(+e.target.dataset.delit, 1); renderConfig(); renderRelacao(); Store.salvarConfig(); }
};
$("btnAddItem").onclick = () => { db.itens.push({ nome: "", un: "un", adulto: 1, crianca: 0 }); renderConfig(); Store.salvarConfig(); };
$("margem").onchange = e => { db.margem = Math.max(0, parseFloat(e.target.value) || 0); e.target.blur(); renderRelacao(); Store.salvarConfig(); };

// backup
$("btnExport").onclick = () => {
  const blob = new Blob([JSON.stringify(db, null, 2)], { type: "application/json" });
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `backup-cafe-${hoje()}.json`; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};
$("fileImport").onchange = e => {
  const f = e.target.files[0]; if (!f) return;
  const fr = new FileReader();
  fr.onload = async () => {
    e.target.value = "";
    let d;
    try { d = JSON.parse(fr.result); if (!Array.isArray(d.reservas)) throw 0; }
    catch (err) { toast("Arquivo de backup inválido."); return; }
    d = Object.assign(novoDB(), d);
    if (ONLINE) {
      if (!await perguntar({ titulo: "Enviar backup para o banco?", icone: "nuvem", ok: "Enviar backup",
        texto: `${pl(d.reservas.length, "reserva")} neste backup.\nReservas iguais (mesmo código) serão atualizadas; as outras continuam lá.` })) return;
      if (await Store.enviarTudo(d)) { toast("Backup enviado ao banco."); agendarRecarga(); }
    } else {
      if (!await perguntar({ titulo: "Restaurar backup?", icone: "alerta", perigo: true, ok: "Restaurar",
        texto: `${pl(d.reservas.length, "reserva")} neste backup.\nOs dados atuais deste computador serão substituídos.` })) return;
      db = d; await gravar(); renderTudo(); toast("Backup restaurado.");
    }
  };
  fr.readAsText(f);
};
$("btnMigrar").onclick = async () => {
  const local = lerLocal(); if (!local) return;
  if (!await perguntar({ titulo: "Enviar dados para o banco?", icone: "nuvem", ok: "Enviar",
    texto: `${pl(local.reservas.length, "reserva")} estavam salvas só neste navegador.` })) return;
  $("btnMigrar").disabled = true;
  if (await Store.enviarTudo(local)) {
    localStorage.setItem(KEY + "-migrado-" + hoje(), localStorage.getItem(KEY));
    localStorage.removeItem(KEY);
    toast("Dados enviados ao banco!"); agendarRecarga();
  }
  $("btnMigrar").disabled = false;
};
$("btnLimparAntigas").onclick = async () => {
  const lim = addDays(hoje(), -30), n = db.reservas.filter(r => r.checkout < lim).length;
  if (!n) { toast("Nenhuma reserva antiga para apagar."); return; }
  if (await perguntar({ titulo: "Apagar reservas antigas?", icone: "lixo", perigo: true, ok: "Apagar",
    texto: `${pl(n, "reserva")} com check-out antes de ${br(lim)}.\nNão dá para desfazer. O histórico da relação de cada dia continua guardado.` })) {
    db.reservas = db.reservas.filter(r => r.checkout >= lim);
    for (const d in db.avulsos) if (d < lim) delete db.avulsos[d];
    renderTudo();
    if (await Store.apagarAntigas(lim)) toast(`${pl(n, "reserva")} apagada(s).`);
  }
};

// ---------- login / sessão (modo online) ----------
let sessaoAtiva = false, canal = null;
function mostrarLogin(msg) { $("login").hidden = false; $("lErro").textContent = msg || ""; setTimeout(() => $("lEmail").focus(), 50); }
async function iniciarSessao() {
  sessaoAtiva = true; $("login").hidden = true; $("btnSair").hidden = false;
  setStatus("wait", "carregando…");
  try { await carregar(); setStatus("ok", "online"); }
  catch (err) { console.error(err); setStatus("err", "erro ao carregar"); toast("Erro ao carregar do banco: " + (err.message || err), 6000); }
  if (!canal) {
    canal = sb.channel("cafe-mudancas");
    for (const t of ["reservas", "extras", "config"]) canal.on("postgres_changes", { event: "*", schema: "public", table: t }, agendarRecarga);
    canal.subscribe();
  }
}
function encerrarSessao() {
  sessaoAtiva = false; $("btnSair").hidden = true;
  if (canal) { sb.removeChannel(canal); canal = null; }
  db = novoDB(); histPronto = false; for (const d in histBusca) delete histBusca[d];
  renderTudo(); setStatus("err", "desconectado"); mostrarLogin();
}
$("formLogin").onsubmit = async e => {
  e.preventDefault();
  $("btnEntrar").disabled = true; $("lErro").textContent = "";
  const { error } = await sb.auth.signInWithPassword({ email: $("lEmail").value.trim(), password: $("lSenha").value });
  $("btnEntrar").disabled = false;
  if (error) { $("lErro").textContent = /invalid/i.test(error.message) ? "E-mail ou senha incorretos." : error.message; return; }
  $("lSenha").value = "";
};
$("btnSair").onclick = async () => {
  if (await perguntar({ titulo: "Sair do sistema?", icone: "sair", ok: "Sair",
    texto: "Você vai precisar entrar de novo com e-mail e senha neste computador." })) sb.auth.signOut();
};

async function iniciar() {
  limparForm();
  renderTudo();
  if (!CONFIGURADO) { setStatus("", "modo local (só este PC)"); return; }
  if (!sb) {
    setStatus("err", "sem internet");
    mostrarLogin("Não foi possível carregar a conexão com o banco. Verifique a internet e aperte F5.");
    $("btnEntrar").disabled = true; return;
  }
  sb.auth.onAuthStateChange((evento, sessao) => {
    // adia para fora do callback (recomendação do Supabase)
    usuarioEmail = (sessao && sessao.user && sessao.user.email) || "";
    setTimeout(() => {
      if (sessao && !sessaoAtiva) iniciarSessao();
      else if (!sessao && sessaoAtiva) encerrarSessao();
    }, 0);
  });
  const { data } = await sb.auth.getSession();
  if (!data.session) { setStatus("err", "faça login"); mostrarLogin(); }
  // recarrega ao voltar para a janela e a cada 2 min (garantia caso o tempo real caia)
  window.addEventListener("focus", agendarRecarga);
  setInterval(agendarRecarga, 120000);
}

// atualiza "hoje/amanhã" se a página ficar aberta virando a noite
let ultimoHoje = hoje();
setInterval(() => { if (hoje() !== ultimoHoje) { ultimoHoje = hoje(); diaSel = addDays(ultimoHoje, 1); renderRelacao(); } }, 60000);

iniciar();
