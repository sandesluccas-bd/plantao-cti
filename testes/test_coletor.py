import json, sys, unittest
from datetime import datetime, timezone
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import coletor as c

AGORA = datetime(2026, 12, 28, 22, tzinfo=timezone.utc)
F = {"nome": "Teste", "idioma": "pt"}


class Coletor(unittest.TestCase):
    def test_categorias(self):
        casos = [("Ransomware Sorry explora falha no ASP.NET", ["ransomware", "vulnerabilidades"]),
                 ("Vodafone data breach exposes banking details", ["vazamentos"]),
                 ("Novo golpe usa phishing por QR code", ["phishing"]),
                 ("Lazarus group targets banks", ["apt"]),
                 ("Palo Alto anuncia compra da Terra Security", ["geral"]),
                 ("Strategic separation of duties", ["geral"])]
        for titulo, esperado in casos:
            self.assertEqual(c.classificar(titulo, [], ""), esperado, titulo)

    def test_rss_limpa_html_e_recusa_link_perigoso(self):
        xml = b"""<rss version="2.0"><channel>
        <item><title>Falha &amp; correcao</title><link>https://ex.com/a?utm_source=x&amp;id=1</link>
        <pubDate>Mon, 28 Dec 2026 05:00:00 -0500</pubDate><description>&lt;p&gt;Ola &lt;b&gt;mundo&lt;/b&gt;&lt;/p&gt;</description></item>
        <item><title>Ruim</title><link>javascript:alert(1)</link><pubDate>Mon, 28 Dec 2026 05:00:00 GMT</pubDate></item>
        </channel></rss>"""
        bons = [i for i in c.ler_rss(F, xml, AGORA) if i]
        self.assertEqual(len(bons), 1)
        self.assertEqual(bons[0]["link"], "https://ex.com/a?id=1")
        self.assertEqual(bons[0]["resumo"], "Ola mundo")
        self.assertEqual(bons[0]["data"], "2026-12-28T10:00:00+00:00")

    def test_atom(self):
        xml = b"""<feed xmlns="http://www.w3.org/2005/Atom"><entry><title>T</title><link href="https://ex.com/b"/>
        <updated>2026-12-28T10:00:00Z</updated><summary>S</summary></entry></feed>"""
        self.assertEqual(c.ler_rss(F, xml, AGORA)[0]["link"], "https://ex.com/b")

    def test_recusa_entidades_e_pagina_html(self):
        for ruim in (b'<!DOCTYPE a [<!ENTITY x "y">]><rss/>', b"<html><body>bloqueado</body></html>"):
            with self.assertRaises(ValueError):
                c.ler_rss(F, ruim, AGORA)

    def test_ignora_revisao_sem_mudanca(self):
        xml = b"""<rss><channel><item><title>CVE-1</title><link>https://ex.com/1</link>
        <pubDate>Mon, 28 Dec 2026 08:00:00 -0800</pubDate><description>This is an informational change only.</description></item></channel></rss>"""
        self.assertEqual(c.ler_rss({**F, "ignorar": ["informational change"]}, xml, AGORA), [])

    def test_kev(self):
        corpo = json.dumps({"vulnerabilities": [{"cveID": "CVE-2026-1", "vulnerabilityName": "X", "dateAdded": "2026-12-23",
                 "shortDescription": "d", "dueDate": "2026-12-26", "knownRansomwareCampaignUse": "Known"}]})
        i = c.ler_kev(F, corpo, AGORA)[0]
        self.assertEqual(i["categorias"], ["exploradas", "ransomware"])
        self.assertTrue(i["so_dia"])

    def test_nvd_so_criticas(self):
        def cve(n, nota):
            return {"cve": {"id": n, "published": "2026-12-28T10:00:00.000", "descriptions": [{"lang": "en", "value": "d"}],
                            "metrics": {"cvssMetricV31": [{"cvssData": {"baseScore": nota}}]}}}
        corpo = json.dumps({"vulnerabilities": [cve("CVE-2026-1", 9.8), cve("CVE-2026-2", 6.0)]})
        achados = c.ler_nvd({**F, "nota_minima": 9.0}, corpo, AGORA)
        self.assertEqual([i["cvss"] for i in achados], [9.8])

    def noticia(self, n, titulo, fonte, hora=10, **k):
        return {"id": n, "titulo": titulo, "resumo": "", "fonte": fonte, "data": f"2026-12-28T{hora:02}:00:00+00:00",
                "categorias": c.classificar(titulo, [], ""), **k}

    def test_negocio_nao_vira_vulnerabilidade(self):
        self.assertEqual(c.classificar("Palo Alto anuncia compra da Terra Security", ["Vulnerabilidades"], "falha falhas"), ["geral"])

    def test_agrupa_mesmo_caso_e_separa_os_diferentes(self):
        itens = [self.noticia("a", "Mistral AI discloses breach, asks users to rotate credentials", "A"),
                 self.noticia("b", "Mistral AI Discloses Security Breach Affecting Vibe Users", "B"),
                 self.noticia("c", "Vodafone data breach exposes banking details of some UK customers", "A"),
                 self.noticia("d", "Rogers warns of data breach impacting internet and TV customers", "B"),
                 self.noticia("e", "New malware steals WhatsApp sessions", "A"),
                 self.noticia("f", "WhatsApp begins rolling out hybrid encryption", "B")]
        c.agrupar(itens)
        self.assertEqual(itens[0]["grupo"], itens[1]["grupo"])
        self.assertTrue(all("grupo" not in i for i in itens[2:]))

    def test_destaque_prioriza_exploracao_e_ignora_resumao(self):
        itens = [self.noticia("a", "Vendor adds new feature", "A"),
                 self.noticia("b", "Hackers exploit HaloPSA zero-day", "B", 9),
                 self.noticia("c", "Recap: zero-day attacks and more", "C")]
        destaques = c.destacar(itens, AGORA)
        self.assertEqual([d["id"] for d in destaques], ["b"])
        self.assertEqual(destaques[0]["motivos"], ["Em exploração", "Zero-day"])

    def test_pagina_de_cve_junta_tudo(self):
        from unittest import mock
        nvd = {"vulnerabilities": [{"cve": {"id": "CVE-2026-10001", "published": "2026-12-20T00:00:00.000", "vulnStatus": "Analyzed",
               "descriptions": [{"lang": "en", "value": "Falha."}], "weaknesses": [{"description": [{"value": "CWE-89"}]}],
               "metrics": {"cvssMetricV31": [{"cvssData": {"baseScore": 9.8, "vectorString": "CVSS:3.1/AV:N"}}]}}}]}
        epss = {"data": [{"cve": "CVE-2026-10001", "epss": "0.42", "percentile": "0.97"}]}
        responde = lambda url, tentativas=1: json.dumps(epss if "first.org" in url else nvd)
        itens = [self.noticia("a", "Hackers exploit cve-2026-10001", "A")]
        with mock.patch.object(c, "baixar", responde), mock.patch.object(c.time, "sleep"):
            r = c.completar_cves(itens, {}, set(), AGORA)["CVE-2026-10001"]
        self.assertEqual((r["cvss"], r["epss"], r["cwe"]), (9.8, 0.42, ["CWE-89"]))

    def test_cve_continua_sem_os_servicos(self):
        from unittest import mock
        with mock.patch.object(c, "baixar", side_effect=OSError), mock.patch.object(c.time, "sleep"):
            r = c.completar_cves([self.noticia("a", "CVE-2026-10002", "A")], {"CVE-2026-10002": {"cvss": 8.1}}, set(), AGORA)
        self.assertEqual(r["CVE-2026-10002"]["cvss"], 8.1)

    def test_fonte_de_investigacao(self):
        xml = b"""<rss><channel>
        <item><title>From ClickFix to Ransomware</title><link>https://ex.com/1</link><pubDate>Mon, 28 Dec 2026 08:00:00 GMT</pubDate></item>
        <item><title>ISC Stormcast For Monday</title><link>https://ex.com/2</link><pubDate>Mon, 28 Dec 2026 08:00:00 GMT</pubDate></item>
        </channel></rss>"""
        r = c.ler_rss({**F, "extra": "investigacoes", "ignorar_titulo": ["stormcast"]}, xml, AGORA)
        self.assertEqual([i["categorias"] for i in r], [["ransomware", "phishing", "investigacoes"]])

    def test_resumo_da_semana(self):
        antiga = {**self.noticia("a", "Hackers exploit HaloPSA zero-day", "A"), "data": "2026-12-24T10:00:00+00:00"}
        kev = {**self.noticia("k", "CVE-2026-10001: X", "CISA KEV"), "categorias": ["exploradas"]}
        self.assertEqual(c.destacar([antiga], AGORA), [])
        semana = c.destacar([antiga, kev], AGORA, quantos=8, horas=168, com_kev=False)
        self.assertEqual([d["id"] for d in semana], ["a"])

    def test_conteudo_do_soc(self):
        site = Path(c.__file__).parent / "site"
        ler = lambda nome: json.loads((site / nome).read_text("utf-8"))
        triagem, treino = ler("triagem.json"), ler("estudo/treino.json")
        guias, ids = {g["id"] for g in triagem}, {t["id"] for t in ler("deteccoes.json")}
        for g in triagem:
            self.assertLessEqual(set(g["tecnicas"]), ids)
        for caso in treino["casos"]:
            self.assertIn(caso["guia"], guias)
            self.assertIn(caso["resposta"], ("ataque", "esperado", "falta"))
            self.assertEqual(sum(bool(e.get("chave")) for e in caso["evidencias"]), 1, caso["id"])

    def test_catalogo_de_tecnologias(self):
        import re
        site = Path(c.__file__).parent / "site"
        itens = [t for g in json.loads((site / "tecnologias.json").read_text("utf-8")) for t in g["itens"]]
        self.assertEqual(len({t["id"] for t in itens}), len(itens))
        fontes = {f["nome"] for f in json.loads((site.parent / "fontes.json").read_text("utf-8"))["fontes"]}
        for t in itens:
            re.compile(t["pistas"])
            self.assertNotIn("(?<", t["pistas"], "celular antigo não aceita")
            if "fonte" in t:
                self.assertIn(t["fonte"], fontes)

    def test_linha_do_tempo(self):
        def i(n, dia, fonte, titulo, **e):
            return {"id": str(n), "data": f"2026-12-{dia}T10:00:00+00:00", "fonte": fonte, "titulo": titulo, "resumo": "", **e}
        itens = [i(1, 16, "A", "Atacantes exploram falha no Citrix NetScaler"),
                 i(2, 22, "A", "PaperCut alerta para falha explorada em servidores"),
                 i(3, 24, "CISA KEV", "CVE-2026-1: PaperCut NG Code Injection Vulnerability"),
                 i(4, 26, "B", "Nova falha no PaperCut recebe aviso do fabricante"),
                 i(5, 27, "B", "PaperCut corrige falha com atualização de segurança"),
                 i(6, 28, "B", "Empresa Citrix sofre invasão e pede troca de senhas"),
                 i(7, 29, "A", "Clientes da Citrix recebem aviso após invasão")]
        casos = c.montar_casos(itens, {"A", "B"})
        self.assertEqual([[x["id"] for x in k["itens"]] for k in casos], [["2", "3", "4", "5"]])
        self.assertEqual(casos[0]["nome"], "PaperCut")
        self.assertEqual(casos[0]["itens"][1]["fases"], ["exploracao"])
        self.assertIn("correcao", casos[0]["itens"][3]["fases"])
        # Palavra comum no começo do título não vira caso, e notícia sobre dois produtos entra nos dois.
        itens = [i(1, 21, "A", "What attackers see after a breach"), i(2, 23, "B", "What happens after a breach"),
                 i(3, 25, "A", "What to do after a breach"),
                 i(4, 22, "A", "Falha no Trellix é explorada"), i(5, 23, "B", "Novo ataque explora falha no Trellix"),
                 i(6, 22, "A", "Falha no PaperCut é explorada"), i(7, 23, "B", "Novo ataque explora falha no PaperCut"),
                 i(8, 24, "CISA KEV", "CVE-2026-2: Trellix HX Console Vulnerability"),
                 i(9, 25, "A", "CISA alerta para falhas exploradas em Trellix e PaperCut")]
        casos = {k["nome"]: [x["id"] for x in k["itens"]] for k in c.montar_casos(itens, {"A", "B"})}
        self.assertEqual(casos, {"Trellix": ["4", "5", "8", "9"], "PaperCut": ["6", "7", "9"]})


if __name__ == "__main__":
    unittest.main()
