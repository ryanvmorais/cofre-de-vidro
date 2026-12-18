from cryptography.hazmat.primitives.kdf.argon2 import Argon2id

# 19 MiB de memória e 2 passadas por palpite
kdf = Argon2id(
    salt=sal,
    length=32,
    iterations=2,
    lanes=1,
    memory_cost=19_456,
)
chave = kdf.derive(senha.encode())
cofre = AESGCM(chave).encrypt(iv, contas, None)
