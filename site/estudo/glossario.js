"use strict";
// Para incluir ou mudar um termo, edite o glossario.json.
const $ = id => document.getElementById(id);
const el = (tag, texto) => { const n = document.createElement(tag); if (texto != null) n.textContent = texto; return n; };
const simples = t => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9&]+/g, " ").trim();
let temas = [];

function desenhar() {
  const termo = simples($("filtro").value), partes = [];
  let total = 0;
  for (const { tema, termos } of temas) {
    // Quem procura "CVE" quer a CVE primeiro, e depois os textos que a citam.
    const achados = termos.filter(t => simples(`${t.nome} ${t.texto}`).includes(termo))
      .sort((a, b) => termo ? simples(b.nome).includes(termo) - simples(a.nome).includes(termo) : 0);
    if (!achados.length) continue;
    total += achados.length;
    partes.push({ peso: termo && achados.some(t => simples(t.nome).includes(termo)) ? 0 : 1, nos: [el("h2", tema), ...achados.map(t => {
      const a = el("article");
      a.append(el("h3", t.nome), el("p", t.texto));
      if (t.categoria) { const l = el("a", "Ver notícias"); l.href = "../#" + t.categoria; l.setAttribute("aria-label", `Ver notícias sobre ${t.nome}`); a.append(l); }
      return a;
    })] });
  }
  if (termo) partes.sort((a, b) => a.peso - b.peso);
  $("contagem").textContent = total === 1 ? "1 termo encontrado" : `${total} termos encontrados`;
  $("termos-achados").replaceChildren(...(total ? partes.flatMap(p => p.nos) : [el("h2", "Nenhum termo encontrado"), el("p", "Tente a sigla ou uma parte da palavra.")]));
}
fetch("glossario.json", { cache: "no-cache" }).then(r => { if (!r.ok) throw r; return r.json(); })
  .then(d => { temas = d; desenhar(); })
  .catch(() => $("termos-achados").replaceChildren(el("p", "Não foi possível carregar o glossário. Recarregue a página.")));
$("filtro").addEventListener("input", desenhar);
