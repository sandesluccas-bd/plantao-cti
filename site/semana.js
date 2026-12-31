"use strict";
const $ = id => document.getElementById(id);
const el = (tag, classe, texto) => { const n = document.createElement(tag); if (classe) n.className = classe; if (texto != null) n.textContent = texto; return n; };
const externo = (url, texto) => { const a = el("a", "", texto); if (/^https?:\/\//.test(url)) a.href = url; a.target = "_blank"; a.rel = "noopener noreferrer"; return a; };
const interno = (url, texto) => { const a = el("a", "", texto); a.href = url; return a; };
const DIA = 864e5;
const NOMES = { ransomware: "Ransomware", phishing: "Phishing e golpes", malware: "Malware", apt: "APT e espionagem",
  vazamentos: "Vazamentos e ataques", vulnerabilidades: "Vulnerabilidades", geral: "Outras notícias" };
const LOTE = /^(NVD|CISA KEV|Microsoft MSRC|Ubuntu|.* PSIRT)$/;
const curta = d => d.toLocaleDateString("pt-BR", { day: "numeric", month: "long" });
const dataBr = d => d.slice(0, 10).split("-").reverse().slice(0, 2).join("/");
const contar = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;

function montar(d, cves, tecnicas) {
  const agora = new Date(d.atualizado || Date.now()), idade = i => (agora - new Date(i.data)) / DIA;
  const semana = d.itens.filter(i => idade(i) < (i.so_dia ? 8 : 7)), antes = d.itens.filter(i => !i.so_dia && idade(i) >= 7 && idade(i) < 14);
  const noticias = semana.filter(i => !LOTE.test(i.fonte)), noticiasAntes = antes.filter(i => !LOTE.test(i.fonte));
  // A mesma notícia em várias fontes conta uma vez.
  const unicas = l => [...new Map(l.map(i => [i.grupo || i.id, i])).values()];
  const casos = (d.semana || []).map(c => ({ ...c, i: d.itens.find(i => i.id === c.id) })).filter(c => c.i);
  const kev = semana.filter(i => i.fonte === "CISA KEV");
  const porCat = l => Object.keys(NOMES).map(c => [c, unicas(l).filter(i => i.categorias.includes(c)).length]);
  const compara = d.desde && agora - new Date(d.desde) >= 14 * DIA, velho = Object.fromEntries(porCat(noticiasAntes));
  const partes = [];
  $("periodo").textContent = `De ${curta(new Date(agora - 7 * DIA))} a ${curta(agora)}.`;

  const total = unicas(noticias).length;
  partes.push(el("p", "abre", `${contar(total, "notícia", "notícias")} e ${contar(kev.length, "falha nova", "falhas novas")} em exploração confirmada.`));
  const b = el("button", "cheio", "Copiar resumo");
  b.type = "button";
  const topo = el("p", "acoes"); topo.append(b); partes.push(topo);

  partes.push(el("h2", "", "Principais casos"));
  if (casos.length) {
    const ol = el("ol", "lista-cves");
    ol.append(...casos.map(({ i, motivos }) => {
      const li = el("li"), a = externo(i.link, i.titulo.replace(/^CVE-[\d-]+: /, "")), info = el("p", "dados");
      if (i.idioma === "en") a.lang = "en";
      info.append(...motivos.map(m => el("span", "motivo", m)), el("span", "", i.fonte), el("span", "", dataBr(i.data)));
      li.append(a, info);
      const t = tecnicasDe(i, tecnicas);
      if (t.length) { const p = el("p", "tambem", "Como detectar: "); t.forEach((x, n) => p.append(n ? ", " : "", interno("deteccao.html#" + x.id, x.nome))); li.append(p); }
      return li;
    }));
    partes.push(ol);
  } else partes.push(el("p", "", "Nenhum caso atingiu os critérios de destaque nesta semana."));

  if (kev.length) {
    const ol = el("ol", "lista-cves");
    ol.append(...kev.slice(0, 12).map(i => {
      const [, id, nome] = /^(CVE-[\d-]+): (.+)$/.exec(i.titulo) || [null, "", i.titulo], c = cves[id] || {}, li = el("li"), info = el("p", "dados");
      info.append(el("span", "", id));
      if (c.cvss != null) info.append(el("span", "", `CVSS ${c.cvss.toFixed(1)}`));
      if (i.categorias.includes("ransomware")) info.append(el("span", "motivo", "Usada por ransomware"));
      if (i.prazo) info.append(el("span", "", `Prazo da CISA ${dataBr(i.prazo)}`));
      li.append(interno("cve.html#" + id, nome.replace(/ Vulnerability$/, "")), info);
      return li;
    }));
    partes.push(el("h2", "", "Entraram em exploração"), el("p", "", "Se você usa algum destes produtos, comece por aqui."), ol);
    if (kev.length > 12) { const p = el("p", "acoes"), a = interno("./#exploradas", `Ver as ${kev.length} falhas`); a.className = "mais"; p.append(a); partes.push(p); }
  }

  const cats = porCat(noticias).filter(([, n]) => n).sort((a, z) => z[1] - a[1]), maior = Math.max(...cats.map(c => c[1]), 1), dl = el("dl", "barras-semana");
  for (const [c, n] of cats) {
    const linha = el("div", "c-" + c), dt = el("dt"), barra = el("i"), dif = n - velho[c];
    dt.append(interno("./#" + c, NOMES[c]));
    barra.style.width = `${n / maior * 100}%`; barra.setAttribute("aria-hidden", "true");
    linha.append(dt, barra, el("dd", "", compara ? `${n} (${dif > 0 ? `${dif} a mais` : dif < 0 ? `${-dif} a menos` : "igual"})` : String(n)));
    dl.append(linha);
  }
  partes.push(el("h2", "", "Assuntos da semana"), el("p", "", compara ? "Quantidade de casos, comparada com a semana anterior. Um caso pode contar em mais de um assunto."
    : `Quantidade de casos. Um caso pode contar em mais de um assunto. A comparação com a semana anterior começa em ${curta(new Date(+new Date(d.desde || agora) + 14 * DIA))}, quando houver duas semanas com as mesmas fontes.`), dl);

  const uso = new Map();
  unicas(noticias).forEach(i => tecnicasDe(i, tecnicas).forEach(t => uso.set(t, (uso.get(t) || 0) + 1)));
  const top = [...uso].sort((a, z) => z[1] - a[1]).slice(0, 5);
  if (top.length) {
    const ul = el("ul", "atalhos");
    ul.append(...top.map(([t, n]) => { const li = el("li"); li.append(interno("deteccao.html#" + t.id, t.nome), `${t.id}, ${contar(n, "caso", "casos")}`); return li; }));
    partes.push(el("h2", "", "Técnicas que mais apareceram"), ul);
  }
  partes.push(el("p", "nota-lateral", "Os casos são escolhidos por regra: exploração confirmada, zero-day, ransomware, nota alta e número de fontes. Um caso grave com título discreto pode ficar de fora."));

  const texto = [`Resumo de segurança, ${$("periodo").textContent.toLowerCase().replace(/\.$/, "")}`, "",
    "Principais casos:", ...casos.map(({ i, motivos }) => `- ${i.titulo.replace(/^CVE-[\d-]+: /, "")} (${motivos.join(", ")})\n  ${i.link}`),
    ...(kev.length ? ["", "Falhas novas em exploração:", ...kev.map(i => `- ${i.titulo.replace(/ Vulnerability$/, "")}${i.prazo ? `, prazo da CISA ${dataBr(i.prazo)}` : ""}`)] : []),
    "", "Assuntos: " + cats.map(([c, n]) => `${NOMES[c]} ${n}`).join(", ")].join("\n");
  b.onclick = async () => {
    try { await navigator.clipboard.writeText(texto); b.textContent = "Copiado"; } catch { b.textContent = "Não foi possível copiar"; }
    setTimeout(() => { b.textContent = "Copiar resumo"; }, 1800);
  };
  return partes;
}
const pegar = (u, vazio) => fetch(u, { cache: "no-cache" }).then(r => { if (!r.ok) throw r; return r.json(); }).catch(e => { if (vazio === undefined) throw e; return vazio; });
Promise.all([pegar("dados.json"), pegar("cves.json", {}), pegar("deteccoes.json", [])]).then(r => $("conteudo").replaceChildren(...montar(...r)))
  .catch(() => $("conteudo").replaceChildren(el("p", "", "Não foi possível carregar o resumo. Recarregue a página.")));
