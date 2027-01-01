#!/usr/bin/env python3
"""Lê os dados públicos do Plantão CTI e entrega ao Splunk só o que é novo. Usa só a biblioteca padrão."""
import csv, json, os, re, ssl, sys, tempfile, unicodedata
import urllib.request

SITE = os.environ.get("PLANTAO_SITE", "https://sandesluccas-bd.github.io/plantao-cti/")
APP = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
VISTOS = os.path.join(APP, "local", "vistos.json")
CERTIFICADOS = "/etc/ssl/certs/ca-certificates.crt"


def baixar(nome):
    contexto = ssl.create_default_context(cafile=CERTIFICADOS if os.path.exists(CERTIFICADOS) else None)
    with urllib.request.urlopen(SITE + nome, timeout=60, context=contexto) as r:
        return json.loads(r.read(25 * 1024 * 1024).decode("utf-8"))


def gravar(caminho, escrever):
    """Grava num arquivo ao lado e troca no fim, para nunca deixar um arquivo pela metade."""
    os.makedirs(os.path.dirname(caminho), exist_ok=True)
    fd, provisorio = tempfile.mkstemp(dir=os.path.dirname(caminho))
    with os.fdopen(fd, "w", encoding="utf-8", newline="") as f:
        escrever(f)
    os.chmod(provisorio, 0o644)
    os.replace(provisorio, caminho)


def simples(t):
    return unicodedata.normalize("NFKD", t or "").encode("ascii", "ignore").decode().lower()


def main():
    dados, cves = baixar("dados.json"), baixar("cves.json")
    catalogo = [(t["nome"], re.compile("(?:^|[^a-z0-9])(?:" + t["pistas"] + ")(?![a-z0-9])"), t.get("exceto"))
                for g in baixar("tecnologias.json") for t in g["itens"]]
    try:
        with open(VISTOS, encoding="utf-8") as f:
            vistos = set(json.load(f))
    except (OSError, ValueError):
        vistos = set()
    novos = [i for i in dados["itens"] if i["id"] not in vistos]
    for i in novos:
        titulo = simples(i["titulo"])
        # "data" vem primeiro porque o props.conf lê a hora dali. Sem hora, usa o meio do dia.
        evento = {"data": i["data"][:10] + "T15:00:00+00:00" if i.get("so_dia") else i["data"]}
        evento.update({k: i[k] for k in ("id", "titulo", "link", "fonte", "idioma", "categorias", "cves", "cvss", "prazo", "resumo") if k in i})
        m = re.match(r"CVE-\d{4}-\d+", i["titulo"])
        if m:
            evento["cve"] = m.group()
        evento["tecnologias"] = [n for n, p, fora in catalogo if p.search(re.sub(fora, "", titulo) if fora else titulo)]
        print(json.dumps(evento, ensure_ascii=False))
    sys.stdout.flush()

    def tabela(f):
        w = csv.writer(f)
        w.writerow(["cve", "nome", "cvss", "epss", "kev", "prazo", "ransomware"])
        for c, v in sorted(cves.items()):
            k = v.get("kev") or {}
            w.writerow([c, k.get("nome", ""), v.get("cvss") if v.get("cvss") is not None else "", v.get("epss") if v.get("epss") is not None else "",
                        "sim" if k else "não", k.get("prazo") or "", "sim" if k.get("ransomware") else "não"])
    gravar(os.path.join(APP, "lookups", "plantao_cves.csv"), tabela)
    # O site guarda no máximo 60 dias: basta lembrar do que ainda está nele.
    gravar(VISTOS, lambda f: json.dump([i["id"] for i in dados["itens"]], f))


if __name__ == "__main__":
    try:
        main()
    except Exception as e:  # a mensagem vai para o splunkd.log
        print(f"plantao_cti_lab: {type(e).__name__}: {e}", file=sys.stderr)
        sys.exit(1)
