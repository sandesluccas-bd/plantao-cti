"use strict";
const NOMES = {
  tudo: "Tudo", ambiente: "Meu ambiente", meus: "Meus termos", salvos: "Salvos", exploradas: "Em exploração", ransomware: "Ransomware", phishing: "Phishing e golpes",
  malware: "Malware", apt: "APT e espionagem", vazamentos: "Vazamentos e ataques",
  vulnerabilidades: "Vulnerabilidades", atualizacoes: "Atualizações", investigacoes: "Investigações", geral: "Outras notícias",
};
const EXPLICA = {
  exploradas: "Falhas que já foram usadas em ataques reais, segundo a CISA. São as primeiras a corrigir.",
  ransomware: "Ataques que bloqueiam os arquivos da vítima, ou ameaçam divulgar os dados, e cobram resgate.",
  phishing: "Golpes que enganam a pessoa por e-mail, telefone, mensagem ou página falsa.",
  malware: "Programas maliciosos, como ladrões de senha, trojans e backdoors.",
  apt: "Grupos com muitos recursos, em geral ligados a governos, que espionam e ficam muito tempo no alvo.",
  vazamentos: "Empresas invadidas e dados expostos.",
  vulnerabilidades: "Falhas em programas e equipamentos. Estar aqui não quer dizer que já haja ataques.",
  atualizacoes: "Correções publicadas pelos fabricantes.",
  investigacoes: "Relatórios técnicos de quem investigou o ataque, bons para criar detecções. Ficam 60 dias no painel.",
  geral: "Mercado, pesquisa, leis e o que não se encaixa nas outras categorias.",
};
const POR_PAGINA = 60;
// Fontes que publicam em lote. No "Tudo", ficam recolhidas para não esconder as notícias.
const LOTES = {
  "NVD": ["CVE crítica", "CVEs críticas"],
  "Microsoft MSRC": ["aviso da Microsoft", "avisos da Microsoft"],
  "Ubuntu": ["aviso do Ubuntu", "avisos do Ubuntu"],
  "Fortinet PSIRT": ["aviso da Fortinet", "avisos da Fortinet"],
  "Cisco PSIRT": ["aviso da Cisco", "avisos da Cisco"],
  "Palo Alto PSIRT": ["aviso da Palo Alto", "avisos da Palo Alto"],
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
function doEndereco() {
  let pedida = "";
  try { pedida = decodeURIComponent(location.hash.slice(1)); } catch { /* endereço inválido abre em Tudo */ }
  categoria = Object.hasOwn(NOMES, pedida) ? pedida : "tudo";
}
doEndereco();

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
const contem = (i, termo) => !termo || i.busca.includes(termo);

// Termos que a pessoa acompanha. Ficam só no navegador dela.
let termos = [];
try { termos = JSON.parse(guardar.ler("termos") || "[]").filter(t => typeof t === "string").slice(0, 50); } catch { termos = []; }
// Pares em português e inglês das palavras mais comuns.
const PARES = [["banco", "bank", "banking"], ["vazamento", "breach", "leak"], ["senha", "password", "credencial", "credential"],
  ["golpe", "scam", "fraude", "fraud"], ["falha", "vulnerabilidade", "flaw", "vulnerability"], ["cartao", "card"], ["nuvem", "cloud"],
  ["brasil", "brazil", "brasileiro", "brazilian"], ["ataque", "attack"], ["roubo", "theft"], ["pagamento", "payment"],
  ["saude", "health", "healthcare"], ["governo", "government"], ["celular", "smartphone"], ["roteador", "router"], ["navegador", "browser"]];
const GRUPOS = {
  "Bancos e pagamentos": ["banco", "cartão", "pagamento", "Pix", "SWIFT"],
  "Grupos de ransomware": ["LockBit", "Akira", "Qilin", "RansomHub"],
  "Brasil": ["Brasil"],
};
const escapar = t => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const palavras = t => simples(t).replace(/\s+/g, " ").trim();
// Aceita singular e plural: banco e bancos, cartão e cartões, vulnerability e vulnerabilities.
function flexionar(p) {
  if (p.length < 4 || /[^a-z]/.test(p)) return escapar(p);
  if (/oes$/.test(p)) p = p.slice(0, -3) + "ao"; else if (/ies$/.test(p)) p = p.slice(0, -3) + "y"; else if (/[^s]s$/.test(p) && p.length > 4) p = p.slice(0, -1);
  if (p.endsWith("ao")) return p.slice(0, -2) + "(?:ao|aos|oes|aes)";
  if (/[^aeiou]y$/.test(p)) return p.slice(0, -1) + "(?:y|ies)";
  if (/[aeiou]l$/.test(p)) return p.slice(0, -1) + "(?:l|ls|is)";
  if (p.endsWith("m")) return p.slice(0, -1) + "(?:m|ms|ns)";
  return p + "(?:s|es)?";
}
const padroes = new Map();
function padrao(t) {
  if (!padroes.has(t)) {
    const base = palavras(t), um = p => p.split(" ").map((x, n, l) => n === l.length - 1 ? flexionar(x) : escapar(x)).join("[\\s-]+");
    const par = PARES.find(l => l.some(x => new RegExp(`^${flexionar(x)}$`).test(base))) || [base];
    // "Banco de dados" não é banco.
    const formas = [...new Set([base, ...par])].map(p => um(p) + (p === "banco" ? "(?! de dados)" : ""));
    padroes.set(t, new RegExp(`(?:^|[^a-z0-9])(?:${formas.join("|")})(?![a-z0-9])`));
  }
  return padroes.get(t);
}
const achaTermo = (i, t) => padrao(t).test(i.busca);
const marcar = () => dados?.itens.forEach(i => { i.meus = termos.filter(t => achaTermo(i, t)); });

// Tecnologias que a pessoa usa ou protege. Também ficam só no navegador dela.
const NIVEIS = { 1: ["Verificar agora", "Há exploração confirmada ou relatada. Veja se você usa a versão atingida."],
  2: ["Avaliar logo", "Falha grave ou recente, ou incidente no próprio fornecedor."],
  3: ["Correções publicadas", "Avisos dos fabricantes, para entrar na rotina de atualização."],
  4: ["Só citadas", "A notícia fala da tecnologia, mas não aponta falha nela."] };
let catalogo = [], ambiente = null;
try { const g = JSON.parse(guardar.ler("ambiente")); if (Array.isArray(g)) ambiente = g.filter(x => typeof x === "string"); } catch { /* começa sem nada marcado */ }
// Quem já acompanhava "Fortinet" nos termos encontra Fortinet marcado na primeira vez.
let vieramDosTermos = false;
function iniciarAmbiente() {
  if (ambiente || !catalogo.length) return;
  ambiente = catalogo.filter(t => termos.some(x => padrao(x).test(palavras(t.nome)) || t.nomeia.test(palavras(x)))).map(t => t.id);
  vieramDosTermos = ambiente.length > 0;
}
const escolhidas = () => catalogo.filter(t => ambiente?.includes(t.id));
function marcarAmbiente() {
  const minhas = escolhidas();
  dados?.itens.forEach(i => {
    const partes = [i, ...i.outras], t = minhas.filter(t => partes.some(x => atinge(x, t)));
    i.afeta = t.length ? { tecnologias: t.map(x => x.nome), nivel: urgencia(partes, cves, t) } : null;
  });
}

// Salvas e lidas ficam só no navegador. A salva guarda uma cópia, porque o painel apaga notícias depois de 14 dias.
const lerJson = (k, vazio) => { try { return JSON.parse(guardar.ler(k)) || vazio; } catch { return vazio; } };
let salvas = lerJson("salvas", []), lidas = new Set(lerJson("lidas", []));
if (!Array.isArray(salvas)) salvas = [];
salvas = salvas.filter(x => x && typeof x.id === "string" && typeof x.titulo === "string" && Array.isArray(x.categorias) && x.categorias.length);
const ids = i => [i.id, ...i.outras.map(o => o.id)];
const estaLida = i => ids(i).some(x => lidas.has(x));
const estaSalva = i => ids(i).some(x => salvas.some(s => s.id === x));
function gravarLista(k, valor) {
  const texto = JSON.stringify(valor);
  guardar.gravar(k, texto);
  return guardar.ler(k) === texto;
}
function marcarLida(i, sim) {
  for (const x of ids(i)) { lidas.delete(x); if (sim) lidas.add(x); }
  lidas = new Set([...lidas].slice(-3000));
  gravarLista("lidas", [...lidas]);
}
function alternarSalva(i) {
  const tinha = estaSalva(i), meus = ids(i);
  salvas = salvas.filter(s => !meus.includes(s.id));
  if (!tinha) {
    const { outras, busca, meus: _, afeta, grupo, ...copia } = i;
    salvas = [copia, ...salvas].slice(0, 300);
  }
  const ok = gravarLista("salvas", salvas);
  avisar(!ok ? "Este navegador não permite salvar. Vale só até você fechar a página." : tinha ? "Tirada de Salvos." : "Guardada em Salvos.");
}
// Notícias salvas, com a versão atual quando ela ainda está no painel.
function listaSalvas() {
  const usadas = new Set(), saida = [];
  for (const s of salvas) {
    const i = dados.itens.find(x => ids(x).includes(s.id)) || Object.assign({ ...s }, { outras: [], meus: [], busca: simples(`${s.titulo} ${s.resumo || ""} ${s.fonte}`) });
    if (!usadas.has(i.id)) { usadas.add(i.id); saida.push(i); }
  }
  return saida.sort((a, b) => a.data < b.data ? 1 : -1);
}
let relogioAviso;
function avisar(texto) {
  $("aviso").textContent = texto;
  clearTimeout(relogioAviso);
  relogioAviso = setTimeout(() => { $("aviso").textContent = ""; }, 3500);
}

// Resumo pronto para colar no WhatsApp, no Teams ou num chamado.
let cves = {};
function resumir(i) {
  const p = partir(i), linhas = [i.fonte === "NVD" ? `${p.titulo}: ${p.texto}` : p.titulo];
  const fontes = [...new Set([i, ...i.outras].map(x => x.fonte))].join(", ");
  linhas.push(`${i.categorias.map(c => NOMES[c] || c).join(", ")} (${fontes}, ${diaDe(i).toLocaleDateString("pt-BR")})`);
  for (const id of [...new Set([i, ...i.outras].flatMap(x => x.cves || []))].slice(0, 5)) {
    const c = cves[id] || {}, nota = c.cvss ?? (i.fonte === "NVD" ? i.cvss : null);
    linhas.push([id, nota != null && `CVSS ${nota.toFixed(1)}`, c.epss != null && `EPSS ${c.epss < 0.01 ? "abaixo de 1" : Math.round(c.epss * 100)}%`,
      c.kev && "em exploração, segundo a CISA"].filter(Boolean).join(", "));
  }
  linhas.push(i.link);
  return linhas.join("\n");
}
async function copiarResumo(i) {
  try { await navigator.clipboard.writeText(resumir(i)); avisar("Resumo copiado."); }
  catch { avisar("Este navegador não permitiu copiar."); }
}
function acoes(i) {
  const caixa = el("div", "botoes");
  const botao = (nome, desenho, rotulo, ligado, fazer) => {
    const b = el("button", ligado ? "ligado" : "");
    b.type = "button"; b.title = rotulo; b.dataset.acao = nome + i.id;
    b.setAttribute("aria-label", `${rotulo}: ${partir(i).titulo}`);
    b.append(icone(desenho));
    b.onclick = fazer;
    caixa.append(b);
  };
  const salva = estaSalva(i), lida = estaLida(i);
  botao("salvar", "salvos", salva ? "Tirar de Salvos" : "Salvar para ler depois", salva, () => { alternarSalva(i); desenhar(); });
  botao("copiar", "copiar", "Copiar resumo", false, () => copiarResumo(i));
  botao("lida", "lida", lida ? "Marcar como não lida" : "Marcar como lida", lida, () => { marcarLida(i, !lida); desenhar(); });
  return caixa;
}
// Abrir a matéria já conta como leitura. A lista só se reorganiza depois, para nada sumir debaixo do dedo.
function aoAbrir(no, i) {
  const abrir = e => { if (e.target.closest("a[target=_blank]") && (e.type === "click" || e.button === 1)) { marcarLida(i, true); no.classList.add("lida"); no.classList.remove("novo"); } };
  no.addEventListener("click", abrir); no.addEventListener("auxclick", abrir);
}

const filtro = { dias: 0, fonte: "", semLidas: false };
const filtrando = () => Boolean(filtro.dias || filtro.fonte || filtro.semLidas);
const passa = i => (!filtro.dias || Date.now() - (i.so_dia ? diaDe(i).setHours(23, 59) : new Date(i.data)) <= filtro.dias * 864e5)
  && (!filtro.fonte || [i, ...i.outras].some(x => x.fonte === filtro.fonte)) && !(filtro.semLidas && estaLida(i));

const naCategoria = (i, c) => c === "tudo" || (c === "meus" ? i.meus.length > 0 : c === "ambiente" ? Boolean(i.afeta) : i.categorias.includes(c));

// A mesma notícia em várias fontes vira um item só, com os outros links junto.
function juntar(itens) {
  const grupos = new Map(), saida = [];
  for (const i of itens) {
    const dono = i.grupo && grupos.get(i.grupo);
    if (dono) {
      dono.outras.push(i);
      dono.categorias = [...new Set([...dono.categorias, ...i.categorias])].filter((c, _, l) => c !== "geral" || l.length === 1).slice(0, 3);
    } else {
      i.outras = [];
      if (i.grupo) grupos.set(i.grupo, i);
      saida.push(i);
    }
  }
  for (const i of saida) i.busca = simples([i, ...i.outras].map(x => `${x.titulo} ${x.resumo} ${x.fonte}`).join(" "));
  return saida;
}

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
function linkCve(id, texto) {
  const a = el("a", "ver-cve", texto || id);
  a.href = "cve.html#" + id;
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
  if (estaLida(i)) art.classList.add("lida");
  else if (visitaAnterior && i.data > visitaAnterior) art.classList.add("novo");
  const selo = el("span", "selo");
  selo.append(icone(cat));
  const h = el("h3");
  h.append(i.fonte === "NVD" ? linkCve(p.titulo) : link(i, p.titulo));
  corpo.append(h);
  if (p.texto) { const r = el("p", "resumo", p.texto); if (i.idioma === "en") r.lang = "en"; corpo.append(r); }
  const info = el("p", "dados");
  info.append(...[cat, ...i.categorias.filter(c => c !== cat)].map(c => el("span", "tipo c-" + c, NOMES[c] || c)));
  info.append(el("span", "", i.fonte));
  if (!i.so_dia) { const t = el("time", "", hora(new Date(i.data))); t.dateTime = i.data; info.append(t); }
  if (i.fonte !== "NVD") info.append(...[...new Set([p.cve, ...(i.cves || [])])].filter(Boolean).slice(0, 3).map(c => linkCve(c)));
  if (i.cvss) info.append(nota(i));
  if (i.prazo) info.append(prazo(i));
  for (const t of i.meus) info.append(el("span", "meu", t));
  if (i.afeta) info.append(el("span", "uso", i.afeta.tecnologias.join(", ")));
  if (i.afeta && categoria === "ambiente") info.prepend(el("span", i.afeta.nivel[0] === 1 ? "motivo" : "uso", i.afeta.nivel[1]));
  corpo.append(info);
  const outras = tambem(i);
  if (outras) corpo.append(outras);
  corpo.append(comoDetectar(i), linhaDoTempo(i));
  corpo.append(acoes(i));
  aoAbrir(art, i);
  art.append(selo, corpo); li.append(art);
  return li;
}

function tambem(i) {
  const vistas = new Map();
  for (const o of i.outras) if (o.fonte !== i.fonte && !vistas.has(o.fonte)) vistas.set(o.fonte, o);
  if (!vistas.size) return null;
  const p = el("p", "tambem", "Também em ");
  [...vistas.values()].forEach((o, n) => {
    const a = link(o, o.fonte);
    a.removeAttribute("lang"); a.title = o.titulo;
    p.append(n ? ", " : "", a);
  });
  return p;
}

// No topo, só o que pede ação: níveis 1 e 2 da última semana.
function desenharAfeta(mostrar) {
  $("afeta").hidden = !mostrar || !catalogo.length;
  if ($("afeta").hidden) return;
  const n = escolhidas().length, botao = $("afeta-todas");
  const urgentes = dados.itens.filter(i => i.afeta && i.afeta.nivel[0] <= 2 && passa(i) && Date.now() - diaDe(i) < 8 * 864e5)
    .sort((a, b) => a.afeta.nivel[0] - b.afeta.nivel[0] || (a.data < b.data ? 1 : -1));
  const lista = urgentes.slice(0, 5), agora = urgentes.filter(i => i.afeta.nivel[0] === 1).length;
  $("afeta-texto").textContent = !n ? "Marque as tecnologias que você usa ou protege, e o site mostra primeiro o que atinge cada uma."
    : !urgentes.length ? `Nada urgente na última semana para ${n === 1 ? "a tecnologia que você marcou" : `as ${n} tecnologias que você marcou`}. Isso vale só para as fontes do site.`
    : `${agora ? `${agora} para verificar agora` : "Nenhuma com exploração relatada"} e ${urgentes.length - agora} para avaliar, na última semana.`;
  $("afeta-lista").replaceChildren(...lista.map(i => {
    const p = partir(i), li = el("li"), h = el("h3"), info = el("p", "dados");
    h.append(p.cve ? linkCve(p.cve, p.titulo) : i.fonte === "NVD" ? linkCve(p.titulo) : link(i, p.titulo));
    info.append(el("span", "uso", i.afeta.tecnologias.join(", ")), el("span", i.afeta.nivel[0] === 1 ? "motivo" : "", i.afeta.nivel[1]), el("span", "", i.fonte), el("span", "", diaDe(i).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" })));
    if (i.prazo) info.append(prazo(i));
    li.append(h, info);
    if (estaLida(i)) li.classList.add("lida");
    aoAbrir(li, i);
    return li;
  }));
  botao.textContent = !n ? "Escolher tecnologias" : "Ver tudo do meu ambiente";
}
let montouEscolha = false;
function desenharAmbiente(mostrar) {
  $("ambiente").hidden = !mostrar || !catalogo.length;
  if ($("ambiente").hidden) return;
  const n = escolhidas().length;
  $("ambiente-resumo").textContent = n ? `${n} ${n === 1 ? "tecnologia marcada" : "tecnologias marcadas"}. Mudar a lista` : "Escolher tecnologias";
  if (montouEscolha) return;
  montouEscolha = true;
  $("ambiente-escolha").open = !n || vieramDosTermos;
  if (vieramDosTermos) $("ambiente-aviso").textContent = "Já marquei o que estava nos seus termos. Confira e ajuste.";
  $("ambiente-grupos").replaceChildren(...[...new Set(catalogo.map(t => t.grupo))].map(g => {
    const f = el("fieldset"); f.append(el("legend", "", g));
    f.append(...catalogo.filter(t => t.grupo === g).map(t => {
      const l = el("label"), c = el("input");
      c.type = "checkbox"; c.checked = ambiente.includes(t.id);
      c.onchange = () => {
        ambiente = c.checked ? [...ambiente, t.id] : ambiente.filter(x => x !== t.id);
        $("ambiente-aviso").textContent = gravarLista("ambiente", ambiente) ? "" : "Este navegador não permite salvar. A lista vale só até você fechar a página.";
        marcarAmbiente(); desenhar();
      };
      l.append(c, el("span", "", t.nome)); return l;
    }));
    return f;
  }));
}
function porUrgencia(itens) {
  const partes = [];
  for (const [n, [nome, texto]] of Object.entries(NIVEIS)) {
    const doNivel = itens.filter(i => i.afeta.nivel[0] === Number(n));
    if (!doNivel.length) continue;
    partes.push(el("h2", "", `${nome} (${doNivel.length})`), el("p", "explica", texto));
    const emLote = i => n === "3" && Object.hasOwn(LOTES, i.fonte), soltos = doNivel.filter(i => !emLote(i)), mostra = soltos.slice(0, limite);
    if (mostra.length) { const ol = el("ol", "feed"); ol.append(...mostra.map(cartao)); partes.push(ol); }
    for (const f of Object.keys(LOTES)) { const l = doNivel.filter(i => emLote(i) && i.fonte === f); if (l.length) partes.push(lote(f, l, "ambiente")); }
  }
  return partes;
}

function desenharDestaques(mostrar) {
  const lista = !mostrar ? [] : (dados.destaques || [])
    .map(d => ({ ...d, item: dados.itens.find(i => i.id === d.id || i.outras.some(o => o.id === d.id)) }))
    .filter(d => d.item && passa(d.item) && Date.now() - diaDe(d.item) < 48 * 36e5);
  $("destaques").hidden = !lista.length;
  $("destaques-lista").replaceChildren(...lista.map(({ item: i, motivos }) => {
    const p = partir(i), li = el("li", "c-" + i.categorias[0]), h = el("h3"), corpo = el("div"), selo = el("span", "selo");
    selo.append(icone(i.categorias[0]));
    h.append(link(i, p.titulo));
    const info = el("p", "dados");
    info.append(...motivos.map(m => el("span", "motivo", m)), el("span", "", i.fonte));
    for (const t of i.meus) info.append(el("span", "meu", t));
    corpo.append(h, info);
    const outras = tambem(i);
    if (outras) corpo.append(outras);
  corpo.append(comoDetectar(i), linhaDoTempo(i));
    corpo.append(acoes(i));
    if (estaLida(i)) li.classList.add("lida");
    aoAbrir(li, i);
    li.append(selo, corpo);
    return li;
  }));
  return new Set(lista.map(d => d.item.id));
}

function salvarTermos() {
  guardar.gravar("termos", JSON.stringify(termos));
  const salvou = guardar.ler("termos") === JSON.stringify(termos);
  $("termos-aviso").textContent = salvou ? "" : "Este navegador não permite salvar. A lista vale só até você fechar a página.";
  marcar(); desenhar();
}
function juntarTermos(novos) {
  for (const t of novos.map(t => t.trim().slice(0, 40)).filter(t => t.length > 1))
    if (termos.length < 50 && !termos.some(x => palavras(x) === palavras(t))) termos.push(t);
  salvarTermos();
}
function desenharTermos(mostrar) {
  $("termos").hidden = !mostrar;
  if (!mostrar) return;
  $("termos-grupos").replaceChildren(...Object.entries(GRUPOS).filter(([, l]) => !l.every(t => termos.some(x => palavras(x) === palavras(t)))).map(([nome, l]) => {
    const b = el("button", "mais", nome);
    b.type = "button"; b.title = l.join(", ");
    b.setAttribute("aria-label", `Adicionar ${nome}: ${l.join(", ")}`);
    b.onclick = () => juntarTermos(l);
    return b;
  }));
  $("termos-lista").replaceChildren(...termos.map(t => {
    const li = el("li"), b = el("button", "", "Remover");
    b.type = "button"; b.setAttribute("aria-label", `Remover ${t}`);
    b.onclick = () => { termos = termos.filter(x => x !== t); salvarTermos(); $("termo").focus(); };
    li.append(el("span", "", `${t} (${dados.itens.filter(i => i.meus.includes(t)).length})`), b);
    return li;
  }));
}

let tecnicas = [];
function comoDetectar(i) {
  const achadas = tecnicasDe(i, tecnicas);
  if (!achadas.length) return "";
  const p = el("p", "tambem", "Como detectar: ");
  achadas.forEach((t, n) => {
    const a = el("a", "", t.nome);
    a.href = "deteccao.html#" + t.id;
    p.append(n ? ", " : "", a);
  });
  return p;
}
// Casos com várias publicações têm uma página com a história em ordem.
function linhaDoTempo(i) {
  const c = (dados.casos || []).find(c => c.itens.some(x => x.id === i.id));
  if (!c) return "";
  const p = el("p", "tambem"), a = el("a", "", `Linha do tempo: ${c.nome}`);
  a.href = "casos.html#" + c.id; p.append(a);
  return p;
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
    h.append(i.fonte === "NVD" ? linkCve(p.titulo) : link(i, p.titulo));
    if (i.cvss) h.append(nota(i));
    li.append(h);
    if (p.texto) { const r = el("p", "resumo", p.texto); if (i.idioma === "en") r.lang = "en"; li.append(r); }
    li.append(acoes(i));
    if (estaLida(i)) li.classList.add("lida");
    aoAbrir(li, i);
    ol.append(li);
  }
  d.append(s, ol);
  return d;
}

function desenharAlerta(mostrar) {
  const kev = dados.itens.filter(i => i.fonte === KEV && passa(i));
  mostrar = mostrar && kev.length > 0;
  $("alerta").hidden = !mostrar;
  $("corpo").classList.toggle("com-alerta", mostrar);
  if (!mostrar) return;
  $("alerta-lista").replaceChildren(...kev.slice(0, NO_ALERTA).map(i => {
    const p = partir(i), li = el("li"), h = el("h3");
    h.append(p.cve ? linkCve(p.cve, p.titulo) : link(i, p.titulo));
    li.append(h, el("p", "", p.cve || ""));
    if (i.prazo) li.append(prazo(i));
    return li;
  }));
  $("alerta-todas").textContent = kev.length === 1 ? "Ver a falha" : `Ver as ${kev.length} falhas`;
}
function escolher(c) {
  categoria = c; limite = POR_PAGINA;
  history.replaceState(null, "", c === "tudo" ? location.pathname : "#" + c);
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
  const guardadas = listaSalvas().filter(i => contem(i, termo));
  const achados = dados.itens.filter(i => contem(i, termo) && passa(i));
  const foco = document.activeElement?.dataset?.cat, acao = document.activeElement?.dataset?.acao;
  $("filtros").hidden = categoria === "salvos";
  $("limpar-filtros").hidden = !filtrando();
  $("categorias").replaceChildren(...Object.keys(NOMES).map(c => {
    const b = el("button");
    b.type = "button"; b.dataset.cat = c;
    b.setAttribute("aria-pressed", String(c === categoria));
    b.className = "c-" + c;
    b.append(icone(c), el("span", "", NOMES[c]), el("span", "", (c === "salvos" ? guardadas : achados.filter(i => naCategoria(i, c))).length));
    b.onclick = () => escolher(c);
    return b;
  }));
  if (foco) document.querySelector(`[data-cat="${foco}"]`)?.focus({ preventScroll: true });
  const itens = categoria === "salvos" ? guardadas : achados.filter(i => naCategoria(i, categoria));
  desenharRitmo(itens);

  const resumido = categoria === "tudo" && !termo && !filtro.fonte;
  desenharAlerta(resumido);
  desenharTermos(categoria === "meus");
  desenharAfeta(resumido);
  desenharAmbiente(categoria === "ambiente");
  const noTopo = desenharDestaques(resumido);
  const feed = resumido ? itens.filter(i => i.fonte !== KEV && !noTopo.has(i.id)) : itens;
  const emLote = i => resumido && Object.hasOwn(LOTES, i.fonte);

  const partes = [], dias = new Map();
  if (EXPLICA[categoria]) {
    const p = el("p", "explica", EXPLICA[categoria] + " "), a = el("a", "", "Ver glossário");
    a.href = "estudo/glossario.html";
    p.append(a);
    partes.push(p);
  }
  let soltos = 0, faltam = false;
  if (categoria === "ambiente") partes.push(...porUrgencia(itens));
  else for (const i of feed) {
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
    : categoria === "salvos" ? "Toque no marcador de uma notícia para guardá-la aqui. Ela continua salva mesmo depois de sair do painel."
    : filtrando() ? "Nenhuma notícia com esses filtros. Aumente o período ou toque em Limpar filtros."
    : categoria === "ambiente" ? (escolhidas().length ? "Nenhuma publicação recente cita as tecnologias marcadas. Isso vale só para as fontes do site." : "Marque uma tecnologia acima para ver aqui o que atinge o seu ambiente.")
    : categoria === "meus" ? (termos.length ? "Nenhuma notícia recente cita os seus termos." : "Adicione um termo para ver aqui só o que interessa a você.")
    : "Nenhuma notícia desse tipo nos últimos dias."));
  if (faltam) {
    const b = el("button", "mais", "Mostrar mais notícias");
    b.type = "button"; b.onclick = () => { limite += POR_PAGINA; desenhar(); };
    partes.push(b);
  }
  $("lista").replaceChildren(...partes);
  // Devolve o foco ao botão usado, ou à lista se a notícia saiu dela.
  if (acao) (document.querySelector(`[data-acao="${CSS.escape(acao)}"]`) || $("lista")).focus({ preventScroll: true });
}

function desenharEstado() {
  if (!dados.atualizado) { $("estado").textContent = "Aguardando a primeira coleta"; return; }
  const d = new Date(dados.atualizado), velho = Date.now() - d > 3 * 36e5;
  const quando = chaveDia(d) === chaveDia(new Date()) ? `às ${hora(d)}` : `em ${d.toLocaleDateString("pt-BR")}, às ${hora(d)}`;
  $("estado").textContent = `Atualizado ${quando}` + (velho ? ". A coleta está atrasada." : "");
  $("estado").className = velho ? "falha" : "";
  const falhas = dados.fontes.filter(f => !f.ok).length;
  $("fontes-titulo").textContent = `${dados.fontes.length} fontes` + (falhas ? `, ${falhas} sem resposta` : ", todas respondendo");
  $("fonte").replaceChildren(new Option("Todas", ""), ...dados.fontes.map(f => new Option(f.nome, f.nome)));
  $("fonte").value = filtro.fonte;
  $("fontes").replaceChildren(...dados.fontes.map(f => {
    const li = el("li", "", f.nome);
    if (!f.ok) li.append(el("span", "falha", " sem resposta"));
    return li;
  }));
}

// Devolve "nova", "igual" ou "erro". Com "direto", pula a cópia guardada no servidor de páginas.
async function carregar(direto) {
  try {
    const r = await fetch("dados.json" + (direto ? "?t=" + Date.now() : ""), { cache: "no-cache" });
    if (!r.ok) throw new Error(r.status);
    const novo = await r.json();
    if (dados && novo.atualizado <= dados.atualizado) { desenharEstado(); return "igual"; }
    const antes = new Set(dados?.itens.flatMap(i => [i.id, ...i.outras.map(o => o.id)]));
    novas = dados ? novo.itens.filter(i => !antes.has(i.id)).length : 0;
    novo.itens = juntar(novo.itens);
    dados = novo;
    marcar(); marcarAmbiente();
    if (dados.atualizado) guardar.gravar("ultima-visita", dados.atualizado);
    desenharEstado(); desenhar();
    fetch("cves.json", { cache: "no-cache" }).then(r => r.ok ? r.json() : {}).then(c => { cves = c; marcarAmbiente(); desenhar(); }).catch(() => { /* o resumo sai sem as notas */ });
    return "nova";
  } catch {
    if (!dados) $("estado").textContent = "Não foi possível carregar as notícias. Verifique a conexão e recarregue a página.";
    return "erro";
  }
}
let novas = 0;

function proximaColeta() {
  const prevista = new Date(new Date(dados.atualizado).getTime() + 31 * 6e4);
  return prevista > new Date() ? `A próxima coleta sai por volta das ${hora(prevista)}.` : "A próxima coleta deve sair a qualquer momento.";
}
$("atualizar").onclick = async () => {
  const b = $("atualizar");
  if (b.getAttribute("aria-disabled") === "true") return;
  b.setAttribute("aria-disabled", "true"); b.textContent = "Atualizando…"; $("resposta").textContent = "";
  const r = await carregar(true);
  b.removeAttribute("aria-disabled"); b.textContent = "Atualizar";
  $("resposta").textContent = r === "erro" ? "Não foi possível atualizar. Verifique a conexão e tente de novo."
    : r === "nova" && novas ? `${novas} ${novas === 1 ? "notícia nova" : "notícias novas"}.`
    : `Você já está vendo o mais recente. ${dados.atualizado ? proximaColeta() : ""}`;
};
// Quem volta para a aba depois de um tempo já encontra a versão nova.
document.addEventListener("visibilitychange", () => { if (!document.hidden) carregar(); });
$("termos-form").addEventListener("submit", e => {
  e.preventDefault();
  if (!dados) return;
  const novos = $("termo").value.split(",");
  $("termo").value = "";
  juntarTermos(novos);
});
$("afeta-todas").onclick = () => { escolher("ambiente"); $(escolhidas().length ? "lista" : "ambiente-resumo").focus({ preventScroll: true }); scrollTo(0, 0); };
$("alerta-todas").onclick = () => { escolher("exploradas"); $("lista").focus({ preventScroll: true }); scrollTo(0, 0); };
$("filtros").addEventListener("change", () => {
  filtro.dias = Number($("periodo").value); filtro.fonte = $("fonte").value; filtro.semLidas = $("sem-lidas").checked;
  limite = POR_PAGINA; desenhar();
});
$("filtros").addEventListener("submit", e => e.preventDefault());
$("filtros").addEventListener("reset", () => {
  Object.assign(filtro, { dias: 0, fonte: "", semLidas: false });
  limite = POR_PAGINA; desenhar(); $("periodo").focus();
});
$("busca").addEventListener("input", () => { limite = POR_PAGINA; desenhar(); });
addEventListener("hashchange", () => { doEndereco(); limite = POR_PAGINA; desenhar(); });
fetch("tecnologias.json").then(r => r.ok ? r.json() : []).then(g => { catalogo = prepararCatalogo(g); iniciarAmbiente(); marcarAmbiente(); desenhar(); }).catch(() => { /* o painel funciona sem o Meu ambiente */ });
fetch("deteccoes.json").then(r => r.ok ? r.json() : []).then(t => { tecnicas = t; desenhar(); }).catch(() => { /* a lista funciona sem os atalhos */ });
carregar();
setInterval(() => carregar(), 5 * 60 * 1000);
