"use strict";
// Leva os endereços antigos para os novos, sem deixar a página antiga no histórico.
{
  const h = location.hash.slice(1), pagina = location.pathname.split("/").pop();
  const novo = pagina !== "soc.html" ? "estudo/" + pagina
    : h.startsWith("guia-") ? "triagem.html#" + h.slice(5)
    : h === "treino" || h.startsWith("splunk") || /^c\d\d$/.test(h) ? "estudo/#" + h : "triagem.html";
  location.replace(novo);
}
