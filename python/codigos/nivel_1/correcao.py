import os
from pathlib import Path

from cryptography.hazmat.primitives.ciphers.aead import AESGCM

# A chave vem da senha mestra e não vai para o arquivo
iv = os.urandom(12)
cofre = AESGCM(chave).encrypt(iv, contas.encode(), None)
Path("contas.cofre").write_bytes(iv + cofre)
