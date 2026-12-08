# Plano de Alterações - Fantasy & UI

## 🎯 Goal
Melhorar a experiência do utilizador no Fantasy: exigir autenticação para ligas privadas, manter sessão após registo/login, corrigir fotos dos jogadores e remover abas obsoletas.

## 🧨 Now
- Botões "Criar Liga" e "Entrar na Liga" funcionam sem conta
- Após criar conta, utilizador não fica logado visivelmente (botões "Entrar"/"Criar Conta" não desaparecem)
- Fotos dos jogadores não carregam (p.photo é null ou URL inválida)
- Abas "Team DNA" e "Como funciona" ainda estão na navegação principal

## 🛠️ Steps

### 1️⃣ **Remover abas "Team DNA" e "Como funciona"** → Remover botões do nav principal, sections HTML, e handlers de renderização (renderComo, loadDNA)

### 2️⃣ **Exigir autenticação para ligas privadas** → Modificar renderFantasyFriends para mostrar auth modal quando utilizador tenta criar/entrar na liga sem currentUser

### 3️⃣ **Corrigir estado de login pós-registo/login** → Verificar se renderFantasyAuth já faz isto (parece que sim via Supabase onAuthStateChange), mas testar se renderFantasyHub é chamado corretamente após auth

### 4️⃣ **Investigar e corrigir fotos dos jogadores** → Verificar se jogadores.json tem campo tem_foto=true, se normalizePlayer usa p.tem_foto corretamente, e se a URL da foto está correta (https://sports.bzzoiro.com/img/player/{id}/)

### 5️⃣ **Verificar integração completa** → Testar fluxo completo: registo → login → criar liga → adicionar jogadores com fotos

## 🚫 Not now
- Melhorias no cálculo de pontos fantasy
- Novas funcionalidades de ligas públicas
- Alterações no backend/Supabase