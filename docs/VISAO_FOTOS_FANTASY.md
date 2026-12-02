# VISÃO — Fotos de jogadores + Fantasy (Radar do Golo)

> Documento de referência. O Claude Code lê-o quando lhe pedem uma fase. Não é para implementar tudo de uma vez.
> Estado: decisões de produto já tomadas; os pontos marcados **[A CONFIRMAR]** dependem do que as fontes de dados permitirem.

## 1. Objetivo
Biblioteca própria de **fotografias de rosto dos jogadores** (de todas as ligas, por fases) e um **fantasy de futebol** no site, tudo gratuito, sem contas, no estilo "revista" do Radar do Golo.
Fora do âmbito por agora: **bot do Telegram** (não mexer), app nas lojas, monetização.

## 2. Princípios
- Custo zero. Sem serviços pagos nem dependências desnecessárias.
- **Direitos de autor primeiro.** As fotos pertencem aos titulares (clubes, ligas, fotógrafos). A fonte principal (Bzzoiro) só as fornece "para identificar jogadores dentro da aplicação" e diz que podem mudar ou ser removidas. Por isso: **mostrar a partir do endereço da fonte (hotlink), sem guardar as fotos no repositório**, só em tamanho pequeno ao lado do nome, sem galeria nem download. Sem scraping nem imagens de origem não autorizada. Complemento com licença clara: Wikimedia Commons (CC, com crédito em `jogadores/CREDITOS.md`). Quando não houver foto: cartão sem foto.
- **Licença da fonte (Bzzoiro):** não revender nem redistribuir os dados em bruto; não apresentar os dados como oficiais de uma liga/clube; uso comercial das imagens exige autorização dos titulares. Pôr no site uma nota: "Fotografias e emblemas pertencem aos respetivos titulares e servem apenas para identificar jogadores e equipas. Dados: Bzzoiro Sports. Para remoção, contacta ...".
- Nunca mostrar imagens partidas nem erros na consola: sempre cartão de substituição.
- Automação no **GitHub Actions** (não n8n: o n8n só corre no PC do utilizador).
- Sem base de dados: JSON/CSV no repositório. Se o tamanho crescer demais (>300 MB), parar e propor outro alojamento (ex.: Cloudflare R2/Pages) **sem o implementar**.
- Nada de contas nem dados pessoais. Para amigos: só alcunha + código da liga.
- Honestidade: dizer sempre o que ficou testado e o que não. Nunca prometer cobertura não verificada.

## 3. Pastas e ficheiros novos (não tocar nos existentes)
```
jogadores/
  jogadores.json               (id_bzzoiro, nome, posição, equipa, competição, tem_foto, data_verificacao)
  progresso.json               (onde a recolha ficou)
  resumo.json                  (totais, erros, pedidos hoje)
  CREDITOS.md                  (atribuições, se houver fotos CC)
scripts/jogadores.py
.github/workflows/jogadores.yml
fantasy/                       (dados do fantasy, se necessário)
docs/VISAO_FOTOS_FANTASY.md    (este ficheiro)
```
Não tocar em: `bot.py`, `dados/`, `historico/`, `worker/worker.js`.

## 4. Dados e fotos — fonte e recolha
- **Fonte principal: Bzzoiro Sports** (conta gratuita já criada). Base: `https://sports.bzzoiro.com/api/v2/`. Autenticação: cabeçalho `Authorization: Token <chave>`. A chave está em `BZZOIRO_TOKEN` (`.env` local e Secret do GitHub). **Nunca a escrevas em ficheiros, commits ou no chat.**
- Plano gratuito de futebol: 60+ competições, **7.500 pedidos/dia**. Usar no máximo **5.000/dia** e uma pausa curta entre pedidos (≤5 por segundo). Respeitar `429`/`Retry-After`.
- Endpoints (da documentação; **[A CONFIRMAR]** com o `openapi.json`): `GET /leagues/`, `GET /teams/?league_id=...`, `GET /teams/{id}/squad/` (plantel atual), `GET /players/{id}/`, `GET /players/{id}/stats/`.
- Foto: `https://sports.bzzoiro.com/img/player/{id}/` (sem chave). **Não usar** `?sor=true` (recortes de um pacote da comunidade, direitos duvidosos). 404 = sem foto. As imagens ficam em cache 365 dias do lado deles (podem demorar a atualizar).
- A recolha guarda só **dados** (ficheiro JSON), não fotos: por equipa, o plantel inteiro de cada vez, por ordem de ligas: Premier League → Liga Portugal → La Liga → Serie A → Bundesliga → Ligue 1 → Eredivisie → outras europeias → resto.
- `tem_foto`: verificado por um pedido leve (HEAD/GET) por jogador, repetido só de tempos a tempos (ex.: 90 dias), nunca todos de uma vez. Se falhar, manter o estado anterior.
- Sem duplicados (um registo por id). Retomar sempre de onde ficou (`progresso.json`). `concurrency` no workflow. Commit só se houver alterações.
- **Ligação ao resto do site:** o site e o bot usam nomes/ids de outras fontes (ESPN). Fazer correspondência por nome normalizado (sem acentos, minúsculas) + equipa. Se não houver correspondência segura: sem foto (cartão de substituição). **Nunca juntar a um jogador errado.**
- Plano B: API-Football (`APIFOOTBALL_KEY`, plano gratuito, as imagens não contam para a quota; termos: só "identificação e fins descritivos"; **[A CONFIRMAR]** se o plano gratuito permite a época atual).

## 5. Site — fotos
- Função única `jogadorFoto(idBzzoiro, nome, equipa)`.
- `<img loading="lazy">` com tamanho fixo (sem saltos de layout) e `onerror` que troca por cartão de substituição. Nunca imagem partida nem erro na consola.
- Substituição: iniciais ou número, cores do clube (as que o site já tem em `TEAMCOL`).
- Onde aparece: ficha do jogo (eventos, onze/campo), Fantasy, futuramente notícias.

## 6. Fantasy — decisões (MVP)
**Liga inicial:** Premier League. Depois: Liga Portugal, La Liga, Serie A, Bundesliga, Ligue 1, Eredivisie. Para cada liga acrescentada, primeiro confirmar que existe fonte gratuita de dados por jogador e qual a cobertura **[A CONFIRMAR]**.

**Equipa:** 11 titulares + capitão. Orçamento 100,0 M (preços da fonte de dados, se existirem; senão, preços próprios simples). Máx. 3 jogadores do mesmo clube. Formação livre dentro de: 1 GR, 3–5 DEF, 2–5 MED, 1–3 AVA.

**Pontos (pontuação própria, simples e visível no site):**
| Ação | Pontos |
|---|---|
| Jogar 1–59 min | 1 |
| Jogar 60+ min | 2 |
| Golo (GR/DEF) | 6 |
| Golo (MED) | 5 |
| Golo (AVA) | 4 |
| Assistência | 3 |
| Baliza a zero (GR/DEF) | 4 |
| Baliza a zero (MED) | 1 |
| 3 defesas (GR) | 1 |
| Cartão amarelo | −1 |
| Cartão vermelho | −3 |
| Autogolo | −2 |
| Penálti falhado | −2 |
Capitão: pontos a dobrar. A pontuação só se calcula com dados que a fonte realmente dê (a Bzzoiro tem `/players/{id}/stats/` e disponibilidade/lesões nos plantéis) **[A CONFIRMAR]**; o que faltar sai da tabela (não inventar).

**Guardar a equipa:** só no telemóvel (`localStorage`, dentro de try/catch). Sem login.
**Jornadas:** o utilizador monta a equipa antes do início da jornada; fica "fechada" quando o primeiro jogo começa.

**Amigos (fase posterior):** ligas privadas por código de 6 letras, alcunha livre, classificação por jornada e total. Implementar com um **Worker novo e separado** (Cloudflare Worker + KV, plano gratuito), nunca alterando `worker/worker.js`. Limitar tamanho, número de ligas e pedidos por IP. Sem emails nem dados pessoais.

## 7. Visual (estilo revista, igual ao resto do site)
Fundo creme, texto preto, vermelho de destaque, títulos em serifa grande, letras maiúsculas espaçadas nas etiquetas. Cartão de jogador: foto 96 px (ou substituição), nome em serifa, etiqueta de posição (GR/DEF/MED/AVA), clube (logo de `icons/clubs/`), preço e pontos. Funciona no telemóvel primeiro; sem scroll horizontal da página.

## 8. Fases
0. Verificar a API Bzzoiro (endpoints, campos, cobertura de fotos).
1. Teste com uma equipa (Benfica).
2. Recolha automática dos plantéis (GitHub Actions).
3. Fotos no site + cartão de substituição.
4. Fantasy MVP (Premier League, equipa local).
5. Mais ligas.
6. Amigos (Worker novo).
Cada fase termina com relatório (feito/testado/não testado) e espera por "avança".
