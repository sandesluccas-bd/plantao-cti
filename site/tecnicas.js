"use strict";
// Liga uma notícia às técnicas do deteccoes.json pelas palavras do campo "pistas".
// O título pesa mais que o texto, e pistas específicas ganham das que aparecem em quase tudo.
const AMPLAS = new Set(["T1190", "T1490", "T1566", "T1547.001"]);
const semAcento = t => (t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
function tecnicasDe(noticia, tecnicas) {
  if (["NVD", "CISA KEV", "Microsoft MSRC", "Ubuntu"].includes(noticia.fonte)) return [];
  const titulo = semAcento(noticia.titulo), texto = semAcento(noticia.resumo);
  const inteira = p => new RegExp("(?:^|[^a-z0-9])(?:" + p + ")(?![a-z0-9])");
  return tecnicas.map(t => {
    t.busca ??= inteira(t.pistas);
    if (t.exceto && (t.fora ??= inteira(t.exceto)).test(titulo)) return { t, peso: 0 };
    const peso = t.busca.test(titulo) ? 4 : t.busca.test(texto) ? 2 : 0;
    return { t, peso: peso && peso - (AMPLAS.has(t.id) ? 1 : 0) };
  }).filter(x => x.peso > 1).sort((a, b) => b.peso - a.peso).slice(0, 2).map(x => x.t);
}
