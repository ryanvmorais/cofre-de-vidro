from cryptography.hazmat.primitives.ciphers import Cipher
from cryptography.hazmat.primitives.ciphers.algorithms import AES
from cryptography.hazmat.primitives.ciphers.modes import CTR

# Abre qualquer arquivo, até um adulterado
cifra = Cipher(AES(chave), CTR(contador))
contas = cifra.decryptor().update(arquivo)
