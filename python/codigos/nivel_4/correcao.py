from cryptography.exceptions import InvalidTag
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

try:
    contas = AESGCM(chave).decrypt(iv, arquivo, None)
except InvalidTag:
    print("Senha errada ou arquivo adulterado.")
