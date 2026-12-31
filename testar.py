import json, coletor as c
from datetime import datetime, timezone
agora = datetime.now(timezone.utc)
L = """CERT.br|https://www.cert.br/rss/certbr-rss.xml
CTIR Gov|https://www.gov.br/ctir/pt-br/assuntos/alertas-e-recomendacoes/alertas/2026/RSS
CTIR Gov noticias|https://www.gov.br/ctir/pt-br/assuntos/noticias/RSS
ESET pt|https://www.welivesecurity.com/pt/rss/feed/
Kaspersky BR|https://www.kaspersky.com.br/blog/feed/
Olhar Digital|https://olhardigital.com.br/seguranca/feed/
Tecnoblog|https://tecnoblog.net/tema/seguranca/feed/
CISA avisos|https://www.cisa.gov/cybersecurity-advisories/all.xml
NCSC UK|https://www.ncsc.gov.uk/api/1/services/v1/report-rss-feed.xml
Google Threat Intel|https://feeds.feedburner.com/threatintelligence/pvexyqv7v0v
SentinelLabs|https://www.sentinelone.com/labs/feed/
Sekoia|https://blog.sekoia.io/feed/
Red Canary|https://redcanary.com/feed/
Huntress|https://www.huntress.com/blog/rss.xml
Malwarebytes|https://www.malwarebytes.com/blog/feed/index.xml
Krebs|https://krebsonsecurity.com/feed/
Check Point Research|https://research.checkpoint.com/feed/
Proofpoint|https://www.proofpoint.com/us/rss.xml
CrowdStrike|https://www.crowdstrike.com/en-us/blog/feed
Rapid7|https://www.rapid7.com/blog/rss/
Splunk|https://www.splunk.com/en_us/blog/security.rss.xml
Dark Reading|https://www.darkreading.com/rss.xml
The Record|https://therecord.media/feed/
Fortinet PSIRT|https://filestore.fortinet.com/fortiguard/rss/ir.xml
Cisco PSIRT|https://sec.cloudapps.cisco.com/security/center/psirtrss20/CiscoSecurityAdvisory.xml
Palo Alto PSIRT|https://security.paloaltonetworks.com/rss.xml
Google Chrome|https://chromereleases.googleblog.com/feeds/posts/default
Apple|https://developer.apple.com/news/releases/rss/releases.rss
Red Hat|https://www.redhat.com/en/rss/blog/channel/security
Salesforce|https://www.salesforce.com/blog/category/security/feed/""".splitlines()
for l in L:
    n, u = l.split("|")
    try:
        r = [i for i in c.ler_rss({"nome": n, "idioma": "en"}, c.baixar(u, tentativas=1), agora) if i]
        r.sort(key=lambda i: i["data"], reverse=True)
        d = [(agora - c.ler_data(i["data"])).days for i in r]
        print(f"TESTE ok {n}: {len(r)} itens, {sum(x < 7 for x in d)} em 7 dias, {sum(x < 60 for x in d)} em 60")
        for i in r[:3]: print("TESTE     ", i["data"][:10], i["titulo"][:110])
    except Exception as e:
        print(f"TESTE FALHOU {n}: {type(e).__name__} {str(e)[:80]}")
