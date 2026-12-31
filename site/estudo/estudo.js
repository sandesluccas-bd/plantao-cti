"use strict";
// Para incluir ou mudar alertas e passos, edite o treino.json.
let dados;

// O progresso fica só neste navegador. Sem armazenamento, vale até fechar a página.
let feito = { casos: {}, aulas: {} };
try { const g = JSON.parse(localStorage.getItem("soc")); if (g && g.casos && g.aulas) feito = g; } catch { /* começa do zero */ }
const guardar = () => { try { localStorage.setItem("soc", JSON.stringify(feito)); } catch { /* vale só agora */ } };

const DECISOES = { ataque: "Ataque real: escalar", esperado: "Esperado: encerrar", falta: "Falta informação: buscar mais" };

function treino() {
  const vistos = dados.casos.filter(c => feito.casos[c.id]), certos = vistos.filter(c => feito.casos[c.id] === c.resposta).length;
  const proximo = dados.casos.find(c => !feito.casos[c.id]);
  const partes = [el("h2", "", "Alertas para treinar"), el("p", "", "Leia o alerta, investigue e decida. Empresas, pessoas e endereços são inventados."),
    el("p", "placar", vistos.length ? `${vistos.length} de ${dados.casos.length} respondidos, ${certos} ${certos === 1 ? "certo" : "certos"}` : `${dados.casos.length} alertas na fila`)];
  const bts = [];
  if (proximo) bts.push(link("#" + proximo.id, vistos.length ? "Próximo alerta" : "Começar", "mais"));
  if (vistos.length) bts.push(botao("Recomeçar", () => { feito.casos = {}; guardar(); desenhar(true); }));
  partes.push(acoes(...bts), lista(dados.casos.map(c => {
    const r = feito.casos[c.id];
    return { href: "#" + c.id, nome: c.titulo, texto: c.campos.slice(0, 2).map(x => x.join(": ")).join(", "), estado: !r ? "" : r === c.resposta ? "Você acertou" : "Vale rever", classe: r === c.resposta ? "certo" : "rever" };
  })));
  return partes;
}
function caso(c) {
  const abertas = new Set(), alerta = el("dl", "alerta"), resultado = el("div"), decisao = el("div", "acoes");
  resultado.setAttribute("role", "status");
  alerta.append(...c.campos.map(([k, v]) => { const d = el("div"); d.append(el("dt", "", k), el("dd", "", v)); return d; }));
  const investigar = el("div", "investigar");
  investigar.append(...c.evidencias.map((e, i) => {
    const d = el("details"), s = el("summary", "", e.pergunta);
    d.append(s, el("p", "", e.achado)); d.ontoggle = () => { if (d.open) abertas.add(i); }; return d;
  }));
  const decidir = escolha => {
    const certo = escolha === c.resposta, i = c.evidencias.findIndex(e => e.chave), caixa = el("div", "veredito " + (certo ? "certo" : "alta"));
    feito.casos[c.id] = escolha; guardar();
    caixa.append(el("b", "", certo ? "Você acertou" : "Não foi desta vez"));
    if (!certo) caixa.append(el("p", "", `A melhor decisão era: ${DECISOES[c.resposta]}.`));
    caixa.append(el("p", "", c.porque));
    const partes = [caixa];
    if (!abertas.has(i)) partes.push(el("p", "nota-lateral", `Você decidiu sem abrir "${c.evidencias[i].pergunta}". Era a pergunta que resolvia o caso.`));
    partes.push(el("h2", "", "O que fazer agora"), el("p", "", c.acao));
    const prox = dados.casos.find(x => !feito.casos[x.id]);
    partes.push(acoes(link(prox ? "#" + prox.id : "#treino", prox ? "Próximo alerta" : "Ver resultado", "mais"), link("../triagem.html#" + c.guia, "Ver o guia deste alerta", "mais")));
    resultado.replaceChildren(...partes);
    for (const b of decisao.children) { b.disabled = true; b.setAttribute("aria-pressed", String(b.dataset.v === escolha)); }
    [...investigar.children].forEach(d => { d.open = true; });
  };
  decisao.append(...Object.entries(DECISOES).map(([v, t]) => { const b = botao(t, () => decidir(v)); b.dataset.v = v; return b; }));
  return [el("h2", "numero", c.titulo), alerta, el("h2", "", "Investigar"), el("p", "", "Abra só o que você olharia primeiro."), investigar, el("h2", "", "Sua decisão"), decisao, resultado, acoes(link("#treino", "Ver todos os alertas", "mais"))];
}

/* Splunk */
function splunk() {
  const n = dados.aulas.filter(a => feito.aulas[a.id]).length, prox = dados.aulas.find(a => !feito.aulas[a.id]);
  const partes = [el("h2", "", "Splunk para SecOps"), el("p", "", "Cada passo tem uma ideia, uma busca para rodar e um desafio com resposta. A maioria já traz dados fictícios dentro da busca, então funciona num lab vazio."),
    el("p", "placar", `${n} de ${dados.aulas.length} passos estudados`)];
  if (prox) partes.push(acoes(link("#splunk-" + prox.id, n ? "Continuar" : "Começar", "mais")));
  partes.push(lista(dados.aulas.map((a, i) => ({ href: "#splunk-" + a.id, nome: `${i + 1}. ${a.nome}`, texto: a.noSoc, estado: feito.aulas[a.id] ? "Estudado" : "", classe: "certo" }))));
  return partes;
}
function aula(a) {
  const i = dados.aulas.indexOf(a), prox = dados.aulas[i + 1], resposta = el("details", "resposta");
  resposta.append(el("summary", "", "Ver a resposta"), codigo(a.resposta), el("p", "", a.porque), acoes(copiar(a.resposta, "Copiar resposta")));
  const marcar = botao(feito.aulas[a.id] ? "Desmarcar estudo" : "Marcar como estudado", b => {
    if (feito.aulas[a.id]) delete feito.aulas[a.id]; else feito.aulas[a.id] = 1;
    guardar(); b.textContent = feito.aulas[a.id] ? "Desmarcar estudo" : "Marcar como estudado";
  });
  const partes = [el("h2", "numero", a.nome), el("p", "", a.ideia), el("h2", "", "No dia a dia do SOC"), el("p", "", a.noSoc), el("h2", "", "Rode esta busca")];
  if (a.aviso) partes.push(el("p", "", a.aviso));
  partes.push(codigo(a.spl), estadoBusca(a.validada, a.spl.includes("makeresults")), acoes(copiar(a.spl, "Copiar busca")),
    el("h2", "", "Desafio"), el("p", "", a.desafio), resposta,
    acoes(marcar, ...(prox ? [link("#splunk-" + prox.id, "Próximo passo", "mais")] : []), link("#splunk", "Ver a trilha", "mais")));
  return partes;
}

/* Início: o que fazer agora, e quanto já foi */
function inicio() {
  const bloco = (titulo, texto, feitos, total, nome, href, acao, todos) => {
    const s = el("section"), p = el("p", "placar", `${feitos} de ${total} ${nome}`), b = el("progress");
    b.max = total; b.value = feitos; b.setAttribute("aria-label", titulo);
    s.append(el("h2", "", titulo), el("p", "", texto), p, b, acoes(link(href, acao, "mais"), link(todos, "Ver tudo", "mais"))); return s;
  };
  const c = dados.casos.filter(x => feito.casos[x.id]).length, a = dados.aulas.filter(x => feito.aulas[x.id]).length;
  const pc = dados.casos.find(x => !feito.casos[x.id]), pa = dados.aulas.find(x => !feito.aulas[x.id]), caixa = el("div", "sessao");
  caixa.append(
    bloco("Treino de alertas", pc ? `Próximo: ${pc.titulo}.` : "Você respondeu todos. Vale rever os que errou.", c, dados.casos.length, "respondidos", pc ? "#" + pc.id : "#treino", pc ? (c ? "Continuar" : "Começar") : "Rever", "#treino"),
    bloco("Splunk para SecOps", pa ? `Próximo: ${pa.nome}.` : "Trilha completa. Agora é repetir com dados do seu lab.", a, dados.aulas.length, "estudados", pa ? "#splunk-" + pa.id : "#splunk", pa ? (a ? "Continuar" : "Começar") : "Rever", "#splunk"));
  return [el("h2", "", c + a ? "Continue de onde parou" : "Comece por aqui"), caixa,
    el("h2", "", "Para consultar"), lista([
      { href: "cti.html", nome: "O que é CTI", texto: "Os níveis de inteligência, a Pirâmide da Dor e uma rotina de 15 minutos." },
      { href: "glossario.html", nome: "Glossário", texto: "Siglas e termos que aparecem nas notícias, explicados sem enrolação." }]),
    el("p", "nota-lateral", "O progresso fica salvo só neste navegador.")];
}

function desenhar(mover) {
  let h = location.hash.slice(1);
  if (h.startsWith("treinar-")) {
    const doGuia = dados.casos.filter(x => x.guia === h.slice(8)), escolhido = doGuia.find(x => !feito.casos[x.id]) || doGuia[0];
    h = escolhido ? escolhido.id : "treino";
    history.replaceState(null, "", "#" + h);
  }
  const c = dados.casos.find(x => x.id === h), a = dados.aulas.find(x => "splunk-" + x.id === h);
  const parte = c || h === "treino" ? 1 : a || h === "splunk" ? 2 : 0;
  document.querySelectorAll(".menu a").forEach((x, i) => { if (i === parte) x.setAttribute("aria-current", "page"); else x.removeAttribute("aria-current"); });
  document.title = (c ? c.titulo + " | " : a ? a.nome + " | " : ["", "Treino | ", "Splunk | "][parte]) + "Plantão Lab";
  $("conteudo").replaceChildren(...(c ? caso(c) : a ? aula(a) : [inicio, treino, splunk][parte]()));
  if (mover) { scrollTo(0, 0); $("conteudo").focus({ preventScroll: true }); }
}
addEventListener("hashchange", () => desenhar(true));
pegar("treino.json").then(d => { dados = d; desenhar(); })
  .catch(() => $("conteudo").replaceChildren(el("p", "", "Não foi possível carregar os exercícios. Recarregue a página.")));
