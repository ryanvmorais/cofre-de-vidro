from base64 import b64decode, b64encode

guardado = b64encode(contas)

# Desfazer não pede senha nem chave
lido = b64decode(guardado)
