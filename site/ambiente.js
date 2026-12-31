"use strict";
// Diz quais tecnologias uma notícia atinge e com que urgência. O catálogo fica em tecnologias.json.
const tituloSimples = t => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
// "Microsoft alerta sobre..." fala de quem avisou, não de falha no produto dela.
const PORTA_VOZ = "(?:['’]s? \\w+)?,? (?:warns?|says?|said|discovers?|finds?|found|disrupts?|details?|reveals?|uncovers?|reports?|researchers?|seizes?|sues?|links?|alerta|diz|afirma|descobre|revela|identifica|detecta|pesquisadores)\\b";
// O produto como isca: "app falso do Chrome", "se passa pela Microsoft".
const ISCA = "(?:fake|falso|falsa|bogus|impersonat\\w+|posing as|disguised as|masquerad\\w+|spoof\\w*|se passa\\w* (?:por|pela|pelo)|themed)(?: \\w+){0,2} ";
const FALHA = /\b(?:cve-\d|vulnerabilit|vulnerable|flaws?\b|bugs?\b|patch|security updates?|emergency update|zero[ -]?days?\b|0-day|rce\b|bypass|injection|falhas?\b|vulnerabilidades?\b|brecha|corrige|correcao\b|atualizacao de seguranca|exploit|exploracao|privilege escalation|remote code|permitem? executar)/;
const USADA = /\bexploited\b|\bexploiting\b|\bexploits?\b.*\b(?:flaw|bug|vulnerabilit|zero|cve)|actively|under attack|in (?:the wild|attacks)|zero[ -]?days?\b.*\battack|\bexplorad[ao]s?\b|\bexploram?\b|em ataques|(?:confirma|tentativas de|alvo de) exploracao|ataques com zero|tentativas de ataque|worm usa falha|exploitation/;
const NEGA = /\b(?:no|not|nao|sem) (?:evidence|known|yet|ha|foi|evidencia)?\s*(?:of |de )?(?:being )?(?:exploit|explora)/;

const INCIDENTE = /breach|\bhack(?:ed)?\b|hackers? stole|cyberattack|security incident|invasao|invadid|incidente|vazamento|rotate credentials/;
const RESUMO_SEMANAL = /\brecap\b|in other news|threatsday|week in review|resumo da semana/;

function prepararCatalogo(grupos) {
  return grupos.flatMap(g => g.itens.map(t => ({
    ...t, grupo: g.grupo,
    nomeia: new RegExp(`(?:^|[^a-z0-9])(?:${t.pistas})(?![a-z0-9])`),
    fala: new RegExp(`(?:^|[^a-z0-9])(?:${t.pistas})${PORTA_VOZ}`),
    isca: new RegExp(ISCA + `(?:${t.pistas})(?![a-z0-9])`),
  })));
}
// Só o título conta: no resumo, o produto costuma aparecer de passagem.
function limpo(i, t) {
  let x = tituloSimples(i.titulo);
  // Nas CVEs da NVD, o produto vem antes da versão. O que vem depois é explicação.
  if (i.fonte === "NVD") x = x.replace(/^cve-[\d-]+:? ?/, "").split(/ (?:before|prior|through|up to|v?\d+\.\d)/)[0];
  return t.exceto ? x.replace(new RegExp(t.exceto, "g"), "") : x;
}
function atinge(i, t) {
  if (t.fonte && i.fonte === t.fonte) return true;
  const titulo = limpo(i, t);
  return t.nomeia.test(titulo) && !t.isca.test(titulo) && !(t.comenta && t.fala.test(titulo) && !FALHA.test(titulo));
}
// 1 verificar agora, 2 avaliar logo, 3 correção publicada, 4 só citada. Devolve também o motivo.
function urgencia(partes, cves, tecnologias) {
  const notas = [...new Set(partes.flatMap(i => [...(i.cves || []), ...(i.titulo.toUpperCase().match(/CVE-\d{4}-\d+/g) || [])]))].map(id => cves[id]).filter(Boolean);
  const titulos = partes.map(i => tituloSimples(i.titulo));
  const aviso = partes.some(i => /^(NVD|CISA KEV|Microsoft MSRC|Ubuntu|.* PSIRT)$/.test(i.fonte));
  if (titulos.every(t => RESUMO_SEMANAL.test(t))) return [4, "Citada num resumo de notícias"];
  const falha = aviso || titulos.some(t => FALHA.test(t));
  // "Citrix discloses breach": quem usa o fornecedor precisa saber, mesmo sem falha publicada.
  const noFornecedor = partes.some((i, n) => INCIDENTE.test(titulos[n]) && tecnologias.some(t => { const p = limpo(i, t).search(t.nomeia); return p >= 0 && p < 3; }));
  if (!falha && titulos.some(t => /backdoor(?!s? malware)/.test(t))) return [2, "Backdoor relatado"];
  if (!falha && noFornecedor) return [2, "Incidente no fornecedor"];
  if (!falha) return [4, "Citada na notícia"];
  if (partes.some(i => i.fonte === "CISA KEV") || notas.some(c => c.kev)) return [1, "Em exploração, segundo a CISA"];
  if (titulos.some(t => USADA.test(t) && !NEGA.test(t))) return [1, "Exploração relatada na notícia"];
  const epss = Math.max(0, ...notas.map(c => c.epss || 0)), cvss = Math.max(0, ...partes.map(i => i.cvss || 0), ...notas.map(c => c.cvss || 0));
  if (epss >= 0.1) return [2, `${Math.round(epss * 100)}% de chance de exploração em 30 dias`];
  if (cvss >= 9) return [2, `Gravidade crítica, CVSS ${cvss.toFixed(1)}`];
  if (aviso) return [3, "Correção publicada"];
  return [2, noFornecedor ? "Incidente no fornecedor" : "Falha relatada em notícia"];
}
