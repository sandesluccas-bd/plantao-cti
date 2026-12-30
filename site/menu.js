"use strict";
// No celular o menu desliza: mostra a página atual sem a pessoa precisar procurar.
{
  const atual = document.querySelector(".menu [aria-current]");
  if (atual) atual.parentNode.scrollLeft = atual.offsetLeft - (atual.parentNode.clientWidth - atual.offsetWidth) / 2;
}

// Escolha do tema. O desenho muda com a opção: metade, sol ou lua.
{
  const ns = "http://www.w3.org/2000/svg", raiz = document.documentElement;
  const desenhos = {
    "": "M12 4a8 8 0 1 0 0 16ZM12 4a8 8 0 0 1 0 16",
    claro: "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM12 2.500v2M12 19.500v2M2.500 12h2M19.500 12h2M5.300 5.300l1.400 1.400M17.300 17.300l1.400 1.400M5.300 18.700l1.400-1.400M17.300 6.700l1.400-1.400",
    escuro: "M19.500 14.500A8 8 0 0 1 9.500 4.500a8 8 0 1 0 10 10Z",
  };
  const caixa = document.createElement("div"), svg = document.createElementNS(ns, "svg"), traco = document.createElementNS(ns, "path"), lista = document.createElement("select");
  caixa.className = "tema";
  svg.setAttribute("viewBox", "0 0 24 24"); svg.setAttribute("aria-hidden", "true");
  lista.setAttribute("aria-label", "Tema"); lista.title = "Tema";
  lista.append(new Option("Automático", ""), new Option("Claro", "claro"), new Option("Escuro", "escuro"));
  const mostrar = () => {
    lista.value = raiz.dataset.tema || "";
    traco.setAttribute("d", desenhos[lista.value]);
    svg.style.fill = "none";
  };
  lista.onchange = () => {
    if (lista.value) raiz.dataset.tema = lista.value; else delete raiz.dataset.tema;
    try { if (lista.value) localStorage.setItem("tema", lista.value); else localStorage.removeItem("tema"); } catch { /* vale só nesta página */ }
    mostrar();
  };
  svg.append(traco); caixa.append(svg, lista); mostrar();
  document.querySelector(".topo").append(caixa);
}
