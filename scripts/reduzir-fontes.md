# Reduzir as fontes ao latim

As duas fontes do site (`public/fontes/`) são as versões variáveis do repositório [google/fonts](https://github.com/google/fonts), convertidas para woff2 e reduzidas aos caracteres que o site usa (ADR-4 da spec 002). O site as serve da própria origem: a CSP de cada página recusa fonte de outra origem.

## Origem

Os TTF vêm do commit `f8656d9819bfc7754f09a597410c58825a5efcfc` do google/fonts, de 2026-12-18:

| Fonte            | Arquivo de origem                               | Versão | Eixos                               | Licença |
| ---------------- | ----------------------------------------------- | ------ | ----------------------------------- | ------- |
| Familjen Grotesk | `ofl/familjengrotesk/FamiljenGrotesk[wght].ttf` | 2.002  | `wght` 400 a 700                    | OFL 1.1 |
| Martian Mono     | `ofl/martianmono/MartianMono[wdth,wght].ttf`    | 1.000  | `wght` 100 a 800, `wdth` 75 a 112,5 | OFL 1.1 |

O `OFL.txt` de cada pasta é o da mesma pasta do google/fonts, sem mudança. Nenhuma das duas licenças reserva o nome da fonte, por isso a versão reduzida mantém o nome original.

## O recorte

| Faixa              | Caracteres                                     |
| ------------------ | ---------------------------------------------- |
| `U+0020-007E`      | Latim Básico                                   |
| `U+00A0-00FF`      | Latim-1, com `×`, `÷` e `·`                    |
| `U+2000-206F`      | pontuação geral: travessão, aspas, reticências |
| `U+2192`, `U+2212` | `→` e `−`                                      |

Um caractere fora do recorte aparece na fonte reserva do sistema.

## O comando

Com o `fonttools` 4.69.1, a partir da pasta onde estão os TTF:

```bash
for fonte in "FamiljenGrotesk[wght]" "MartianMono[wdth,wght]"; do
  uv run --no-project --with "fonttools[woff]==4.69.1" pyftsubset "$fonte.ttf" \
    --unicodes="U+0020-007E,U+00A0-00FF,U+2000-206F,U+2192,U+2212" \
    --layout-features='*' \
    --flavor=woff2 \
    --output-file="${fonte%%\[*}-latin.woff2"
done
```

O `--layout-features='*'` mantém os recursos tipográficos (kerning, ligaduras) dos caracteres que ficam. Os eixos variáveis passam inteiros. Os dois arquivos gerados vão para `public/fontes/familjen-grotesk/` e `public/fontes/martian-mono/`.
