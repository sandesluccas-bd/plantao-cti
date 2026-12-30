"use strict";
// Roda antes de a página aparecer, para não piscar na cor errada. Sem escolha salva, segue o aparelho.
try {
  const tema = localStorage.getItem("tema");
  if (tema === "claro" || tema === "escuro") document.documentElement.dataset.tema = tema;
} catch { /* sem armazenamento, segue o aparelho */ }
