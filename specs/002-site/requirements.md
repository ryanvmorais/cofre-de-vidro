---
feature: O site, com a página inicial, os cinco cofres, o guia do gerenciador, as licenças e a página de erro
status: concluído
date: 2026-12-18
related: [001-fundacao/requirements.md]
origin: concepção
---

# 002 — O site — Requisitos

Issue de acompanhamento: [#3](https://github.com/ryanvmorais/cofre-de-vidro/issues/3).

## Contexto e problema

A fundação (spec 001) deixou o repositório pronto para receber páginas: código sem build, portão de qualidade, guardas que recusam conexão de rede e HTML montado a partir de texto, CI e marca. Ainda não há nenhuma página em `public/`.

Quem estuda segurança de dados ouve que "a senha é guardada criptografada" sem ver o que isso protege. Codificar parece criptografar, uma senha mestra fraca derruba uma cifra boa, e a cifra mais forte não ajuda contra um computador infectado. Material em português que deixe a pessoa fazer o ataque e ver cada proteção ceder ou resistir é raro.

Esta spec entrega o site: uma página inicial, cinco níveis de cofre fictício (do texto puro ao Argon2id, e o que a criptografia não resolve), um guia para escolher um gerenciador de senhas, a página de licenças e a página de erro. Tudo roda no navegador de quem visita, contra cofres que o próprio site traz.

## Objetivos

- **Cinco níveis jogáveis**, cada um com um ataque que roda de verdade no navegador (ou, no nível 5, uma encenação declarada como tal), a explicação do que aconteceu e a correção.
- **Ataques medidos no aparelho de quem visita**: todo tempo mostrado é medido na hora ou calculado com a conta à vista.
- **O código Python do erro e o da correção** em cada nível, igual a um arquivo do repositório que o CI executa.
- **Um guia do gerenciador** que ajuda a escolher por critérios, sem indicar produto.
- **Um site que funciona com teclado, leitor de tela, tema escuro, movimento reduzido e sem JavaScript**, do celular de 360 px ao desktop.
- **Nada sai do navegador**: sem rede, sem recurso de outra origem e sem armazenamento, com a CSP declarada em cada página.

## Não-objetivos

- Hospedagem, domínio, cabeçalhos HTTP e publicação do site.
- Versão em outra língua: o site é em português (`pt-BR`).
- Citar, comparar ou recomendar gerenciador de senhas por nome.
- Atacar cofre, arquivo, hash ou senha de quem visita: o site não recebe nenhum deles.
- Gerador de senhas e medidor de força de senha.
- Analytics, contagem de visitas ou qualquer coleta.

## Personas

- Como **pessoa que estuda**, quero quebrar um cofre com as minhas mãos e ver em quanto tempo ele cai, para entender por que codificar não é criptografar e por que a senha mestra pesa mais que o algoritmo.
- Como **professor**, quero projetar uma página em aula e rodar o ataque ao vivo, com a página respondendo sem travar e sem depender da rede da sala, para mostrar o conceito em vez de descrevê-lo.
- Como **quem procura um gerenciador de senhas**, quero perguntas objetivas e onde achar cada resposta, para decidir sem depender de propaganda.

## Requisitos funcionais

### RF-01 — Navegar entre as páginas

- **Given** qualquer página do site
  **When** ela abre
  **Then** mostra o link "Pular para o conteúdo", o cabeçalho com a marca (que leva ao início) e os itens Início, Níveis (1 a 5), "Como escolher um gerenciador" e "Código no GitHub" (que leva ao repositório), e o rodapé com "O projeto", "Outras ferramentas", o aviso de que senhas, contas e nomes são inventados e "Código aberto · Apache-2.0".
- **Given** uma tela com menos de 900 px
  **When** se ativa o botão de menu
  **Then** os itens abrem num painel, e o ícone do botão passa de três linhas para um X.
- **Given** o painel do menu aberto numa tela com menos de 900 px
  **When** o Tab passa do último item para o conteúdo
  **Then** o painel fecha, e o elemento em foco fica à vista.
- **Given** uma tela com 900 px ou mais e o menu "Níveis" aberto
  **When** se tecla Esc ou se clica fora dele
  **Then** o menu fecha.
- **Given** a página do nível N
  **When** se chega ao fim dela
  **Then** há o link para o nível N+1 (no nível 5, para o guia do gerenciador) e o de volta ao nível N−1 (no nível 1, ao início).

### RF-02 — Funcionar sem JavaScript

- **Given** um navegador com JavaScript desligado
  **When** se abre a página inicial, a de licenças ou a de erro
  **Then** a página aparece inteira e todos os links funcionam.
- **Given** um navegador com JavaScript desligado
  **When** se abre um nível
  **Then** o texto e o código aparecem, o botão do ataque fica desabilitado, o cofre aparece com o conteúdo embaralhado e um aviso diz que aquela parte roda no navegador e precisa de JavaScript.
- **Given** um navegador com JavaScript desligado
  **When** se abre o guia do gerenciador
  **Then** as perguntas e o texto aparecem, e um aviso diz que a contagem precisa de JavaScript.

### RF-03 — Avisar quando o navegador não roda o ataque

- **Given** um navegador sem a Web Crypto, sem Worker ou sem WebAssembly
  **When** se dispara um ataque que depende deles
  **Then** o ataque para, o visor mostra o erro, a mensagem diz que o navegador não oferece a criptografia que a página usa e pede um navegador atualizado, e o botão vira "Tentar de novo".
- **Given** um navegador em que o Worker do nível 4 não responde ao primeiro pedido
  **When** acaba o prazo da primeira resposta, no ataque, na medida neste aparelho ou na abertura do arquivo adulterado
  **Then** a página para de esperar, avisa que o cálculo não respondeu, sem dizer que falta criptografia ao navegador, e oferece tentar de novo, com um Worker novo.

### RF-04 — Mostrar o código Python do erro e o da correção

- **Given** a página de um nível
  **When** se chega à seção "O código do erro e o da correção"
  **Then** aparecem dois trechos de Python, um que guarda as senhas do jeito que o nível ataca e outro que corrige, cada um idêntico, caractere por caractere, a um arquivo `.py` do repositório.
- **Given** os arquivos `.py` dos cinco níveis
  **When** o CI roda
  **Then** cada arquivo é executado e confere o próprio resultado (a correção recusa o que o erro aceita), e um arquivo que falha reprova o PR.

### RF-05 — Nível 1: ler um cofre sem tranca

- **Given** os quatro arquivos de texto do cofre (um deles com as contas)
  **When** se escolhe um arquivo e se ativa "Levar este arquivo"
  **Then** o cofre abre e mostra o conteúdo, e o status diz se havia senha nele.
- **Given** uma combinação de disfarces (outro nome, dez pastas abaixo, arquivo oculto, misturado a 5.000 arquivos)
  **When** se ativa "Esconder e deixar procurar"
  **Then** uma busca pelo conteúdo acha o arquivo das senhas, e o status diz em que posição e em quanto tempo, medido no aparelho, e que esconder não tranca.
- **Given** nenhum disfarce marcado
  **When** se ativa "Esconder e deixar procurar"
  **Then** o status diz que nada foi escondido.

### RF-06 — Nível 2: desfazer o Base64

- **Given** o cofre guardado em Base64
  **When** se escolhe "Testar senhas, uma a uma" e se ativa "Abrir o cofre"
  **Then** o cofre não abre, o visor diz que não há chave e o status explica que o Base64 não usa chave nenhuma.
- **Given** o mesmo cofre
  **When** se escolhe "Desfazer o Base64" e se ativa "Abrir o cofre"
  **Then** o cofre abre, as senhas aparecem e o status mostra o tempo médio de uma decodificação, medido no aparelho, sem que nenhuma senha tenha sido pedida.
- **Given** um disfarce (Base64, Base64 duas vezes, hexadecimal, de trás para a frente em Base64)
  **When** se ativa "Disfarçar e deixar atacar"
  **Then** o atacante combina as ferramentas que conhece, desfaz o disfarce e mostra os passos, o número de tentativas e o tempo medido.
- **Given** a seção "Como três letras viram quatro"
  **When** se escolhe uma das palavras de exemplo
  **Then** aparecem os mesmos 24 bits em três grupos de 8 e em quatro grupos de 6, com o resultado em Base64.

### RF-07 — Nível 3: atacar a senha mestra fraca

- **Given** o cofre cifrado com AES-GCM e chave derivada por PBKDF2-SHA-256 com 1.000 iterações
  **When** se marcam os finais que o ataque tenta (números, anos, símbolos, inicial maiúscula)
  **Then** a conta do número de palpites aparece antes do ataque (palavras × finais × variações).
- **Given** essa lista
  **When** se ativa "Atacar o cofre"
  **Then** o ataque roda palpite a palpite contra o cofre, o visor mostra cada palpite, e no fim ou o cofre abre e o status diz a senha mestra, o número do palpite e o tempo medido, ou a lista acaba e o status diz que nenhum palpite abriu.
- **Given** nenhum final marcado
  **When** se ativa "Atacar o cofre"
  **Then** o cofre resiste, porque a senha mestra não está entre as palavras sozinhas.
- **Given** o ataque em câmera lenta
  **When** se ativa "Pular para o fim"
  **Then** o resultado aparece sem a animação.

### RF-08 — Nível 3: trancar com outra senha e outro custo

- **Given** três senhas mestras de exemplo (palavra com final previsível, a mesma com maiúscula e símbolo, cinco palavras sorteadas) e dois custos de derivação (1.000 e 600.000 iterações)
  **When** se escolhe uma combinação e se ativa "Trancar e deixar atacar"
  **Then** a página cifra um cofre novo com a Web Crypto e o ataca com a lista completa, e o status diz se ele caiu, em que palpite e em quanto tempo, ou a quantos palpites e a quanto tempo de ataque resistiu.
- **Given** o custo de 600.000 iterações
  **When** o ataque roda
  **Then** o tempo total é estimado a partir de palpites medidos, a conta aparece no status, e a senha que cai é conferida contra o cofre com um palpite real.
- **Given** a tabela das seis combinações
  **When** se ativa "Testar" numa célula
  **Then** a combinação é escolhida, o ataque roda e a célula passa a mostrar o resultado.

### RF-09 — Nível 4: atacar o Argon2id

- **Given** dois cofres cifrados com AES-GCM e chave derivada por Argon2id (19 MiB, 2 passadas, 1 via), um com senha de palavra e final previsível e outro com cinco palavras sorteadas
  **When** se escolhe um cofre e se ativa "Atacar o cofre"
  **Then** o ataque roda em velocidade real, sem travar a página, contra uma lista fixa de 500 palpites, e o primeiro cofre abre no palpite 237 enquanto o segundo resiste à lista inteira.
- **Given** o ataque em andamento
  **When** se ativa "Pular para o fim"
  **Then** o ataque para e o tempo total é estimado pelo tempo medido por palpite, com a conta à vista.
- **Given** a tabela de custos
  **When** se ativa "Medir neste aparelho"
  **Then** a tabela mostra o tempo de um palpite e de 237 palpites com PBKDF2 de 1.000 iterações e com Argon2id, e a memória de cada um, medidos no aparelho.

### RF-10 — Nível 4: adulterar o arquivo cifrado

- **Given** o cofre cifrado com AES-CTR (sem conferência de integridade) e um ou mais bytes trocados
  **When** se ativa "Deixar a Dora abrir"
  **Then** o cofre abre sem aviso e mostra uma senha diferente da guardada, em destaque.
- **Given** o mesmo cofre cifrado com AES-GCM e um ou mais bytes trocados
  **When** se ativa "Deixar a Dora abrir"
  **Then** o cofre recusa abrir, mesmo com a senha certa, e o status diz quantos bytes mudaram e que a etiqueta não bateu.
- **Given** nenhum byte trocado
  **When** se ativa "Deixar a Dora abrir"
  **Then** o cofre abre normalmente, com qualquer das duas cifras.

### RF-11 — Nível 5: ver o que a criptografia não resolve

- **Given** o cofre forte do nível 4 e três problemas (vírus no computador, página falsa, senha mestra esquecida)
  **When** se escolhe um problema e se ativa "Ver o que acontece"
  **Then** a encenação mostra o resultado: o vírus copia as contas que a dona viu, a página falsa leva a conta do banco e a senha esquecida deixa o cofre fechado para sempre. O texto declara que nada ali roda de verdade.
- **Given** uma combinação de proteções (senha mestra mais longa, sistema atualizado e sem programa pirata, gerenciador que confere o endereço, verificação em duas etapas, senha mestra em papel em casa)
  **When** se ativa "Repetir os três problemas"
  **Then** a tabela mostra, para cada problema, o resultado só com o cofre forte e com as proteções escolhidas ("Falha", "Ajuda" ou "Resolve"), e o visor mostra quantos dos três foram resolvidos.
- **Given** nenhuma proteção marcada, ou só a senha mais longa
  **When** se ativa "Repetir os três problemas"
  **Then** nenhum problema é resolvido, e o status diz por quê.

### RF-12 — Responder às perguntas do gerenciador

- **Given** as seis perguntas (auditoria externa, nem a empresa lê o cofre, preenche só no endereço certo, verificação em duas etapas, plano para a senha mestra esquecida, exportação completa), cada uma com Sim, Não e Não sei
  **When** se responde uma pergunta
  **Then** a ficha dela no cofre muda (verde no sim, rachada no não, cinza no não sei), o visor mostra quantos "sim" há de 6 e o status junta o que falta: os pontos com "não", o que descobrir nos com "não sei" e as perguntas sem resposta.
- **Given** as seis respostas "sim"
  **When** a última é dada
  **Then** o status diz que o gerenciador passa nos seis pontos e aponta os passos para mudar sem perder nada.
- **Given** ao menos uma resposta
  **When** se ativa "Limpar as respostas"
  **Then** as respostas e as fichas voltam ao início e o foco vai para a primeira pergunta.
- **Given** o cofre das fichas fora da tela
  **When** se rola entre as perguntas
  **Then** uma barra presa no pé da tela repete as fichas e o visor (no celular, na largura da tela; no desktop, no pé da coluna das perguntas).

### RF-13 — Licenças, erro, ícone e imagem social

- **Given** a página de licenças
  **When** ela abre
  **Then** diz que o código, a lista de palavras e as contas de exemplo são do projeto, sob a Apache-2.0, e lista cada componente de terceiros servido pelo site (a biblioteca do Argon2id e as fontes) com origem, versão, arquivo e o texto completo da licença.
- **Given** um endereço que não leva a nenhuma página
  **When** o servidor devolve a página de erro
  **Then** ela diz que o cofre está vazio e oferece "Voltar ao início" e "Ir para o nível 1", com o mesmo cabeçalho e rodapé.
- **Given** qualquer página
  **When** ela é aberta ou compartilhada
  **Then** declara o ícone oficial (SVG e `apple-touch-icon`), título e descrição próprios e a imagem social de 1200 × 630 px.

## Requisitos não-funcionais

### RNF-01 — Nada sai do navegador e nada fica guardado

Nenhuma página faz conexão de rede, carrega recurso de outra origem (fonte, script, estilo ou imagem) ou usa `localStorage`, `sessionStorage`, cookie ou IndexedDB. As fontes são servidas pelo próprio site. Cada página declara uma CSP por `<meta>` que só permite a própria origem, com uma única exceção, `'wasm-unsafe-eval'`, nas páginas que rodam o Argon2id. Links para outros sites são só navegação.

### RNF-02 — Nenhuma senha digitada

O site não tem campo de texto nem envio de arquivo: toda escolha é por botão, rádio ou caixa de marcar. Senhas, contas, nomes e cofres são inventados e vêm no próprio site.

### RNF-03 — Criptografia só de biblioteca consolidada

PBKDF2, AES-GCM e AES-CTR vêm da Web Crypto do navegador. O Argon2id vem de uma biblioteca consolidada, servida pelo próprio site, com a versão fixada e a licença na página de licenças. Nenhum algoritmo criptográfico é escrito no projeto.

### RNF-04 — Nenhum número inventado

Todo tempo mostrado é medido no aparelho de quem visita ou calculado a partir de uma medição, com a conta à vista. Todo número fixo no texto (palpites, memória, quantidade que cabe numa placa de vídeo) vem com a conta que o produz.

### RNF-05 — Acessível

As páginas atendem à WCAG 2.2 nível AA e se usam por inteiro pelo teclado, com foco visível. O resultado de cada ataque e o da medida neste aparelho são anunciados por região de status, também quando um erro se repete. Todo bloco de código e de licença tem nome para o leitor de tela, que lê separados os campos do papel do cofre. Com `prefers-reduced-motion`, a animação do cofre e a câmera lenta são puladas. Com `forced-colors`, o cofre e as fichas continuam legíveis, a senha trocada do nível 4 continua marcada, e a borda do chão da sala não aparece por trás dos textos e dos botões.

### RNF-06 — Temas pelo sistema

O site segue o tema claro ou escuro do sistema, sem botão nem preferência guardada.

### RNF-07 — Navegadores e larguras

As páginas funcionam nas duas últimas versões estáveis de Chrome, Edge, Firefox e Safari, no celular e no desktop, de 360 px de largura em diante, sem rolagem horizontal.

### RNF-08 — O ataque não trava a página

O Argon2id roda num Worker, e os ataques do nível 3 cedem a vez ao navegador a cada quadro: durante um ataque, a página continua respondendo e "Pular para o fim" funciona.

### RNF-09 — Igual ao desenho de referência

Cada página segue o desenho de referência registrado no `design.md` desta spec, a 390 e 1280 px, nos dois temas, elemento por elemento.

### RNF-10 — Python só no CI

Os arquivos `.py` dos níveis rodam no CI, com o Python e as bibliotecas fixados num lock gerenciado pelo `uv`. Nada de Python vai ao navegador, e o site continua sem build.

## Perguntas em aberto

Nenhuma.

## Decisões resolvidas

1. Uma spec só para o site inteiro, com uma etapa por página: as páginas dividem o mesmo cofre, o mesmo motor de ataque e o mesmo CSS.
2. Os cinco níveis entram nesta spec. Sem o nível 5, o site terminaria sem dizer o que a criptografia não resolve.
3. Hospedagem, cabeçalhos HTTP e publicação ficam fora desta spec. A CSP vai na própria página, e o site funciona em qualquer servidor estático.
4. O guia do gerenciador não cita produto: nome de produto envelhece, soa como recomendação e pede manutenção. A página ensina os critérios e onde conferir cada um.
5. O código Python mostrado é igual a um arquivo do repositório que o CI executa. Num site educativo, código errado na tela é o defeito mais caro.
6. O texto de cada página é revisado seção por seção na etapa em que a página é escrita, não num lote no fim.
7. O site é só em português.

## Testes

- Cada módulo de lógica (montagem das listas de palpites, contas de estimativa, codificação e decodificação, adulteração de bytes, regras do nível 5 e do gerenciador) tem teste unitário com entradas montadas no próprio teste.
- A criptografia é testada pela Web Crypto do Node e pela mesma biblioteca do Argon2id, com cofres e senhas inventados e custo reduzido onde o teste só confere a lógica.
- Um teste confere que cada trecho de Python das páginas é idêntico ao arquivo `.py` correspondente (RF-04), e o CI executa os arquivos.
- Um teste confere a CSP de cada página e que nenhuma página referencia outra origem (RNF-01), com um controle positivo que falha ao receber um recurso externo.
- Cada página é comparada ao desenho de referência a 390 e 1280 px, nos dois temas (RNF-09), e conferida com um verificador automático de acessibilidade (RNF-05).
- Nenhum teste usa rede ou espera tempo de verdade: o tempo medido é injetado.
- Cada teste é visto falhando uma vez, com a guarda sabotada, antes de entrar.
