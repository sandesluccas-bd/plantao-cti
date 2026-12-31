"use strict";
// Para incluir ou mudar um guia, edite o triagem.json.
let guias = [], tecnicas = [];
const DECISOES = ["Ataque real: escalar", "Esperado: encerrar", "Falta informação: buscar mais"];

function triagem() {
  return [el("h2", "", "Que alerta chegou?"), el("p", "", "Escolha o tipo e siga os passos. No final, copie a anotação com o que você verificou."),
    lista(guias.map(g => ({ href: "#" + g.id, nome: g.nome, texto: g.quando }))),
    el("p", "nota-lateral", "Guia geral de referência. O procedimento da sua empresa vem sempre primeiro.")];
}
function guia(g) {
  const caixas = [], passos = el("ul", "conferir");
  passos.append(...g.passos.map(t => {
    const li = el("li"), l = el("label"), c = el("input");
    c.type = "checkbox"; caixas.push(c); l.append(c, el("span", "", t)); li.append(l); return li;
  }));
  const escolha = el("select"), rotulo = el("label", "campo", "Conclusão");
  escolha.id = "conclusao"; rotulo.htmlFor = "conclusao";
  escolha.append(new Option("Em análise", ""), ...DECISOES.map(d => new Option(d, d)));
  const anotacao = () => {
    const parte = (t, v) => { const x = g.passos.filter((_, i) => caixas[i].checked === v); return x.length ? [t, ...x.map(p => "- " + p), ""] : []; };
    return [`Alerta: ${g.nome}`, `Conclusão: ${escolha.value || "Em análise"}`, "", ...parte("Verificado:", true), ...parte("Ainda não verificado:", false), "Evidências:", "", "Próximo passo:"].join("\n");
  };
  const ligadas = tecnicas.filter(t => g.tecnicas.includes(t.id)), tec = el("p", "tambem");
  if (ligadas.length) { tec.append("Técnicas ligadas: "); ligadas.forEach((t, i) => tec.append(i ? ", " : "", link("deteccao.html#" + t.id, t.nome))); }
  const treinar = el("p", "tambem"); treinar.append("Quer praticar? ", link("estudo/#treinar-" + g.id, "Treine este alerta no Plantão Lab"), ".");
  return [el("h2", "numero", g.nome), el("p", "", g.quando),
    el("h2", "", "O que verificar, nesta ordem"), passos,
    el("h2", "", "Aponta para ataque"), pontos(g.ataque),
    el("h2", "", "Costuma ser normal"), pontos(g.normal),
    el("h2", "", "Quando escalar"), el("p", "", g.escalar),
    el("h2", "", "Busca para investigar"), el("p", "", g.explica), codigo(g.spl),
    estadoBusca(g.validada),
    acoes(copiar(g.spl, "Copiar busca")), tec,
    el("h2", "", "Anotação do caso"), el("p", "", "Usa o que você marcou acima e deixa espaço para as evidências, que você escreve na ferramenta do seu trabalho."),
    rotulo, escolha, acoes(copiar(anotacao, "Copiar anotação"), link("triagem.html", "Ver todos os alertas", "mais")),
    treinar];
}

function desenhar(mover) {
  const g = guias.find(x => x.id === location.hash.slice(1));
  document.title = (g ? g.nome : "Triagem") + " | Plantão CTI";
  $("conteudo").replaceChildren(...(g ? guia(g) : triagem()));
  if (mover) { scrollTo(0, 0); $("conteudo").focus({ preventScroll: true }); }
}
addEventListener("hashchange", () => desenhar(true));
Promise.all([pegar("triagem.json"), pegar("deteccoes.json").catch(() => [])])
  .then(([g, t]) => { guias = g; tecnicas = t; desenhar(); })
  .catch(() => $("conteudo").replaceChildren(el("p", "", "Não foi possível carregar os guias. Recarregue a página.")));
