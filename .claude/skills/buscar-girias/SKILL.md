---
name: buscar-girias
description: Pesquisa gírias brasileiras na internet, valida em outras fontes e envia para a fila de Sugestões do TraduGíria, no localhost ou na plataforma publicada. Use quando pedirem para buscar, procurar, pesquisar ou inserir gírias de um estado, cidade ou tema.
argument-hint: '[estado, cidade ou tema] [quantidade] [local | plataforma | ambos]'
allowed-tools: Bash(npm run girias *)
---

# Buscar gírias

Pedido: $ARGUMENTS

Só pesquisa, valida e insere gírias. Não mude código, telas nem o `terms.ts`.

## Passos

1. **Entenda o pedido.** Lugar ou tema, quantidade (padrão: 40) e destino (padrão: `local`). Só pergunte se faltar o lugar ou o tema. Vários lugares: um arquivo e uma dupla de agentes para cada, em paralelo.
2. **Pesquise** com o agente `pesquisador-de-girias`. Passe o lugar, o tema, a quantidade e o arquivo `.cache/girias/<uf>-<tema>-<AAAA-MM-DD>.json`.
3. **Valide** com o agente `validador-de-girias`, sempre depois da pesquisa e em outro agente. Passe só o caminho do arquivo e o lugar. Não conte o que você acha das gírias.
4. **Retire as erradas** do arquivo. Mantenha as duvidosas: o parecer aparece no painel e o dono decide.
5. **Envie:** `npm run girias -- enviar <arquivo> --destino <local|plataforma|ambos>`. Elas vão para a aba **Sugestões** do `/admin`.
6. **Conte o resultado** em poucas linhas: quantas entraram, quantas certas e duvidosas, o que foi descartado, as fontes principais, e que falta confirmar no painel, onde dá para aprovar em lote.

## Limites

- `--publicar` pula a confirmação. Só use se o dono pedir isso com todas as letras neste pedido.
- `plataforma` só se o dono pediu a plataforma, o site publicado ou ambos. Precisa de `PLATAFORMA_URL` no `.env`.
- Não leia nem mostre o `.env`. O comando usa a senha sozinho.
- API local desligada: peça para rodar `npm run dev`. Não suba outra cópia, porque as duas disputariam o mesmo banco.
- Se o validador falhar, diga que não houve validação e pergunte antes de enviar.

O formato e as regras de qualidade estão em [guia.md](guia.md).
