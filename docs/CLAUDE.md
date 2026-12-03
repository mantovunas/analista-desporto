# Regras para trabalhar neste projeto

## 1. Idioma
**Fala sempre português de Portugal.** Usa vocabulário, ortografia e expressões de Portugal (ex.: "ecrã", "ficheiro", "rato", "telemóvel", "liga", "época", "jogo", "equipa").

## 2. Instruções para principiantes
**Dá sempre passos numerados, detalhados e em linguagem simples.** Exemplo:
1. Abre o terminal (Win+R → escreve `cmd` → Enter).
2. Vai à pasta do projeto: `cd C:\Users\marrt\Documents\analista-desporto`
3. ...

Não uses jargão técnico sem explicar. Assume que o utilizador sabe pouco de programação.

## 3. Segurança — chaves e tokens
**NUNCA mostres chaves, tokens, passwords ou secrets** em:
- Respostas no chat
- Código que escrevas
- Ficheiros que criares
- Logs ou outputs de comandos

As chaves estão nos **GitHub Secrets** (`Settings > Secrets and variables > Actions`). No código usam-se variáveis de ambiente (`os.environ["NOME_DA_CHAVE"]`).

Se o utilizador colar uma chave no chat, avisa-o para a revogar imediatamente (ex.: no @BotFather faz `/revoke`).

## 4. Estrutura do projeto
analista-desporto/
├── bot.py                    # Programa principal
├── requirements.txt          # Dependências (requests)
├── PROJETO.md                # Documentação completa (lê isto primeiro)
├── CLAUDE.md                 # Este ficheiro
├── .github/workflows/
│   ├── daily.yml             # Agendamento diário (9h Lisboa)
│   ├── aovivo.yml            # Jogo ao vivo
│   └── placar.yml            # Placar em tempo real
├── historico/                # CSVs gerados pelo bot (sugestoes.csv, previsoes.csv, etc.)
├── dados/                    # CSVs de épocas anteriores (football-data.co.uk)
└── index.html                # Site "Radar do Golo" (GitHub Pages)

## 5. Como correr o bot localmente (para testes)
1. Cria um ficheiro `.env` na raiz (nunca o commits):
   FOOTBALL_DATA_KEY=...
   ODDS_API_KEY=...
   TELEGRAM_TOKEN=...
   TELEGRAM_CHAT_ID=...
   GEMINI_API_KEY=...        # opcional
   APIFOOTBALL_KEY=...       # opcional
2. Instala dependências: `pip install -r requirements.txt`
3. Corre: `python bot.py`

## 6. Fluxo principal (resumo)
- **Todos os dias às 9h** (via GitHub Actions + cron-job.org): corre `bot.py` → envia análise para o Telegram.
- **Às 23h30** (cron-job.org): corre `bot.py` com `MODO=resultados` → envia resumo da noite.
- **Às segundas-feiras**: inclui a "Corrida da época" (simulação Monte Carlo).
- **Jogos ao vivo**: sondagem no Telegram → escolha automática → acompanha minuto a minuto (ESPN API).

## 7. APIs usadas (todas gratuitas nos planos atuais)
| API | Para quê | Limite |
|-----|----------|--------|
| football-data.org | Resultados, calendário, tabela | ~10 req/min |
| The Odds API | Odds de várias casas | ~500 créditos/mês |
| ESPN (site.api.espn.com) | Live score, minuto, estatísticas, onzes | Não oficial, sem chave |
| API-Football (opcional) | Lesões, onzes (plano grátis só até 2024) | 100 req/dia |
| Google Gemini (opcional) | Resumo + notícias | Limites gratuitos |
| Fantasy Premier League | Lesões da Premier League | Pública, sem chave |

## 8. Ficheiros de histórico importantes
- `historico/sugestoes.csv` — sugestões enviadas (estado: pendente/ganha/perdida/sem_resultado)
- `historico/previsoes.csv` — todas as previsões por jogo (para calibração)
- `historico/simulacao.csv` — probabilidades de título/Champions/descida por equipa
- `historico/ultimo_envio.txt` — data do último envio (evita duplicados)
- `historico/equipas.csv` — mapeamento liga → equipas (para o site)

## 9. Variáveis de ambiente no bot.py
FD_KEY = os.environ["FOOTBALL_DATA_KEY"]
ODDS_KEY = os.environ["ODDS_API_KEY"]
TG_TOKEN = os.environ["TELEGRAM_TOKEN"]
TG_CHAT = os.environ["TELEGRAM_CHAT_ID"]
GEMINI_KEY = os.getenv("GEMINI_API_KEY", "")
AF_KEY = os.getenv("APIFOOTBALL_KEY", "")

## 10. Regras de ouro
1. **Não prometas lucros nem acertos garantidos.** O bot dá estimativas estatísticas.
2. **Testa sempre sem dinheiro real** durante várias semanas antes de decidir.
3. **Mantém o repositório privado** se houver dados sensíveis; as chaves ficam só nos Secrets.
4. **Lê o PROJETO.md** antes de propor alterações — lá está todo o contexto, decisões passadas e código atual.
5. **Qualquer mudança no bot.py** deve ser testada localmente antes de fazer push.
6. **O site (index.html)** lê os CSVs do histórico via `raw.githubusercontent.com` — não precisa de rebuild no Pages.
7. **Nunca alteres `worker/worker.js` nem o formato das chaves VAPID** (raw base64url) sem eu pedir. A versão atual funciona (cifra RFC 8291 + JWT ES256 só com Web Crypto da Cloudflare); erros passados foram por usar `web-push` e PKCS#8 — não repitas.

## 11. Regras de trabalho
- Idioma: responde sempre em português de Portugal, linguagem simples (o utilizador é iniciante). Passos numerados.
- Nunca reescrevas ficheiros inteiros. Edita só as linhas necessárias. Antes de cada commit valida: node --check nos scripts do index.html e python -m py_compile nos .py.
- Não acrescentes funções vazias ("stubs"). Se faltar uma função, avisa o utilizador.
- Não digas "feito/✅" sem teres testado. Se não testaste, escreve "não testado".
- Nunca alteres: worker/worker.js, dados/, historico/ (dados do bot). Não alteres bot.py sem pedido explícito.
- Chaves só em variáveis de ambiente e Secrets do GitHub. Nunca em ficheiros, commits ou chat. .env fica no .gitignore.
- Tudo gratuito. Sem dependências novas sem avisar.
- Não apagues ficheiros que não criaste.
- Tarefas longas: por fases, parando no fim de cada uma à espera de "avança".
- O n8n corre só no PC do utilizador: não o uses para automações que têm de correr sozinhas (usa GitHub Actions).
- Direitos de autor: as fotos dos jogadores não são nossas. Mostrar só a partir do endereço da fonte (Bzzoiro), pequenas e para identificar jogadores, sem as guardar no repositório. Não usar ?sor=true. Sem scraping.
- Chave BZZOIRO_TOKEN: só em .env e nos Secrets do GitHub; nunca a mostres em respostas, logs ou commits.
- Visão do projeto de fotos e fantasy: docs/VISAO_FOTOS_FANTASY.md.

> **Para outra IA no futuro:** "Lê o PROJETO.md e este CLAUDE.md. Sou iniciante, falo português de Portugal. Quero [melhoria]. Dá-me passos numerados e o código completo dos ficheiros que mudarem. Não prometas resultados garantidos."

---

## Regras novas (pós-auditoria 2024-12-19)

1. **Worker Cloudflare é só leitura** — nunca alterar `worker/worker.js` localmente; dar passos para utilizador colar no Dashboard.
2. **CSP via meta tag** — GitHub Pages não permite headers HTTP; CSP só via `<meta http-equiv="Content-Security-Policy">`.
3. **SRI em ficheiros locais** — hashes variam a cada mudança; não usar placeholders. Ou calcular hash real (`openssl dgst -sha384 -binary ficheiro | openssl base64 -A`) ou omitir.
4. **`placar.yml` cron madrugada** — `*/10 0-1 * * *` UTC = 1h-2h Lisboa no verão. Usar `TZ: Europe/Lisbon` no cron ou remover.
5. **Duplicação agendamento** — cron-job.org + GitHub Actions cron ambos disparam; proteção `ultimo_envio.txt` só cobre mensagem 9h.
6. **Logos 404** — `ICON_ALIASES` deve mapear exatamente para nomes de ficheiro em `icons/clubs/` (case-sensitive no GitHub Pages).
7. **`escHtml()` deve escapar apóstrofo** — `'` → `&#39;` para prevenir XSS em atributos HTML.
8. **Limpeza só em `docs/LIMPEZA.md`** — nunca apagar ficheiros directamente; só propor.
9. **Rate limiting Bzzoiro** — frontend tem `API_RATE_LIMIT` client-side mas não persistente; `jogadores.py` tem seu próprio rate limiting server-side.
10. **`requirements.txt` versões fixadas** — usar `pacote==versão` para reprodutibilidade.