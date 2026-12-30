"use strict";
const $ = id => document.getElementById(id);
const el = (tag, classe, texto) => { const n = document.createElement(tag); if (classe) n.className = classe; if (texto != null) n.textContent = texto; return n; };
const externo = (url, texto) => { const a = el("a", "", texto); if (/^https?:\/\//.test(url)) a.href = url; a.target = "_blank"; a.rel = "noopener noreferrer"; return a; };
const dataBr = d => d.slice(0, 10).split("-").reverse().join("/");
const pct = n => n > 0 && n < 0.01 ? "menos de 1%" : `${Math.round(n * 100)}%`;
let cves = {}, itens = [];

const gravidade = n => n >= 9 ? "crítica" : n >= 7 ? "alta" : n >= 4 ? "média" : "baixa";
// Traduz o vetor CVSS 3 e 4 para o que ele diz sobre o ataque.
function comoAtaca(vetor) {
  const v = Object.fromEntries((vetor || "").split("/").map(p => p.split(":")));
  return [
    { N: "Dá para atacar pela internet ou pela rede", A: "O atacante precisa estar na mesma rede", L: "O atacante precisa de acesso à máquina", P: "O atacante precisa tocar no equipamento" }[v.AV],
    { N: "Não precisa de login", L: "Precisa de uma conta comum", H: "Precisa de uma conta de administrador" }[v.PR],
    { N: "Não depende de a vítima fazer nada", R: "A vítima precisa clicar ou abrir algo", P: "Depende de alguma ação da vítima", A: "A vítima precisa clicar ou abrir algo" }[v.UI],
  ].filter(Boolean);
}
// Regra simples e à vista: exploração confirmada, depois chance de ataque, depois gravidade.
function prioridade(c) {
  if (c.kev) return ["urgente", "Corrigir já", "Já foi usada em ataques reais, segundo a CISA."];
  if (c.epss >= 0.1) return ["alta", "Prioridade alta", `A chance de exploração nos próximos 30 dias é de ${pct(c.epss)}, bem acima da maioria das falhas.`];
  if (c.cvss >= 9) return ["alta", "Prioridade alta", "A gravidade é crítica, mas ainda não há exploração confirmada aqui."];
  if (c.cvss >= 7) return ["media", "Planejar a correção", "A gravidade é alta, sem sinal de exploração neste site."];
  if (c.cvss != null) return ["media", "Seguir a rotina", "A gravidade é média ou baixa, sem sinal de exploração neste site."];
  return ["media", "Ainda sem avaliação", "Falta a nota de gravidade. Consulte o aviso do fabricante."];
}
const citam = id => itens.filter(i => (i.cves || []).includes(id) || i.titulo.toUpperCase().includes(id));

function ficha(id) {
  const c = cves[id], partes = [el("h2", "numero", id)];
  if (!c) {
    partes.push(el("p", "", "Esta CVE não aparece nas notícias dos últimos 14 dias, então o site não tem dados dela. Isso não quer dizer que ela seja segura."));
    partes.push(links(id));
    return partes;
  }
  if (c.kev) partes.push(el("p", "nome-falha", c.kev.nome.replace(/ Vulnerability$/, "")));
  const [nivel, titulo, motivo] = prioridade(c), q = el("div", "veredito " + nivel);
  q.append(el("b", "", titulo), el("p", "", motivo));
  if (c.kev?.prazo) q.append(el("p", "", `Prazo da CISA para o governo dos Estados Unidos: ${dataBr(c.kev.prazo)}.`));
  partes.push(q);

  const dl = el("dl", "quadro");
  const linha = (t, d) => { const v = el("div"); v.append(el("dt", "", t), ...[].concat(d).map(x => el("dd", "", x))); dl.append(v); };
  linha("Gravidade (CVSS)", c.cvss != null ? `${c.cvss.toFixed(1).replace(".", ",")} de 10, ${gravidade(c.cvss)}` : "Sem nota publicada ou ainda não consultada");
  linha("Exploração confirmada", c.kev ? `Sim, na lista da CISA desde ${dataBr(c.kev.desde)}` : "Não consta na lista recente da CISA");
  if (c.kev?.ransomware) linha("Uso por ransomware", "Conhecido, segundo a CISA");
  linha("Chance de exploração em 30 dias (EPSS)", c.epss != null ? `${pct(c.epss)}, maior que a de ${Math.floor(c.percentil * 100)}% das falhas` : "Ainda não calculada");
  const ataque = comoAtaca(c.vetor);
  if (ataque.length) linha("Como o ataque funciona", ataque);
  if (c.publicada) linha("Publicada em", dataBr(c.publicada));
  partes.push(dl);
  if (c.cwe?.length) {
    const p = el("p", "", "Tipo de falha: ");
    c.cwe.forEach((w, n) => p.append(n ? ", " : "", externo("https://cwe.mitre.org/data/definitions/" + w.slice(4) + ".html", w)));
    partes.push(p);
  }
  if (c.texto) { const t = el("p", "", c.texto); t.lang = "en"; partes.push(el("h2", "", "Descrição oficial"), t); }
  const n = citam(id);
  if (n.length) {
    const ul = el("ul", "atalhos");
    ul.append(...n.slice(0, 20).map(i => { const li = el("li"); li.append(externo(i.link, i.titulo), `${i.fonte}, ${dataBr(i.data)}`); return li; }));
    partes.push(el("h2", "", "Onde apareceu"), ul);
  }
  partes.push(links(id));
  return partes;
}
function links(id) {
  const p = el("p", "acoes");
  p.append(...[["NVD", "https://nvd.nist.gov/vuln/detail/" + id], ["CVE.org", "https://www.cve.org/CVERecord?id=" + id]].map(([n, u]) => { const a = externo(u, `Ver no ${n}`); a.className = "mais"; return a; }));
  const c = cves[id];
  if (c) {
    const b = el("button", "mais", "Copiar resumo");
    b.type = "button";
    b.onclick = async () => {
      const [, titulo, motivo] = prioridade(c);
      const texto = [`${id}${c.kev ? `: ${c.kev.nome}` : ""}`, `${titulo}. ${motivo}`,
        [c.cvss != null && `CVSS ${c.cvss.toFixed(1)}`, c.epss != null && `EPSS ${pct(c.epss)}`, c.kev?.prazo && `prazo da CISA ${dataBr(c.kev.prazo)}`].filter(Boolean).join(", "),
        "https://nvd.nist.gov/vuln/detail/" + id].filter(Boolean).join("\n");
      try { await navigator.clipboard.writeText(texto); b.textContent = "Copiado"; } catch { b.textContent = "Não foi possível copiar"; }
      setTimeout(() => { b.textContent = "Copiar resumo"; }, 1800);
    };
    p.append(b);
  }
  const v = el("a", "mais", "Ver todas"); v.href = "cve.html"; p.append(v);
  return p;
}
function lista() {
  const peso = c => (c.kev ? 100 : 0) + (c.epss || 0) * 50 + (c.cvss || 0);
  const l = Object.entries(cves).sort((a, b) => peso(b[1]) - peso(a[1])).slice(0, 40), ol = el("ol", "lista-cves");
  ol.append(...l.map(([id, c]) => {
    const li = el("li"), a = el("a", "", id), info = el("p", "dados");
    a.href = "#" + id;
    if (c.kev) info.append(el("span", "motivo", "Em exploração"));
    if (c.cvss != null) info.append(el("span", "", `CVSS ${c.cvss.toFixed(1)}`));
    if (c.epss != null) info.append(el("span", "", `EPSS ${pct(c.epss)}`));
    li.append(a, el("p", "", c.kev ? c.kev.nome.replace(/ Vulnerability$/, "") : (citam(id)[0]?.titulo || "").replace(/^CVE-\d+-\d+:? ?/, "") || c.texto || ""), info);
    return li;
  }));
  return [el("h2", "", "As que merecem atenção primeiro"), el("p", "", "Falhas citadas nos últimos 14 dias. As em exploração vêm antes, seguidas das com maior chance de ataque."), ol];
}
function desenhar(mover) {
  const id = /CVE-\d{4}-\d{4,}/i.exec(location.hash)?.[0].toUpperCase();
  $("cve").value = id || "";
  document.title = (id || "CVEs") + " | Plantão CTI";
  $("conteudo").replaceChildren(...(id ? ficha(id) : lista()));
  if (mover) { scrollTo(0, 0); $("conteudo").focus({ preventScroll: true }); }
}
$("procurar").addEventListener("submit", e => {
  e.preventDefault();
  const id = /(?:CVE-?)?(\d{4})[- ](\d{4,})/i.exec($("cve").value);
  if (!id) { $("conteudo").replaceChildren(el("p", "", "Digite o número completo, como CVE-2021-44228.")); return; }
  const novo = `#CVE-${id[1]}-${id[2]}`;
  if (location.hash === novo) desenhar(); else location.hash = novo;
});
addEventListener("hashchange", () => desenhar(true));
const pegar = u => fetch(u, { cache: "no-cache" }).then(r => { if (!r.ok) throw r; return r.json(); });
Promise.all([pegar("cves.json"), pegar("dados.json")]).then(([c, d]) => { cves = c; itens = d.itens; desenhar(); })
  .catch(() => $("conteudo").replaceChildren(el("p", "", "Não foi possível carregar os dados. Recarregue a página.")));
