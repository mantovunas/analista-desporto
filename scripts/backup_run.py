#!/usr/bin/env python3
"""Backup do Radar do Golo -> Cloudflare R2 (cifrado AES-256-GCM).

Variáveis (todas vêm de GitHub Secrets, NUNCA escrever aqui):
  SUPABASE_DB_URL        ligação Postgres (pooler, modo session)
  BACKUP_ENCRYPTION_KEY  32 bytes em base64
  R2_ENDPOINT, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET_NAME
Uso: python scripts/backup_run.py --type daily|weekly|monthly [--dry-run]
"""
import argparse, base64, hashlib, io, json, os, shutil, subprocess, sys, tarfile, tempfile
from datetime import datetime, timezone
from pathlib import Path

RETENCAO = {"daily": 7, "weekly": 4, "monthly": 6}
MAGIC = b"RDGBK1"


def chave():
    k = os.environ.get("BACKUP_ENCRYPTION_KEY", "").strip()
    if not k:
        sys.exit("ERRO: BACKUP_ENCRYPTION_KEY em falta (cria-a nos GitHub Secrets).")
    try:
        raw = base64.b64decode(k, validate=True)
    except Exception:
        sys.exit("ERRO: BACKUP_ENCRYPTION_KEY não é base64 válido.")
    if len(raw) != 32:
        sys.exit("ERRO: BACKUP_ENCRYPTION_KEY tem de ter 32 bytes (base64 de 32 bytes).")
    return raw


def cifrar(dados: bytes, raw: bytes) -> bytes:
    from cryptography.hazmat.primitives.ciphers.aead import AESGCM
    nonce = os.urandom(12)
    return MAGIC + nonce + AESGCM(raw).encrypt(nonce, dados, MAGIC)


def decifrar(blob: bytes, raw: bytes) -> bytes:
    from cryptography.hazmat.primitives.ciphers.aead import AESGCM
    if blob[:len(MAGIC)] != MAGIC:
        raise ValueError("ficheiro não é um backup do Radar do Golo")
    n = len(MAGIC)
    return AESGCM(raw).decrypt(blob[n:n + 12], blob[n + 12:], MAGIC)


def dump(db_url, args, destino: Path):
    cmd = ["supabase", "db", "dump", "--db-url", db_url, "-f", str(destino)] + args
    r = subprocess.run(cmd, capture_output=True, text=True, timeout=900)
    if r.returncode != 0:
        # nunca imprimir o comando (tem a password)
        err = (r.stderr or "")[-600:].replace(db_url, "***")
        sys.exit(f"ERRO no dump ({' '.join(args) or 'schema'}): {err}")


def construir_arquivo(tmp: Path, db_url, tipo) -> Path:
    pasta = tmp / "conteudo"
    pasta.mkdir()
    dump(db_url, [], pasta / "1_schema_public.sql")
    dump(db_url, ["--data-only", "--use-copy"], pasta / "2_dados_public.sql")
    dump(db_url, ["--data-only", "--use-copy", "-s", "auth"], pasta / "3_dados_auth.sql")
    for p in ("supabase/functions", "supabase/migrations"):
        if Path(p).exists():
            shutil.copytree(p, pasta / p.replace("/", "_"))
    (pasta / "manifesto.json").write_text(json.dumps({
        "tipo": tipo,
        "criado_utc": datetime.now(timezone.utc).isoformat(),
        "repo": os.environ.get("GITHUB_REPOSITORY", ""),
        "commit": os.environ.get("GITHUB_SHA", ""),
    }, indent=2))
    arq = tmp / "backup.tar.gz"
    with tarfile.open(arq, "w:gz") as t:
        t.add(pasta, arcname="backup")
    return arq


def r2():
    import boto3
    return boto3.client(
        "s3", endpoint_url=os.environ["R2_ENDPOINT"],
        aws_access_key_id=os.environ["R2_ACCESS_KEY_ID"],
        aws_secret_access_key=os.environ["R2_SECRET_ACCESS_KEY"],
        region_name="auto")


def retencao(s3, bucket, tipo):
    objs = []
    pag = s3.get_paginator("list_objects_v2")
    for p in pag.paginate(Bucket=bucket, Prefix=f"{tipo}/"):
        objs += [o for o in p.get("Contents", []) if o["Key"].endswith(".enc")]
    objs.sort(key=lambda o: o["Key"])
    apagar = objs[:-RETENCAO[tipo]] if len(objs) > RETENCAO[tipo] else []
    for o in apagar:
        s3.delete_object(Bucket=bucket, Key=o["Key"])
        print("apagado (retenção):", o["Key"])
    print(f"{tipo}: {len(objs) - len(apagar)} backups guardados")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--type", choices=list(RETENCAO), default="daily")
    ap.add_argument("--dry-run", action="store_true")
    a = ap.parse_args()
    raw = chave()
    db_url = os.environ.get("SUPABASE_DB_URL", "")
    if not db_url:
        sys.exit("ERRO: SUPABASE_DB_URL em falta.")
    with tempfile.TemporaryDirectory() as t:
        tmp = Path(t)
        arq = construir_arquivo(tmp, db_url, a.type)
        blob = cifrar(arq.read_bytes(), raw)
        nome = f"{a.type}/radar-{datetime.now(timezone.utc):%Y%m%d-%H%M}.tar.gz.enc"
        sha = hashlib.sha256(blob).hexdigest()
        print(f"Backup cifrado: {len(blob)/1024/1024:.2f} MB  sha256={sha[:16]}…")
        if a.dry_run:
            print("dry-run: não enviado."); return
        s3 = r2(); bucket = os.environ["R2_BUCKET_NAME"]
        s3.put_object(Bucket=bucket, Key=nome, Body=blob, Metadata={"sha256": sha})
        head = s3.head_object(Bucket=bucket, Key=nome)
        if head["ContentLength"] != len(blob):
            sys.exit("ERRO: tamanho no R2 diferente do enviado.")
        print("Enviado para o R2:", nome)
        retencao(s3, bucket, a.type)


if __name__ == "__main__":
    main()
