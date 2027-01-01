"use strict";
const $ = id => document.getElementById(id);
const ehFonte = () => $("tipo").value === "Fonte de notícias";
const dominio = u => u.hostname.toLowerCase().replace(/^www\./, "");
// Aceita "exemplo.com" e "https://exemplo.com/blog". Devolve null se não parecer um site.
function lerEndereco() {
  const t = $("endereco").value.trim();
  if (!t || /\s/.test(t)) return null;
  try { const u = new URL(/^[a-z][a-z\d+.-]*:/i.test(t) ? t : "https://" + t); return /^https?:$/.test(u.protocol) && !u.username && /\.[a-z]{2,}$/i.test(u.hostname) ? u : null; }
  catch { return null; }
}
const conhecidas = new Map();
function montar() {
  const texto = $("mensagem").value.trim();
  if (!ehFonte()) return `Plantão CTI, sugestão (${$("tipo").value}):\n${texto}`;
  const sim = id => $(id).checked ? "sim" : "não conferi";
  return ["Plantão CTI, sugestão de fonte:", lerEndereco().href, "", `O que acrescenta: ${texto}`, `Publicou nos últimos 30 dias: ${sim("recente")}`, `Conteúdo próprio: ${sim("proprio")}`].join("\n");
}
function falta(id, texto) { $("retorno").textContent = texto; $(id).focus(); return false; }
function pronta() {
  if (ehFonte() && !lerEndereco()) return falta("endereco", "Digite o endereço completo do site, como https://exemplo.com.");
  if (!$("mensagem").value.trim()) return falta("mensagem", ehFonte() ? "Conte o que esse site acrescenta." : "Escreva a sugestão antes de enviar.");
  return true;
}
function avisarRepetida() {
  const u = lerEndereco(), nome = u && conhecidas.get(dominio(u));
  $("ja-existe").textContent = nome ? `O Plantão já acompanha publicações deste endereço, pela fonte ${nome}.` : "";
}
function ajustar() {
  const f = ehFonte();
  $("da-fonte").hidden = $("nota-fonte").hidden = !f;
  $("rotulo").textContent = f ? "O que esse site acrescenta" : "Sua sugestão";
  $("mensagem").placeholder = f ? "Exemplo: cobre ataques a bancos no Brasil" : "Conte o que faria o site mais útil para você";
  $("retorno").textContent = "";
}
$("tipo").onchange = ajustar;
$("endereco").oninput = avisarRepetida;
if (location.hash === "#fonte") $("tipo").value = "Fonte de notícias";
ajustar();
fetch("dados.json").then(r => r.ok ? r.json() : { itens: [] }).then(d => {
  for (const i of d.itens) try { const h = dominio(new URL(i.link)); if (!conhecidas.has(h)) conhecidas.set(h, i.fonte); } catch { /* link sem endereço válido */ }
  avisarRepetida();
}).catch(() => { /* só deixa de avisar sobre repetidas */ });
$("sugestao").addEventListener("submit", e => {
  e.preventDefault();
  if (!pronta()) return;
  window.open("https://wa.me/?text=" + encodeURIComponent(montar()), "_blank", "noopener,noreferrer");
  $("retorno").textContent = "Falta escolher o Sandes no WhatsApp e enviar. Se nada abriu, use Copiar texto.";
});
$("copiar").onclick = async () => {
  if (!pronta()) return;
  try { await navigator.clipboard.writeText(montar()); $("retorno").textContent = "Texto copiado."; }
  catch { $("retorno").textContent = "Não foi possível copiar. Selecione o texto e copie manualmente."; }
};
