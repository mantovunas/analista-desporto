# 📋 Manual de Disaster Recovery - Radar do Golo

> **Versão:** 1.0  
> **Data:** 2024-12-19  
> **Classificação:** Interno - Confidencial  

---

## 📋 Índice

1. [Visão Geral](#visão-geral)
2. [Cenários de Recuperação](#cenários-de-recuperação)
3. [Pré-requisitos](#pré-requisitos)
4. [Procedimento de Recuperação Completa](#procedimento-de-recuperação-completa)
5. [Recuperação Parcial](#recuperação-parcial)
3. [Validação Pós-Recuperação](#validação-pós-recuperação)
4. [Limitações e Riscos](#limitações-e-riscos)
5. [Checklist de Recuperação](#checklist-de-recuperação)

---

## 🎯 Visão Geral

Este manual descreve os procedimentos para recuperar o **Radar do Golo** a partir dos backups armazenados no **Cloudflare R2**, em caso de desastre na infraestrutura principal (Supabase, Cloudflare, GitHub).

### Objetivo de Tempo de Recuperação (RTO)
| Cenário | RTO Objetivo | RPO (Perda Máxima de Dados) |
|---------|--------------|------------------------------|
| Perda total Supabase | 2-4 horas | 24h (backup diário) |
| Perda parcial DB | 30-60 min | 24h |
| Perda Auth | 30 min | 24h |
| Perda Storage | 30-60 min | 24h |
| Perda Edge Functions | 15 min | 0 (código no Git) |
| Perda Workers | 10 min | 0 (código no Git) |
| Perda total | 2-4 horas | 24h |

### Objetivo de Ponto de Recuperação (RPO)
- **Backups diários:** 03:00 UTC → RPO máximo 24h
- **Backups semanais:** Domingos 03:00 UTC
- **Backups mensais:** Dia 1, 03:00 UTC

---

## 🎯 Cenários de Recuperação

### A. Perda Total da Base de Dados Supabase
**Causa:** Corrupção irreversível, ransomware, erro humano catastrófico  
**Componentes afetados:** PostgreSQL, Auth, Storage, Edge Functions, Realtime  
**Tempo estimado:** 2-4 horas

### B. Eliminação Acidental do Projeto Supabase
**Causa:** Erro humano, ataque, falha de billing  
**Componentes afetados:** Todo o projeto Supabase  
**Tempo estimado:** 2-4 horas (recriar projeto + restore)

### C. Perda de Acesso à Conta Supabase
**Causa:** Perda de credenciais, bloqueio de conta, disputa de propriedade  
**Componentes afetados:** Acesso ao Dashboard/CLI  
**Tempo estimado:** 1-2 horas (recuperação de conta + restore)

### D. Cloudflare R2 Disponível, Supabase Indisponível
**Causa:** Supabase offline, região AWS indisponível  
**Componentes afetados:** Supabase (DB, Auth, Storage, Functions)  
**Cloudflare R2:** ✅ Disponível  
**Tempo estimado:** 2-4 horas (recriar Supabase + restore do R2)

### E. GitHub Indisponível Temporariamente
**Causa:** GitHub indisponível, rede, manutenção  
**Impacto:** Deploy bloqueado, CI/CD parado  
**Mitigação:** Backups no R2 independentes do GitHub  
**Tempo estimado:** N/A (backup continua no R2)

### F. Migração para Outro Fornecedor PostgreSQL
**Causa:** Mudança de fornecedor, custos, requisitos técnicos  
**Destino:** Outro PostgreSQL compatível (Neon, PlanetScale, Railway, AWS RDS, self-hosted)  
**Tempo estimado:** 1-2 horas

### G. Recuperação Apenas com Backups Externos (R2)
**Causa:** Perda total de acesso a Supabase + GitHub  
**Fonte:** Apenas backups no Cloudflare R2  
**Tempo estimado:** 2-4 horas

---

## 🔧 Pré-requisitos

### Acesso Necessário
| Recurso | Credencial | Onde Obter |
|---------|------------|------------|
| Supabase CLI | `SUPABASE_ACCESS_TOKEN` | Supabase Dashboard → Settings → Access Tokens |
| Supabase Service Role | `SUPABASE_SERVICE_ROLE_KEY` | Supabase Dashboard → Settings → API |
| R2 Access Key | `R2_ACCESS_KEY_ID` | Cloudflare Dashboard → R2 → Manage R2 API Tokens |
| R2 Secret Key | `R2_SECRET_ACCESS_KEY` | Cloudflare Dashboard → R2 → Manage R2 API Tokens |
| R2 Bucket | `R2_BUCKET_NAME` | Cloudflare Dashboard → R2 |
| Cloudflare API | `CLOUDFLARE_API_TOKEN` | Cloudflare Dashboard → My Profile → API Tokens |
| GitHub Token | `GITHUB_TOKEN` | GitHub Settings → Developer Settings |
| Chave Encriptação | `BACKUP_ENCRYPTION_KEY` | Gestor de passwords |

### Ferramentas Necessárias
```bash
# Instalar ferramentas necessárias
# macOS
brew install supabase/tap/supabase awscli wrangler jq

# Linux
curl -fsSL https://supabase.com/install.sh | sh
curl "https://awscli.amazonaws.com/awscli-exe-linux-x86_64.zip" -o "awscliv2.zip"
unzip awscliv2.zip && sudo ./aws/install
npm install -g wrangler

# Verificar versões
supabase --version
aws --version
wrangler --version
jq --version
```

### Variáveis de Ambiente Necessárias
```bash
export SUPABASE_URL="https://zpxnygxrunamgubnmhwi.supabase.co"
export SUPABASE_SERVICE_ROLE_KEY="sua_chave_service_role"
export SUPABASE_PROJECT_REF="zpxnygxrunamgubnmhwi"
export SUPABASE_ACCESS_TOKEN="seu_access_token"
export R2_ENDPOINT="https://<account-id>.r2.cloudflarestorage.com"
export R2_ACCESS_KEY_ID="sua_access_key"
export R2_SECRET_ACCESS_KEY="sua_secret_key"
export R2_BUCKET_NAME="radar-do-golo-backups"
export R2_REGION="auto"
export BACKUP_ENCRYPTION_KEY="sua_chave_base64_32_bytes"
export SUPABASE_SERVICE_ROLE_KEY="sua_chave_service_role"
export SUPABASE_PROJECT_REF="zpxnygxrunamgubnmhwi"
export BACKUP_ENCRYPTION_KEY="sua_chave_base64"
```

---

## 🔄 Procedimento de Recuperação Completa

### Cenário: Perda Total do Supabase (Projeto Novo)

> **Tempo estimado:** 2-4 horas  
> **Ambiente:** Projeto Supabase novo (`radar-do-golo-recovery`)  
> **Fonte:** Backups no Cloudflare R2

---

### Passo 1: Preparar Ambiente

```bash
# 1. Criar diretório de trabalho
mkdir -p ~/radar-recovery && cd ~/radar-recovery

# 2. Configurar variáveis
export BACKUP_ID="radar-do-golo-20241219T030000Z"  # ID do backup a restaurar
export TARGET_SUPABASE_REF="novo-projeto-ref"      # Ref do novo projeto
export R2_ENDPOINT="https://<account-id>.r2.cloudflarestorage.com"
export R2_ACCESS_KEY_ID="..."
export R2_SECRET_ACCESS_KEY="..."
export R2_BUCKET_NAME="radar-do-golo-backups"
export BACKUP_ENCRYPTION_KEY="sua_chave_base64"
export SUPABASE_SERVICE_ROLE_KEY="..."
export SUPABASE_PROJECT_REF="zpxnygxrunamgubnmhwi"
export TARGET_SUPABASE_REF="novo-projeto-ref"
```

### Passo 2: Baixar Backup do R2

```bash
# Configurar AWS CLI para R2
aws configure set aws_access_key_id $R2_ACCESS_KEY_ID
aws configure set aws_secret_access_key $R2_SECRET_ACCESS_KEY
aws configure set default.region $R2_REGION
aws configure set default.s3.endpoint_url $R2_ENDPOINT

# Baixar backup
mkdir -p ~/radar-restore/$BACKUP_ID
aws s3 sync s3://$R2_BUCKET_NAME/$BACKUP_ID/ ~/radar-restore/$BACKUP_ID/ \
  --endpoint-url $R2_ENDPOINT

echo "✅ Download concluído: ~/radar-restore/$BACKUP_ID"
```

### Passo 3: Verificar Checksums

```bash
cd ~/radar-restore/$BACKUP_ID

# Verificar manifest
cat manifest.json | jq .checksums

# Verificar cada ficheiro
python3 -c "
import json, hashlib
with open('manifest.json') as f:
    manifest = json.load(f)
for path, expected in manifest['checksums'].items():
    h = hashlib.sha256()
    with open(path, 'rb') as f:
        for chunk in iter(lambda: f.read(8192), b''):
            h.update(chunk)
    actual = h.hexdigest()
    status = '✅' if actual == expected else '❌'
    print(f'{status} {path}')
    if actual != expected:
        exit(1)
print('✅ Todos os checksums conferem')
"
```

### Passo 3: Desencriptar Backup

```bash
# Instalar dependência de encriptação
pip install cryptography

# Script de desencriptação
python3 << 'EOF'
import os, sys
sys.path.insert(0, '/path/to/scripts')
from backup_encrypt import BackupEncryption

enc = BackupEncryption(os.getenv('BACKUP_ENCRYPTION_KEY'))
backup_dir = Path(os.getenv('BACKUP_DIR'))
decrypted_dir = Path(os.getenv('DECRYPTED_DIR'))
decrypted_dir.mkdir(parents=True, exist_ok=True)

for enc_file in backup_dir.rglob('*.enc'):
    rel = enc_file.relative_to(backup_dir)
    out_path = decrypted_dir / rel.with_suffix('')
    out_path.parent.mkdir(parents=True, exist_ok=True)
    print(f'Desencriptando {rel}...')
    meta = enc.decrypt_file(str(enc_file), str(out_path))
    print(f'  ✅ {meta[\"original_size\"]} bytes')

print('✅ Desencriptação completa')
EOF
```

### Passo 4: Restaurar PostgreSQL

```bash
cd ~/radar-restore/decrypted

# 1. Schema
echo "Restaurando schema..."
psql "postgresql://postgres:${SUPABASE_SERVICE_ROLE_KEY}@${TARGET_SUPABASE_REF}.supabase.co:5432/postgres" \
  -f postgresql/schema.sql

# 2. Roles
psql -h ${TARGET_SUPABASE_REF}.supabase.co -U postgres -d postgres \
  -f postgresql/roles.sql

# 3. Grants/RLS
psql -h ${TARGET_SUPABASE_REF}.supabase.co -U postgres -d postgres \
  -f postgresql/grants.sql

# 4. Dados (pode demorar)
psql -h ${TARGET_SUPABASE_REF}.supabase.co -U postgres -d postgres \
  -f postgresql/data.sql

echo "✅ PostgreSQL restaurado"
```

### Passo 5: Restaurar Auth

```bash
# Utilizadores
supabase auth import --project-ref $TARGET_SUPABASE_REF --file auth/users.json

# Custom claims (via script)
python3 << 'EOF'
import json, requests, os

with open('auth/custom_claims.json') as f:
    claims = json.load(f)

url = f"https://{TARGET_SUPABASE_REF}.supabase.co/auth/v1/admin/users"
headers = {
    "Authorization": f"Bearer {os.getenv('SUPABASE_SERVICE_ROLE_KEY')}",
    "apikey": os.getenv('SUPABASE_SERVICE_ROLE_KEY'),
    "Content-Type": "application/json"
}

for user_id, claims in claims.items():
    resp = requests.patch(f"{url}/{user_id}", 
        headers=headers, 
        json={"app_metadata": {"custom_claims": claims}},
        timeout=10)
    if resp.status_code == 200:
        print(f"✅ Claims restaurados para {user_id}")
    else:
        print(f"⚠️ Falha claims {user_id}: {resp.text}")
EOF
```

### Passo 6: Restaurar Storage

```bash
# Desencriptar tar.gz
tar_enc=storage/files.tar.gz.enc
tar_gz=/tmp/storage_files.tar.gz

# Desencriptar
python -c "
from backup_encrypt import BackupEncryption
import os
enc = BackupEncryption(os.getenv('BACKUP_ENCRYPTION_KEY'))
meta = enc.decrypt_file('$tar_enc', '$tar_gz')
print(f'Desencriptado: {meta[\"original_size\"]} bytes')
"

# Extrair
mkdir -p /tmp/storage_extract
tar -xzf /tmp/storage_files.tar.gz -C /tmp/storage_extract

# Upload para Supabase Storage
cd /tmp/storage_extract/files
for bucket_dir in */; do
    bucket=${bucket_dir%/}
    echo "Restaurando bucket: $bucket"
    for file in $(find $bucket -type f); do
        rel=${file#$bucket/}
        url="https://${SUPABASE_PROJECT_REF}.supabase.co/storage/v1/object/${bucket}/${rel}"
        curl -X POST "$url" \
          -H "Authorization: Bearer $SUPABASE_SERVICE_ROLE_KEY" \
          -H "apikey: $SUPABASE_SERVICE_ROLE_KEY" \
          --data-binary @"$file" \
          --max-time 30 -s -o /dev/null && echo "  ✅ $rel"
    done
done
```

### Passo 6: Restaurar Edge Functions

```bash
cd ~/radar-restore/decrypted/edge-functions

for fn in */; do
  fn_name=${fn%/}
  echo "Deploying $fn_name..."
  supabase functions deploy "$fn_name" \
    --project-ref $TARGET_SUPABASE_REF
done
```

### Passo 7: Restaurar Workers Cloudflare

```bash
cd ~/radar-restore/decrypted/cloudflare/workers

for config in *-wrangler.jsonc; do
  echo "Deploying $config..."
  wrangler deploy --config "$config"
done
```

### Passo 8: Restaurar Migrações

```bash
cd ~/radar-restore/decrypted/migrations

for sql in *.sql; do
  echo "Applying $sql..."
  supabase db push --file "$sql" --project-ref $TARGET_SUPABASE_REF
done
```

### Passo 9: Configurar DNS e Domínios

```bash
# Apontar domínios para novo Supabase/Cloudflare
# Cloudflare Dashboard → DNS → Atualizar CNAME/A records
# - analistadesporto.com → Cloudflare Pages
# - notifications.analistadesporto.com → Workers
# - api.analistadesporto.com → Supabase (se custom domain)
```

### Passo 10: Validar Recuperação

```bash
# 1. Health checks
curl -s https://${TARGET_SUPABASE_REF}.supabase.co/rest/v1/ | head -1

# 2. Bot Telegram
curl -X POST "https://api.telegram.org/bot$TELEGRAM_TOKEN/sendMessage" \
  -d chat_id=$TELEGRAM_CHAT_ID \
  -d text="✅ Recuperação concluída - Radar do Golo restaurado"

# 3. Dashboard Admin
# Aceder a https://mantovunas.github.io/analista-desporto/admin.html

# 4. Live Analytics
# Verificar se live analytics está a receber dados

# 5. Fantasy
# Verificar ligas, plantéis, pontuações

# 6. Bot Telegram
# Enviar /start ao bot
```

---

## 🔄 Recuperação Parcial

### Apenas Base de Dados
```bash
# Apenas restaurar PostgreSQL
cd ~/radar-restore/decrypted/postgresql
# ... executar apenas passos PostgreSQL
```

### Apenas Auth
```bash
# Restaurar apenas utilizadores e claims
supabase auth import --project-ref $TARGET_REF --file auth/users.json
# + custom claims script
```

### Apenas Storage
```bash
# Apenas restaurar ficheiros
# Desencriptar tar.gz + upload para Storage API
```

### Apenas Edge Functions
```bash
cd edge-functions
for fn in */; do
  supabase functions deploy ${fn%/} --project-ref $TARGET_REF
done
```

### Apenas Workers
```bash
cd cloudflare/workers
for config in *-wrangler.jsonc; do
  wrangler deploy --config "$config"
done
```

---

## ✅ Validação Pós-Recuperação

### Checklist Obrigatório

| Componente | Teste | Comando/Verificação | Status |
|------------|-------|---------------------|--------|
| **PostgreSQL** | Conectividade | `psql -h $REF.supabase.co -U postgres -c "SELECT 1"` | ☐ |
| **PostgreSQL** | Tabelas | `psql -c "\dt" | wc -l` | ☐ |
| **PostgreSQL** | Dados | `psql -c "SELECT count(*) FROM fg_perfis"` | ☐ |
| **Auth** | Utilizadores | `supabase auth list --project-ref $REF` | ☐ |
| **Auth** | Login teste | Login manual no dashboard | ☐ |
| **Storage** | Buckets | `supabase storage list --project-ref $REF` | ☐ |
| **Storage** | Ficheiro teste | Upload/download teste | ☐ |
| **Edge Functions** | Deploy | `supabase functions list --project-ref $REF` | ☐ |
| **Edge Functions** | Execução | `curl https://$REF.supabase.co/functions/v1/health` | ☐ |
| **Workers** | Deploy | `wrangler deployments list` | ☐ |
| **Workers** | Health | `curl https://radar-golo.mantovunascomercial.workers.dev/health` | ☐ |
| **Live Analytics** | Realtime | Abrir dashboard admin → Live Analytics | ☐ |
| **Dashboard Admin** | Login | Login admin → Dashboard carrega | ☐ |
| **Fantasy** | Dados | Verificar ligas, plantéis, rondas | ☐ |
| **Bot Telegram** | /start | Enviar /start ao bot | ☐ |
| **Bot Telegram** | Análise | Pedir análise diária | ☐ |
| **Push Notifications** | Subscrição | Subscrever jogo → receber notificação | ☐ |
| **DNS/Domínios** | Resolução | `dig analistadesporto.com` | ☐ |
| **SSL/TLS** | Certificado | `curl -I https://analistadesporto.com` | ☐ |

---

## ⚠️ Limitações e Riscos

| Componente | Limitação | Impacto | Mitigação |
|------------|-----------|---------|-----------|
| **Auth Passwords** | Não exportáveis (hash) | Utilizadores fazem reset password | Comunicar utilizadores |
| **Auth Sessions** | Tokens não exportáveis | Sessões ativas perdidas | Utilizadores fazem login novamente |
| **Supabase Secrets/Vault** | Não exportáveis via API | Secrets perdidos | Backup manual em gestor passwords |
| **GitHub Actions Secrets** | Não exportáveis via API | Secrets perdidos | Backup manual em gestor passwords |
| **Custom Claims** | Exportável mas restore manual | Script necessário | Script automatizado criado |
| **Realtime Publications** | Precisa SQL manual | Incluído em migração | ✅ Incluído |
| **RLS Policies** | Incluído em dump schema | ✅ Automático | - |
| **Storage grande volume** | Tempo de upload | Horas para TBs | Lifecycle policies R2 |
| **CSP bloqueia restore** | Baixa | Testar em DR | Testar em DR |

---

## ✅ Checklist de Recuperação

### Pré-Recuperação
- [ ] Acesso a todas as credenciais (gestor de passwords)
- [ ] Projeto Supabase DR criado (`radar-do-golo-dr-test`)
- [ ] Acesso Cloudflare R2 (keys, bucket)
- [ ] GitHub repo acessível
- [ ] n8n webhook URL configurado
- [ ] Chave de encriptação disponível

### Durante Recuperação
- [ ] Download R2 concluído
- [ ] Checksums verificados
- [ ] Ficheiros desencriptados
- [ ] PostgreSQL schema restaurado
- [ ] PostgreSQL data restaurado
- [ ] Roles/Grants restaurados
- [ ] Auth utilizadores restaurados
- [ ] Custom claims restaurados
- [ ] Storage ficheiros restaurados
- [ ] Edge Functions deployadas
- [ ] Workers deployados
- [ ] Migrações aplicadas
- [ ] DNS atualizado
- [ ] Secrets configurados (Supabase Vault, GitHub, Cloudflare)

### Pós-Recuperação
- [ ] Health checks passam
- [ ] Bot Telegram responde
- [ ] Dashboard admin carrega
- [ ] Live analytics funciona
- [ ] Fantasy funcional
- [ ] Notificações push funcionam
- [ ] Testes de integração passam

---

## 📞 Contactos de Emergência

| Serviço | Contacto | SLA |
|---------|----------|-----|
| Supabase Support | Dashboard → Support | 4h (Pro) / Best effort (Free) |
| Cloudflare Support | Dashboard → Support | 1h (Enterprise) / Best effort |
| GitHub Support | Support Portal | 8h (Team) / Best effort |
| Telegram Bot | @BotFather | Imediato |

---

## 📝 Registo de Alterações

| Data | Versão | Alterações | Autor |
|------|--------|------------|-------|
| 2024-12-19 | 1.0 | Versão inicial | Auditor |

---

## 📎 Anexos

### A. Script de Restore Automatizado
Ver `scripts/restore_backup.py` - script completo com todas as funções.

### B. Script de Backup Orquestrado
Ver `scripts/backup_orchestrator.py` - orquestrador principal.

### C. Script de Encriptação
Ver `scripts/backup_encrypt.py` - AES-256-GCM + PBKDF2.

### D. Workflow n8n Monitoring
Ver `n8n/workflows/backup-monitoring.json` - Importar no n8n.

### E. Workflows GitHub Actions
- `.github/workflows/backup.yml` - Backup diário
- `.github/workflows/backup-weekly.yml` - Backup semanal + validação
- `.github/workflows/backup-monthly.yml` - Backup mensal + validação completa
- `.github/workflows/backup-cleanup.yml` - Limpeza retenção

---

## ✅ Aprovação

| Função | Nome | Assinatura | Data |
|--------|------|------------|------|
| **CTO / Arquiteto** | | | |
| **DevOps Lead** | | | |
| **Security Officer** | | | |

---

*Documento confidencial - Não partilhar externamente*  
*Próxima revisão: 2025-03-19*