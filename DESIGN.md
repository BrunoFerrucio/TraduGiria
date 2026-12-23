# DESIGN.md · TraduGíria

> Se este arquivo e o código discordarem, vale o código até a pessoa responsável decidir. Anote o conflito em Questões em aberto.

## Product
Tradutor público de gírias brasileiras, sem conta. No celular e no computador. Tarefa principal: digitar uma gíria e entender o que ela quer dizer em segundos.
O painel `/admin` é usado só pelo dono, online com senha ou no próprio computador. Tarefa principal: acrescentar ou corrigir uma gíria em menos de um minuto, valendo para todos na hora.

## Audience and voice
Público geral, de qualquer região. Português do Brasil, tom leve, frases curtas e palavras comuns. Sem caricatura de sotaque nem piada com regiões. Datas 22/12/2026.
No painel, a mesma voz, mais direta: diz o que aconteceu e o que fazer.

## Mood
Palavras: leve, claro, acolhedor (assumido, a partir do site atual).
Nunca: sistema corporativo com menu lateral e gráficos (assumido).

## Brand
- Design system source: `apps/web/src/style.css` (variáveis em `:root` e classes compartilhadas).
- Logo: balões de fala, `apps/web/public/logo.svg`.
- Cor principal: violeta `--violet`. Texto `--ink`, texto secundário `--muted`, linhas `--line`.
- Fontes: Plus Jakarta Sans nos títulos (`--heading`), Inter no restante.
- Superfícies brancas com borda fina e cantos arredondados sobre fundo lilás muito claro.

## References
- O próprio TraduGíria: aproveitar cores, fontes, busca e o diálogo Ensinar; evitar, no painel, os cartões grandes do Dicionário.
- Planilha / Notion: aproveitar linhas compactas, muitas gírias visíveis e edição na própria página; evitar excesso de colunas e de opções.

## Constraints
- Celular a partir de 360 px e computador. Só tema claro.
- Contraste AA, foco visível e uso completo por teclado.
- Ícones Lucide. Movimento só para espera e confirmação.

## Decisions log
- 2026-12-22: Painel em `/admin`, uma pessoa, uma senha definida no servidor. Atende o uso online e local sem contas nem mais dados pessoais.
- 2026-12-22: Lista compacta no estilo planilha. O dono pediu para ver muitas gírias de uma vez.
- 2026-12-22: Abas Todas, Minhas, Da IA e Ocultas (só quando houver). Evita menu lateral e separa o que pede ação.
- 2026-12-22: A ficha abre em diálogo, igual ao Ensinar, com Salvar sempre visível. Campos raros ficam em “Mais detalhes”.
- 2026-12-22: Gíria do projeto é ocultada em vez de apagada, para poder voltar atrás.
- 2026-12-22: Novas variáveis `--field`, `--tint` e `--danger` nomeiam cores que já existiam no código.
- 2026-12-22: “Sugerir” é uma janela igual ao Ensinar, com um só recado depois do envio: será avaliada. Quem envia não precisa saber se outra pessoa já pediu.
- 2026-12-22: Em Sugestões, a IA pesquisa e valida só quando o dono clica, sempre com o custo à vista. O parecer usa ícone e texto, não só cor.
- 2026-12-22: Aprovar e recusar funcionam por linha ou em lote, com atalho para as que parecem certas.
- 2026-12-23: “Gíria em destaque” tem 30 gírias de 14 estados e do DF, cada uma com seu desenho, sorteada a cada visita. O dono pediu variedade. A lista fica em `apps/web/src/featured.ts` e só usa gírias do dicionário, para traduzir sem custo.
- 2026-12-23: Os desenhos do destaque seguem o do lagarto: 550 × 245, contorno `#243654`, pedra roxa, folhas e sol. Personagens são bichos e objetos, para não caricaturar pessoas de uma região. A exceção é o menino de Curumim.
- 2026-12-23: No celular, o desenho do destaque fica abaixo do link, sem sobrepor. Definições usam linhas equilibradas.

## Open questions
- As palavras de Mood e o que o site nunca deve parecer são suposições.
