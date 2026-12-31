# Plantão CTI

Site que junta notícias de cibersegurança de várias fontes, separa por tipo de ataque e mostra um trecho curto com o link da matéria. O GitHub faz a coleta e hospeda a página, então nenhum computador precisa ficar ligado.

## Por que existe

A ideia veio de um grupo de WhatsApp que publica alertas de segurança. Estas foram as decisões no caminho:

| Opção avaliada | Decisão | Motivo |
|---|---|---|
| Ler o grupo do WhatsApp | Descartada | Não há forma oficial de ler grupos com número pessoal, e as bibliotecas não oficiais podem causar banimento |
| Seguir os canais no Discord | Descartada | Os canais vistos são de texto comum, sem o botão "Seguir" |
| Buscar direto nas fontes | Escolhida | Usa feeds e APIs públicos, sem depender de terceiros |
| Servidor próprio na internet | Descartada | Uma página estática não deixa um servidor exposto para manter e proteger |

## Como funciona

1. A cada 30 minutos, o GitHub Actions roda o `coletor.py`. Quem marca o ritmo é o `ritmo.yml`, que espera pelo temporizador do ambiente `ritmo`, pede a coleta e recomeça. O agendamento comum fica de reserva, porque o GitHub pula muitos horários.
2. O coletor baixa as fontes, limpa o texto, classifica e junta com o que já estava publicado.
3. O resultado vira `site/dados.json`, e o GitHub Pages publica a pasta `site`.
4. A página busca a coleta mais recente ao abrir, ao voltar para a aba, a cada 5 minutos e no botão **Atualizar**. O botão não dispara uma coleta: isso exigiria uma chave, que ficaria exposta num site público.

Se uma fonte cair, as outras continuam, e o rodapé do site mostra qual está sem resposta. As notícias ficam 14 dias, e as investigações, 60.

## Colocar no ar

1. O repositório precisa ser **público** para usar o GitHub Pages no plano gratuito.
2. Em **Settings > Pages > Source**, escolha **GitHub Actions**.
3. Em **Settings > Environments**, crie o ambiente `ritmo` com **Wait timer** de 28 minutos. Depois rode **Actions > Ritmo de 30 minutos** uma vez.
4. Em **Actions > Atualizar painel**, clique em **Run workflow**.
5. O endereço aparece no fim da execução, no formato `https://USUARIO.github.io/REPOSITORIO/`.

## Fontes

| Fonte | O que traz |
|---|---|
| BoletimSec, Minuto da Segurança, Tecnoblog | Notícias em português |
| BleepingComputer, The Hacker News, SecurityWeek, The Record, Krebs on Security | Notícias em inglês |
| Securelist, Unit 42, Cisco Talos | Pesquisas e campanhas |
| Google Threat Intelligence, Check Point Research, Rapid7, The DFIR Report, SANS ISC, Elastic Security Labs, Microsoft Security | Investigações e detecção, guardadas por 60 dias |
| Salesforce Security | Avisos e investigações do Salesforce |
| Fortinet, Cisco e Palo Alto PSIRT | Avisos de firewall, VPN e rede, guardados por 30 dias |
| Microsoft MSRC, Ubuntu | Atualizações de sistema |
| CISA KEV | Falhas com exploração confirmada e prazo de correção |
| NVD | CVEs novas com CVSS 9.0 ou mais, e os detalhes das CVEs citadas (8 por coleta, pelo limite do serviço) |
| EPSS (FIRST) | Chance de cada falha ser explorada em 30 dias |

Para incluir um site, adicione uma linha em `fontes.json`:

```json
{"nome": "Nome do site", "tipo": "rss", "idioma": "pt", "url": "https://exemplo.com/feed/"}
```

Com `"categoria": "malware"`, tudo daquela fonte vai para uma categoria fixa.

## Páginas

| Página | O que tem |
|---|---|
| Notícias | O painel, com busca, categorias e destaques |
| Semana | Principais casos, falhas novas em exploração, assuntos e técnicas dos últimos 7 dias, com texto pronto para copiar. A comparação recomeça quando a lista de fontes muda |
| CVEs | Prioridade, nota, exploração, EPSS e notícias de cada falha citada recentemente |
| Triagem | Cinco tipos de alerta com verificações, sinais, quando escalar, busca SPL e anotação para copiar. Conteúdo em `site/triagem.json` |
| Detecção | 16 técnicas do MITRE ATT&CK em português, com sinais, logs e uma busca SPL. Conteúdo em `site/deteccoes.json` |
| Ferramentas | Extrai IPs, domínios, links, e-mails, hashes e CVEs de um texto e monta uma busca para o Splunk. Tudo roda no navegador |
| Sobre | Fontes, frequência, critério dos destaques, limites e privacidade |
| Sugestões | Monta a mensagem e abre o WhatsApp. O site não recebe nem guarda nada |

### Plantão Lab

A área de estudo fica em `site/estudo/`, com menu e cor próprios, separada da consulta do dia a dia.

| Página | O que tem |
|---|---|
| Treino | 12 alertas fictícios para investigar e decidir |
| Splunk | Trilha com nove passos, da contagem ao RBA. A maioria usa `makeresults`, sem precisar de dados indexados |
| O que é CTI | Níveis de inteligência, Pirâmide da Dor, TLP e uma rotina |
| Glossário | Siglas e termos, com busca. Textos em `site/estudo/glossario.json` |

Os exercícios ficam em `site/estudo/treino.json`. O progresso fica só no navegador. Todo o conteúdo é fictício ou genérico: nada de ambiente de trabalho entra aqui.

**Marcar uma busca como validada:** depois de testar no lab, acrescente `"validada": "AAAA-MM-DD"` ao item no JSON. A página troca "Exemplo" por "Validada em laboratório", com a data.

Os endereços antigos (`soc.html`, `cti.html`, `glossario.html`) levam para os novos.

## Recursos do painel

- **O que importa hoje:** até 5 casos das últimas 24 horas. Contam pontos a exploração confirmada, zero-day, ransomware, CVSS a partir de 9 e a quantidade de fontes. O motivo aparece em cada item. A regra está em `destacar`, no `coletor.py`.
- **Isso me afeta? e Meu ambiente:** a pessoa marca as tecnologias que usa, e o painel separa por urgência. O catálogo fica em `site/tecnologias.json` (`pistas` são expressões regulares, sem acento e em minúsculas) e as regras, em `site/ambiente.js`. Só o título conta. A lista fica só no navegador.
- **Meus termos:** cada pessoa cadastra o que acompanha. A lista fica só no navegador e não vai para o repositório. A busca aceita plural e pares em português e inglês (`PARES`, no `painel.js`).
- **Tema:** automático, claro ou escuro, no botão do topo. A escolha fica no navegador.
- **Filtros:** por período, por fonte e para esconder as lidas.
- **Salvar, copiar e marcar como lida:** em cada notícia. As salvas e as lidas ficam só no navegador, e a salva continua disponível depois que sai do painel. O resumo copiado traz título, fonte, CVEs com nota e link.
- **Como detectar:** liga a notícia às técnicas da página Detecção, pelas palavras do campo `pistas`. As buscas são exemplos e precisam ser validadas em laboratório.
- **Notícias repetidas:** o mesmo caso em fontes diferentes vira um item, com os outros links em "Também em". A regra está em `agrupar`.

## Categorias

Em exploração, ransomware, phishing e golpes, malware, APT e espionagem, vazamentos e ataques, vulnerabilidades, atualizações e outras notícias.

A classificação usa palavras-chave no título e, se ele não bastar, nas tags e no texto, e uma notícia pode entrar em até três categorias. Para ajustar, edite `REGRAS` no `coletor.py`.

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

## Próximos passos

- Resumir e traduzir com IA, o que exige uma chave de API guardada nos Secrets do GitHub.
- Enviar os itens para o Splunk do laboratório e montar um dashboard.

This product uses the NVD API but is not endorsed or certified by the NVD.
