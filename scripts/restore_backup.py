#!/usr/bin/env python3
"""Abre um backup cifrado.
Uso: python scripts/restore_backup.py FICHEIRO.tar.gz.enc [pasta_destino]
Precisa de BACKUP_ENCRYPTION_KEY no ambiente (ou num .env local fora do git).
Depois aplica os .sql com psql no projeto novo (ver docs/BACKUP_DISASTER_RECOVERY.md)."""
import io, os, sys, tarfile
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))
from backup_run import chave, decifrar

if len(sys.argv) < 2:
    sys.exit(__doc__)
dest = Path(sys.argv[2] if len(sys.argv) > 2 else "backup_restaurado")
dados = decifrar(Path(sys.argv[1]).read_bytes(), chave())
with tarfile.open(fileobj=io.BytesIO(dados), mode="r:gz") as t:
    t.extractall(dest, filter="data")
print("Extraído para", dest)
