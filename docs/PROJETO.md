# PROJETO: Bot analista de futebol no Telegram

> **Para quem lê isto (pessoa ou IA):** este documento tem o contexto completo do projeto, o estado atual,
> os problemas conhecidos e o código inteiro (no fim). Com isto consegues continuar o trabalho sem perguntar
> o que já foi decidido. Atualizado a 16/11/2026 (versão 7 final: 7 ligas, mercado + modelo, agendamento externo, mensagem compacta).

---

## 0. Resumo em 5 linhas
- Bot em Python que corre **todos os dias às 9h** (no GitHub Actions, de graça) e envia uma análise de jogos de futebol para o **Telegram** do dono.
- Usa os resultados da época atual e das anteriores com decaimento temporal (football-data.org) para estimar probabilidades com um modelo de **Poisson** (com forças separadas em casa e fora), compara com as **odds** (The Odds API) e destaca onde o modelo discorda do mercado.
- Tudo gratuito nesta fase de teste. Sem servidor próprio.
- Está **a funcionar** e já envia para um grupo de Telegram. A versão 6 acompanha **7 ligas europeias**, separa as forças de ataque/defesa em casa e fora, mantém o decaimento de 365 dias nas épocas anteriores, guarda histórico em CSV e mostra a probabilidade do mercado lado a lado.
- Objetivo de longo prazo: muitas ligas do mundo, odds da Betclic, mais mercados (cantos, cartões) e análise mais inteligente.

## 1. Quem é o utilizador e como comunicar
- Chama-se Martim, fala **português de Portugal**, usa Windows + Chrome + Telegram.
- Nível: **principiante**. Pede passos muito detalhados, numerados, "como se fosse muito limitado". Evita jargão.
- Quer tudo **gratuito** pelo menos no início. Quer que o bot seja "certeiro e incrível a analisar".
- Quer receber tudo **no Telegram** (não precisa de app com ecrã).
- Quer manter este documento para poder dá-lo a outra IA no futuro.

## 2. Objetivos
**Fase atual (feita):** 7 ligas (Liga Portugal, Premier League, La Liga, Serie A, Bundesliga, Ligue 1, Champions League), mercados 1X2 e mais/menos 2.5 golos, envio diário no Telegram, tudo grátis.

**Desejado no futuro:**
- "Quase todas as ligas de quase todos os países".
- Odds da **Betclic** especificamente.
- Mais mercados: **cantos**, cartões, etc.
- O bot "escolher a melhor opção" de forma cada vez mais fiável.
- (Opcional) responder a comandos no Telegram (`/hoje`, `/liga`).

## 3. Expectativas realistas (importante, já foi explicado ao utilizador)
- Nenhum bot prevê resultados com certeza. As casas de apostas têm odds muito afinadas e a maioria dos modelos amadores **perde dinheiro a longo prazo**.
- O bot só calcula *probabilidade do modelo x odd - 1*. Vantagens muito altas (acima de ~15%) são quase sempre **erro do modelo**, não oportunidade.
- Regra acordada: **testar 2 a 4 semanas sem apostar dinheiro real**, registando sugestões e resultados, e só depois decidir.
- Quando se pede "mais certeiro", a resposta honesta é: melhorar o modelo (forma recente, lesões, Elo/Dixon-Coles) e medir o desempenho com histórico, não prometer acertos.

## 4. Arquitetura e fluxo
```
GitHub Actions (cron 9h)
   └─> python bot.py
        1. Para cada uma das 7 ligas: football-data.org -> jogos terminados da época atual + até 2 épocas anteriores (se permitido)
        2. Calcula força de ataque/defesa por equipa separada em Casa e Fora (Poisson com decaimento de 365 dias e "shrinkage")
        3. The Odds API -> jogos futuros + odds (h2h e totals)
        4. Emparelha nomes de equipas (aproximado, com limpeza de siglas europeias) entre as duas APIs
        5. Probabilidades 1X2, +2.5 golos, ambas marcam
        6. Diferença = prob x odd - 1 (filtra 5%..30%, odds 1.40..6.00) e calcula prob. implícita do mercado
        7. (Opcional) resumo em texto com Gemini
        8. Histórico: resolve as sugestões pendentes com os resultados reais, regista as
           novas sugestões/previsões em historico/*.csv e calcula o desempenho
        9. Envia mensagem formatada (HTML) para o Telegram
   └─> (último passo do daily.yml) grava a pasta historico/ no repositório (git commit + push)
```

## 5. Serviços e contas usados (todos gratuitos)
| Serviço | Para quê | Limite grátis (confirmar no site, muda) |
|---|---|---|
| GitHub (repositório **privado** `analista-desporto` + Actions) | Guardar o código e correr todos os dias às 9h | Suficiente para este uso |
| Telegram + @BotFather | Criar o bot e receber as mensagens | Grátis |
| football-data.org | Resultados e calendário | ~10 pedidos/min; só algumas competições no plano grátis |
| the-odds-api.com | Odds das casas de apostas | ~500 créditos/mês; 7 ligas x 2 créditos/dia = ~420/mês |
| Google AI Studio (Gemini), opcional | Resumo em texto | Limites gratuitos |

O bot do Telegram chama-se **Analista Desporto** (username `Analista_Desporto_1_bot`).

### Secrets do GitHub (Settings > Secrets and variables > Actions)
`TELEGRAM_TOKEN`, `TELEGRAM_CHAT_ID`, `FOOTBALL_DATA_KEY`, `ODDS_API_KEY`, `GEMINI_API_KEY` (opcional).
**Nunca** pôr chaves no código nem em prints.

## 6. Ficheiros do repositório
| Ficheiro | Para quê | Onde fica |
|---|---|---|
| `bot.py` | Programa principal | Raiz do repositório |
| `requirements.txt` | Dependências (só `requests`) | Raiz |
| `daily.yml` | Agendamento diário | **`.github/workflows/daily.yml`** (obrigatório este caminho) |
| `LEIAME.md` | Passos rápidos de instalação | Raiz (opcional) |
| `PROJETO.md` | Este documento | Raiz (opcional) |
| `historico/sugestoes.csv` | Criado e atualizado pelo bot (uma linha por sugestão) | Pasta `historico/` (automático) |
| `historico/previsoes.csv` | Criado e atualizado pelo bot (uma linha por jogo analisado) | Pasta `historico/` (automático) |

**Atenção:** só pode existir **um** `daily.yml`, dentro de `.github/workflows/`. Já houve uma cópia solta na raiz que não fazia nada e causou confusão.

O código completo está no **Anexo A** deste documento.

## 7. Como o modelo funciona (detalhe - atualizado na v5/v6)
1. Para cada liga (`PPL`, `PL`, `PD`, `SA`, `BL1`, `FL1`, `CL`), lê todos os jogos **terminados** da época atual e tenta ir buscar até `PAST_SEASONS` (2) épocas anteriores (`?season=YYYY`). Se o plano gratuito da API bloquear épocas antigas (erro 400/403/404), regista um aviso no log e continua sem falhar apenas com a época corrente.
2. Atribui um **peso temporal** a cada jogo com base na idade em dias: $w = 0.5^{\text{dias} / 365}$. Um jogo de hoje vale 1.0, um jogo de há 1 ano vale 0.5, um de há 2 anos vale 0.25.
3. Calcula a média ponderada de golos da casa (`avg_h`) e do visitante (`avg_a`) da liga.
4. **Forças separadas Casa/Fora:** Para cada equipa, calcula quatro índices independentes: ataque em casa (`att_h`), defesa em casa (`def_h`), ataque fora (`att_a`) e defesa fora (`def_a`), usando **shrinkage** (`SHRINK=4`: soma 4 "jogos fictícios" de média por recinto para evitar extremos quando há poucos jogos).
5. Golos esperados: `casa = att_h[casa] * def_a[fora] * avg_h`; `visitante = att_a[fora] * def_h[casa] * avg_a`.
6. Distribuição de Poisson para cada equipa; soma a matriz de resultados 0-0 até 10-10 e obtém P(casa), P(empate), P(fora), P(+2.5), P(ambas marcam).
7. **Confiança**: alta (mín. 8 jogos ponderados por recinto para cada equipa), média (`MIN_GAMES=3`+), baixa (menos).
8. **Diferença (Edge)** = prob_modelo x odd - 1. Só destaca se estiver entre `MIN_EDGE` (5%) e `MAX_EDGE` (30%) e a odd entre 1.40 e 6.00. Calcula também a probabilidade implícita do mercado (`1 / odd`). Acima de `WARN_EDGE` (15%) a mensagem avisa para desconfiar.

## 8. Mensagem enviada (atualizada na v4/v5/v6)
Formato HTML do Telegram, partida em várias mensagens se passar ~3800 caracteres. Inclui: cabeçalho com dia da semana, jogos por liga com barras (▰▰▰▱▱) de 1X2, golos esperados, +2.5 e ambas marcam, confiança com cores (🟢🟡🔴), lista numerada **"Onde o modelo discorda do mercado"** (até 6) mostrando lado a lado a probabilidade do modelo vs probabilidade implícita do mercado, casa de apostas usada e aviso legal. Horas convertidas para **Europe/Lisbon**. Se não houver jogos nas próximas `HOURS_AHEAD` (48h), mostra os próximos 3 por liga (até 240h) com aviso (pausa de seleções, por exemplo).

## 8.1 Histórico e desempenho (introduzido na v3)
- **`historico/sugestoes.csv`**: uma linha por sugestão enviada (id do jogo, liga, equipas, sugestão, odd, probabilidade do modelo, vantagem, confiança, casa de apostas, estado `pendente`/`ganha`/`perdida`/`sem_resultado`, golos, lucro em unidades).
- **`historico/previsoes.csv`**: uma linha por jogo analisado (probabilidades pH/pD/pA/pO25/pBTTS, golos esperados, estado `pendente`/`resolvida`/`sem_resultado`, golos). Serve para medir a calibração do modelo, mesmo nos jogos sem sugestão.
- **Como resolve:** usa os jogos terminados que o bot já vai buscar à football-data (sem pedidos extra). Emparelha por nome de equipa (o da football-data) e data (±36h). Usa o resultado aos 90 minutos.
- **Regras:** uma sugestão só é guardada a primeira vez (id do jogo + seleção); a previsão vai sendo atualizada até ao jogo; apostas simuladas de 1 unidade (lucro = odd - 1 se ganha, -1 se perde); sem resultado ao fim de 7 dias passa a `sem_resultado` (provável falha no emparelhamento de nomes).
- **Na mensagem do Telegram:** bloco "Resultados das sugestões anteriores" (o que foi resolvido desde a última vez) e bloco "Desempenho do bot" (sugestões resolvidas, % de acertos, lucro e ROI, probabilidade média do modelo vs acertos reais, acerto do resultado mais provável e erro de Brier nas previsões 1X2). Aviso de amostra pequena até 100 sugestões resolvidas.
- **Persistência:** o `daily.yml` tem `permissions: contents: write` e um passo final "Guardar histórico" (git commit e push). Se o push falhar: Settings > Actions > General > Workflow permissions > Read and write permissions.
- **Segurança:** se o histórico der erro, o bot imprime o aviso no log e envia a mensagem na mesma; nunca apaga o ficheiro por causa de um erro.
- **Agendamento só no repositório principal:** o `daily.yml` só dispara o cron se o repositório for `mantovunas/analista-desporto`; numa cópia de teste só corre à mão (botão Run workflow). Se o repositório mudar de nome, atualizar essa condição.

## 8.2 Teste retroativo do modelo (14/11/2026)
**Dados:** football-data.co.uk (CSV com resultados e odds), Premier League (E0), La Liga (SP1) e Liga Portugal (P1), épocas 2023/24, 2024/25 e 2025/26 (9 ficheiros). Avaliados 2069 jogos das épocas 24/25 e 25/26; a 23/24 serve de informação prévia. Script: `backtest.py` (`python3 -I backtest.py <pasta com os CSV>`; o nome dos ficheiros tem de conter `-E0`, `-SP1` ou `-P1`).
**Método:** walk-forward. Para cada jogo, o modelo só usa jogos de datas **anteriores**. Compara variantes do modelo, o mercado (odds médias de manhã e Pinnacle ao fecho) e simula apostas de 1 unidade com as mesmas regras do bot (vantagem 5-30%, odds 1.40-6.00) contra as odds da Bet365.

**Erro de Brier 1X2 (mais baixo = melhor):**
| Previsão | Brier |
|---|---|
| Chutar 1/3 cada | 0.667 |
| Mercado, Pinnacle ao fecho | 0.562 |
| Mercado, média das casas | 0.572 |
| Melhor variante testada (épocas anteriores com decaimento de 365 dias, shrink 3) | 0.581 |
| Modelo antigo do bot (v3, só época corrente) | 0.598 |

**Conclusões:**
1. O modelo da v3 **ignorava as épocas anteriores** e era mau no início da época. Usar as épocas anteriores com peso decrescente (meia-vida ~1 ano, shrink 3) melhora o Brier em 0.016 (diferença estatisticamente significativa). **Implementado na versão 4.**
2. A correção de Dixon-Coles **não melhora de forma significativa** (rho -0.05 a -0.15).
3. Mesmo a melhor variante fica **atrás do mercado** (0.581 vs 0.572, diferença significativa). Misturar o modelo com o mercado **não melhora** o mercado sozinho.
4. Mais/menos 2.5 golos: modelo 0.244 vs mercado 0.240 (mercado melhor, significativo).
5. Calibração do modelo sem decaimento: era demasiado confiante nos favoritos (previsto 65% -> real 57% na faixa 60-70%) e pouco confiante nos azarões (previsto 16% -> real 18%).

**Simulação de apostas (2 épocas, 3 ligas, odds Bet365, 1 unidade por aposta):**
| Estratégia | Apostas | ROI (IC 95%) |
|---|---|---|
| Bot v3 (1X2 + golos) | 2036 | -8.0% (-13.9% a -2.5%) |
| Bot v3, só 1X2 | 1052 | -9.0% (-17.4% a +0.4%) |
| Bot v3, só mais/menos 2.5 | 984 | -6.9% (-13.5% a -0.2%) |
| Bot v3, após a jornada 8 | 1622 | -5.8% (-11.7% a +0.7%) |
| Bot v3 contra a **melhor** odd do mercado | 2315 | -4.8% (-10.0% a +0.7%) |
| Variante v4 vs Bet365 | 1817 | -3.6% (-9.8% a +2.4%) |
| Variante v4, após a jornada 8 | 1430 | -1.6% (-8.7% a +5.6%) |
| Apostar em tudo (sem critério), Bet365 | 9239 | -5.2% (-7.7% a -2.3%) |
- O bot v3 teria **perdido dinheiro** (ROI significativamente negativo).
- A variante da v4 fica perto de zero, mas **sem prova de lucro** (o intervalo inclui o 0).
- Vantagens calculadas grandes são **pior**, não melhor: o ROI da faixa 10-20% foi -11.7%. Vantagem alta quase sempre é erro do modelo.

## 8.3 Versão 7 (14/11/2026): junção da v6 com o que o backtest provou

A v6 (7 ligas, forças Casa/Fora, épocas anteriores via API) foi comparada com os resultados do backtest (secção 8.2 e testes extra) e unificada:
- **Mantido da v6:** as 7 ligas (PPL, PL, PD, SA, BL1, FL1, CL) e os aliases de nomes.
- **Removido: forças separadas Casa/Fora.** No backtest (2069 jogos) separar casa/fora piorou o erro; a versão normal (ataque/defesa únicos) é melhor. Também se usa SHRINK 3 (melhor no teste).
- **Épocas anteriores:** em vez da API football-data.org (que no plano grátis pode bloquear épocas antigas), usa CSV da football-data.co.uk (PL E0, PD SP1, PPL P1, SA I1, BL1 D1, FL1 F1), guardados em `dados/` (descarga automática; `dados.zip` cobre E0, SP1, P1). Meia-vida 365 dias, 2 épocas. A Champions não tem ficheiro.
- **Mercado:** probabilidade sem margem, média de todas as casas; previsão final = 20% modelo + 80% mercado (3+ casas). Nos testes o mercado sozinho foi melhor que o modelo.
- **Mensagem:** favoritos claros (>= 60%), "Odds acima do consenso" (edge 4-15%) com aviso de que historicamente não deu lucro, e Brier do bot vs modelo vs mercado.
- **Histórico:** colunas novas (prob_mercado, prob_final, mH.., fH.., nb); leitura tolerante de linhas antigas.
- **Por validar em produção:** nomes das equipas de SA/BL1/FL1 (testados só com listas de exemplo; equipas sem histórico aparecem no log), descarga automática dos CSV, consumo de créditos Odds API (7 ligas x 2 x 30 = ~420 de ~500: testes manuais gastam créditos).

## 8.4 Alterações de 15-16/11/2026 (estado atual)

- **Agendamento fiável:** o cron do GitHub atrasava horas ou não disparava. Agora há **duas camadas**: (1) o serviço grátis **cron-job.org** faz POST à API do GitHub (`/repos/mantovunas/analista-desporto/actions/workflows/daily.yml/dispatches`, corpo `{"ref":"main"}`, cabeçalhos Authorization Bearer (token fine-grained só deste repositório, Actions: Read and write), Accept, User-Agent) todos os dias às 9:00 Europe/Lisbon; (2) o `daily.yml` mantém 4 crons de reserva (9h17, 10h47, 12h17, 15h17 UTC). As execuções agendadas só enviam se `historico/ultimo_envio.txt` não tiver a data de hoje (Lisboa); as manuais/dispatch enviam sempre.
- **Champions e Liga das Nações: só mercado** (`MARKET_ONLY = {"UNL","CL"}`): sem modelo (equipas de ligas diferentes/seleções, poucos dados; a football-data.org grátis não tem seleções). Mostram só as probabilidades das casas; não geram sugestões nem entram no histórico. Chave Odds API: `soccer_uefa_nations_league`.
- **Betclic:** aparece nas odds da região `fr` (confirmado a 16/11). A mensagem indica se há Betclic em cada jogo.
- **Mensagem (16/11):** resumo no topo (favoritos claros, mais equilibrado, mais golos, nº de odds acima do consenso); cada jogo em 4 linhas; "Modelo vs Mercado", casas e Betclic numa caixa expansível (`<blockquote expandable>`); bandeiras por liga; assinatura. `telegram()` tenta sem "expandable" e depois em texto simples se o Telegram devolver 400. **Ainda por ver no Telegram real.**
- **Primeira mensagem v7 real (16/11):** 7 ligas e nomes emparelhados corretamente. Em pausa de seleções mostra os próximos jogos. Histórico a gravar (13 previsões por resolver).
- **Backtest 4 (17/11/2026, 2069 jogos, `backtest4.py`):** nenhuma destas ideias melhora o modelo: ajustar a probabilidade de empate (x0.9 piora; x1.05 a x1.2 dentro do ruído), forma recente (mistura com meia-vida de 60 ou 120 dias: dentro do ruído, ligeiramente pior com peso alto) e descanso entre jogos (todas as variantes pioram). Brier base 0.5813 contra mercado 0.5718. Conclusão: o modelo de Poisson com épocas anteriores e decaimento de 365 dias está perto do limite do que os dados de golos permitem; os ganhos reais teriam de vir de informação nova (lesões, notícias, escalações), não de mais afinação.
- **Barra de probabilidades (17/11):** substituída por uma barra de 10 quadrados em 3 cores (🟩 casa, 🟨 empate, 🟦 fora), porque a barra anterior só repetia a probabilidade mais alta.
- **Novidades de 17/11:** (1) bloco **"Palpites mais prováveis"** (até 5; um por jogo; probabilidade final >= 60% em 1X2 ou mais/menos 2.5, com a odd da Betclic ou a melhor disponível; aviso de que mais provável não é bom negócio); (2) **"Jogo do dia"** no resumo (maior favorito); (3) **sequência de favoritos claros certos** (atual e melhor) no bloco de desempenho; (4) **resumo semanal** às segundas-feiras (jogos avaliados, acerto, favoritos claros, Brier bot/modelo/mercado, ROI das sugestões da semana), só se houver jogos resolvidos nos últimos 7 dias; (5) cada jogo guarda `odds` (selecção -> (odd, casa)).
- **Novidades de 20/11:** (1) **Resultados da noite:** `MODO=resultados` (input `modo` do `workflow_dispatch`; o cron-job.org faz um 2.º POST às 23:30 Lisboa com corpo `{"ref":"main","inputs":{"modo":"resultados"}}`). Só usa a football-data.org (sem créditos Odds API), resolve os jogos terminados, grava o histórico e envia "Resultados de hoje" (✅/❌ por jogo, favoritos claros, sugestões resolvidas); não envia nada se não houver jogos novos terminados. (2) **Mais ligas:** Championship (`ELC`, odds `soccer_efl_champ`, CSV `E1`) e Eredivisie (`DED`, `soccer_netherlands_eredivisie`, `N1`); `H2H_ONLY = {CL, UNL, ELC, DED}` pede só o mercado 1X2 (1 crédito). Documentação da Odds API: pedidos sem jogos não gastam créditos; `/v4/sports` é gratuito. Custo máximo: 6 ligas x 2 + 4 x 1 = 16/dia (~480/mês), na prática menos. (3) **Movimento das odds (só registo):** colunas `m0H, m0D, m0A` em `previsoes.csv` guardam a primeira leitura do mercado de cada jogo; nada é mostrado, serve para testar mais tarde se o movimento antecipa o resultado. (4) Mais/menos 2.5 só gera sugestão com 2+ casas. (5) Gemini tenta 2 vezes (falhou por timeout a 19/11).
- **Corrida da época (20/11):** simulador Monte Carlo (`simulate_league`, 4000 épocas) para PL, PD, SA, BL1, FL1 e PPL. Usa os resultados da época (tabela atual) e os jogos por jogar (football-data.org `status=SCHEDULED,TIMED`, 1 pedido por liga), com o mesmo modelo de Poisson (forças com épocas anteriores), amostrando o resultado exato de cada jogo; desempate por pontos, diferença de golos, golos marcados e sorte. Mostra por liga: campeão, "em luta pelo top N" (10%-90%) e risco de descer (>=10%), com setas de variação desde a semana anterior (>= 2 pontos percentuais). Corre às segundas-feiras na análise diária (2.ª mensagem) e manualmente com `MODO=simulacao` (workflow_dispatch, campo `modo`). Grava `historico/simulacao.csv`. `SIM_LEAGUES = {código: (lugares Champions, lugares de descida)}` são valores a confirmar com as regras da época. Validação (14 e 20/11, dados reais da PL 2025/26 cortados a meio): com 230 jogos por jogar, Arsenal (campeão real) 67% e Wolves/Burnley/West Ham (desceram) entre os mais prováveis de descer; com 150 por jogar, 75% e 100%/98%/83%. Não considera lesões, transferências nem jogos adiados.
- **Backtest 5 (21/11/2026, `backtest5.py`):** modelo **Elo** (K 12-30, vantagem de casa 50-80, logística ordenada para o empate, multiplicador por diferença de golos, regressão à média entre épocas) é **pior** que o Poisson (Brier 0.5899 contra 0.5813, diferença significativa) e misturá-lo com o Poisson não ajuda (w 0.2 igual; w >= 0.5 pior); misturar com o mercado também só piora. Validação cruzada por época confirma. **Conclusão: a precisão com dados de golos está perto do limite; os ganhos têm de vir de informação nova (lesões, escalações).**
- **Extras nos detalhes de cada jogo (21/11):** 🎯 três resultados exatos mais prováveis (Poisson), 🔬 "porquê" (ataque/defesa de cada equipa face à média da liga) e 🚑 **baixas** (lesionados/suspensos) quando existe a chave opcional `APIFOOTBALL_KEY` (secret do GitHub; api-football.com plano grátis, 100 pedidos/dia; 1 pedido por liga e dia de jogos mostrados; endpoint `/injuries?league=&season=&date=`). A API de lesões **não foi testada com a chave real** (formato de resposta escrito a partir da documentação; falha em silêncio). As baixas são só informação: o modelo não as usa. IDs: PL 39, ELC 40, PD 140, SA 135, BL1 78, FL1 61, PPL 94, DED 88, CL 2.
- **Ideias futuras:** cartões em imagem (só depois de o histórico provar que o bot é fiável), resultados das seleções via Odds API /scores (custa créditos), modelo experimental de seleções com o dataset martj42/international_results (por validar), notícias/lesões com IA, descarregar os CSV novos de épocas anteriores só quando mudar de época.
- **Créditos Odds API:** 8 competições x 2 créditos x 30 dias = ~480 de ~500/mês. Evitar execuções manuais sem necessidade; se faltar, tirar `UNL` (e, se preciso, `CL`) de `LEAGUES`.

## 9. Configuração (constantes no topo do `bot.py`)
`LEAGUES` (7 competições: `PPL`, `PL`, `PD`, `SA`, `BL1`, `FL1`, `CL`), `BOOKMAKER` (`betclic_fr`), `ODDS_REGIONS` (`fr`), `HOURS_AHEAD` (48), `FALLBACK_HOURS` (240), `FALLBACK_PER_LEAGUE` (3), `MIN_EDGE` (0.05), `MAX_EDGE` (0.30), `WARN_EDGE` (0.15), `MIN_ODD` (1.40), `MAX_ODD` (6.00), `MIN_GAMES` (3), `SHRINK` (4), `HALF_LIFE_DAYS` (365.0), `PAST_SEASONS` (2).
Horário: `cron: "17 9 * * *"` no `daily.yml` está em **UTC** (9h17: o GitHub atrasa/salta mais as horas redondas). Em Lisboa: no inverno = 9h17; no verão (a partir do fim de março) tem de ser `17 8 * * *`.
Constantes do histórico: `HIST_DIR`, `STALE_DAYS` (7), `MATCH_WINDOW_H` (36), `MIN_SAMPLE` (100).

## 10. Estado atual e histórico (14/11/2026)
- Repositório privado criado, ficheiros carregados, secrets configurados.
- Versão 2 correu bem à mão em 13/11.
- **13/11:** a execução agendada das 9h **não disparou** (o GitHub saltou-a). O cron passou para 9h17.
- **14/11:**
  - Versão 3 (com histórico) escrita e evoluída para a **versão 4** após o `backtest.py` (decaimento temporal de 365 dias nas épocas anteriores, probabilidade implícita do mercado visível e renomeação do bloco de oportunidades para "Onde o modelo discorda do mercado").
  - **Versão 5** (forças de ataque e defesa separadas para Casa e Fora, com `SHRINK=4`) testada na cópia de teste e **colocada em produção** no repositório principal (`mantovunas/analista-desporto`).
  - **Versão 6 preparada** (expansão para **7 ligas europeias**: adicionadas Serie A, Bundesliga e Ligue 1, com limpeza de siglas europeias no emparelhamento de nomes), pronta a validar na cópia de teste (`analista-desporto-teste`).
- Ainda por confirmar: se o agendamento das 9h17 dispara sozinho em produção e se o consumo de créditos da Odds API com 7 ligas se mantém dentro do limite gratuito mensal (~420/500).

## 11. Problemas e pontos em aberto
1. **Betclic não aparece.** Na execução real a casa usada foi **Winamax (FR)**: o bot usa a primeira casa disponível quando `betclic_fr` não existe. Confirmar na documentação da The Odds API se a Betclic está disponível (e em que região). Se não estiver, aceitar outra casa ou procurar outra fonte de odds.
2. **Gemini falhava** com `KeyError: 'candidates'`. Causa confirmada a 14/11 pelo log: erro 404 da Google, o modelo `gemini-2.0-flash` já não existe. O código passou a usar `gemini-3.8-flash` (**por confirmar** numa execução real). O bot ignora a falha e envia sem resumo.
3. **Token do bot exposto num print** numa conversa. O utilizador foi aconselhado a fazer `/revoke` no @BotFather e atualizar o secret `TELEGRAM_TOKEN`. **Confirmar se já foi feito.**
4. **Emparelhamento de nomes** de equipas entre APIs é aproximado e pode falhar (melhorado na v6 com siglas europeias).
5. **Cantos/cartões**: não incluídos (as APIs gratuitas não dão odds nem dados fiáveis).
6. **Limite de créditos** de odds: com 7 ligas x 2 créditos x 30 dias = ~420/mês de ~500. **Não adicionar mais ligas** sem vigiar os créditos restantes ou mudar de plano.
7. O modelo ignora: lesões, notícias, descanso, importância do jogo, qualidade dos adversários.
8. **Histórico (v3..v6)**: guarda sugestões e previsões e mostra o desempenho, mas só dá conclusões fiáveis com 100+ sugestões resolvidas (várias semanas).
9. O bot só **envia** (push); não responde a comandos.

## 12. Roadmap (ordem sugerida)
Prioridades escolhidas pelo utilizador: **(1) histórico** (em produção desde a v4), **(3) melhorar o modelo** (decaimento na v4; forças Casa/Fora na v5) e **(6) IA com notícias/contexto**. A IA só vale a pena depois de o histórico provar que ajuda.
1. Validar a **v6** (7 ligas) na cópia de teste (`analista-desporto-teste`) e, estando verde, passar para o repositório principal.
2. Confirmar que o cron das 9h17 dispara sozinho no repositório principal e vigiar o consumo de créditos da Odds API.
3. Rodar o token do Telegram (`/revoke` no @BotFather); resolver o Gemini ou desligá-lo.
4. Acumular dados reais no histórico (100+ sugestões resolvidas).
5. Explorar melhorias adicionais no modelo (ratings Elo) e validar sempre com o `backtest.py`.
6. Lesões e notícias (fonte a escolher) e IA para contextualizar.
7. Cantos e cartões (provavelmente dados pagos).
8. Comandos no Telegram (exige servidor sempre ligado ou serviço gratuito com limitações).

## 13. Pedido-modelo para outra IA
"Lê o PROJETO.md (contexto, estado e código). Sou iniciante e falo português de Portugal. Quero [melhoria]. Mantém tudo gratuito [ou: posso gastar até X€/mês]. Dá-me os passos numerados e o código completo dos ficheiros que mudarem, e diz-me em que ficheiro/pasta cada um vai. Não prometas resultados garantidos."

## 14. Segurança e responsabilidade
- Chaves só em *Secrets*; repositório privado; revogar tokens que apareçam em prints.
- O bot dá estimativas estatísticas, **não conselhos financeiros**. Apostar envolve risco de perda; só apostar dinheiro que se pode perder e, se houver sinais de problema, procurar ajuda (em Portugal, SICAD: 1414).

---

# ANEXOS: CÓDIGO ATUAL (versão 7 final)

## Anexo A: `bot.py`

```python
"""Analista diário de futebol -> Telegram (versão 7).

Fluxo:
 1. Resultados da época atual (football-data.org) + épocas anteriores (ficheiros CSV da
    football-data.co.uk, descarregados uma vez e guardados em "dados/").
 2. Modelo de Poisson com peso decrescente no tempo (meia-vida de 1 ano).
 3. Odds de várias casas (The Odds API) -> probabilidades do "mercado" (consenso).
 4. Previsão final = mistura de mercado (maior parte) e modelo. Testes retroativos mostraram
    que o mercado sozinho é o melhor previsor e que o modelo não o bate.
 5. Mostra favoritos claros, os jogos, e onde as odds pagam acima do consenso.
 6. Histórico (CSV em "historico/") para medir o desempenho real ao longo do tempo.
"""
import os
import re
import sys
import csv
import math
import time
import html
import difflib
import unicodedata
import datetime as dt
from zoneinfo import ZoneInfo
import requests

FD_KEY = os.environ["FOOTBALL_DATA_KEY"]
ODDS_KEY = os.environ["ODDS_API_KEY"]
TG_TOKEN = os.environ["TELEGRAM_TOKEN"]
TG_CHAT = os.environ["TELEGRAM_CHAT_ID"]
GEMINI_KEY = os.getenv("GEMINI_API_KEY", "")
AF_KEY = os.getenv("APIFOOTBALL_KEY", "")  # opcional: lesões (api-football.com, plano grátis)
GEMINI_MODEL = os.getenv("GEMINI_MODEL", "gemini-3.8-flash")
BOOKMAKER = os.getenv("BOOKMAKER", "betclic_fr")
ODDS_REGIONS = os.getenv("ODDS_REGIONS", "fr")

# código football-data.org: (nome, chave The Odds API)
LEAGUES = {
    "PPL": ("Liga Portugal", "soccer_portugal_primeira_liga"),
    "PL": ("Premier League", "soccer_epl"),
    "PD": ("La Liga", "soccer_spain_la_liga"),
    "ELC": ("Championship", "soccer_efl_champ"),
    "DED": ("Eredivisie", "soccer_netherlands_eredivisie"),
    "SA": ("Serie A", "soccer_italy_serie_a"),
    "BL1": ("Bundesliga", "soccer_germany_bundesliga"),
    "FL1": ("Ligue 1", "soccer_france_ligue_one"),
    "CL": ("Champions League", "soccer_uefa_champs_league"),
    "UNL": ("Liga das Nações", "soccer_uefa_nations_league"),
}
# Competições sem histórico gratuito (seleções): só mostra o consenso do mercado, sem modelo.
# Pedir só o resultado (1 crédito em vez de 2) nas competições menores; pedidos sem jogos não gastam créditos.
H2H_ONLY = {"CL", "UNL", "ELC", "DED"}
MARKET_ONLY = {"UNL", "CL"}  # CL: equipas de ligas diferentes e poucos jogos, o modelo não é fiável
# código na football-data.co.uk (épocas anteriores). A Champions não tem.
CO_UK = {"PPL": "P1", "PL": "E0", "PD": "SP1", "SA": "I1", "BL1": "D1", "FL1": "F1", "ELC": "E1", "DED": "N1"}

HOURS_AHEAD = 48       # jogos nas próximas X horas
FALLBACK_HOURS = 240   # se não houver jogos perto, mostra os próximos (10 dias)
FALLBACK_PER_LEAGUE = 3
MIN_GAMES = 4          # jogos (ponderados) mínimos por equipa para confiar
SHRINK = 3             # "jogos fictícios" na média, evita extremos
MAX_GOALS = 10

HALF_LIFE_DAYS = 365   # um jogo de há 1 ano conta metade (melhor valor no teste retroativo)
PRIOR_SEASONS = 2      # épocas anteriores a usar
DATA_DIR = "dados"

# previsão final = peso_modelo * modelo + (1 - peso_modelo) * mercado
def model_weight(n_books):
    if n_books >= 3: return 0.20
    if n_books == 2: return 0.35
    if n_books == 1: return 0.50
    return 1.00

# "odds acima do consenso": vantagem = prob_final * odd - 1
MIN_EDGE = 0.04
MAX_EDGE = 0.15        # acima disto desconfia-se (erro do modelo ou odd errada)
WARN_EDGE = 0.10
MIN_ODD, MAX_ODD = 1.40, 6.00
MIN_ODD_TIP = 1.15     # palpites mais prováveis: odds abaixo disto não pagam quase nada
CLEAR_FAV = 0.60       # "favorito claro" (nos testes acertou ~72-75% das vezes)

# histórico
HIST_DIR = "historico"
PICKS_FILE = f"{HIST_DIR}/sugestoes.csv"
PREDS_FILE = f"{HIST_DIR}/previsoes.csv"
STALE_DAYS = 7
MATCH_WINDOW_H = 36
MIN_SAMPLE = 100
PICK_FIELDS = [
    "id", "enviado_em", "liga", "casa", "fora", "fd_casa", "fd_fora", "inicio_utc",
    "sugestao", "selecao", "odd", "prob_modelo", "prob_mercado", "prob_final", "vantagem",
    "confianca", "casa_apostas", "estado", "golos_casa", "golos_fora", "lucro",
]
PRED_FIELDS = [
    "id", "enviado_em", "liga", "casa", "fora", "fd_casa", "fd_fora", "inicio_utc",
    "pH", "pD", "pA", "pO25", "pBTTS", "mH", "mD", "mA", "fH", "fD", "fA", "nb",
    "xg_casa", "xg_fora", "confianca", "estado", "golos_casa", "golos_fora", "m0H", "m0D", "m0A",
]

LISBON = ZoneInfo("Europe/Lisbon")
DIAS = ["Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado", "Domingo"]
DIAS_C = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"]
NUMS = ["1️⃣", "2️⃣", "3️⃣", "4️⃣", "5️⃣", "6️⃣"]


def parse_iso(s):
    return dt.datetime.fromisoformat(s.replace("Z", "+00:00"))


def fnum(x):
    try:
        return float(x)
    except (TypeError, ValueError):
        return None


# ---------- nomes de equipas ----------
# Chaves já normalizadas (ver norm). Só o que a comparação aproximada não resolve sozinha.
ALIASES = {
    "man city": "manchester city", "man united": "manchester united", "man utd": "manchester united",
    "nottm forest": "nottingham forest", "wolves": "wolverhampton wanderers",
    "brighton hove albion": "brighton", "brighton and hove albion": "brighton",
    "espanol": "espanyol",
    "ath bilbao": "athletic", "athletic bilbao": "athletic",
    "ath madrid": "atletico madrid",
    "sp lisbon": "sporting", "sporting lisbon": "sporting", "sporting portugal": "sporting",
    "sp braga": "braga", "sporting braga": "braga",
    "guimaraes": "vitoria", "vitoria guimaraes": "vitoria",
    "bayern munich": "bayern", "bayern munchen": "bayern",
    "ein frankfurt": "eintracht frankfurt", "mgladbach": "borussia monchengladbach",
    "paris sg": "paris saint germain", "st etienne": "saint etienne", "rennes": "stade rennais 1901",
    "inter": "inter", "internazionale milano": "inter",
}


def norm(s):
    s = unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode("ascii").lower()
    s = re.sub(r"[^a-z0-9 ]", " ", s.replace("'", ""))
    s = re.sub(r"\b(fc|cf|sc|cd|afc|sad|club|clube|de|futebol|ac|ud|rc|rcd|ca|sl|gd|cp|and)\b", " ", s)
    return re.sub(r"\s+", " ", s).strip()


def canon(name):
    k = norm(name)
    return ALIASES.get(k, k)


def match_team(name, candidates, min_score=0.6):
    nn = canon(name)
    best, score = None, 0.0
    for c in candidates:
        cn = canon(c)
        if nn and nn == cn:
            return c
        r = difflib.SequenceMatcher(None, nn, cn).ratio()
        if min(len(nn), len(cn)) >= 4 and (nn in cn or cn in nn):
            r = max(r, 0.85)
        if r > score:
            best, score = c, r
    return best if score >= min_score else None


# ---------- dados ----------
def fd_matches(code, status="FINISHED"):
    r = requests.get(
        f"https://api.football-data.org/v4/competitions/{code}/matches",
        headers={"X-Auth-Token": FD_KEY},
        params={"status": status},
        timeout=30,
    )
    r.raise_for_status()
    time.sleep(7)  # limite grátis: 10 pedidos/min
    return r.json().get("matches", [])


def score90(m):
    """Golos aos 90 minutos (regularTime se houve prolongamento, senão fullTime)."""
    s = m.get("score", {})
    for key in ("regularTime", "fullTime"):
        v = s.get(key) or {}
        if v.get("home") is not None and v.get("away") is not None:
            return v["home"], v["away"]
    return None


def org_hist(matches):
    out = []
    for m in matches:
        sc = score90(m)
        if sc is None:
            continue
        out.append({"date": parse_iso(m["utcDate"]).date(), "home": m["homeTeam"]["name"],
                    "away": m["awayTeam"]["name"], "hg": sc[0], "ag": sc[1]})
    return out


def season_start(d):
    return d.year if d.month >= 7 else d.year - 1


def co_url(code, year):
    return f"https://www.football-data.co.uk/mmz4281/{year % 100:02d}{(year + 1) % 100:02d}/{code}.csv"


def fetch_season_csv(code, year):
    """Devolve o caminho do CSV da época (descarrega e guarda em dados/ se ainda não existir)."""
    path = f"{DATA_DIR}/{code}_{year}.csv"
    if os.path.exists(path):
        return path
    try:
        r = requests.get(co_url(code, year), timeout=30,
                         headers={"User-Agent": "Mozilla/5.0 (analista-futebol)"})
        head = r.content[:1500]
        if r.status_code == 200 and b"HomeTeam" in head and b"FTHG" in head:
            os.makedirs(DATA_DIR, exist_ok=True)
            with open(path, "wb") as f:
                f.write(r.content)
            print(f"Descarregado: {path}", file=sys.stderr)
            return path
        print(f"Não consegui descarregar {path} (HTTP {r.status_code})", file=sys.stderr)
    except Exception as e:  # noqa: BLE001
        print(f"Não consegui descarregar {path}: {e}", file=sys.stderr)
    return None


def parse_co_date(s):
    for fmt in ("%d/%m/%Y", "%d/%m/%y"):
        try:
            return dt.datetime.strptime(s.strip(), fmt).date()
        except ValueError:
            pass
    return None


def load_prior(code, today):
    """Jogos das épocas anteriores (nomes da football-data.co.uk)."""
    out = []
    cur = season_start(today)
    for year in range(cur - 1, cur - 1 - PRIOR_SEASONS, -1):
        path = fetch_season_csv(code, year)
        if not path:
            continue
        with open(path, newline="", encoding="utf-8-sig", errors="replace") as f:
            for r in csv.DictReader(f):
                d = parse_co_date(r.get("Date", ""))
                try:
                    hg, ag = int(r["FTHG"]), int(r["FTAG"])
                except (KeyError, ValueError, TypeError):
                    continue
                if d is None:
                    continue
                out.append({"date": d, "home": r["HomeTeam"].strip(), "away": r["AwayTeam"].strip(),
                            "hg": hg, "ag": ag})
    return out


def map_prior(prior, org_names):
    """Traduz os nomes das equipas dos CSV para os nomes da football-data.org."""
    cache = {}

    def mp(n):
        if n not in cache:
            cache[n] = match_team(n, org_names, min_score=0.72) or n
        return cache[n]

    mapped = [{**m, "home": mp(m["home"]), "away": mp(m["away"])} for m in prior]
    seen = {m["home"] for m in mapped} | {m["away"] for m in mapped}
    return mapped, sorted(t for t in org_names if t not in seen)


def build_strengths(hist, today):
    gf, ga, n = {}, {}, {}
    th = ta = ws = 0.0
    cnt = 0
    for m in hist:
        w = 0.5 ** (max(0, (today - m["date"]).days) / HALF_LIFE_DAYS)
        h, a = m["home"], m["away"]
        for t in (h, a):
            gf.setdefault(t, 0.0); ga.setdefault(t, 0.0); n.setdefault(t, 0.0)
        gf[h] += w * m["hg"]; ga[h] += w * m["ag"]; n[h] += w
        gf[a] += w * m["ag"]; ga[a] += w * m["hg"]; n[a] += w
        th += w * m["hg"]; ta += w * m["ag"]; ws += w; cnt += 1
    if cnt < 10 or ws <= 0:
        return None
    avg_h, avg_a = th / ws, ta / ws
    avg_team = (avg_h + avg_a) / 2
    att = {t: ((gf[t] + SHRINK * avg_team) / (n[t] + SHRINK)) / avg_team for t in n}
    dfn = {t: ((ga[t] + SHRINK * avg_team) / (n[t] + SHRINK)) / avg_team for t in n}
    return {"att": att, "def": dfn, "n": n, "avg_h": avg_h, "avg_a": avg_a}


def odds_events(sport, markets="h2h,totals"):
    r = requests.get(
        f"https://api.the-odds-api.com/v4/sports/{sport}/odds",
        params={
            "apiKey": ODDS_KEY, "regions": ODDS_REGIONS,
            "markets": markets, "oddsFormat": "decimal",
        },
        timeout=30,
    )
    if r.status_code != 200:
        print("Odds erro", sport, r.status_code, r.text[:200], file=sys.stderr)
        return []
    return r.json()


# ---------- modelo ----------
def pois(k, lam):
    return math.exp(-lam) * lam ** k / math.factorial(k)


def predict(st, home, away):
    lh = st["att"][home] * st["def"][away] * st["avg_h"]
    la = st["att"][away] * st["def"][home] * st["avg_a"]
    p = {"H": 0, "D": 0, "A": 0, "O25": 0, "BTTS": 0}
    for i in range(MAX_GOALS + 1):
        for j in range(MAX_GOALS + 1):
            pr = pois(i, lh) * pois(j, la)
            if i > j: p["H"] += pr
            elif i == j: p["D"] += pr
            else: p["A"] += pr
            if i + j > 2: p["O25"] += pr
            if i > 0 and j > 0: p["BTTS"] += pr
    tot = p["H"] + p["D"] + p["A"]
    for k in ("H", "D", "A", "O25", "BTTS"):
        p[k] /= tot
    p["lh"], p["la"] = lh, la
    return p


# ---------- mercado ----------
def devig(odds):
    q = [1 / o for o in odds]
    s = sum(q)
    return tuple(x / s for x in q)


def consensus(ev):
    """Média, entre casas, das probabilidades sem a margem (1X2 e +2.5 golos)."""
    h2h, tot = [], []
    for b in ev.get("bookmakers", []):
        for mk in b["markets"]:
            if mk["key"] == "h2h":
                d = {o["name"]: o["price"] for o in mk["outcomes"]}
                ph, pa, pd_ = d.get(ev["home_team"]), d.get(ev["away_team"]), d.get("Draw")
                if ph and pa and pd_:
                    h2h.append(devig((ph, pd_, pa)))
            elif mk["key"] == "totals":
                ov = un = None
                for o in mk["outcomes"]:
                    if o.get("point") == 2.5:
                        if o["name"] == "Over": ov = o["price"]
                        elif o["name"] == "Under": un = o["price"]
                if ov and un:
                    tot.append(devig((ov, un))[0])
    res = {"h2h": None, "o25": None, "n": len(h2h), "nt": len(tot)}
    if h2h:
        res["h2h"] = tuple(sum(x[i] for x in h2h) / len(h2h) for i in range(3))  # H, D, A
    if tot:
        res["o25"] = sum(tot) / len(tot)
    return res


def pick_odds(ev):
    """Melhor odd por seleção, dando prioridade à casa preferida (Betclic) quando existe."""
    pref, best = {}, {}

    def upd(sel, price, b):
        if sel not in best or price > best[sel][0]:
            best[sel] = (price, b["title"])
        if b["key"] == BOOKMAKER:
            pref[sel] = (price, b["title"])

    for b in ev.get("bookmakers", []):
        for mk in b["markets"]:
            if mk["key"] == "h2h":
                for o in mk["outcomes"]:
                    sel = "H" if o["name"] == ev["home_team"] else "A" if o["name"] == ev["away_team"] else "D"
                    upd(sel, o["price"], b)
            elif mk["key"] == "totals":
                for o in mk["outcomes"]:
                    if o.get("point") == 2.5:
                        upd("O" if o["name"] == "Over" else "U", o["price"], b)
    return {sel: pref.get(sel) or best[sel] for sel in best}


def analyse_market_only(ev):
    mk = consensus(ev)
    if not mk["h2h"]:
        return None
    return {
        "id": ev.get("id") or f"{ev['home_team']}|{ev['away_team']}|{ev['commence_time']}",
        "home": ev["home_team"], "away": ev["away_team"], "time": ev["commence_time"],
        "fd_home": ev["home_team"], "fd_away": ev["away_team"],
        "p": None, "model": None, "market": mk["h2h"], "final": mk["h2h"],
        "final_o": mk["o25"], "nb": mk["n"], "conf": "baixa", "picks": [], "market_only": True,
        "books": sorted({b["title"] for b in ev.get("bookmakers", [])}),
        "has_pref": any(b["key"] == BOOKMAKER for b in ev.get("bookmakers", [])),
        "odds": pick_odds(ev),
    }


def analyse_event(ev, st):
    home = match_team(ev["home_team"], st["att"].keys())
    away = match_team(ev["away_team"], st["att"].keys())
    if not home or not away or not ev.get("bookmakers"):
        return None
    p = predict(st, home, away)
    model = (p["H"], p["D"], p["A"])
    mk = consensus(ev)
    w = model_weight(mk["n"])
    if mk["h2h"]:
        final = tuple(w * a + (1 - w) * b for a, b in zip(model, mk["h2h"]))
    else:
        final = model
    wt = model_weight(mk["nt"])
    final_o = wt * p["O25"] + (1 - wt) * mk["o25"] if mk["o25"] is not None else p["O25"]
    nmin = min(st["n"][home], st["n"][away])
    conf = "alta" if nmin >= 10 else ("média" if nmin >= MIN_GAMES else "baixa")

    labels = {"H": f"Vitória {ev['home_team']}", "D": "Empate", "A": f"Vitória {ev['away_team']}",
              "O": "Mais de 2.5 golos", "U": "Menos de 2.5 golos"}
    prob = {"H": (final[0], model[0], mk["h2h"][0] if mk["h2h"] else None),
            "D": (final[1], model[1], mk["h2h"][1] if mk["h2h"] else None),
            "A": (final[2], model[2], mk["h2h"][2] if mk["h2h"] else None),
            "O": (final_o, p["O25"], mk["o25"]),
            "U": (1 - final_o, 1 - p["O25"], 1 - mk["o25"] if mk["o25"] is not None else None)}
    picks = []
    for sel, (odd, book) in pick_odds(ev).items():
        if sel in ("O", "U") and mk["nt"] < 2:
            continue  # mais/menos 2.5 só com 2+ casas: com uma só, o "consenso" é essa casa
        pf, pm, pk = prob[sel]
        edge = pf * odd - 1
        if MIN_EDGE <= edge <= MAX_EDGE and MIN_ODD <= odd <= MAX_ODD:
            picks.append({"label": labels[sel], "sel": sel, "odd": odd, "book": book,
                          "prob": pf, "p_model": pm, "p_market": pk, "edge": edge})
    return {
        "id": ev.get("id") or f"{ev['home_team']}|{ev['away_team']}|{ev['commence_time']}",
        "home": ev["home_team"], "away": ev["away_team"], "time": ev["commence_time"],
        "fd_home": home, "fd_away": away,
        "p": p, "model": model, "market": mk["h2h"], "final": final, "final_o": final_o,
        "why": {"att_h": st["att"][home], "def_h": st["def"][home], "att_a": st["att"][away], "def_a": st["def"][away]},
        "nb": mk["n"], "conf": conf, "picks": picks,
        "books": sorted({b["title"] for b in ev.get("bookmakers", [])}),
        "has_pref": any(b["key"] == BOOKMAKER for b in ev.get("bookmakers", [])),
        "odds": pick_odds(ev),
    }


# ---------- histórico ----------
def read_csv(path):
    if not os.path.exists(path):
        return []
    with open(path, newline="", encoding="utf-8") as f:
        return list(csv.DictReader(f))


def write_csv(path, fields, rows):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=fields, restval="", extrasaction="ignore")
        w.writeheader()
        w.writerows(rows)


def add_index(idx, matches):
    for m in matches:
        sc = score90(m)
        if sc is None:
            continue
        key = (m["homeTeam"]["name"], m["awayTeam"]["name"])
        idx.setdefault(key, []).append((parse_iso(m["utcDate"]), sc[0], sc[1]))


def find_result(idx, home, away, kickoff):
    for t, gh, ga in idx.get((home, away), []):
        if abs((t - kickoff).total_seconds()) <= MATCH_WINDOW_H * 3600:
            return gh, ga
    return None


def outcome(sel, gh, ga):
    if sel == "H": return gh > ga
    if sel == "D": return gh == ga
    if sel == "A": return gh < ga
    if sel == "O": return gh + ga > 2
    if sel == "U": return gh + ga < 3
    return False


def settle(picks, preds, idx, now):
    newly = []
    for r in picks:
        if r["estado"] != "pendente":
            continue
        ko = parse_iso(r["inicio_utc"])
        if ko > now:
            continue
        res = find_result(idx, r["fd_casa"], r["fd_fora"], ko)
        if res:
            gh, ga = res
            won = outcome(r["selecao"], gh, ga)
            r["golos_casa"], r["golos_fora"] = gh, ga
            r["estado"] = "ganha" if won else "perdida"
            r["lucro"] = f"{(float(r['odd']) - 1) if won else -1:.2f}"
            newly.append(r)
        elif (now - ko).days >= STALE_DAYS:
            r["estado"] = "sem_resultado"
    for r in preds:
        if r["estado"] != "pendente":
            continue
        ko = parse_iso(r["inicio_utc"])
        if ko > now:
            continue
        res = find_result(idx, r["fd_casa"], r["fd_fora"], ko)
        if res:
            r["golos_casa"], r["golos_fora"] = res
            r["estado"] = "resolvida"
        elif (now - ko).days >= STALE_DAYS:
            r["estado"] = "sem_resultado"
    return newly


def log_new(picks, preds, all_results, shown, now):
    stamp = now.strftime("%Y-%m-%dT%H:%M:%SZ")
    by_id = {r["id"]: r for r in preds}
    for league, games in all_results.items():
        for g in games:
            if g.get("market_only"):
                continue  # sem modelo e sem resultados gratuitos para avaliar
            p = g["p"]
            vals = {
                "pH": f"{p['H']:.4f}", "pD": f"{p['D']:.4f}", "pA": f"{p['A']:.4f}",
                "pO25": f"{p['O25']:.4f}", "pBTTS": f"{p['BTTS']:.4f}",
                "fH": f"{g['final'][0]:.4f}", "fD": f"{g['final'][1]:.4f}", "fA": f"{g['final'][2]:.4f}",
                "mH": f"{g['market'][0]:.4f}" if g["market"] else "",
                "mD": f"{g['market'][1]:.4f}" if g["market"] else "",
                "mA": f"{g['market'][2]:.4f}" if g["market"] else "",
                "nb": g["nb"], "xg_casa": f"{p['lh']:.2f}", "xg_fora": f"{p['la']:.2f}",
                "confianca": g["conf"], "inicio_utc": g["time"],
            }
            old = by_id.get(g["id"])
            if old is None:
                first = {f"m0{k}": vals[f"m{k}"] for k in "HDA"}  # 1.ª leitura do mercado (nunca é atualizada)
                row = {"id": g["id"], "enviado_em": stamp, "liga": league,
                       "casa": g["home"], "fora": g["away"],
                       "fd_casa": g["fd_home"], "fd_fora": g["fd_away"],
                       "estado": "pendente", **vals, **first}
                preds.append(row)
                by_id[g["id"]] = row
            elif old["estado"] == "pendente":
                old.update(vals)
    have = {(r["id"], r["selecao"]) for r in picks}
    for league, games in shown.items():
        for g in games:
            for pk in g["picks"]:
                if (g["id"], pk["sel"]) in have:
                    continue
                picks.append({
                    "id": g["id"], "enviado_em": stamp, "liga": league,
                    "casa": g["home"], "fora": g["away"],
                    "fd_casa": g["fd_home"], "fd_fora": g["fd_away"],
                    "inicio_utc": g["time"], "sugestao": pk["label"], "selecao": pk["sel"],
                    "odd": f"{pk['odd']:.2f}", "prob_modelo": f"{pk['p_model']:.4f}",
                    "prob_mercado": f"{pk['p_market']:.4f}" if pk["p_market"] is not None else "",
                    "prob_final": f"{pk['prob']:.4f}", "vantagem": f"{pk['edge']:.4f}",
                    "confianca": g["conf"], "casa_apostas": pk["book"], "estado": "pendente",
                })
                have.add((g["id"], pk["sel"]))


# ---------- saída (Telegram em HTML) ----------
def esc(s):
    return html.escape(str(s))


def fmt_time(iso):
    t = parse_iso(iso).astimezone(LISBON)
    return f"{DIAS_C[t.weekday()]} {t:%d/%m} · {t:%H:%M}"


def bar(p, n=10):
    f = round(p * n)
    return "▰" * f + "▱" * (n - f)


def conf_txt(c):
    return {"alta": "🟢 alta", "média": "🟡 média", "baixa": "🔴 baixa"}[c]


def pct3(t):
    return "/".join(f"{x:.0%}".rstrip("%") for x in t) + "%"


# ---------- extras: resultados exatos, porquê, lesões ----------
def top_scores(lh, la, k=3):
    """Os k resultados exatos mais prováveis, segundo o modelo de Poisson."""
    sc = [((i, j), pois(i, lh) * pois(j, la)) for i in range(7) for j in range(7)]
    return sorted(sc, key=lambda x: -x[1])[:k]


def why_line(g):
    w = g.get("why")
    if not w:
        return ""
    def tag(x):  # >1 = acima da média da liga
        return f"{x:.2f}×"
    return (f"🔬 Ataque/defesa (1.00 = média da liga): {esc(g['home'])} {tag(w['att_h'])} / {tag(w['def_h'])} · "
            f"{esc(g['away'])} {tag(w['att_a'])} / {tag(w['def_a'])} (defesa acima de 1 = sofre mais)")


AF_LEAGUES = {"PL": 39, "ELC": 40, "PD": 140, "SA": 135, "BL1": 78, "FL1": 61, "PPL": 94, "DED": 88, "CL": 2}


def af_injuries(league_id, season, day):
    """Lesionados/suspensos de uma liga num dia (API-Football). Devolve [(equipa, jogador, motivo)]."""
    r = requests.get("https://v3.football.api-sports.io/injuries",
                     headers={"x-apisports-key": AF_KEY},
                     params={"league": league_id, "season": season, "date": day}, timeout=30)
    data = r.json()
    if r.status_code != 200 or data.get("errors"):
        print("API-Football:", r.status_code, str(data.get("errors"))[:200], file=sys.stderr)
        return []
    out = []
    for it in data.get("response", []):
        out.append((it.get("team", {}).get("name", ""), it.get("player", {}).get("name", ""),
                    it.get("player", {}).get("reason") or it.get("player", {}).get("type") or ""))
    return out


def attach_injuries(shown, league_codes, today):
    """Junta a cada jogo mostrado a lista de baixas (só se houver chave da API-Football)."""
    if not AF_KEY:
        return
    season = season_start(today)
    cache = {}
    for name, games in shown.items():
        code = league_codes.get(name)
        if not code or code not in AF_LEAGUES:
            continue
        for g in games:
            day = parse_iso(g["time"]).date().isoformat()
            key = (code, day)
            try:
                if key not in cache:
                    cache[key] = af_injuries(AF_LEAGUES[code], season, day)
                rows = cache[key]
                if not rows:
                    continue
                teams = sorted({r[0] for r in rows})
                th = match_team(g["home"], teams, 0.72)
                ta = match_team(g["away"], teams, 0.72)
                g["inj"] = {"home": [(p, m) for t, p, m in rows if t == th] if th else [],
                            "away": [(p, m) for t, p, m in rows if t == ta] if ta else []}
            except Exception as e:  # noqa: BLE001
                print("Lesões falharam:", e, file=sys.stderr)


def inj_line(g):
    inj = g.get("inj")
    if not inj or not (inj["home"] or inj["away"]):
        return ""
    def fmt(lst):
        shown = ", ".join(f"{esc(p)} ({esc(m)})" if m else esc(p) for p, m in lst[:4])
        return shown + (f" +{len(lst) - 4}" if len(lst) > 4 else "")
    parts = []
    if inj["home"]: parts.append(f"{esc(g['home'])}: {fmt(inj['home'])}")
    if inj["away"]: parts.append(f"{esc(g['away'])}: {fmt(inj['away'])}")
    return "🚑 Baixas — " + " · ".join(parts) + "\n<i>(o modelo não conta lesões)</i>"


LEAGUE_ICON = {"Championship": "🏴\U000e0067\U000e0062\U000e0065\U000e006e\U000e0067\U000e007f", "Eredivisie": "🇳🇱", "Liga Portugal": "🇵🇹", "Premier League": "🏴\U000e0067\U000e0062\U000e0065\U000e006e\U000e0067\U000e007f",
               "La Liga": "🇪🇸", "Serie A": "🇮🇹", "Bundesliga": "🇩🇪", "Ligue 1": "🇫🇷",
               "Champions League": "⭐", "Liga das Nações": "🌍"}


def probs_line(f):
    """Barra de 10 quadrados dividida pelas 3 probabilidades: 🟩 casa · 🟨 empate · 🟦 fora."""
    raw = [x * 10 for x in f]
    n = [int(x) for x in raw]
    for i in sorted(range(3), key=lambda i: raw[i] - n[i], reverse=True)[: 10 - sum(n)]:
        n[i] += 1
    return f"{'🟩' * n[0]}{'🟨' * n[1]}{'🟦' * n[2]}\n🏠 {f[0]:.0%}  🤝 {f[1]:.0%}  ✈️ {f[2]:.0%}"


def game_block(g):
    f = g["final"]
    head = [f"🕗 <i>{fmt_time(g['time'])}</i>", f"<b>{esc(g['home'])}</b> vs <b>{esc(g['away'])}</b>", probs_line(f)]
    pref = "✅ Betclic" if g["has_pref"] else "➖ sem Betclic"
    if g.get("market_only"):
        extra = f" · +2.5: {g['final_o']:.0%}" if g["final_o"] is not None else ""
        head.append(f"🏦 Só mercado{extra}")
        detail = f"📚 {g['nb']} casa(s) · {pref}\n(sem modelo fiável nesta competição)"
    else:
        p = g["p"]
        head.append(f"⚽ {p['lh']:.1f}–{p['la']:.1f} · +2.5: {g['final_o']:.0%} · {conf_txt(g['conf'])}")
        mk = pct3(g["market"]) if g["market"] else "sem mercado"
        scores = " · ".join(f"{i}–{j} ({pr:.0%})" for (i, j), pr in top_scores(p["lh"], p["la"]))
        detail = (f"🧠 Modelo {pct3(g['model'])} · 🏦 Mercado {mk}\n"
                  f"🎯 Resultados mais prováveis: {scores}\n"
                  f"Ambas marcam: {p['BTTS']:.0%} · 📚 {g['nb']} casa(s) · {pref}")
        for extra_line in (why_line(g), inj_line(g)):
            if extra_line:
                detail += "\n" + extra_line
    # os detalhes ficam escondidos: toca para abrir
    head.append(f"<blockquote expandable>{detail}</blockquote>")
    return "\n".join(head)



def fav_label(g):
    f = g["final"]
    i = max(range(3), key=lambda k: f[k])
    name = (g["home"], "Empate", g["away"])[i]
    return name, f[i]


def _trio(r, a, b, c):
    v = (fnum(r.get(a)), fnum(r.get(b)), fnum(r.get(c)))
    return v if None not in v else None


def _final_probs(r):
    return _trio(r, "fH", "fD", "fA") or _trio(r, "pH", "pD", "pA")


def _result_idx(r):
    gh, ga = int(r["golos_casa"]), int(r["golos_fora"])
    return 0 if gh > ga else (1 if gh == ga else 2)


def _brier(rows, keys):
    tot = n = 0
    for r in rows:
        p = _trio(r, *keys)
        if p is None:
            continue
        y = [0.0, 0.0, 0.0]
        y[_result_idx(r)] = 1.0
        tot += sum((a - b) ** 2 for a, b in zip(p, y))
        n += 1
    return (tot / n) if n else None


def favourite_streaks(preds):
    """Sequência atual e melhor sequência de favoritos claros (>= CLEAR_FAV) acertados."""
    rows = []
    for r in preds:
        if r.get("estado") != "resolvida":
            continue
        p = _final_probs(r)
        if p and max(p) >= CLEAR_FAV:
            rows.append((r["inicio_utc"], p.index(max(p)) == _result_idx(r)))
    rows.sort()
    best = cur = 0
    for _, ok in rows:
        cur = cur + 1 if ok else 0
        best = max(best, cur)
    return cur, best, len(rows)


def weekly_block(picks, preds, now):
    """Resumo dos últimos 7 dias (enviado às segundas-feiras)."""
    lo = now - dt.timedelta(days=7)
    rp = [r for r in preds if r.get("estado") == "resolvida" and lo <= parse_iso(r["inicio_utc"]) <= now]
    if not rp:
        return None
    lines = ["📅 <b>SEMANA PASSADA</b>", ""]
    hit = sum(1 for r in rp if _final_probs(r) and _final_probs(r).index(max(_final_probs(r))) == _result_idx(r))
    lines.append(f"⚽ {len(rp)} jogos avaliados · resultado mais provável acertou {hit}/{len(rp)} ({hit / len(rp):.0%})")
    fav = [r for r in rp if _final_probs(r) and max(_final_probs(r)) >= CLEAR_FAV]
    if fav:
        ok = sum(1 for r in fav if _final_probs(r).index(max(_final_probs(r))) == _result_idx(r))
        lines.append(f"⭐ Favoritos claros: {ok}/{len(fav)} ({ok / len(fav):.0%})")
    bb, bm, bk = _brier(rp, ("fH", "fD", "fA")), _brier(rp, ("pH", "pD", "pA")), _brier(rp, ("mH", "mD", "mA"))
    parts = [f"bot {bb:.3f}" if bb is not None else None, f"modelo {bm:.3f}" if bm is not None else None,
             f"mercado {bk:.3f}" if bk is not None else None]
    parts = [x for x in parts if x]
    if parts:
        lines.append("📐 Erro (mais baixo = melhor): " + " · ".join(parts))
    wk = [r for r in picks if r.get("estado") in ("ganha", "perdida") and lo <= parse_iso(r["inicio_utc"]) <= now]
    if wk:
        profit = sum(float(r["lucro"]) for r in wk)
        lines.append(f"🎯 Sugestões: {len(wk)} resolvidas · {profit:+.2f} unidades (ROI {profit / len(wk):+.0%})")
    lines.append("<i>Uma semana é pouco: só dá para tirar conclusões com várias semanas.</i>")
    return "\n".join(lines)


def history_blocks(picks, preds, newly):
    blocks = []
    if newly:
        lines = ["📋 <b>RESULTADOS DAS SUGESTÕES ANTERIORES</b>", ""]
        for r in newly[:8]:
            icon = "✅" if r["estado"] == "ganha" else "❌"
            lines.append(
                f"{icon} <b>{esc(r['sugestao'])}</b> @ {float(r['odd']):.2f} "
                f"({float(r['lucro']):+.2f})\n"
                f"   {esc(r['casa'])} {r['golos_casa']}–{r['golos_fora']} {esc(r['fora'])}"
            )
        if len(newly) > 8:
            lines.append(f"… e mais {len(newly) - 8}.")
        blocks.append("\n".join(lines))

    res = [r for r in picks if r["estado"] in ("ganha", "perdida")]
    pend = [r for r in picks if r["estado"] == "pendente"]
    lost = [r for r in picks if r["estado"] == "sem_resultado"]
    rp = [r for r in preds if r["estado"] == "resolvida"]
    lines = ["📊 <b>DESEMPENHO DO BOT</b>", ""]

    def trio(r, a, b, c):
        v = (fnum(r.get(a)), fnum(r.get(b)), fnum(r.get(c)))
        return v if None not in v else None

    def stats(rows, keys):
        """Brier e acerto do resultado mais provável; keys = ('pH','pD','pA') etc."""
        brier = hit = n = 0
        for r in rows:
            p = trio(r, *keys)
            if p is None:
                continue
            gh, ga = int(r["golos_casa"]), int(r["golos_fora"])
            y = (float(gh > ga), float(gh == ga), float(gh < ga))
            brier += sum((a - b) ** 2 for a, b in zip(p, y))
            hit += y[p.index(max(p))]
            n += 1
        return (brier / n, hit / n, n) if n else None

    if res:
        n = len(res)
        wins = sum(1 for r in res if r["estado"] == "ganha")
        profit = sum(float(r["lucro"]) for r in res)
        lines += [
            f"🎯 Sugestões resolvidas: {n} · acertou {wins} ({wins / n:.0%})",
            f"💶 Com 1 unidade por sugestão: <b>{profit:+.2f}</b> (ROI {profit / n:+.0%})",
        ]
    else:
        lines.append("Ainda sem sugestões resolvidas.")
    if pend:
        lines.append(f"⏳ Por resolver: {len(pend)}")
    if lost:
        lines.append(f"❓ Sem resultado encontrado: {len(lost)} (pode ser nome de equipa por emparelhar)")
    if rp:
        sm = stats(rp, ("pH", "pD", "pA"))
        sk = stats(rp, ("mH", "mD", "mA"))
        sf = stats(rp, ("fH", "fD", "fA"))
        if sf:
            lines.append(f"🔮 Previsões 1X2 avaliadas: {sf[2]} · resultado mais provável acertou {sf[1]:.0%}")
            lines.append(f"📐 Erro de Brier (mais baixo = melhor): bot {sf[0]:.3f}"
                         + (f" · modelo {sm[0]:.3f}" if sm else "")
                         + (f" · mercado {sk[0]:.3f}" if sk else ""))
        elif sm:
            lines.append(f"🔮 Previsões 1X2 avaliadas: {sm[2]} · resultado mais provável acertou {sm[1]:.0%} · Brier {sm[0]:.3f}")
        fav = [r for r in rp if (trio(r, "fH", "fD", "fA") or trio(r, "pH", "pD", "pA")) and
               max(trio(r, "fH", "fD", "fA") or trio(r, "pH", "pD", "pA")) >= CLEAR_FAV]
        if fav:
            ok = 0
            for r in fav:
                p = trio(r, "fH", "fD", "fA") or trio(r, "pH", "pD", "pA")
                gh, ga = int(r["golos_casa"]), int(r["golos_fora"])
                y = (gh > ga, gh == ga, gh < ga)
                ok += 1 if y[p.index(max(p))] else 0
            lines.append(f"⭐ Favoritos claros (≥{CLEAR_FAV:.0%}): {len(fav)} jogos · acertou {ok / len(fav):.0%}")
        cur, best, nfav = favourite_streaks(preds)
        if nfav:
            lines.append(f"🔥 Favoritos claros seguidos certos: {cur} (melhor sequência: {best})")
        lines.append("<i>Brier: 0.667 equivale a chutar; o mercado costuma ficar perto de 0.57.</i>")
    if len(res) < MIN_SAMPLE:
        lines.append(f"⚠️ <i>Amostra pequena ({len(res)} sugestões): só é fiável a partir de {MIN_SAMPLE}+.</i>")
    blocks.append("\n".join(lines))
    return blocks


def build_blocks(results, fallback, extra=None):
    now = dt.datetime.now(LISBON)
    all_games = [g for games in results.values() for g in games]
    club = [g for g in all_games if not g.get("market_only")]
    favs = sorted((g for g in club if fav_label(g)[1] >= CLEAR_FAV), key=lambda g: -fav_label(g)[1])
    all_picks, books = [], set()
    for league, games in results.items():
        for g in games:
            books.update(g["books"])
            for pk in g["picks"]:
                all_picks.append((pk["edge"], g, pk))
    all_picks.sort(key=lambda x: -x[0])

    blocks = [f"⚽ <b>ANALISTA DESPORTO</b>\n📅 {DIAS[now.weekday()]}, {now:%d/%m/%Y}\n━━━━━━━━━━━━━━━"]
    # 1) resumo curto no topo
    n_leagues = sum(1 for gs in results.values() if gs)
    lines = ["📌 <b>RESUMO</b>"]
    if fallback:
        lines.append("ℹ️ <i>Sem jogos nas próximas 48h (pausa?): mostro os próximos.</i>")
    if all_games:
        lines.append(f"🗓 {len(all_games)} jogos em {n_leagues} competição(ões)")
    else:
        lines.append("Sem jogos analisados nos próximos dias.")
    if club:
        eq = min(club, key=lambda g: max(g["final"]))
        gl = max(club, key=lambda g: g["p"]["lh"] + g["p"]["la"])
        lines.append("")
        lines.append(f"⚖️ <b>Mais equilibrado:</b> {esc(eq['home'])} vs {esc(eq['away'])} ({pct3(eq['final'])})")
        lines.append(f"🔥 <b>Mais golos esperados:</b> {esc(gl['home'])} vs {esc(gl['away'])} ({gl['p']['lh'] + gl['p']['la']:.1f})")
    if club:
        top = max(club, key=lambda g: max(g["final"]))
        name, pr = fav_label(top)
        lines.append(f"🏆 <b>Jogo do dia:</b> {esc(top['home'])} vs {esc(top['away'])} · {fmt_time(top['time'])}")
        lines.append(f"   {esc(name)} {pr:.0%} · golos esperados {top['p']['lh']:.1f}–{top['p']['la']:.1f}")
    lines.append("")
    lines.append(f"🔎 Odds acima do consenso: {len(all_picks)}" if all_picks else "🔎 Odds acima do consenso: nenhuma hoje 🧘")
    blocks.append("\n".join(lines))

    # palpites mais prováveis (probabilidade alta; não é o mesmo que bom negócio)
    cands = []
    for g in all_games:
        f = g["final"]
        opts = [("H", f"Vitória {g['home']}", f[0]), ("D", "Empate", f[1]), ("A", f"Vitória {g['away']}", f[2])]
        if g.get("final_o") is not None:
            opts += [("O", "Mais de 2.5 golos", g["final_o"]), ("U", "Menos de 2.5 golos", 1 - g["final_o"])]
        for sel, label, pr in opts:
            if pr >= CLEAR_FAV and sel in g.get("odds", {}) and g["odds"][sel][0] >= MIN_ODD_TIP:
                odd, book = g["odds"][sel]
                cands.append((pr, label, odd, book, g))
    cands.sort(key=lambda x: -x[0])
    seen, chosen = set(), []
    for c in cands:  # no máximo um palpite por jogo
        if c[4]["id"] not in seen:
            seen.add(c[4]["id"])
            chosen.append(c)
    if chosen:
        lines = ["🎯 <b>PALPITES MAIS PROVÁVEIS</b>", ""]
        for pr, label, odd, book, g in chosen[:5]:
            lines.append(f"• <b>{esc(label)}</b> · {pr:.0%} · odd {odd:.2f} ({esc(book)})\n"
                         f"   {esc(g['home'])} vs {esc(g['away'])} · {fmt_time(g['time'])}")
        lines.append("<i>Nos testes, palpites de 60%+ acertaram cerca de 72% das vezes. Mas mais provável não é o mesmo "
                     "que bom negócio: quanto mais provável, mais baixa a odd e menos paga. Não é conselho de aposta.</i>")
        blocks.append("\n".join(lines))

    # 2) jogos por competição (detalhes escondidos em cada jogo)
    for league, games in results.items():
        if not games:
            continue
        blocks.append(f"{LEAGUE_ICON.get(league, '🏆')} <b>{esc(league.upper())}</b>")
        for g in games:
            blocks.append(game_block(g))

    # 3) odds acima do consenso (compacto)
    if all_picks:
        lines = ["🔎 <b>ODDS ACIMA DO CONSENSO</b>"]
        for i, (edge, g, pk) in enumerate(all_picks[:4]):
            warn = " ⚠️" if edge > WARN_EDGE else ""
            lines.append(
                f"{NUMS[i]} <b>{esc(pk['label'])}</b> @ <b>{pk['odd']:.2f}</b> ({esc(pk['book'])}){warn}\n"
                f"   {esc(g['home'])} vs {esc(g['away'])} · {fmt_time(g['time'])} · previsão {pk['prob']:.0%} ({edge:+.0%})"
            )
        lines.append("<i>Nos testes, este tipo de sinal não deu lucro: serve para investigar, não para apostar.</i>")
        blocks.append("\n".join(lines))
    if extra:
        blocks.extend(extra)
    foot = []
    if books:
        nb_pref = sum(1 for g in all_games if g["has_pref"])
        foot.append("📚 Odds: " + esc(", ".join(sorted(books))) + f" · Betclic em {nb_pref}/{len(all_games)} jogos")
    foot.append("ℹ️ <i>Previsão = sobretudo o consenso do mercado + um toque do modelo. Toca na caixa de cada jogo para ver os detalhes.</i>")
    foot.append("⚠️ <i>Estimativa estatística, não garantia. Aposta com responsabilidade.</i>")
    foot.append("— <b>Analista Desporto</b> 🤖")
    blocks.append("\n".join(foot))
    return blocks



def plain_text(blocks):
    return re.sub(r"<[^>]+>", "", "\n\n".join(blocks))


def gemini_summary(text):
    if not GEMINI_KEY:
        return ""
    prompt = (
        "És um analista de futebol. Com base APENAS nestes dados do modelo, escreve em "
        "português de Portugal um resumo curto (máx. 6 linhas) dos jogos mais interessantes "
        "e dos riscos. Não inventes lesões nem notícias.\n\n" + text
    )
    for attempt in (1, 2):  # a Google falha às vezes: tenta duas vezes
        r = None
        try:
            r = requests.post(
                f"https://generativelanguage.googleapis.com/v1beta/models/{GEMINI_MODEL}:generateContent",
                params={"key": GEMINI_KEY},
                json={"contents": [{"parts": [{"text": prompt}]}]},
                timeout=60,
            )
            txt = r.json()["candidates"][0]["content"]["parts"][0]["text"].strip()
            return "🧠 <b>LEITURA DO DIA</b>\n" + esc(txt)
        except Exception as e:  # noqa: BLE001
            print(f"Gemini falhou (tentativa {attempt}):", e, file=sys.stderr)
            if r is not None:
                print("Resposta do Gemini:", r.text[:300], file=sys.stderr)
            if attempt == 1:
                time.sleep(8)
    return ""


def telegram(blocks):
    chunks, cur = [], ""
    for b in blocks:
        if cur and len(cur) + len(b) + 2 > 3800:
            chunks.append(cur)
            cur = b
        else:
            cur = f"{cur}\n\n{b}" if cur else b
    if cur:
        chunks.append(cur)
    url = f"https://api.telegram.org/bot{TG_TOKEN}/sendMessage"
    for c in chunks:
        r = requests.post(url, json={"chat_id": TG_CHAT, "text": c, "parse_mode": "HTML",
                                     "disable_web_page_preview": True}, timeout=30)
        if r.status_code == 400:  # formato não aceite: tenta sem a caixa escondida e, por fim, texto simples
            print("Telegram 400 (HTML):", r.text[:200], file=sys.stderr)
            c2 = c.replace("<blockquote expandable>", "<blockquote>")
            r = requests.post(url, json={"chat_id": TG_CHAT, "text": c2, "parse_mode": "HTML",
                                         "disable_web_page_preview": True}, timeout=30)
            if r.status_code == 400:
                r = requests.post(url, json={"chat_id": TG_CHAT, "text": re.sub(r"<[^>]+>", "", c)}, timeout=30)
        r.raise_for_status()


# ---------- simulador da época ----------
SIM_LEAGUES = {  # código: (nº de lugares "Champions", nº de lugares de descida)
    "PL": (4, 3), "PD": (4, 3), "SA": (4, 3), "BL1": (4, 2), "FL1": (3, 2), "PPL": (2, 2),
}
SIM_RUNS = 4000
SIM_FILE = f"{HIST_DIR}/simulacao.csv"
SIM_FIELDS = ["data", "liga", "equipa", "p_titulo", "p_champions", "p_descida", "pts_esperados"]


def current_table(matches):
    """Pontos, golos marcados e sofridos da época atual (resultados aos 90 minutos)."""
    t = {}
    for m in matches:
        sc = score90(m)
        if sc is None:
            continue
        h, a = m["homeTeam"]["name"], m["awayTeam"]["name"]
        for n in (h, a):
            t.setdefault(n, {"pts": 0, "gf": 0, "ga": 0})
        t[h]["gf"] += sc[0]; t[h]["ga"] += sc[1]; t[a]["gf"] += sc[1]; t[a]["ga"] += sc[0]
        if sc[0] > sc[1]: t[h]["pts"] += 3
        elif sc[0] == sc[1]:
            t[h]["pts"] += 1; t[a]["pts"] += 1
        else: t[a]["pts"] += 3
    return t


def simulate_league(table, fixtures, st, n_top, n_bottom, runs=SIM_RUNS, seed=0):
    """Simula o resto da época `runs` vezes. fixtures = [(casa, fora)] ainda por jogar."""
    import bisect
    import random
    rng = random.Random(seed)
    teams = sorted(set(table) | {x for f in fixtures for x in f})
    ix = {t: i for i, t in enumerate(teams)}
    n = len(teams)
    base_pts = [table.get(t, {}).get("pts", 0) for t in teams]
    base_gd = [table.get(t, {}).get("gf", 0) - table.get(t, {}).get("ga", 0) for t in teams]
    base_gf = [table.get(t, {}).get("gf", 0) for t in teams]
    fx = []
    for h, a in fixtures:
        att_h = st["att"].get(h, 1.0); def_h = st["def"].get(h, 1.0)
        att_a = st["att"].get(a, 1.0); def_a = st["def"].get(a, 1.0)
        lh = att_h * def_a * st["avg_h"]
        la = att_a * def_h * st["avg_a"]
        cum, outs, tot = [], [], 0.0
        for i in range(MAX_GOALS + 1):
            for j in range(MAX_GOALS + 1):
                tot += pois(i, lh) * pois(j, la)
                cum.append(tot); outs.append((i, j))
        cum = [c / tot for c in cum]
        fx.append((ix[h], ix[a], cum, outs))
    title = [0] * n; top = [0] * n; bottom = [0] * n; pts_sum = [0.0] * n
    for _ in range(runs):
        pts = base_pts[:]; gd = base_gd[:]; gf = base_gf[:]
        for hi, ai, cum, outs in fx:
            i, j = outs[min(bisect.bisect_left(cum, rng.random()), len(outs) - 1)]
            gd[hi] += i - j; gd[ai] += j - i; gf[hi] += i; gf[ai] += j
            if i > j: pts[hi] += 3
            elif i == j:
                pts[hi] += 1; pts[ai] += 1
            else: pts[ai] += 3
        order = sorted(range(n), key=lambda k: -(pts[k] * 10**7 + (gd[k] + 1000) * 10**4 + gf[k] * 10 + rng.random() * 5))
        title[order[0]] += 1
        for pos, k in enumerate(order):
            if pos < n_top: top[k] += 1
            if pos >= n - n_bottom: bottom[k] += 1
        for k in range(n):
            pts_sum[k] += pts[k]
    return {t: {"p_titulo": title[ix[t]] / runs, "p_champions": top[ix[t]] / runs,
                "p_descida": bottom[ix[t]] / runs, "pts_esperados": pts_sum[ix[t]] / runs,
                "pts": base_pts[ix[t]]} for t in teams}


def prev_sim(rows, league, today):
    """Última simulação guardada com pelo menos 5 dias."""
    cutoff = (today - dt.timedelta(days=5)).isoformat()
    dates = sorted({r["data"] for r in rows if r["liga"] == league and r["data"] <= cutoff})
    if not dates:
        return {}
    return {r["equipa"]: r for r in rows if r["liga"] == league and r["data"] == dates[-1]}


def arrow(now_p, old_p):
    if old_p is None:
        return ""
    d = (now_p - old_p) * 100
    if d >= 2: return f" ⬆️+{d:.0f}"
    if d <= -2: return f" ⬇️{d:.0f}"
    return ""


def short_name(t):
    t = re.sub(r"^1\.\s*", "", t)
    t = re.sub(r"\b(FC|CF|AFC|SAD|AC|SC|CD|AS|RC|OGC|SS|SSC|US|TSG|VfB|VfL|SV|RB)\b\.?", " ", t)
    return re.sub(r"\s+", " ", t).strip() or t


def sim_block(league, res, prev, n_top, n_bottom, remaining):
    def old(t, k):
        try:
            return float(prev[t][k])
        except (KeyError, ValueError, TypeError):
            return None
    ordered = sorted(res.items(), key=lambda kv: -kv[1]["p_titulo"])
    lines = [f"{LEAGUE_ICON.get(league, '🏆')} <b>{esc(league.upper())}</b> · {remaining} jogos por jogar"]
    cand = [(t, v) for t, v in ordered if v["p_titulo"] >= 0.01][:4]
    if cand:
        lines.append("🏆 <b>Campeão:</b> " + " · ".join(
            f"{esc(short_name(t))} {v['p_titulo']:.0%}{arrow(v['p_titulo'], old(t, 'p_titulo'))}" for t, v in cand))
    fight = sorted(((t, v) for t, v in res.items() if 0.10 <= v["p_champions"] <= 0.90),
                   key=lambda kv: -kv[1]["p_champions"])[:4]
    if fight:
        lines.append(f"⭐ <b>Em luta pelo top {n_top}:</b> " + " · ".join(
            f"{esc(short_name(t))} {v['p_champions']:.0%}{arrow(v['p_champions'], old(t, 'p_champions'))}" for t, v in fight))
    rel = sorted(((t, v) for t, v in res.items() if v["p_descida"] >= 0.10),
                 key=lambda kv: -kv[1]["p_descida"])[:4]
    if rel:
        lines.append("🔻 <b>Risco de descer:</b> " + " · ".join(
            f"{esc(short_name(t))} {v['p_descida']:.0%}{arrow(v['p_descida'], old(t, 'p_descida'))}" for t, v in rel))
    return "\n".join(lines)


def season_sim_blocks(models, today, store=True):
    """models: {código: (nome, st, jogos_terminados)}. Devolve os blocos da mensagem e grava a simulação."""
    rows_old = read_csv(SIM_FILE)
    rows_new, body = [], []
    for code, (name, st, finished) in models.items():
        try:
            fixtures_raw = fd_matches(code, "SCHEDULED,TIMED")
            fixtures = [(m["homeTeam"]["name"], m["awayTeam"]["name"]) for m in fixtures_raw
                        if m.get("homeTeam", {}).get("name") and m.get("awayTeam", {}).get("name")]
            if not fixtures:
                continue
            n_top, n_bottom = SIM_LEAGUES[code]
            res = simulate_league(current_table(finished), fixtures, st, n_top, n_bottom, seed=today.toordinal())
            body.append(sim_block(name, res, prev_sim(rows_old, name, today), n_top, n_bottom, len(fixtures)))
            for t, v in res.items():
                rows_new.append({"data": today.isoformat(), "liga": name, "equipa": t,
                                 "p_titulo": f"{v['p_titulo']:.4f}", "p_champions": f"{v['p_champions']:.4f}",
                                 "p_descida": f"{v['p_descida']:.4f}", "pts_esperados": f"{v['pts_esperados']:.1f}"})
        except Exception as e:  # noqa: BLE001
            print("Simulação falhou em", code, e, file=sys.stderr)
    if not body:
        return []
    if store:
        try:
            keep = [r for r in rows_old if r["data"] != today.isoformat()]
            write_csv(SIM_FILE, SIM_FIELDS, keep + rows_new)
        except Exception as e:  # noqa: BLE001
            print("Não consegui gravar a simulação:", e, file=sys.stderr)
    head = (f"🏁 <b>CORRIDA DA ÉPOCA</b>\n📅 {today:%d/%m/%Y} · simulação de {SIM_RUNS} épocas\n━━━━━━━━━━━━━━━")
    note = ("<i>Cada liga é simulada {n} vezes com as forças do modelo (sem lesões, sem mercado de transferências). "
            "É uma estimativa, não uma previsão garantida. ⬆️⬇️ = mudança desde a semana passada, em pontos percentuais.</i>").format(n=SIM_RUNS)
    return [head] + body + [note, "— <b>Analista Desporto</b> 🤖"]


def build_model(code, name, today, matches):
    """Forças de ataque/defesa: jogos da época atual + épocas anteriores (CSV), com decaimento."""
    cur_hist = org_hist(matches)
    prior = []
    if code in CO_UK:
        try:
            org_names = {m["home"] for m in cur_hist} | {m["away"] for m in cur_hist}
            prior, sem_prior = map_prior(load_prior(CO_UK[code], today), org_names)
            print(f"{name}: {len(cur_hist)} jogos da época + {len(prior)} de épocas anteriores"
                  + (f" | sem histórico anterior: {', '.join(sem_prior)}" if sem_prior else ""),
                  file=sys.stderr)
        except Exception as e:  # noqa: BLE001
            print(f"{name}: épocas anteriores indisponíveis ({e})", file=sys.stderr)
            prior = []
    return build_strengths(prior + cur_hist, today)


SENT_FILE = f"{HIST_DIR}/ultimo_envio.txt"


def already_sent_today(now):
    try:
        with open(SENT_FILE, encoding="utf-8") as f:
            return f.read().strip() == now.astimezone(LISBON).date().isoformat()
    except OSError:
        return False


def mark_sent(now):
    try:
        os.makedirs(HIST_DIR, exist_ok=True)
        with open(SENT_FILE, "w", encoding="utf-8") as f:
            f.write(now.astimezone(LISBON).date().isoformat())
    except OSError as e:
        print("Não consegui gravar ultimo_envio:", e, file=sys.stderr)


def results_night(now):
    """Modo da noite: só resolve jogos terminados (sem gastar créditos de odds) e envia o resumo do dia."""
    idx = {}
    for code in LEAGUES:
        if code in MARKET_ONLY:
            continue
        try:
            add_index(idx, fd_matches(code))
        except Exception as e:  # noqa: BLE001
            print("Resultados: erro em", code, e, file=sys.stderr)
    picks_h, preds_h = read_csv(PICKS_FILE), read_csv(PREDS_FILE)
    before = {r["id"] for r in preds_h if r["estado"] == "pendente"}
    newly = settle(picks_h, preds_h, idx, now)
    write_csv(PICKS_FILE, PICK_FIELDS, picks_h)
    write_csv(PREDS_FILE, PRED_FIELDS, preds_h)
    done = sorted((r for r in preds_h if r["id"] in before and r["estado"] == "resolvida"),
                  key=lambda r: r["inicio_utc"])
    if not done and not newly:
        print("Sem jogos novos terminados; não envio nada.", file=sys.stderr)
        return
    d = now.astimezone(LISBON)
    blocks = [f"🌙 <b>RESULTADOS DE HOJE</b>\n📅 {DIAS[d.weekday()]}, {d:%d/%m/%Y}\n━━━━━━━━━━━━━━━"]
    names = ("casa", "empate", "fora")
    hits = favs = favs_ok = 0
    lines = []
    for r in done:
        p = _final_probs(r)
        res = _result_idx(r)
        if p:
            top = p.index(max(p))
            ok = top == res
            hits += ok
            if max(p) >= CLEAR_FAV:
                favs += 1
                favs_ok += ok
            lines.append(f"{'✅' if ok else '❌'} <b>{esc(r['casa'])} {r['golos_casa']}–{r['golos_fora']} {esc(r['fora'])}</b>\n"
                         f"   previsto: {names[top]} {max(p):.0%}")
        else:
            lines.append(f"▫️ {esc(r['casa'])} {r['golos_casa']}–{r['golos_fora']} {esc(r['fora'])}")
    if lines:
        blocks.append("\n".join(lines[:20]) + (f"\n… e mais {len(lines) - 20}." if len(lines) > 20 else ""))
        sm = [f"⚽ {len(done)} jogos terminados · resultado mais provável acertou {hits}/{len(done)}"]
        if favs:
            sm.append(f"⭐ Favoritos claros: {favs_ok}/{favs}")
        blocks.append("\n".join(sm))
    if newly:
        blocks.append(history_blocks(picks_h, preds_h, newly)[0])
    blocks.append("— <b>Analista Desporto</b> 🤖")
    telegram(blocks)


def main(now=None):
    now = now or dt.datetime.now(dt.timezone.utc)
    if os.getenv("MODO", "").strip().lower() == "simulacao":
        try:
            models = {}
            for code in SIM_LEAGUES:
                name = LEAGUES[code][0]
                matches = fd_matches(code)
                st = build_model(code, name, now.date(), matches)
                if st:
                    models[code] = (name, st, matches)
            sb = season_sim_blocks(models, now.date())
            if sb:
                telegram(sb)
        except Exception as e:  # noqa: BLE001
            print("Modo simulação falhou:", e, file=sys.stderr)
        return
    if os.getenv("MODO", "").strip().lower() == "resultados":
        try:
            results_night(now)
        except Exception as e:  # noqa: BLE001
            print("Modo resultados falhou:", e, file=sys.stderr)
        return
    # Execuções automáticas repetidas (rede de segurança contra atrasos do GitHub): só envia 1x por dia.
    if os.getenv("GITHUB_EVENT_NAME") == "schedule" and already_sent_today(now):
        print("Já enviado hoje; nada a fazer.", file=sys.stderr)
        return
    today = now.date()
    near = now + dt.timedelta(hours=HOURS_AHEAD)
    far = now + dt.timedelta(hours=FALLBACK_HOURS)
    results, idx, sim_models = {}, {}, {}
    want_sim = now.astimezone(LISBON).weekday() == 0  # corrida da época: às segundas-feiras
    for code, (name, sport) in LEAGUES.items():
        try:
            if code in MARKET_ONLY:
                games = []
                for ev in odds_events(sport, "h2h" if code in H2H_ONLY else "h2h,totals"):
                    t = parse_iso(ev["commence_time"])
                    if now <= t <= far:
                        g = analyse_market_only(ev)
                        if g:
                            games.append(g)
                games.sort(key=lambda g: g["time"])
                results[name] = games
                continue
            matches = fd_matches(code)
            add_index(idx, matches)
            st = build_model(code, name, today, matches)
            if not st:
                print("Poucos dados:", name, file=sys.stderr)
                continue
            if want_sim and code in SIM_LEAGUES:
                sim_models[code] = (name, st, matches)
            games = []
            for ev in odds_events(sport, "h2h" if code in H2H_ONLY else "h2h,totals"):
                t = parse_iso(ev["commence_time"])
                if not (now <= t <= far):
                    continue
                g = analyse_event(ev, st)
                if g:
                    games.append(g)
                else:
                    print(f"{name}: jogo sem emparelhar equipas: {ev['home_team']} vs {ev['away_team']}",
                          file=sys.stderr)
            games.sort(key=lambda g: g["time"])
            results[name] = games
        except Exception as e:  # noqa: BLE001
            print("Erro em", name, e, file=sys.stderr)

    def is_near(g):
        return parse_iso(g["time"]) <= near

    near_res = {n: [g for g in gs if is_near(g)] for n, gs in results.items()}
    fallback = not any(near_res.values())
    if fallback:
        shown = {n: gs[:FALLBACK_PER_LEAGUE] for n, gs in results.items()}
    else:
        shown = near_res

    extra = []
    try:  # o histórico nunca pode impedir o envio da mensagem
        picks_h = read_csv(PICKS_FILE)
        preds_h = read_csv(PREDS_FILE)
        newly = settle(picks_h, preds_h, idx, now)
        log_new(picks_h, preds_h, results, shown, now)
        write_csv(PICKS_FILE, PICK_FIELDS, picks_h)
        write_csv(PREDS_FILE, PRED_FIELDS, preds_h)
        extra = history_blocks(picks_h, preds_h, newly)
        if now.astimezone(LISBON).weekday() == 0:
            wb = weekly_block(picks_h, preds_h, now)
            if wb:
                extra.insert(0, wb)
    except Exception as e:  # noqa: BLE001
        print("Histórico falhou:", e, file=sys.stderr)

    try:
        attach_injuries(shown, {v[0]: k for k, v in LEAGUES.items()}, today)
    except Exception as e:  # noqa: BLE001
        print("Lesões falharam:", e, file=sys.stderr)
    blocks = build_blocks(shown, fallback, extra)
    summary = gemini_summary(plain_text(blocks))
    if summary:
        blocks.insert(2, summary)  # logo a seguir ao resumo do topo
    telegram(blocks)
    mark_sent(now)
    if sim_models:  # segunda mensagem, só às segundas-feiras
        try:
            sb = season_sim_blocks(sim_models, now.date())
            if sb:
                telegram(sb)
        except Exception as e:  # noqa: BLE001
            print("Corrida da época falhou:", e, file=sys.stderr)


if __name__ == "__main__":
    main()
```

## Anexo B: `.github/workflows/daily.yml`

```yaml
name: analista-futebol

on:
  schedule:
    # Horas em UTC (Lisboa no inverno). Várias tentativas porque o GitHub atrasa; o bot só envia 1x por dia.
    # No verão (hora de Lisboa = UTC+1) subtrai 1 hora a cada uma.
    - cron: "17 9 * * *"
    - cron: "47 10 * * *"
    - cron: "17 12 * * *"
    - cron: "17 15 * * *"
  workflow_dispatch:       # botão para correr manualmente
    inputs:
      modo:
        description: "analise (mensagem do dia), resultados (resumo da noite) ou simulacao (corrida da época)"
        default: "analise"
        required: false

permissions:
  contents: write          # permite ao bot guardar o histórico no repositório

concurrency:
  group: analista-futebol
  cancel-in-progress: false

jobs:
  run:
    # O agendamento só corre no repositório principal; na cópia de teste só corre à mão.
    if: github.event_name != 'schedule' || github.repository == 'mantovunas/analista-desporto'
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-python@v5
        with:
          python-version: "3.12"
      - run: pip install -r requirements.txt
      - run: python bot.py
        env:
          MODO: ${{ github.event.inputs.modo }}
          FOOTBALL_DATA_KEY: ${{ secrets.FOOTBALL_DATA_KEY }}
          ODDS_API_KEY: ${{ secrets.ODDS_API_KEY }}
          TELEGRAM_TOKEN: ${{ secrets.TELEGRAM_TOKEN }}
          TELEGRAM_CHAT_ID: ${{ secrets.TELEGRAM_CHAT_ID }}
          GEMINI_API_KEY: ${{ secrets.GEMINI_API_KEY }}
          APIFOOTBALL_KEY: ${{ secrets.APIFOOTBALL_KEY }}
      - name: Guardar histórico
        run: |
          mkdir -p historico dados
          git config user.name "analista-bot"
          git config user.email "analista-bot@users.noreply.github.com"
          git add historico dados
          if git diff --cached --quiet; then
            echo "Sem alterações no histórico"
          else
            git commit -m "Atualizar histórico"
            git push
          fi
```

## Anexo C: `requirements.txt`

```
requests
```

## 8.5 Baixas (API-Football) — uso funcional
- `attach_injuries` corre ANTES de `log_new`. Se uma equipa tem >= `INJ_WARN` (3) baixas, a confiança desce um nível (alta→média, média→baixa) e a mensagem mostra "⚠️ Muitas baixas: confiança reduzida". Não se aplica a jogos só-mercado.
- As probabilidades NÃO mudam (mercado já pesa 80%; sem dados validados do valor dos jogadores).
- `previsoes.csv` regista `baixas_casa` e `baixas_fora` para calibrar mais tarde se as baixas explicam erros.
- Requer o secret APIFOOTBALL_KEY (opcional; sem ele o bot funciona igual).

## 8.6 Duelo modelo vs mercado + incerteza das casas
- `consensus` devolve `spread` = maior diferença (entre casas, com >=3 casas) numa probabilidade 1X2 sem margem. Se >= `SPREAD_WARN` (0.07), a confiança desce um nível e o jogo mostra "⚠️ As casas discordam entre si". Não altera probabilidades. Registado em `previsoes.csv` (coluna `spread`).
- `duel(rows)` / `duel_line`: nos jogos resolvidos em que modelo e mercado diferem >= `DUEL_GAP` (0.08) numa probabilidade, conta quem teve menor erro de Brier por jogo. Aparece no resumo semanal (segundas): "Semana" e "Desde o início" (só com >= 3 jogos).
- A corrida ao título com setas (↑↓) já existia no simulador (`prev_sim`/`arrow`).
- Ideias por fazer: odds de fecho (CLV) e formações iniciais (precisam de execuções extra perto do jogo via cron-job.org + API-Football `/fixtures/lineups`), calibração mensal, secção da equipa favorita, comandos Telegram.

## 8.7 Calibração mensal
- `calibration_block(preds)`: na 1.ª segunda-feira de cada mês (dia <= 7), com >= 60 jogos resolvidos, junta ao resumo semanal "O bot está afinado?": por faixa de probabilidade (0-20, 20-40, 40-60, 60-80, 80-100), o que o bot disse vs o que aconteceu (faixas com >= 10 casos; ✅ se diferença < 5 pontos).
- Odds de fecho (CLV) adiadas: cada leitura extra de odds gasta créditos da The Odds API (orçamento ~16/dia já quase usado).

## 8.8 Onzes iniciais (MODO=onze)
- `lineups_mode(now)`: lê `previsoes.csv`, escolhe jogos pendentes que começam nos próximos 75 min e ainda não enviados (`historico/onzes.txt`). Usa API-Football: `/fixtures?league&season&date` (cache por liga/dia), `/fixtures/lineups?fixture=id`; se os onzes ainda não saíram, tenta na execução seguinte. Compara com o onze do jogo anterior de cada equipa (`/fixtures?team=ID&last=1` + lineups): mostra nº de mudanças e "⚠️ muita rotação" (>= 4). Informativo: não altera probabilidades.
- Limite `ONZE_MAX_REQ` = 25 pedidos por execução (grátis: 100/dia, partilhados com as baixas). Sem jogos na janela, sai sem gastar pedidos.
- Disparo: job no cron-job.org de 30 em 30 min (11:00–20:30 hora de Lisboa) com corpo `{"ref":"main","inputs":{"modo":"onze"}}`. Não testado com a API real (só com mocks).

## 8.9 Sorte/azar e banca virtual
- `luck_lines(st, finished)`: por equipa, pontos reais − pontos esperados (xPts = 3·P(vitória)+P(empate) do modelo, jogo a jogo, época atual; mínimo 6 jogos; limiar ±0.5). Vai na 2.ª mensagem de segunda-feira ("🎲 SORTE E AZAR") após a simulação. Limitação: as forças do modelo já incluem estes jogos (viés pequeno a favor do real).
- `bankroll_line(picks, now)`: "banca virtual" = 1 unidade por sugestão resolvida; total, ROI, ganhas e sparkline ▁…█ do acumulado das últimas 8 semanas (mín. 5 sugestões). Vai no resumo semanal.

## 8.10 AO VIVO (MODO=aovivo, workflow `aovivo.yml`) e testeapi
- Pesquisa (nov/2026): posição da bola/tracking só existe em feeds pagos (Opta/Sportradar/StatsPerform). football-data.org grátis: resultados atrasados, sem eventos. API-Football grátis: 100 pedidos/dia, `fixtures?id=` devolve golos/cartões (a confirmar com `modo=testeapi`; há relatos de restrições no plano grátis).
- `live_mode`: escolhe o jogo (env `JOGO` = parte do nome de uma equipa, tem de estar em `previsoes.csv`), espera pelo apito, lê `fixtures?id=` de 150 em 150 s (LIVE_POLL_S, tecto 70 pedidos), edita UMA mensagem do Telegram (editMessageText) com resultado, minuto, barra 🟩🟨🟦 em tempo real, sparklines da probabilidade, golos. Avisos separados a cada golo com a variação (ex. 55% → 83%). No fim, gráfico (QuickChart `/chart/create`, grátis) da probabilidade ao longo do jogo, enviado como foto.
- Probabilidade ao vivo: `calibrate_lambdas` ajusta os golos esperados ao 1X2 final pré-jogo (modelo+mercado); `live_probs` = Poisson dos golos restantes (taxa uniforme × tempo que falta) a partir do resultado atual; expulsão: heurística ×0.75 / ×1.25. Sem xG/remates em tempo real.
- `api_test` (MODO=testeapi): envia para o Telegram plano, pedidos usados, e se fixtures/live/injuries respondem.
- Custos: ~50 pedidos API por jogo; Actions ~2h30 por jogo (se o repo for privado, 2000 min/mês grátis ≈ 13 jogos). Automação (disparar sozinho via modo onze + API de dispatch) ainda NÃO feita.
- Só testado com mocks (API, Telegram, QuickChart).

## 8.11 RESULTADO DO testeapi (21/11/2026) — plano Free da API-Football
- `fixtures?league&season&date` e `injuries?...` → erro "Free plans do not have access to this season, try from 2022 to 2024". Ou seja: SEM baixas (8.5) e SEM onzes (8.8) na época atual com o plano grátis (o código falha em silêncio; o job "onze" do cron-job.org deve ser pausado).
- `fixtures?live=all` FUNCIONA (88 jogos no teste). Por isso o AO VIVO (8.10) foi reescrito: usa `fixtures?live=all` (1 pedido traz todos os jogos), `find_live` encontra o jogo pelos nomes (casa/fora e fd_casa/fd_fora), e considera o jogo terminado quando desaparece da lista 2 leituras seguidas (estado FT sintetizado, resultado = último lido). Sem `fixtures?id=`.
- Para ter baixas/onzes teria de ser plano pago da API-Football (ou outra fonte).

## 8.12 Sondagem diária que escolhe o jogo ao vivo
- Depois da mensagem das 9h, `send_poll` envia uma sondagem Telegram (sendPoll, anónima) com os 5 jogos mais "famosos" que começam daqui a >90 min (`fame_score`: clubes/seleções da lista FAMOUS ×10 + prestígio da liga + jogo equilibrado). Grava `historico/sondagem.json` (poll_id + dados de cada jogo: nomes, final 1X2, xG).
- `auto_choice(now)` (MODO=aovivo sem `JOGO`): lê os votos com `getUpdates` (allowed_updates=["poll"], sem confirmar offset → guarda o estado mais recente da sondagem; o bot não usa getUpdates para mais nada nem tem webhook), escolhe o mais votado (empate/zero votos → o mais cedo) e só arranca se o jogo começar entre −3 e +21 min (cron de 20 em 20 min).
- Disparo: job novo no cron-job.org de 15 em 15 min (11:00–21:45) para `.../workflows/aovivo.yml/dispatches` com corpo `{"ref":"main"}`. Sem jogo na janela a execução termina em segundos. `aovivo.yml` tem grupo de concorrência próprio. Manual: input `jogo` (opcional).
- Jogos só-mercado (CL/UNL) também podem ser escolhidos (sondagem guarda a probabilidade final; xG por defeito 1.4/1.1).

## 8.13 Repositório público (21/11/2026)
- O repositório `mantovunas/analista-desporto` passou a público (minutos de Actions ilimitados). Chaves só em Secrets. Recomendações de segurança aplicadas/sugeridas: aprovação obrigatória para workflows de forks, secret scanning + push protection, 2FA, token do cron-job.org fine-grained só deste repo com validade, nunca colar chaves em ficheiros.

## 8.14 Lesões da Premier League via API do Fantasy (FPL)
- O plano grátis da API-Football NÃO dá a época atual (só 2022-2024): baixas/onzes por lá não funcionam (`_AF_BLOCK` evita insistir). Para a Premier League usa-se `fpl_injuries()`: `https://fantasy.premierleague.com/api/bootstrap-static/` (pública, sem chave; não oficial/sem garantias; só testada com mocks). Conta só jogadores com >= 450 minutos; "out" = estado i/s/n com chance <= 25%; "doubt" = estado d ou chance < 100%. Nomes de equipas por `FPL_ALIAS`.
- `attach_injuries` usa FPL para PL; outras ligas só tentam API-Football (falha em silêncio no plano grátis). >= 3 baixas ("out") numa equipa baixa a confiança um nível; dúvidas são só mostradas (❓).
- Onzes iniciais (8.8): sem fonte grátis fiável; o job "onze" deve estar desligado.

## 8.15 Painel do Analista (GitHub Pages)
- `index.html` na raiz do repositório = painel estático (sem bibliotecas, gráficos em SVG próprio, claro/escuro, pensado para telemóvel). Separadores: Hoje, Desempenho (KPIs, Brier bot/modelo/mercado, acerto acumulado, calibração, duelo), Banca (banca virtual), Época (linhas semanais de título/Champions/descida a partir de `simulacao.csv`), Jogos (histórico filtrável).
- Dados: em `*.github.io` lê `https://raw.githubusercontent.com/mantovunas/analista-desporto/main/historico/{previsoes,sugestoes,simulacao}.csv` (sempre atual, não depende de o Pages reconstruir); localmente lê `historico/` relativo. Só testado com dados de teste (`painel/gen.py`) e Chromium headless.
- Ativar: Settings → Pages → Source "Deploy from a branch" → Branch `main` / `/ (root)` → Save. Endereço: `https://mantovunas.github.io/analista-desporto/`. Opcional: BotFather → /setmenubutton para abrir o painel a partir do Telegram.
- Requer repositório público (já está).

## 8.16 Radar do Golo (nome do projeto) + contas no site
- Nome escolhido pelo Martim: **Radar do Golo**. Site renovado (`index.html`): logótipo SVG, cor de marca violeta, "Jogo do dia" em destaque, separadores novos "A minha equipa" e "Grupo".
- Contas: Supabase (plano grátis), projeto `radar-do-golo`, URL `https://ivxgcrodjlmabvqiqmgf.supabase.co`; chave publishable (pública por desenho) no `index.html`. NUNCA pôr a chave `secret`/`service_role` em ficheiros do repositório. Login por email+palavra-passe (supabase-js 2.45.4 via jsDelivr).
- Tabela `public.perfis` (id = auth.users.id, nome, equipa, criado_em) com RLS: membros autenticados veem todos; cada um só cria/edita o seu (SQL em `perfis.sql`, a colar no SQL Editor do Supabase).
- Recomendado: desligar "Confirm email" (grupo fechado) e, depois de os 3 se registarem, desligar novos registos. Equipas favoritas podem no futuro ser usadas pelo bot (leitura via chave de serviço guardada como secret do GitHub).
- Testado só com um stub do Supabase (Playwright); a ligação real ainda não foi testada.
- Por fazer: renomear a assinatura do bot ("— Analista Desporto 🤖") para Radar do Golo; botão do Telegram para abrir o site.

## 8.17 Renomeação e "Como funciona"
- Assinatura das mensagens do bot: "— Radar do Golo 🎯"; a mensagem das 9h termina com ligação ao site (`SITE_URL` em bot.py = https://mantovunas.github.io/analista-desporto/).
- Site: separador "Como funciona" (FAQ). Problema em curso (22/11): ao confirmar o email, o link do Supabase abriu `mantovunas.github.io` (404) — verificar que o GitHub Pages está ativo e que o Site URL/Redirect URLs do Supabase são `https://mantovunas.github.io/analista-desporto/`; alternativa: desligar "Confirm email".

## 8.18 Sondagem: votação fecha antes do primeiro jogo
- Para evitar dois jogos ao vivo no mesmo dia (limite de 100 pedidos/dia da API-Football), `send_poll` calcula `fecha_utc` = início do 1.º jogo da sondagem − `POLL_CLOSE_BEFORE_MIN` (30 min), indica-o na pergunta ("Votação até às HH:MM") e grava-o em `sondagem.json`. `auto_choice`, a partir dessa hora, chama `stopPoll` (resultado fixo) e só arranca o jogo vencedor. Antes disto, votos tardios podiam fazer arrancar dois jogos.

## 8.19 Site sem contas (22/11/2026)
- Decisão do Martim: retirado o login/registo (Supabase deixou de ser usado; `perfis.sql` obsoleto; o projeto Supabase pode ser apagado). A equipa favorita escolhe-se num diálogo na 1.ª visita e guarda-se em `localStorage` (chaves `radar_equipa`, `radar_visto`); botão "⭐ Equipa" no cabeçalho; separador "A minha equipa" mostra próximo jogo, forma (🟩🟨🟥) e hipóteses na época (simulacao.csv). Separador "Grupo" removido. Só por dispositivo (não sincroniza).

## 8.20 Escolha de equipa por liga → clube
- O bot grava `historico/equipas.csv` (liga, equipa) a partir das equipas do modelo de cada liga (`teams_seen`, nomes da football-data.org) em cada análise das 9h. O site (`teamIndex`) usa esse ficheiro; enquanto não existir, deduz das equipas de previsoes.csv/simulacao.csv. Diálogo com duas listas (Liga → Clube), sem texto livre. Equipas CL/UNL (só mercado) não entram.

## 8.21 Ligas só com resultados (Brasileirão)
- `EXTRA_LEAGUES = {"BSA": "Brasileirão"}` (football-data.org grátis cobre 12 competições: CL, PL, PD, BL1, SA, FL1, DED, PPL, ELC, BSA, WC, EC). `extra_leagues()` grava `historico/outras_ligas.csv` (últimos 40 resultados + próximos 20 jogos) e junta as equipas a `equipas.csv`. O site mostra-as no seletor Liga → Clube e em "A minha equipa" (próximo jogo, forma, resultados; sem previsões nem odds). 2 pedidos football-data por liga extra (sleep 7s cada).
- Pesquisa: TheSportsDB grátis é demasiado limitado (listas de equipas com limite 10, eventos de liga com limite 1, eventos de equipa só em casa); outras ligas do mundo precisam de API paga.

## 8.22 Momento da viragem
- No fim do jogo ao vivo, a legenda do gráfico acrescenta "🔄 Momento da viragem": o golo que mais mexeu nas probabilidades (soma das variações de casa e fora >= 15 pontos), com o antes/depois. `swings` em `live_mode`.
- Nota: a análise das 9h só corre uma vez por dia; `workflow_dispatch` (cron-job.org ou manual) NÃO tem a guarda "já enviado hoje" (só o evento `schedule` a tem) — uma execução manual da análise reenvia tudo, incluindo nova sondagem.

## 8.23 Bot contra o grupo
- Às 9h, depois da sondagem do jogo ao vivo, `send_group_poll` envia uma 2.ª sondagem (Casa/Empate/Fora) para o jogo mais "famoso" (`fame_score`, com `final` e a >90 min) e guarda em `historico/palpite_grupo.json` (poll_id, message_id, jogo, palpite do bot e probabilidades — o bot NÃO revela o palpite).
- À noite (`results_night`) `group_duel` procura o jogo entre os resolvidos, chama `stopPoll` (devolve a contagem final dos votos, sem depender do `getUpdates`), compara a opção mais votada do grupo com o palpite do bot e acrescenta ao `historico/duelo_grupo.csv` (data, casa, fora, resultado, bot, grupo, votos, bot_ok, grupo_ok). Menos de 2 votos = não conta; empate nos votos = `empate_votos`, não conta. Mostra "🆚 BOT CONTRA O GRUPO" + placar acumulado. Votos depois do apito inicial: sistema de honra.
- Site: separador Desempenho mostra o placar (`groupDuel`, lê `duelo_grupo.csv`).

## 8.24 Notícias Gemini (experimental)
- `gemini_news(shown)`: 1 chamada ao Gemini com ferramenta `google_search` para os 3 jogos mais famosos fora da Premier League (a PL já tem lesões via FPL). Bloco "📰 NOTÍCIAS (experimental, IA)" logo a seguir à "Leitura do dia". Nunca altera probabilidades. Falha em silêncio (log) se a chave/ferramenta não funcionar; não há fallback sem pesquisa (para não inventar). Desligar: variável de ambiente `NEWS_OFF=1`. NÃO verificado em produção: o modelo `GEMINI_MODEL` pode não aceitar `google_search` no plano grátis.

## 8.25 Site: estatísticas de golos
- Separador Desempenho: cartão "⚽ Golos" (`goalsStats` em index.html) com acerto de mais/menos 2,5 golos (pO25), ambas marcam (pBTTS) e resultado exato mais provável (Poisson com xg_casa/xg_fora). Só aparece com >=10 jogos por métrica. Só site; o bot não mudou.

## 8.26 Separador "Ao vivo" no site
- `live_snapshot` (bot.py) grava `historico/aovivo.json` em cada leitura (estado, minuto, golos, prob. antes/agora, série `hist`, eventos) e faz commit+push só nas mudanças de fase/golo (início, golo, intervalo, 2.ª parte, fim: ~6 commits por jogo; `git pull --rebase --autostash` + até 3 tentativas; só quando `GITHUB_ACTIONS=true`). `aovivo.yml` passou a `permissions: contents: write`; `daily.yml` faz `git pull --rebase --autostash` antes do push.
- Site: separador "Ao vivo" (`renderAoVivo`, `loadLive`), recarrega a cada 60 s; mostra "AO VIVO" se atualizado há <20 min e não terminado, senão "último jogo seguido". Atraso do site até ~5 min (cache do raw.githubusercontent.com). Teste: `l_test.py` (mock do jogo completo).

## 8.27 Destaques da semana
- `week_highlights` (chamada em `weekly_block`, 2.as feiras): 🏅 melhor acerto (maior prob. certa), 😱 maior surpresa (resultado com menor prob., se <25%), 🎢 jogo mais louco (>=5 golos) e 🆚 placar Bot vs Grupo da semana (`duelo_grupo.csv`). Teste: `w_test.py`.

## 8.28 Site instalável (PWA)
- `manifest.webmanifest`, `icon-180.png` (iPhone), `icon-192.png`, `icon-512.png` na raiz do repositório + metas no `<head>` do index.html. No iPhone (Safari): Partilhar → "Adicionar ao ecrã principal" → abre em ecrã inteiro como app, com o ícone do Radar do Golo. Sem service worker (não funciona offline).

## 8.29 Peso do modelo adaptativo + jogos de risco
- `base_weight()/model_weight()`: o peso do modelo com 3+ casas deixou de ser fixo (0,20): lê `historico/peso_modelo.json` (`base`, limites 0,10–0,35; com 2 casas +0,15, com 1 casa +0,30). `adapt_weight(preds, now)` (chamada em `weekly_block`, 2.as feiras) procura entre 10% e 35% (passo 5) o peso com menor erro quadrático (pH/mH vs resultado) nos últimos 300 jogos e aproxima-se no máximo 5 pontos por semana; só com >=100 jogos resolvidos (antes disso só informa). Aparece no resumo semanal ("⚖️ Peso do modelo…"). Para repor: apagar `historico/peso_modelo.json`. Cuidado: com poucos jogos a sorte pesa; os limites protegem.
- Resumo das 9h: bloco "⚠️ Jogos de risco" (modelo≠mercado ≥ `DUEL_GAP`, casas a divergir ou muitas baixas; máx. 4). Cabeçalho da mensagem passou a "RADAR DO GOLO". Teste: `w_test.py`.

## 8.30 Taça de previsores + "O bot e a tua equipa"
- A sondagem "Bot contra o grupo" passou a NÃO anónima (`is_anonymous: False`) para saber quem votou em quê. À noite `read_voters` usa `getUpdates` com `offset=-100` e `poll_answer` (último voto de cada pessoa; voto retirado = sai) e grava em `historico/taca.csv` (data, uid = sha256 truncado do id Telegram, nome próprio, voto, certo). `taca_lines` mostra "🏆 TAÇA DE PREVISORES" (acertos/jogos, o Bot entra como jogador). A sondagem do jogo ao vivo continua anónima.
- PRIVACIDADE: o repositório é público e `taca.csv` guarda o nome próprio (first_name) de quem vota. Se alguém não quiser, apagar a linha/ficheiro ou remover `nome` (usar só o uid).
- Limite: `getUpdates` guarda 24 h e este modo lê as últimas 100 atualizações; um grupo grande a votar muito (várias sondagens) pode perder votos antigos.
- Site: separador "A minha equipa" tem o cartão `botVsTeam` (acertos do bot nos jogos da equipa e vezes que a equipa surpreendeu o bot).

## 8.31 Resultado exato (sextas-feiras)
- Às sextas, depois das outras sondagens, `send_exact_poll` envia uma sondagem anónima com os 4 resultados mais prováveis (Poisson, `top_scores`) + "Outro resultado" para o jogo mais famoso das próximas 48 h; guarda `historico/exato.json` (o bot escolhe o resultado mais provável). `exact_duel` (em `results_night`) resolve quando esse jogo termina (mesmo noutro dia), usa `stopPoll` para a contagem final e grava `historico/exato.csv`. Teste em `g_test.py`.

## 8.32 Linha de ontem
- `yesterday_line` acrescenta ao resumo das 9h "📈 Ontem o bot acertou X/Y (Z%)" (jogos de ontem em hora de Lisboa, resolvidos, mínimo 2). Teste em `w_test.py`.

## 8.33 Sequência de acertos
- `streak_line` (resumo da noite, `results_night`): "🔥 Sequência: N acertos seguidos (recorde!/recorde M)" quando o bot leva >=3 acertos seguidos no resultado mais provável (todos os jogos resolvidos, por ordem cronológica). Teste em `w_test.py`.

## 8.34 Direção de design do site (decisão do Martim, 22/11/2026)
- O site atual (index.html) é funcional mas o Martim não o acha bonito. Quer um REDESIGN completamente fora da caixa, espetacular e imersivo (referências: sites com tipografia gigante, objeto/herói em destaque, scroll com efeitos, estilo premium). Não são retoques: reescrever a interface (herói em ecrã inteiro, animações, modo estádio escuro, cores por equipa) mantendo os mesmos dados (CSV/JSON em historico/). Fazer só depois de o bot estar validado em produção; pedir-lhe links/capturas de referência.

- REMOVIDO (23/11, pedido do Martim): o bloco "🎲 SORTE E AZAR" (sortudos/azarados, `luck_lines`) deixou de existir; as secções anteriores que o referem estão obsoletas.

## 8.35 Redesign "Revista" — fase 1 (23/11/2026)
- Escolha do Martim: direção C2 (capa de jornal). `index.html` ganhou um bloco `<style id="mag">` (sobrepõe o CSS antigo; Playfair Display + Archivo via Google Fonts; papel #f1ede4, tinta #141210, vermelho #e4372c; modo escuro automático): cabeçalho de jornal (data + "Radar do Golo" gigante + botão da equipa na faixa de topo), separadores em maiúsculas sublinhados, cartões planos com filete preto, KPIs em serifa.
- `heroCard` passou a "capa": numeral gigante da probabilidade do resultado mais provável + "X contra Y" (sem ligaturas) + barra + legendas. Sem mudanças nos dados. Cópia anterior: `painel/index_v11_pre_redesign.html`.
- Fases seguintes: Ao vivo imersivo, A minha equipa com cores do clube, faixa a correr com "Ontem o bot acertou X/Y", animações ao scroll. Protótipos: artefacto "Radar do Golo — direções".

## 8.36 Redesign fase 2 + nomes curtos
- "A minha equipa": faixa da equipa na cor do clube (`TEAMCOL`, `teamColor`, `inkOn`, `teamBanner`; sem cor conhecida usa preto). Ao vivo: placar em serifa gigante (`.score`).
- Faixa a correr no fundo (`drawTicker`, `#ticker`): só mostra factos verdadeiros calculados dos dados: "Ontem o bot acertou X/Y" (>=2 jogos), "Sequência de N acertos" (>=3), jogo ao vivo (atualizado <20 min), nº de jogos analisados à frente. Sem itens, fica escondida.
- Nomes curtos: `ALIAS` (site) e `SHORT_ALIAS` (bot.py `short_name`): Sporting Lisbon→Sporting, SL Benfica→Benfica, Man. United, PSG, etc. Acrescentar aqui novos nomes.

## 8.37 Aparecer ao fazer scroll
- Fim do script do `index.html`: IntersectionObserver + MutationObserver dão a cartões, KPIs, capa, faixa da equipa, títulos e jogos a classe `rv` (opacity 0 + deslocamento) e `in` quando entram no ecrã. Desligado com `prefers-reduced-motion`; fallback de 2,5 s para o que já está visível. Se algo ficar invisível, apagar este bloco e o CSS `.rv`.

## 8.38 Desempenho: manchete
- `renderDesempenho` abre com `.lead`: % de acerto gigante em serifa, nº de jogos, comparação de 33% (acaso) e frase "bot vs mercado" calculada do erro de Brier (bb vs bk). Valores só dos dados reais.

## 8.39 Cartões em imagem no Telegram
- `cover_html/night_html/render_card/send_card/morning_card` (bot.py): cartão 1080×1080 "Revista" (papel, serifa, vermelho) gerado com Playwright usando o Chrome já instalado no runner (`channel="chrome"`, com fallback para o Chromium do Playwright). Às 9h envia o cartão do jogo do dia (maior probabilidade, resultado mais provável, linha de ontem) ANTES do texto; à noite o cartão de resultados (X/Y acertos + lista com ACERTOU/FALHOU + sequência) antes do resumo em texto. O texto continua a ser enviado (tem as sugestões e detalhes).
- `daily.yml` instala `playwright` (`pip install playwright || true`). Se não houver playwright/Chrome ou falhar o envio, o bot regista no log e envia só texto (nunca bloqueia a mensagem). As letras vêm do Google Fonts durante a renderização; sem rede cai em Georgia. Testes: `k_test.py`.
- Próximos cartões possíveis: Bot contra o grupo, resumo semanal, golo ao vivo.

### 8.40 Cartões por liga (substitui o "um cartão por jogo")
- Às 9h o bot envia primeiro um álbum com **um cartão por liga** (todos os jogos dessa liga: hora, "Casa vs Fora", % casa/empate/fora, mini-barra, "!" nos jogos de risco). Liga com mais de 7 jogos divide-se em "n/m". Máximo 10 cartões (`league_cards`, `league_card_html`, `ROWS_PER_CARD`).
- **No fim** chega o cartão "jogo do dia" (capa, `morning_card`). Ordem no código: `league_cards` → `morning_card`.
- Qualquer falha nas imagens → só texto, nunca bloqueia. `game_card_html` (um por jogo) ficou sem uso.

### 8.41 Só cartões + sondagens
- Se os cartões das ligas forem enviados com sucesso às 9h, a mensagem de texto grande **não** é enviada (só cartões + sondagens). Se os cartões falharem, o texto é enviado como reserva. Variável `TEXTO_TAMBEM=1` força o texto também.

### 8.42 Cartão do Gemini
- `gemini_card_html/gemini_card`: um cartão com a "Leitura do dia" e as "Notícias dos jogos (experimental)" do Gemini, enviado depois do cartão do jogo do dia. Sem Gemini/notícias, não há cartão. Não influencia probabilidades.

### 8.43 Cartão dos onzes iniciais
- `onze_card_html`: no modo `onze`, cada jogo com onzes publicados vira um cartão (duas colunas, formação, nº de mudanças/rotação). Se o cartão falhar, envia o texto antigo. Só informativo.
- `player_name`: nomes dos jogadores nos onzes: apelido com partículas (van Dijk, De Bruyne) e "Vinícius Jr." em vez de só "Júnior".

### 8.44 Noite: cartão em vez do texto
- Se o cartão dos resultados for enviado, o texto longo da noite não vai; segue só um texto curto com a banca (picks resolvidos) e os duelos Bot contra o grupo/resultado exato, se existirem. Se o cartão falhar, vai o texto completo. `TEXTO_TAMBEM=1` força ambos.

### 8.45 Cartão semanal + texto curto das manhãs
- Segundas-feiras: `weekly_card_html` (acertos/jogos em grande, favoritos claros, unidades das sugestões, destaques). Se enviado, o bloco de texto "📅 SEMANA PASSADA" é omitido.
- Com cartões das ligas enviados, o texto grande não vai, **mas o bloco `extra` (sugestões, banca, calibração) continua a ir em texto curto** — senão as sugestões desapareciam.

### 8.46 Site: Banca, Época e Jogos no estilo revista
- Cada uma ganhou um "destaque" gigante (`.lead`): Banca = unidades totais (verde/vermelho); Época = favorito e a sua % (liga/métrica escolhidas); Jogos = "acertos/total" do arquivo. Placares em serif, tabelas com cabeçalho de jornal. Backup: `index_v15_pre_pages.html`.

### 8.47 Cartão de golo, equipa favorita, nomes anónimos
- Ao vivo: cada golo envia um cartão (`goal_card_html`: placar gigante, marcador, probabilidades antes→depois; ★ se for a equipa favorita). Falha → texto antigo.
- (Removido a pedido do utilizador: aviso da equipa favorita no Telegram — o chat é partilhado com o grupo. A equipa favorita continua só no site, por telemóvel.)
- `GRUPO_ANONIMO=1`: nas sondagens, os nomes ficam "Jogador 123" (em vez do primeiro nome) em `taca.csv` e nas mensagens.

### 8.48 Cartão da noite — ajuste de tamanho
- Confirmado em produção (23:31, 24/11): o cartão chega ao Telegram. Com 8 jogos a última linha ficava cortada; agora o cartão ajusta tamanho/espacamento (até 11 jogos + "+ N JOGOS"), e o "acertou X/N" conta todos os jogos.

### 8.49 Correções após primeiros cartões reais (25/11)
- Confirmado em produção: cartões das ligas, jogo do dia e noite chegam ao Telegram.
- `aovivo.yml` não instalava o playwright → golo ao vivo saía em texto. Agora tem `pip install playwright || true`.
- Divisão de ligas com muitos jogos é equilibrada (9 jogos → 5+4, em vez de 7+2).

### 8.50 Resumo da noite: já não depende de "jogos novos"
- Problema (26–27/11): às 23:30 o bot não enviava nada se os jogos já tivessem sido resolvidos por outra execução. Agora `results_night` usa **todos os jogos terminados hoje** (data de Lisboa) e só deixa de enviar se já enviou o mesmo resumo (`historico/noite_enviada.txt` = data:nº jogos:nº sugestões). `FORCAR_NOITE=1` ignora essa trava. Escreve no log "Resultados: N jogos terminados hoje...".

### 8.51 Reserva do browser dos cartões
- 27/11: cartões das 9h vieram em texto (cartões falharam nas Actions; causa a confirmar no log, procurar "Cartões:" / "Cartão:"). Os workflows agora também correm `python -m playwright install chromium || true` para não depender só do Chrome do runner.

### 8.52 Envio dos cartões à prova de falhas de rede (27/11)
- Causa real de 27/11 (log): `Cartões da manhã falharam: ConnectionResetError` — as imagens foram geradas, mas a ligação ao Telegram foi cortada ao enviar o álbum, e todo o bloco de cartões caiu para texto.
- Agora: `_tg_photo_post` tenta 3x (espera `TG_RETRY_WAIT`, 4 s); `send_album` tenta o álbum e, se falhar, envia os cartões um a um; cada cartão da manhã (ligas, jogo do dia, semanal, Gemini) tem o seu try/except, por isso um erro num não cancela os outros.
- Gemini no mesmo log: 503 "high demand" e 429 "quota" (modelo/pesquisa Google gratuita limitada). É normal em dias de muita procura; o bot ignora e segue sem cartão do Gemini.
- A reserva `playwright install chromium` do 8.51 pode não ter sido necessária (o browser funcionou).

### 8.53 Mensagem final com o site
- No fim da manhã (depois das sondagens) o bot envia `site_promo`: uma frase criativa que roda por dia (lista `SITE_PROMOS`, 8 frases) + "Hoje há N jogos no radar" + link do site. Falha → ignorada. Para mudar/acrescentar frases basta editar `SITE_PROMOS`.

### 8.54 Site: Ao vivo, A minha equipa e Como funciona no estilo revista
- Ao vivo: placar gigante em serif ("2–1"), "● AO VIVO · 2.ª parte · 67'" e 3 colunas de probabilidades; estado vazio = título "Ao vivo" gigante. A minha equipa (sem equipa escolhida): ★ gigante + botão. Como funciona: título em serif com itálico vermelho e perguntas numeradas 01, 02… (`#como .faq`). Backup: `index_v16_pre_pages2.html`.

### 8.55 Site: "O jogo do dia" só com jogos de hoje
- `renderHoje`: a capa só escolhe entre jogos de HOJE ainda por começar (>30 min). Se hoje já não houver nenhum, mostra o melhor jogo do próximo dia com jogos, com a etiqueta "Próximo jogo em destaque · <dia>" (em vez de fingir que é o jogo do dia). Backup: `index_v17_pre_hero.html`. (O cartão do Telegram `morning_card` já só usa jogos do dia.)

### 8.56 Cartão "Saúde do bot"
- `health_card_html`: 4 números grandes (acerto %, favoritos claros, unidades das sugestões, erro Brier) + frase "bot vs mercado" + aviso de amostra (<100 jogos). Enviado na manhã depois do cartão do Gemini; se enviado, o bloco de texto "📊 DESEMPENHO DO BOT" é omitido (a banca/sugestões/resultados continuam em texto curto). Precisa de ≥5 jogos avaliados.
- A sondagem "jogo ao vivo" já fecha 30 min antes do primeiro jogo das opções (`POLL_CLOSE_BEFORE_MIN`).

### 8.57 Removido o desempenho em texto/cartão; placar ao vivo de todos os jogos
- Removidos (pedido do utilizador): o cartão "Saúde do bot" (nunca entrou em produção) e o bloco de texto "📊 DESEMPENHO DO BOT" da mensagem. Os resultados das sugestões continuam; os números continuam no site (Desempenho/Banca). Backup: `bot_before_health.py`/`bot_with_health.py`.
- Novo `MODO=placar` (`placar_mode`) + workflow `placar.yml` (cron */10 das 11h às 1h50 UTC): 1 chamada à football-data (`/v4/matches?status=IN_PLAY,PAUSED`) → `historico/placar.json` {atualizado, jogos[liga,casa,fora,golos,estado LIVE/HT,inicio_utc}`. Só inclui ligas do plano grátis. Se não há jogos e o ficheiro já estava vazio, não escreve nem faz commit.
- Site, separador Ao vivo: `loadPlacar/renderPlacar` — "● Agora a decorrer" com nº de jogos gigante e lista por liga (placar, "Em jogo/Intervalo · começou às HH:MM"). Ignora dados com mais de 25 min. O minuto exato não existe no plano grátis. Backup: `index_v18_pre_placar.html`.

### 8.58 Ao vivo "ao segundo" com minuto (ESPN, no próprio telemóvel)
- Pesquisa: a football-data grátis não dá o minuto; API-Football grátis tem só 100 pedidos/dia e a chave ficaria exposta no site; TheSportsDB livescore é pago. A API pública **não oficial** da ESPN (`site.api.espn.com/apis/site/v2/sports/soccer/<liga>/scoreboard`, sem chave, com CORS segundo as fontes consultadas) dá minuto (`status.displayClock`) e estado (`status.type.state` = pre/in/post), com cache de 1–8 s.
- Site (`loadEspn`, lista `ESPN`): enquanto o separador Ao vivo está aberto, o browser consulta 11 ligas (por.1, eng.1, eng.2, esp.1, ita.1, ger.1, fra.1, ned.1, bra.1, uefa.champions, uefa.europa) de 30 em 30 s e mostra "Agora a decorrer" com o minuto a vermelho, mais "Terminados hoje". Rodapé diz "Fonte: ESPN (não oficial)". Se a ESPN falhar/mudar, cai para `historico/placar.json` (workflow `placar.yml`, 10 em 10 min, sem minuto).
- **Não testado com a ESPN real** (o sandbox não a alcança): slugs e nomes de campos vêm de documentação de terceiros; testado só com respostas simuladas. Risco: API não oficial, pode mudar sem aviso. Backup: `index_v19_pre_espn.html`.
- Ritmo (v20): ligas com jogos a decorrer consultadas de 8 em 8 s, as restantes de 60 em 60 s (`ESPN_LIVE`, `ESPN_LAST`); o separador Ao vivo chama `refreshPlacar` de 8 em 8 s (e `refreshLive` completo de 60 em 60 s). Isto corre no browser do utilizador: não gasta tokens nem minutos do GitHub. Os dados da própria ESPN têm um atraso de segundos a ~1 min face à TV. Backup: `index_v20_pre_fast.html`.

### 8.59 Ficha do jogo (estatísticas ESPN) + exploração de APIs no GitHub
- Confirmado pelo utilizador (28/11): resultado e minuto em direto da ESPN funcionam no site.
- Ficha do jogo: tocar num jogo da lista Ao vivo (ou "Terminados hoje") abre uma folha com **Lances** (golos/cartões/substituições, `keyEvents`), **Estatísticas** (posse, remates, remates à baliza, cantos, faltas, cartões... `boxscore.teams[].statistics`) e **Onzes iniciais** (`rosters`). Endpoint: `site.api.espn.com/apis/site/v2/sports/soccer/<liga>/summary?event=<id>`; atualiza de 15 em 15 s enquanto o jogo decorre. Cada secção só aparece se a ESPN tiver dados; se não houver nenhuma, aparece "dados técnicos" com os campos recebidos (para diagnosticar). **Campos não confirmados com resposta real** (a doc consultada não os descreve) — testado só com respostas simuladas.
- GitHub/APIs exploradas: `rezarahiminia/livescoreFootball` (API aberta em worldcup26.ir; só Inglaterra e Espanha, origem dos dados não nomeada, sem garantias — não usada); `openfootball/football.json` (dados estáticos de domínio público, sem live — útil para calendários/históricos); API-Football (100 pedidos/dia, chave exposta se usada no browser); TheSportsDB (live pago); OpenLigaDB (Bundesliga, comunitária). Conclusão: ESPN continua a melhor fonte grátis para live. Backup: `index_v21_pre_ficha.html`.

### 8.60 Campo desenhado dos onze iniciais (site)
- Na Ficha do jogo (ESPN summary), "Onzes iniciais" é agora um campo desenhado: equipa da casa em cima (pontos pretos), visitante em baixo (pontos vermelhos), com número da camisola, apelido e formação (ex. 4-3-3).
- Funções em `painel/index.html`: `lineRows` (linhas a partir da formação + `formationPlace`; se faltar, agrupa por posição G/D/M/F), `pitchHtml` (desenho), `suplentes` (lista recolhível). CSS `.pitch`.
- Campos da ESPN (`rosters[].formation/roster[].starter/jersey/formationPlace/position.abbreviation/athlete.shortName`) NÃO verificados com dados reais; testado com dados simulados.

### 8.61 Avisos de golos no telemóvel (★ + Web Push + Cloudflare Worker) — ATUALIZADO 29/11/2026
- **Estado real:** a funcionar no **PC (Chrome/Edge/Firefox)**; **iPhone por confirmar** (precisa do site adicionado ao ecrã principal e aberto pelo ícone — iOS 16.4+).
- No site (separador "Ao vivo"): painel "Avisos de golos" com lista de jogos de hoje e ☆/★ ao lado de cada um (também nas linhas ao vivo e na ficha do jogo). Estrelas guardadas no browser (`rg_stars`, expiram em 36 h).
- **Ficheiros do site (raiz, NÃO há pasta `painel/`):**
  - `sw.js` — service worker, só trata eventos `push` (showNotification) e `notificationclick`.
  - `config.js` — `window.PUSH_URL = "https://radar-golo.mantovunascomercial.workers.dev"`.
  - `index.html` — `starBtn`, `enablePush` (robusto: pede permissão **primeiro**, regista SW com timeout 8 s, mostra erro por passo), `syncStars`, `renderNotif`, `initPush`.
  - `manifest.webmanifest` + ícones `maskable_icon_x180/x192/x512.png` (referenciados corretamente).
- **Cloudflare Worker (`worker/worker.js`):** plano gratuito, KV namespace `RG`, cron `* * * * *`. Rotas: `/key` (chave pública VAPID), `/sub` (regista subscrição + jogos ★), `/unsub`, `/test`, `/health`. Vigia scoreboard ESPN só dos jogos com ★ e envia: começou, golo, golo anulado, intervalo, fim. Escritas no KV só quando muda (limite 1000/dia).
- **Chaves VAPID (formato CORRETO — NÃO MEXER):**
  - Variáveis de ambiente no Worker: `VAPID_PUBLIC_KEY` (base64url raw, 65 bytes = 0x04 + x + y), `VAPID_PRIVATE_KEY` (base64url raw, 32 bytes = campo `d` do JWK), `VAPID_SUBJECT` (ex.: `mailto:...` ou URL do site).
  - O worker **não usa** biblioteca `web-push` nem importação PKCS#8 — faz a cifra Web Push (RFC 8291, aes128gcm) e a assinatura VAPID (ES256) só com `crypto.subtle` da Cloudflare.
  - Testado: cifra decifrada por receptor independente; assinatura JWT verificada.
- **O QUE NÃO FAZER (evita repetir erros passados):**
  1. ❌ Não uses a biblioteca `web-push` (não existe na Cloudflare).
  2. ❌ Não importes a chave privada como PKCS#8 (a chave é raw, não PKCS#8).
  3. ❌ Não criem ficheiros de conversão de chaves (ex.: `converter.html` — foi apagado).
  4. ❌ Não mudes o formato das variáveis `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` para JWK ou PEM.
- **Limites conhecidos:** atraso até ~1 min + latência da ESPN; jogo que vire a meia-noite pode sair da scoreboard; plano gratuito do Worker = 100.000 req/dia (suficiente).

---

## 15. Auditoria 2024-12-19

**Resumo:** 3 ALTO, 8 MÉDIO, 15 BAIXO. 6 corrigidos nesta execução.

**Principais achados:**
1. **Worker Cloudflare (ALTO ×3):** SSRF em `/sub`, CORS permissivo, `/unsub` sem validação de ownership — **ação necessária no Cloudflare Dashboard** (ver `docs/AUDITORIA.md` Bloco E).
2. **`placar.yml` cron madrugada (MÉDIO):** `*/10 0-1 * * *` UTC = 1h-2h Lisboa no verão (acorda utilizador). Solução: usar `TZ: Europe/Lisbon` ou remover cron noturno.
3. **Duplicação agendamento (MÉDIO):** cron-job.org + GitHub Actions cron ambos disparam `daily.yml`; proteção `ultimo_envio.txt` só cobre mensagem 9h, não resultados (23h30).
4. **Logos 404 em produção (BAIXO):** causa = mapeamento `ICON_ALIASES` incompleto vs ficheiros reais em `icons/clubs/` (GitHub Pages distingue maiúsculas/minúsculas).

**Corrigidos nesta execução:**
- `scripts/fetch-news.py`: IndentationError linha 641 corrigido.
- `index.html`: CSP duplicatas removidas (`img-src`, `font-src`); `connect-src` adicionado para `cdn.jsdelivr.net` e `fantasy.premierleague.com`.
- `index.html`: SRI placeholders removidos de `config.js` e `dna/style.css`.
- `.env.example`: criado com placeholders para onboarding.
- `index.html`: `escHtml()` agora escapa apóstrofo (`'`) além de `& < > "` para prevenir XSS em atributos.

**Para decidir (lista curta):**
1. Corrigir Worker (SSRF/CORS/unsub) no Cloudflare Dashboard — **ALTO**.
2. Remover/ajustar cron `0-1` do `placar.yml` — **MÉDIO**.
3. Unificar agendamento (só cron-job.org) ou adicionar proteção para modo `resultados` — **MÉDIO**.
4. Fixar versões em `requirements.txt` — **BAIXO**.
5. Completar `ICON_ALIASES` para logos — **BAIXO**.
6. Apagar ficheiros lixo (ver `docs/LIMPEZA.md`) — **BAIXO**.
