#!/usr/bin/env python3
"""
Script de restauração de backup do Radar do Golo.
Restaura backup do R2 para ambiente de recuperação.
"""

import os
import sys
import json
import argparse
import logging
import tempfile
import shutil
import subprocess
import hashlib
import base64
import requests
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional, Dict, List
from dataclasses import dataclass

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from backup_config import BackupConfig
from backup_encrypt import BackupEncryption

logging.basicConfig(level=logging.INFO, format='%(asctime)s [%(levelname)s] %(message)s')
logger = logging.getLogger("restore-backup")


@dataclass
class RestoreConfig:
    backup_id: str
    r2_endpoint: str
    r2_access_key_id: str
    r2_secret_access_key: str
    r2_bucket_name: str
    r2_region: str
    encryption_key: str
    supabase_url: str
    supabase_service_role_key: str
    supabase_project_ref: str
    supabase_access_token: str
    temp_dir: str = "/tmp/radar-restore"
    target_supabase_ref: Optional[str] = None  # Se None, usa o original


class BackupRestorer:
    def __init__(self, config: RestoreConfig):
        self.config = config
        self.encryption = BackupEncryption(config.encryption_key)
        self.temp_dir = Path(config.temp_dir)
        self.temp_dir.mkdir(parents=True, exist_ok=True)

    def download_from_r2(self) -> Path:
        """Baixa backup do R2."""
        logger.info(f"Baixando backup {self.config.backup_id} do R2...")

        self.temp_dir.mkdir(parents=True, exist_ok=True)
        backup_dir = self.temp_dir / self.config.backup_id
        backup_dir.mkdir(parents=True, exist_ok=True)

        env = os.environ.copy()
        env.update({
            "AWS_ACCESS_KEY_ID": self.config.r2_access_key_id,
            "AWS_SECRET_ACCESS_KEY": self.config.r2_secret_access_key,
            "AWS_DEFAULT_REGION": self.config.r2_region
        })

        result = subprocess.run([
            "aws", "s3", "sync",
            f"s3://{self.config.r2_bucket_name}/{self.config.backup_id}/",
            str(self.temp_dir / self.config.backup_id),
            "--endpoint-url", self.config.r2_endpoint
        ], env=env, capture_output=True, text=True, timeout=600)

        if result.returncode != 0:
            raise RuntimeError(f"Download R2 falhou: {result.stderr}")

        logger.info(f"Download concluído: {backup_dir}")
        return backup_dir

    def verify_checksums(self, backup_dir: Path) -> bool:
        """Verifica checksums do manifest."""
        manifest_file = Path(self.temp_dir) / self.config.backup_id / "manifest.json"
        if not manifest_file.exists():
            # Tentar desencriptar
            enc_file = Path(self.temp_dir) / self.config.backup_id / "manifest.json.enc"
            if enc_file.exists():
                # Precisa da chave de encriptação
                pass
            else:
                raise FileNotFoundError("Manifest não encontrado")

        # Carregar manifest
        with open(manifest_file, 'r') as f:
            manifest = json.load(f)

        logger.info("Verificando checksums...")
        for rel_path, expected_checksum in manifest.get("checksums", {}).items():
            file_path = Path(self.temp_dir) / self.config.backup_id / rel_path
            if not file_path.exists():
                logger.error(f"Ficheiro em falta: {rel_path}")
                return False

            sha256 = hashlib.sha256()
            with open(file_path, 'rb') as f:
                for chunk in iter(lambda: f.read(8192), b''):
                    sha256.update(chunk)

            actual = sha256.hexdigest()
            if actual != expected_checksum:
                logger.error(f"Checksum falhou para {rel_path}: esperado {expected_checksum}, obtido {actual}")
                return False

        logger.info("✅ Todos os checksums conferem")
        return True

    def decrypt_backup(self, backup_dir: Path) -> Path:
        """Desencripta todos os ficheiros .enc."""
        logger.info("Desencriptando ficheiros...")

        decrypted_dir = Path(self.temp_dir) / f"{self.config.backup_id}_decrypted"
        decrypted_dir.mkdir(parents=True, exist_ok=True)

        enc = BackupEncryption(self.config.encryption_key)

        for enc_file in backup_dir.rglob("*.enc"):
            rel_path = enc_file.relative_to(backup_dir)
            # Remover .enc do nome
            out_path = decrypted_dir / rel_path.with_suffix('')
            out_path.parent.mkdir(parents=True, exist_ok=True)

            logger.info(f"  Desencriptando {rel_path}...")
            try:
                meta = enc.decrypt_file(str(enc_file), str(out_path))
                logger.info(f"    ✅ {meta['original_size']} bytes")
            except Exception as e:
                logger.error(f"  ❌ Falha ao desencriptar {rel_path}: {e}")
                raise

        logger.info("✅ Todos os ficheiros desencriptados")
        return decrypted_dir

    def restore_postgresql(self, decrypted_dir: Path):
        """Restaura PostgreSQL."""
        logger.info("Restaurando PostgreSQL...")

        pg_dir = decrypted_dir / "postgresql"
        if not pg_dir.exists():
            logger.warning("Diretório postgresql não encontrado")
            return

        # Desencriptar ficheiros SQL se necessário
        sql_files = {}
        for enc_file in pg_dir.glob("*.sql.enc"):
            out_file = enc_file.with_suffix('')  # Remove .enc
            enc = BackupEncryption(self.config.encryption_key)
            meta = self.encryption.decrypt_file(str(enc_file), str(out_file))
            logger.info(f"  Desencriptado {enc_file.name} -> {out_file.name}")

        # Ordem de restore: schema, roles, grants, data
        supabase_ref = self.config.target_supabase_ref or self.config.supabase_project_ref

        # Schema
        schema_file = pg_dir / "schema.sql"
        if schema_file.exists():
            logger.info("Restaurando schema...")
            result = subprocess.run([
                "psql", "-h", f"{supabase_ref}.supabase.co",
                "-U", "postgres", "-d", "postgres",
                "-f", str(schema_file)
            ], env={**os.environ, "PGPASSWORD": self.config.supabase_service_role_key}, capture_output=True, text=True)
            if result.returncode != 0:
                logger.error(f"Schema restore falhou: {result.stderr}")
            else:
                logger.info("  ✅ Schema restaurado")

        # Roles
        roles_file = pg_dir / "roles.sql"
        if roles_file.exists():
            logger.info("Restaurando roles...")
            result = subprocess.run([
                "psql", "-h", f"{supabase_ref}.supabase.co",
                "-U", "postgres", "-d", "postgres",
                "-f", str(roles_file)
            ], env={**os.environ, "PGPASSWORD": self.config.supabase_service_role_key}, capture_output=True, text=True)
            if result.returncode != 0:
                logger.warning(f"Roles restore falhou: {result.stderr}")
            else:
                logger.info("  ✅ Roles restauradas")

        # Grants
        grants_file = pg_dir / "grants.sql"
        if grants_file.exists():
            logger.info("Restaurando grants...")
            result = subprocess.run([
                "psql", "-h", f"{supabase_ref}.supabase.co",
                "-U", "postgres", "-d", "postgres",
                "-f", str(grants_file)
            ], env={**os.environ, "PGPASSWORD": self.config.supabase_service_role_key}, capture_output=True, text=True)
            if result.returncode != 0:
                logger.warning(f"Grants restore falhou: {result.stderr}")
            else:
                logger.info("  ✅ Grants restaurados")

        # Data
        data_file = pg_dir / "data.sql"
        if data_file.exists():
            logger.info("Restaurando dados (pode demorar)...")
            result = subprocess.run([
                "psql", "-h", f"{supabase_ref}.supabase.co",
                "-U", "postgres", "-d", "postgres",
                "-f", str(data_file)
            ], env={**os.environ, "PGPASSWORD": self.config.supabase_service_role_key}, capture_output=True, text=True, timeout=600)
            if result.returncode != 0:
                logger.error(f"Data restore falhou: {result.stderr}")
            else:
                logger.info("  ✅ Dados restaurados")

    def restore_auth(self, decrypted_dir: Path):
        """Restaura utilizadores Auth."""
        logger.info("Restaurando Auth...")

        auth_dir = decrypted_dir / "auth"
        if not auth_dir.exists():
            logger.warning("Diretório auth não encontrado")
            return

        users_file = auth_dir / "users.json"
        if users_file.exists():
            logger.info("Restaurando utilizadores...")
            with open(users_file) as f:
                users_data = json.load(f)

            # Usar Supabase CLI para importar
            import tempfile
            with tempfile.NamedTemporaryFile(mode='w', suffix='.json', delete=False) as f:
                json.dump(users_data, f)
                temp_file = f.name

            try:
                result = subprocess.run([
                    "supabase", "auth", "import",
                    "--project-ref", self.config.target_supabase_ref or self.config.supabase_project_ref,
                    "--file", temp_file
                ], capture_output=True, text=True, timeout=120)
                if result.returncode != 0:
                    logger.error(f"Auth import falhou: {result.stderr}")
                else:
                    logger.info("  ✅ Utilizadores restaurados")
            finally:
                os.unlink(temp_file)

        # Custom claims
        claims_file = auth_dir / "custom_claims.json"
        if claims_file.exists():
            logger.info("Restaurando custom claims...")
            with open(claims_file) as f:
                claims_data = json.load(f)

            import requests
            url = f"https://{self.config.target_supabase_ref or self.config.supabase_project_ref}.supabase.co/auth/v1/admin/users"
            headers = {
                "Authorization": f"Bearer {self.config.supabase_service_role_key}",
                "apikey": self.config.supabase_service_role_key,
                "Content-Type": "application/json"
            }

            for user_id, claims in claims_data.items():
                resp = requests.patch(
                    f"{url}/{user_id}",
                    headers=headers,
                    json={"app_metadata": {"custom_claims": claims}},
                    timeout=10
                )
                if resp.status_code != 200:
                    logger.warning(f"Falha ao restaurar claims para {user_id}: {resp.text}")
                else:
                    logger.info(f"  ✅ Claims restaurados para {user_id}")

    def restore_storage(self, decrypted_dir: Path):
        """Restaura ficheiros Storage."""
        logger.info("Restaurando Storage...")

        storage_dir = decrypted_dir / "storage"
        if not storage_dir.exists():
            logger.warning("Diretório storage não encontrado")
            return

        # O ficheiro principal é files.tar.gz.enc
        tar_enc = storage_dir / "files.tar.gz.enc"
        if not tar_enc.exists():
            logger.warning("Ficheiro files.tar.gz.enc não encontrado")
            return

        # Desencriptar
        tar_gz = Path("/tmp/storage_files.tar.gz")
        enc = BackupEncryption(self.config.encryption_key)
        meta = self.encryption.decrypt_file(str(tar_enc), str(tar_gz))
        logger.info(f"Desencriptado tar.gz: {meta['original_size']} bytes")

        # Extrair
        import tarfile
        extract_dir = Path("/tmp/storage_extract")
        if extract_dir.exists():
            shutil.rmtree(extract_dir)
        extract_dir.mkdir(parents=True)

        with tarfile.open(tar_gz, "r:gz") as tar:
            tar.extractall(extract_dir)

        # Upload para Supabase Storage
        files_dir = extract_dir / "files"
        if files_dir.exists():
            import requests
            for bucket_dir in files_dir.iterdir():
                if bucket_dir.is_dir():
                    bucket_name = bucket_dir.name
                    logger.info(f"Restaurando bucket: {bucket_name}")

                    for file_path in bucket_dir.rglob("*"):
                        if file_path.is_file():
                            rel_path = file_path.relative_to(bucket_dir)
                            with open(file_path, 'rb') as f:
                                content = f.read()

                            url = f"https://{self.config.supabase_project_ref}.supabase.co/storage/v1/object/{bucket_name}/{rel_path}"
                            headers = {
                                "Authorization": f"Bearer {self.config.supabase_service_role_key}",
                                "apikey": self.config.supabase_service_role_key
                            }
                            resp = requests.post(url, headers=headers, data=content, timeout=30)
                            if resp.status_code not in (200, 201):
                                logger.warning(f"Falha upload {rel_path}: {resp.status_code}")
                            else:
                                logger.info(f"  ✅ {rel_path}")

        # Limpar
        shutil.rmtree(extract_dir, ignore_errors=True)
        os.unlink(tar_gz)

    def restore_edge_functions(self, decrypted_dir: Path):
        """Restaura Edge Functions."""
        logger.info("Restaurando Edge Functions...")

        ef_dir = decrypted_dir / "edge-functions"
        if not ef_dir.exists():
            logger.warning("Diretório edge-functions não encontrado")
            return

        for fn_dir in ef_dir.iterdir():
            if fn_dir.is_dir():
                fn_name = fn_dir.name
                logger.info(f"  Deploy: {fn_name}")
                result = subprocess.run([
                    "supabase", "functions", "deploy", fn_name,
                    "--project-ref", self.config.target_supabase_ref or self.config.supabase_project_ref
                ], capture_output=True, text=True, timeout=120, cwd=fn_dir)
                if result.returncode != 0:
                    logger.error(f"Falha deploy {fn_name}: {result.stderr}")
                else:
                    logger.info(f"  ✅ {fn_name} deployed")

    def restore_workers(self, decrypted_dir: Path):
        """Restaura Cloudflare Workers."""
        logger.info("Restaurando Cloudflare Workers...")

        workers_dir = decrypted_dir / "cloudflare" / "workers"
        if not workers_dir.exists():
            logger.warning("Diretório workers não encontrado")
            return

        for wrangler_config in workers_dir.glob("*wrangler*.jsonc"):
            logger.info(f"  Deploy: {wrangler_config.name}")
            result = subprocess.run([
                "wrangler", "deploy", "--config", str(wrangler_config)
            ], capture_output=True, text=True, timeout=120)
            if result.returncode != 0:
                logger.error(f"Falha deploy: {result.stderr}")
            else:
                logger.info(f"  ✅ Deployed")

    def restore_migrations(self, decrypted_dir: Path):
        """Restaura migrações SQL."""
        logger.info("Restaurando Migrations...")

        mig_dir = decrypted_dir / "migrations"
        if not mig_dir.exists():
            logger.warning("Diretório migrations não encontrado")
            return

        for sql_file in sorted(mig_dir.glob("*.sql")):
            logger.info(f"  Aplicando {sql_file.name}")
            result = subprocess.run([
                "supabase", "db", "push",
                "--file", str(sql_file),
                "--project-ref", self.config.target_supabase_ref or self.config.supabase_project_ref
            ], capture_output=True, text=True, timeout=60)
            if result.returncode != 0:
                logger.error(f"Falha migration {sql_file.name}: {result.stderr}")
            else:
                logger.info(f"  ✅ {sql_file.name}")

    def run_full_restore(self, backup_id: str, target_supabase_ref: Optional[str] = None):
        """Executa restauração completa."""
        self.config.backup_id = backup_id
        if target_supabase_ref:
            self.config.target_supabase_ref = target_supabase_ref

        logger.info(f"=== Iniciando restauração do backup {backup_id} ===")

        try:
            # 1. Download do R2
            backup_dir = self.download_from_r2()

            # 2. Verificar checksums
            if not self.verify_checksums(backup_dir):
                raise RuntimeError("Falha na verificação de checksums")

            # 2. Desencriptar
            decrypted_dir = self.decrypt_backup(backup_dir)

            # 3. Restaurar componentes
            self.restore_postgresql(decrypted_dir)
            self.restore_auth(decrypted_dir)
            self.restore_storage(decrypted_dir)
            self.restore_edge_functions(decrypted_dir)
            self.restore_workers(decrypted_dir)
            self.restore_migrations(decrypted_dir)

            logger.info("=== RESTAURAÇÃO CONCLUÍDA COM SUCESSO ===")

        except Exception as e:
            logger.exception(f"Erro na restauração: {e}")
            raise
        finally:
            # Limpeza
            try:
                shutil.rmtree(self.temp_dir, ignore_errors=True)
            except Exception:
                pass


def main():
    parser = argparse.ArgumentParser(description="Restaurar backup do Radar do Golo")
    parser.add_argument("backup_id", help="ID do backup a restaurar (ex: radar-do-golo-20241219T030000Z)")
    parser.add_argument("--target-ref", help="Project Ref do Supabase destino (diferente do original)")
    parser.add_argument("--components", nargs="+", choices=["postgresql", "auth", "storage", "edge-functions", "workers", "migrations"],
                        help="Componentes a restaurar (padrão: todos)")
    parser.add_argument("--dry-run", action="store_true", help="Simular sem restaurar")
    args = parser.parse_args()

    # Carregar config das env vars
    config = RestoreConfig(
        backup_id=args.backup_id,
        r2_endpoint=os.getenv("R2_ENDPOINT", ""),
        r2_access_key_id=os.getenv("R2_ACCESS_KEY_ID", ""),
        r2_secret_access_key=os.getenv("R2_SECRET_ACCESS_KEY", ""),
        r2_bucket_name=os.getenv("R2_BUCKET_NAME", "radar-do-golo-backups"),
        r2_region=os.getenv("R2_REGION", "auto"),
        encryption_key=os.getenv("BACKUP_ENCRYPTION_KEY", ""),
        supabase_url=os.getenv("SUPABASE_URL", ""),
        supabase_service_role_key=os.getenv("SUPABASE_SERVICE_ROLE_KEY", ""),
        supabase_project_ref=os.getenv("SUPABASE_PROJECT_REF", ""),
        supabase_access_token=os.getenv("SUPABASE_ACCESS_TOKEN", ""),
        target_supabase_ref=args.target_ref
    )

    # Validar
    required = ["r2_endpoint", "r2_access_key_id", "r2_secret_access_key",
                "encryption_key", "supabase_service_role_key", "supabase_project_ref"]
    missing = [f for f in required if not getattr(config, f)]
    if missing:
        logger.error(f"Variáveis em falta: {missing}")
        sys.exit(1)

    if args.dry_run:
        logger.info("MODO DRY-RUN - apenas simulação")
        logger.info(f"Backup ID: {backup_id}")
        logger.info(f"Componentes: {args.components or 'todos'}")
        logger.info(f"Target Supabase: {target_supabase_ref or 'original'}")
        return

    restorer = BackupRestorer(config)
    restorer.run_full_restore(args.backup_id, args.target_ref)


if __name__ == "__main__":
    main()