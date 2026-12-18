# Segurança — Radar do Golo

Este documento descreve a configuração de segurança esperada e o estado das alterações propostas nesta branch. Não representa uma certificação nem garante ausência de vulnerabilidades.

## Arquitetura e credenciais

### Frontend público

- `SUPABASE_URL` e a chave Supabase `anon`/publishable podem estar no frontend.
- A chave `anon` não é uma credencial administrativa. A segurança dos dados depende de RLS, grants e validação das funções RPC.
- Nunca colocar `SUPABASE_SERVICE_ROLE_KEY`, tokens privados, chaves de bots ou tokens GitHub em `config.js`, HTML, JavaScript público ou ficheiros JSON servidos pelo site.
- As passwords são geridas pelo Supabase Auth; não guardar passwords em tabelas próprias.

### GitHub Actions

Configurar os seguintes valores em **Settings → Secrets and variables → Actions → Secrets** apenas se os workflows correspondentes os utilizarem:

- `SUPABASE_SERVICE_ROLE_KEY`
- `FOOTBALL_DATA_KEY`
- `APIFOOTBALL_KEY`
- `ODDS_API_KEY`
- `TELEGRAM_TOKEN`
- `TELEGRAM_CHAT_ID`
- `GEMINI_API_KEY`
- `BZZOIRO_TOKEN`

Os workflows que precisam de credenciais Supabase devem disponibilizar a service-role key apenas ao passo Python que executa a operação, não ao job inteiro. A service-role key contorna RLS e deve ser tratada como segredo de alto impacto.

### Supabase Edge Function `delete-user`

A função requer `SUPABASE_URL` e `SUPABASE_SERVICE_ROLE_KEY` no ambiente da Edge Function. Confirma o bearer token com Supabase Auth e elimina apenas o utilizador identificado pelo token.

Depois de rever e integrar as alterações, publicar a função com o processo de deploy do projeto Supabase. Alterar este ficheiro no GitHub não publica automaticamente a função.

### Cloudflare Worker legado de ligas

O Worker em `workers/fantasy-leagues.js` requer:

- variável `SUPABASE_URL`;
- variável `SUPABASE_ANON_KEY` (chave pública anon/publishable, nunca service-role);
- binding KV `FANTASY_KV`.

O Worker valida o bearer token no Supabase e verifica a propriedade da equipa no servidor. As rotas de leitura de liga/classificação requerem que o utilizador seja membro.

**Registos antigos:** equipas criadas antes de existir `ownerId` não têm prova fiável de propriedade no KV. Não atribuir esses registos automaticamente a quem primeiro os reclamar. Devem ficar sem edição até existir um processo de migração que confirme a identidade do proprietário.

As alterações no ficheiro do Worker não o publicam automaticamente. Confirmar o processo de deploy do Worker antes de o atualizar em produção.

O Worker legado usa KV para guardar ligas. KV não fornece uma operação atómica de contador adequada a rate limiting rigoroso. **Esta versão ainda não tem rate limiting robusto por IP no Worker**; configurar Cloudflare Rate Limiting ou Durable Objects antes de expor amplamente estas rotas. O limite SQL da Fantasy é por utilizador autenticado, não por IP.

## Fantasy — migração SQL

A migração `supabase/migrations/20261218_security_hardening_fantasy.sql`:

- reforça o `search_path` das funções `SECURITY DEFINER`;
- gera novos códigos de liga a partir de UUIDs aleatórios;
- limita a 10 tentativas de entrada por utilizador em janelas de 10 minutos;
- não apaga equipas, rondas, perfis, membros ou ligas existentes.

**A migração está versionada, mas não foi executada.** Antes de a aplicar:

1. Fazer backup da base de dados.
2. Rever o SQL no projeto Supabase.
3. Confirmar que todas as funções referenciadas existem com as assinaturas indicadas.
4. Executar primeiro num projeto de teste, se disponível.
5. Depois de aplicar, testar criar liga, entrar numa liga válida, código inválido, limite de tentativas, sair de liga e classificações.

A função `fg_entrar_liga` passa a devolver um objeto JSON com a propriedade `erro` para erros de validação/limite. O frontend foi atualizado para apresentar essa mensagem.

A classificação geral pública inclui atualmente o UUID de cada utilizador no JSON, usado pelo frontend como identificador ao pedir a visualização de equipas. O UUID não é um token de autenticação, mas continua a ser um identificador pessoal pseudónimo exposto publicamente; a remoção exige adaptar o fluxo de visualização de equipas.

## Domínio, CORS e headers

A origem temporária usada pelo projeto é `https://mantovunas.github.io`. Quando o domínio mudar, atualizar de forma coordenada:

- origem permitida no Worker;
- origem permitida na Edge Function;
- CSP do frontend;
- URLs permitidos e URL de redirecionamento em Supabase Auth;
- domínios permitidos nas configurações de publicação.

CORS não é autenticação e não substitui verificação de sessão, autorização ou RLS.

O site está atualmente publicado por GitHub Pages. O ficheiro `_headers` é uma convenção de Cloudflare Pages/hosts compatíveis e **não deve ser considerado prova de que o GitHub Pages está a enviar esses headers HTTP**. A CSP colocada em meta tags é aplicada em parte, mas diretivas como `frame-ancestors` não funcionam através de meta tags. Para garantir HSTS, X-Frame-Options e CSP completa como headers HTTP, publicar atrás de uma plataforma que permita configurar headers de resposta (por exemplo, Cloudflare Pages com domínio próprio ou um proxy Cloudflare devidamente configurado) e verificar os headers efetivamente recebidos pelo browser.

## Sessões, CSRF e XSS

O frontend utiliza Supabase Auth com bearer tokens enviados em `Authorization`. Não foi implementada uma sessão BFF com cookies HttpOnly. Não afirmar que os tokens atuais são cookies HttpOnly. Com tokens disponíveis no browser, prevenção de XSS e escaping correto de dados continuam especialmente importantes.

Se o projeto migrar para autenticação baseada em cookies enviados automaticamente pelo browser, implementar proteção CSRF adequada (SameSite, validação de Origin e token CSRF) antes de ativar operações de escrita.

O frontend ainda contém scripts inline e pontos que constroem HTML com `innerHTML`; esta branch não substitui uma auditoria completa de todos esses sinks por `textContent`/DOM API. A CSP atual permite `unsafe-inline` para preservar o site e não elimina o risco de XSS. Não considerar XSS completamente resolvido até rever cada valor dinâmico e testar a política CSP sem permissões desnecessárias.

## Estado desta branch

- Alterações ainda não integradas em `main`.
- Testes automatizados do Worker adicionados à pipeline.
- A auditoria npm e os testes Playwright são executados pela pipeline do PR.
- A página `admin.html` existente é um painel de estado de leitura, acessível publicamente; `noindex` não é controlo de acesso. Não contém ações administrativas, mas também não é uma área privada. Esta branch não implementa ainda roles de administrador, rotas administrativas protegidas nem um Admin Dashboard. Antes de colocar dados sensíveis ou ações nessa página, criar autorização server-side baseada no UUID do utilizador e numa role guardada no Supabase.
- A migração SQL não foi aplicada.
- A publicação do Worker e da Edge Function não foi efetuada por esta alteração.
- A configuração real de secrets, RLS, Auth, Cloudflare e headers HTTP precisa de verificação no ambiente de produção.

Nunca publicar a service-role key, tokens privados ou credenciais em issues, commits, screenshots ou mensagens.
