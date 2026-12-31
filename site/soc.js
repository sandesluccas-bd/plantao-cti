"use strict";
const $ = id => document.getElementById(id);
const el = (tag, classe, texto) => { const n = document.createElement(tag); if (classe) n.className = classe; if (texto != null) n.textContent = texto; return n; };
const link = (href, texto, classe) => { const a = el("a", classe, texto); a.href = href; return a; };
let dados, tecnicas = [];

// O progresso fica só neste navegador. Sem armazenamento, vale até fechar a página.
let feito = { casos: {}, aulas: {} };
try { const g = JSON.parse(localStorage.getItem("soc")); if (g && g.casos && g.aulas) feito = g; } catch { /* começa do zero */ }
const guardar = () => { try { localStorage.setItem("soc", JSON.stringify(feito)); } catch { /* vale só agora */ } };

const DECISOES = { ataque: "Ataque real: escalar", esperado: "Esperado: encerrar", falta: "Falta informação: buscar mais" };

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

/* Triagem */
function triagem() {
  return [el("h2", "", "Que alerta chegou?"), el("p", "", "Escolha o tipo e siga os passos. No final, copie a anotação com o que você verificou."),
    lista(dados.guias.map(g => ({ href: "#guia-" + g.id, nome: g.nome, texto: g.quando }))),
    el("p", "nota-lateral", "Este é um guia geral de estudo. No trabalho, o procedimento da sua empresa vem primeiro.")];
}
function guia(g) {
  const caixas = [], passos = el("ul", "conferir");
  passos.append(...g.passos.map(t => {
    const li = el("li"), l = el("label"), c = el("input");
    c.type = "checkbox"; caixas.push(c); l.append(c, el("span", "", t)); li.append(l); return li;
  }));
  const escolha = el("select"), rotulo = el("label", "campo", "Conclusão");
  escolha.id = "conclusao"; rotulo.htmlFor = "conclusao";
  escolha.append(new Option("Em análise", ""), ...Object.values(DECISOES).map(d => new Option(d, d)));
  const anotacao = () => {
    const parte = (t, v) => { const x = g.passos.filter((_, i) => caixas[i].checked === v); return x.length ? [t, ...x.map(p => "- " + p), ""] : []; };
    return [`Alerta: ${g.nome}`, `Conclusão: ${escolha.value || "Em análise"}`, "", ...parte("Verificado:", true), ...parte("Ainda não verificado:", false), "Evidências:", "", "Próximo passo:"].join("\n");
  };
  const ligadas = tecnicas.filter(t => g.tecnicas.includes(t.id)), tec = el("p", "tambem");
  if (ligadas.length) { tec.append("Técnicas ligadas: "); ligadas.forEach((t, i) => tec.append(i ? ", " : "", link("deteccao.html#" + t.id, t.nome))); }
  const treino = dados.casos.find(c => c.guia === g.id && !feito.casos[c.id]) || dados.casos.find(c => c.guia === g.id);
  return [el("h2", "numero", g.nome), el("p", "", g.quando),
    el("h2", "", "O que verificar, nesta ordem"), passos,
    el("h2", "", "Aponta para ataque"), pontos(g.ataque),
    el("h2", "", "Costuma ser normal"), pontos(g.normal),
    el("h2", "", "Quando escalar"), el("p", "", g.escalar),
    el("h2", "", "Busca para investigar"), el("p", "", g.explica), codigo(g.spl),
    el("p", "nota-lateral", "Exemplo ainda não validado em laboratório. Troque o index e o que está em maiúsculas pelos do seu ambiente."),
    acoes(copiar(g.spl, "Copiar busca")), tec,
    el("h2", "", "Anotação do caso"), el("p", "", "Usa o que você marcou acima e deixa espaço para as evidências, que você escreve na ferramenta do seu trabalho."),
    rotulo, escolha, acoes(copiar(anotacao, "Copiar anotação"), link("#" + treino.id, "Treinar com este alerta", "mais"), link("soc.html", "Ver todos os alertas", "mais"))];
}

/* Treino */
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
    partes.push(acoes(link(prox ? "#" + prox.id : "#treino", prox ? "Próximo alerta" : "Ver resultado", "mais"), link("#guia-" + c.guia, "Ver o guia deste alerta", "mais")));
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
  partes.push(codigo(a.spl), acoes(copiar(a.spl, "Copiar busca")),
    el("h2", "", "Desafio"), el("p", "", a.desafio), resposta,
    el("p", "nota-lateral", "Busca ainda não validada em laboratório. Se algo não rodar, me avise pela página Sugestões."),
    acoes(marcar, ...(prox ? [link("#splunk-" + prox.id, "Próximo passo", "mais")] : []), link("#splunk", "Ver a trilha", "mais")));
  return partes;
}

function desenhar(mover) {
  const h = location.hash.slice(1), g = dados.guias.find(x => "guia-" + x.id === h), c = dados.casos.find(x => x.id === h), a = dados.aulas.find(x => "splunk-" + x.id === h);
  const parte = c || h === "treino" ? 1 : a || h === "splunk" ? 2 : 0;
  document.querySelectorAll(".submenu a").forEach((x, i) => { if (i === parte) x.setAttribute("aria-current", "page"); else x.removeAttribute("aria-current"); });
  document.title = `${(g || a || {}).nome || (c && c.titulo) || ["Triagem", "Treino", "Splunk"][parte]} | Plantão CTI`;
  $("conteudo").replaceChildren(...(g ? guia(g) : c ? caso(c) : a ? aula(a) : parte === 1 ? treino() : parte === 2 ? splunk() : triagem()));
  if (mover) { scrollTo(0, 0); $("conteudo").focus({ preventScroll: true }); }
}
addEventListener("hashchange", () => desenhar(true));
const pegar = u => fetch(u, { cache: "no-cache" }).then(r => { if (!r.ok) throw r; return r.json(); });
Promise.all([pegar("soc.json"), pegar("deteccoes.json").catch(() => [])])
  .then(([d, t]) => { dados = d; tecnicas = t; desenhar(); })
  .catch(() => $("conteudo").replaceChildren(el("p", "", "Não foi possível carregar a página. Recarregue para tentar de novo.")));
