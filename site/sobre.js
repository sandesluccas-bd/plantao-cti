"use strict";
pegar("dados.json").then(d => {
  const falhas = d.fontes.filter(f => !f.ok).length;
  $("situacao").textContent = `${d.fontes.length} fontes, ${falhas ? `${falhas} sem resposta` : "todas respondendo"} na última coleta, em ${new Date(d.atualizado).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}.`;
  $("lista-fontes").replaceChildren(...d.fontes.map(f => { const li = el("li", "", f.nome); if (!f.ok) li.append(el("span", "falha", " sem resposta")); return li; }));
}).catch(() => { $("situacao").textContent = "Não foi possível carregar a lista de fontes. Recarregue a página."; });
