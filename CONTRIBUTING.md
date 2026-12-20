# Contribuindo com o Cofre de Vidro

Obrigado pelo interesse em melhorar o Cofre de Vidro. Ao participar, você concorda em seguir o [Código de Conduta](CODE_OF_CONDUCT.md).

Contribuições são bem-vindas: correções de erros, textos que podem ficar mais claros e ideias novas. Se for algo grande, abra uma issue antes de escrever código, para combinarmos o caminho. Dúvidas também vão numa issue.

## Desenvolvimento

O projeto usa [pnpm](https://pnpm.io/pt/). `pnpm install` instala as ferramentas de desenvolvimento (ESLint, Prettier, TypeScript como verificador de JSDoc, `@types/node` e o Playwright com o axe, para os testes no navegador) e a `hash-wasm`, a única biblioteca que vai ao navegador, da qual o site usa só o Argon2id. O site **não tem build**: o que vai ao navegador são os arquivos de `public/` como estão no repositório, e a cópia da `hash-wasm` em `public/vendor/` sai do pacote pelo `pnpm vendor`, que se roda de novo depois de cada atualização dela (o `test/vendor.test.js` reprova a cópia velha). O código Python que as páginas mostram fica em `python/`, gerenciado pelo [uv](https://docs.astral.sh/uv/); ele só roda nos testes, nunca no navegador.

Para ver o site enquanto mexe nele, use o servidor do repositório, `node e2e/servidor.mjs`, e abra [http://127.0.0.1:4173/](http://127.0.0.1:4173/). O endereço de cada página não tem `.html` (`/nivel-1`), e todo link interno é escrito assim: o `e2e/links.spec.js` reprova o que tem `.html`, porque ele redireciona.

O preparo do ambiente e os comandos do portão de qualidade estão na seção [Desenvolvimento](README.md#desenvolvimento) do README.

## Antes de abrir um pull request

Rode o portão de qualidade inteiro e confira que ele está verde: o hook de pre-commit e o CI rodam a mesma sequência. Se a mudança toca `public/`, rode também `pnpm test:navegador`, que o hook deixa de fora e o CI roda nos três navegadores. Se toca `python/` ou o texto de uma página, rode também o ruff e o pytest de `python/`, com o [uv](https://docs.astral.sh/uv/) (comandos no [README](README.md#desenvolvimento)): o hook também os deixa de fora, e o CI os roda no job `python`. O hook se ativa uma vez por clone, como mostra a seção [Desenvolvimento](README.md#desenvolvimento) do README.

Todo teste novo ou mudado é visto falhando uma vez antes do commit: sabote a linha que ele guarda, confira que ele fica vermelho e desfaça a sabotagem. Diga no PR o que foi sabotado (a regra completa está em [specs/README.md](specs/README.md#como-uma-spec-é-testada)).

## Convenções

- **Idioma:** código, comentários, mensagens de commit e documentação são em português. Veja o [CLAUDE.md](CLAUDE.md).
- **Commits:** [Conventional Commits](https://www.conventionalcommits.org/pt-br/) (`feat:`, `fix:`, `docs:`, `refactor:`, `test:`, `chore:`). Os pull requests são integrados com squash.
- **Issues e PRs:** um bug ou uma ideia começa como issue; o PR que a resolve diz `Closes #N`, para a issue fechar no merge. Uma correção trivial pode ir direto para um PR.
- **Mudanças de design:** funcionalidades que não são triviais são desenhadas como spec em [specs/](specs/) antes da implementação (requirements, design, tasks).
- **Estilo do código:** módulos ES com JSDoc e `// @ts-check`; a lógica fica em módulos puros, sem DOM, com teste.

## Nunca use uma senha de verdade

Testes, documentação, issues e pull requests usam só senhas, contas e nomes inventados para o projeto. Nunca cole uma senha em uso, um hash ou um cofre de verdade, seu ou de outra pessoa, nem para mostrar um problema.

## Claude Code

Se você abrir o projeto com o [Claude Code](https://claude.com/claude-code), leia o [CLAUDE.md](CLAUDE.md): ele descreve os comandos e as armadilhas do repositório. O uso é opcional: nada depende dele.

## Relatando problemas de segurança

Não abra issue pública para vulnerabilidade no próprio Cofre de Vidro: veja o [SECURITY.md](SECURITY.md).
