---
feature: Fundação, com site sem build, guardas do navegador, portão de qualidade, CI e marca
status: concluído
date: 2026-12-18
related: []
origin: concepção
---

# 001 — Fundação — Requisitos

Issue de acompanhamento: [#2](https://github.com/ryanvmorais/cofre-de-vidro/issues/2).

## Contexto e problema

O Cofre de Vidro será um site estático em que a pessoa que estuda faz o papel de quem ataca e abre cofres de senhas fictícios, do texto puro ao Argon2id, para ver no navegador o que protege uma senha guardada e o que não protege. Tudo roda no navegador de quem visita: os cofres, o ataque de dicionário e a criptografia.

Antes do primeiro cofre, toda funcionalidade precisa do mesmo chão: código que o navegador carrega sem build, uma sequência de qualidade que significa o mesmo no computador e no CI, uma cadeia de suprimentos que não aceita versão recém-publicada e guardas contra os dois erros que mais custariam a um site sobre segurança: montar HTML a partir de texto e mandar dados para fora do navegador.

O repositório é público desde o primeiro commit. Isso define vários requisitos: o histórico não se desfaz, nada sensível pode entrar nele, e os arquivos de comunidade e de segurança nascem com o projeto.

## Objetivos

- Um **site sem build**: o `.js` do repositório é o que o navegador executa.
- **Uma sequência de qualidade** (Prettier, ESLint, `tsc` em modo `strict` e `node --test`) que roda igual no hook de pre-commit e no CI.
- **Guardas do navegador**: o lint recusa, em `public/**`, montar HTML a partir de texto e abrir conexão de rede, e cada regra tem teste.
- **Higiene de cadeia de suprimentos**: lockfile, espera de 7 dias para versão nova, Dependabot, `pnpm audit`, CodeQL, `dependency-review` e Actions fixadas por SHA.
- **Proteção da `main`**: PR obrigatório, só squash, histórico linear e os checks de qualidade exigidos.
- **Uma marca com fonte única**: o ícone oficial em SVG, guardado por teste, e a imagem de social preview feita dele.
- **Documentação para quem clona**: README em português e em inglês, guia de contribuição, política de segurança, código de conduta, mapa da stack, `CLAUDE.md` e o índice das specs.
- **Impessoalidade guardada por teste**: nenhum arquivo versionado fala com uma pessoa em particular.

## Não-objetivos

- Os cofres, o ataque de dicionário, a criptografia e as páginas do site.
- Publicação, hospedagem, domínio, política de segurança de conteúdo (CSP) e cabeçalhos HTTP.
- Lighthouse: não há página servida nesta spec.
- OpenSSF Scorecard.
- Versão numerada e `CHANGELOG`: o site não tem versão publicada.

## Personas

- Como **mantenedor**, quero um portão local e um CI que concordem, para que um check verde signifique o mesmo que um clone limpo e uma mudança quebrada nunca chegue à `main`.
- Como **contribuidor**, quero uma sequência de comandos documentada e um hook que a execute, para saber se a minha mudança passa antes de abrir o PR.
- Como **pessoa que estuda** com o site, quero que nada do que acontece na página saia do meu navegador, para poder experimentar sem receio.

## Requisitos funcionais

### RF-01 — Rodar o portão de qualidade antes de cada commit

- **Given** um clone com as dependências instaladas
  **When** se roda `pnpm format:check`, `pnpm lint`, `pnpm typecheck` e `pnpm test`, nessa ordem
  **Then** cada etapa sai com código 0, e é exatamente a sequência do hook `.githooks/pre-commit` e do job `qualidade` do CI.
- **Given** o hook ligado com `git config core.hooksPath .githooks`
  **When** uma etapa falha
  **Then** o commit é abortado e a etapa que falhou aparece na saída.

### RF-02 — Reproduzir o ambiente a partir do lock

- **Given** um clone novo com o Node e o pnpm das versões declaradas
  **When** se roda `pnpm install --frozen-lockfile`
  **Then** o ambiente sai do `pnpm-lock.yaml`, sem alterá-lo.
- **Given** um `pnpm-lock.yaml` que não bate com o `package.json`
  **When** o CI instala as dependências
  **Then** o job falha antes de rodar qualquer verificação.
- **Given** uma versão publicada há menos de 7 dias
  **When** o pnpm resolve as dependências
  **Then** essa versão não entra no lock.

### RF-03 — Recusar HTML montado a partir de texto

- **Given** um arquivo em `public/**` que usa `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `document.write` ou `document.writeln`
  **When** se roda `pnpm lint`
  **Then** o lint falha, apontando o arquivo, a linha e a regra.
- **Given** um arquivo em `public/**` que monta a interface com `createElement` e `textContent`
  **When** se roda `pnpm lint`
  **Then** o lint passa.

### RF-04 — Recusar conexão de rede no código do navegador

- **Given** um arquivo em `public/**` que usa `fetch`, `XMLHttpRequest`, `WebSocket`, `EventSource` ou `navigator.sendBeacon`
  **When** se roda `pnpm lint`
  **Then** o lint falha, apontando o arquivo, a linha e a regra.
- **Given** um arquivo em `public/**` que importa outro módulo de `public/` por caminho relativo
  **When** se roda `pnpm lint`
  **Then** o lint passa.

### RF-05 — Rodar o portão no CI

- **Given** um PR aberto contra a `main`, um push na `main` ou um disparo manual
  **When** o CI roda
  **Then** o job `qualidade` executa o portão do RF-01, e o job `seguranca` executa `pnpm audit` sobre o lockfile.
- **Given** os workflows em `.github/workflows/`
  **When** são lidos
  **Then** toda `uses:` está fixada por SHA de commit com a versão em comentário, o runner é `ubuntu-26.04` e as permissões são somente leitura por padrão.

### RF-06 — Analisar o código e as dependências novas sem travar o PR

- **Given** um PR que altera código ou workflows
  **When** o CodeQL roda (JavaScript e GitHub Actions)
  **Then** os alertas aparecem na aba de segurança, sem ser check exigido pelo ruleset.
- **Given** um PR que acrescenta ou atualiza uma dependência
  **When** o `dependency-review` roda
  **Then** ele aponta a vulnerabilidade conhecida da versão nova, sem ser check exigido pelo ruleset.

### RF-07 — Manter dependências e Actions em dia

- **Given** o `dependabot.yml`
  **When** a agenda semanal dispara
  **Then** abre um PR por ecossistema (npm e GitHub Actions), com minor e patch agrupados, major em PR separado, e propõe uma release só depois de 7 dias.
- **Given** um aviso do `pnpm audit` aceito de propósito
  **When** ele é registrado no `pnpm-workspace.yaml`
  **Then** vale só para dependência de desenvolvimento e traz ao lado o motivo e a condição de saída.

### RF-08 — Proteger a `main`

- **Given** o ruleset `proteger-main`
  **When** alguém tenta alterar a `main`
  **Then** só um PR passa: squash, histórico linear, sem deleção nem force-push, e com `qualidade` e `seguranca` aprovados.

### RF-09 — Ter um ícone oficial com fonte única

- **Given** o SVG oficial em `docs/images/`
  **When** o teste do logo roda
  **Then** o arquivo tem `viewBox`, `role="img"`, `aria-label` e `<title>`, e não tem `script`, `foreignObject`, `style`, atributo de evento nem referência a arquivo de fora.
- **Given** a imagem de social preview em `docs/images/`
  **When** é comparada ao SVG oficial
  **Then** mostra o mesmo ícone, em 1280 × 640 px.

### RF-10 — Documentar o projeto para quem clona

- **Given** o repositório
  **When** alguém o abre
  **Then** encontra `README.md` em português e `README.en.md` em inglês, com as mesmas seções na mesma ordem e o link para o outro idioma na primeira linha abaixo do título, além de `CONTRIBUTING.md` com o portão, `SECURITY.md` com o relato privado de vulnerabilidade, `CODE_OF_CONDUCT.md`, `docs/stack.md`, `CLAUDE.md` e `specs/README.md` com o roadmap.

### RF-11 — Guardar a impessoalidade

- **Given** um arquivo versionado que traz o nome do mantenedor fora de autoria, licença e contatos, um comando de ferramenta que só existe fora do repositório, um caminho de máquina, um link de sessão de assistente ou um link para nota de memória de assistente
  **When** o teste de impessoalidade roda
  **Then** ele falha, apontando o arquivo, a linha e o padrão.
- **Given** o nome do mantenedor no `LICENSE`, no campo `author` do `package.json` ou nos contatos do `SECURITY.md` e do `CODE_OF_CONDUCT.md`
  **When** o teste de impessoalidade roda
  **Then** ele passa.

### RF-12 — Dar ao assistente de código o mesmo portão

- **Given** o `.claude/settings.json` do repositório
  **When** o assistente edita um arquivo
  **Then** o arquivo é formatado pelo Prettier, e a edição à mão de arquivo gerado (como o `pnpm-lock.yaml`) é recusada.

## Requisitos não-funcionais

### RNF-01 — Sem build

Nenhum passo transforma o código antes de ele chegar ao navegador: o `package.json` não tem script de build nem bundler, e todo `.js` de `public/js/` é um módulo ES que o Node também importa sem transformação.

### RNF-02 — Tipos sem compilar

O `tsc --noEmit` confere o JSDoc em modo `strict` com `noUncheckedIndexedAccess`, e nada é emitido.

### RNF-03 — Testes offline e determinísticos

A suíte não usa rede, relógio nem dado real, e não espera tempo de verdade: as entradas são montadas no próprio teste.

### RNF-04 — Espera de 7 dias para versão nova

Uma versão publicada há menos de 7 dias não entra no lock (`minimumReleaseAge` do pnpm), não é proposta pelo Dependabot (`cooldown`) e não é fixada nas Actions.

### RNF-05 — Versões declaradas

O `package.json` declara o pnpm em `packageManager` e o piso do Node em `engines` (Node 26, a linha LTS mais nova).

### RNF-06 — Repositório público desde o primeiro commit

Nenhum segredo, dado real ou arquivo privado no histórico. O `.gitignore` cobre `.env`, `.env.*` e o estado local do Wrangler, e os commits usam o endereço noreply do GitHub.

### RNF-07 — Custo zero

Tudo o que a fundação usa é gratuito para repositório público: GitHub Actions, CodeQL, `dependency-review`, Dependabot e ruleset.

### RNF-08 — Licença permissiva

O código é distribuído sob a Apache-2.0.

## Perguntas em aberto

Nenhuma.

## Decisões resolvidas

1. O projeto é JavaScript puro, sem build, e o TypeScript serve só para conferir o JSDoc.
2. A hospedagem fica fora desta spec, porque a CSP e os cabeçalhos dependem das bibliotecas que as páginas usam.
3. A guarda de rede vale desde o primeiro commit, porque o site promete que nada sai do navegador de quem o usa. Liberar uma conexão exige mudar a regra de lint numa spec, com o motivo.
4. CodeQL e `dependency-review` não são checks exigidos: um alerta novo não trava o PR que o conserta.
5. O OpenSSF Scorecard fica de fora: num site sem release, parte da nota não se aplica e o ganho não paga o workflow.
6. A licença é a Apache-2.0, que traz concessão expressa de patentes e convive com bibliotecas MIT.
7. Node 26 LTS e pnpm 12 são as ferramentas de desenvolvimento; o site não roda em Node.

## Testes

- `test/guardas-lint.test.js`: cada regra do RF-03 e do RF-04 contra um trecho que deve falhar e um que deve passar.
- `test/logo.test.js`: a construção do SVG oficial (RF-09).
- `test/impessoalidade.test.js`: os padrões do RF-11, com os casos que casam e os que não casam.
- Cada teste é visto falhando uma vez, com a guarda sabotada, antes de entrar.
- O CI roda o portão completo em todo PR.
