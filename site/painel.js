"use strict";
const NOMES = {
  tudo: "Tudo", exploradas: "Em exploração", ransomware: "Ransomware", phishing: "Phishing e golpes",
  malware: "Malware", apt: "APT e espionagem", vazamentos: "Vazamentos",
  vulnerabilidades: "Vulnerabilidades", atualizacoes: "Atualizações", geral: "Outras notícias",
};
const POR_PAGINA = 60;
// Fontes que publicam em lote. No "Tudo", ficam recolhidas para não esconder as notícias.
const LOTES = {
  "NVD": ["CVE crítica", "CVEs críticas"],
  "Microsoft MSRC": ["aviso da Microsoft", "avisos da Microsoft"],
  "Ubuntu": ["aviso do Ubuntu", "avisos do Ubuntu"],
};
const KEV = "CISA KEV", NO_ALERTA = 4;
const $ = id => document.getElementById(id);
const el = (tag, classe, texto) => {
  const n = document.createElement(tag);
  if (classe) n.className = classe;
  if (texto != null) n.textContent = texto; // nunca innerHTML: o texto vem de fora
  return n;
};
const guardar = {
  ler(k) { try { return localStorage.getItem(k); } catch { return null; } },
  gravar(k, v) { try { localStorage.setItem(k, v); } catch { /* sem armazenamento, segue sem marcar novidades */ } },
};
const simples = t => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

let dados = null, categoria = "tudo", limite = POR_PAGINA;
const visitaAnterior = guardar.ler("ultima-visita");
const pedida = decodeURIComponent(location.hash.slice(1));
if (Object.hasOwn(NOMES, pedida)) categoria = pedida;

const hora = d => d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
// Itens só com o dia (CISA) ficam na data do calendário, sem converter o fuso.
const diaDe = i => i.so_dia ? new Date(i.data.slice(0, 10) + "T12:00:00") : new Date(i.data);
const chaveDia = d => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
function nomeDia(d) {
  const hoje = new Date(), ontem = new Date();
  ontem.setDate(hoje.getDate() - 1);
  if (chaveDia(d) === chaveDia(hoje)) return "Hoje";
  if (chaveDia(d) === chaveDia(ontem)) return "Ontem";
  const t = d.toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" });
  return t[0].toUpperCase() + t.slice(1);
}
const contem = (i, termo) => !termo || simples(`${i.titulo} ${i.resumo} ${i.fonte}`).includes(termo);
const naCategoria = (i, c) => c === "tudo" || i.categorias.includes(c);

function icone(cat) {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg"), use = document.createElementNS(ns, "use");
  use.setAttribute("href", "#i-" + cat);
  svg.setAttribute("aria-hidden", "true");
  svg.append(use);
  return svg;
}
// "CVE-2026-1: descrição" vira número e texto separados, para não repetir a descrição.
function partir(i) {
  const m = /^(CVE-\d{4}-\d+): (.+)$/.exec(i.titulo);
  if (!m) return { titulo: i.titulo, texto: i.resumo };
  if (i.fonte === "NVD") return { titulo: m[1], texto: i.resumo };
  return { titulo: m[2].replace(/ Vulnerability$/, ""), texto: i.resumo, cve: m[1] };
}
function link(i, texto) {
  const a = el("a", "", texto);
  if (/^https?:\/\//.test(i.link)) a.href = i.link;
  a.target = "_blank"; a.rel = "noopener noreferrer";
  if (i.idioma === "en") a.lang = "en";
  return a;
}
function prazo(i) {
  const dia = i.prazo.split("-").reverse().slice(0, 2).join("/");
  const h = new Date(), hoje = `${h.getFullYear()}-${String(h.getMonth() + 1).padStart(2, "0")}-${String(h.getDate()).padStart(2, "0")}`;
  const venceu = i.prazo < hoje;
  return el("span", venceu ? "prazo vencido" : "prazo", venceu ? `Prazo venceu em ${dia}` : `Corrigir até ${dia}`);
}
const nota = i => el("span", "cvss", `CVSS ${i.cvss.toFixed(1)}`);

function cartao(i) {
  const cat = i.categorias.includes(categoria) ? categoria : i.categorias[0];
  const p = partir(i), li = el("li"), art = el("article", "c-" + cat), corpo = el("div");
  if (visitaAnterior && i.data > visitaAnterior) art.classList.add("novo");
  const selo = el("span", "selo");
  selo.append(icone(cat));
  const h = el("h3");
  h.append(link(i, p.titulo));
  corpo.append(h);
  if (p.texto) { const r = el("p", "resumo", p.texto); if (i.idioma === "en") r.lang = "en"; corpo.append(r); }
  const info = el("p", "dados");
  info.append(...[cat, ...i.categorias.filter(c => c !== cat)].map(c => el("span", "tipo c-" + c, NOMES[c] || c)));
  info.append(el("span", "", i.fonte));
  if (!i.so_dia) { const t = el("time", "", hora(new Date(i.data))); t.dateTime = i.data; info.append(t); }
  if (p.cve) info.append(el("span", "", p.cve));
  if (i.cvss) info.append(nota(i));
  if (i.prazo) info.append(prazo(i));
  corpo.append(info); art.append(selo, corpo); li.append(art);
  return li;
}

const abertos = new Set();
function lote(fonte, itens, dia) {
  const chave = fonte + dia, d = el("details", "lote c-" + itens[0].categorias[0]), s = el("summary"), selo = el("span", "selo");
  selo.append(icone(itens[0].categorias[0]));
  s.append(selo, el("b", "", `${itens.length} ${LOTES[fonte][itens.length === 1 ? 0 : 1]}`), el("span", "abrir"));
  d.open = abertos.has(chave);
  d.ontoggle = () => abertos[d.open ? "add" : "delete"](chave);
  const ol = el("ol");
  for (const i of itens) {
    const p = partir(i), li = el("li"), h = el("h3");
    h.append(link(i, p.titulo));
    if (i.cvss) h.append(nota(i));
    li.append(h);
    if (p.texto) { const r = el("p", "resumo", p.texto); if (i.idioma === "en") r.lang = "en"; li.append(r); }
    ol.append(li);
  }
  d.append(s, ol);
  return d;
}

function desenharAlerta(mostrar) {
  const kev = dados.itens.filter(i => i.fonte === KEV);
  mostrar = mostrar && kev.length > 0;
  $("alerta").hidden = !mostrar;
  $("corpo").classList.toggle("com-alerta", mostrar);
  if (!mostrar) return;
  $("alerta-lista").replaceChildren(...kev.slice(0, NO_ALERTA).map(i => {
    const p = partir(i), li = el("li"), h = el("h3");
    h.append(link(i, p.titulo));
    li.append(h, el("p", "", p.cve || ""));
    if (i.prazo) li.append(prazo(i));
    return li;
  }));
  $("alerta-todas").textContent = `Ver as ${kev.length} falhas`;
}
function escolher(c) {
  categoria = c; limite = POR_PAGINA;
  history.replaceState(null, "", "#" + c);
  desenhar();
}

function desenharRitmo(itens) {
  const agora = Date.now(), horas = Array(24).fill(0);
  for (const i of itens) {
    if (i.so_dia) continue;
    const h = Math.floor((agora - new Date(i.data)) / 36e5);
    if (h >= 0 && h < 24) horas[23 - h]++;
  }
  const total = horas.reduce((a, b) => a + b, 0), topo = Math.max(...horas, 1);
  $("ritmo-titulo").textContent = `${total} ${total === 1 ? "publicação" : "publicações"} nas últimas 24 horas`;
  $("barras").replaceChildren(...horas.map((n, k) => {
    const b = el("i", k === 23 ? "atual" : "");
    b.style.height = n ? `${Math.max(8, n / topo * 100)}%` : "0";
    return b;
  }));
  $("inicio-escala").textContent = `ontem, ${hora(new Date(agora - 864e5))}`;
}

function desenhar() {
  if (!dados) return;
  const termo = simples($("busca").value.trim());
  const achados = dados.itens.filter(i => contem(i, termo));
  const foco = document.activeElement?.dataset?.cat;
  $("categorias").replaceChildren(...Object.keys(NOMES).map(c => {
    const b = el("button");
    b.type = "button"; b.dataset.cat = c;
    b.setAttribute("aria-pressed", String(c === categoria));
    b.className = "c-" + c;
    b.append(icone(c), el("span", "", NOMES[c]), el("span", "", achados.filter(i => naCategoria(i, c)).length));
    b.onclick = () => escolher(c);
    return b;
  }));
  if (foco) document.querySelector(`[data-cat="${foco}"]`)?.focus({ preventScroll: true });
  const itens = achados.filter(i => naCategoria(i, categoria));
  desenharRitmo(itens);

  const resumido = categoria === "tudo" && !termo;
  desenharAlerta(resumido);
  const feed = resumido ? itens.filter(i => i.fonte !== KEV) : itens;
  const emLote = i => resumido && Object.hasOwn(LOTES, i.fonte);

  const partes = [], dias = new Map();
  let soltos = 0, faltam = false;
  for (const i of feed) {
    const d = diaDe(i), k = chaveDia(d);
    if (!emLote(i) && soltos >= limite) { faltam = true; break; }
    if (!dias.has(k)) dias.set(k, { data: d, itens: [], lotes: {} });
    const g = dias.get(k);
    if (emLote(i)) (g.lotes[i.fonte] ??= []).push(i);
    else { g.itens.push(i); soltos++; }
  }
  for (const [k, g] of dias) {
    partes.push(el("h2", "", nomeDia(g.data)));
    if (g.itens.length) { const ol = el("ol", "feed"); ol.append(...g.itens.map(cartao)); partes.push(ol); }
    partes.push(...Object.entries(g.lotes).map(([f, l]) => lote(f, l, k)));
  }
  if (!itens.length) partes.push(el("p", "vazio", !dados.atualizado
    ? "Ainda não houve coleta. No GitHub, abra Actions, escolha Atualizar painel e clique em Run workflow."
    : termo ? "Nada encontrado para essa busca. Tente outro termo ou volte para Tudo."
    : "Nenhuma notícia desse tipo nos últimos dias."));
  if (faltam) {
    const b = el("button", "mais", "Mostrar mais notícias");
    b.type = "button"; b.onclick = () => { limite += POR_PAGINA; desenhar(); };
    partes.push(b);
  }
  $("lista").replaceChildren(...partes);
}

function desenharEstado() {
  if (!dados.atualizado) { $("estado").textContent = "Aguardando a primeira coleta"; return; }
  const d = new Date(dados.atualizado), velho = Date.now() - d > 3 * 36e5;
  const quando = chaveDia(d) === chaveDia(new Date()) ? `às ${hora(d)}` : `em ${d.toLocaleDateString("pt-BR")}, às ${hora(d)}`;
  $("estado").textContent = `Atualizado ${quando}` + (velho ? ". A coleta está atrasada." : "");
  $("estado").className = velho ? "falha" : "";
  const falhas = dados.fontes.filter(f => !f.ok).length;
  $("fontes-titulo").textContent = `${dados.fontes.length} fontes` + (falhas ? `, ${falhas} sem resposta` : ", todas respondendo");
  $("fontes").replaceChildren(...dados.fontes.map(f => {
    const li = el("li", "", f.nome);
    if (!f.ok) li.append(el("span", "falha", " sem resposta"));
    return li;
  }));
}

async function carregar() {
  try {
    const r = await fetch("dados.json", { cache: "no-cache" });
    if (!r.ok) throw new Error(r.status);
    const novo = await r.json();
    if (dados && novo.atualizado === dados.atualizado) return;
    dados = novo;
    if (dados.atualizado) guardar.gravar("ultima-visita", dados.atualizado);
    desenharEstado(); desenhar();
  } catch {
    if (!dados) $("estado").textContent = "Não foi possível carregar as notícias. Verifique a conexão e recarregue a página.";
  }
}
$("alerta-todas").onclick = () => { escolher("exploradas"); $("lista").focus({ preventScroll: true }); scrollTo(0, 0); };
$("busca").addEventListener("input", () => { limite = POR_PAGINA; desenhar(); });
carregar();
setInterval(carregar, 5 * 60 * 1000);
