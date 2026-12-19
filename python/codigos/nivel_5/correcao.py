def preencher(conta, pagina):
    # Endereço parecido não é o mesmo endereço
    if pagina.endereco != conta.endereco:
        raise EnderecoDiferente(pagina.endereco)
    pagina.digitar(conta.senha)
