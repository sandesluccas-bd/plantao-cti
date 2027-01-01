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

// Três estados, pelas datas do JSON: "validada" (rodou no lab como está), "testada" (a lógica passou
// com eventos fictícios, mas os campos podem mudar no seu ambiente) ou nenhum dos dois, que é só exemplo.
function estadoBusca(x, pronta) {
  const p = el("p", "estado-busca" + (x.validada || x.testada ? " validada" : "")), data = d => d.split("-").reverse().join("/");
  const [nome, texto] = x.validada ? ["Validada em laboratório", ` em ${data(x.validada)}. ${pronta ? "Roda como está, sem trocar nada." : "Confira o index e os nomes dos campos do seu ambiente."}`]
    : x.testada ? ["Lógica testada em laboratório", ` em ${data(x.testada)}, com eventos fictícios de ataque e de uso normal. Troque o index e confira os nomes dos campos.`]
    : ["Exemplo", ", ainda não testado em laboratório. Troque o index e confira os nomes dos campos."];
  p.append(el("b", "", nome), texto);
  return p;
}
const pegar = u => fetch(u, { cache: "no-cache" }).then(r => { if (!r.ok) throw r; return r.json(); });
