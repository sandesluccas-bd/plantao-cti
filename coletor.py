#!/usr/bin/env python3
"""Coleta notícias de segurança e gera site/dados.json. Usa só a biblioteca padrão."""
import hashlib, html, json, os, re, sys, time, unicodedata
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
    "ransomware": ["ransomware", "ransom", "extorsao", "extortion", "lockbit", "double extortion"],
    "phishing": ["phishing", "vishing", "smishing", "quishing", "engenharia social", "social engineering",
                 "golpe*", "scam*", "clickfix", "fake login", "business email compromise", "spam"],
    "malware": ["malware", "infostealer*", "stealer*", "trojan*", "botnet*", "backdoor*", "spyware", "rootkit*",
                "worm", "loader", "wiper", "codigo malicioso", "malicious package*", "cavalo de troia", "rat"],
    "apt": ["apt", "apt[0-9]+", "espionage", "espionagem", "state sponsored", "nation state", "lazarus",
            "ciberespionagem", "cyberespionage", "kimsuky", "volt typhoon", "salt typhoon"],
    "vazamentos": ["vazamento*", "vazad*", "data breach*", "breach*", "data leak*", "leaked", "exposed data",
                   "dados expostos", "exposes customer data"],
    "vulnerabilidades": ["vulnerabilidade*", "vulnerabilit*", "falha*", "flaw*", "zero day*", "0 day*",
                         "cve", "rce", "bug*", "exploit*", "exploracao"],
    "atualizacoes": ["patch*", "security update*", "atualizacao de seguranca", "atualizacoes de seguranca",
                     "hotfix", "emergency update*", "patch tuesday"],
}


def simplificar(texto):
    texto = unicodedata.normalize("NFKD", texto or "").encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]+", " ", texto).strip()


def _compilar(termo):
    termo = termo.replace("*", "[a-z0-9]*")
    return re.compile(r"\b" + termo + r"\b")


PADROES = {cat: [_compilar(t) for t in termos] for cat, termos in REGRAS.items()}


def classificar(titulo, tags, resumo):
    """Título e tags decidem. O resumo só desempata quando os dois não dizem nada."""
    forte = simplificar(titulo + " | " + " | ".join(tags))
    achadas = [c for c, ps in PADROES.items() if any(p.search(forte) for p in ps)]
    if not achadas:
        fraco = simplificar(resumo)
        achadas = [c for c, ps in PADROES.items() if any(p.search(fraco) for p in ps)][:1]
    return achadas[:3] or ["geral"]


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


def item(fonte, titulo, link, data, resumo="", tags=(), categorias=None, **extra):
    link = link_seguro(link)
    titulo = limpar(titulo)
    if not (link and titulo and data):
        return None
    resumo = limpar(resumo)
    if categorias is None:
        categorias = [fonte["categoria"]] if fonte.get("categoria") else classificar(titulo, tags, resumo)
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
        if any(t in resumo.lower() for t in fonte.get("ignorar", [])):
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
        cats = ["exploradas"] + (["ransomware"] if v.get("knownRansomwareCampaignUse") == "Known" else [])
        saida.append(item(fonte, f"{cve}: {v['vulnerabilityName']}", f"https://nvd.nist.gov/vuln/detail/{cve}",
                          ler_data(v["dateAdded"]), v.get("shortDescription", ""), categorias=cats,
                          chave="kev:" + cve, so_dia=True, prazo=v.get("dueDate")))
    return saida


def nota_cvss(cve):
    notas = [(m["cvssData"]["baseScore"]) for chave, lista in cve.get("metrics", {}).items()
             if chave.startswith(("cvssMetricV3", "cvssMetricV4")) for m in lista]
    return max(notas, default=None)


def ler_nvd(fonte, corpo, agora):
    saida = []
    for v in json.loads(corpo)["vulnerabilities"]:
        cve = v["cve"]
        nota = nota_cvss(cve)
        if nota is None or nota < fonte["nota_minima"] or cve.get("vulnStatus") == "Rejected":
            continue
        texto = next((d["value"] for d in cve["descriptions"] if d["lang"] == "en"), "")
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


def carregar_anterior():
    """Usa os dados já publicados no site. Se não houver, usa a cópia do repositório."""
    base = os.environ.get("SITE_URL", "").rstrip("/")
    if base:
        try:
            return json.loads(baixar(base + "/dados.json", tentativas=1))
        except (OSError, ValueError) as e:
            print(f"Sem dados publicados para reaproveitar: {e}")
    try:
        return json.loads(SAIDA.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}


def main():
    config = json.loads((RAIZ / "fontes.json").read_text(encoding="utf-8"))
    agora = datetime.now(timezone.utc)
    corte = agora - timedelta(days=config["dias_guardados"])
    anterior = carregar_anterior()
    ativas = {f["nome"] for f in config["fontes"]}
    itens = {i["id"]: i for i in anterior.get("itens", []) if i.get("fonte") in ativas}
    ultimo_ok = {s["nome"]: s.get("ultimo_ok") for s in anterior.get("fontes", [])}
    situacao = []
    for fonte in config["fontes"]:
        try:
            novos = [i for i in coletar(fonte, agora) if i and corte <= ler_data(i["data"]) <= agora + timedelta(hours=1)]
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
    lista = sorted((i for i in itens.values() if ler_data(i["data"]) >= corte), key=lambda i: i["data"], reverse=True)
    SAIDA.write_text(json.dumps({"atualizado": agora.isoformat(timespec="seconds"), "fontes": situacao, "itens": lista},
                                ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"{len(lista)} itens no painel")


if __name__ == "__main__":
    main()
