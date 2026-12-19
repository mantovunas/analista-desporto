#!/usr/bin/env python3
"""
Módulo de encriptação para backups do Radar do Golo.
Usa AES-256-GCM com PBKDF2 para derivação de chave.
"""

import os
import base64
import hashlib
import secrets
import json
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.kdf.pbkdf2 import PBKDF2HMAC
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import padding
from typing import Tuple, Optional
import logging

logger = logging.getLogger(__name__)


class BackupEncryption:
    """Gerencia encriptação/desencriptação de backups."""

    # Constantes
    KEY_SIZE = 32  # 256 bits
    SALT_SIZE = 16  # 128 bits
    NONCE_SIZE = 12  # 96 bits para GCM
    TAG_SIZE = 16   # 128 bits
    PBKDF2_ITERATIONS = 100_000

    # Header do ficheiro encriptado
    MAGIC_BYTES = b"RDR-BACKUP-ENC"
    VERSION = 1

    def __init__(self, master_key_b64: str):
        """
        Inicializa com chave mestra em base64.

        Args:
            master_key_b64: Chave mestra em base64 (32 bytes = 44 chars base64)
        """
        try:
            self.master_key = base64.b64decode(master_key_b64)
            if len(self.master_key) != 32:
                raise ValueError(f"Chave mestra deve ter 32 bytes, tem {len(self.master_key)}")
        except Exception as e:
            raise ValueError(f"Chave mestra inválida (base64): {e}")

    def _derive_key(self, salt: bytes) -> bytes:
        """Deriva chave de encriptação a partir da chave mestra + salt."""
        kdf = PBKDF2HMAC(
            algorithm=hashes.SHA256(),
            length=self.KEY_SIZE,
            salt=salt,
            iterations=self.PBKDF2_ITERATIONS,
        )
        return kdf.derive(self.master_key)

    def encrypt_file(self, input_path: str, output_path: str,
                     metadata: Optional[dict] = None) -> dict:
        """
        Encripta um ficheiro para disco.

        Returns:
            Dict com metadata: salt, nonce, tag, size, checksum
        """
        # Gerar salt aleatório
        salt = secrets.token_bytes(self.SALT_SIZE)

        # Derivar chave
        key = self._derive_key(salt)
        aesgcm = AESGCM(key)

        # Gerar nonce
        nonce = secrets.token_bytes(self.NONCE_SIZE)

        # Ler ficheiro
        with open(input_path, 'rb') as f:
            plaintext = f.read()

        # Preparar metadata adicional
        aad = json.dumps(metadata or {}, sort_keys=True).encode()

        # Encriptar
        ciphertext = aesgcm.encrypt(nonce, plaintext, aad)

        # Separar ciphertext + tag (GCM anexa tag no final)
        tag = ciphertext[-self.TAG_SIZE:]
        ciphertext_only = ciphertext[:-self.TAG_SIZE]

        # Escrever ficheiro encriptado com header
        with open(output_path, 'wb') as f:
            # Magic bytes
            f.write(self.MAGIC_BYTES)
            # Versão (1 byte)
            f.write(bytes([self.VERSION]))
            # Salt (16 bytes)
            f.write(salt)
            # Nonce (12 bytes)
            f.write(nonce)
            # Tag (16 bytes)
            f.write(tag)
            # Tamanho do ficheiro original (8 bytes, big endian)
            f.write(len(plaintext).to_bytes(8, 'big'))
            # Checksum SHA-256 do plaintext (32 bytes)
            f.write(hashlib.sha256(plaintext).digest())
            # Ciphertext
            f.write(ciphertext_only)

        # Calcular checksum do ficheiro encriptado
        encrypted_checksum = hashlib.sha256()
        with open(output_path, 'rb') as f:
            for chunk in iter(lambda: f.read(8192), b''):
                encrypted_checksum.update(chunk)

        return {
            "salt": base64.b64encode(salt).decode(),
            "nonce": base64.b64encode(nonce).decode(),
            "tag": base64.b64encode(tag).decode(),
            "original_size": len(plaintext),
            "encrypted_size": os.path.getsize(output_path),
            "plaintext_checksum": hashlib.sha256(plaintext).hexdigest(),
            "encrypted_checksum": encrypted_checksum.hexdigest(),
            "metadata": metadata or {}
        }

    def decrypt_file(self, input_path: str, output_path: str) -> dict:
        """
        Desencripta um ficheiro do disco.

        Returns:
            Dict com metadata verificada
        """
        with open(input_path, 'rb') as f:
            # Verificar magic bytes
            magic = f.read(len(self.MAGIC_BYTES))
            if magic != self.MAGIC_BYTES:
                raise ValueError("Ficheiro não é um backup encriptado válido (magic bytes)")

            # Versão
            version = int.from_bytes(f.read(1), 'big')
            if version != self.VERSION:
                raise ValueError(f"Versão não suportada: {version}")

            # Salt
            salt = f.read(self.SALT_SIZE)
            if len(salt) != self.SALT_SIZE:
                raise ValueError("Salt inválido")

            # Nonce
            nonce = f.read(self.NONCE_SIZE)
            if len(nonce) != self.NONCE_SIZE:
                raise ValueError("Nonce inválido")

            # Tag
            tag = f.read(self.TAG_SIZE)
            if len(tag) != self.TAG_SIZE:
                raise ValueError("Tag inválida")

            # Tamanho original
            original_size = int.from_bytes(f.read(8), 'big')

            # Checksum plaintext
            plaintext_checksum = f.read(32)

            # Ciphertext (resto do ficheiro)
            ciphertext = f.read()

        # Derivar chave
        key = self._derive_key(salt)
        aesgcm = AESGCM(key)

        # Desencriptar
        try:
            plaintext = aesgcm.decrypt(nonce, ciphertext + tag, None)
        except Exception as e:
            raise ValueError(f"Falha na desencriptação: {e}")

        # Verificar tamanho
        if len(plaintext) != original_size:
            raise ValueError(f"Tamanho não corresponde: esperado {original_size}, obtido {len(plaintext)}")

        # Verificar checksum
        actual_checksum = hashlib.sha256(plaintext).digest()
        if actual_checksum != plaintext_checksum:
            raise ValueError("Checksum do plaintext não confere - ficheiro corrompido")

        # Escrever ficheiro desencriptado
        with open(output_path, 'wb') as f:
            f.write(plaintext)

        return {
            "original_size": original_size,
            "decrypted_size": len(plaintext),
            "checksum_verified": True
        }

    def encrypt_bytes(self, data: bytes, metadata: Optional[dict] = None) -> bytes:
        """Encripta bytes em memória. Retorna dados encriptados com header."""
        salt = secrets.token_bytes(self.SALT_SIZE)
        key = self._derive_key(salt)
        aesgcm = AESGCM(key)
        nonce = secrets.token_bytes(self.NONCE_SIZE)

        aad = json.dumps(metadata or {}, sort_keys=True).encode()
        ciphertext = aesgcm.encrypt(nonce, data, aad)

        tag = ciphertext[-self.TAG_SIZE:]
        ciphertext_only = ciphertext[:-self.TAG_SIZE]

        # Construir output com header
        output = bytearray()
        output.extend(self.MAGIC_BYTES)
        output.append(self.VERSION)
        output.extend(salt)
        output.extend(nonce)
        output.extend(tag)
        output.extend(len(data).to_bytes(8, 'big'))
        output.extend(hashlib.sha256(data).digest())
        output.extend(ciphertext_only)

        return bytes(output)

    def decrypt_bytes(self, data: bytes) -> Tuple[bytes, dict]:
        """Desencripta bytes em memória."""
        if len(data) < len(self.MAGIC_BYTES) + 1 + self.SALT_SIZE + self.NONCE_SIZE + self.TAG_SIZE + 8 + 32:
            raise ValueError("Dados demasiado pequenos para serem válidos")

        offset = 0
        magic = data[offset:offset + len(self.MAGIC_BYTES)]
        offset += len(self.MAGIC_BYTES)
        if magic != self.MAGIC_BYTES:
            raise ValueError("Magic bytes inválidos")

        version = data[offset]
        offset += 1
        if version != self.VERSION:
            raise ValueError(f"Versão não suportada: {version}")

        salt = data[offset:offset + self.SALT_SIZE]
        offset += self.SALT_SIZE

        nonce = data[offset:offset + self.NONCE_SIZE]
        offset += self.NONCE_SIZE

        tag = data[offset:offset + self.TAG_SIZE]
        offset += self.TAG_SIZE

        original_size = int.from_bytes(data[offset:offset + 8], 'big')
        offset += 8

        plaintext_checksum = data[offset:offset + 32]
        offset += 32

        ciphertext = data[offset:]

        # Derivar chave e desencriptar
        key = self._derive_key(salt)
        aesgcm = AESGCM(key)

        try:
            plaintext = aesgcm.decrypt(nonce, ciphertext + tag, None)
        except Exception as e:
            raise ValueError(f"Falha na desencriptação: {e}")

        # Verificações
        if len(plaintext) != original_size:
            raise ValueError(f"Tamanho não corresponde")

        if hashlib.sha256(plaintext).digest() != plaintext_checksum:
            raise ValueError("Checksum não confere")

        return plaintext, {
            "original_size": original_size,
            "decrypted_size": len(plaintext),
            "checksum_verified": True
        }


def generate_encryption_key() -> str:
    """Gera uma nova chave de encriptação (base64)."""
    return base64.b64encode(secrets.token_bytes(32)).decode()


if __name__ == "__main__":
    # Teste rápido
    key = generate_encryption_key()
    print(f"Chave gerada: {key}")

    enc = BackupEncryption(key)

    # Teste encriptar/desencriptar
    test_data = b"Teste de encriptacao do Radar do Golo! " * 100
    encrypted = enc.encrypt_bytes(test_data, {"test": True, "version": "1.0"})
    print(f"Encriptado: {len(encrypted)} bytes")

    decrypted, meta = enc.decrypt_bytes(encrypted)
    print(f"Desencriptado: {meta}")
    assert decrypted == test_data
    print("✅ Teste de encriptação passou!")