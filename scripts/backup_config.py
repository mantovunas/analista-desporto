#!/usr/bin/env python3
"""
Configuração centralizada para o sistema de backups do Radar do Golo.
"""

import os
import json
from dataclasses import dataclass, field
from typing import Optional
from pathlib import Path


@dataclass
class BackupConfig:
    """Configuração centralizada do sistema de backup."""

    # === Identificação ===
    backup_id: str = ""
    timestamp_utc: str = ""

    # === Supabase ===
    supabase_url: str = ""
    supabase_service_role_key: str = ""
    supabase_project_ref: str = ""
    supabase_access_token: str = ""

    # === Cloudflare R2 ===
    r2_endpoint: str = ""
    r2_access_key_id: str = ""
    r2_secret_access_key: str = ""
    r2_bucket_name: str = "radar-do-golo-backups"
    r2_region: str = "auto"

    # === Cloudflare Workers/KV ===
    cloudflare_api_token: str = ""
    cloudflare_account_id: str = ""
    cloudflare_zone_id: str = ""
    kv_namespace_rg: str = ""
    kv_namespace_fantasy: str = ""

    # === GitHub ===
    github_token: str = ""
    github_repo: str = "mantovunas/analista-desporto"

    # === Encriptação ===
    encryption_key: str = ""  # Base64 encoded 32-byte key
    encryption_algorithm: str = "AES-256-GCM"

    # === n8n ===
    n8n_webhook_url: str = ""

    # === Retenção ===
    retention_daily: int = 7
    retention_weekly: int = 4
    retention_monthly: int = 6

    # === Paths locais ===
    temp_dir: str = "/tmp/radar-backup"
    backup_root: str = "backups"

    # === Componentes a incluir ===
    include_postgresql: bool = True
    include_auth: bool = True
    include_storage: bool = True
    include_edge_functions: bool = True
    include_migrations: bool = True
    include_workers: bool = True
    include_github: bool = True
    include_cloudflare: bool = True
    include_n8n: bool = True

    # === Validação ===
    verify_checksums: bool = True
    test_restore: bool = False  # Só em validação semanal

    # === Notificações ===
    n8n_webhook_url: str = ""
    telegram_token: str = ""
    telegram_chat_id: str = ""

    @classmethod
    def from_env(cls) -> "BackupConfig":
        """Carrega configuração das variáveis de ambiente."""
        config = cls()

        # Supabase
        config.supabase_url = os.getenv("SUPABASE_URL", "")
        config.supabase_service_role_key = os.getenv("SUPABASE_SERVICE_ROLE_KEY", "")
        config.supabase_project_ref = os.getenv("SUPABASE_PROJECT_REF", "")
        config.supabase_access_token = os.getenv("SUPABASE_ACCESS_TOKEN", "")

        # Cloudflare R2
        config.r2_endpoint = os.getenv("R2_ENDPOINT", "")
        config.r2_access_key_id = os.getenv("R2_ACCESS_KEY_ID", "")
        config.r2_secret_access_key = os.getenv("R2_SECRET_ACCESS_KEY", "")
        config.r2_bucket_name = os.getenv("R2_BUCKET_NAME", "radar-do-golo-backups")
        config.r2_region = os.getenv("R2_REGION", "auto")

        # Cloudflare Workers/KV
        config.cloudflare_api_token = os.getenv("CLOUDFLARE_API_TOKEN", "")
        config.cloudflare_account_id = os.getenv("CLOUDFLARE_ACCOUNT_ID", "")
        config.cloudflare_zone_id = os.getenv("CLOUDFLARE_ZONE_ID", "")
        config.kv_namespace_rg = os.getenv("KV_NAMESPACE_RG", "")
        config.kv_namespace_fantasy = os.getenv("KV_NAMESPACE_FANTASY", "")

        # GitHub
        config.github_token = os.getenv("GITHUB_TOKEN", "")
        config.github_repo = os.getenv("GITHUB_REPOSITORY", "mantovunas/analista-desporto")

        # Encriptação
        config.encryption_key = os.getenv("BACKUP_ENCRYPTION_KEY", "")

        # n8n
        config.n8n_webhook_url = os.getenv("N8N_WEBHOOK_URL", "")

        # Telegram
        config.telegram_token = os.getenv("TELEGRAM_TOKEN", "")
        config.telegram_chat_id = os.getenv("TELEGRAM_CHAT_ID", "")

        # Paths
        config.temp_dir = os.getenv("BACKUP_TEMP_DIR", "/tmp/radar-backup")

        return config

    def validate(self) -> tuple[bool, list[str]]:
        """Valida se a configuração está completa."""
        errors = []

        # Obrigatórios para backup Supabase
        if self.include_postgresql:
            if not self.supabase_url:
                errors.append("SUPABASE_URL não configurado")
            if not self.supabase_service_role_key:
                errors.append("SUPABASE_SERVICE_ROLE_KEY não configurado")
            if not self.supabase_project_ref:
                errors.append("SUPABASE_PROJECT_REF não configurado")

        # Obrigatórios para R2
        if self.include_cloudflare or self.include_storage:
            if not self.r2_endpoint:
                errors.append("R2_ENDPOINT não configurado")
            if not self.r2_access_key_id:
                errors.append("R2_ACCESS_KEY_ID não configurado")
            if not self.r2_secret_access_key:
                errors.append("R2_SECRET_ACCESS_KEY não configurado")
            if not self.r2_bucket_name:
                errors.append("R2_BUCKET_NAME não configurado")

        # Encriptação
        if not self.encryption_key:
            errors.append("BACKUP_ENCRYPTION_KEY não configurado")
        else:
            # Validar se é base64 válido de 32 bytes
            try:
                import base64
                key_bytes = base64.b64decode(self.encryption_key)
                if len(key_bytes) != 32:
                    errors.append(f"BACKUP_ENCRYPTION_KEY deve ser 32 bytes (base64), tem {len(key_bytes)} bytes")
            except Exception:
                errors.append("BACKUP_ENCRYPTION_KEY deve ser base64 válido")

        # GitHub
        if not self.github_token:
            errors.append("GITHUB_TOKEN não configurado")

        return len(errors) == 0, errors

    def to_dict(self) -> dict:
        """Converte para dicionário (sem secrets)."""
        data = {}
        for key, value in self.__dict__.items():
            if "key" in key.lower() or "secret" in key.lower() or "token" in key.lower() or "password" in key.lower():
                data[key] = "***" if value else ""
            else:
                data[key] = value
        return data


# Instância global
config = BackupConfig.from_env()


if __name__ == "__main__":
    # Teste de validação
    valid, errors = config.validate()
    print(f"Configuração válida: {valid}")
    if errors:
        for err in errors:
            print(f"  ERRO: {err}")
    else:
        print("Configuração OK")
        print(json.dumps(config.to_dict(), indent=2, ensure_ascii=False))