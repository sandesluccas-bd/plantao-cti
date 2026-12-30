"use strict";
const $ = id => document.getElementById(id);
const el = (tag, classe, texto) => { const n = document.createElement(tag); if (classe) n.className = classe; if (texto != null) n.textContent = texto; return n; };
const externo = (url, texto) => { const a = el("a", "", texto); if (/^https?:\/\//.test(url)) a.href = url; a.target = "_blank"; a.rel = "noopener noreferrer"; return a; };
const dataBr = d => d.slice(0, 10).split("-").reverse().join("/");
let tecnicas = [], itens = [];
const noticias = t => itens.filter(i => tecnicasDe(i, tecnicas).includes(t));

function lista(titulo, textos) {
  const d = el("div"), ul = el("ul", "pontos");
  ul.append(...textos.map(x => el("li", "", x)));
  d.append(el("h2", "", titulo), ul);
  return d;
}
function ficha(t) {
  const pre = el("pre", "", t.spl), b = el("button", "mais", "Copiar busca"), acoes = el("p", "acoes"), voltar = el("a", "mais", "Ver todas");
  pre.tabIndex = 0; b.type = "button"; voltar.href = "deteccao.html";
  b.onclick = async () => {
    try { await navigator.clipboard.writeText(t.spl); b.textContent = "Copiada"; } catch { b.textContent = "Não foi possível copiar"; }
    setTimeout(() => { b.textContent = "Copiar busca"; }, 1800);
  };
  const mitre = externo("https://attack.mitre.org/techniques/" + t.id.replace(".", "/") + "/", "Ver no MITRE");
  mitre.className = "mais";
  acoes.append(b, mitre, voltar);
  const partes = [el("h2", "numero", t.nome), el("p", "nome-falha", `${t.id}, ${t.mitre}`), el("p", "", t.oque),
    lista("O que observar", t.sinais), lista("Onde aparece", t.logs), el("h2", "", "Busca para começar"), el("p", "", t.explica), pre,
    el("p", "nota-lateral", "Exemplo ainda não validado em laboratório. Troque o index e confira se os nomes dos campos são os do seu ambiente."),
    el("h2", "", "Falso positivo comum"), el("p", "", t.ajuste)];
  const n = noticias(t);
  if (n.length) {
    const ul = el("ul", "atalhos");
    ul.append(...n.slice(0, 8).map(i => { const li = el("li"), a = externo(i.link, i.titulo); if (i.idioma === "en") a.lang = "en"; li.append(a, `${i.fonte}, ${dataBr(i.data)}`); return li; }));
    partes.push(el("h2", "", "Notícias ligadas a esta técnica"), ul);
  }
  partes.push(acoes);
  return partes;
}
function indice() {
  const partes = [], taticas = [...new Set(tecnicas.map(t => t.tatica))];
  for (const tatica of taticas) {
    const ol = el("ol", "lista-cves");
    ol.append(...tecnicas.filter(t => t.tatica === tatica).map(t => {
      const li = el("li"), a = el("a", "", t.nome), n = noticias(t).length, info = el("p", "dados");
      a.href = "#" + t.id;
      info.append(el("span", "", t.id));
      if (n) info.append(el("span", "", n === 1 ? "1 notícia recente" : `${n} notícias recentes`));
      li.append(a, el("p", "", t.oque.split(". ")[0].replace(/\.$/, "") + "."), info);
      return li;
    }));
    partes.push(el("h2", "", tatica), ol);
  }
  return partes;
}
function desenhar(mover) {
  const t = tecnicas.find(x => x.id === location.hash.slice(1).toUpperCase());
  document.title = (t ? t.nome : "Detecção") + " | Plantão CTI";
  $("conteudo").replaceChildren(...(t ? ficha(t) : indice()));
  if (mover) { scrollTo(0, 0); $("conteudo").focus({ preventScroll: true }); }
}
addEventListener("hashchange", () => desenhar(true));
const pegar = u => fetch(u, { cache: "no-cache" }).then(r => { if (!r.ok) throw r; return r.json(); });
Promise.all([pegar("deteccoes.json"), pegar("dados.json").catch(() => ({ itens: [] }))])
  .then(([t, d]) => { tecnicas = t; itens = d.itens; desenhar(); })
  .catch(() => $("conteudo").replaceChildren(el("p", "", "Não foi possível carregar as técnicas. Recarregue a página.")));
