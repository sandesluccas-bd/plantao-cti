# Plantão CTI

Site que acompanha 26 fontes de cibersegurança, separa as publicações por tipo de ataque e mostra primeiro o que atinge as tecnologias de quem está lendo. O GitHub faz a coleta a cada 30 minutos e hospeda a página, então nenhum computador precisa ficar ligado.

| Site | Para quê |
|---|---|
| [Plantão CTI](https://sandesluccas-bd.github.io/plantao-cti/) | Consultar no dia a dia: notícias, CVEs, triagem e detecção |
| [Plantão Lab](https://sandesluccas-bd.github.io/plantao-cti/estudo/) | Estudar: alertas fictícios e uma trilha de Splunk |

Projeto pessoal e independente, sem vínculo com as empresas, os órgãos e os fabricantes citados.

**Neste documento:** [como funciona](#como-funciona), [colocar no ar](#colocar-no-ar), [fontes](#fontes), [páginas](#páginas), [recursos](#recursos-do-painel), [onde mexer](#onde-mexer), [segurança](#segurança), [limites](#limites) e [próximos passos](#próximos-passos).

## Por que existe

A ideia veio de um grupo de WhatsApp que publica alertas de segurança. Estas foram as decisões no caminho:

| Opção avaliada | Decisão | Motivo |
|---|---|---|
| Ler o grupo do WhatsApp | Descartada | Não há forma oficial de ler grupos com número pessoal, e as bibliotecas não oficiais podem causar banimento |
| Seguir os canais no Discord | Descartada | Os canais vistos são de texto comum, sem o botão "Seguir" |
| Buscar direto nas fontes | Escolhida | Usa feeds e APIs públicos, sem depender de terceiros |
| Servidor próprio na internet | Descartada | Uma página estática não deixa um servidor exposto para manter e proteger |
| Traduzir e resumir com IA | Descartada por enquanto | Exigiria uma chave paga. As notícias em inglês ficam em inglês |
| Avisos por Telegram ou Discord | Descartada por enquanto | O site atende sem mais um canal para cuidar |
| Qualquer pessoa incluir um site | Descartada | Abriria espaço para propaganda e links falsos. As fontes são sugeridas e passam por aprovação |
| Estudo junto com a consulta | Separados | No plantão a pessoa quer resposta rápida, e no estudo quer tempo para errar. Por isso existe o Plantão Lab |

## Como funciona

1. A cada 30 minutos, o GitHub Actions roda o `coletor.py`. Quem marca o ritmo é o `ritmo.yml`, que espera pelo temporizador do ambiente `ritmo`, pede a coleta e recomeça. O agendamento comum fica de reserva, porque o GitHub pula muitos horários.
2. O coletor baixa as fontes, limpa o texto, classifica e junta com o que já estava publicado.
3. O resultado vira `site/dados.json`, e o GitHub Pages publica a pasta `site`.
4. A página busca a coleta mais recente ao abrir, ao voltar para a aba, a cada 5 minutos e no botão **Atualizar**. O botão não dispara uma coleta: isso exigiria uma chave, que ficaria exposta num site público.

Se uma fonte cair, as outras continuam, e o rodapé do site mostra qual está sem resposta. As notícias ficam 14 dias, os avisos de firewall e rede, 30, e as investigações, 60.

## Colocar no ar

1. O repositório precisa ser **público** para usar o GitHub Pages no plano gratuito.
2. Em **Settings > Pages > Source**, escolha **GitHub Actions**.
3. Em **Settings > Environments**, crie o ambiente `ritmo` com **Wait timer** de 28 minutos. Depois rode **Actions > Ritmo de 30 minutos** uma vez.
4. Em **Actions > Atualizar painel**, clique em **Run workflow**.
5. O endereço aparece no fim da execução, no formato `https://USUARIO.github.io/REPOSITORIO/`.

**Para parar a coleta:** em **Actions**, desative os fluxos **Ritmo de 30 minutos** e **Atualizar painel**. O site continua no ar com a última coleta.

## Fontes

| Fonte | O que traz |
|---|---|
| BoletimSec, Minuto da Segurança, Tecnoblog | Notícias em português |
| BleepingComputer, The Hacker News, SecurityWeek, The Record, Krebs on Security | Notícias em inglês |
| Securelist, Unit 42, Cisco Talos, Google Threat Intelligence, Check Point Research, Rapid7, The DFIR Report, SANS ISC, Elastic Security Labs, Microsoft Security | Investigações e detecção, guardadas por 60 dias |
| Salesforce Security | Segurança do Salesforce, guardada por 60 dias |
| Fortinet, Cisco e Palo Alto PSIRT | Avisos de firewall, VPN e rede, guardados por 30 dias |
| Microsoft MSRC, Ubuntu | Atualizações de sistema |
| CISA KEV | Falhas com exploração confirmada e prazo de correção |
| NVD | CVEs novas com CVSS 9.0 ou mais, e os detalhes das CVEs citadas (8 por coleta, pelo limite do serviço) |
| EPSS (FIRST) | Chance de cada falha ser explorada em 30 dias |

Para incluir um site, adicione uma linha em `fontes.json`:

```json
{"nome": "Nome do site", "tipo": "rss", "idioma": "pt", "url": "https://exemplo.com/feed/"}
```

**Critérios para aceitar uma fonte sugerida:** publicou algo nos últimos 30 dias, traz notícia ou pesquisa própria, tem um feed que a coleta consiga ler e acrescenta algo que as outras não trazem. Não há cadastro aberto, para evitar propaganda e links falsos.

Campos opcionais:

| Campo | Efeito |
|---|---|
| `"categoria": "malware"` | Tudo daquela fonte vai para uma categoria fixa |
| `"extra": "investigacoes"` | Acrescenta essa categoria às que o texto indicar |
| `"guardar": 60` | Dias no painel, em vez de 14 |
| `"ignorar_titulo": ["stormcast"]` | Pula publicações com essas palavras no título |

## Páginas

| Página | O que tem |
|---|---|
| Notícias | O painel, com "Isso me afeta?", destaques do dia, busca e categorias |
| Semana | Principais casos, falhas novas em exploração, assuntos e técnicas dos últimos 7 dias, com texto pronto para copiar. A comparação recomeça quando a lista de fontes muda |
| Casos | Linha do tempo dos assuntos com três publicações ou mais, em dias diferentes: divulgação, exploração, correção e invasão. A regra está em `montar_casos`, no `coletor.py` |
| CVEs | Prioridade, nota, exploração, EPSS e notícias de cada falha citada recentemente |
| Triagem | Cinco tipos de alerta com verificações, sinais, quando escalar, busca SPL e anotação para copiar. Conteúdo em `site/triagem.json` |
| Detecção | 16 técnicas do MITRE ATT&CK em português, com sinais, logs e uma busca SPL. Conteúdo em `site/deteccoes.json` |
| Ferramentas | Extrai IPs, domínios, links, e-mails, hashes e CVEs de um texto e monta uma busca para o Splunk. Tudo roda no navegador |
| Sobre | Fontes, frequência, critério dos destaques, limites e privacidade |
| Sugestões | Monta a mensagem e abre o WhatsApp, inclusive para sugerir uma fonte. O site não recebe nem guarda nada |

### Plantão Lab

A área de estudo fica em `site/estudo/`, com menu e cor próprios, separada da consulta do dia a dia.

| Página | O que tem |
|---|---|
| Treino | 12 alertas fictícios para investigar e decidir |
| Splunk | Trilha com nove passos, da contagem ao RBA. A maioria usa `makeresults`, sem precisar de dados indexados |
| O que é CTI | Níveis de inteligência, Pirâmide da Dor, TLP e uma rotina |
| Glossário | Siglas e termos, com busca. Textos em `site/estudo/glossario.json` |

Os exercícios ficam em `site/estudo/treino.json`. O progresso fica só no navegador. Todo o conteúdo é fictício ou genérico: nada de ambiente de trabalho entra aqui.

**Situação das buscas:** em 01/01/2027, as 21 buscas de Triagem e Detecção passaram no teste de lógica, num laboratório com Splunk Enterprise 10.6 e 237 eventos fictícios de ataque e de uso normal. Oito dos nove passos da trilha foram validados como estão, e o do CIM teve a lógica testada com um modelo de dados mínimo. Falta rodar com logs reais, em que os nomes dos campos podem mudar. No JSON, `"testada": "AAAA-MM-DD"` marca a lógica e `"validada": "AAAA-MM-DD"`, a busca que rodou como está.

Os endereços antigos (`soc.html`, `cti.html`, `glossario.html`) levam para os novos.

## Recursos do painel

- **O que importa hoje:** até 5 casos das últimas 24 horas. Contam pontos a exploração confirmada, zero-day, ransomware, CVSS a partir de 9 e a quantidade de fontes. O motivo aparece em cada item. A regra está em `destacar`, no `coletor.py`.
- **Isso me afeta? e Meu ambiente:** a pessoa marca as tecnologias que usa, entre 61 opções, e o painel separa o que atinge cada uma:

  | Nível | Quando entra |
  |---|---|
  | Verificar agora | A CISA confirmou a exploração, ou a notícia relata ataques |
  | Avaliar logo | EPSS a partir de 10%, CVSS a partir de 9, falha relatada em notícia, backdoor ou incidente no fornecedor |
  | Correções publicadas | Avisos dos fabricantes que não entram acima |
  | Só citadas | O nome aparece, mas a notícia não aponta falha |

  Só o título conta, para não trazer citação de passagem. O site não conhece a versão nem a configuração de ninguém. A lista fica só no navegador.
- **Meus termos:** empresas, grupos criminosos e assuntos que a pessoa acompanha. A lista fica só no navegador e não vai para o repositório. A busca aceita plural e pares em português e inglês (`PARES`, no `painel.js`).
- **Tema:** automático, claro ou escuro, no botão do topo. A escolha fica no navegador.
- **Filtros:** por período, por fonte e para esconder as lidas.
- **Salvar, copiar e marcar como lida:** em cada notícia. As salvas e as lidas ficam só no navegador, e a salva continua disponível depois que sai do painel. O resumo copiado traz título, fonte, CVEs com nota e link.
- **Como detectar:** liga a notícia às técnicas da página Detecção, pelas palavras do campo `pistas`. Cada busca mostra se é exemplo ou se já foi validada.
- **Notícias repetidas:** o mesmo caso em fontes diferentes vira um item, com os outros links em "Também em". A regra está em `agrupar`.

## Categorias

Em exploração, ransomware, phishing e golpes, malware, APT e espionagem, vazamentos e ataques, vulnerabilidades, atualizações, investigações e outras notícias.

A classificação usa palavras-chave no título e, se ele não bastar, nas tags e no texto, e uma notícia pode entrar em até três categorias. Para ajustar, edite `REGRAS` no `coletor.py`.

## Onde mexer

| Para mudar | Arquivo |
|---|---|
| Fontes | `fontes.json` |
| Coleta, categorias, agrupamento e destaques | `coletor.py` |
| Tecnologias do Meu ambiente | `site/tecnologias.json` |
| Regras de urgência | `site/ambiente.js` |
| Guias de triagem | `site/triagem.json` |
| Técnicas e buscas de detecção | `site/deteccoes.json` |
| Alertas fictícios e trilha de Splunk | `site/estudo/treino.json` |
| Glossário | `site/estudo/glossario.json` |
| Cores e aparência | `site/estilo.css` |
| Horário da coleta e publicação | `.github/workflows/` |

`site/dados.json` e `site/cves.json` são gerados pela coleta: não edite à mão.

Para incluir uma tecnologia, acrescente um item ao grupo certo em `site/tecnologias.json`. O campo `pistas` é uma expressão regular, em minúsculas e sem acento:

```json
{"id": "zabbix", "nome": "Zabbix", "pistas": "zabbix"}
```

Cada envio para a `main` roda os testes, coleta e publica. Se um teste falhar, o site antigo continua no ar.

## Rodar no computador

Precisa só do Python 3.11 ou mais novo, sem instalar pacotes.

```
python coletor.py
python -m http.server 8000 --bind 127.0.0.1 --directory site
```

Abra `http://localhost:8000`. Para rodar os testes: `python -m unittest discover -s testes`.

## Segurança

- O texto das fontes nunca é interpretado como HTML, e só links `http` e `https` são aceitos.
- A política de conteúdo da página bloqueia scripts externos.
- Feeds com entidades XML são recusados.
- Não há senhas nem chaves no projeto.
- O repositório é público: não coloque aqui dados, nomes de sistemas, regras ou buscas da empresa.

## Limites

- O trecho exibido é o que cada site envia no feed, encurtado para 240 caracteres. Não é um resumo feito por IA, e as fontes em inglês aparecem em inglês.
- O agrupamento compara nomes e palavras dos títulos. Pode deixar passar uma repetição ou, mais raramente, juntar casos diferentes.

## App para o Splunk

A pasta `splunk/plantao_cti_lab` é um app para o Splunk Enterprise. Ele lê os dados públicos do site a cada 30 minutos, indexa só o que é novo em `index=plantao_cti` e traz um dashboard com filtro por período e tecnologia.

Para instalar, compacte a pasta e envie em **Apps > Install App From File**:

```
tar -czf plantao_cti_lab.tar.gz -C splunk plantao_cti_lab
```

Foi feito para laboratório: o servidor precisa de acesso à internet e de Python 3, que já vem com o Splunk.

## Próximos passos

1. **Passagem de turno:** resumo das últimas 8 ou 12 horas, com o que atinge o ambiente da pessoa primeiro, pronto para copiar.
2. **CIM oficial no laboratório,** para validar o passo que falta na trilha.
3. **Testar as buscas com logs reais,** num ambiente autorizado, para acertar campos e ruído.

This product uses the NVD API but is not endorsed or certified by the NVD.
