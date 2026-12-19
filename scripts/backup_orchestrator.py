#!/usr/bin/env python3
"""
Orquestrador principal do sistema de backups do Radar do Golo.
Coordena backup de Supabase, Cloudflare, GitHub, n8n e upload para R2.
"""

import os
import sys
import json
import hashlib
import subprocess
import tempfile
import shutil
import argparse
import logging
from datetime import datetime, timezone
from pathlib import Path
from typing import Dict, Any, Optional, List
from dataclasses import dataclass, asdict
import traceback

# Imports locais
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from backup_config import config, BackupConfig
from backup_encrypt import BackupEncryption, generate_encryption_key

# Configurar logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s [%(levelname)s] %(name)s: %(message)s',
    handlers=[
        logging.StreamHandler(sys.stdout),
        logging.FileHandler('/tmp/radar-backup.log')
    ]
)
logger = logging.getLogger("backup-orchestrator")


@dataclass
class BackupComponentResult:
    """Resultado de um componente de backup."""
    name: str
    success: bool
    size_bytes: int = 0
    files: int = 0
    duration_seconds: float = 0.0
    error: Optional[str] = None
    checksums: Dict[str, str] = field(default_factory=dict)
    metadata: Dict[str, Any] = field(default_factory=dict)


@dataclass
class BackupManifest:
    """Manifest completo do backup."""
    backup_id: str
    timestamp_utc: str
    version: str = "1.0"
    status: str = "in_progress"
    components: List[Dict] = field(default_factory=list)
    total_size_bytes: int = 0
    total_files: int = 0
    duration_seconds: float = 0.0
    encryption: Dict = field(default_factory=dict)
    retention: Dict = field(default_factory=dict)
    supabase: Dict = field(default_factory=dict)
    validation: Dict = field(default_factory=dict)
    errors: List[str] = field(default_factory=list)
    warnings: List[str] = field(default_factory=list)
    checksums: Dict[str, str] = field(default_factory=dict)

    def to_dict(self) -> dict:
        return asdict(self)

    def add_component(self, result: BackupComponentResult):
        self.components.append({
            "name": result.name,
            "success": result.success,
            "size_bytes": result.size_bytes,
            "files": result.files,
            "duration_seconds": result.duration_seconds,
            "error": result.error,
            "checksums": result.checksums,
            "metadata": result.metadata
        })
        if result.success:
            self.total_size_bytes += result.size_bytes
            self.total_files += result.files
        if result.error:
            self.errors.append(f"{result.name}: {result.error}")


class BackupOrchestrator:
    """Orquestrador principal do sistema de backup."""

    def __init__(self, config: BackupConfig):
        self.config = config
        self.encryption = BackupEncryption(config.encryption_key)
        self.backup_id = ""
        self.manifest = None
        self.temp_dir = Path(config.temp_dir)
        self.backup_root = Path(config.backup_root)
        self.start_time = datetime.now(timezone.utc)

        # Criar diretórios
        self.temp_dir.mkdir(parents=True, exist_ok=True)
        self.backup_root.mkdir(parents=True, exist_ok=True)

    def generate_backup_id(self) -> str:
        """Gera ID único para o backup."""
        timestamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
        self.backup_id = f"radar-do-golo-{timestamp}"
        return self.backup_id

    def run_backup(self, backup_type: str = "daily") -> BackupManifest:
        """Executa backup completo."""
        self.generate_backup_id()
        logger.info(f"=== Iniciando backup {self.backup_id} (tipo: {backup_type}) ===")

        self.manifest = BackupManifest(
            backup_id=self.backup_id,
            timestamp_utc=self.start_time.isoformat(),
            retention={
                "daily": self.config.retention_daily,
                "weekly": self.config.retention_weekly,
                "monthly": self.config.retention_monthly
            },
            encryption={
                "algorithm": "AES-256-GCM",
                "key_derivation": "PBKDF2-HMAC-SHA256",
                "iterations": 100000
            },
            supabase={
                "project_ref": self.config.supabase_project_ref,
                "region": "eu-west-1"
            }
        )

        # Preparar diretório temporário do backup
        backup_dir = self.temp_dir / self.backup_id
        backup_dir.mkdir(parents=True, exist_ok=True)

        try:
            # === 1. Backup Supabase ===
            if self.config.include_postgresql or self.config.include_auth or self.config.include_storage:
                self._backup_supabase()

            # === 2. Backup Cloudflare ===
            if self.config.include_cloudflare or self.config.include_workers:
                self._backup_cloudflare()

            # === 3. Backup GitHub ===
            if self.config.include_github:
                self._backup_github()

            # === 4. Backup n8n ===
            if self.config.include_n8n:
                self._backup_n8n()

            # === 4. Criar manifest ===
            self._finalize_manifest()

            # === 5. Encriptar manifest ===
            self._encrypt_manifest()

            # === 6. Upload para R2 ===
            self._upload_to_r2()

            # === 7. Notificar n8n ===
            self._notify_n8n()

            self.manifest.status = "success"
            logger.info(f"=== Backup {self.backup_id} concluído com sucesso ===")

        except Exception as e:
            logger.exception(f"Erro no backup: {e}")
            self.manifest.status = "failed"
            self.manifest.errors.append(str(e))
            self._notify_n8n(error=str(e))
            raise
        finally:
            # Limpar diretório temporário
            try:
                shutil.rmtree(backup_dir, ignore_errors=True)
            except Exception:
                pass

        return self.manifest

    def _backup_supabase(self):
        """Executa backup do Supabase (PostgreSQL, Auth, Storage, Edge Functions)."""
        logger.info("--- Iniciando backup Supabase ---")

        # PostgreSQL dump
        if self.config.include_postgresql:
            self._dump_postgresql()

        # Auth export
        if self.config.include_auth:
            self._export_auth()

        # Storage files
        if self.config.include_storage:
            self._backup_storage()

        # Edge Functions
        if self.config.include_edge_functions:
            self._backup_edge_functions()

        # Migrations
        if self.config.include_migrations:
            self._backup_migrations()

    def _dump_postgresql(self):
        """Faz dump do PostgreSQL via supabase CLI."""
        logger.info("Dumping PostgreSQL...")
        start = datetime.now(timezone.utc)

        backup_dir = self.temp_dir / self.backup_id / "postgresql"
        backup_dir.mkdir(parents=True, exist_ok=True)

        # Schema only
        schema_file = backup_dir / "schema.sql"
        result = subprocess.run([
            "supabase", "db", "dump",
            "--schema", "public",
            "--file", str(schema_file),
            "--project-ref", self.config.supabase_project_ref
        ], capture_output=True, text=True, timeout=300)

        if result.returncode != 0:
            raise RuntimeError(f"pg_dump schema falhou: {result.stderr}")

        # Data only
        data_file = backup_dir / "data.sql"
        result = subprocess.run([
            "supabase", "db", "dump",
            "--data-only",
            "--file", str(data_file),
            "--project-ref", self.config.supabase_project_ref
        ], capture_output=True, text=True, timeout=600)

        if result.returncode != 0:
            raise RuntimeError(f"pg_dump data falhou: {result.stderr}")

        # Roles
        roles_file = backup_dir / "roles.sql"
        result = subprocess.run([
            "supabase", "db", "dump",
            "--roles-only",
            "--file", str(roles_file),
            "--project-ref", self.config.supabase_project_ref
        ], capture_output=True, text=True, timeout=60)

        if result.returncode != 0:
            logger.warning(f"pg_dump roles falhou: {result.stderr}")

        # Grants/RLS
        grants_file = backup_dir / "grants.sql"
        result = subprocess.run([
            "supabase", "db", "dump",
            "--grants-only",
            "--file", str(grants_file),
            "--project-ref", self.config.supabase_project_ref
        ], capture_output=True, text=True, timeout=60)

        if result.returncode != 0:
            logger.warning(f"pg_dump grants falhou: {result.stderr}")

        # Encriptar ficheiros
        checksums = {}
        for f in ["schema.sql", "data.sql", "roles.sql", "grants.sql"]:
            fpath = backup_dir / f
            if fpath.exists():
                enc_path = backup_dir / f"{f}.enc"
                meta = self.encryption.encrypt_file(str(fpath), str(enc_path), {"type": "postgresql", "component": f})
                checksums[f] = meta["encrypted_checksum"]
                # Remover original
                os.remove(fpath)

        duration = (datetime.now(timezone.utc) - start).total_seconds()
        size = sum((backup_dir / f"{f}.enc").stat().st_size for f in ["schema.sql", "data.sql", "roles.sql", "grants.sql"] if (backup_dir / f"{f}.enc").exists())

        self.manifest.add_component(BackupComponentResult(
            name="postgresql",
            success=True,
            size_bytes=size,
            files=4,
            duration_seconds=duration,
            checksums=checksums,
            metadata={"tables": "public schema"}
        ))
        logger.info(f"PostgreSQL dump concluído: {size} bytes em {duration:.1f}s")

    def _export_auth(self):
        """Exporta utilizadores e configuração de Auth."""
        logger.info("Exportando Auth...")
        start = datetime.now(timezone.utc)

        backup_dir = self.temp_dir / self.backup_id / "auth"
        backup_dir.mkdir(parents=True, exist_ok=True)

        # Usar Supabase CLI para exportar utilizadores
        users_file = backup_dir / "users.json"
        result = subprocess.run([
            "supabase", "auth", "export",
            "--project-ref", self.config.supabase_project_ref
        ], capture_output=True, text=True, timeout=120)

        if result.returncode != 0:
            raise RuntimeError(f"Auth export falhou: {result.stderr}")

        users_data = json.loads(result.stdout)
        with open(users_file, 'w') as f:
            json.dump(users_data, f, indent=2)

        # Exportar custom claims (via API)
        claims_file = backup_dir / "custom_claims.json"
        try:
            import requests
            url = f"https://{self.config.supabase_project_ref}.supabase.co/auth/v1/admin/users"
            headers = {
                "Authorization": f"Bearer {self.config.supabase_service_role_key}",
                "apikey": self.config.supabase_service_role_key
            }
            resp = requests.get(url, headers=headers, timeout=30)
            if resp.status_code == 200:
                users = resp.json().get("users", [])
                claims_data = {}
                for user in users:
                    if user.get("app_metadata", {}).get("custom_claims"):
                        claims_data[user["id"]] = user["app_metadata"]["custom_claims"]
                with open(claims_file, 'w') as f:
                    json.dump(claims_data, f, indent=2)
        except Exception as e:
            logger.warning(f"Não foi possível exportar custom claims: {e}")

        # Identities
        identities_file = backup_dir / "identities.json"
        try:
            resp = requests.get(
                f"https://{self.config.supabase_project_ref}.supabase.co/auth/v1/admin/users",
                headers={
                    "Authorization": f"Bearer {self.config.supabase_service_role_key}",
                    "apikey": self.config.supabase_service_role_key
                },
                timeout=30
            )
            if resp.status_code == 200:
                with open(identities_file, 'w') as f:
                    json.dump(resp.json(), f, indent=2)
        except Exception as e:
            logger.warning(f"Não foi possível exportar identities: {e}")

        # Encriptar
        checksums = {}
        for f in ["users.json", "custom_claims.json", "identities.json"]:
            fpath = backup_dir / f
            if fpath.exists():
                enc_path = backup_dir / f"{f}.enc"
                meta = self.encryption.encrypt_file(str(fpath), str(enc_path), {"type": "auth", "component": f})
                checksums[f] = meta["encrypted_checksum"]
                os.remove(fpath)

        duration = (datetime.now(timezone.utc) - start).total_seconds()
        size = sum((backup_dir / f"{f}.enc").stat().st_size for f in ["users.json", "custom_claims.json", "identities.json"] if (backup_dir / f"{f}.enc").exists())

        self.manifest.add_component(BackupComponentResult(
            name="auth",
            success=True,
            size_bytes=size,
            files=len(checksums),
            duration_seconds=duration,
            checksums=checksums,
            metadata={"users_count": len(users_data.get("users", [])) if 'users_data' in locals() else 0}
        ))
        logger.info(f"Auth export concluído: {size} bytes em {duration:.1f}s")

    def _backup_storage(self):
        """Backup dos ficheiros do Supabase Storage."""
        logger.info("Backup Storage...")
        start = datetime.now(timezone.utc)

        backup_dir = self.temp_dir / self.backup_id / "storage"
        backup_dir.mkdir(parents=True, exist_ok=True)

        # Listar buckets
        try:
            import requests
            url = f"https://{self.config.supabase_project_ref}.supabase.co/storage/v1/bucket"
            headers = {
                "Authorization": f"Bearer {self.config.supabase_service_role_key}",
                "apikey": self.config.supabase_service_role_key
            }
            resp = requests.get(url, headers=headers, timeout=30)
            if resp.status_code != 200:
                logger.warning(f"Não foi possível listar buckets: {resp.status_code}")
                return

            buckets = resp.json()
            metadata = {"buckets": []}
            total_size = 0
            total_files = 0

            for bucket in buckets:
                bucket_name = bucket["name"]
                logger.info(f"  Backup bucket: {bucket_name}")

                # Listar objetos
                list_url = f"https://{self.config.supabase_project_ref}.supabase.co/storage/v1/object/list/{bucket_name}"
                list_resp = requests.post(list_url, headers=headers, json={"limit": 1000}, timeout=30)
                if list_resp.status_code != 200:
                    logger.warning(f"Falha ao listar objetos de {bucket_name}")
                    continue

                objects = list_resp.json()
                bucket_dir = Path(self.temp_dir) / self.backup_id / "storage" / "files" / bucket_name
                bucket_dir.mkdir(parents=True, exist_ok=True)

                bucket_metadata = {"name": bucket_name, "files": []}

                for obj in objects:
                    obj_name = obj["name"]
                    # Download
                    dl_url = f"https://{self.config.supabase_project_ref}.supabase.co/storage/v1/object/{bucket_name}/{obj_name}"
                    dl_resp = requests.get(dl_url, headers=headers, timeout=60, stream=True)
                    if dl_resp.status_code == 200:
                        obj_path = bucket_dir / obj_name
                        obj_path.parent.mkdir(parents=True, exist_ok=True)
                        with open(obj_path, 'wb') as f:
                            for chunk in dl_resp.iter_content(chunk_size=8192):
                                f.write(chunk)

                        bucket_metadata["files"].append({
                            "name": obj_name,
                            "size": obj.get("metadata", {}).get("size", 0),
                            "mimetype": obj.get("metadata", {}).get("mimetype", ""),
                            "etag": obj.get("etag", ""),
                            "last_modified": obj.get("updated_at", "")
                        })
                        total_size += obj.get("metadata", {}).get("size", 0)
                        total_files += 1
                    else:
                        logger.warning(f"Falha download {bucket_name}/{obj_name}: {dl_resp.status_code}")

                metadata["buckets"].append(bucket_metadata)

            # Guardar metadata
            metadata_file = Path(self.temp_dir) / self.backup_id / "storage" / "metadata.json"
            with open(metadata_file, 'w') as f:
                json.dump(metadata, f, indent=2)

            # Criar tar.gz dos ficheiros
            files_dir = Path(self.temp_dir) / self.backup_id / "storage" / "files"
            tar_path = Path(self.temp_dir) / self.backup_id / "storage" / "files.tar.gz"

            import tarfile
            with tarfile.open(tar_path, "w:gz") as tar:
                tar.add(files_dir, arcname="files")

            # Encriptar tar.gz
            enc_path = Path(str(tar_path) + ".enc")
            meta = self.encryption.encrypt_file(str(tar_path), str(enc_path), {"type": "storage", "component": "files"})
            os.remove(tar_path)
            os.remove(metadata_file)
            shutil.rmtree(files_dir, ignore_errors=True)

            duration = (datetime.now(timezone.utc) - start).total_seconds()
            size = enc_path.stat().st_size

            self.manifest.add_component(BackupComponentResult(
                name="storage",
                success=True,
                size_bytes=size,
                files=1,  # ficheiro tar.gz único
                duration_seconds=duration,
                checksums={"files.tar.gz.enc": meta["encrypted_checksum"]},
                metadata={"buckets_count": len(metadata["buckets"]), "total_files": total_files}
            ))
            logger.info(f"Storage backup concluído: {size} bytes em {duration:.1f}s")

        except Exception as e:
            logger.error(f"Erro no backup storage: {e}")
            self.manifest.add_component(BackupComponentResult(
                name="storage",
                success=False,
                error=str(e)
            ))

    def _backup_edge_functions(self):
        """Backup das Edge Functions (código + config)."""
        logger.info("Backup Edge Functions...")
        start = datetime.now(timezone.utc)

        backup_dir = self.temp_dir / self.backup_id / "edge-functions"
        backup_dir.mkdir(parents=True, exist_ok=True)

        # O código está no repo em supabase/functions/
        functions_dir = Path("supabase/functions")
        if not functions_dir.exists():
            logger.warning("Diretório supabase/functions não encontrado")
            return

        # Copiar todas as funções
        for fn_dir in functions_dir.iterdir():
            if fn_dir.is_dir() and not fn_dir.name.startswith("."):
                dest = backup_dir / fn_dir.name
                shutil.copytree(fn_dir, dest, ignore=shutil.ignore_patterns("*.pyc", "__pycache__", ".git"))

        # Criar tar.gz
        tar_path = Path(self.temp_dir) / self.backup_id / "edge-functions.tar.gz"
        import tarfile
        with tarfile.open(tar_path, "w:gz") as tar:
            tar.add(backup_dir, arcname="edge-functions")

        # Encriptar
        enc_path = Path(str(tar_path) + ".enc")
        meta = self.encryption.encrypt_file(str(tar_path), str(enc_path), {"type": "edge-functions"})
        os.remove(tar_path)
        shutil.rmtree(backup_dir, ignore_errors=True)

        duration = (datetime.now(timezone.utc) - start).total_seconds()
        size = enc_path.stat().st_size

        self.manifest.add_component(BackupComponentResult(
            name="edge-functions",
            success=True,
            size_bytes=size,
            files=1,
            duration_seconds=duration,
            checksums={"edge-functions.tar.gz.enc": meta["encrypted_checksum"]},
            metadata={"functions_count": len(list(Path("supabase/functions").iterdir()))}
        ))
        logger.info(f"Edge Functions backup concluído: {size} bytes")

    def _backup_migrations(self):
        """Backup das migrações SQL."""
        logger.info("Backup Migrations...")

        backup_dir = self.temp_dir / self.backup_id / "migrations"
        backup_dir.mkdir(parents=True, exist_ok=True)

        # Copiar migrações
        migrations_dir = Path("supabase/migrations")
        if migrations_dir.exists():
            for sql_file in migrations_dir.glob("*.sql"):
                shutil.copy2(sql_file, backup_dir / sql_file.name)

        # Tar + encriptar
        tar_path = Path(self.temp_dir) / self.backup_id / "migrations.tar.gz"
        import tarfile
        with tarfile.open(tar_path, "w:gz") as tar:
            tar.add(backup_dir, arcname="migrations")

        enc_path = Path(str(tar_path) + ".enc")
        meta = self.encryption.encrypt_file(str(tar_path), str(enc_path), {"type": "migrations"})
        os.remove(tar_path)
        shutil.rmtree(backup_dir, ignore_errors=True)

        size = enc_path.stat().st_size
        self.manifest.add_component(BackupComponentResult(
            name="migrations",
            success=True,
            size_bytes=size,
            files=1,
            checksums={"migrations.tar.gz.enc": meta["encrypted_checksum"]}
        ))

    def _backup_cloudflare(self):
        """Backup Cloudflare (Workers, KV, config)."""
        logger.info("--- Iniciando backup Cloudflare ---")

        backup_dir = self.temp_dir / self.backup_id / "cloudflare"
        backup_dir.mkdir(parents=True, exist_ok=True)

        # Workers scripts
        workers_dir = backup_dir / "workers"
        workers_dir.mkdir(parents=True, exist_ok=True)

        # radar-golo worker
        if Path("worker/worker.js").exists():
            shutil.copy2("worker/worker.js", workers_dir / "radar-golo.js")
        if Path("worker/wrangler.jsonc").exists():
            shutil.copy2("worker/wrangler.jsonc", workers_dir / "radar-golo-wrangler.jsonc")

        # fantasy worker
        if Path("workers/fantasy-leagues.js").exists():
            shutil.copy2("workers/fantasy-leagues.js", workers_dir / "fantasy-leagues.js")
        if Path("workers/fantasy-leagues.wrangler.jsonc").exists():
            shutil.copy2("workers/fantasy-leagues.wrangler.jsonc", workers_dir / "fantasy-leagues-wrangler.jsonc")

        # KV export
        kv_dir = backup_dir / "kv"
        kv_dir.mkdir(parents=True, exist_ok=True)

        try:
            # KV RG
            result = subprocess.run([
                "wrangler", "kv:bulk", "get", "--namespace-id", self.config.kv_namespace_rg
            ], capture_output=True, text=True, timeout=120)
            if result.returncode == 0:
                with open(kv_dir / "rg-kv.json", 'w') as f:
                    f.write(result.stdout)

            # KV Fantasy
            result = subprocess.run([
                "wrangler", "kv:bulk", "get", "--namespace-id", self.config.kv_namespace_fantasy
            ], capture_output=True, text=True, timeout=120)
            if result.returncode == 0:
                with open(kv_dir / "fantasy-kv.json", 'w') as f:
                    f.write(result.stdout)
        except Exception as e:
            logger.warning(f"Falha ao exportar KV: {e}")

        # Config Cloudflare
        cloudflare_config = {
            "workers": {
                "radar-golo": {"script": "worker/worker.js", "config": "worker/wrangler.jsonc"},
                "radar-golo-fantasy": {"script": "workers/fantasy-leagues.js", "config": "workers/fantasy-leagues.wrangler.jsonc"}
            },
            "kv_namespaces": {
                "rg": self.config.kv_namespace_rg,
                "fantasy": self.config.kv_namespace_fantasy
            },
            "routes": {
                "radar-golo": ["radar-golo.mantovunascomercial.workers.dev/*", "notifications.analistadesporto.com/*"],
                "fantasy": ["radar-golo-fantasy.mantovunascomercial.workers.dev/*", "fantasy.analistadesporto.com/*"]
            }
        }

        with open(backup_dir / "cloudflare-config.json", 'w') as f:
            json.dump(cloudflare_config, f, indent=2)

        # Tar + encriptar
        tar_path = Path(self.temp_dir) / self.backup_id / "cloudflare.tar.gz"
        import tarfile
        with tarfile.open(tar_path, "w:gz") as tar:
            tar.add(backup_dir, arcname="cloudflare")

        enc_path = Path(str(tar_path) + ".enc")
        meta = self.encryption.encrypt_file(str(tar_path), str(enc_path), {"type": "cloudflare"})
        os.remove(tar_path)
        shutil.rmtree(backup_dir, ignore_errors=True)

        size = enc_path.stat().st_size
        self.manifest.add_component(BackupComponentResult(
            name="cloudflare",
            success=True,
            size_bytes=size,
            files=1,
            checksums={"cloudflare.tar.gz.enc": meta["encrypted_checksum"]}
        ))

    def _backup_github(self):
        """Backup do repositório GitHub (bundle + secrets list)."""
        logger.info("--- Iniciando backup GitHub ---")
        start = datetime.now(timezone.utc)

        backup_dir = self.temp_dir / self.backup_id / "github"
        backup_dir.mkdir(parents=True, exist_ok=True)

        # Git bundle (histórico completo)
        bundle_path = backup_dir / "repo.bundle"
        result = subprocess.run([
            "git", "bundle", "create", str(bundle_path), "--all"
        ], capture_output=True, text=True, timeout=120, cwd=".")

        if result.returncode != 0:
            raise RuntimeError(f"Git bundle falhou: {result.stderr}")

        # Lista de secrets (sem valores)
        secrets_list = {
            "secrets": [
                "FOOTBALL_DATA_KEY", "ODDS_API_KEY", "TELEGRAM_TOKEN",
                "TELEGRAM_CHAT_ID", "GEMINI_API_KEY", "APIFOOTBALL_KEY",
                "OPENROUTER_API_KEY", "GITHUB_TOKEN", "N8N_WEBHOOK_URL",
                "SUPABASE_SERVICE_ROLE_KEY", "SUPABASE_ACCESS_TOKEN",
                "SUPABASE_PROJECT_REF", "CLOUDFLARE_API_TOKEN",
                "CLOUDFLARE_ACCOUNT_ID", "CLOUDFLARE_ZONE_ID",
                "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY", "R2_BUCKET_NAME",
                "R2_ENDPOINT", "VAPID_PUBLIC_KEY", "VAPID_PRIVATE_KEY",
                "VAPID_SUBJECT", "N8N_WEBHOOK_URL", "N8N_ENCRYPTION_KEY"
            ]
        }

        with open(backup_dir / "github-secrets-list.json", 'w') as f:
            json.dump(secrets_list, f, indent=2)

        # Workflows
        workflows_dir = backup_dir / "workflows"
        shutil.copytree(".github/workflows", workflows_dir)

        # Tar + encriptar
        tar_path = Path(self.temp_dir) / self.backup_id / "github.tar.gz"
        import tarfile
        with tarfile.open(tar_path, "w:gz") as tar:
            tar.add(backup_dir, arcname="github")

        enc_path = Path(str(tar_path) + ".enc")
        meta = self.encryption.encrypt_file(str(tar_path), str(enc_path), {"type": "github"})
        os.remove(tar_path)
        shutil.rmtree(backup_dir, ignore_errors=True)

        duration = (datetime.now(timezone.utc) - start).total_seconds()
        size = enc_path.stat().st_size

        self.manifest.add_component(BackupComponentResult(
            name="github",
            success=True,
            size_bytes=size,
            files=1,
            duration_seconds=duration,
            checksums={"github.tar.gz.enc": meta["encrypted_checksum"]},
            metadata={"bundle_size": Path(bundle_path).stat().st_size if Path(bundle_path).exists() else 0}
        ))

    def _backup_n8n(self):
        """Backup do volume n8n (se existir)."""
        logger.info("--- Backup n8n ---")
        start = datetime.now(timezone.utc)

        n8n_data_path = Path("n8n-data")
        if not n8n_data_path.exists():
            logger.info("n8n-data não existe, a saltar")
            self.manifest.add_component(BackupComponentResult(
                name="n8n",
                success=True,
                size_bytes=0,
                files=0,
                metadata={"note": "n8n-data não existe"}
            ))
            return

        backup_dir = self.temp_dir / self.backup_id / "n8n"
        backup_dir.mkdir(parents=True, exist_ok=True)

        # Copiar volume
        shutil.copytree(n8n_data_path, backup_dir / "n8n-data")

        # Tar + encriptar
        tar_path = Path(self.temp_dir) / self.backup_id / "n8n.tar.gz"
        import tarfile
        with tarfile.open(tar_path, "w:gz") as tar:
            tar.add(backup_dir, arcname="n8n")

        enc_path = Path(str(tar_path) + ".enc")
        meta = self.encryption.encrypt_file(str(tar_path), str(enc_path), {"type": "n8n"})
        os.remove(tar_path)
        shutil.rmtree(backup_dir, ignore_errors=True)

        duration = (datetime.now(timezone.utc) - start).total_seconds()
        size = enc_path.stat().st_size

        self.manifest.add_component(BackupComponentResult(
            name="n8n",
            success=True,
            size_bytes=size,
            files=1,
            duration_seconds=duration,
            checksums={"n8n.tar.gz.enc": meta["encrypted_checksum"]}
        ))

    def _finalize_manifest(self):
        """Finaliza o manifest com checksums globais."""
        logger.info("Finalizando manifest...")

        # Calcular checksums de todos os ficheiros .enc
        backup_dir = self.temp_dir / self.backup_id
        all_checksums = {}

        for enc_file in backup_dir.rglob("*.enc"):
            rel_path = enc_file.relative_to(backup_dir)
            sha256 = hashlib.sha256()
            with open(enc_file, 'rb') as f:
                for chunk in iter(lambda: f.read(8192), b''):
                    sha256.update(chunk)
            all_checksums[str(rel_path)] = sha256.hexdigest()

        self.manifest.checksums = all_checksums

        # Guardar manifest
        manifest_file = self.temp_dir / self.backup_id / "manifest.json"
        with open(manifest_file, 'w') as f:
            json.dump(self.manifest.to_dict(), f, indent=2, ensure_ascii=False)

        # Adicionar manifest aos checksums
        sha256 = hashlib.sha256()
        with open(manifest_file, 'rb') as f:
            for chunk in iter(lambda: f.read(8192), b''):
                sha256.update(chunk)
        self.manifest.checksums["manifest.json"] = sha256.hexdigest()

        # Atualizar ficheiro com checksums finais
        with open(manifest_file, 'w') as f:
            json.dump(self.manifest.to_dict(), f, indent=2, ensure_ascii=False)

    def _encrypt_manifest(self):
        """Encripta o manifest.json."""
        manifest_file = self.temp_dir / self.backup_id / "manifest.json"
        enc_path = Path(str(manifest_file) + ".enc")
        meta = self.encryption.encrypt_file(str(manifest_file), str(enc_path), {"type": "manifest"})
        os.remove(manifest_file)
        self.manifest.checksums["manifest.json.enc"] = meta["encrypted_checksum"]
        self.manifest.encryption["manifest_checksum"] = meta["encrypted_checksum"]

    def _upload_to_r2(self):
        """Upload do backup completo para Cloudflare R2."""
        logger.info("--- Upload para R2 ---")
        start = datetime.now(timezone.utc)

        backup_dir = self.temp_dir / self.backup_id

        # Usar AWS CLI (compatível com R2)
        env = os.environ.copy()
        env.update({
            "AWS_ACCESS_KEY_ID": self.config.r2_access_key_id,
            "AWS_SECRET_ACCESS_KEY": self.config.r2_secret_access_key,
            "AWS_DEFAULT_REGION": self.config.r2_region
        })

        # Sync para R2
        result = subprocess.run([
            "aws", "s3", "sync", str(backup_dir),
            f"s3://{self.config.r2_bucket_name}/{self.backup_id}/",
            "--endpoint-url", self.config.r2_endpoint,
            "--storage-class", "STANDARD",
            "--metadata-directive", "REPLACE"
        ], env=env, capture_output=True, text=True, timeout=600)

        if result.returncode != 0:
            raise RuntimeError(f"Upload R2 falhou: {result.stderr}")

        # Verificar upload
        result = subprocess.run([
            "aws", "s3", "ls", f"s3://{self.config.r2_bucket_name}/{self.backup_id}/",
            "--endpoint-url", self.config.r2_endpoint,
            "--recursive", "--human-readable", "--summarize"
        ], env=env, capture_output=True, text=True, timeout=60)

        if result.returncode != 0:
            raise RuntimeError(f"Verificação R2 falhou: {result.stderr}")

        duration = (datetime.now(timezone.utc) - start).total_seconds()
        logger.info(f"Upload R2 concluído em {duration:.1f}s")
        logger.info(result.stdout)

        self.manifest.duration_seconds = (datetime.now(timezone.utc) - self.start_time).total_seconds()

    def _notify_n8n(self, error: Optional[str] = None):
        """Envia notificação para n8n via webhook."""
        if not self.config.n8n_webhook_url:
            logger.debug("N8N_WEBHOOK_URL não configurado, a saltar notificação")
            return

        import requests
        payload = {
            "backup_id": self.backup_id,
            "timestamp_utc": self.start_time.isoformat(),
            "status": "failed" if error else self.manifest.status,
            "duration_seconds": self.manifest.duration_seconds,
            "size_bytes": self.manifest.total_size_bytes,
            "components": {c["name"]: c["status"] for c in self.manifest.components},
            "errors": self.manifest.errors,
            "warnings": self.manifest.warnings
        }

        if error:
            payload["error"] = error

        try:
            resp = requests.post(
                self.config.n8n_webhook_url,
                json=payload,
                timeout=30,
                headers={"Content-Type": "application/json"}
            )
            if resp.status_code == 200:
                logger.info("Notificação n8n enviada com sucesso")
            else:
                logger.warning(f"n8n webhook falhou: {resp.status_code} - {resp.text}")
        except Exception as e:
            logger.warning(f"Falha ao notificar n8n: {e}")


def main():
    parser = argparse.ArgumentParser(description="Radar do Golo - Backup Orchestrator")
    parser.add_argument("--type", choices=["daily", "weekly", "monthly"], default="daily")
    parser.add_argument("--test-restore", action="store_true", help="Executar teste de restore")
    parser.add_argument("--dry-run", action="store_true", help="Simular sem upload")
    parser.add_argument("--components", nargs="+", help="Componentes específicos a backupear")
    args = parser.parse_args()

    # Carregar config
    config = BackupConfig.from_env()

    # Override components se especificado
    if args.components:
        for attr in ['include_postgresql', 'include_auth', 'include_storage',
                     'include_edge_functions', 'include_migrations',
                     'include_cloudflare', 'include_github', 'include_n8n']:
            setattr(config, attr, attr.replace('include_', '') in args.components)

    # Validar config
    valid, errors = config.validate()
    if not valid:
        logger.error("Configuração inválida:")
        for err in errors:
            logger.error(f"  - {err}")
        sys.exit(1)

    # Gerar chave se não existir
    if not config.encryption_key:
        key = generate_encryption_key()
        logger.warning(f"BACKUP_ENCRYPTION_KEY não definida! Gerada: {key}")
        logger.warning("ADICIONE AO .env: BACKUP_ENCRYPTION_KEY=" + key)
        config.encryption_key = key

    # Executar backup
    orchestrator = BackupOrchestrator(config)

    try:
        manifest = orchestrator.run_backup(args.type)

        # Print summary
        print(f"\n=== BACKUP {manifest.backup_id} CONCLUÍDO ===")
        print(f"Status: {manifest.status}")
        print(f"Tamanho total: {manifest.total_size_bytes:,} bytes ({manifest.total_size_bytes/1024/1024:.1f} MB)")
        print(f"Duração: {manifest.duration_seconds:.1f}s")
        print(f"Componentes: {len(manifest.components)}")

        for comp in manifest.components:
            status = "✅" if comp["success"] else "❌"
            print(f"  {status} {comp['name']}: {comp['size_bytes']/1024/1024:.1f} MB ({comp['duration_seconds']:.1f}s)")

        if manifest.errors:
            print(f"\n⚠️ ERROS:")
            for err in manifest.errors:
                print(f"  - {err}")

        if manifest.warnings:
            print(f"\n⚠️ AVISOS:")
            for warn in manifest.warnings:
                print(f"  - {warn}")

        sys.exit(0 if manifest.status == "success" else 1)

    except Exception as e:
        logger.exception("Erro fatal no backup")
        sys.exit(1)


if __name__ == "__main__":
    main()