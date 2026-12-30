"use strict";
const $ = id => document.getElementById(id);
const el = (tag, texto) => { const n = document.createElement(tag); if (texto != null) n.textContent = texto; return n; };

// Finais que parecem domínio, mas são nome de arquivo ou de código.
const ARQUIVOS = new Set(("exe dll sys bat cmd ps1 vbs js jse ts jar py pyc rb php asp aspx jsp html htm css json xml yml yaml txt log " +
  "csv doc docx docm xls xlsx xlsm ppt pptx pdf rtf zip rar gz tar iso img lnk msi hta tmp dat bin elf so apk dmg pkg png jpg jpeg gif " +
  "svg ico conf cfg ini md sql db bak service local internal lan corp").split(" "));

// Desfaz a proteção usada em relatórios: hxxp, [.], (.), [:], [at]
const reativar = t => t.replace(/h(xx|\*\*)p/gi, "http").replace(/\[(?::\/\/)\]/g, "://")
  .replace(/\s?[\[({](?:\.|dot|ponto)[\])}]\s?/gi, ".").replace(/[\[(]:[\])]/g, ":").replace(/\s?[\[({](?:@|at)[\])}]\s?/gi, "@");
const proteger = t => t.replace(/^http/i, "hxxp").replace(/\./g, "[.]").replace(/@/g, "[@]");
const interno = ip => /^(0|10|127)\.|^192\.168\.|^169\.254\.|^172\.(1[6-9]|2\d|3[01])\.|^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.|^(22[4-9]|2[3-5]\d)\./.test(ip);

function extrair(bruto) {
  let t = reativar(bruto);
  const unicos = l => [...new Set(l)];
  const tirar = re => { const l = t.match(re) || []; t = t.replace(re, " "); return unicos(l); };
  const r = {};
  r.cve = unicos((t.match(/\bCVE-\d{4}-\d{4,}\b/gi) || []).map(c => c.toUpperCase()));
  r.url = tirar(/\bhttps?:\/\/[^\s"'<>`|\\]+/gi).map(u => u.replace(/[.,;:!?)\]}]+$/, ""));
  r.email = tirar(/\b[\w.+-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+\b/gi).map(e => e.toLowerCase());
  r.sha256 = tirar(/\b[a-f0-9]{64}\b/gi).map(h => h.toLowerCase());
  r.sha1 = tirar(/\b[a-f0-9]{40}\b/gi).map(h => h.toLowerCase());
  r.md5 = tirar(/\b[a-f0-9]{32}\b/gi).map(h => h.toLowerCase());
  const hosts = r.url.map(u => { try { return new URL(u).hostname; } catch { return ""; } });
  const ipv4 = /^(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)$/;
  const soltos = (t.match(/(?<![\w.])\d{1,3}(?:\.\d{1,3}){3}(?![\w]|\.\d)/g) || []);
  r.ip = unicos([...hosts, ...soltos].filter(i => ipv4.test(i)));
  const doms = (t.match(/\b(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}\b/gi) || []).map(d => d.toLowerCase());
  r.dominio = unicos([...hosts.filter(h => h && !ipv4.test(h) && h.includes(".")), ...doms]).filter(d => !ARQUIVOS.has(d.split(".").pop()));
  return r;
}

const TIPOS = [["ip", "Endereços IP"], ["dominio", "Domínios"], ["url", "Links"], ["email", "E-mails"],
  ["sha256", "Hashes SHA-256"], ["sha1", "Hashes SHA-1"], ["md5", "Hashes MD5"], ["cve", "CVEs"]];
// Sites que abrem direto na consulta do indicador. Nada é enviado antes do clique.
const HASH = [["VirusTotal", v => "https://www.virustotal.com/gui/file/" + v], ["OTX", v => "https://otx.alienvault.com/indicator/file/" + v]];
const SITES = {
  ip: [["AbuseIPDB", v => "https://www.abuseipdb.com/check/" + v], ["VirusTotal", v => "https://www.virustotal.com/gui/ip-address/" + v],
    ["GreyNoise", v => "https://viz.greynoise.io/ip/" + v], ["Shodan", v => "https://www.shodan.io/host/" + v],
    ["OTX", v => "https://otx.alienvault.com/indicator/ip/" + v]],
  dominio: [["VirusTotal", v => "https://www.virustotal.com/gui/domain/" + v], ["urlscan.io", v => "https://urlscan.io/domain/" + v],
    ["URLhaus", v => "https://urlhaus.abuse.ch/browse.php?search=" + v], ["OTX", v => "https://otx.alienvault.com/indicator/domain/" + v]],
  sha256: [...HASH, ["MalwareBazaar", v => "https://bazaar.abuse.ch/browse.php?search=" + encodeURIComponent("sha256:" + v)]],
  sha1: HASH,
  md5: [...HASH, ["MalwareBazaar", v => "https://bazaar.abuse.ch/browse.php?search=" + encodeURIComponent("md5:" + v)]],
  cve: [["Plantão CTI", v => "cve.html#" + v], ["NVD", v => "https://nvd.nist.gov/vuln/detail/" + v], ["CVE.org", v => "https://www.cve.org/CVERecord?id=" + v]],
};
function montarSpl(r) {
  const alvos = [...r.ip.filter(i => !interno(i)), ...r.dominio, ...r.email, ...r.sha256, ...r.sha1, ...r.md5].map(v => `"${v}"`);
  if (!alvos.length) return "";
  return `index=SEU_INDEX earliest=-30d (${alvos.join(" OR ")})\n| stats count min(_time) as primeiro max(_time) as ultimo by index sourcetype host\n| convert ctime(primeiro) ctime(ultimo)\n| sort - count`;
}
async function copiar(botao, texto) {
  const antes = botao.dataset.rotulo ??= botao.textContent;
  try { await navigator.clipboard.writeText(texto); botao.textContent = "Copiado"; }
  catch { botao.textContent = "Não foi possível copiar"; }
  setTimeout(() => { botao.textContent = antes; }, 1800);
}

function desenhar() {
  const texto = $("texto").value, r = extrair(texto), partes = [];
  let total = 0;
  for (const [tipo, nome] of TIPOS) {
    const l = r[tipo];
    if (!l.length) continue;
    total += l.length;
    const mostrar = v => ["ip", "dominio", "url", "email"].includes(tipo) ? proteger(v) : v;
    const h = el("h3", `${nome} (${l.length})`), b = el("button", "Copiar"), ul = el("ul");
    b.type = "button"; b.className = "mais"; b.setAttribute("aria-label", `Copiar ${nome}`);
    b.onclick = () => copiar(b, l.join("\n"));
    h.append(b);
    ul.append(...l.map(v => {
      const li = el("li"), sites = tipo === "ip" && interno(v) ? [] : SITES[tipo] || [];
      li.append(el("span", mostrar(v)));
      if (tipo === "ip" && interno(v)) li.append(el("span", "Rede interna ou reservada"));
      if (sites.length) {
        const p = el("p");
        p.append(...sites.map(([nome, url]) => {
          const a = el("a", nome);
          a.href = url(v); a.target = "_blank"; a.rel = "noopener noreferrer";
          a.setAttribute("aria-label", `Consultar ${mostrar(v)} no ${nome}`);
          return a;
        }));
        li.append(p);
      }
      return li;
    }));
    partes.push(h, ul);
  }
  $("achados").replaceChildren(...partes);
  $("aviso").textContent = total ? "" : texto.trim() ? "Nenhum indicador encontrado nesse texto." : "Os indicadores aparecem aqui assim que você colar o texto.";
  const spl = montarSpl(r);
  $("spl").hidden = !spl;
  $("spl-texto").textContent = spl;
}
$("texto").addEventListener("input", desenhar);
$("limpar").onclick = () => { $("texto").value = ""; desenhar(); $("texto").focus(); };
$("exemplo").onclick = () => {
  $("texto").value = "Exemplo fictício: a campanha explorou a CVE-2021-44228 e baixou o arquivo atualiza.exe de hxxps://download.exemplo-malicioso[.]com/kit. " +
    "O servidor de controle era 203.0.113[.]45, e a máquina infectada era a 10.0.0.15. MD5 do teste EICAR: 44d88612fea8a8f36de82e1278abb02f";
  desenhar();
};
$("copiar-spl").onclick = e => copiar(e.currentTarget, $("spl-texto").textContent);
desenhar();
