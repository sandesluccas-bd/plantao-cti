#!/usr/bin/env python3
"""Coleta notícias de segurança e gera site/dados.json. Usa só a biblioteca padrão."""
import hashlib, html, json, os, re, sys, time, unicodedata
from collections import Counter
import urllib.parse, urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timedelta, timezone
from email.utils import parsedate_to_datetime
from pathlib import Path

RAIZ = Path(__file__).resolve().parent
SAIDA = RAIZ / "site" / "dados.json"
LIMITE_BYTES = 25 * 1024 * 1024
TAMANHO_RESUMO = 240
AGENTE = "plantao-cti/1.0 (leitor de RSS pessoal)"

# Termos já sem acento e em minúsculas. O * aceita qualquer final de palavra.
REGRAS = {
    "ransomware": ["ransomware", "ransom", "extorsao", "extortion", "lockbit"],
    "phishing": ["phishing", "vishing", "smishing", "quishing", "engenharia social", "social engineering",
                 "golpe*", "scam*", "fraud*", "clickfix", "fake login", "fake app*", "apps? falsos?",
                 "business email compromise", "spam", "sequestra[mr]? contas"],
    "malware": ["malware", "infostealer*", "stealer*", "trojan*", "botnet*", "backdoor*", "spyware", "rootkit*",
                "worm", "loader*", "wiper", "skimmer*", "skimming", "codigo malicioso", "malicious package*",
                "cavalo de troia", "rat", "roub[a-z]+ (dados|senhas|credenciais)", "infection", "to steal"],
    "apt": ["apt", "apt[0-9]+", "espionage", "espionagem", "state sponsored", "nation state", "lazarus",
            "ciberespionagem", "cyberespionage", "kimsuky", "volt typhoon", "salt typhoon", "coreia do norte",
            "north korea*"],
    "vazamentos": ["vazamento*", "vazad*", "data breach*", "breach*", "data leak*", "leaked", "exposed data",
                   "dados expostos", "expoe dados", "cyberattack*", "cyber attack*", "ciberataque*",
                   "ataques? ciberneticos?", "ataque hacker", "stolen credentials", "attacker steals"],
    "vulnerabilidades": ["vulnerabilidade*", "vulnerabilit*", "falha*", "flaw*", "zero days?", "0 days?",
                         "cves?", "rce", "bug*", "exploit*", "exploracao", "bypass*"],
    "atualizacoes": ["patch*", "security update*", "atualizac(ao|oes) de seguranca", "hotfix",
                     "emergency update*", "patch tuesday"],
}
# Negócios e justiça: sem termo de ataque no título, vão para "geral" mesmo que o texto cite falhas.
NEGOCIO = re.compile(r"\b(acquires?|acquisition|raises|funding|court|lawsuit|bans|anuncia compra|compra da|"
                     r"adquire|aquisicao|investimento)\b")


def simplificar(texto):
    texto = unicodedata.normalize("NFKD", texto or "").encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]+", " ", texto).strip()


def _compilar(termo):
    termo = termo.replace("*", "[a-z0-9]*")
    return re.compile(r"\b" + termo + r"\b")


PADROES = {cat: [_compilar(t) for t in termos] for cat, termos in REGRAS.items()}


def classificar(titulo, tags, resumo):
    """O título decide. Depois as tags. O resumo só conta quando repete o assunto."""
    texto = simplificar(titulo)
    achadas = [c for c, ps in PADROES.items() if any(p.search(texto) for p in ps)]
    if achadas:
        return achadas[:3]
    if NEGOCIO.search(texto):
        return ["geral"]
    texto = " | ".join(map(simplificar, tags))
    achadas = [c for c, ps in PADROES.items() if any(p.search(texto) for p in ps)]
    if achadas:
        return achadas[:2]
    texto = simplificar(resumo)
    contagem = {c: len({m.group() for p in ps for m in p.finditer(texto)}) for c, ps in PADROES.items()}
    melhor = max(contagem, key=contagem.get)
    return [melhor] if contagem[melhor] >= 2 else ["geral"]


def limpar(texto):
    texto = re.sub(r"(?is)<(script|style).*?</\1>", " ", texto or "")
    texto = html.unescape(re.sub(r"<[^>]+>", " ", texto))
    texto = re.sub(r"<[^>]+>", " ", texto)
    texto = re.sub(r"\s+", " ", texto).strip()
    return re.sub(r"\s*(The post .* appeared first on .*|O post .* apareceu primeiro em .*)$", "", texto)


def encurtar(texto, limite=TAMANHO_RESUMO):
    if len(texto) <= limite:
        return texto
    return texto[:limite].rsplit(" ", 1)[0].rstrip(".,;:") + "…"


def link_seguro(url):
    partes = urllib.parse.urlsplit((url or "").strip())
    if partes.scheme not in ("http", "https") or not partes.netloc:
        return None
    consulta = [(k, v) for k, v in urllib.parse.parse_qsl(partes.query) if not k.lower().startswith("utm_")]
    return urllib.parse.urlunsplit(partes._replace(query=urllib.parse.urlencode(consulta), fragment=""))


def ler_data(texto):
    texto = (texto or "").strip()
    if not texto:
        return None
    data = None
    try:
        data = parsedate_to_datetime(texto)
    except (ValueError, TypeError):
        try:
            data = datetime.fromisoformat(texto.replace("Z", "+00:00"))
        except ValueError:
            return None
    if data.tzinfo is None:
        data = data.replace(tzinfo=timezone.utc)
    return data.astimezone(timezone.utc)


def baixar(url, tentativas=2):
    pedido = urllib.request.Request(url, headers={"User-Agent": AGENTE, "Accept": "*/*"})
    for n in range(tentativas):
        try:
            with urllib.request.urlopen(pedido, timeout=40) as r:
                corpo = r.read(LIMITE_BYTES + 1)
            if len(corpo) > LIMITE_BYTES:
                raise ValueError("resposta grande demais")
            return corpo
        except OSError:
            if n + 1 == tentativas:
                raise
            time.sleep(5)


CVE = re.compile(r"CVE-\d{4}-\d{4,}", re.I)


def achar_cves(texto, limite=10):
    return list(dict.fromkeys(c.upper() for c in CVE.findall(texto)))[:limite]


def item(fonte, titulo, link, data, resumo="", tags=(), categorias=None, **extra):
    link = link_seguro(link)
    titulo = limpar(titulo)
    if not (link and titulo and data):
        return None
    resumo = limpar(resumo)
    if categorias is None:
        categorias = [fonte["categoria"]] if fonte.get("categoria") else classificar(titulo, tags, resumo)
    if fonte.get("extra"):  # fontes de investigação ganham essa categoria além do assunto
        categorias = [c for c in categorias if c != "geral"][:2] + [fonte["extra"]]
    cves = achar_cves(titulo + " " + resumo)
    if cves:
        extra["cves"] = cves
    return {"id": hashlib.sha256((extra.pop("chave", None) or link).encode()).hexdigest()[:16],
            "titulo": titulo, "link": link, "data": data.isoformat(timespec="seconds"),
            "resumo": encurtar(resumo), "fonte": fonte["nome"], "idioma": fonte["idioma"],
            "categorias": categorias, **extra}


def ler_rss(fonte, corpo, agora):
    if b"<!ENTITY" in corpo:
        raise ValueError("feed com entidades XML, recusado")
    nome = lambda e: e.tag.rsplit("}", 1)[-1]
    saida = []
    for no in ET.fromstring(corpo).iter():
        if nome(no) not in ("item", "entry"):
            continue
        campos, tags, link = {}, [], None
        for f in no:
            n, valor = nome(f), "".join(f.itertext()).strip()
            if n == "category":
                tags.append(valor or f.get("term", ""))
            elif n == "link":
                if valor or f.get("rel", "alternate") == "alternate":
                    link = link or valor or f.get("href")
            else:
                campos.setdefault(n, valor)
        resumo = campos.get("description") or campos.get("summary") or campos.get("content") or ""
        if any(t in resumo.lower() for t in fonte.get("ignorar", [])) \
                or any(t in campos.get("title", "").lower() for t in fonte.get("ignorar_titulo", [])):
            continue
        data = ler_data(campos.get("pubDate") or campos.get("published") or campos.get("updated") or campos.get("date"))
        saida.append(item(fonte, campos.get("title", ""), link, data, resumo, tags))
    if not saida and b"<rss" not in corpo and b"<feed" not in corpo:
        raise ValueError("a resposta não é um feed")
    return saida


def ler_kev(fonte, corpo, agora):
    saida = []
    for v in json.loads(corpo)["vulnerabilities"]:
        cve = v["cveID"]
        DETALHES.setdefault(cve, {})["kev"] = {
            "nome": v["vulnerabilityName"], "desde": v["dateAdded"], "prazo": v.get("dueDate"),
            "ransomware": v.get("knownRansomwareCampaignUse") == "Known"}
        cats = ["exploradas"] + (["ransomware"] if v.get("knownRansomwareCampaignUse") == "Known" else [])
        saida.append(item(fonte, f"{cve}: {v['vulnerabilityName']}", f"https://nvd.nist.gov/vuln/detail/{cve}",
                          ler_data(v["dateAdded"]), v.get("shortDescription", ""), categorias=cats,
                          chave="kev:" + cve, so_dia=True, prazo=v.get("dueDate")))
    return saida


def nota_cvss(cve):
    notas = [(m["cvssData"]["baseScore"]) for chave, lista in cve.get("metrics", {}).items()
             if chave.startswith(("cvssMetricV3", "cvssMetricV4")) for m in lista]
    return max(notas, default=None)


DETALHES = {}  # o que se sabe de cada CVE, usado na página de CVE


def detalhar(cve):
    """Resume o registro do NVD: texto, nota, vetor e tipo de falha."""
    melhor = max((m["cvssData"] for chave, lista in cve.get("metrics", {}).items()
                  if chave.startswith(("cvssMetricV3", "cvssMetricV4")) for m in lista),
                 key=lambda d: d["baseScore"], default={})
    tipos = {d["value"] for w in cve.get("weaknesses", []) for d in w["description"] if d["value"].startswith("CWE-")}
    texto = next((d["value"] for d in cve.get("descriptions", []) if d["lang"] == "en"), "")
    return {"texto": encurtar(limpar(texto), 900), "publicada": cve.get("published", "")[:10],
            "cvss": melhor.get("baseScore"), "vetor": melhor.get("vectorString"), "cwe": sorted(tipos)[:4],
            "estado": cve.get("vulnStatus")}


def ler_nvd(fonte, corpo, agora):
    saida = []
    for v in json.loads(corpo)["vulnerabilities"]:
        cve = v["cve"]
        nota = nota_cvss(cve)
        if nota is None or nota < fonte["nota_minima"] or cve.get("vulnStatus") == "Rejected":
            continue
        texto = next((d["value"] for d in cve["descriptions"] if d["lang"] == "en"), "")
        DETALHES.setdefault(cve["id"], {}).update(detalhar(cve), consultada=agora.isoformat(timespec="seconds"))
        saida.append(item(fonte, f"{cve['id']}: {encurtar(limpar(texto), 90)}",
                          f"https://nvd.nist.gov/vuln/detail/{cve['id']}", ler_data(cve["published"]), texto,
                          categorias=["vulnerabilidades"], chave="nvd:" + cve["id"], cvss=nota))
    return saida


def coletar(fonte, agora):
    if fonte["tipo"] != "nvd":
        corpo = baixar(fonte["url"])
        return {"rss": ler_rss, "kev": ler_kev}[fonte["tipo"]](fonte, corpo, agora)
    formato, inicio, saida = "%Y-%m-%dT%H:%M:%S.000", 0, []
    while True:
        consulta = urllib.parse.urlencode({
            "pubStartDate": (agora - timedelta(days=fonte["dias"])).strftime(formato),
            "pubEndDate": agora.strftime(formato), "resultsPerPage": 2000, "startIndex": inicio})
        corpo = baixar(fonte["url"] + "?" + consulta)
        saida += ler_nvd(fonte, corpo, agora)
        inicio += 2000
        if inicio >= json.loads(corpo)["totalResults"]:
            return saida
        time.sleep(7)  # limite do NVD sem chave: 5 pedidos a cada 30 segundos


# --- Mesma notícia em fontes diferentes ---

RESUMAO = re.compile(r"\b(recap|threatsday|in other news|weekly|wrapped|resumo da semana)\b", re.I)
# Palavras que aparecem em qualquer notícia da área: não provam que duas falam do mesmo caso.
COMUNS = set("""about access account accounts active admin affecting after against allow allows amid attack attacker
attackers attacks authentication banking breach breached breaches bypass card christmas cloud code command commands
compromise confirms confirmed control create creates credentials critical customer customers cyber cyberattack data day
days details disclose discloses dollars execute execution expose exposed exposes exploit exploited exploiting
exploitation exposure files fixes flaw flaws from hacked hacker hackers hidden high impacts including infrastructure
internet into large lets linked malicious malware million model models more multiple network online over package
packages passwords patch patched patches people personal platform post privacy public release released releases remote
report researcher researchers researches reveals root running says second secrets secure security server servers service
services session settings several severe software some source steal steals stolen system systems their three tool tools
under unauthenticated unpatched update updates urges used user users using version vulnerability vulnerabilities warns
warning when with without year zero ataque ataques atacantes atualizacao cibercriminosos codigo confirma contas
corrige critica criticas criminosos dados descobre exploracao exploram explora executar expoe expostos falha falhas
hackers novo nova para permite permitem pessoas pode segurança seguranca servidores sistema sistemas usada usam
usuarios vazamento vulnerabilidade""".split())
# Empresas, produtos e países citados o tempo todo: só valem junto com outra palavra em comum.
FREQUENTES = set("""adobe amazon android anthropic apache apple brasil brazil canada chatgpt china chinese chrome cisa
cisco claude coreia dutch edge europe facebook firefox fortinet france gemini germany github google india intel iphone
israel japan kaspersky korea linux macos meta microsoft mozilla office openai oracle russia russian samsung singapore
spain telegram ubuntu ukraine vmware whatsapp windows wordpress youtube debian docker python kali norte node quantum post iphones ipad ipados macs""".split())


def _palavras(titulo):
    """Palavras relevantes do título, na forma simples, com a grafia original."""
    saida = {}
    for bruta in re.findall(r"[\w'’]+", titulo):
        bruta = re.sub(r"['’]s$", "", bruta)
        simples = simplificar(bruta).replace(" ", "")
        if len(simples) >= 4 and not simples.isdigit() and simples not in COMUNS:
            saida.setdefault(simples, bruta)
    return saida


def _em_frase(titulo):
    """Título escrito como frase, em que maiúscula no meio indica nome próprio."""
    meio = [p for p in re.findall(r"[^\W\d_]{4,}", titulo)[1:]]
    return bool(meio) and sum(p[0].isupper() for p in meio) / len(meio) < 0.6


def _nomes_proprios(itens):
    """Palavras de cada título e quais delas são nomes próprios, como PaperCut ou SonicWall."""
    palavras = [_palavras(i["titulo"]) for i in itens]
    nomes, minusculas = set(), set()
    for i, ps in zip(itens, palavras):
        primeira = simplificar(i["titulo"]).split(" ")[0]
        for simples, bruta in ps.items():
            if re.search(r"[a-z][A-Z]", bruta) or (_em_frase(i["titulo"]) and bruta[0].isupper() and simples != primeira):
                nomes.add(simples)
            elif bruta[0].islower():
                minusculas.add(simples)
            elif _em_frase(i["titulo"]):  # primeira palavra: só vale se nunca aparecer em minúscula
                nomes.add(simples)
    return palavras, nomes - minusculas - FREQUENTES


def _cves_de(i):
    return set(i.get("cves") or ()) | {c.upper() for c in CVE.findall(i["titulo"] + " " + i["resumo"])}


def agrupar(itens, janela=timedelta(hours=72)):
    """Marca com o mesmo "grupo" as notícias que tratam do mesmo caso em fontes diferentes."""
    for i in itens:
        i.pop("grupo", None)
    itens = sorted((i for i in itens if not RESUMAO.search(i["titulo"])), key=lambda i: i["data"])
    palavras, nomes = _nomes_proprios(itens)
    cves = [_cves_de(i) for i in itens]
    frequencia = Counter(p for ps in palavras for p in ps)

    def mesmo_caso(a, b):
        if cves[a] & cves[b]:
            return True
        juntas = {p for p in palavras[a].keys() & palavras[b].keys() if frequencia[p] <= 8}
        proprias = juntas - FREQUENTES
        return bool(juntas & nomes) or (len(proprias) >= 2)

    grupos = []
    for n, i in enumerate(itens):
        quando = ler_data(i["data"])
        for g in reversed(grupos):
            if quando - ler_data(itens[g[0]]["data"]) > janela:
                continue
            if any(itens[m]["fonte"] != i["fonte"] and mesmo_caso(m, n) for m in g):
                g.append(n)
                break
        else:
            grupos.append([n])
    for g in grupos:
        if len(g) > 1:
            for m in g:
                itens[m]["grupo"] = itens[g[0]]["id"]


AVISOS = {"Microsoft MSRC", "Ubuntu", "Fortinet PSIRT", "Cisco PSIRT", "Palo Alto PSIRT"}

# --- O que importa hoje ---

EXPLORADA = re.compile(r"\b(exploited|exploiting|(hackers?|attackers?|criminals) (are )?exploit|active(ly)? exploit\w*|"
                       r"in attacks|zero days? attacks?|exploram|explora falha|exploracao de|ataques com zero day|"
                       r"tentativas de (ataque|exploracao))\b")
ZERO_DAY = re.compile(r"\b(zero|0) days?\b")


# --- Linha do tempo de um caso ---

CORRECAO = re.compile(r"\b(patch(es|ed)?|fix(es|ed)?|hotfix|security updates?|emergency updates?|corrige\w*|correcao|"
                      r"atualizacao de seguranca|libera atualizacao)\b")
SEM_CORRECAO = re.compile(r"\b(unpatched|no patch|sem correcao|still unpatched|orders? urgent fixes)\b")
INCIDENTE = re.compile(r"\b(breach\w*|hacked|hack|stole|stolen|invad\w+|invasao|incidente|vazamento\w*|offline|"
                       r"outage|suspende\w*|cyberattack|redefine senhas)\b")
DIVULGADA = re.compile(r"\b(flaws?|vulnerabilit\w+|falhas?|vulnerabilidades?|backdoor|zero days?|0 days?|bug|exploit)\b")


def fases(i):
    """Em que momento do caso a publicação se encaixa. Pode ser mais de um."""
    if i["fonte"] == "CISA KEV":
        return ["exploracao"]
    if i["fonte"] in AVISOS:
        return ["correcao"]
    t = simplificar(i["titulo"])
    saida = ["exploracao"] if EXPLORADA.search(t) or re.search(r"\b(exploited|exploitation|(hacker|attacker) exploits|explorad[ao]s?|exploracao)\b", t) else []
    if CORRECAO.search(t) and not SEM_CORRECAO.search(t):
        saida.append("correcao")
    if INCIDENTE.search(t):
        saida.append("incidente")
    return saida or (["divulgacao"] if DIVULGADA.search(t) else ["novidade"])


# Palavras comuns que aparecem com maiúscula no começo do título ou em datas: não dão nome a um caso.
NAO_E_NOME = set("""what when where which while inside outside behind beyond bridging external internal first third fourth
breaking clear meeting most other these those only just latest being building using why how unpatched another every
january february march april june july august september october november december monday tuesday wednesday thursday
friday saturday sunday janeiro fevereiro marco abril maio junho julho agosto setembro outubro novembro dezembro
como quando onde quem porque prioridades ferramenta ferramentas duas tres empresa empresas elastic talos rapid7 unit
backup server console endpoint management manager appliance appliances state states federal agencies agentic agents""".split())


def montar_casos(itens, noticias):
    """Liga publicações do mesmo caso ao longo dos dias, por CVE ou por nome próprio em comum."""
    itens = sorted((i for i in itens if (i["fonte"] in noticias or i["fonte"] in AVISOS or i["fonte"] == "CISA KEV")
                    and not RESUMAO.search(i["titulo"])), key=lambda i: (i["data"], i["id"]))
    novas = [i for i in itens if i["fonte"] in noticias]
    palavras, nomes = _nomes_proprios(novas)
    por_id = {i["id"]: ps for i, ps in zip(novas, palavras)}
    frequencia = Counter(p for ps in palavras for p in ps)
    casos = []
    for i in novas:
        ps = por_id[i["id"]]
        meus = {p for p in ps if p in nomes and p not in NAO_E_NOME and frequencia[p] <= 15}
        # Um aviso com muitas CVEs fala de vários produtos: não serve para ligar um caso a outro.
        cves = _cves_de(i) if len(_cves_de(i)) <= 3 else set()
        melhor, pontos, tambem = None, 0, []
        for c in casos:
            # Só os nomes do começo do caso, ou que se repetem nele, atraem outras notícias:
            # "CISA alerta sobre SonicWall, Movable Type e Rocket" não pode juntar três casos.
            fortes = {p for p, n in c["nomes"].items() if n > 1 or p in c["inicio"]}
            certo = 5 * len(cves & c["cves"])
            # Mesmo fornecedor, dias depois e assunto trocado (falha x invasão): é outro caso.
            longe = ler_data(i["data"]) - ler_data(c["itens"][-1]["data"]) > timedelta(days=5)
            trocou = ("incidente" in fases(i)) != any("incidente" in fases(x) for x in c["itens"])
            n = certo + (0 if not certo and longe and trocou else 3 * len(meus & fortes))
            if n:
                tambem.append(c)
            if n > pontos or (n == pontos and n and c["itens"][-1]["data"] > melhor["itens"][-1]["data"]):
                melhor, pontos = c, n
        if not melhor:
            melhor = {"itens": [], "nomes": Counter(), "inicio": meus, "cves": set(), "grafia": {}}
            casos.append(melhor)
        for c in tambem:  # "CISA lista falhas de Trellix, VMware e PaperCut" entra em cada caso
            if c is not melhor:
                c["itens"].append(i)
        melhor["itens"].append(i)
        melhor["nomes"].update(meus)
        if len(tambem) < 2:  # se fala de dois casos, não dá para saber de qual é cada CVE
            melhor["cves"] |= cves
        for p in meus:
            melhor["grafia"].setdefault(p, Counter())[ps[p]] += 1
    saida = []
    for c in casos:
        principal = [p for p, n in c["nomes"].most_common() if n > 1 and p in c["nomes"]]
        for i in itens:
            if i["fonte"] in noticias:
                continue
            produto = set(_palavras(i["titulo"])) & {p for p in principal[:2] if 2 * c["nomes"][p] >= c["nomes"][principal[0]]}
            if _cves_de(i) & c["cves"] or (i["fonte"] == "CISA KEV" and produto):
                c["itens"].append(i)
        c["itens"].sort(key=lambda i: (i["data"], i["id"]))
        # Dias no horário de Brasília. O que só tem data fica como está.
        dias = {i["data"][:10] if i.get("so_dia") else (ler_data(i["data"]) - timedelta(hours=3)).isoformat()[:10]
                for i in c["itens"]}
        com_fato = sum(fases(i) != ["novidade"] for i in c["itens"])
        if len(c["itens"]) < 3 or len(dias) < 2 or com_fato < 2 or not principal:
            continue
        nome = c["grafia"][principal[0]].most_common(1)[0][0]
        saida.append({"id": c["itens"][0]["id"], "nome": nome, "cves": sorted(c["cves"])[:10],
                      "itens": [{"id": i["id"], "fases": fases(i)} for i in c["itens"]]})
    ultima = {c["id"]: max(i["data"] for i in itens if i["id"] in {x["id"] for x in c["itens"]}) for c in saida}
    return sorted(saida, key=lambda c: ultima[c["id"]], reverse=True)


def destacar(itens, agora, quantos=5, horas=24, com_kev=True):
    """Escolhe os casos mais importantes do período e diz o motivo de cada um."""
    recentes = [i for i in itens if ler_data(i["data"]) >= agora - timedelta(hours=horas + (24 if i.get("so_dia") else 0))
                and (com_kev or i["fonte"] != "CISA KEV")]
    notas = {c.upper(): i["cvss"] for i in itens if i.get("cvss") for c in CVE.findall(i["titulo"])}
    kev = {c.upper() for i in itens if i["categorias"][0] == "exploradas" for c in CVE.findall(i["titulo"])}
    casos = {}
    for i in recentes:
        if i["fonte"] == "NVD" or i["categorias"] == ["atualizacoes"] or RESUMAO.search(i["titulo"]):
            continue
        casos.setdefault(i.get("grupo") or i["id"], []).append(i)
    pontuados = []
    for caso in casos.values():
        titulos = " | ".join(simplificar(i["titulo"]) for i in caso)
        citadas = {c.upper() for i in caso for c in CVE.findall(i["titulo"] + " " + i["resumo"])}
        fontes = {i["fonte"] for i in caso}
        pontos, motivos = 0, []
        if EXPLORADA.search(titulos) or citadas & kev:
            pontos += 4
            motivos.append("Em exploração")
        if ZERO_DAY.search(titulos):
            pontos += 1
            motivos.append("Zero-day")
        if any("ransomware" in i["categorias"] for i in caso):
            pontos += 2
            motivos.append("Ransomware")
        nota = max((notas[c] for c in citadas if c in notas), default=0)
        if nota >= 9:
            pontos += 1
            motivos.append(f"CVSS {nota:.1f}")
        if len(fontes) > 1:
            pontos += 2 * (len(fontes) - 1)
            motivos.append(f"{len(fontes)} fontes")
        if pontos >= 2:
            principal = max(caso, key=lambda i: (i["fonte"] != "CISA KEV", i["data"]))
            pontuados.append((pontos, principal["data"], {"id": principal["id"], "motivos": motivos}))
    pontuados.sort(key=lambda p: p[:2], reverse=True)
    return [p[2] for p in pontuados[:quantos]]


# --- Página de CVE ---

def completar_cves(lista, anteriores, fontes, agora, por_vez=8):
    """Junta nota, exploração e EPSS das CVEs citadas no painel. Consulta poucas por vez, pelo limite do NVD."""
    citadas = {}
    for i in lista:
        for c in i.get("cves") or achar_cves(i["titulo"] + " " + i["resumo"]):
            citadas.setdefault(c, set()).add(i["fonte"])
    saida = {}
    for c in citadas:
        antiga = {k: v for k, v in anteriores.get(c, {}).items() if k != "kev" or "CISA KEV" not in fontes}
        saida[c] = {**antiga, **DETALHES.get(c, {})}

    def vencida(c):
        """Nunca consultada, ou ainda sem nota e consultada há mais de um dia."""
        quando = saida[c].get("consultada")
        return not quando or (saida[c].get("cvss") is None and ler_data(quando) < agora - timedelta(days=1))

    # Primeiro as que aparecem em notícia ou já estão em exploração. Avisos em lote ficam para o fim.
    fila = sorted((c for c in citadas if vencida(c)),
                  key=lambda c: (citadas[c] <= AVISOS, "kev" not in saida[c], c))
    feitas = 0
    for c in fila[:por_vez]:
        time.sleep(7)
        try:
            achadas = json.loads(baixar("https://services.nvd.nist.gov/rest/json/cves/2.0?cveId=" + c, tentativas=1))
        except (OSError, ValueError) as e:
            print(f"NVD parou em {c}: {type(e).__name__}")
            break
        for v in achadas.get("vulnerabilities", []):
            saida[c].update(detalhar(v["cve"]))
        saida[c]["consultada"] = agora.isoformat(timespec="seconds")
        feitas += 1
    com_epss, ids = 0, sorted(saida)
    for n in range(0, len(ids), 80):
        try:
            consulta = urllib.parse.urlencode({"cve": ",".join(ids[n:n + 80]), "limit": 100})
            for linha in json.loads(baixar("https://api.first.org/data/v1/epss?" + consulta, tentativas=1))["data"]:
                if linha["cve"] in saida:
                    saida[linha["cve"]].update(epss=float(linha["epss"]), percentil=float(linha["percentile"]))
                    com_epss += 1
        except (OSError, ValueError, KeyError) as e:
            print(f"EPSS sem resposta: {type(e).__name__}")
            break
    print(f"{len(saida)} CVEs, {feitas} consultadas agora, {max(0, len(fila) - feitas)} na fila, {com_epss} com EPSS")
    return saida


def carregar_anterior(nome="dados.json"):
    """Usa os dados já publicados no site. Se não houver, usa a cópia do repositório."""
    base = os.environ.get("SITE_URL", "").rstrip("/")
    if base:
        try:
            return json.loads(baixar(f"{base}/{nome}", tentativas=1))
        except (OSError, ValueError) as e:
            print(f"Sem dados publicados para reaproveitar: {e}")
    try:
        return json.loads((SAIDA.parent / nome).read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}


def main():
    config = json.loads((RAIZ / "fontes.json").read_text(encoding="utf-8"))
    agora = datetime.now(timezone.utc)
    # Relatórios saem menos e valem por mais tempo: cada fonte pode ter o próprio prazo em "guardar".
    prazos = {f["nome"]: agora - timedelta(days=f.get("guardar", config["dias_guardados"])) for f in config["fontes"]}
    anterior = carregar_anterior()
    ativas = {f["nome"] for f in config["fontes"]}
    itens = {i["id"]: i for i in anterior.get("itens", []) if i.get("fonte") in ativas}
    ultimo_ok = {s["nome"]: s.get("ultimo_ok") for s in anterior.get("fontes", [])}
    situacao = []
    for fonte in config["fontes"]:
        try:
            novos = [i for i in coletar(fonte, agora) if i and prazos[fonte["nome"]] <= ler_data(i["data"]) <= agora + timedelta(hours=1)]
            novos.sort(key=lambda i: i["data"], reverse=True)
            novos = novos[:config["maximo_por_fonte"]]
            itens.update({i["id"]: i for i in novos})
            situacao.append({"nome": fonte["nome"], "ok": True, "ultimo_ok": agora.isoformat(timespec="seconds")})
            print(f"ok     {fonte['nome']}: {len(novos)}")
        except Exception as e:  # uma fonte fora do ar não pode derrubar as outras
            situacao.append({"nome": fonte["nome"], "ok": False, "ultimo_ok": ultimo_ok.get(fonte["nome"])})
            print(f"FALHOU {fonte['nome']}: {type(e).__name__}: {e}")
    if not any(s["ok"] for s in situacao):
        sys.exit("Nenhuma fonte respondeu. O site continua com a versão anterior.")
    lista = sorted((i for i in itens.values() if ler_data(i["data"]) >= prazos[i["fonte"]]), key=lambda i: i["data"], reverse=True)
    # Comparar semanas só vale com as mesmas fontes: quando a lista muda, a contagem recomeça.
    mesmas = {f["nome"] for f in anterior.get("fontes", [])} == ativas
    desde = (mesmas and anterior.get("desde")) or agora.isoformat(timespec="seconds")
    noticias = {f["nome"] for f in config["fontes"] if f["tipo"] == "rss" and not f.get("categoria")}
    agrupar([i for i in lista if i["fonte"] in noticias])
    SAIDA.write_text(json.dumps({"atualizado": agora.isoformat(timespec="seconds"), "fontes": situacao,
                                 "destaques": destacar(lista, agora),
                                 "semana": destacar(lista, agora, quantos=8, horas=168, com_kev=False),
                                 "casos": montar_casos(lista, noticias), "desde": desde, "itens": lista},
                                ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"{len(lista)} itens no painel")
    responderam = {f["nome"] for f in situacao if f["ok"]}
    cves = completar_cves(lista, carregar_anterior("cves.json"), responderam, agora)
    (SAIDA.parent / "cves.json").write_text(json.dumps(cves, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")


if __name__ == "__main__":
    main()
