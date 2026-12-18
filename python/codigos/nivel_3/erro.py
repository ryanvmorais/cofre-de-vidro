from hashlib import pbkdf2_hmac

# 1.000 iterações: cada palpite sai quase de graça
chave = pbkdf2_hmac("sha256", senha.encode(), sal, 1_000)
cofre = AESGCM(chave).encrypt(iv, contas, None)
