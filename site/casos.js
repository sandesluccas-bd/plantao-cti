"use strict";
const FASES = { divulgacao: "Divulgação", exploracao: "Exploração", correcao: "Correção", incidente: "Invasão ou parada", novidade: "Novidade" };
let casos = [], cves = {};
const dia = d => new Date(d.slice(0, 10) + "T12:00:00"); // para o que só tem data
const quando = i => i.so_dia ? dia(i.data) : new Date(i.data);
const curta = d => d.toLocaleDateString("pt-BR", { day: "numeric", month: "long" });
const externo = (url, texto) => { const a = el("a", "", texto); if (/^https?:\/\//.test(url)) a.href = url; a.target = "_blank"; a.rel = "noopener noreferrer"; return a; };
const tem = (c, f) => c.passos.some(p => p.fases.includes(f));

function situacao(c) {
  const semFix = "O site não encontrou aviso de correção nas publicações deste caso. Consulte o fabricante.";
  if (tem(c, "exploracao")) return tem(c, "correcao") ? ["Em exploração, com correção publicada", "Confira se a sua versão já tem a correção.", "urgente"] : ["Em exploração", semFix, "urgente"];
  if (tem(c, "correcao")) return ["Correção publicada", "Nenhuma exploração relatada nas publicações deste caso.", "media"];
  if (tem(c, "incidente")) return ["Incidente em andamento ou relatado", "Se você usa o serviço, acompanhe os avisos da empresa.", "alta"];
  return ["Em acompanhamento", "Ainda sem exploração nem correção relatadas.", "media"];
}
const periodo = c => { const a = curta(quando(c.passos[0].i)), b = curta(quando(c.passos.at(-1).i)); return a === b ? `em ${a}` : `de ${a} a ${b}`; };
const fontes = c => new Set(c.passos.map(p => p.i.fonte)).size;

function lista() {
  if (!casos.length) return [el("p", "", "Nenhum caso com várias publicações nos últimos dias.")];
  const ol = el("ol", "lista-cves");
  ol.append(...casos.map(c => {
    const li = el("li"), info = el("p", "dados"), ultimo = c.passos.filter(p => p.i.fonte !== "CISA KEV").at(-1).i, t = el("p", "", ultimo.titulo);
    if (ultimo.idioma === "en") t.lang = "en";
    info.append(el("span", situacao(c)[2] === "urgente" ? "motivo" : "", situacao(c)[0]), el("span", "", `${c.passos.length} publicações de ${fontes(c)} ${fontes(c) === 1 ? "fonte" : "fontes"}`), el("span", "", periodo(c)));
    li.append(link("#" + c.id, c.nome), t, info);
    return li;
  }));
  return [el("h2", "", "Casos em andamento"), el("p", "", "Assuntos com três publicações ou mais, em dias diferentes. O mais recente vem primeiro."), ol,
    el("p", "nota-lateral", "A ligação é automática, por CVE ou pelo nome do produto, e pode errar. As notícias saem do site depois de 14 dias, e o caso sai junto.")];
}
function caso(c) {
  const [titulo, texto, nivel] = situacao(c), v = el("div", "veredito " + nivel), ol = el("ol", "linha-tempo"), dias = new Map();
  v.append(el("b", "", titulo), el("p", "", texto));
  for (const p of c.passos) { const d = curta(quando(p.i)); dias.set(d, [...(dias.get(d) || []), p]); }
  for (const [d, ps] of dias) {
    const li = el("li"); li.append(el("h3", "", d));
    for (const p of ps) {
      const q = el("div", "passo"), info = el("p", "dados"), m = /^(CVE-[\d-]+): (.+)$/.exec(p.i.titulo), kev = p.i.fonte === "CISA KEV";
      const a = kev && m ? link("cve.html#" + m[1], `CISA confirmou a exploração de ${m[1]}`) : externo(p.i.link, p.i.titulo);
      if (!kev && p.i.idioma === "en") a.lang = "en";
      info.append(...p.fases.filter(f => f !== "novidade").map(f => el("span", "fase f-" + f, FASES[f])), el("span", "", p.i.fonte));
      if (!p.i.so_dia) info.append(el("span", "", quando(p.i).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })));
      if (kev && p.i.prazo) info.append(el("span", "", `Prazo da CISA ${p.i.prazo.split("-").reverse().slice(0, 2).join("/")}`));
      q.append(a, info); li.append(q);
    }
    ol.append(li);
  }
  const partes = [el("h2", "numero", c.nome), el("p", "", `${c.passos.length} publicações de ${fontes(c)} ${fontes(c) === 1 ? "fonte" : "fontes"}, ${periodo(c)}.`), v, el("h2", "", "Linha do tempo"), ol];
  const ids = [...new Set([...c.cves, ...c.passos.flatMap(p => p.i.titulo.match(/CVE-\d{4}-\d+/g) || [])])].slice(0, 10);
  if (ids.length) {
    const ul = el("ul", "pontos");
    ul.append(...ids.map(id => { const li = el("li"), x = cves[id] || {}; li.append(link("cve.html#" + id, id)); const n = [x.cvss != null && `CVSS ${x.cvss.toFixed(1)}`, x.publicada && `registrada em ${x.publicada.split("-").reverse().join("/")}`].filter(Boolean); if (n.length) li.append(", " + n.join(", ")); return li; }));
    partes.push(el("h2", "", "Falhas ligadas ao caso"), ul);
  }
  const texto2 = () => [`${c.nome}: ${titulo}`, "", ...c.passos.map(p => { const k = p.i.fonte === "CISA KEV"; return `- ${quando(p.i).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" })}, ${k ? "CISA confirmou a exploração: " : ""}${p.i.titulo} (${p.i.fonte})\n  ${p.i.link}`; })].join("\n");
  partes.push(acoes(copiar(texto2, "Copiar linha do tempo"), link("casos.html", "Ver todos os casos", "mais")),
    el("p", "nota-lateral", "As datas são das publicações, não do ataque. A ligação entre elas é automática e pode errar."));
  return partes;
}
function desenhar(mover) {
  const h = location.hash.slice(1), c = casos.find(c => c.id === h || c.passos.some(p => p.i.id === h));
  document.title = (c ? c.nome + " | " : "") + "Casos | Plantão CTI";
  $("conteudo").replaceChildren(...(c ? caso(c) : h ? [el("p", "", "Este caso não está mais no site. As notícias saem depois de 14 dias."), ...lista()] : lista()));
  if (mover) { scrollTo(0, 0); $("conteudo").focus({ preventScroll: true }); }
}
addEventListener("hashchange", () => desenhar(true));
Promise.all([pegar("dados.json"), pegar("cves.json").catch(() => ({}))]).then(([d, v]) => {
  const por = new Map(d.itens.map(i => [i.id, i])); cves = v;
  casos = (d.casos || []).map(c => ({ ...c, passos: c.itens.filter(x => por.has(x.id)).map(x => ({ fases: x.fases, i: por.get(x.id) })) })).filter(c => c.passos.some(p => p.i.fonte !== "CISA KEV"));
  desenhar();
}).catch(() => $("conteudo").replaceChildren(el("p", "", "Não foi possível carregar os casos. Recarregue a página.")));
