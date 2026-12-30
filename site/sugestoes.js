"use strict";
const $ = id => document.getElementById(id);
const montar = () => `Plantão CTI, sugestão (${$("tipo").value}):\n${$("mensagem").value.trim()}`;
function pronta() {
  if ($("mensagem").value.trim()) return true;
  $("retorno").textContent = "Escreva a sugestão antes de enviar.";
  $("mensagem").focus();
  return false;
}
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
