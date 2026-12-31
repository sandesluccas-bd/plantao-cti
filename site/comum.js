"use strict";
// Peças usadas por mais de uma página.
const $ = id => document.getElementById(id);
const el = (tag, classe, texto) => { const n = document.createElement(tag); if (classe) n.className = classe; if (texto != null) n.textContent = texto; return n; };
const link = (href, texto, classe) => { const a = el("a", classe, texto); a.href = href; return a; };
function botao(texto, acao, classe) { const b = el("button", classe || "mais", texto); b.type = "button"; b.onclick = () => acao(b); return b; }
function copiar(texto, rotulo) {
  return botao(rotulo, async b => {
    try { await navigator.clipboard.writeText(typeof texto === "function" ? texto() : texto); b.textContent = "Copiado"; } catch { b.textContent = "Não foi possível copiar"; }
    setTimeout(() => { b.textContent = rotulo; }, 1800);
  });
}
function codigo(texto) { const p = el("pre", "", texto); p.tabIndex = 0; return p; }
function acoes(...n) { const p = el("p", "acoes"); p.append(...n); return p; }
function pontos(textos) { const ul = el("ul", "pontos"); ul.append(...textos.map(t => el("li", "", t))); return ul; }
function lista(itens) {
  const ol = el("ol", "lista-cves");
  ol.append(...itens.map(i => { const li = el("li"); li.append(link(i.href, i.nome), el("p", "", i.texto)); if (i.estado) { const p = el("p", "dados"); p.append(el("span", i.classe || "", i.estado)); li.append(p); } return li; }));
  return ol;
}

// Uma busca só vira "validada" quando o JSON traz a data do teste, como "validada": "2027-01-15".
function estadoBusca(validada, pronta) {
  const p = el("p", "estado-busca" + (validada ? " validada" : ""));
  p.append(el("b", "", validada ? "Validada em laboratório" : "Exemplo"), validada
    ? ` em ${validada.split("-").reverse().join("/")}. ${pronta ? "Roda como está, sem trocar nada." : "Confira o index e os nomes dos campos do seu ambiente."}`
    : ", ainda não validado em laboratório. Troque o index e confira os nomes dos campos.");
  return p;
}
const pegar = u => fetch(u, { cache: "no-cache" }).then(r => { if (!r.ok) throw r; return r.json(); });
