# Política de segurança

## O que recebe correção

O Cofre de Vidro não tem versão numerada: só a branch `main` recebe correção de segurança.

| O quê                  | Suportado |
| ---------------------- | --------- |
| a branch `main`        | sim       |
| cópias antigas e forks | não       |

## Como relatar uma vulnerabilidade

Relate problemas de segurança no próprio Cofre de Vidro **em privado**, pelos avisos de segurança do GitHub: abra a aba **Security and quality** do repositório e escolha **Report a vulnerability**, ou vá direto ao [formulário de aviso privado](https://github.com/ryanvmorais/cofre-de-vidro/security/advisories/new). Não abra issue nem pull request público para isso.

Inclua o necessário para reproduzir: o commit, o que você fez, o que esperava e o que aconteceu, e o impacto que você enxerga. Use só senhas, contas e nomes inventados, nunca uma senha em uso, sua ou de outra pessoa.

Nós nos comprometemos a **confirmar o recebimento em até 7 dias** e a enviar uma primeira avaliação em até 14.

## Política de divulgação

Seguimos a divulgação coordenada. A correção é preparada em privado, publicada, e só então o aviso é divulgado; o prazo máximo é de **90 dias** a partir do relato, menos quando a correção ficar pronta antes. Damos o crédito ao relator no aviso, a menos que ele peça para não aparecer.

## Escopo

O Cofre de Vidro é um site estático: tudo roda no navegador de quem abre a página. Não tem servidor, banco de dados, conta de usuário nem formulário que envie dados a nós.

**Relate aqui** (vulnerabilidade no próprio Cofre de Vidro): qualquer coisa que permita usar o site contra quem o visita, ou que quebre uma das garantias do [README](README.md#o-que-ele-garante). Por exemplo:

- um dado digitado na página saindo do navegador (numa requisição, num log ou num armazenamento que não esteja documentado);
- um texto que consiga executar script ou injetar marcação na página;
- qualquer requisição, script, fonte ou imagem de terceiros que a página passe a carregar;
- um workflow do repositório que exponha um token ou rode código de um pull request de fora com permissão de escrita.

**Não é vulnerabilidade no Cofre de Vidro**: a fraqueza dos cofres de demonstração, que são fracos de propósito para serem abertos, ou um texto explicativo errado. Abra uma issue comum.
