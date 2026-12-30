"use strict";
// No celular o menu desliza: mostra a página atual sem a pessoa precisar procurar.
{
  const atual = document.querySelector(".menu [aria-current]");
  if (atual) atual.parentNode.scrollLeft = atual.offsetLeft - (atual.parentNode.clientWidth - atual.offsetWidth) / 2;
}
