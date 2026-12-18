import os

from cryptography.hazmat.primitives.ciphers.aead import AESGCM

iv = os.urandom(12)
guardado = AESGCM(chave).encrypt(iv, contas, None)

# Sem a chave certa, esta linha dá erro
lido = AESGCM(chave).decrypt(iv, guardado, None)
