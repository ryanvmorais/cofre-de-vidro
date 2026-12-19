# Specs

O Cofre de Vidro é construído com spec-driven development. Cada funcionalidade é desenhada como uma spec em `specs/NNN-nome/` antes de ser implementada, conduzida por um fluxo de quatro fases com aprovação humana entre elas. As specs são Markdown puro e continuam legíveis sem nenhuma ferramenta.

## Convenções

- **Numeração:** `NNN` sequencial, três dígitos (`001`, `002`, …), na ordem em que as specs são abertas. O nome é curto e em português (`001-fundacao`). A `001` é a fundação do repositório.
- **Arquivos:** cada spec tem `requirements.md` (o quê e por quê), `design.md` (como) e `tasks.md` (a quebra executável). Os três levam o mesmo frontmatter: `feature`, `status`, `date`, `related`, `origin`.
- **Fases e portões:** `requirements → design → tasks → implementação`. Cada fase termina com aprovação humana explícita antes de a próxima começar.
- **PRs:** a `001` vai inteira, documentos e esqueleto, num PR único. Nas outras, um PR leva os três documentos depois da aprovação das tarefas, e a execução vai nos PRs que a linha `PR:` de cada etapa do `tasks.md` planeja: uma etapa grande pode virar vários PRs, e etapas pequenas seguidas podem ir num só. Todo PR deixa a `main` verde, com o teste junto do código que ele guarda. O PR dos documentos e os de execução usam `Refs #N`; o último, `Closes #N`.
- **Status válidos:** `rascunho` → `aprovado` → `em andamento` → `concluído`. `origin: concepção` para spec escrita antes da implementação; `engenharia reversa` só para documentar algo já terminado.
- **Critério de aceite:** Given / When / Then, um item por cenário.
- **Rastreabilidade:** requisitos são `RF-NN` (funcional) e `RNF-NN` (não funcional). Cada tarefa e cada decisão de design cita o requisito que atende.
- **Decisões:** cada decisão de design é um bloco `### ADR-N` no `design.md` (decisão, alternativas, porquê, trade-off).
- **Desvios:** o que a implementação mudou em relação ao texto aprovado vai, numerado, para a seção `## Desvios` do `design.md`, citando o RF ou o ADR; medições e o "como ficou" vão para `## Notas de implementação`. Desvio que muda o comportamento de um RF ou reverte um ADR volta antes à aprovação do documento.
- **Idioma:** as specs são em português, como o código.

## Como uma spec é testada

1. **A lógica tem teste unitário.** Cada função é testada chamando-a com entradas montadas no próprio teste, nunca pela página inteira.
2. **Senha, conta e nome em teste são sempre inventados.** Nunca uma senha em uso, um hash ou um cofre de verdade.
3. **Entrada hostil é testada, não presumida:** cada defesa (uma regra de lint, um arquivo adulterado, um texto com marcação) tem pelo menos um teste que alimenta o ataque e espera a recusa.
4. **Nenhum teste fala com a rede nem espera o relógio.** O que viria de fora é escrito no teste.
5. **Todo teste novo ou mudado é visto falhando uma vez.** Antes do commit, sabote a linha que ele guarda (inverta a condição, troque o valor, tire a guarda), confira que ele fica vermelho e desfaça a sabotagem; o PR diz o que foi sabotado e o resultado. Teste de "não acontece" leva um controle positivo: a mesma asserção, numa entrada em que a coisa existe, falha.
6. **O portão de qualidade é a última tarefa de cada etapa**, com o resultado real registrado.

## Fluxo

```text
requirements → design → tasks → implementação
```

Nenhuma fase começa sem a aprovação explícita da anterior.

| Fase           | O que acontece                                                                          |
| -------------- | --------------------------------------------------------------------------------------- |
| Requisitos     | Abre `specs/NNN-nome/` com o `requirements.md` em `rascunho`                            |
| Design         | Escreve o `design.md` depois de os requisitos serem aprovados                           |
| Tarefas        | Escreve o `tasks.md` depois de o design ser aprovado                                    |
| Implementação  | Executa as tarefas uma a uma e registra o resultado de cada portão de qualidade         |
| Acompanhamento | O `status` do frontmatter e a tabela do roadmap abaixo dizem em que fase cada spec está |

## Roadmap

O site não tem versão numerada. A tabela ganha uma linha quando a spec é aberta.

| Spec                   | Escopo                                                                                                                            | Status       |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------- | ------------ |
| [001](001-fundacao/)   | A fundação: portão de qualidade, guardas do navegador, CI, cadeia de suprimentos, proteção da `main`, hooks, marca e documentação | concluído    |
| [002](002-site/)       | O site: página inicial, os cinco níveis de cofre, o guia do gerenciador, licenças e página de erro                                | concluído    |
| [003](003-hospedagem/) | A hospedagem: o site num endereço público, os cabeçalhos de segurança, o deploy da `main` e a conferência do que foi publicado    | em andamento |
